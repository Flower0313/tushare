# Tushare 前端体验核查与改进方案

2026-12-08 · 源码基线 `06c37af` · 建议按表中顺序实施

## 优先判断

现有界面已经形成清晰的工具产品风格。石墨色表面、单一绿色主色、语义状态色、明暗双主题和宽屏工作台值得延续。下一轮最有价值的是三件事：**从概览直接排查失败、在后台刷新时保住操作上下文、让高频操作即时反馈**。首页首屏可以用“待处理异常”形成自己的辨识度，让用户打开平台就能判断该做什么。

设计和实现优先服务三条路径。

1. 数据开发者搜索 `daily` → 阅读参数 → 预览 → 提交同步 → 查看执行。
2. 运维人员打开概览 → 定位一条失败 → 查错误和分片 → 决定是否重试。
3. 分析人员调整日期范围 → 比较同时间段的图 → 查明细或发布看板。

## 整体核查

P0 是第一轮，处理阻断操作、误读和可访问性问题。P1 延伸到页面布局和主流程。P2 用于收敛样式和提高成熟度。

| 优先级 | 页面或能力 | 发现及影响 |
| --- | --- | --- |
| P0 | 概览、执行历史 | 最近失败列表排在健康、下一任务之后，记录持有执行 ID，但无法直达详情。运行中每 3 秒轮询触发整表加载。详情需要等待请求才出现，多个详情按钮共用加载状态。未知总量显示 28% 或 65%，容易被理解为真实进度。［[概览](../frontend/src/pages/OverviewPage.tsx#L51) · [执行轮询](../frontend/src/features/executions/useExecutionHistory.ts#L44) · [列表与抽屉](../frontend/src/features/executions/ExecutionHistoryView.tsx#L49) · [进度](../frontend/src/components/ExecutionDetail.tsx#L11)］ |
| P0 | 快捷搜索、工作台键盘操作 | 输入框持有焦点，箭头能改视觉高亮，但没有 `combobox` 与活动选项关联。桌面折叠面板仍挂载控件，实测下一次 Tab 落到折叠区输入框。工作台侧栏分隔条只有指针交互。全局清除焦点轮廓，数据源树等原生按钮缺少可见补偿。［[命令面板](../frontend/src/components/ui/CommandPalette.tsx#L161) · [折叠布局](../frontend/src/pages/analyticsWorkbench.css#L25) · [分隔条](../frontend/src/components/analytics/StudioPanelResizer.tsx#L12) · [全局焦点](../frontend/src/styles/visual-system.css#L35)］ |
| P0 | 内部与公开看板 | 图表不响应系统减少动态效果设置。切换主题时图表重置观察中的缩放区间。内部看板把更新提示插在图体里，公开看板失败或缺少必填项时可能同时显示旧结果和提示。用户难以判断当前图对应哪次查询。［[图表配置](../frontend/src/components/analytics/chartOptionFactory.ts#L29) · [图表渲染](../frontend/src/components/analytics/EChartRenderer.tsx#L24) · [内部图表](../frontend/src/components/analytics/ChartPanel.tsx#L53) · [公开图表](../frontend/src/pages/PublicDashboardPage.tsx#L29)］ |
| P1 | API 目录与详情 | 分类折叠已经记忆。检索词和废弃开关存在组件内部，进详情再返回会丢失浏览上下文。首次打开调试台的懒加载使用空占位，慢加载时点击缺少可见反馈。顶部和章节栏调试入口的启用条件也不一致。［[目录状态](../frontend/src/components/ApiNavigation.tsx#L18) · [详情入口](../frontend/src/features/api-catalog/ApiDetailDocument.tsx#L20) · [路由重挂载](../frontend/src/components/AppShell.tsx#L188)］ |
| P1 | 定时任务、数据浏览 | 编辑或看触发历史时先等请求，再打开面板。立即执行后，执行 ID 只出现在提示里。数据浏览默认读第一页 100 行，界面显示总数却无分页，页面介绍提到的时间范围也没有对应入口。快速切换接口时数据请求存在先后覆盖的风险。［[任务操作](../frontend/src/features/schedules/useScheduleCenter.ts#L64) · [数据浏览](../frontend/src/features/data-management/DataWorkspace.tsx#L12) · [默认页大小](../frontend/src/api/data.ts#L13)］ |
| P1 | 响应式与信息密度 | 390px 下，任务表内容区约 324px、内容约 1275px，执行表约 356px 对 1220px。页面本身没有横向溢出，完成日常查阅仍需在表内大幅横移。公开看板在手机沿用编辑时的图表高度，单值指标容易占用过多首屏空间。［[任务表](../frontend/src/features/schedules/ScheduleTable.tsx) · [执行表](../frontend/src/features/executions/ExecutionHistoryView.tsx#L40) · [公开看板布局](../frontend/src/pages/publicDashboard.css#L55)］ |
| P2 | 样式规范与回归 | 已有语义 token、Ant Design 主题映射和对比度测试。旧设计文档中的字体与页面入场时长和当前实现不一致，CSS 三层存在重复选择器和减少动效规则。视觉用例以输出截图和结构断言为主，产图时关闭了动画。［[设计规范](../design.md) · [样式加载顺序](../frontend/src/main.tsx#L8) · [实际 token](../frontend/tokens.css#L53) · [截图函数](../frontend/e2e/ui-visual-regression.spec.ts#L95)］ |

元数据状态、验收矩阵、系统状态与设置纳入本轮巡检。这几页优先跟随共享标题、状态、焦点和表格口径更新，无需单独设计一套页面布局。概览的 390px 失败列表在当前构建产物中已改为两列布局，旧截图里的日期硬折行不列为当前缺陷。

### 动效核查

| 当前表现 | 目标 | 原因 |
| --- | --- | --- |
| `.route-view` 与嵌套 `.page-enter` 都播放 200ms `content-enter`。［[样式](../frontend/src/styles/visual-system.css#L334)］ | 高频路由即时切换，保留外壳与贴近最终布局的骨架。 | 外层与内容同时变透明和位移，快速切换时反馈叠加。 |
| `Ctrl/⌘ K` 命令面板走 Ant Design 默认 Modal 入场和遮罩。150ms 自定义规则选择 `.ant-modal-content`，当前 DOM 是 `.ant-modal-container`。［[命令面板](../frontend/src/components/ui/CommandPalette.tsx#L147) · [旧选择器](../frontend/src/styles/visual-system.css#L1068)］ | 仅此 Modal 的开关和方向键高亮即时响应。 | 快捷键用于连续搜索，降低输入开始前的视觉等待。 |
| 侧栏健康点和 `.status-badge--info` 持续脉冲。后者也用于已创建、已验证等静态状态。［[侧栏](../frontend/src/styles/visual-system.css#L215) · [徽标](../frontend/src/components/ui/StatusBadge.tsx#L18) · [动画](../frontend/src/styles/visual-system.css#L756)］ | 静态状态用文字和颜色。仅正在等待用户结果的局部控件保留按需反馈。 | 持续光晕占注意力，还弱化静态与运行状态的区别。 |
| ECharts 首次渲染配置 260ms，实测默认更新 500ms，减少动态效果下仍为 `animation: 'auto'`。［[配置](../frontend/src/components/analytics/chartOptionFactory.ts#L38)］ | 普通模式首次 200ms、同结构新数据 160ms。减少动态效果下两者关闭，主题更新即时。 | 筛选和切主题应保留阅读连续性。 |

动效验收暂缓通过。先消除高频重复入场，覆盖 Canvas 的减少动态效果，再调视觉反馈。建议新增两处克制反馈：执行详情抽屉打开时立即显示已选记录骨架，图表查询状态在固定标题槽内用 125ms 透明度过渡。减少动态效果下即时换文案，表格行和图表画布不移动。

## 同类产品对照

| 产品与已公开的设计 | 本项目可以借鉴的做法 |
| --- | --- |
| **Stripe Workbench** 把近期错误、带筛选的请求日志、相关对象与 API Explorer 串成同一个调试流程，并支持复制当前视图链接。［[官方工作台说明](https://docs.stripe.com/workbench/overview)］ | 概览异常直接打开执行详情，保留接口与运行上下文。API 详情把参数样例、预览结果和提交后的执行入口放在同一条路径；回到目录时复原搜索条件。 |
| **Prefect** 支持按日期定位运行，从运行菜单带原选项再跑，跟踪运行可跨连接中断。［[官方发布说明](https://www.prefect.io/changelog/prefect-3-8)］ | 把快照时间、当前状态、失败原因、分片与重试入口集中到执行详情。轮询失败时保留上次结果并提示更新时间。执行完仍能从原任务或失败记录回到这条运行。 |
| **Grafana** 在图表编辑区并置预览与配置，提供图表／表格切换、有效时间范围与可选的跨图共享十字线。［[编辑器](https://grafana.com/docs/grafana/latest/visualizations/panels-visualizations/panel-editor-overview/) · [共享图表提示](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/modify-dashboard-settings/)］ | 复用现有图表工作台和明细表入口，先让标题区持续显示应用的查询条件、加载和失败状态。随后给同时间轴的折线和 K 线试点同步十字线，提供明确的重置视窗。 |

## 实施方案

| 顺序 | 工作包 | 主要依赖 | 状态 |
| --- | --- | --- | --- |
| 1 | 高频动效、搜索与工作台键盘可达 | 现有 Ant Design Modal、CSS token、工作台面板 | 待实施 |
| 2 | 概览到执行详情、后台刷新 | 现有执行 ID、运行查询与分片数据 | 待实施 |
| 3 | 图表更新、缩放与减少动态效果 | 内部和公开看板共享的 EChartRenderer | 待实施 |
| 4 | API、任务与数据浏览的路径闭环 | 现有查询参数、调试台和分页返回 | 待实施 |
| 5 | 窄屏、视觉 token 和回归矩阵 | 前四项定义的状态和操作口径 | 待实施 |

### 1. 高频动效、搜索与工作台键盘可达

1. 修改 `frontend/src/components/ui/CommandPalette.tsx` 与 `frontend/src/styles/visual-system.css`。通过当前 Ant Design 版本可用的 Modal 配置关闭此实例的进出场和遮罩动效，移除未命中的 150ms 动画。用 Modal 公开的语义样式入口承接面板间距、表面与圆角。方向键高亮、打开和关闭全部为 0ms。保留其他 Modal 和 Drawer 的正常交互。
2. 搜索输入补齐 `combobox`、`aria-expanded`、`aria-controls` 和 `aria-activedescendant`，给列表和选项稳定 ID。修复打开后聚焦和关闭后还原，中文输入法组词时避免 Enter 提前激活选项。移除全局清空焦点轮廓的规则，再用主题焦点色覆盖自建控件。折叠面板用 `inert` 或同等的 DOM 隐藏方案，并将焦点交给展开按钮。让 `StudioPanelResizer` 支持左右键调整，每次 16px，沿用 260–620px 既有上限和下限，并对外暴露当前值与控制对象。［[组合框语义](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) · [分隔条模式](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/)］
3. 移除 `frontend/src/styles/index.css` 与 `frontend/src/styles/visual-system.css` 中两层路由入场及失去调用的关键帧。移除静态徽标脉冲。点击压感沿用现有 `--duration-press: 120ms`，位移仅用于指针主动操作。保留需解释空间变化的抽屉，若现有默认手感通过验证，继续使用其焦点管理。对需要自定义的详情抽屉采用 220ms 入场、160ms 出场和 `cubic-bezier(0.32, 0.72, 0, 1)`。减少动态效果下即时切换。
4. 验收用纯键盘快速反复打开、关闭 10 次。输入框一次取得焦点，Escape 返回触发位置，方向键活动项在辅助技术中可跟随，中文输入无误触。Tab 跳过折叠控件，分隔条和图表尺寸控件均有可见焦点。普通和减少动态效果下分别录一段操作，用慢速播放确认没有二次入场和暗色闪屏。

### 2. 概览到执行详情、后台刷新

1. 在 `frontend/src/pages/OverviewPage.tsx` 把「最近失败任务」放到概览首屏指标之后。指标条突出失败和需处理项，交易日历、健康、下一任务作为辅助信息。失败项显示 API、短原因、执行时间和明确的「详情」入口。保留指标的状态文字，给失败列表有效的表格或列表语义。
2. 在 `frontend/src/features/executions/useExecutionHistory.ts` 与 `ExecutionHistoryView.tsx` 中增加可直达指定执行 ID 的 URL，例如 `/history?execution=<id>`。点击即选中对应项并打开带稳定标题和骨架的抽屉，失败时在抽屉内重试。将首载与后台刷新分开。轮询时保留现有行、焦点和滚动位置，在工具栏显示上次更新时间。网络失败提示局部渲染，对 401 继续使用现有鉴权路径。
3. 给执行查询和详情请求分别加取消与结果归属，慢响应不得更新已离开的筛选或已关闭的抽屉。详情展示真实分片完成数。缺总数时显示当前阶段与已完成量，进度用不定态。失败详情先呈现原因与失败分片，再展示时间线和请求细节。继续使用现有后台任务状态与危险操作确认。
4. 验收通过 500ms 延迟模拟轮询，确认已加载行一直可读。模拟旧筛选慢响应、轮询失败一次、新详情 404、关闭再打开另一条详情。概览到指定失败详情只需一次操作，刷新直达链接仍指向同一条执行。未知总量场景无估算百分比。

### 3. 图表更新、缩放与减少动态效果

1. 修改 `frontend/src/components/analytics/EChartRenderer.tsx` 和 `chartOptionFactory.ts`。当前更新路径是 `setOption(option, { notMerge: true })`。复用图表实例，区分主题更新、同结构数据刷新和图型或轴结构变化。主题更新保持 `dataZoom` 与图例状态。刷新同类数据时按时间或稳定维度边界保留可用区间，原区间已离开数据范围时明确重置。图型或轴结构变化使用受控的替换策略，避免残留旧系列。
2. 监听 `matchMedia('(prefers-reduced-motion: reduce)')` 及运行时变化。图表首现 200ms、同结构数据更新 160ms，更新曲线用 ECharts `cubicOut`，主题更新采用 0ms。减少动态效果下强制关闭 ECharts 动画，覆盖手写 option，静态图保留全部信息。区分预览和公开展示，共用同一渲染策略。
3. 在 `ChartPanel.tsx` 与 `PublicDashboardPage.tsx` 固定状态槽。首载用骨架，刷新期间保留旧结果并标明正在更新，失败时在重试入口旁标明「上次成功结果」。缺必填项时显示说明，避免旧图看起来像当前结果。状态文字用 125ms `opacity` 过渡和现有 `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`，减少动态效果下即时变化。图的高度由容器决定，提示和截断标记不会挤动画布。
4. 验收缩放到 35%–80%，再切明暗主题，区间保留。手动取消一个图例，再连改两次筛选，只显示最后请求结果并保留有效观察状态。切换系统减少动态效果后读图表实例配置，确认关闭动画。用多图、长序列和两轮失败重试记录拖拽性能。只有测到掉帧或重复 `resize` 明显时，再将指针更新与重绘限制为每帧一次。窄屏滚动经过图表时同时检查普通滚轮和捏合手势。

### 4. API、任务与数据浏览的路径闭环

- API 目录将搜索词、废弃开关和可分享的分类筛选放到 URL，保留已有折叠记忆。从详情返回恢复查询和阅读位置。两处调试入口共享可用条件，首次加载展示局部等待提示。以 `daily` 做样板，串联参数说明、可复制请求示例、预览、提交和查看执行。［[目录组件](../frontend/src/components/ApiNavigation.tsx) · [详情文档](../frontend/src/features/api-catalog/ApiDetailDocument.tsx)］
- 任务表点编辑或历史后立即显示对应面板骨架。立即执行成功提供「查看执行」链接。窄屏将运行、编辑、历史与删除按语义排序，低频项收进「更多」，保留现有权限和危险操作确认。［[任务表](../frontend/src/features/schedules/ScheduleTable.tsx) · [任务控制](../frontend/src/features/schedules/useScheduleCenter.ts)］
- 数据浏览接通已有 `page` 和 `page_size`，显示当前范围和总数。日期条件仅在所选接口有适用字段且后端查询语义匹配时展示，其他接口按实际支持能力显示。区分无表、空结果、错误与加载。每次换接口重置页码，旧响应不得覆盖新接口。［[数据读取](../frontend/src/api/data.ts) · [数据浏览界面](../frontend/src/features/data-management/DataWorkspace.tsx)］

### 5. 窄屏、视觉 token 和回归矩阵

- 桌面和移动复用语义颜色，继续以绿色标主操作、警告／失败色标异常。将页标题、区块标题、正文和辅助信息初始值定为 28/16/14/12px，先在概览、API 详情和任务列表校对中文换行。数据值用等宽数字，标识符维持等宽字体。控件常态 36px，触屏主操作以 44px 为目标。桌面筛选栏和操作栏共用间距和边界，展示性容器按语义区分画布、工作面板与浮层。
- 在 320、390、768px，任务与执行默认首见名称、状态、时间、详情，宽数据表继续内部横滚。窄屏的公开单值卡以 120px 最小高度为起点，趋势和 K 线保留适合坐标与图例的高度。对照长名称、长失败原因和无遮挡的手指触及区域。［[WCAG 目标尺寸说明](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)］
- 更新 `design.md` 与 `frontend/tokens.css` 口径，优先收拢重复的主题、焦点、状态和动效样式。为概览、API 详情、运行抽屉、命令面板和公开看板补固定数据截图基线，覆盖 390/768/1440px、双主题、加载／空／错误。动效另做运行时断言，截图可继续关闭动画以稳定像素比较。保留现有对比度、发布链接、拖拽尺寸与危险操作回归。

## 核查依据与边界

- 核查依据为 `06c37af` 的 React、Ant Design、CSS token、ECharts 源码、现有测试和截图。浏览器用本地已有构建产物，接口使用仓库样例或补齐后的模拟数据。当前 Vite 开发服务在受限环境下遇到依赖路径读取失败，因此本轮没有从开发服务或真实后端复跑完整 E2E。
- 浏览器复现包括嵌套路由各 200ms、运行轮询出现整表加载、命令面板使用 Ant Design 默认入场、图表缩放从 35%–80% 回到 0%–100%、减少动态效果下图表仍启用自动动画、从 `daily` 详情返回时搜索词清空，以及宽度已收起到 0px 的侧栏仍接收 Tab 焦点。扫描覆盖 1440px 明暗、768px 暗色和 390px 亮色，并对 390px 暗色补查概览。性能帧率、真机触控和辅助技术实机验证列入实施验收。
- 市面对照来自三款产品的官方交互说明与公开截图。涉及实时性能和动效手感的判断，仅基于本项目的本地复现与源码。
