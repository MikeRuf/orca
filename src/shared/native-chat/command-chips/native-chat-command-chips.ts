// Config-driven chips in the chat composer: each entry names a command-line tool, the command
// that reads its current state for a chat, and the choices (with fields) that set it. The config
// is JSON text in the host's own settings (nativeChatCommandChips), edited in Settings > Chat, so
// it is Orca's data; keeping it the same across machines is left to a tool outside Orca.
//
// Pure logic only (parsing, templates, argument building); the host runs the commands.

/** The host-owned setting, composed into GlobalSettings. */
export type NativeChatCommandChipsSettings = {
  /** Composer chips config as JSON text; blank means no chips. */
  nativeChatCommandChips?: string
}

export type NativeChatCommandChipFieldType = 'text' | 'textarea' | 'number'

export type NativeChatCommandChipField = {
  name: string
  type: NativeChatCommandChipFieldType
  label: string
  default?: string
  placeholder?: string
}

export type NativeChatCommandChipChoice = {
  id: string
  label: string
  description?: string
  fields: NativeChatCommandChipField[]
}

/** One argv element: a string, or a group that is dropped whole when a field it names is empty. */
export type NativeChatCommandChipArg = string | string[]

export type NativeChatCommandChipEntry = {
  id: string
  label: string
  icon?: string
  /** Agents whose chats show the chip; absent means every agent. */
  agents?: string[]
  /** Host platforms (Node's process.platform) the commands work on; absent means every one. */
  platforms?: string[]
  /** Extra environment for both commands; a leading ~/ expands to the host's home. */
  env?: Record<string, string>
  status?: {
    run: NativeChatCommandChipArg[]
    /** Chip text, from the status command's JSON output, e.g. "{mode}". */
    text?: string
    /** Which choice is current, e.g. "{mode}"; field values come from keys of the same name. */
    choice?: string
  }
  choices: NativeChatCommandChipChoice[]
  run: NativeChatCommandChipArg[]
  /** What new chats start with, for a tool that has such a default: the chip then offers
   *  "This chat" and "New chats". {choice} and the fields work as in run. */
  default?: {
    run: NativeChatCommandChipArg[]
    /** The default's choice id, from the same status output, e.g. "{global_mode}". */
    choice?: string
  }
}

/** Which setting a run changes: the chat's own, or the default new chats start with. */
export type NativeChatCommandChipTarget = 'chat' | 'default'

export type NativeChatCommandChipsConfig = { entries: NativeChatCommandChipEntry[] }

/** What a chat's composer gets for one entry: no commands, only what it shows and can send. */
export type NativeChatCommandChipView = {
  id: string
  label: string
  icon?: string
  choices: NativeChatCommandChipChoice[]
  /** Chip text after the label; null when the status command failed or there is none. */
  statusText: string | null
  statusError?: string
  currentChoice: string | null
  /** Current field values read from the status output, by field name. */
  values: Record<string, string>
  /** Whether the entry can also set the default for new chats. */
  hasDefault: boolean
  /** The default's current choice id; null when unknown or the entry has none. */
  defaultChoice: string | null
}

export type NativeChatCommandChipsResult =
  | { status: 'ok'; chips: NativeChatCommandChipView[] }
  | { status: 'unsupported'; reason: string }
  | { status: 'invalid'; message: string }

export type NativeChatCommandChipRunResult =
  | { status: 'ran'; exitCode: number; output: string; chip: NativeChatCommandChipView | null }
  | { status: 'refused'; message: string }

const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/i
const FIELD_TYPES: NativeChatCommandChipFieldType[] = ['text', 'textarea', 'number']
export const NATIVE_CHAT_COMMAND_CHIP_MAX_VALUE = 4000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function str(value: unknown, where: string, max = 400): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    throw new Error(`${where} must be a non-empty string`)
  }
  return value
}

function optionalStr(value: unknown, where: string, max = 400): string | undefined {
  return value === undefined ? undefined : str(value, where, max)
}

function args(value: unknown, where: string): NativeChatCommandChipArg[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${where} must be a non-empty array`)
  }
  return value.map((item, index) => {
    if (typeof item === 'string') {
      return item
    }
    if (Array.isArray(item) && item.length > 0 && item.every((part) => typeof part === 'string')) {
      return item as string[]
    }
    throw new Error(`${where}[${index}] must be a string or an array of strings`)
  })
}

function stringList(value: unknown, where: string): string[] | undefined {
  if (value === undefined) {
    return undefined
  }
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new Error(`${where} must be an array of strings`)
  }
  return value as string[]
}

function field(value: unknown, where: string): NativeChatCommandChipField {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object`)
  }
  const name = str(value.name, `${where}.name`, 64)
  if (!ID.test(name) || name === 'choice' || name === 'sessionId' || name === 'cwd') {
    throw new Error(`${where}.name ${JSON.stringify(name)} is not a usable field name`)
  }
  const type = value.type ?? 'text'
  if (!FIELD_TYPES.includes(type as NativeChatCommandChipFieldType)) {
    throw new Error(`${where}.type must be one of ${FIELD_TYPES.join(', ')}`)
  }
  const fallback = value.default
  return {
    name,
    type: type as NativeChatCommandChipFieldType,
    label: str(value.label ?? name, `${where}.label`),
    ...(fallback === undefined ? {} : { default: String(fallback) }),
    ...(value.placeholder === undefined
      ? {}
      : { placeholder: str(value.placeholder, `${where}.placeholder`) })
  }
}

function entry(value: unknown, where: string): NativeChatCommandChipEntry {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object`)
  }
  const id = str(value.id, `${where}.id`, 64)
  if (!ID.test(id)) {
    throw new Error(`${where}.id ${JSON.stringify(id)} may hold only letters, digits, . _ -`)
  }
  if (!Array.isArray(value.choices) || value.choices.length === 0) {
    throw new Error(`${where}.choices must be a non-empty array`)
  }
  const choices = value.choices.map((choice, index): NativeChatCommandChipChoice => {
    const at = `${where}.choices[${index}]`
    if (!isRecord(choice)) {
      throw new Error(`${at} must be an object`)
    }
    const fields = choice.fields === undefined ? [] : choice.fields
    if (!Array.isArray(fields)) {
      throw new Error(`${at}.fields must be an array`)
    }
    return {
      id: str(choice.id, `${at}.id`, 64),
      label: str(choice.label ?? choice.id, `${at}.label`),
      ...(choice.description === undefined
        ? {}
        : { description: str(choice.description, `${at}.description`, 1000) }),
      fields: fields.map((item, fieldIndex) => field(item, `${at}.fields[${fieldIndex}]`))
    }
  })
  let env: Record<string, string> | undefined
  if (value.env !== undefined) {
    if (!isRecord(value.env) || !Object.values(value.env).every((v) => typeof v === 'string')) {
      throw new Error(`${where}.env must map names to strings`)
    }
    env = value.env as Record<string, string>
  }
  let status: NativeChatCommandChipEntry['status']
  if (value.status !== undefined) {
    if (!isRecord(value.status)) {
      throw new Error(`${where}.status must be an object`)
    }
    status = {
      run: args(value.status.run, `${where}.status.run`),
      ...(value.status.text === undefined
        ? {}
        : { text: str(value.status.text, `${where}.status.text`) }),
      ...(value.status.choice === undefined
        ? {}
        : { choice: str(value.status.choice, `${where}.status.choice`) })
    }
  }
  let fallback: NativeChatCommandChipEntry['default']
  if (value.default !== undefined) {
    if (!isRecord(value.default)) {
      throw new Error(`${where}.default must be an object`)
    }
    fallback = {
      run: args(value.default.run, `${where}.default.run`),
      ...(value.default.choice === undefined
        ? {}
        : { choice: str(value.default.choice, `${where}.default.choice`) })
    }
  }
  const agents = stringList(value.agents, `${where}.agents`)
  const platforms = stringList(value.platforms, `${where}.platforms`)
  return {
    id,
    label: str(value.label ?? id, `${where}.label`),
    ...(optionalStr(value.icon, `${where}.icon`, 64) ? { icon: value.icon as string } : {}),
    ...(agents ? { agents } : {}),
    ...(platforms ? { platforms } : {}),
    ...(env ? { env } : {}),
    ...(status ? { status } : {}),
    choices,
    run: args(value.run, `${where}.run`),
    ...(fallback ? { default: fallback } : {})
  }
}

/** Parse the setting's text; throws with the path of the first bad value. Blank means no chips. */
export function parseNativeChatCommandChipsConfig(text: string): NativeChatCommandChipsConfig {
  if (text.trim() === '') {
    return { entries: [] }
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    throw new Error(`not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  const list = Array.isArray(raw) ? raw : isRecord(raw) ? raw.entries : undefined
  if (!Array.isArray(list)) {
    throw new Error('expected an array of entries, or {"entries": [...]}')
  }
  const entries = list.map((item, index) => entry(item, `entries[${index}]`))
  const ids = new Set<string>()
  for (const item of entries) {
    if (ids.has(item.id)) {
      throw new Error(`entry id ${JSON.stringify(item.id)} appears twice`)
    }
    ids.add(item.id)
  }
  return { entries }
}

const VARIABLE = /\{([A-Za-z0-9_.-]+)\}/g

function display(value: unknown): string {
  if (value === undefined || value === null) {
    return ''
  }
  if (Array.isArray(value)) {
    return value.map(display).join(', ')
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

/** Replace each {name} with its value; unknown names become empty. */
export function expandNativeChatCommandChipTemplate(
  template: string,
  values: Record<string, unknown>
): string {
  return template.replace(VARIABLE, (_, name: string) => display(values[name]))
}

/** Build argv: a group whose {variables} are all empty or unknown is dropped whole, which is how
 *  an optional flag such as ["--wait", "{wait}"] disappears when its field is left blank. */
export function buildNativeChatCommandChipArgv(
  template: NativeChatCommandChipArg[],
  values: Record<string, unknown>,
  home: string
): string[] {
  const expandHome = (arg: string): string =>
    arg === '~' ? home : arg.startsWith('~/') ? `${home}/${arg.slice(2)}` : arg
  const out: string[] = []
  for (const item of template) {
    if (typeof item === 'string') {
      out.push(expandHome(expandNativeChatCommandChipTemplate(item, values)))
      continue
    }
    const names = item.flatMap((part) => [...part.matchAll(VARIABLE)].map((match) => match[1]))
    if (names.some((name) => display(values[name]).trim() === '')) {
      continue
    }
    out.push(...item.map((part) => expandHome(expandNativeChatCommandChipTemplate(part, values))))
  }
  return out
}

/** Whether an entry belongs in a chat of this agent on this host platform. */
export function nativeChatCommandChipApplies(
  item: NativeChatCommandChipEntry,
  agent: string,
  platform: string
): boolean {
  return (
    (!item.agents || item.agents.includes(agent)) &&
    (!item.platforms || item.platforms.includes(platform))
  )
}

/** The values a run may use: only the chosen choice's own fields, as strings, length-capped. */
export function nativeChatCommandChipRunValues(
  choice: NativeChatCommandChipChoice,
  submitted: Record<string, string>
): Record<string, string> {
  const values: Record<string, string> = {}
  for (const item of choice.fields) {
    const value = submitted[item.name]
    if (typeof value !== 'string') {
      continue
    }
    if (value.length > NATIVE_CHAT_COMMAND_CHIP_MAX_VALUE) {
      throw new Error(`${item.label} is too long`)
    }
    if (item.type === 'number' && value.trim() !== '' && !Number.isFinite(Number(value))) {
      throw new Error(`${item.label} must be a number`)
    }
    values[item.name] = value
  }
  return values
}
