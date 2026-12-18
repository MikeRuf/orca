import React from 'react'
import type { VirtualItem } from '@tanstack/react-virtual'
import { cn } from '@/lib/class-names'
import type {
  WorkspaceStatus,
  WorkspaceStatusDefinition
} from '../../../../../../shared/worktree/types'
import '../../workspace-status/presentation/workspace-status'
import { getWorkspaceStatus } from '../../../../../../shared/workspace/status/workspace-statuses'
import { isActiveSidebarWorkspace } from '../../../../../../shared/sidebar-list/selection/active-workspace'
import type { WorktreeGroupBy } from '../../../../../../shared/sidebar-list/row-types'
import { getWorktreeHostIdentity } from '../../../../../../shared/worktree/host-qualified-identity'
import {
  getVirtualRowTransform,
  getWorktreeVirtualRowTransform,
  shouldUseHeaderTopSpacing
} from '../viewport/virtual-rows'
import type { LineageRowProjection } from '../listing/lineage-row-projection'
import { getRenderRowKey, type RenderRow } from '../listing/render-row'
import type { ImportedWorktreeCardActionState } from '../listing/imported-worktrees-card-actions'
import type { NewExternalWorktreesInboxActionState } from '../listing/new-external-worktrees-inbox-actions'
import type { useHostHeaderDrag } from '../drag/host-header-drag'
import { HostSectionHeader } from './HostSectionHeader'
import { renderFolderWorkspaceOption, type FolderWorkspaceRowContext } from './folder-row'
import type { LineageToggleHandler } from '../../workspace-card/identity/worktree-lineage-toggle-handler-cache'
import {
  renderImportedWorktreesVirtualRow,
  renderNewExternalWorktreesInboxVirtualRow,
  renderPendingCreationVirtualRow
} from './notice-rows'
import { renderWorktreeItemRow, type WorktreeItemRowContext } from './item-row'
import { LineageGuides } from './lineage-guides'
import { renderWorktreeSectionHeaderRow } from './SectionHeader'
import type { SectionHeaderRowContext } from './section-header-row-context'
import type { WorktreeRowDragState } from '../drag/row-state'
import { getProjectSidebarSurfaceProps } from '../../project-sidebar-surface-style'
import type { Translate } from '@/i18n/use-translate'
import type { HostSectionLook } from '../host-appearance/host-section-appearance'

export type WorktreeVirtualRowContext = {
  dragUnitsByRow: ReadonlyMap<number, { identity: string }>
  hiddenDragRanges: readonly { start: number; end: number }[]
  projection: LineageRowProjection
  activeFamilyRoots: ReadonlySet<number>
  renderRows: RenderRow[]
  firstHeaderIndex: number
  activeStickyHeaderIndexRef: React.MutableRefObject<number | null>
  activeStickyHostIndexRef: React.MutableRefObject<number | null>
  measureVirtualRowElement: (element: HTMLDivElement | null) => void
  groupBy: WorktreeGroupBy
  workspaceStatuses: readonly WorkspaceStatusDefinition[]
  activeWorktreeId: string | null
  worktreeDragState: WorktreeRowDragState
  orderedHostIds: readonly string[]
  hostDrag: ReturnType<typeof useHostHeaderDrag>
  toggleGroupWithScrollAnchor: (groupKey: string) => void
  header: SectionHeaderRowContext
  item: WorktreeItemRowContext
  folderWorkspace: FolderWorkspaceRowContext
  importedWorktreeCardActionState: ReadonlyMap<string, ImportedWorktreeCardActionState>
  newExternalWorktreeInboxActionState: ReadonlyMap<string, NewExternalWorktreesInboxActionState>
  onShowImportedWorktrees: (projectId: string) => void
  onKeepImportedWorktreesHidden: (projectId: string) => void
  onOpenWorktreeVisibility: (
    repo: Parameters<SectionHeaderRowContext['projectActions']['onOpenWorktreeVisibility']>[0]
  ) => void
  onOpenSuppressExternalWorktreeInbox: (projectId: string) => void
  onWorkspaceStatusDragOver: (event: React.DragEvent, status: WorkspaceStatus) => void
  onWorkspaceStatusDragLeave: (event: React.DragEvent) => void
  onWorkspaceStatusDrop: (event: React.DragEvent, status: WorkspaceStatus) => void
}

function renderHostHeaderVirtualRow(
  ctx: WorktreeVirtualRowContext,
  row: Extract<RenderRow, { type: 'host-header' }>,
  vItem: VirtualItem
): React.JSX.Element {
  // Incoming hosts must cover the outgoing sticky group before they pin.
  const isActiveStickyHost = ctx.activeStickyHostIndexRef.current === vItem.index
  const hasHeaderTopSpacing = shouldUseHeaderTopSpacing({
    rows: ctx.renderRows,
    index: vItem.index,
    firstHeaderIndex: ctx.firstHeaderIndex
  })
  return (
    <div
      key={vItem.key}
      role="presentation"
      data-worktree-virtual-row
      data-worktree-virtual-row-key={String(vItem.key)}
      data-worktree-sticky-header=""
      data-worktree-sticky-header-active={isActiveStickyHost ? '' : undefined}
      data-index={vItem.index}
      ref={ctx.measureVirtualRowElement}
      className={cn(
        'left-0 right-0 z-30 bg-worktree-sidebar',
        hasHeaderTopSpacing && !isActiveStickyHost && 'pt-1',
        isActiveStickyHost ? 'sticky -top-px' : 'absolute top-0'
      )}
      style={isActiveStickyHost ? undefined : { transform: getVirtualRowTransform(vItem.start) }}
    >
      <HostSectionHeader
        row={row}
        onToggle={() => ctx.toggleGroupWithScrollAnchor(row.key)}
        onDragPointerDown={
          ctx.orderedHostIds.length > 1
            ? (e) => ctx.hostDrag.onHandlePointerDown(e, row.hostId)
            : undefined
        }
        dragging={ctx.hostDrag.state.draggingHostId === row.hostId}
      />
    </div>
  )
}

function folderLineageToggle(
  ctx: WorktreeVirtualRowContext,
  row: { lineageGroupKey?: string }
): LineageToggleHandler | undefined {
  return row.lineageGroupKey ? ctx.item.getLineageToggleHandler(row.lineageGroupKey) : undefined
}

// Header frames retain sticky positioning; each workspace owns its measured slot.
export function renderWorktreeVirtualRow(
  ctx: WorktreeVirtualRowContext,
  row: RenderRow,
  vItem: VirtualItem,
  t?: Translate
): React.JSX.Element | null {
  if (row.type === 'host-header') {
    return renderHostHeaderVirtualRow(ctx, row, vItem)
  }

  if (row.type === 'header') {
    return renderWorktreeSectionHeaderRow(
      {
        ctx: ctx.header,
        row,
        vItem,
        isActiveStickyHeader: ctx.activeStickyHeaderIndexRef.current === vItem.index,
        hasStickyHost: ctx.activeStickyHostIndexRef.current !== null,
        hasHeaderTopSpacing: shouldUseHeaderTopSpacing({
          rows: ctx.renderRows,
          index: vItem.index,
          firstHeaderIndex: ctx.firstHeaderIndex
        }),
        measureVirtualRowElement: ctx.measureVirtualRowElement
      },
      t
    )
  }

  if (row.type === 'imported-worktrees-card') {
    return renderImportedWorktreesVirtualRow({
      row,
      vItem,
      measureVirtualRowElement: ctx.measureVirtualRowElement,
      actionStateByProjectId: ctx.importedWorktreeCardActionState,
      onShow: ctx.onShowImportedWorktrees,
      onKeepHidden: ctx.onKeepImportedWorktreesHidden
    })
  }

  if (row.type === 'new-external-worktrees-inbox') {
    return renderNewExternalWorktreesInboxVirtualRow({
      row,
      vItem,
      measureVirtualRowElement: ctx.measureVirtualRowElement,
      actionState: ctx.newExternalWorktreeInboxActionState.get(row.repo.id),
      onReview: ctx.onOpenWorktreeVisibility,
      onSuppress: ctx.onOpenSuppressExternalWorktreeInbox
    })
  }

  if (row.type === 'pending-creation') {
    return renderPendingCreationVirtualRow({
      row,
      vItem,
      measureVirtualRowElement: ctx.measureVirtualRowElement
    })
  }

  const frame = ctx.projection.frames[vItem.index]
  const folder = row.type === 'folder-workspace'
  const itemWorkspaceStatus =
    !folder && ctx.groupBy === 'workspace-status'
      ? getWorkspaceStatus(row.worktree, ctx.workspaceStatuses)
      : null
  const itemKey = folder ? null : getWorktreeHostIdentity(row.worktree)
  const guidesInDraggedRange = ctx.hiddenDragRanges.some(
    ({ start, end }) => vItem.index >= start && vItem.index <= end
  )
  const sourceHidden =
    itemKey !== null && ctx.worktreeDragState.draggingWorktreeId !== null && guidesInDraggedRange
  // Only under a project header; other groupings mix projects in one list.
  const rowSurface = getProjectSidebarSurfaceProps(
    !folder && ctx.groupBy === 'repo' ? row.repo : undefined,
    'rows'
  )
  const itemPreviewOffset =
    (itemKey
      ? ctx.worktreeDragState.previewOffsetsByWorktreeId.get(
          ctx.dragUnitsByRow.get(vItem.index)?.identity ?? itemKey
        )
      : 0) ?? 0
  const activeFamily = ctx.activeFamilyRoots.has(frame.root)
  const familyHidden = ctx.hiddenDragRanges.some(
    ({ start, end }) => frame.root >= start && frame.root <= end
  )

  const rowBody = (
    <div
      className="relative"
      data-worktree-lineage-row={frame.guides ? '' : undefined}
      style={{ paddingTop: frame.before, paddingBottom: frame.closing + frame.after }}
    >
      {frame.guides && (
        <LineageGuides
          guides={frame.guides}
          before={frame.before}
          height={vItem.size}
          hidden={guidesInDraggedRange || familyHidden}
        />
      )}
      <div className={cn('relative', sourceHidden && 'pointer-events-none opacity-0')}>
        {folder
          ? renderFolderWorkspaceOption({
              ctx: ctx.folderWorkspace,
              row,
              frame,
              lineage: { onToggle: folderLineageToggle(ctx, row), childIsActive: activeFamily }
            })
          : renderWorktreeItemRow(ctx.item, row, frame, activeFamily && frame.root === vItem.index)}
      </div>
    </div>
  )

  return (
    <div
      key={vItem.key}
      role="presentation"
      data-worktree-virtual-row
      data-worktree-virtual-row-key={String(vItem.key)}
      data-worktree-virtual-row-start={vItem.start}
      data-index={vItem.index}
      ref={ctx.measureVirtualRowElement}
      data-workspace-status-drop-target={itemWorkspaceStatus ? '' : undefined}
      data-workspace-status={itemWorkspaceStatus ?? undefined}
      className={cn(
        'absolute left-0 right-0 top-0',
        activeFamily && frame.root === vItem.index && 'worktree-sidebar-family-root',
        ctx.worktreeDragState.draggingWorktreeId !== null &&
          'transition-transform duration-150 ease-out will-change-transform'
      )}
      style={{
        transform: getWorktreeVirtualRowTransform(vItem.start, itemPreviewOffset)
      }}
      onDragOver={
        itemWorkspaceStatus
          ? (event) => ctx.onWorkspaceStatusDragOver(event, itemWorkspaceStatus)
          : undefined
      }
      onDragLeave={itemWorkspaceStatus ? ctx.onWorkspaceStatusDragLeave : undefined}
      onDrop={
        itemWorkspaceStatus
          ? (event) => ctx.onWorkspaceStatusDrop(event, itemWorkspaceStatus)
          : undefined
      }
    >
      {rowSurface.style ? <div {...rowSurface}>{rowBody}</div> : rowBody}
    </div>
  )
}

/** Paint one continuous backdrop per visible active family so virtual row boundaries never show seams. */
export function renderActiveFamilyBackdrops(
  ctx: WorktreeVirtualRowContext,
  virtualItems: readonly VirtualItem[]
): React.JSX.Element[] | null {
  if (ctx.activeFamilyRoots.size === 0 || virtualItems.length === 0) {
    return null
  }
  const backdrops: React.JSX.Element[] = []
  for (const root of ctx.activeFamilyRoots) {
    const rootFrame = ctx.projection.frames[root]
    const rootRow = ctx.renderRows[root]
    if (!rootFrame || !rootRow) {
      continue
    }
    let first: VirtualItem | null = null
    let last: VirtualItem | null = null
    for (const vItem of virtualItems) {
      if (vItem.index < root) {
        continue
      }
      if (vItem.index > rootFrame.end) {
        break
      }
      if (!first) {
        first = vItem
      }
      last = vItem
    }
    if (!first || !last) {
      continue
    }
    const isClosed = rootFrame.end === root
    const includesTop = first.index === root
    const includesBottom = last.index === rootFrame.end
    const lastFrame = ctx.projection.frames[last.index]
    const top = first.start
    const height = Math.max(0, last.end - top - (includesBottom ? lastFrame.after : 0))
    const familyHidden = ctx.hiddenDragRanges.some(({ start, end }) => root >= start && root <= end)
    const rootKey = rootRow.type === 'item' ? getWorktreeHostIdentity(rootRow.worktree) : null
    const rootPreviewOffset =
      (rootKey
        ? ctx.worktreeDragState.previewOffsetsByWorktreeId.get(
            ctx.dragUnitsByRow.get(root)?.identity ?? rootKey
          )
        : 0) ?? 0
    const familyVariant =
      rootRow.type === 'item' &&
      isActiveSidebarWorkspace(rootRow.worktree, {
        worktreeId: ctx.item.activeWorktreeId,
        hostId: ctx.item.activeWorkspaceExecutionHostId
      })
        ? ctx.item.getActiveSurfaceVariant(rootRow)
        : 'primary'
    backdrops.push(
      <div
        key={`family-backdrop:${getRenderRowKey(rootRow)}`}
        aria-hidden="true"
        data-worktree-family-segment={familyVariant}
        data-worktree-family-closed={isClosed ? '' : undefined}
        className={cn(
          'pointer-events-none absolute top-0 border-x',
          familyHidden && 'opacity-0',
          includesTop && 'rounded-t-lg border-t',
          includesBottom && 'rounded-b-lg border-b',
          ctx.worktreeDragState.draggingWorktreeId !== null &&
            'transition-transform duration-150 ease-out will-change-transform'
        )}
        style={{
          left: rootFrame.left + 4,
          right: rootFrame.right,
          height,
          transform: getWorktreeVirtualRowTransform(top, rootPreviewOffset)
        }}
      />
    )
  }
  return backdrops.length > 0 ? backdrops : null
}

// Each row's host section: the index of the host header above it, or -1 (host headers and the
// rows listed before any host). Host sections are contiguous and follow the global rows.
const hostOwnerCache = new WeakMap<readonly RenderRow[], Int32Array>()

function hostOwnerIndexes(rows: readonly RenderRow[]): Int32Array {
  const cached = hostOwnerCache.get(rows)
  if (cached) {
    return cached
  }
  const owners = new Int32Array(rows.length).fill(-1)
  let owner = -1
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].type === 'host-header') {
      owner = i
    } else {
      owners[i] = owner
    }
  }
  hostOwnerCache.set(rows, owners)
  return owners
}

function branchColorAt(
  ctx: WorktreeVirtualRowContext,
  owners: Int32Array,
  index: number,
  looks: Readonly<Record<string, HostSectionLook>>
): string | undefined {
  const owner = owners[index] ?? -1
  const header = owner >= 0 ? ctx.renderRows[owner] : undefined
  return header?.type === 'host-header' ? looks[header.hostId]?.branch : undefined
}

/**
 * One continuous band per visible host branch, behind its rows, like the active-family backdrop:
 * per-row backgrounds would show seams between virtual rows.
 */
function renderHostBranchBackdrops(
  ctx: WorktreeVirtualRowContext,
  virtualItems: readonly VirtualItem[],
  owners: Int32Array,
  looks: Readonly<Record<string, HostSectionLook>>
): React.JSX.Element[] {
  const bands: React.JSX.Element[] = []
  let first: VirtualItem | null = null
  let last: VirtualItem | null = null
  let color: string | undefined
  let owner = -1
  const flush = (): void => {
    if (first && last && color) {
      bands.push(
        <div
          key={`host-branch:${owner}:${first.index}`}
          aria-hidden="true"
          data-host-branch-backdrop=""
          className="pointer-events-none absolute top-0 left-0 right-0"
          style={{
            height: Math.max(0, last.end - first.start),
            transform: getVirtualRowTransform(first.start),
            backgroundColor: color
          }}
        />
      )
    }
    first = null
    last = null
  }
  for (const vItem of virtualItems) {
    const itemOwner = owners[vItem.index] ?? -1
    const itemColor = branchColorAt(ctx, owners, vItem.index, looks)
    if (itemOwner !== owner || itemColor !== color || !itemColor) {
      flush()
      owner = itemOwner
      color = itemColor
    }
    if (itemColor) {
      first ??= vItem
      last = vItem
    }
  }
  flush()
  return bands
}

export function renderWorktreeVirtualRows(
  ctx: WorktreeVirtualRowContext,
  virtualItems: readonly VirtualItem[],
  t?: Translate,
  hostLooks: Readonly<Record<string, HostSectionLook>> = {}
): React.JSX.Element {
  const owners = hostOwnerIndexes(ctx.renderRows)
  return (
    <>
      {renderHostBranchBackdrops(ctx, virtualItems, owners, hostLooks)}
      {renderActiveFamilyBackdrops(ctx, virtualItems)}
      {virtualItems.map((vItem) => {
        const row = ctx.renderRows[vItem.index]
        if (!row) {
          return null
        }
        const rendered = renderWorktreeVirtualRow(ctx, row, vItem, t)
        const branch = branchColorAt(ctx, owners, vItem.index, hostLooks)
        // Sticky project headers and cut-out rings paint the sidebar color; inside a colored
        // branch that color is the branch's, so they blend in instead of striping it.
        return branch && rendered ? (
          <div
            key={vItem.key}
            style={{ display: 'contents', ['--worktree-sidebar' as string]: branch }}
          >
            {rendered}
          </div>
        ) : (
          rendered
        )
      })}
    </>
  )
}
