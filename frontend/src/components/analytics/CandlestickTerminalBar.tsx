import {
  CANDLESTICK_RANGE_PRESETS,
  formatReadoutValue,
  type CandlestickReadout,
} from './candlestickMeta'

const formatPrice = (value: number) =>
  Number.isFinite(value)
    ? new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
    : '—'

interface Props {
  readout: CandlestickReadout
  totalBars: number
  hasMoreHistory?: boolean
  loadingMore?: boolean
  activeRangeKey?: string | null
  onSelectRange?: (key: string, bars: number | null) => void
}

export function CandlestickTerminalBar({
  readout,
  totalBars,
  hasMoreHistory = false,
  loadingMore = false,
  activeRangeKey = null,
  onSelectRange,
}: Props) {
  return (
    <div className="analytics-chart__terminal">
      <div className="analytics-chart__ohlcv" aria-label="K 线实时行情读数">
        {readout.title && <span className="analytics-chart__ohlcv-title">{readout.title}</span>}
        <span className="analytics-chart__ohlcv-time">{readout.time}</span>
        <span>开<b>{formatPrice(readout.open)}</b></span>
        <span>高<b>{formatPrice(readout.high)}</b></span>
        <span>低<b>{formatPrice(readout.low)}</b></span>
        <span>
          收<b className={readout.isRise ? 'is-rise' : 'is-fall'}>{formatPrice(readout.close)}</b>
        </span>
        {readout.pct !== null && (
          <span className={`analytics-chart__ohlcv-pct ${readout.isRise ? 'is-rise' : 'is-fall'}`}>
            {readout.pct >= 0 ? '+' : ''}
            {readout.pct.toFixed(2)}%
          </span>
        )}
        {readout.vol !== null && Number.isFinite(readout.vol) && (
          <span>量<b>{formatPrice(readout.vol)}</b></span>
        )}
        {readout.extras.map((item) => (
          <span key={item.field} className="analytics-chart__ohlcv-extra">
            {item.field}<b>{formatReadoutValue(item.value)}</b>
          </span>
        ))}
      </div>

      <div className="analytics-chart__terminal-strip">
        <div className="analytics-chart__ma-readout" aria-label="均线实时读数">
          <span className="is-ma5">MA5 <b>{readout.ma5 !== null ? formatPrice(readout.ma5) : '—'}</b></span>
          <span className="is-ma10">MA10 <b>{readout.ma10 !== null ? formatPrice(readout.ma10) : '—'}</b></span>
          <span className="is-ma20">MA20 <b>{readout.ma20 !== null ? formatPrice(readout.ma20) : '—'}</b></span>
        </div>

        <div className="analytics-chart__range-controls">
          {onSelectRange && (
            <div className="analytics-chart__range-pills" role="group" aria-label="K 线周期窗口">
              {CANDLESTICK_RANGE_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  className={activeRangeKey === preset.key ? 'is-active' : undefined}
                  onClick={() => onSelectRange(preset.key, preset.bars)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
          <span className="analytics-chart__history-meta">
            {loadingMore
              ? '加载中…'
              : hasMoreHistory
                ? `${totalBars} 根 · 左拖看更早`
                : `全部 ${totalBars} 根`}
          </span>
        </div>
      </div>
    </div>
  )
}
