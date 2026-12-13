import {
  ApiOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CodeOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  FileSearchOutlined,
  HistoryOutlined,
  MenuOutlined,
  MoonOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
  SunOutlined,
  TableOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { Button, Drawer, Dropdown, Layout, Menu } from 'antd'
import type { MenuProps } from 'antd'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { zhCN } from '../locales/zh-CN'
import { useAuthRequired } from '../hooks/useAuthRequired'
import type { ThemeMode } from './theme/themeContext'
import { useTheme } from './theme/useTheme'
import { BrandLogo } from './ui/BrandLogo'
import { CommandPalette } from './ui/CommandPalette'
import { RouteSkeleton } from './ui/RouteSkeleton'

const { Header, Content } = Layout

interface DomainNav {
  id: string
  label: string
  path: string
  icon: ReactNode
  match: (pathname: string) => boolean
  subItems?: Array<{ key: string; label: string; icon: ReactNode }>
}

const DOMAINS: DomainNav[] = [
  {
    id: 'overview',
    label: '总览',
    path: '/overview',
    icon: <AppstoreOutlined />,
    match: (p) => p === '/' || p === '/overview',
  },
  {
    id: 'apis',
    label: '数据接口',
    path: '/apis',
    icon: <ApiOutlined />,
    match: (p) => p.startsWith('/apis') || p === '/metadata' || p === '/validations',
    subItems: [
      { key: '/apis', label: '接口目录', icon: <ApiOutlined /> },
      { key: '/metadata', label: '元数据状态', icon: <DatabaseOutlined /> },
      { key: '/validations', label: '接口验收', icon: <CheckCircleOutlined /> },
    ],
  },
  {
    id: 'tasks',
    label: '任务中心',
    path: '/tasks',
    icon: <ClockCircleOutlined />,
    match: (p) => p === '/tasks' || p.startsWith('/history'),
    subItems: [
      { key: '/tasks', label: '定时任务', icon: <ClockCircleOutlined /> },
      { key: '/history', label: '执行记录', icon: <HistoryOutlined /> },
      { key: '/history/running', label: '运行中', icon: <PlayCircleOutlined /> },
      { key: '/history/exceptions', label: '异常任务', icon: <WarningOutlined /> },
    ],
  },
  {
    id: 'data',
    label: '数据管理',
    path: '/data',
    icon: <TableOutlined />,
    match: (p) => p === '/data' || p === '/operations',
    subItems: [
      { key: '/data', label: '数据浏览与维护', icon: <TableOutlined /> },
      { key: '/operations', label: '数据操作历史', icon: <FileSearchOutlined /> },
    ],
  },
  {
    id: 'analytics',
    label: '数据看板',
    path: '/analytics',
    icon: <BarChartOutlined />,
    match: (p) => p.startsWith('/analytics'),
  },
  {
    id: 'system',
    label: '系统运维',
    path: '/system',
    icon: <CodeOutlined />,
    match: (p) => p === '/system',
  },
]

const drawerItems: MenuProps['items'] = [
  { key: '/overview', icon: <AppstoreOutlined />, label: '概览' },
  {
    type: 'group' as const,
    label: '数据接口',
    children: [
      { key: '/apis', icon: <ApiOutlined />, label: '接口目录' },
      { key: '/metadata', icon: <DatabaseOutlined />, label: '元数据状态' },
      { key: '/validations', icon: <CheckCircleOutlined />, label: '接口验收' },
    ],
  },
  {
    type: 'group' as const,
    label: '任务中心',
    children: [
      { key: '/tasks', icon: <ClockCircleOutlined />, label: '定时任务' },
      { key: '/history', icon: <HistoryOutlined />, label: '执行记录' },
      { key: '/history/running', icon: <PlayCircleOutlined />, label: '运行中' },
      { key: '/history/exceptions', icon: <WarningOutlined />, label: '异常任务' },
    ],
  },
  {
    type: 'group' as const,
    label: '数据管理',
    children: [
      { key: '/data', icon: <TableOutlined />, label: '数据浏览与维护' },
      { key: '/analytics', icon: <BarChartOutlined />, label: '数据看板' },
      { key: '/operations', icon: <FileSearchOutlined />, label: '数据操作历史' },
    ],
  },
  {
    type: 'group' as const,
    label: '运维',
    children: [
      { key: '/system', icon: <CodeOutlined />, label: '系统状态' },
    ],
  },
  { type: 'divider' as const },
  { key: '/settings', icon: <SettingOutlined />, label: '设置' },
]

function BrandMark() {
  return <BrandLogo size={26} />
}

export function AppShell() {
  const { mode, setMode } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const authRequired = useAuthRequired()
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  const selected = location.pathname.startsWith('/apis/') ? '/apis' : location.pathname
  const apiName = location.pathname.startsWith('/apis/')
    ? decodeURIComponent(location.pathname.slice('/apis/'.length))
    : null
  const activeDomain = DOMAINS.find((domain) => domain.match(location.pathname))
  const routeContext = routeContextFor(location.pathname)

  function navigateTo(key: string) {
    navigate(key)
    setNavigationOpen(false)
  }

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  return (
    <Layout className="app-shell">
      <Header className="app-header">
        <div className="header-left">
          <Button
            className="mobile-menu-trigger"
            type="text"
            icon={<MenuOutlined />}
            aria-label="打开主导航"
            onClick={() => setNavigationOpen(true)}
          />
          <Link to="/overview" className="header-brand">
            <BrandMark />
            <span className="header-brand__name">TUSHARE</span>
            <span className="header-brand__tag">TERMINAL</span>
          </Link>
          <nav className="top-nav" aria-label="主导航">
            {DOMAINS.map((domain) => (
              <Link
                key={domain.id}
                to={domain.path}
                className={`top-nav__item${activeDomain?.id === domain.id ? ' is-active' : ''}`}
              >
                {domain.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="header-tools">
          <SessionStatus />
          <Button
            className="command-trigger"
            icon={<SearchOutlined />}
            aria-label={zhCN.common.searchApis}
            onClick={() => setPaletteOpen(true)}
          >
            <span className="command-trigger__label">{zhCN.common.searchApis}</span>
            <kbd>Ctrl K</kbd>
          </Button>
          <Button
            className={`header-icon-btn${location.pathname === '/settings' ? ' is-active' : ''}`}
            type="text"
            icon={<SettingOutlined />}
            title="设置"
            aria-label="设置"
            onClick={() => navigate('/settings')}
          />
          <Dropdown
            trigger={['click']}
            open={themeMenuOpen}
            onOpenChange={setThemeMenuOpen}
            menu={{
              selectable: true,
              selectedKeys: [mode],
              onClick: ({ key }) => {
                setMode(key as ThemeMode)
                setThemeMenuOpen(false)
              },
              items: [
                { key: 'light', icon: <SunOutlined />, label: '浅色' },
                { key: 'dark', icon: <MoonOutlined />, label: '深色' },
                { key: 'system', icon: <DesktopOutlined />, label: '跟随系统' },
              ],
            }}
          >
            <Button
              className="header-icon-btn"
              title="主题"
              type="text"
              icon={mode === 'light' ? <SunOutlined /> : mode === 'dark' ? <MoonOutlined /> : <DesktopOutlined />}
              aria-label="切换主题"
            />
          </Dropdown>
        </div>
      </Header>

      {(activeDomain?.subItems || apiName) && (
        <div className="app-subbar">
          <div className="app-subbar__inner">
            {activeDomain?.subItems ? (
              <nav className="sub-tabs" aria-label="子功能导航">
                {activeDomain.subItems.map((item) => (
                  <Link
                    key={item.key}
                    to={item.key}
                    className={`sub-tabs__item${selected === item.key ? ' is-active' : ''}`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            ) : (
              <span />
            )}
            <nav className="header-breadcrumb" aria-label="当前位置">
              {routeContext.map((segment, index) => (
                <span key={segment} className={index === routeContext.length - 1 ? 'is-current' : undefined}>
                  {index > 0 && <span aria-hidden="true">/</span>}
                  {segment}
                </span>
              ))}
              {apiName && (
                <>
                  <span aria-hidden="true">/</span>
                  <code>{apiName}</code>
                </>
              )}
            </nav>
          </div>
        </div>
      )}

      {authRequired && (
        <div className="auth-banner" role="alert">
          <WarningOutlined aria-hidden="true" />
          <span>需要操作员认证：当前浏览器没有有效的访问凭据，数据可能无法读取。</span>
          <Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()}>
            重新加载
          </Button>
        </div>
      )}

      <Content className="app-content">
        <div key={location.pathname} className="route-view">
          <Suspense fallback={<RouteSkeleton />}>
            <Outlet />
          </Suspense>
        </div>
      </Content>

      <Drawer
        className="mobile-navigation"
        placement="left"
        open={navigationOpen}
        onClose={() => setNavigationOpen(false)}
        closable={false}
      >
        <div className="mobile-drawer-head">
          <Link to="/overview" className="header-brand" onClick={() => setNavigationOpen(false)}>
            <BrandMark />
            <span className="header-brand__name">TUSHARE</span>
          </Link>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selected]}
          items={drawerItems}
          onClick={({ key }) => navigateTo(key)}
        />
      </Drawer>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </Layout>
  )
}

function SessionStatus() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <Link to="/system" className="session-status" title="查看系统状态">
      <span className="live-dot" aria-hidden="true" />
      <time>
        {now.toLocaleDateString('zh-CN', {
          timeZone: 'Asia/Shanghai',
          month: '2-digit',
          day: '2-digit',
          weekday: 'short',
        })}
      </time>
    </Link>
  )
}

function routeContextFor(pathname: string): string[] {
  if (pathname.startsWith('/apis')) return ['数据接口', '接口目录']
  if (pathname === '/metadata') return ['数据接口', '元数据状态']
  if (pathname === '/validations') return ['数据接口', '接口验收']
  if (pathname === '/tasks') return ['任务中心', '定时任务']
  if (pathname.startsWith('/history')) {
    return [
      '任务中心',
      pathname.endsWith('running') ? '运行中' : pathname.endsWith('exceptions') ? '异常任务' : '执行记录',
    ]
  }
  if (pathname === '/data') return ['数据管理', '数据浏览与维护']
  if (pathname === '/operations') return ['数据管理', '数据操作历史']
  if (pathname === '/analytics') return ['数据管理', '数据看板']
  if (pathname === '/system') return ['运维', '系统状态']
  if (pathname === '/settings') return ['设置']
  return ['概览']
}
