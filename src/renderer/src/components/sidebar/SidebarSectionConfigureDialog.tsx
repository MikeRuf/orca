import React, { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import {
  RECENT_TABS_HISTORY_LIMIT,
  setRecentTabsConfig,
  useRecentTabsConfig
} from '@/lib/recent-tabs-config'
import { ColorField } from './worktree-list/host-appearance/HostAppearanceDialog'
import {
  HEADER_FONT_SIZE_MAX,
  HEADER_FONT_SIZE_MIN,
  setSidebarSectionHeaderLook,
  useSidebarSectionHeaderLook,
  type SidebarSectionHeaderId,
  type SidebarSectionHeaderLook
} from './sidebar-section-header-look'

/**
 * A number field that saves every valid value as it is typed, so the sidebar beside the dialog
 * previews it, and shows the saved value again once it loses focus (an empty or bad draft).
 */
function NumberField({
  id,
  label,
  value,
  min,
  max,
  placeholder,
  disabled,
  onCommit
}: {
  id: string
  label: string
  value: number | undefined
  min: number
  max: number
  placeholder?: string
  disabled?: boolean
  onCommit: (value: number | undefined) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState(value === undefined ? '' : String(value))
  useEffect(() => setDraft(value === undefined ? '' : String(value)), [value])
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="min-w-0 flex-1 text-sm">
        {label}
      </label>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        step={1}
        value={draft}
        placeholder={placeholder}
        disabled={disabled}
        className="h-7 w-20 text-right"
        onChange={(event) => {
          const text = event.target.value
          setDraft(text)
          const n = Number(text)
          if (text.trim() === '') {
            // Only an optional field (one with a placeholder) may go back to its default.
            if (placeholder !== undefined) {
              onCommit(undefined)
            }
          } else if (Number.isInteger(n) && n >= min && n <= max) {
            onCommit(n)
          }
        }}
        onBlur={() => setDraft(value === undefined ? '' : String(value))}
      />
    </div>
  )
}

function RecentTabsFields(): React.JSX.Element {
  const t = useTranslate()
  const config = useRecentTabsConfig()
  return (
    <section className="space-y-2">
      <div className="text-xs font-medium text-muted-foreground">
        {t('auto.components.sidebar.SidebarSectionConfigureDialog.recentList', 'List')}
      </div>
      <NumberField
        id="recent-tabs-shown"
        label={t('auto.components.sidebar.SidebarSectionConfigureDialog.shown', 'Tabs shown')}
        value={config.shown}
        min={1}
        max={RECENT_TABS_HISTORY_LIMIT}
        onCommit={(shown) => setRecentTabsConfig({ shown })}
      />
      <div className="flex items-center gap-2">
        <label htmlFor="recent-tabs-show-more" className="min-w-0 flex-1 text-sm">
          {t('auto.components.sidebar.SidebarSectionConfigureDialog.showMore', 'Show more button')}
        </label>
        <Switch
          id="recent-tabs-show-more"
          checked={config.showMore}
          onCheckedChange={(showMore) => setRecentTabsConfig({ showMore })}
        />
      </div>
      <NumberField
        id="recent-tabs-step"
        label={t(
          'auto.components.sidebar.SidebarSectionConfigureDialog.step',
          'Tabs added per click'
        )}
        value={config.step}
        min={1}
        max={RECENT_TABS_HISTORY_LIMIT}
        disabled={!config.showMore}
        onCommit={(step) => setRecentTabsConfig({ step })}
      />
      <p className="text-[11px] text-muted-foreground">
        {t(
          'auto.components.sidebar.SidebarSectionConfigureDialog.historyNote',
          'Orca remembers your last {{value0}} tabs.',
          { value0: RECENT_TABS_HISTORY_LIMIT }
        )}
      </p>
    </section>
  )
}

/** Right-click a sidebar section header, Configure…: its look and, for Recent tabs, the list size. */
export function SidebarSectionConfigureDialog({
  open,
  onOpenChange,
  headerId,
  title,
  defaultFontSize
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  headerId: SidebarSectionHeaderId
  title: string
  /** The header's built-in title size, shown as the font size field's placeholder. */
  defaultFontSize: number
}): React.JSX.Element {
  const t = useTranslate()
  const look = useSidebarSectionHeaderLook(headerId) ?? {}
  // Changes apply as they are made: the sidebar beside the dialog is the preview.
  const update = (patch: Partial<SidebarSectionHeaderLook>): void =>
    setSidebarSectionHeaderLook(headerId, { ...look, ...patch })
  const reset = (): void => {
    setSidebarSectionHeaderLook(headerId, null)
    if (headerId === 'recents') {
      setRecentTabsConfig(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t(
              'auto.components.sidebar.SidebarSectionConfigureDialog.title',
              'Configure {{value0}}',
              {
                value0: title
              }
            )}
          </DialogTitle>
          <DialogDescription>
            {t(
              'auto.components.sidebar.SidebarSectionConfigureDialog.description',
              'Saved on this computer only.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {headerId === 'recents' ? <RecentTabsFields /> : null}
          <section className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground">
              {t('auto.components.sidebar.SidebarSectionConfigureDialog.header', 'Header')}
            </div>
            <NumberField
              id={`section-header-${headerId}-font-size`}
              label={t(
                'auto.components.sidebar.SidebarSectionConfigureDialog.fontSize',
                'Font size (px)'
              )}
              value={look.fontSize}
              min={HEADER_FONT_SIZE_MIN}
              max={HEADER_FONT_SIZE_MAX}
              placeholder={String(defaultFontSize)}
              onCommit={(fontSize) => update({ fontSize })}
            />
            <ColorField
              id={`section-header-${headerId}-color`}
              label={t('auto.components.sidebar.SidebarSectionConfigureDialog.color', 'Text color')}
              value={look.color}
              fallback="#888888"
              onChange={(color) => update({ color })}
            />
            <ColorField
              id={`section-header-${headerId}-background`}
              label={t(
                'auto.components.sidebar.SidebarSectionConfigureDialog.background',
                'Background'
              )}
              value={look.background}
              fallback="#2563eb"
              onChange={(background) => update({ background })}
            />
          </section>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={reset}>
            {t('auto.components.sidebar.SidebarSectionConfigureDialog.reset', 'Reset')}
          </Button>
          <Button onClick={() => onOpenChange(false)}>
            {t('auto.components.sidebar.SidebarSectionConfigureDialog.done', 'Done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
