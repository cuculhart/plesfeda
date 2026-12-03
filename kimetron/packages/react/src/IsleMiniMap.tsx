import { useRef } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { contentBounds, unitToPx } from '@kimetron/core'
import type { Engine, WorldObject } from '@kimetron/core'
import { useEngineVersion } from './IsleCanvas'

export interface IsleMiniMapProps {
  engine: Engine
  /** Host canvas size in screen px — measure the element the canvas
      fills (e.g. ResizeObserver on a wrapper div) and pass it in.
      The engine itself holds no reference to the canvas DOM. */
  view: { w: number; h: number }
  /** Restrict which objects appear in — and bound — the map
      (e.g. skip transient affordances like input slots). */
  objectFilter?: (o: WorldObject) => boolean
  /** Fill for object rects: a fixed string or a per-object resolver.
      Falls back to `o.style?.fill`, then the `.ki-minimap-obj` CSS. */
  objectFill?: string | ((o: WorldObject) => string | undefined)
  /** Margin around the content bounds, as a fraction of the larger
      content side (default 0.1). */
  pad?: number
  className?: string
  style?: CSSProperties
}

/** Overview map: every object as a rect plus the current viewport frame.
    Click/drag pans the canvas so that point lands at its center. */
export function IsleMiniMap({
  engine,
  view,
  objectFilter,
  objectFill,
  pad = 0.1,
  className,
  style,
}: IsleMiniMapProps) {
  useEngineVersion(engine)
  const ref = useRef<HTMLDivElement>(null)

  const bounds = contentBounds(engine.doc, objectFilter)
  const m = bounds ? Math.max(bounds.w, bounds.h) * pad : 0
  const vb = bounds && {
    x: bounds.x - m,
    y: bounds.y - m,
    w: bounds.w + 2 * m,
    h: bounds.h + 2 * m,
  }

  const tl = engine.screenToWorld({ x: 0, y: 0 })
  const br = engine.screenToWorld({ x: view.w, y: view.h })
  const vRect = {
    x: Math.min(tl.x, br.x),
    y: Math.min(tl.y, br.y),
    w: Math.abs(br.x - tl.x),
    h: Math.abs(br.y - tl.y),
  }

  const flip = engine.doc.origin === 'bottom-left'
  const objects = engine.doc.objects.filter((o) => objectFilter?.(o) ?? true)

  const fillOf = (o: WorldObject): string | undefined =>
    typeof objectFill === 'function'
      ? objectFill(o)
      : (objectFill ?? o.style?.fill)

  /** Pan so world point `w` lands at the canvas center. */
  const centerOn = (w: { x: number; y: number }) => {
    const u = unitToPx(engine.doc.units) * engine.viewport.zoom
    engine.setViewport({
      x: view.w / 2 - w.x * u,
      y:
        engine.doc.origin === 'top-left'
          ? view.h / 2 - w.y * u
          : view.h / 2 + w.y * u,
    })
  }

  const panTo = (clientX: number, clientY: number) => {
    const el = ref.current
    if (!el || !vb) return
    const r = el.getBoundingClientRect()
    const fx = (clientX - r.left) / r.width
    const fy = (clientY - r.top) / r.height
    centerOn({
      x: vb.x + fx * vb.w,
      // bottom-left origin: world y grows up, svg y grows down
      y: flip ? vb.y + (1 - fy) * vb.h : vb.y + fy * vb.h,
    })
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    panTo(e.clientX, e.clientY)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 0) panTo(e.clientX, e.clientY)
  }
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId)
  }

  return (
    <div
      ref={ref}
      className={className ?? 'ki-minimap'}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {vb && (
        <svg
          viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <g
            transform={
              flip ? `translate(0 ${2 * vb.y + vb.h}) scale(1,-1)` : undefined
            }
          >
            {objects.map((o) => {
              const f = fillOf(o)
              return (
                <rect
                  key={o.id}
                  className="ki-minimap-obj"
                  x={o.x}
                  y={o.y}
                  width={o.w}
                  height={o.h}
                  style={f ? { fill: f } : undefined}
                />
              )
            })}
            <rect
              className="ki-minimap-view"
              x={vRect.x}
              y={vRect.y}
              width={vRect.w}
              height={vRect.h}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        </svg>
      )}
    </div>
  )
}
