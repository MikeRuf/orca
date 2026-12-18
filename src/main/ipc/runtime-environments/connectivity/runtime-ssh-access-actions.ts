import { randomUUID } from 'node:crypto'
import {
  linkRuntimeSshAccess,
  unlinkRuntimeSshAccess
} from '../../../ssh/runtime-access/runtime-ssh-access'
import type { RuntimeSshAccessActions } from '../../../runtime/hosts/management/runtime-ssh-access-actions-registry'
import { publishRuntimeEnvironmentCatalogChanged } from '../catalog/runtime-environment-catalog-broadcast'

/** The Settings SSH-route actions for runtime RPC callers, which have no window to return a result to. */
export function createRuntimeSshAccessActions(options: {
  getUserDataPath: () => string
  invalidateTransport: (environmentId: string) => void | Promise<void>
}): RuntimeSshAccessActions {
  return {
    link: async (selector, sshTargetId, remotePort) => {
      try {
        return await linkRuntimeSshAccess(
          options.getUserDataPath(),
          { selector, requestId: randomUUID(), sshTargetId, remotePort },
          { invalidateTransport: options.invalidateTransport }
        )
      } finally {
        // A failed link can still leave a pending operation the window must show.
        publishRuntimeEnvironmentCatalogChanged()
      }
    },
    unlink: async (selector) => {
      try {
        return await unlinkRuntimeSshAccess(
          options.getUserDataPath(),
          { selector, requestId: randomUUID() },
          { invalidateTransport: options.invalidateTransport }
        )
      } finally {
        publishRuntimeEnvironmentCatalogChanged()
      }
    }
  }
}
