import React from 'react'
import { Check } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  HOST_COLOR_PRESETS,
  HOST_HEADER_SIZES,
  HOST_ICON_IDS,
  normalizeHexColor,
  presetLook,
  readableTextColor,
  type HostHeaderSize,
  type HostSectionLook
} from './host-section-appearance'
import {
  setHostHeaderSize,
  setHostSectionLook,
  useHostSectionAppearance
} from './host-section-appearance-store'
import { HOST_ICON_LABELS, HOST_ICONS } from './host-section-look-ui'

/** The sidebar's own background as hex, so preset tints suit the active theme. */
function sidebarBackground(): string {
  const root = document.documentElement
  const value = getComputedStyle(root).getPropertyValue('--worktree-sidebar')
  return normalizeHexColor(value) ?? (root.classList.contains('dark') ? '#2a2a2a' : '#f5f5f5')
}

export function ColorField({
  id,
  label,
  value,
  fallback,
  onChange
}: {
  id: string
  label: string
  value: string | undefined
  fallback: string
  onChange: (value: string | undefined) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="color"
        value={value ?? fallback}
        onChange={(event) => onChange(event.target.value)}
        className="h-7 w-10 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0.5"
      />
      <label htmlFor={id} className="min-w-0 flex-1 text-sm">
        {label}
        <span className="ml-2 font-mono text-[11px] text-muted-foreground">
          {value ?? t('auto.components.sidebar.HostAppearanceDialog.colorDefault', 'default')}
        </span>
      </label>
      {value ? (
        <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => onChange(undefined)}>
          {t('auto.components.sidebar.HostAppearanceDialog.clearColor', 'Clear')}
        </Button>
      ) : null}
    </div>
  )
}

export function HostAppearanceDialog({
  open,
  onOpenChange,
  hostId,
  label
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  hostId: string
  label: string
}): React.JSX.Element {
  const t = useTranslate()
  const appearance = useHostSectionAppearance()
  const look: HostSectionLook = appearance.hosts[hostId] ?? {}
  // Changes apply as they are made: the sidebar beside the dialog is the preview.
  const update = (patch: Partial<HostSectionLook>): void =>
    setHostSectionLook(hostId, { ...look, ...patch })
  const sizeLabels: Record<HostHeaderSize, string> = {
    compact: t('auto.components.sidebar.HostAppearanceDialog.sizeCompact', 'Compact'),
    large: t('auto.components.sidebar.HostAppearanceDialog.sizeLarge', 'Large'),
    'x-large': t('auto.components.sidebar.HostAppearanceDialog.sizeExtraLarge', 'Extra large')
  }
  const activeIcon = look.icon ?? 'server'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t('auto.components.sidebar.HostAppearanceDialog.title', 'Appearance of {{value0}}', {
              value0: label
            })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'auto.components.sidebar.HostAppearanceDialog.description',
              'The header color, the background of everything under the open header, and the icon. Saved on this computer only.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground">
              {t('auto.components.sidebar.HostAppearanceDialog.presets', 'Color pair')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {HOST_COLOR_PRESETS.map((preset) => {
                const pair = presetLook(preset.base, sidebarBackground())
                const selected = look.header === pair.header && look.branch === pair.branch
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={preset.label}
                    aria-pressed={selected}
                    onClick={() => update(pair)}
                    className={cn(
                      'flex size-8 flex-col overflow-hidden rounded-md border border-border transition-shadow',
                      selected && 'ring-2 ring-ring ring-offset-1 ring-offset-background'
                    )}
                  >
                    <span
                      className="flex h-1/2 w-full items-center justify-center"
                      style={{
                        backgroundColor: pair.header,
                        color: readableTextColor(pair.header)
                      }}
                    >
                      {selected ? <Check className="size-3" /> : null}
                    </span>
                    <span className="h-1/2 w-full" style={{ backgroundColor: pair.branch }} />
                  </button>
                )
              })}
            </div>
            <div className="space-y-1.5 pt-1">
              <ColorField
                id="host-appearance-header"
                label={t('auto.components.sidebar.HostAppearanceDialog.headerColor', 'Header')}
                value={look.header}
                fallback="#1e40af"
                onChange={(header) => update({ header })}
              />
              <ColorField
                id="host-appearance-branch"
                label={t(
                  'auto.components.sidebar.HostAppearanceDialog.branchColor',
                  'Branch background'
                )}
                value={look.branch}
                fallback={sidebarBackground()}
                onChange={(branch) => update({ branch })}
              />
            </div>
          </section>

          <section className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground">
              {t('auto.components.sidebar.HostAppearanceDialog.icon', 'Icon')}
            </div>
            <div className="grid grid-cols-8 gap-1">
              {HOST_ICON_IDS.map((id) => {
                const Icon = HOST_ICONS[id]
                const selected = activeIcon === id
                return (
                  <button
                    key={id}
                    type="button"
                    title={HOST_ICON_LABELS[id]}
                    aria-label={HOST_ICON_LABELS[id]}
                    aria-pressed={selected}
                    onClick={() => update({ icon: id })}
                    className={cn(
                      'flex h-8 items-center justify-center rounded-md border border-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
                      selected && 'border-border bg-accent text-foreground'
                    )}
                  >
                    <Icon className="size-4" />
                  </button>
                )
              })}
            </div>
          </section>

          <section className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground">
              {t(
                'auto.components.sidebar.HostAppearanceDialog.headerSize',
                'Header size (all hosts)'
              )}
            </div>
            <ToggleGroup
              type="single"
              value={appearance.headerSize}
              onValueChange={(value) => {
                if (value) {
                  setHostHeaderSize(value as HostHeaderSize)
                }
              }}
              variant="outline"
              size="sm"
              className="w-full justify-stretch"
            >
              {HOST_HEADER_SIZES.map((size) => (
                <ToggleGroupItem key={size} value={size} className="grow basis-0 text-xs">
                  {sizeLabels[size]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={() => setHostSectionLook(hostId, null)}>
            {t('auto.components.sidebar.HostAppearanceDialog.reset', 'Reset this host')}
          </Button>
          <Button onClick={() => onOpenChange(false)}>
            {t('auto.components.sidebar.HostAppearanceDialog.done', 'Done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
