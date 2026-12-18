/** Desktop main publishes SSH-access actions for runtime RPC; hosts without the SSH registry publish none. */
import type { PublicKnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'

export type RuntimeSshAccessActions = {
  link: (
    selector: string,
    sshTargetId: string,
    remotePort: number
  ) => Promise<PublicKnownRuntimeEnvironment>
  unlink: (selector: string) => Promise<PublicKnownRuntimeEnvironment>
}

let registered: RuntimeSshAccessActions | null = null

export function registerRuntimeSshAccessActions(actions: RuntimeSshAccessActions | null): void {
  registered = actions
}

export function getRuntimeSshAccessActions(): RuntimeSshAccessActions | null {
  return registered
}
