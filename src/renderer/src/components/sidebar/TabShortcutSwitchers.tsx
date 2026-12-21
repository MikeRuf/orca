import FavoriteTabSwitcher from './FavoriteTabSwitcher'
import RecentTabsWalkSwitcher from './RecentTabsWalkSwitcher'

// One mount for the sidebar's key-driven switchers: AppRootSurfaces sits at its line limit.
export default function TabShortcutSwitchers(): React.JSX.Element {
  return (
    <>
      <FavoriteTabSwitcher />
      <RecentTabsWalkSwitcher />
    </>
  )
}
