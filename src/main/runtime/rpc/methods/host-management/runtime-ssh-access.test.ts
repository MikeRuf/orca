import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerRuntimeSshAccessActions } from '../../../hosts/management/runtime-ssh-access-actions-registry'
import type { RpcContext } from '../../core'
import { ENVIRONMENT_SSH_ACCESS_METHODS } from './runtime-ssh-access'

const ctx = {} as RpcContext
const [link, unlink] = ENVIRONMENT_SSH_ACCESS_METHODS

describe('environmentSshAccess RPC methods', () => {
  afterEach(() => registerRuntimeSshAccessActions(null))

  it('refuses on a host that published no SSH access actions', () => {
    expect(() =>
      link.handler({ selector: 'box', sshTargetId: 'ssh-1', remotePort: 6768 }, ctx)
    ).toThrow('environment_ssh_access_unavailable')
    expect(() => unlink.handler({ selector: 'box' }, ctx)).toThrow(
      'environment_ssh_access_unavailable'
    )
  })

  it('passes link and unlink to the desktop actions', async () => {
    const actions = {
      link: vi.fn().mockResolvedValue({ id: 'env-1' }),
      unlink: vi.fn().mockResolvedValue({ id: 'env-1' })
    }
    registerRuntimeSshAccessActions(actions)
    await link.handler({ selector: 'box', sshTargetId: 'ssh-1', remotePort: 6779 }, ctx)
    await unlink.handler({ selector: 'box' }, ctx)
    expect(actions.link).toHaveBeenCalledWith('box', 'ssh-1', 6779)
    expect(actions.unlink).toHaveBeenCalledWith('box')
  })

  it('changes host state, so both need host-admin and validated params', () => {
    expect(link.permission).toBe('host-admin')
    expect(unlink.permission).toBe('host-admin')
    expect(
      link.params.safeParse({ selector: 'box', sshTargetId: 'ssh-1', remotePort: 0 }).success
    ).toBe(false)
    expect(link.params.safeParse({ selector: 'box', remotePort: 6768 }).success).toBe(false)
  })
})
