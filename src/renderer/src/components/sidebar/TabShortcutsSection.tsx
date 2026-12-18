import { useRef, useState } from 'react'
import { ChevronRight, Star } from 'lucide-react'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/class-names'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import {
  addFavoriteTab,
  isFavoriteTab,
  removeFavoriteTab,
  setTabShortcutSectionOpen,
  tabShortcutKey,
  useTabShortcuts,
  type TabShortcut
} from '@/lib/tab-shortcuts-store'
import { openTabShortcut } from '@/lib/tab-shortcut-resolution'
import { readCurrentTabLocation } from '@/lib/last-tab-toggle'
import { useRecentTabsConfig, visibleRecentTabCount } from '@/lib/recent-tabs-config'
import { FavoriteTabAppearanceDialog } from './FavoriteTabAppearanceDialog'
import { FavoriteTabIcon } from './FavoriteTabIcon'
import {
  FAVORITE_HOST_ICON_POSITIONS,
  FavoriteTabHostIcon,
  setFavoriteHostIconPosition,
  useFavoriteHostIconPosition,
  type FavoriteHostIconPosition
} from './FavoriteTabHostIcon'
import { FavoriteTabsSortableList } from './FavoriteTabsSortableList'
import { FavoriteTabWaitingMark } from './FavoriteTabWaitingMark'
import { getSidebarSurfaceProps } from './project-sidebar-surface-style'
import { SidebarSectionConfigureDialog } from './SidebarSectionConfigureDialog'
import {
  sidebarSectionHeaderStyles,
  useSidebarSectionHeaderLook
} from './sidebar-section-header-look'
import {
  TAB_SHORTCUT_ROW_CLASS,
  TabShortcutRowLabel,
  useLiveTabShortcut
} from './TabShortcutRowLabel'
import type { SidebarAppearanceDialogAnchor } from './SidebarAppearanceDialog'

function ShortcutRow({
  shortcut,
  favorite
}: {
  shortcut: TabShortcut
  favorite: boolean
}): React.JSX.Element {
  const live = useLiveTabShortcut(shortcut)
  const shown = live ?? shortcut
  const isCurrentFavorite = useAppStore((state) => {
    const current = favorite ? readCurrentTabLocation(state) : null
    return current?.worktreeId === shortcut.worktreeId && current.tabId === shortcut.tabId
  })
  const isFavorite = favorite || isFavoriteTab(shortcut)
  const rowRef = useRef<HTMLButtonElement>(null)
  const [appearanceAnchor, setAppearanceAnchor] = useState<SidebarAppearanceDialogAnchor | null>(
    null
  )
  // Recents share rows with favorites but stay plain: the style marks the Favorites list.
  const surface = getSidebarSurfaceProps(favorite ? shortcut.style : undefined)
  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            ref={rowRef}
            type="button"
            {...surface}
            data-favorite-tab-active={isCurrentFavorite ? '' : undefined}
            aria-current={isCurrentFavorite ? 'true' : undefined}
            onClick={() => openTabShortcut(shortcut)}
            title={[shown.title, shown.project, shown.workspace].filter(Boolean).join(' · ')}
            className={cn(
              TAB_SHORTCUT_ROW_CLASS,
              'hover:bg-worktree-sidebar-foreground/8',
              !live && 'opacity-50'
            )}
          >
            {favorite ? <FavoriteTabHostIcon shortcut={shortcut} slot="start" /> : null}
            {favorite ? <FavoriteTabIcon shown={shown} /> : null}
            {favorite ? <FavoriteTabHostIcon shortcut={shortcut} slot="after-icon" /> : null}
            <TabShortcutRowLabel shown={shown} />
            {favorite ? <FavoriteTabWaitingMark favorite={shortcut} /> : null}
            {/* Last, after the waiting mark, so the host icons form one column. */}
            {favorite ? <FavoriteTabHostIcon shortcut={shortcut} slot="end" /> : null}
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent>
          {favorite ? (
            <ContextMenuItem
              onSelect={() =>
                setAppearanceAnchor({
                  // The section spans the sidebar, so its right edge is the sidebar's.
                  sidebarRight:
                    rowRef.current?.closest('[data-tab-shortcuts]')?.getBoundingClientRect()
                      .right ?? 0
                })
              }
            >
              {translate(
                'auto.components.sidebar.WorktreeList.customizeAppearance',
                'Customize Appearance…'
              )}
            </ContextMenuItem>
          ) : null}
          {favorite ? <ShowHostsMenuItem /> : null}
          {isFavorite ? (
            <ContextMenuItem onSelect={() => removeFavoriteTab(shortcut)}>
              {translate('auto.components.tabShortcuts.removeFavorite', 'Remove from Favorites')}
            </ContextMenuItem>
          ) : (
            <ContextMenuItem onSelect={() => addFavoriteTab(live ?? shortcut)}>
              {translate('auto.components.tabShortcuts.addFavorite', 'Add to Favorites')}
            </ContextMenuItem>
          )}
        </ContextMenuContent>
      </ContextMenu>
      {appearanceAnchor ? (
        <FavoriteTabAppearanceDialog
          shortcut={shortcut}
          name={shown.title}
          onClose={() => setAppearanceAnchor(null)}
          anchor={appearanceAnchor}
        />
      ) : null}
    </>
  )
}

const HOST_ICON_POSITION_LABELS: Record<FavoriteHostIconPosition, () => string> = {
  off: () => translate('auto.components.tabShortcuts.hostIconOff', 'Off'),
  start: () => translate('auto.components.tabShortcuts.hostIconStart', 'Far left'),
  'after-icon': () =>
    translate('auto.components.tabShortcuts.hostIconAfterIcon', 'Right of the tab icon'),
  end: () => translate('auto.components.tabShortcuts.hostIconEnd', 'Far right')
}

/** One setting for every favorite: whether and where each row shows its host's icon. */
function ShowHostsMenuItem(): React.JSX.Element {
  const position = useFavoriteHostIconPosition()
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>
        {translate('auto.components.tabShortcuts.hostIconMenu', 'Host icon on all favorites')}
      </ContextMenuSubTrigger>
      <ContextMenuSubContent>
        <ContextMenuRadioGroup
          value={position}
          onValueChange={(value) => setFavoriteHostIconPosition(value as FavoriteHostIconPosition)}
        >
          {FAVORITE_HOST_ICON_POSITIONS.map((option) => (
            <ContextMenuRadioItem key={option} value={option}>
              {HOST_ICON_POSITION_LABELS[option]()}
            </ContextMenuRadioItem>
          ))}
        </ContextMenuRadioGroup>
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}

function ShortcutSection({
  headerId,
  title,
  open,
  onOpenChange,
  rows,
  favorite,
  empty
}: {
  headerId: 'favorites' | 'recents'
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  rows: TabShortcut[]
  favorite: boolean
  empty: string
}): React.JSX.Element {
  const [configureOpen, setConfigureOpen] = useState(false)
  const look = useSidebarSectionHeaderLook(headerId)
  const styles = sidebarSectionHeaderStyles(look)
  const recentsConfig = useRecentTabsConfig()
  // Show more clicks last until the app restarts; a fresh window starts at the configured count.
  const [moreClicks, setMoreClicks] = useState(0)
  const cut = favorite
    ? { visible: rows.length, more: false }
    : visibleRecentTabCount(recentsConfig, rows.length, moreClicks)
  const shownRows = favorite ? rows : rows.slice(0, cut.visible)
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      {/* Both headers open Configure…; Favorites also carries the host-icon switch, for a list with no rows yet. */}
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              data-tab-shortcuts-header={headerId}
              style={styles.row}
              className="flex w-full items-center gap-1 rounded-md px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-worktree-sidebar-foreground/50 hover:text-worktree-sidebar-foreground/80"
            >
              <span className="flex flex-1 items-center gap-1" style={styles.title}>
                <ChevronRight className={cn('size-3 transition-transform', open && 'rotate-90')} />
                {favorite ? <Star className="size-3" /> : null}
                <span className="flex-1">{title}</span>
              </span>
              <span
                className="font-normal normal-case"
                style={look?.color ? { color: look.color } : undefined}
              >
                {shownRows.length || ''}
              </span>
            </button>
          </CollapsibleTrigger>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => setConfigureOpen(true)}>
            {translate('auto.components.tabShortcuts.configure', 'Configure…')}
          </ContextMenuItem>
          {favorite ? <ShowHostsMenuItem /> : null}
        </ContextMenuContent>
      </ContextMenu>
      {configureOpen ? (
        <SidebarSectionConfigureDialog
          open
          onOpenChange={setConfigureOpen}
          headerId={headerId}
          title={title}
          defaultFontSize={11}
        />
      ) : null}
      <CollapsibleContent>
        <div className="flex flex-col gap-px pb-1">
          {rows.length === 0 ? (
            <div className="px-2 py-1 text-[11px] text-worktree-sidebar-foreground/40">{empty}</div>
          ) : favorite ? (
            <FavoriteTabsSortableList
              rows={rows}
              renderRow={(row) => <ShortcutRow shortcut={row} favorite />}
            />
          ) : (
            shownRows.map((row) => (
              <ShortcutRow key={tabShortcutKey(row)} shortcut={row} favorite={false} />
            ))
          )}
          {cut.more || (!favorite && moreClicks > 0 && recentsConfig.showMore) ? (
            <div className="flex gap-3 px-2 pt-0.5 text-[11px]">
              {cut.more ? (
                <button
                  type="button"
                  className="text-worktree-sidebar-foreground/50 hover:text-worktree-sidebar-foreground/80"
                  onClick={() => setMoreClicks((clicks) => clicks + 1)}
                >
                  {translate('auto.components.tabShortcuts.showMore', 'Show {{value0}} more', {
                    value0: Math.min(recentsConfig.step, rows.length - cut.visible)
                  })}
                </button>
              ) : null}
              {moreClicks > 0 ? (
                <button
                  type="button"
                  className="text-worktree-sidebar-foreground/50 hover:text-worktree-sidebar-foreground/80"
                  onClick={() => setMoreClicks(0)}
                >
                  {translate('auto.components.tabShortcuts.showFewer', 'Show fewer')}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

/** Favorite tabs, then recent tabs, above Projects: one click back to any tab in any workspace. */
export function TabShortcutsSection(): React.JSX.Element {
  const { favorites, recents, favoritesOpen, recentsOpen } = useTabShortcuts()
  return (
    <div data-tab-shortcuts="" className="flex flex-col gap-0.5 px-2 pb-1">
      <ShortcutSection
        headerId="favorites"
        title={translate('auto.components.tabShortcuts.favorites', 'Favorite tabs')}
        open={favoritesOpen}
        onOpenChange={(open) => setTabShortcutSectionOpen('favorites', open)}
        rows={favorites}
        favorite
        empty={translate(
          'auto.components.tabShortcuts.noFavorites',
          'Right-click a tab and choose Add to Favorites.'
        )}
      />
      <ShortcutSection
        headerId="recents"
        title={translate('auto.components.tabShortcuts.recents', 'Recent tabs')}
        open={recentsOpen}
        onOpenChange={(open) => setTabShortcutSectionOpen('recents', open)}
        rows={recents}
        favorite={false}
        empty={translate('auto.components.tabShortcuts.noRecents', 'Tabs you visit appear here.')}
      />
    </div>
  )
}
