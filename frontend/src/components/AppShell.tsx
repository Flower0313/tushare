import {
  ApiOutlined,
  CalendarOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CodeOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  FileSearchOutlined,
  HistoryOutlined,
  PlayCircleOutlined,
  MenuOutlined,
  MoonOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
  SunOutlined,
  TableOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { Button, Drawer, Dropdown, Layout, Menu, Typography } from 'antd'
import type { MenuProps } from 'antd'
import { useEffect, useState, Suspense } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { zhCN } from '../locales/zh-CN'
import { CommandPalette } from './ui/CommandPalette'
import { RouteSkeleton } from './ui/RouteSkeleton'
import { useAuthRequired } from '../hooks/useAuthRequired'
import type { ThemeMode } from './theme/themeContext'
import { useTheme } from './theme/useTheme'

const { Header, Content, Sider } = Layout

const topLevelItems: MenuProps['items'] = [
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

  const navigation = (
    <>
      <div className="brand">
        <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
          <path fill="#78eeff" d="M7 4h29l-4 7H3z"/>
          <path fill="#8da9ff" d="M12 14h16l-4 7H8z"/>
          <path fill="#706bff" d="M7 24h10l-4 8H3z"/>
        </svg>
        <div>
          <Typography.Text className="brand-title">Tushare</Typography.Text>
          <Typography.Text className="brand-subtitle">Data Platform</Typography.Text>
        </div>
      </div>
      <Menu
        mode="inline"
        selectedKeys={[selected]}
        items={topLevelItems}
        onClick={({ key }) => navigateTo(key)}
      />
      <button type="button" className="rail-footnote" onClick={() => navigateTo('/settings')}>
        <DatabaseOutlined />
        <span><strong>Tushare Pro</strong><small>数据源配置</small></span><SettingOutlined />
      </button>
    </>
  )

  return (
    <Layout className="app-shell">
      <Sider width={220} theme="light" className="primary-sider">
        {navigation}
      </Sider>
      <Layout>
        <Header className="app-header">
          <div className="header-context">
            <Button
              className="mobile-menu-trigger"
              type="text"
              icon={<MenuOutlined />}
              aria-label="打开主导航"
              onClick={() => setNavigationOpen(true)}
            />
            <nav className="header-breadcrumb" aria-label="当前位置">
              {routeContext.map((segment, index) => (
                <span key={segment} className={index === routeContext.length - 1 ? 'is-current' : undefined}>
                  {index > 0 && <span aria-hidden="true">/</span>}
                  {segment}
                </span>
              ))}
              {apiName && <><span aria-hidden="true">/</span><code>{apiName}</code></>}
            </nav>
          </div>
          <div className="header-tools">
            <SessionDate />
            <Button
              className="command-trigger"
              icon={<SearchOutlined />}
              aria-label={zhCN.common.searchApis}
              onClick={() => setPaletteOpen(true)}
            >
              <span className="command-trigger__label">{zhCN.common.searchApis}</span>
              <kbd>Ctrl K</kbd>
            </Button>
            <Dropdown
              trigger={['click']}
              open={themeMenuOpen}
              onOpenChange={setThemeMenuOpen}
              menu={{
                selectable: true,
                selectedKeys: [mode],
                onClick: ({ key }) => { setMode(key as ThemeMode); setThemeMenuOpen(false) },
                items: [
                  { key: 'light', icon: <SunOutlined />, label: '浅色' },
                  { key: 'dark', icon: <MoonOutlined />, label: '深色' },
                  { key: 'system', icon: <DesktopOutlined />, label: '跟随系统' },
                ],
              }}
            >
              <Button title="主题" type="text" icon={mode === 'light' ? <SunOutlined /> : mode === 'dark' ? <MoonOutlined /> : <DesktopOutlined />} aria-label="切换主题" />
            </Dropdown>
          </div>
        </Header>
        {authRequired && <div className="auth-banner" role="alert">
          <WarningOutlined aria-hidden="true" />
          <span>需要操作员认证：当前浏览器没有有效的访问凭据，数据可能无法读取。</span>
          <Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()}>重新加载</Button>
        </div>}
        <Content className="app-content">
          <div key={location.pathname} className="route-view">
            {/* Route-level boundary: a chunk load must never blank the frame. */}
            <Suspense fallback={<RouteSkeleton />}>
              <Outlet />
            </Suspense>
          </div>
        </Content>
      </Layout>
      <Drawer
        className="mobile-navigation"
        placement="left"
        open={navigationOpen}
        onClose={() => setNavigationOpen(false)}
        closable={false}
      >
        {navigation}
      </Drawer>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </Layout>
  )
}

function SessionDate() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return <time className="session-date"><CalendarOutlined />{now.toLocaleDateString('zh-CN', {
    timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'short',
  })}</time>
}

function routeContextFor(pathname: string): string[] {
  if (pathname.startsWith('/apis')) return ['数据接口', '接口目录']
  if (pathname === '/metadata') return ['数据接口', '元数据状态']
  if (pathname === '/validations') return ['数据接口', '接口验收']
  if (pathname === '/tasks') return ['任务中心', '定时任务']
  if (pathname.startsWith('/history')) return ['任务中心', pathname.endsWith('running') ? '运行中' : pathname.endsWith('exceptions') ? '异常任务' : '执行记录']
  if (pathname === '/data') return ['数据管理', '数据浏览与维护']
  if (pathname === '/operations') return ['数据管理', '数据操作历史']
  if (pathname === '/analytics') return ['数据管理', '数据看板']
  if (pathname === '/system') return ['运维', '系统状态']
  if (pathname === '/settings') return ['设置']
  return ['概览']
}
