import { defineMethod } from '../../core'
import {
  UiAutomationCommandParams,
  UiAutomationReplyParams
} from '../../../../../shared/ui-automation/ui-automation-protocol'
import {
  acceptUiAutomationReply,
  runUiAutomationCommand
} from '../../../../ui-automation/ui-automation-relay'

export const UI_AUTOMATION_METHODS = [
  defineMethod({
    name: 'ui.automation.command',
    permission: 'workspace',
    params: UiAutomationCommandParams,
    handler: (params) => runUiAutomationCommand(params)
  }),
  defineMethod({
    name: 'ui.automation.reply',
    permission: 'workspace',
    params: UiAutomationReplyParams,
    handler: (params) => acceptUiAutomationReply(params)
  })
]
