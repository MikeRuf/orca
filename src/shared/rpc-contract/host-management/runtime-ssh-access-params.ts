import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { requiredString } from '../rpc-param-primitives'

/** A paired Orca server saved on this host, by environment name or id. */
export const EnvironmentSshAccessUnlink = lazyZodSchema(() =>
  z.object({
    selector: requiredString('Missing required --environment')
  })
)

export const EnvironmentSshAccessLink = lazyZodSchema(() =>
  EnvironmentSshAccessUnlink.extend({
    sshTargetId: requiredString('Missing required --ssh-host'),
    // The port the server listens on at the far end of the SSH connection.
    remotePort: z.number().int().min(1).max(65_535)
  })
)
