import { useSyncExternalStore } from 'react'
import { Server } from 'lucide-react'
import { useAppStore } from '@/store'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { TabShortcut } from '@/lib/tab-shortcuts-store'
import {
  getSettingsFocusedExecutionHostId,
  getWorktreeExecutionHostId,
  parseExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { getHostDisplayLabelOverrides } from '../../../../shared/execution-host/host-setting-overrides'
import { getTranslatedExecutionHostLabel } from '@/runtime/hosts/display/execution-host-label'
import { useHostSectionAppearance } from './worktree-list/host-appearance/host-section-appearance-store'
import { readableTextColor } from './worktree-list/host-appearance/host-section-appearance'
import { HOST_ICONS } from './worktree-list/host-appearance/host-section-look-ui'

// On or off for the whole Favorites list; this desktop's display choice, like the list itself.
const SHOW_KEY = 'orca.favoriteTabs.showHost.v1'
const listeners = new Set<() => void>()

function readShow(): boolean {
  try {
    return window.localStorage.getItem(SHOW_KEY) === '1'
  } catch {
    return false
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useShowFavoriteHosts(): boolean {
  return useSyncExternalStore(subscribe, readShow, readShow)
}

export function setShowFavoriteHosts(show: boolean): void {
  try {
    window.localStorage.setItem(SHOW_KEY, show ? '1' : '0')
  } catch {
    // Blocked storage: nothing to remember it in.
  }
  listeners.forEach((listener) => listener())
}

const SEPARATOR = '\u0000'

/** The host the favorite's workspace runs on and its display name; empty while it is unknown. */
function useFavoriteHost(shortcut: TabShortcut): { hostId: string; label: string } | null {
  // A string selection: a fresh object per read would re-render forever.
  const key = useAppStore((state) => {
    const worktree = state.getKnownWorktreeById(shortcut.worktreeId)
    if (!worktree) {
      return ''
    }
    const repo = state.repos.find((r) => r.id === worktree.repoId)
    const hostId = getWorktreeExecutionHostId(
      worktree,
      repo,
      getSettingsFocusedExecutionHostId(state.settings)
    )
    const parsed = parseExecutionHostId(hostId)
    const environmentName =
      parsed?.kind === 'runtime'
        ? state.runtimeEnvironments.find((environment) => environment.id === parsed.environmentId)
            ?.name
        : undefined
    const label =
      getHostDisplayLabelOverrides(state.settings).get(hostId) ??
      environmentName ??
      getTranslatedExecutionHostLabel(hostId)
    return `${hostId}${SEPARATOR}${label}`
  })
  if (!key) {
    return null
  }
  const [hostId = '', label = ''] = key.split(SEPARATOR)
  return { hostId, label }
}

/**
 * Where a favorite runs: the icon and header color chosen for its host under "Color and icon…" in
 * the host's sidebar header, so a favorite matches its branch at a glance.
 */
export function FavoriteTabHostIcon({ shortcut }: { shortcut: TabShortcut }): React.JSX.Element | null {
  const show = useShowFavoriteHosts()
  const host = useFavoriteHost(shortcut)
  const appearance = useHostSectionAppearance()
  if (!show || !host) {
    return null
  }
  const look = appearance.hosts[host.hostId]
  const Icon = (look?.icon && HOST_ICONS[look.icon as keyof typeof HOST_ICONS]) || Server
  const color = look?.header
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          data-favorite-tab-host={host.hostId}
          aria-label={host.label}
          className="inline-flex size-4 shrink-0 items-center justify-center self-center rounded-sm"
          style={color ? { backgroundColor: color, color: readableTextColor(color) } : undefined}
        >
          <Icon className={color ? 'size-3' : 'size-3 text-worktree-sidebar-foreground/50'} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={6}>
        {host.label}
      </TooltipContent>
    </Tooltip>
  )
}
