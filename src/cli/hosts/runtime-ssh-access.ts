import type { PublicKnownRuntimeEnvironment } from '../../shared/remote-runtime/host-catalog/runtime-environments'
import type { RuntimeRpcSuccess } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { getOptionalPositiveIntegerFlag, getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  ambiguousSshTargets,
  fetchSshTargetSummaries,
  findSshTargetByName,
  type SshTargetSummary
} from './host-selector-alternatives'

const UNSUPPORTED_MESSAGE =
  'This Orca runtime cannot route a paired server through SSH. Run this on a computer with the Orca desktop app open, after updating Orca there.'

/** The desktop Orca listener; a server started with `orca serve --port` needs --port. */
export const DEFAULT_SSH_ACCESS_REMOTE_PORT = 6768
// Linking connects the SSH host, opens the tunnel and verifies the server behind it.
const SSH_ACCESS_TIMEOUT_MS = 3 * 60_000

async function callSshAccess(
  { client }: HandlerContext,
  method: string,
  params: Record<string, unknown>
): Promise<RuntimeRpcSuccess<PublicKnownRuntimeEnvironment>> {
  try {
    return await client.call<PublicKnownRuntimeEnvironment>(method, params, {
      timeoutMs: SSH_ACCESS_TIMEOUT_MS
    })
  } catch (error) {
    if (error instanceof RuntimeClientError && error.code === 'method_not_found') {
      throw new RuntimeClientError('incompatible_runtime', UNSUPPORTED_MESSAGE)
    }
    if (error instanceof Error && error.message.includes('environment_ssh_access_unavailable')) {
      throw new RuntimeClientError('incompatible_runtime', UNSUPPORTED_MESSAGE)
    }
    throw error
  }
}

async function resolveSshTarget(context: HandlerContext, name: string): Promise<SshTargetSummary> {
  const { targets } = await fetchSshTargetSummaries<SshTargetSummary>(context.client)
  const matched = findSshTargetByName(targets, name)
  if (matched) {
    return matched
  }
  const ambiguous = ambiguousSshTargets(targets, name)
  if (ambiguous.length > 0) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Ambiguous SSH host in --ssh-host ${name}: ${ambiguous.length} hosts share that name. Use the host id.`,
      { knownSshTargets: ambiguous }
    )
  }
  throw new RuntimeClientError(
    'invalid_argument',
    `Unknown SSH host in --ssh-host ${name}: this Orca has no SSH host with that name or id. Run \`orca host list\` to see them, or add one in Settings > SSH hosts.`,
    { knownSshTargets: targets }
  )
}

export const RUNTIME_SSH_ACCESS_HANDLERS: Record<string, CommandHandler> = {
  'environment ssh-link': async (context) => {
    const selector = getRequiredStringFlag(context.flags, 'environment')
    const remotePort =
      getOptionalPositiveIntegerFlag(context.flags, 'port') ?? DEFAULT_SSH_ACCESS_REMOTE_PORT
    if (remotePort > 65_535) {
      throw new RuntimeClientError('invalid_argument', 'Invalid port for --port')
    }
    const target = await resolveSshTarget(context, getRequiredStringFlag(context.flags, 'ssh-host'))
    const response = await callSshAccess(context, 'environmentSshAccess.link', {
      selector,
      sshTargetId: target.id,
      remotePort
    })
    printResult(
      response,
      context.json,
      (environment) =>
        `${environment.name} now connects through SSH host ${target.label} (server port ${remotePort}).`
    )
  },
  'environment ssh-unlink': async (context) => {
    const response = await callSshAccess(context, 'environmentSshAccess.unlink', {
      selector: getRequiredStringFlag(context.flags, 'environment')
    })
    printResult(
      response,
      context.json,
      (environment) => `${environment.name} no longer connects through SSH.`
    )
  }
}
