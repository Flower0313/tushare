/**
 * Content-area placeholder used while a lazy route chunk loads.
 *
 * It mirrors the shape most pages actually take (masthead → metric row → panel)
 * so the swap to real content does not reflow the shell. The app frame — rail,
 * header, breadcrumb — stays mounted while this shows.
 */
export function RouteSkeleton() {
  return (
    <div className="route-skeleton" role="status" aria-live="polite" aria-label="正在加载页面">
      <div className="route-skeleton__heading">
        <span className="sk sk-title" />
        <span className="sk sk-subtitle" />
      </div>
      <div className="route-skeleton__metrics">
        <span className="sk sk-metric" />
        <span className="sk sk-metric" />
        <span className="sk sk-metric" />
        <span className="sk sk-metric" />
      </div>
      <div className="route-skeleton__panel">
        <span className="sk sk-line sk-line--wide" />
        <span className="sk sk-line" />
        <span className="sk sk-line" />
        <span className="sk sk-line sk-line--short" />
      </div>
    </div>
  )
}
