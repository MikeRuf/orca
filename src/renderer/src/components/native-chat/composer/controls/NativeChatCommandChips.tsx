// Config-driven composer chips (Settings > Chat > Composer chips, on the chat's host): each shows a
// tool's current state for this chat, e.g. "Surveys: mike-ai", and opens a form that sets it, for
// this chat or, when the entry has a default, for new chats.
// A fork feature: the plugin API has no composer contribution point.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bot,
  MessageCircleQuestion,
  Settings2,
  SquareTerminal,
  Terminal,
  Wrench,
  type LucideIcon
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { supportsStructuredAgentSessionCommandChips } from '@/runtime/native-chat/host-capabilities/structured-agent-session-host-support'
import type {
  NativeChatCommandChipRunResult,
  NativeChatCommandChipsResult,
  NativeChatCommandChipTarget,
  NativeChatCommandChipView
} from '../../../../../../shared/native-chat/command-chips/native-chat-command-chips'
import type { NativeChatStructuredComposerTransport } from '../submit/native-chat-structured-composer-transport'
import type { NativeChatComposerControl } from './NativeChatComposerToolbar'

const ICONS: Record<string, LucideIcon> = {
  'message-circle-question': MessageCircleQuestion,
  terminal: Terminal,
  wrench: Wrench,
  settings: Settings2,
  bot: Bot
}

type Note = { text: string; failed: boolean; detail?: string }

function NativeChatCommandChip({
  chip,
  sessionId,
  environmentId,
  onChanged
}: {
  chip: NativeChatCommandChipView
  sessionId: string
  environmentId: string
  onChanged: (next: NativeChatCommandChipView) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<NativeChatCommandChipTarget>('chat')
  const [choiceId, setChoiceId] = useState<string>(chip.currentChoice ?? chip.choices[0]!.id)
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note | null>(null)
  const Icon = ICONS[chip.icon ?? ''] ?? SquareTerminal
  const choice = chip.choices.find((c) => c.id === choiceId) ?? chip.choices[0]!

  // Opening starts from what is in force now, so Apply never resets a field the user did not touch.
  const reset = useCallback((): void => {
    setTarget('chat')
    setChoiceId(chip.currentChoice ?? chip.choices[0]!.id)
    const next: Record<string, string> = {}
    for (const c of chip.choices) {
      for (const f of c.fields) {
        next[f.name] = chip.values[f.name] ?? f.default ?? ''
      }
    }
    setValues(next)
    setNote(null)
  }, [chip])

  const apply = async (): Promise<void> => {
    setBusy(true)
    setNote(null)
    const own = Object.fromEntries(choice.fields.map((f) => [f.name, values[f.name] ?? '']))
    try {
      const result = await callStructuredAgentSession<NativeChatCommandChipRunResult>(
        runtimeTargetForOwnerEnvironment(environmentId || null),
        'agentSession.runCommandChip',
        { sessionId, chipId: chip.id, choiceId: choice.id, values: own, target }
      )
      if (result.status === 'refused') {
        setNote({ text: result.message, failed: true })
      } else {
        if (result.chip) {
          onChanged(result.chip)
        }
        setNote(
          result.exitCode === 0
            ? {
                text: t('components.native-chat.commandChips.applied', 'Applied'),
                failed: false,
                ...(result.output ? { detail: result.output } : {})
              }
            : {
                text: t('components.native-chat.commandChips.failed', 'The command failed'),
                failed: true,
                detail: result.output || `exit ${result.exitCode}`
              }
        )
      }
    } catch (error) {
      setNote({
        text: t('components.native-chat.commandChips.unreachable', 'Could not reach the host'),
        failed: true,
        detail: error instanceof Error ? error.message : String(error)
      })
    } finally {
      setBusy(false)
    }
  }

  const status = chip.statusText ?? (chip.statusError ? '?' : null)
  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        if (value) {
          reset()
        }
        setOpen(value)
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-expanded={open}
          title={chip.statusError ?? `${chip.label}${status ? `: ${status}` : ''}`}
          className="flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11"
          onMouseDown={(event) => event.preventDefault()}
        >
          <Icon className="size-4 shrink-0" />
          <span data-composer-label className="whitespace-nowrap">
            {chip.label}
            {status ? (
              <>
                {': '}
                <span className={cn('text-foreground', chip.statusError && 'text-destructive')}>
                  {status}
                </span>
              </>
            ) : null}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={chip.label}
        side="top"
        align="start"
        sideOffset={8}
        className="w-80 p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className="flex max-h-[min(32rem,70vh)] flex-col gap-3 overflow-y-auto p-3 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-foreground">{chip.label}</span>
            {chip.statusError ? (
              <span className="truncate text-destructive" title={chip.statusError}>
                {t('components.native-chat.commandChips.statusFailed', 'Status unavailable')}
              </span>
            ) : null}
          </div>
          {chip.hasDefault ? (
            <div
              role="radiogroup"
              aria-label={t('components.native-chat.commandChips.applyTo', 'Apply to')}
              className="flex rounded-md border border-border p-0.5"
            >
              {(['chat', 'default'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={target === value}
                  onClick={() => {
                    setTarget(value)
                    setNote(null)
                    const start = value === 'chat' ? chip.currentChoice : chip.defaultChoice
                    if (start) {
                      setChoiceId(start)
                    }
                  }}
                  className={cn(
                    'flex-1 rounded px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    target === value
                      ? 'bg-accent font-medium text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent/50'
                  )}
                >
                  {value === 'chat'
                    ? t('components.native-chat.commandChips.thisChat', 'This chat')
                    : t('components.native-chat.commandChips.newChats', 'New chats')}
                </button>
              ))}
            </div>
          ) : null}
          <div role="radiogroup" aria-label={chip.label} className="flex flex-col gap-1">
            {chip.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={c.id === choice.id}
                onClick={() => setChoiceId(c.id)}
                className={cn(
                  'flex flex-col items-start rounded-md border px-2.5 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  c.id === choice.id
                    ? 'border-ring bg-accent text-accent-foreground'
                    : 'border-border hover:bg-accent/50'
                )}
              >
                <span className="flex items-center gap-1.5 font-medium">
                  {c.label}
                  {c.id === chip.currentChoice ? (
                    <span className="rounded-sm bg-muted px-1 py-px text-2xs text-muted-foreground">
                      {t('components.native-chat.commandChips.current', 'current')}
                    </span>
                  ) : null}
                  {chip.hasDefault && c.id === chip.defaultChoice ? (
                    <span className="rounded-sm bg-muted px-1 py-px text-2xs text-muted-foreground">
                      {t('components.native-chat.commandChips.default', 'new chats')}
                    </span>
                  ) : null}
                </span>
                {c.description ? (
                  <span className="text-muted-foreground">{c.description}</span>
                ) : null}
              </button>
            ))}
          </div>
          {choice.fields.map((f) => {
            const id = `chip-${chip.id}-${f.name}`
            const common = {
              id,
              value: values[f.name] ?? '',
              placeholder: f.placeholder,
              onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                setValues((previous) => ({ ...previous, [f.name]: event.target.value }))
            }
            return (
              <label key={f.name} htmlFor={id} className="flex flex-col gap-1">
                <span className="text-muted-foreground">{f.label}</span>
                {f.type === 'textarea' ? (
                  <Textarea {...common} rows={3} className="min-h-16 text-xs md:text-xs" />
                ) : (
                  <Input
                    {...common}
                    type={f.type === 'number' ? 'number' : 'text'}
                    className="h-8 text-xs md:text-xs"
                  />
                )}
              </label>
            )
          })}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" disabled={busy} onClick={() => void apply()}>
                {busy
                  ? t('components.native-chat.commandChips.applying', 'Applying…')
                  : t('components.native-chat.commandChips.apply', 'Apply')}
              </Button>
              {/* The result sits beside the button that caused it. */}
              {note ? (
                <span
                  role="status"
                  className={cn(note.failed ? 'text-destructive' : 'text-muted-foreground')}
                >
                  {note.text}
                </span>
              ) : null}
            </div>
            {note?.detail ? (
              <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-md bg-muted px-2 py-1.5 font-mono text-2xs text-muted-foreground">
                {note.detail}
              </pre>
            ) : null}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** The chat's chips, read from its host when the composer mounts and again on each change. */
export function useNativeChatCommandChips(
  transport: NativeChatStructuredComposerTransport | null | undefined
): NativeChatComposerControl[] {
  const sessionId = transport && transport.sessionPending !== true ? transport.sessionId : null
  const environmentId = transport?.runtimeEnvironmentId ?? ''
  const [chips, setChips] = useState<NativeChatCommandChipView[]>([])
  const live = useRef(0)

  useEffect(() => {
    const run = ++live.current
    setChips([])
    if (!sessionId) {
      return
    }
    const target = runtimeTargetForOwnerEnvironment(environmentId || null)
    void supportsStructuredAgentSessionCommandChips(target)
      .then((yes) =>
        yes
          ? callStructuredAgentSession<NativeChatCommandChipsResult>(
              target,
              'agentSession.commandChips',
              { sessionId }
            )
          : null
      )
      .then((result) => {
        if (run === live.current && result?.status === 'ok') {
          setChips(result.chips)
        } else if (result?.status === 'invalid') {
          console.warn('[command-chips]', result.message)
        }
      })
      .catch(() => undefined)
  }, [sessionId, environmentId])

  return useMemo(
    () =>
      sessionId
        ? chips.map((chip) => ({
            id: `command-chip-${chip.id}`,
            priority: 3,
            content: (
              <NativeChatCommandChip
                chip={chip}
                sessionId={sessionId}
                environmentId={environmentId}
                onChanged={(next) =>
                  setChips((previous) => previous.map((c) => (c.id === next.id ? next : c)))
                }
              />
            )
          }))
        : [],
    [chips, sessionId, environmentId]
  )
}
