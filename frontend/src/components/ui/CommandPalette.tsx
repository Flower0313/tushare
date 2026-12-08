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
  MoonOutlined,
  PlusOutlined,
  SearchOutlined,
  SettingOutlined,
  SunOutlined,
  TableOutlined,
} from '@ant-design/icons'
import { Modal } from 'antd'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { listApis } from '../../api/metadata'
import type { ApiMetadataSummary } from '../../types/metadata'
import type { ThemeMode } from '../theme/themeContext'
import { useTheme } from '../theme/useTheme'

interface CommandItem {
  id: string
  group: string
  label: string
  hint?: string
  code?: string
  icon: ReactNode
  run: () => void
}

const PAGES: Array<{ path: string; label: string; hint: string; icon: ReactNode }> = [
  { path: '/overview', label: '概览', hint: '数据接口 / 今日调度', icon: <AppstoreOutlined /> },
  { path: '/apis', label: '接口目录', hint: '数据接口', icon: <ApiOutlined /> },
  { path: '/metadata', label: '元数据状态', hint: '数据接口', icon: <DatabaseOutlined /> },
  { path: '/validations', label: '接口验收', hint: '数据接口', icon: <CheckCircleOutlined /> },
  { path: '/tasks', label: '定时任务', hint: '任务中心', icon: <ClockCircleOutlined /> },
  { path: '/history', label: '执行记录', hint: '任务中心', icon: <HistoryOutlined /> },
  { path: '/data', label: '数据浏览与维护', hint: '数据管理', icon: <TableOutlined /> },
  { path: '/analytics', label: '数据看板', hint: '数据管理', icon: <BarChartOutlined /> },
  { path: '/operations', label: '数据操作历史', hint: '数据管理', icon: <FileSearchOutlined /> },
  { path: '/system', label: '系统状态', hint: '运维', icon: <CodeOutlined /> },
  { path: '/settings', label: '设置', hint: '主题与凭据', icon: <SettingOutlined /> },
]

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { mode, setMode } = useTheme()
  const [query, setQuery] = useState('')
  const [apis, setApis] = useState<ApiMetadataSummary[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const listRef = useRef<HTMLUListElement | null>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIndex(0)
  }, [open])

  // Registration list is large; load it on first open instead of on app boot.
  useEffect(() => {
    if (!open || apis.length) return
    const controller = new AbortController()
    listApis(controller.signal)
      .then((items) => setApis(items))
      .catch(() => setApis([]))
    return () => controller.abort()
  }, [open, apis.length])

  const items = useMemo<CommandItem[]>(() => {
    const go = (path: string) => () => {
      navigate(path)
      onClose()
    }
    const theme = (next: ThemeMode, label: string, icon: ReactNode): CommandItem => ({
      id: `theme:${next}`,
      group: '外观',
      label,
      hint: mode === next ? '当前' : undefined,
      icon,
      run: () => {
        setMode(next)
        onClose()
      },
    })
    const actions: CommandItem[] = [
      { id: 'action:new-schedule', group: '操作', label: '新建定时任务', icon: <PlusOutlined />, run: go('/tasks?new=1') },
      theme('light', '切换到浅色', <SunOutlined />),
      theme('dark', '切换到深色', <MoonOutlined />),
      theme('system', '跟随系统外观', <DesktopOutlined />),
    ]
    const keyword = query.trim().toLowerCase()
    const pages = PAGES.map<CommandItem>((page) => ({
      id: `page:${page.path}`,
      group: '页面',
      label: page.label,
      hint: page.hint,
      icon: page.icon,
      run: go(page.path),
    }))
    const apiItems = keyword
      ? apis
          .filter((api) => `${api.api_name} ${api.api_title} ${api.subcategory ?? ''}`.toLowerCase().includes(keyword))
          .slice(0, 30)
          .map<CommandItem>((api) => ({
            id: `api:${api.api_name}`,
            group: '接口',
            label: api.api_title,
            code: api.api_name,
            hint: api.subcategory,
            icon: <ApiOutlined />,
            run: go(`/apis/${encodeURIComponent(api.api_name)}`),
          }))
      : []
    const match = (item: CommandItem) =>
      !keyword || `${item.label} ${item.hint ?? ''} ${item.code ?? ''}`.toLowerCase().includes(keyword)
    return [...pages.filter(match), ...apiItems, ...actions.filter(match)]
  }, [apis, mode, navigate, onClose, query, setMode])

  useEffect(() => {
    setActiveIndex((index) => (index >= items.length ? 0 : index))
  }, [items.length])

  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector<HTMLElement>('.is-active')?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open])

  function handleKeyDown(event: React.KeyboardEvent) {
    // 中文输入法组词期间的回车/方向键属于输入法，不能当作选项导航。
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (items.length ? (index + 1) % items.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (items.length ? (index - 1 + items.length) % items.length : 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      items[activeIndex]?.run()
    }
  }

  const activeOptionId = items.length ? `command-palette-option-${activeIndex}` : undefined

  return <Modal
    className="command-palette"
    rootClassName="command-palette-root"
    open={open}
    onCancel={onClose}
    footer={null}
    closable={false}
    width={560}
    destroyOnHidden
    transitionName=""
    maskTransitionName=""
    styles={{ body: { padding: 0 } }}
    aria-label="全局命令面板"
  >
    <div className="command-palette__field">
      <SearchOutlined aria-hidden="true" />
      <input
        autoFocus
        value={query}
        onChange={(event) => { setQuery(event.target.value); setActiveIndex(0) }}
        onKeyDown={handleKeyDown}
        placeholder="搜索页面、接口或执行操作"
        aria-label="搜索页面、接口或执行操作"
        role="combobox"
        aria-expanded
        aria-autocomplete="list"
        aria-controls="command-palette-list"
        aria-activedescendant={activeOptionId}
        spellCheck={false}
      />
      <kbd>Esc</kbd>
    </div>
    <ul className="command-palette__list" id="command-palette-list" ref={listRef} role="listbox" aria-label="命令结果">
      {items.length === 0 && <li className="command-palette__empty">没有匹配的页面或接口</li>}
      {items.map((item, index) => {
        const showGroup = index === 0 || items[index - 1].group !== item.group
        return <li key={item.id} role="presentation">
          {showGroup && <div className="command-palette__group">{item.group}</div>}
          <div
            id={`command-palette-option-${index}`}
            className={index === activeIndex ? 'command-palette__item is-active' : 'command-palette__item'}
            role="option"
            aria-selected={index === activeIndex}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={item.run}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.code && <code>{item.code}</code>}
            {item.hint && <small>{item.hint}</small>}
          </div>
        </li>
      })}
    </ul>
    <div className="command-palette__footer">
      <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
      <span><kbd>Enter</kbd> 打开</span>
      <span>输入接口名可直接跳转到接口详情</span>
    </div>
  </Modal>
}
