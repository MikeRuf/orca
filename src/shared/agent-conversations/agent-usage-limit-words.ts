import { tuiAgentDisplayName } from '../agent-launch/catalog/tui-agent-display-names'
import { agentSessionFailureSentence } from '../agent-session/failures/agent-session-failure-words'
import {
  formatUsageLimitResetClock,
  type AgentSessionUsageLimit
} from '../agent-session/failures/agent-session-usage-limit'

/** "Claude hit its weekly limit. It resets at Mon, Dec 21, 2:00 AM.", in this process's clock. */
export function agentUsageLimitWords(limit: AgentSessionUsageLimit, agent: string | null): string {
  return agentSessionFailureSentence({ kind: 'usageLimitReached', usageLimit: limit }, 'row', {
    ...(agent ? { agentName: tuiAgentDisplayName(agent) ?? agent } : {}),
    usageLimitReset: (resetsAt) => formatUsageLimitResetClock(resetsAt)
  })
}
