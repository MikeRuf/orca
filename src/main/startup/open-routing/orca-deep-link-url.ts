import { isPluginInstallLinkArgument } from '../../../shared/plugins/catalog/plugin-install-link'
import { parseSkillShareId } from '../../../shared/skills/sharing/skill-share-link'
import { isOrcaUiLink } from '../../../shared/ui-automation/ui-automation-targets'

/** macOS open-url: claim only links Orca routes, so other schemes keep their default handling. */
export function isRoutedOrcaDeepLink(url: string): boolean {
  return parseSkillShareId(url) !== null || isPluginInstallLinkArgument(url) || isOrcaUiLink(url)
}
