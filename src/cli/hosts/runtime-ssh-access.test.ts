import { afterEach, describe, expect, it, vi } from 'vitest'
import type { HandlerContext } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import { RUNTIME_SSH_ACCESS_HANDLERS } from './runtime-ssh-access'

const TARGETS = [
  { id: 'ssh-1', label: 'condo' },
  { id: 'ssh-2', label: 'twin' },
  { id: 'ssh-3', label: 'Twin' }
]

function contextFor(
  flags: Record<string, string | boolean>,
  onAccess: (method: string, params: unknown) => unknown = () => ({ id: 'env-1', name: 'Condo' })
): { context: HandlerContext; call: ReturnType<typeof vi.fn> } {
  const call = vi.fn(async (method: string, params?: unknown) => {
    if (method === 'ssh.listTargetSummaries') {
      return { ok: true, result: { targets: TARGETS } }
    }
    return { ok: true, result: await onAccess(method, params) }
  })
  return {
    call,
    context: {
      flags: new Map(Object.entries(flags)),
      client: { call } as unknown as RuntimeClient,
      cwd: '/',
      json: true
    }
  }
}

describe('orca environment ssh-link / ssh-unlink', () => {
  afterEach(() => vi.restoreAllMocks())

  it('links through an SSH host named by label, on the desktop port by default', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { context, call } = contextFor({ environment: 'Condo', 'ssh-host': 'condo' })
    await RUNTIME_SSH_ACCESS_HANDLERS['environment ssh-link'](context)
    expect(call).toHaveBeenCalledWith(
      'environmentSshAccess.link',
      { selector: 'Condo', sshTargetId: 'ssh-1', remotePort: 6768 },
      expect.objectContaining({ timeoutMs: expect.any(Number) })
    )
  })

  it('sends the given server port and accepts an SSH host id', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { context, call } = contextFor({
      environment: 'Condo',
      'ssh-host': 'ssh-2',
      port: '6779'
    })
    await RUNTIME_SSH_ACCESS_HANDLERS['environment ssh-link'](context)
    expect(call.mock.calls.at(-1)?.[1]).toEqual({
      selector: 'Condo',
      sshTargetId: 'ssh-2',
      remotePort: 6779
    })
  })

  it('refuses an unknown or ambiguous SSH host before changing anything', async () => {
    for (const name of ['nowhere', 'twin']) {
      const { context, call } = contextFor({ environment: 'Condo', 'ssh-host': name })
      await expect(
        RUNTIME_SSH_ACCESS_HANDLERS['environment ssh-link'](context)
      ).rejects.toMatchObject({ code: 'invalid_argument' })
      expect(call).not.toHaveBeenCalledWith(
        'environmentSshAccess.link',
        expect.anything(),
        expect.anything()
      )
    }
  })

  it('refuses a port outside the TCP range', async () => {
    const { context } = contextFor({ environment: 'Condo', 'ssh-host': 'condo', port: '70000' })
    await expect(
      RUNTIME_SSH_ACCESS_HANDLERS['environment ssh-link'](context)
    ).rejects.toMatchObject({
      code: 'invalid_argument'
    })
  })

  it('unlinks by selector alone', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { context, call } = contextFor({ environment: 'Condo' })
    await RUNTIME_SSH_ACCESS_HANDLERS['environment ssh-unlink'](context)
    expect(call).toHaveBeenCalledWith(
      'environmentSshAccess.unlink',
      { selector: 'Condo' },
      expect.anything()
    )
  })

  it('names the cause when the runtime is older or headless', async () => {
    const failures = [
      new RuntimeClientError('method_not_found', 'Unknown method'),
      new RuntimeClientError('runtime_error', 'environment_ssh_access_unavailable')
    ]
    for (const failure of failures) {
      const { context } = contextFor({ environment: 'Condo' }, () => {
        throw failure
      })
      await expect(
        RUNTIME_SSH_ACCESS_HANDLERS['environment ssh-unlink'](context)
      ).rejects.toMatchObject({ code: 'incompatible_runtime' })
    }
  })
})
