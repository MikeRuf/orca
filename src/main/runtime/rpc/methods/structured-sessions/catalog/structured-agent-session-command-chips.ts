import { defineMethod } from '../../../core'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'
import {
  CommandChipsParams,
  RunCommandChipParams
} from '../../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-params'
import { agentSessionProviderHandleChainHead } from '../../../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import type {
  NativeChatCommandChipRunResult,
  NativeChatCommandChipsResult
} from '../../../../../../shared/native-chat/command-chips/native-chat-command-chips'
import { agentSessionPinnedLaunchDirectory } from '../../../../agent-session/records/agent-session-record-launch-directory'
import {
  listNativeChatCommandChips,
  runNativeChatCommandChip,
  type NativeChatCommandChipSession
} from '../../../../../native-chat/command-chips/native-chat-command-chips-host'
import type { RpcContext } from '../../../core'

/** This host's own chip config: the commands run here, so they come from here. */
function chipsConfig(ctx: RpcContext): string | undefined {
  return ctx.runtime.requireStore().getSettings().nativeChatCommandChips
}

type Resolved = { session: NativeChatCommandChipSession } | { refused: string }

async function resolveSession(ctx: RpcContext, sessionId: string): Promise<Resolved> {
  // Why the host check: only a chat this host runs may have commands run for it here.
  const host = await requireInstalledStructuredHost(ctx, sessionId)
  const record = host.deps.store.getRecord(sessionId)
  if (!record) {
    return { refused: 'This chat has no record on its host' }
  }
  // A chat a Windows host runs inside a WSL distro would need its commands run there; not yet.
  if (record.location.wslDistro && process.platform === 'win32') {
    return { refused: 'Chips are not available yet for a WSL chat run by a Windows host' }
  }
  const cwd =
    agentSessionPinnedLaunchDirectory(record) ??
    (await host.deps.resolveWorkspacePath?.(record.location.workspaceId).catch(() => null)) ??
    ''
  // Tools key on the agent's own id (Claude's transcript id), which a chat keeps across resumes
  // only while the chain head is the same conversation; before the first turn there is none yet.
  const nativeId = agentSessionProviderHandleChainHead(record.providerHandleChain)?.handle.nativeId
  return {
    session: {
      sessionId: nativeId || sessionId,
      orcaSessionId: sessionId,
      agent: record.provider,
      cwd
    }
  }
}

export const STRUCTURED_AGENT_SESSION_COMMAND_CHIP_METHODS = [
  defineMethod({
    name: 'agentSession.commandChips',
    permission: 'workspace',
    params: CommandChipsParams,
    handler: async ({ sessionId }, ctx): Promise<NativeChatCommandChipsResult> => {
      const resolved = await resolveSession(ctx, sessionId)
      if ('refused' in resolved) {
        return { status: 'unsupported', reason: resolved.refused }
      }
      return listNativeChatCommandChips(resolved.session, chipsConfig(ctx))
    }
  }),
  defineMethod({
    name: 'agentSession.runCommandChip',
    permission: 'workspace',
    params: RunCommandChipParams,
    handler: async (
      { sessionId, chipId, choiceId, values, target },
      ctx
    ): Promise<NativeChatCommandChipRunResult> => {
      const resolved = await resolveSession(ctx, sessionId)
      if ('refused' in resolved) {
        return { status: 'refused', message: resolved.refused }
      }
      return runNativeChatCommandChip(
        resolved.session,
        { chipId, choiceId, values, ...(target ? { target } : {}) },
        chipsConfig(ctx)
      )
    }
  })
]
