// Settings for agents: the rows of the Settings page (each with a link that opens and highlights it)
// and reads and writes of the window's own settings. Writes go through the store's own update path,
// the one the Settings page uses, so they persist and reach every surface the same way.
import { useAppStore } from '@/store/index'
import { buildSettingsNavigationMetadata } from '@/components/settings/navigation/useSettingsNavigationMetadata'
import { isMacUserAgent, isWindowsUserAgent } from '@/app-shell/platform/user-agent-platform'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { formatOrcaUiLink } from '../../../../shared/ui-automation/ui-automation-targets'

const MAX_ROWS = 300
// Values that may hold credentials (agent env, tokens) are left out of a full listing; asking for the
// key by name still returns it.
const SENSITIVE_KEY = /env|token|secret|password|apikey|api_key|credential/i

export type UiSettingsRow = {
  pane: string
  paneTitle: string
  title: string
  description?: string
  link: string
  target: string
}

function matches(needle: string, ...haystacks: (string | undefined)[]): boolean {
  return haystacks.some((text) => text?.toLowerCase().includes(needle))
}

export function listSettingsRows(find: string | undefined): {
  rows: UiSettingsRow[]
  truncated: boolean
} {
  const sections = buildSettingsNavigationMetadata({
    isMac: isMacUserAgent(),
    isWindows: isWindowsUserAgent(),
    isWebClient: isWebClientLocation(),
    repos: useAppStore.getState().repos
  })
  const needle = find?.trim().toLowerCase()
  const rows: UiSettingsRow[] = []
  for (const section of sections) {
    for (const entry of section.searchEntries) {
      const keywords = (entry.keywords ?? []).join(' ')
      if (needle && !matches(needle, entry.title, entry.description, keywords, section.title)) {
        continue
      }
      const target = entry.targetSectionId
        ? { kind: 'settings' as const, pane: section.id, section: entry.targetSectionId }
        : { kind: 'settings' as const, pane: section.id, find: entry.title }
      rows.push({
        pane: section.id,
        paneTitle: section.title,
        title: entry.title,
        ...(entry.description ? { description: entry.description } : {}),
        link: formatOrcaUiLink(target),
        target: `settings:${section.id}/${entry.title}`
      })
    }
  }
  return { rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS }
}

function currentSettings(): Record<string, unknown> {
  const settings = useAppStore.getState().settings
  if (!settings) {
    throw new Error('settings_not_loaded')
  }
  return settings as unknown as Record<string, unknown>
}

export function getSettingValues(keys: string[]): Record<string, unknown> {
  const settings = currentSettings()
  if (keys.length > 0) {
    return Object.fromEntries(keys.map((key) => [key, key in settings ? settings[key] : null]))
  }
  return Object.fromEntries(
    Object.entries(settings).map(([key, value]) => [
      key,
      SENSITIVE_KEY.test(key) ? '<hidden: ask for this key by name>' : value
    ])
  )
}

function kindOf(value: unknown): string {
  return value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value
}

// Only existing keys, and only the value's existing type: a typo must not create a stray key, and
// a string where Orca keeps a number would break whatever reads it.
export async function setSettingValue(
  key: string,
  value: unknown
): Promise<{ key: string; before: unknown; after: unknown }> {
  const settings = currentSettings()
  if (!(key in settings)) {
    throw new Error(`unknown_setting: ${key}`)
  }
  const before = settings[key]
  if (before !== null && value !== null && kindOf(before) !== kindOf(value)) {
    throw new Error(`type_mismatch: ${key} holds ${kindOf(before)}, got ${kindOf(value)}`)
  }
  await useAppStore.getState().updateSettingsOrThrow({ [key]: value })
  return { key, before, after: currentSettings()[key] }
}
