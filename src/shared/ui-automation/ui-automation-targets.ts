// What an agent can point at in an Orca window, as `orca://` links and as CLI target specs.
// Links and specs name the same targets so `orca ui link` and `orca ui open` agree.

export type UiTarget =
  | { kind: 'chat'; sessionId: string }
  | { kind: 'workspace'; worktreeId: string }
  | { kind: 'tab'; tabId: string }
  | { kind: 'history'; sessionId: string }
  | { kind: 'settings'; pane: string; find?: string; section?: string }
  | { kind: 'css'; selector: string }

export type UiLinkTarget = Exclude<UiTarget, { kind: 'css' }>

export type UiLink = { target: UiLinkTarget; env?: string }

const LINK_KINDS = new Set(['chat', 'workspace', 'tab', 'history', 'settings'])
const PANE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{1,256}$/
const MAX_TEXT = 300
const MAX_ID = 2048

// Worktree ids are `<repoId>::<absolute path>`, so ids may hold slashes and (on Windows) spaces;
// the link encodes them, and only empty, oversized or control-character ids are refused.
function isPlainId(id: string): boolean {
  if (id.length === 0 || id.length > MAX_ID) {
    return false
  }
  for (const char of id) {
    const code = char.charCodeAt(0)
    if (code < 0x20 || code === 0x7f) {
      return false
    }
  }
  return true
}

function cleanText(value: string | null): string | undefined {
  const text = value?.trim()
  return text ? text.slice(0, MAX_TEXT) : undefined
}

function linkTargetOf(kind: string, id: string, url: URL): UiLinkTarget | null {
  if (kind === 'settings') {
    if (!PANE_PATTERN.test(id)) {
      return null
    }
    const find = cleanText(url.searchParams.get('find'))
    const section = cleanText(decodeURIComponent(url.hash.slice(1)))
    return { kind, pane: id, ...(find ? { find } : {}), ...(section ? { section } : {}) }
  }
  if (!isPlainId(id)) {
    return null
  }
  if (kind === 'chat' || kind === 'history') {
    return SESSION_ID_PATTERN.test(id) ? { kind, sessionId: id } : null
  }
  if (kind === 'workspace') {
    return { kind, worktreeId: id }
  }
  return kind === 'tab' ? { kind, tabId: id } : null
}

/** `orca://<kind>/<id>[?env=..][&find=..][#section]`; null for any other link. */
export function parseOrcaUiLink(raw: string): UiLink | null {
  const trimmed = raw.trim()
  if (!/^orca:\/\//i.test(trimmed)) {
    return null
  }
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  const kind = url.hostname.toLowerCase()
  if (!LINK_KINDS.has(kind)) {
    return null
  }
  const segments = url.pathname.split('/').filter(Boolean)
  if (segments.length !== 1) {
    return null
  }
  let id: string
  try {
    id = decodeURIComponent(segments[0]!)
  } catch {
    return null
  }
  const target = linkTargetOf(kind, id, url)
  if (!target) {
    return null
  }
  const env = cleanText(url.searchParams.get('env'))
  return env ? { target, env } : { target }
}

export function isOrcaUiLink(raw: string): boolean {
  return parseOrcaUiLink(raw) !== null
}

export function formatOrcaUiLink(target: UiLinkTarget, env?: string): string {
  const params = new URLSearchParams()
  let id: string
  let hash = ''
  switch (target.kind) {
    case 'chat':
    case 'history':
      id = target.sessionId
      break
    case 'workspace':
      id = target.worktreeId
      break
    case 'tab':
      id = target.tabId
      break
    case 'settings':
      id = target.pane
      if (target.find) {
        params.set('find', target.find)
      }
      if (target.section) {
        hash = `#${encodeURIComponent(target.section)}`
      }
      break
  }
  if (env) {
    params.set('env', env)
  }
  const query = params.toString()
  return `orca://${target.kind}/${encodeURIComponent(id)}${query ? `?${query}` : ''}${hash}`
}

/**
 * CLI spec: `chat:<id>`, `workspace:<id>`, `tab:<id>`, `history:<id>`,
 * `settings:<pane>[/<row title>]`, `css:<selector>`, or an `orca://` link.
 */
export function parseUiTargetSpec(spec: string): UiTarget | null {
  const link = parseOrcaUiLink(spec)
  if (link) {
    return link.target
  }
  const colon = spec.indexOf(':')
  if (colon <= 0) {
    return null
  }
  const kind = spec.slice(0, colon).toLowerCase()
  const rest = spec.slice(colon + 1).trim()
  if (!rest) {
    return null
  }
  switch (kind) {
    case 'css':
      return { kind, selector: rest }
    case 'chat':
    case 'history':
      return SESSION_ID_PATTERN.test(rest) ? { kind, sessionId: rest } : null
    case 'workspace':
      return isPlainId(rest) ? { kind, worktreeId: rest } : null
    case 'tab':
      return isPlainId(rest) ? { kind, tabId: rest } : null
    case 'settings': {
      const slash = rest.indexOf('/')
      const pane = slash === -1 ? rest : rest.slice(0, slash)
      const find = slash === -1 ? undefined : cleanText(rest.slice(slash + 1))
      return PANE_PATTERN.test(pane) ? { kind, pane, ...(find ? { find } : {}) } : null
    }
    default:
      return null
  }
}
