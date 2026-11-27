import { NavLink, Outlet, useLocation } from 'react-router-dom'
import '../styles/MainLayout.css'

const TABS = [
  { to: '/main', label: '首页', icon: '🏠', end: true },
  { to: '/main/records', label: '答题记录', icon: '📋' },
  { to: '/main/wrong', label: '错题集', icon: '📕' },
  { to: '/main/mine', label: '我的', icon: '👤' },
]

function MainLayout() {
  const location = useLocation()
  const hideTabBar = (
    location.pathname.startsWith('/main/pay')
    || location.pathname.startsWith('/main/papers')
    || location.pathname.startsWith('/main/paper-list')
  )

  return (
    <div className="main-layout">
      <main className="main-content">
        <Outlet />
      </main>
      {!hideTabBar && <nav className="tab-bar">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `tab-item${isActive ? ' active' : ''}`}
          >
            <span className="tab-icon">{tab.icon}</span>
            <span className="tab-label">{tab.label}</span>
          </NavLink>
        ))}
      </nav>}
    </div>
  )
}

export default MainLayout
