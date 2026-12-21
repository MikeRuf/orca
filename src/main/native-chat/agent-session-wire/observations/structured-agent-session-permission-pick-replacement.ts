import type { AgentChatPermissionChoice } from '../../../../shared/agent-launch/permissions/agent-chat-permission-mode'
import {
  agentChatPermissionModes,
  savedChatPermissionMode
} from '../../../../shared/agent-launch/permissions/agent-chat-permission-support'
import type { StructuredAgentSessionAdapter } from '../providers/structured-agent-session-adapter'

/** Whether a permission pick makes the next send replace this chat's running agent, ending its
 *  background work. An adapter that gives no answer can't switch a running agent; one that does
 *  switches live, so only a saved pick it could not apply still replaces the agent. */
export function permissionPickReplacesAgent(
  adapter: Pick<StructuredAgentSessionAdapter, 'permissionModeRequiresAcquisition'> | undefined,
  chat: { sessionId: string; provider: string; saved?: string }
): boolean {
  const support = agentChatPermissionModes(chat.provider)
  if (!adapter || !support) {
    return false
  }
  const requires = (mode: AgentChatPermissionChoice): boolean | undefined =>
    adapter.permissionModeRequiresAcquisition?.(chat.sessionId, mode)
  return (
    support.modes.some((mode) => requires(mode) === undefined) ||
    requires(savedChatPermissionMode(support, chat.saved)) === true
  )
}
