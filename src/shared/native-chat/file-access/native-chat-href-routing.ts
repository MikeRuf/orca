import { isWindowsAbsolutePathLike } from '../../file-access/cross-platform-path'
import { fileUriToFilesystemPath } from '../../file-links/file-uri-path'
import { encodeWellFormedURIComponent } from '../../text/well-formed-uri-component'
import { isOrcaUiLink } from '../../ui-automation/ui-automation-targets'

export type NativeChatHrefRoute =
  | { kind: 'web'; url: string }
  | { kind: 'file'; pathText: string; line: number | null; pathKind?: 'literal' }
  | { kind: 'chat'; sessionId: string }
  /** An `orca://workspace|tab|history|settings` link (or a chat link with `env`). */
  | { kind: 'ui'; link: string }
  | { kind: 'none' }

const WEB_SCHEME_PATTERN = /^(?:https?|mailto):/i
const SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/
// Why: `README.md:5` is a file location; the scheme pattern alone reads `README.md:` as a scheme.
const BARE_FILE_LOCATION_PATTERN = /^[^\s:/\\?#]+\.[\p{L}\p{N}_+-]+:\d+(?::\d+)?$/u
export const NATIVE_CHAT_FILE_HREF_PREFIX = '#orca-native-chat-file='
const NATIVE_CHAT_LITERAL_FILE_HREF_PREFIX = '#orca-native-chat-file-path='
const MAX_NATIVE_CHAT_FILE_HREF_DECODES = 4
export const NATIVE_CHAT_SESSION_HREF_PREFIX = '#orca-native-chat-session='
const CHAT_SESSION_LINK_PATTERN = /^orca:\/\/chat\/([A-Za-z0-9_-]+)\/?$/i
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]+$/
export const NATIVE_CHAT_UI_LINK_HREF_PREFIX = '#orca-ui-link='

export function createNativeChatUiLinkHref(link: string): string {
  return `${NATIVE_CHAT_UI_LINK_HREF_PREFIX}${encodeURIComponent(link)}`
}

function routeUiLinkHref(href: string): NativeChatHrefRoute | null {
  let link = href
  if (href.startsWith(NATIVE_CHAT_UI_LINK_HREF_PREFIX)) {
    try {
      link = decodeURIComponent(href.slice(NATIVE_CHAT_UI_LINK_HREF_PREFIX.length))
    } catch {
      return { kind: 'none' }
    }
    return isOrcaUiLink(link) ? { kind: 'ui', link } : { kind: 'none' }
  }
  return isOrcaUiLink(link) ? { kind: 'ui', link } : null
}

/** Sanitize drops `orca:` hrefs, so a chat link travels as a fragment like the file hrefs do. */
export function createNativeChatSessionHref(sessionId: string): string {
  return `${NATIVE_CHAT_SESSION_HREF_PREFIX}${sessionId}`
}

/** Location text keeps reply parsing; known tool paths retain every filename character. */
export function createNativeChatFileHref(
  pathText: string,
  pathKind: 'location' | 'literal' = 'location'
): string {
  const prefix =
    pathKind === 'literal' ? NATIVE_CHAT_LITERAL_FILE_HREF_PREFIX : NATIVE_CHAT_FILE_HREF_PREFIX
  return `${prefix}${encodeWellFormedURIComponent(pathText)}`
}

function decodeNativeChatFileHref(
  href: string,
  prefix = NATIVE_CHAT_FILE_HREF_PREFIX
): string | null {
  if (!href.startsWith(prefix)) {
    return null
  }
  try {
    const decoded = decodeURIComponent(href.slice(prefix.length))
    if (prefix === NATIVE_CHAT_LITERAL_FILE_HREF_PREFIX) {
      return decoded || null
    }
    return decoded && !decoded.startsWith(NATIVE_CHAT_FILE_HREF_PREFIX) ? decoded : null
  } catch {
    return null
  }
}

function parseLineFragment(hash: string): number | null {
  if (!hash) {
    return null
  }
  let decoded = hash
  try {
    decoded = decodeURIComponent(hash)
  } catch {}
  const match = /^(?:L|line-?)([1-9]\d*)\b/i.exec(decoded)
  return match ? Number.parseInt(match[1]!, 10) : null
}

function stripQueryAndHash(value: string): { pathText: string; line: number | null } {
  const hashIndex = value.indexOf('#')
  const queryIndex = value.indexOf('?')
  const suffixIndex =
    hashIndex === -1 ? queryIndex : queryIndex === -1 ? hashIndex : Math.min(hashIndex, queryIndex)
  const pathText = suffixIndex === -1 ? value : value.slice(0, suffixIndex)
  const hash =
    hashIndex === -1
      ? ''
      : value.slice(hashIndex + 1, queryIndex > hashIndex ? queryIndex : undefined)
  return { pathText, line: parseLineFragment(hash) }
}

function maybeDecodeHrefPath(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function routeNativeChatHref(href: string | null | undefined): NativeChatHrefRoute {
  let trimmed = href?.trim()
  if (!trimmed) {
    return { kind: 'none' }
  }
  const sessionId = trimmed.startsWith(NATIVE_CHAT_SESSION_HREF_PREFIX)
    ? trimmed.slice(NATIVE_CHAT_SESSION_HREF_PREFIX.length)
    : CHAT_SESSION_LINK_PATTERN.exec(trimmed)?.[1]
  if (sessionId !== undefined) {
    return SESSION_ID_PATTERN.test(sessionId) ? { kind: 'chat', sessionId } : { kind: 'none' }
  }
  const uiRoute = routeUiLinkHref(trimmed)
  if (uiRoute) {
    return uiRoute
  }
  if (trimmed.startsWith(NATIVE_CHAT_LITERAL_FILE_HREF_PREFIX)) {
    const pathText = decodeNativeChatFileHref(trimmed, NATIVE_CHAT_LITERAL_FILE_HREF_PREFIX)
    return pathText ? { kind: 'file', pathText, line: null, pathKind: 'literal' } : { kind: 'none' }
  }
  let isLiteralFileLocation = false
  for (let depth = 0; depth < MAX_NATIVE_CHAT_FILE_HREF_DECODES; depth += 1) {
    const encodedFileHref = decodeNativeChatFileHref(trimmed)
    if (!encodedFileHref) {
      break
    }
    trimmed = encodedFileHref.trim()
    isLiteralFileLocation = true
  }
  if (!trimmed || trimmed.startsWith(NATIVE_CHAT_FILE_HREF_PREFIX)) {
    return { kind: 'none' }
  }
  if (isLiteralFileLocation) {
    // Why: `#`, `?` and `%XX` are legal filename characters, not URL syntax, in wrapped text.
    return { kind: 'file', pathText: trimmed, line: null }
  }
  if (trimmed.startsWith('#')) {
    return { kind: 'none' }
  }
  if (WEB_SCHEME_PATTERN.test(trimmed)) {
    return { kind: 'web', url: trimmed }
  }
  if (/^file:/i.test(trimmed)) {
    let url: URL
    try {
      url = new URL(trimmed)
    } catch {
      return { kind: 'none' }
    }
    const pathText = fileUriToFilesystemPath(url)
    if (!pathText) {
      return { kind: 'none' }
    }
    return { kind: 'file', pathText, line: parseLineFragment(url.hash.slice(1)) }
  }
  if (
    !isWindowsAbsolutePathLike(trimmed) &&
    !BARE_FILE_LOCATION_PATTERN.test(trimmed) &&
    SCHEME_PATTERN.test(trimmed)
  ) {
    return { kind: 'none' }
  }
  const { pathText, line } = stripQueryAndHash(trimmed)
  const decodedPathText = maybeDecodeHrefPath(pathText)
  return decodedPathText ? { kind: 'file', pathText: decodedPathText, line } : { kind: 'none' }
}
