import { ArrowRightOutlined, BarChartOutlined, FileTextOutlined, FundOutlined, StockOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'

const feeds = [
  { name: 'daily', title: '历史日线', icon: StockOutlined, description: '开高低收、成交量额' },
  { name: 'pro_bar', title: '通用行情接口', icon: FundOutlined, description: 'A 股日线与复权行情' },
  { name: 'daily_basic', title: '每日指标', icon: BarChartOutlined, description: '换手率、估值与市值' },
  { name: 'income', title: '利润表', icon: FileTextOutlined, description: '营业收入、成本与利润' },
]

export function CoreApis() {
  return <div className="core-feeds">
    {feeds.map(({ name, title, icon: Icon, description }) => <Link key={name} to={`/apis/${name}`}>
      <span className="feed-icon"><Icon /></span>
      <span><strong>{title}</strong><code>{name}</code></span>
      <span className="feed-detail">{description}</span>
      <ArrowRightOutlined />
    </Link>)}
  </div>
}
