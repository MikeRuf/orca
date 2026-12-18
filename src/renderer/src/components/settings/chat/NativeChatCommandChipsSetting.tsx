// The JSON editor for composer chips (nativeChatCommandChips). The text is saved as typed so a
// later edit starts from the user's own layout; it is checked with the host's parser before Save.

import { useEffect, useId, useState } from 'react'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { parseNativeChatCommandChipsConfig } from '../../../../../shared/native-chat/command-chips/native-chat-command-chips'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Button } from '../../ui/button'
import { Label } from '../../ui/label'
import { Textarea } from '../../ui/textarea'
import type { SettingsHostScope } from '../host-scope/settings-host-scope'
import {
  getHostSettingUnsupportedNote,
  getHostSettingUpdateFailedMessage,
  useHostSetting,
  useSettingsHostLabel
} from '../host-scope/use-host-setting'

type Note = { text: string; failed: boolean }

function check(text: string): string | null {
  try {
    parseNativeChatCommandChipsConfig(text)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

export function NativeChatCommandChipsSetting({
  settings,
  updateSettings,
  hostScope,
  title,
  description
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  /** The host that runs the chips' commands for its chats. */
  hostScope: SettingsHostScope
  title: string
  description: string
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const hostLabel = useSettingsHostLabel(hostScope.target)
  const { setting, update } = useHostSetting({
    owner: hostScope.target,
    settingKey: 'nativeChatCommandChips',
    localSettings: settings,
    updateLocalSettings: updateSettings,
    updateFailedMessage: getHostSettingUpdateFailedMessage(hostLabel, t)
  })
  const saved = setting.state === 'ready' ? setting.value : null
  const [draft, setDraft] = useState<string | null>(null)
  const [note, setNote] = useState<Note | null>(null)
  const [busy, setBusy] = useState(false)
  const text = draft ?? saved ?? ''
  const dirty = draft !== null && draft !== saved

  // A save from elsewhere (another window, the sync tool) replaces an untouched editor.
  useEffect(() => {
    setDraft((current) => (current === saved ? null : current))
  }, [saved])

  const save = async (): Promise<void> => {
    const problem = check(text)
    if (problem) {
      setNote({ text: problem, failed: true })
      return
    }
    setBusy(true)
    try {
      await update(text)
      setDraft(null)
      setNote({
        text: t(
          'components.settings.nativeChat.commandChipsSaved',
          'Saved. Chats pick it up when their composer next opens.'
        ),
        failed: false
      })
    } finally {
      setBusy(false)
    }
  }

  const format = (): void => {
    const problem = check(text)
    if (problem || text.trim() === '') {
      setNote(problem ? { text: problem, failed: true } : null)
      return
    }
    setDraft(`${JSON.stringify(JSON.parse(text), null, 2)}\n`)
    setNote(null)
  }

  const disabled = saved === null || !hostScope.available
  return (
    <div className="space-y-2 pb-3">
      <Label htmlFor={id}>{title}</Label>
      <p className="text-xs text-muted-foreground">
        {setting.state === 'unsupported'
          ? getHostSettingUnsupportedNote(hostLabel, t)
          : description}
      </p>
      <Textarea
        id={id}
        value={text}
        disabled={disabled}
        onChange={(event) => {
          setDraft(event.target.value)
          setNote(null)
        }}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        rows={12}
        placeholder='{"entries": []}'
        className="min-h-40 font-mono text-xs md:text-xs"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={disabled || busy || !dirty}
          onClick={() => void save()}
        >
          {t('components.settings.nativeChat.commandChipsSave', 'Save')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={format}
        >
          {t('components.settings.nativeChat.commandChipsFormat', 'Format')}
        </Button>
        {dirty ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setDraft(null)
              setNote(null)
            }}
          >
            {t('components.settings.nativeChat.commandChipsRevert', 'Revert')}
          </Button>
        ) : null}
        {/* The result sits beside the button that caused it. */}
        {note ? (
          <span
            role="status"
            className={cn('text-xs', note.failed ? 'text-destructive' : 'text-muted-foreground')}
          >
            {note.text}
          </span>
        ) : null}
      </div>
    </div>
  )
}
