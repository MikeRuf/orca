// How host branches look in the sidebar: header size (all hosts), and per host a header color, a
// branch background and an icon. Kept in this computer's localStorage on purpose: it is a display
// preference of one desktop client, and the shared settings path (hostSettingOverrides) is
// validated in the main process, which a fork topic would have to re-merge on every release.

export type HostHeaderSize = 'compact' | 'large' | 'x-large'

export type HostSectionLook = {
  /** Solid color of the host's header card. */
  header?: string
  /** Background of every row under the open header. */
  branch?: string
  /** One of HOST_ICON_IDS; absent means the default server glyph. */
  icon?: string
}

export type HostSectionAppearance = {
  headerSize: HostHeaderSize
  hosts: Record<string, HostSectionLook>
}

export const HOST_HEADER_SIZES: readonly HostHeaderSize[] = ['compact', 'large', 'x-large']
// Larger than upstream's 12px card by default, so a host reads as a section and not one more row.
export const DEFAULT_HOST_HEADER_SIZE: HostHeaderSize = 'large'
/** Card height in px per size; must match HOST_HEADER_SIZE_CLASSES' h-8 / h-10 / h-12. */
export const HOST_HEADER_CARD_HEIGHTS: Record<HostHeaderSize, number> = {
  compact: 32,
  large: 40,
  'x-large': 48
}

export const HOST_ICON_IDS = [
  'server',
  'monitor',
  'laptop',
  'home',
  'building',
  'cloud',
  'terminal',
  'database',
  'hard-drive',
  'cpu',
  'globe',
  'box',
  'flask',
  'briefcase',
  'rocket',
  'shield'
] as const
export type HostIconId = (typeof HOST_ICON_IDS)[number]

export function isHostIconId(value: unknown): value is HostIconId {
  return typeof value === 'string' && (HOST_ICON_IDS as readonly string[]).includes(value)
}

/** Hues for the one-click pairs; each yields a deep header and a matching branch tint. */
export const HOST_COLOR_PRESETS: readonly { id: string; label: string; base: string }[] = [
  { id: 'blue', label: 'Blue', base: '#2563eb' },
  { id: 'teal', label: 'Teal', base: '#0d9488' },
  { id: 'green', label: 'Green', base: '#16a34a' },
  { id: 'amber', label: 'Amber', base: '#d97706' },
  { id: 'orange', label: 'Orange', base: '#ea580c' },
  { id: 'red', label: 'Red', base: '#dc2626' },
  { id: 'pink', label: 'Pink', base: '#db2777' },
  { id: 'purple', label: 'Purple', base: '#7c3aed' },
  { id: 'slate', label: 'Slate', base: '#475569' }
]

export function normalizeHexColor(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }
  const v = value.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(v)) {
    return v
  }
  if (/^#[0-9a-f]{3}$/.test(v)) {
    return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`
  }
  return undefined
}

function channels(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** `a` moved toward `b` by `amount` (0 keeps a, 1 gives b). */
export function mixHex(a: string, b: string, amount: number): string {
  const ca = channels(normalizeHexColor(a) ?? '#000000')
  const cb = channels(normalizeHexColor(b) ?? '#000000')
  const mixed = ca.map((v, i) => Math.round(v + (cb[i] - v) * amount))
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** White or near-black, whichever reads better on `background`. */
export function readableTextColor(background: string): string {
  const hex = normalizeHexColor(background) ?? '#000000'
  const l = luminance(hex)
  // Contrast against white (1.05 / (l + 0.05)) vs against #111 (≈ (l + 0.05) / 0.055).
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0555 ? '#ffffff' : '#111111'
}

/**
 * The header/branch pair a preset hue gives on the current sidebar. The branch is a tint of the
 * sidebar itself, so row text keeps its contrast: light blue on a light theme, a blue-gray on a
 * dark one. A literal light blue under dark-theme text would be unreadable.
 */
export function presetLook(
  base: string,
  sidebarBackground: string
): Required<Omit<HostSectionLook, 'icon'>> {
  const dark = luminance(normalizeHexColor(sidebarBackground) ?? '#ffffff') < 0.2
  return {
    header: mixHex(base, '#000000', dark ? 0.3 : 0.15),
    branch: mixHex(sidebarBackground, base, dark ? 0.2 : 0.14)
  }
}

export function parseHostSectionAppearance(raw: string | null): HostSectionAppearance {
  const fallback: HostSectionAppearance = { headerSize: DEFAULT_HOST_HEADER_SIZE, hosts: {} }
  if (!raw) {
    return fallback
  }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return fallback
  }
  if (!data || typeof data !== 'object') {
    return fallback
  }
  const record = data as { headerSize?: unknown; hosts?: unknown }
  const headerSize = HOST_HEADER_SIZES.includes(record.headerSize as HostHeaderSize)
    ? (record.headerSize as HostHeaderSize)
    : DEFAULT_HOST_HEADER_SIZE
  const hosts: Record<string, HostSectionLook> = {}
  if (record.hosts && typeof record.hosts === 'object') {
    for (const [hostId, value] of Object.entries(record.hosts as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') {
        continue
      }
      const look = cleanLook(value as HostSectionLook)
      if (look) {
        hosts[hostId] = look
      }
    }
  }
  return { headerSize, hosts }
}

/** Drops invalid fields; null when nothing is left, so the host goes back to the default look. */
export function cleanLook(look: HostSectionLook | null | undefined): HostSectionLook | null {
  if (!look) {
    return null
  }
  const clean: HostSectionLook = {}
  const header = normalizeHexColor(look.header)
  const branch = normalizeHexColor(look.branch)
  if (header) {
    clean.header = header
  }
  if (branch) {
    clean.branch = branch
  }
  if (isHostIconId(look.icon) && look.icon !== 'server') {
    clean.icon = look.icon
  }
  return Object.keys(clean).length > 0 ? clean : null
}
