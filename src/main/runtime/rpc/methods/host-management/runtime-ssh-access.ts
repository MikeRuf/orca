import {
  EnvironmentSshAccessLink,
  EnvironmentSshAccessUnlink
} from '../../../../../shared/rpc-contract/host-management/runtime-ssh-access-params'
import {
  getRuntimeSshAccessActions,
  type RuntimeSshAccessActions
} from '../../../hosts/management/runtime-ssh-access-actions-registry'
import { defineMethod } from '../../core'

// Only desktop main registers actions; a headless host has no SSH registry to tunnel through.
function actions(): RuntimeSshAccessActions {
  const registered = getRuntimeSshAccessActions()
  if (!registered) {
    throw new Error('environment_ssh_access_unavailable')
  }
  return registered
}

/** The CLI's way to the Settings action "Connect through SSH…" on a paired server. */
export const ENVIRONMENT_SSH_ACCESS_METHODS = [
  defineMethod({
    name: 'environmentSshAccess.link',
    permission: 'host-admin',
    params: EnvironmentSshAccessLink,
    handler: ({ selector, sshTargetId, remotePort }) =>
      actions().link(selector, sshTargetId, remotePort)
  }),
  defineMethod({
    name: 'environmentSshAccess.unlink',
    permission: 'host-admin',
    params: EnvironmentSshAccessUnlink,
    handler: ({ selector }) => actions().unlink(selector)
  })
] as const
