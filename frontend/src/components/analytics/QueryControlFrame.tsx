import type { CSSProperties, ReactNode } from 'react'

export interface QueryControlLayout {
  name: string
  required?: boolean
  locked?: boolean
  width?: 'small' | 'medium' | 'wide'
  title_position?: 'top' | 'left'
}

const presetWidth = { small: 180, medium: 240, wide: 380 }

export function QueryControlFrame({ control, children }: {
  control: QueryControlLayout
  children: ReactNode
}) {
  const width = presetWidth[control.width ?? 'medium']
  return <div className={`public-filter public-filter--title-${control.title_position === 'left' ? 'left' : 'top'}`}
    style={{ '--control-width': `${width}px` } as CSSProperties}>
    <label className="public-filter__body">
      <span className="public-filter__title">{control.name}{control.required ? ' *' : ''}{control.locked ? ' · 已锁定' : ''}</span>
      <span className="public-filter__input">{children}</span>
    </label>
  </div>
}
