import React from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useCombinedRefs } from '@dnd-kit/utilities'
import { cn } from '@/lib/class-names'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import { animateSidebarSectionFold, SidebarSectionFoldChevron } from './sidebar-section-fold'

export type SidebarSectionFold = {
  collapsed: boolean
  /** Spoken action, e.g. "Collapse Projects". */
  label: string
  /** Hover text when the spoken label carries more than the action; defaults to `label`. */
  tooltip?: string
  onToggle: () => void
  /** Nothing to fold yet: the button stays inert and the arrow is hidden. */
  disabled?: boolean
}

type SidebarSectionHeaderProps = {
  title: string
  /** Names the section for tests and tours, e.g. `projects`. */
  sectionId: string
  /** The section's controls on the right; null leaves the row to the title and its summary. */
  actions: React.ReactNode
  /** Makes the title area a fold button; Bots and Projects share it. */
  fold?: SidebarSectionFold
  /** Shown after the title, e.g. a count or folded preview. */
  summary?: React.ReactNode
  /** A control right after the title; positioned so it stays clickable over the fold button. */
  titleAccessory?: React.ReactNode
  tourTarget?: string
  reorderable?: boolean
  /** Fork: right-click menu items for the header row (Configure… on Projects). */
  contextMenu?: React.ReactNode
  /** Fork: inline styles from the header's configured look (sidebar-section-header-look). */
  lookStyles?: { row: React.CSSProperties; title: React.CSSProperties }
}

/** A top-level sidebar section's header row: its title on the left, its controls on the right. */
export function SidebarSectionHeader({
  title,
  sectionId,
  actions,
  fold,
  summary,
  titleAccessory,
  tourTarget,
  reorderable = false,
  contextMenu,
  lookStyles
}: SidebarSectionHeaderProps): React.JSX.Element {
  const { setNodeRef, setActivatorNodeRef, listeners, isDragging } = useDraggable({
    id: sectionId,
    disabled: !reorderable
  })
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: sectionId,
    disabled: !reorderable
  })
  const headerRef = useCombinedRefs(setNodeRef, setDropRef)
  const showChevron = fold !== undefined && !fold.disabled
  const row = (
    <div
      ref={headerRef}
      data-sidebar-section-header={fold ? sectionId : undefined}
      style={lookStyles?.row}
      className={cn(
        // min-h instead of h: a configured larger title grows the row instead of overflowing it.
        'group/sidebar-header mt-2 flex min-h-8 min-w-0 shrink-0 items-center justify-between gap-1.5 rounded-md px-2',
        isDragging && 'pointer-events-none opacity-0',
        isOver &&
          !isDragging &&
          'rounded-md outline-1 outline-offset-1 outline-worktree-sidebar-ring'
      )}
    >
      <div
        className={cn(
          'flex min-w-0 items-center gap-1',
          // The fold button spans the free header width; group/section-header lets summaries react to it.
          fold && 'group/section-header relative h-full flex-1'
        )}
        data-sidebar-section={fold ? sectionId : undefined}
        data-contextual-tour-target={tourTarget}
      >
        {fold ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                ref={setActivatorNodeRef}
                {...listeners}
                type="button"
                className="peer absolute inset-0 rounded-md enabled:cursor-pointer focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                aria-label={fold.label}
                aria-expanded={!fold.collapsed}
                disabled={fold.disabled}
                data-sidebar-section-fold={sectionId}
                onClick={(event) => {
                  animateSidebarSectionFold(event.currentTarget, fold.onToggle)
                  // A clicked header must not keep focus once the pointer leaves.
                  if (event.detail > 0) {
                    event.currentTarget.blur()
                  }
                }}
              />
            </TooltipTrigger>
            <TooltipContent side="bottom" align="start" sideOffset={6}>
              {fold.tooltip ?? fold.label}
            </TooltipContent>
          </Tooltip>
        ) : null}
        {showChevron ? <SidebarSectionFoldChevron collapsed={fold.collapsed} /> : null}
        <span
          // Truncate localized titles because fixed-width actions cannot shrink inside the short header row.
          className={cn(
            'min-w-0 truncate select-none pr-0.5 text-xs font-semibold text-muted-foreground/80',
            showChevron ? 'pl-0' : 'pl-2',
            fold && 'pointer-events-none'
          )}
          data-sidebar-section-title={sectionId}
          style={lookStyles?.title}
        >
          {title}
        </span>
        {titleAccessory}
        {summary}
      </div>
      {actions == null ? null : <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  )
  if (!contextMenu) {
    return row
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent>{contextMenu}</ContextMenuContent>
    </ContextMenu>
  )
}
