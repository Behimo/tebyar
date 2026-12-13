import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

const mapCache = new Map<string, string>()

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function roundedRectSdf(px: number, py: number, w: number, h: number, r: number): number {
  const cx = px - w / 2
  const cy = py - h / 2
  const hx = w / 2 - r
  const hy = h / 2 - r
  const qx = Math.abs(cx) - hx
  const qy = Math.abs(cy) - hy
  const inner = Math.min(Math.max(qx, qy), 0)
  const outer = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  return inner + outer - r
}

function squircleProfile(d: number): number {
  return Math.pow(Math.max(0, 1 - Math.pow(1 - d, 4)), 0.25)
}

function circleProfile(d: number): number {
  return Math.sqrt(Math.max(0, 1 - Math.pow(1 - d, 2)))
}

function computeSnellMagnitudes(surface: 'squircle' | 'circle', n2 = 1.5): number[] {
  const samples = 127
  const n1 = 1.0
  const ratio = n1 / n2
  const fn = surface === 'circle' ? circleProfile : squircleProfile
  const mags: number[] = []
  let maxMag = 1e-6

  for (let i = 0; i < samples; i++) {
    const d = (i + 1) / samples
    const delta = 1e-4
    const h0 = fn(Math.max(d - delta, 0))
    const h1 = fn(Math.min(d + delta, 1))
    const deriv = (h1 - h0) / (2 * delta)
    const nLen = Math.hypot(-deriv, 1)
    if (nLen < 1e-9) {
      mags.push(0)
      continue
    }
    const nx = -deriv / nLen
    const ny = 1 / nLen
    const cosT1 = clamp(ny, -1, 1)
    const sinT1 = Math.sqrt(Math.max(0, 1 - cosT1 * cosT1))
    const sinT2 = sinT1 * ratio
    if (Math.abs(sinT2) > 1) {
      mags.push(0)
      continue
    }
    const cosT2 = Math.sqrt(Math.max(0, 1 - sinT2 * sinT2))
    const refractedX = (ratio * cosT1 - cosT2) * nx
    const mag = Math.abs(refractedX)
    if (mag > maxMag) maxMag = mag
    mags.push(mag)
  }

  return mags.map((m) => m / maxMag)
}

const SQUIRCLE_MAGS = computeSnellMagnitudes('squircle')
const CIRCLE_MAGS = computeSnellMagnitudes('circle')

function buildSnellDisplacementUri(
  width: number,
  height: number,
  radius: number,
  bezel: number,
  surface: 'squircle' | 'circle' = 'squircle',
): string {
  if (typeof document === 'undefined' || width <= 0 || height <= 0) return ''
  const w = Math.max(2, Math.round(width))
  const h = Math.max(2, Math.round(height))
  const r = Math.min(Math.round(radius), Math.floor(Math.min(w, h) / 2))
  const bz = Math.max(4, Math.min(Math.round(bezel), Math.floor(Math.min(w, h) / 2)))
  const key = `${w}x${h}r${r}b${bz}${surface}`
  const cached = mapCache.get(key)
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const img = ctx.createImageData(w, h)
  const data = img.data
  const mags = surface === 'circle' ? CIRCLE_MAGS : SQUIRCLE_MAGS
  const eps = 0.5

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const idx4 = (py * w + px) * 4
      const x = px + 0.5
      const y = py + 0.5
      const dist = roundedRectSdf(x, y, w, h, r)

      if (dist > 0 || dist < -bz) {
        data[idx4] = 128
        data[idx4 + 1] = 128
        data[idx4 + 2] = 0
        data[idx4 + 3] = 255
        continue
      }

      const t = clamp(-dist / bz, 0, 1)
      const sIdx = clamp(Math.floor(t * (mags.length - 1)), 0, mags.length - 1)
      const mag = mags[sIdx]

      const gx = roundedRectSdf(x + eps, y, w, h, r) - roundedRectSdf(x - eps, y, w, h, r)
      const gy = roundedRectSdf(x, y + eps, w, h, r) - roundedRectSdf(x, y - eps, w, h, r)
      const gLen = Math.hypot(gx, gy)

      if (gLen < 1e-6) {
        data[idx4] = 128
        data[idx4 + 1] = 128
        data[idx4 + 2] = 0
        data[idx4 + 3] = 255
        continue
      }

      const nx = -gx / gLen
      const ny = -gy / gLen
      data[idx4] = clamp(Math.round(128 + mag * nx * 127), 0, 255)
      data[idx4 + 1] = clamp(Math.round(128 + mag * ny * 127), 0, 255)
      data[idx4 + 2] = 0
      data[idx4 + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const uri = canvas.toDataURL('image/png')
  if (mapCache.size > 48) {
    const first = mapCache.keys().next().value
    if (first) mapCache.delete(first)
  }
  mapCache.set(key, uri)
  return uri
}

function canUseBackdropSvgFilter(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua)) return false
  return /Chrome\/\d+/.test(ua) || /Edg\/\d+/.test(ua)
}

const CHROMIUM_REFRACT = canUseBackdropSvgFilter()

export function LiquidGlassDefs() {
  const circleMap = useMemo(() => {
    if (!CHROMIUM_REFRACT) return ''
    return buildSnellDisplacementUri(44, 44, 22, 14, 'circle')
  }, [])

  const pillMap = useMemo(() => {
    if (!CHROMIUM_REFRACT) return ''
    return buildSnellDisplacementUri(280, 46, 23, 14, 'squircle')
  }, [])

  if (!CHROMIUM_REFRACT || !circleMap) return null

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={0}
      height={0}
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <defs>
        <filter id="tebmoon-lg-circle" colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
          <feImage result="dispMap" x={0} y={0} width={44} height={44} preserveAspectRatio="none" href={circleMap} />
          <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={-16} xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {pillMap && (
          <filter id="tebmoon-lg-pill" colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
            <feImage result="dispMap" x={0} y={0} width={280} height={46} preserveAspectRatio="none" href={pillMap} />
            <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={-18} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        )}
      </defs>
    </svg>
  )
}

export type LiquidGlassVariant = 'default' | 'sheet' | 'pill' | 'card' | 'vivid'

export function LiquidGlassSurface({
  as = 'div',
  variant = 'default',
  className = '',
  style,
  radius = 24,
  bezel = 18,
  scale = -22,
  blur = 8,
  chromatic = false,
  role,
  ariaLabel,
  children,
}: {
  as?: 'div' | 'nav' | 'section' | 'header'
  variant?: LiquidGlassVariant
  className?: string
  style?: CSSProperties
  radius?: number
  bezel?: number
  scale?: number
  blur?: number
  chromatic?: boolean
  role?: string
  ariaLabel?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const rawId = useId()
  const filterId = `tebmoon-lg-${rawId.replace(/:/g, '')}`
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      const w = Math.round(rect.width)
      const h = Math.round(rect.height)
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const dispMap = useMemo(() => {
    if (!CHROMIUM_REFRACT || size.w <= 0 || size.h <= 0) return ''
    return buildSnellDisplacementUri(size.w, size.h, radius, bezel, 'squircle')
  }, [size.w, size.h, radius, bezel])

  const useRefract = CHROMIUM_REFRACT && Boolean(dispMap)
  const refractFilter = useRefract
    ? `blur(${blur}px) url(#${filterId}) brightness(1.04) saturate(1.55)`
    : `blur(${blur}px) brightness(1.04) saturate(1.45)`

  const Tag = as as 'div'
  const variantClass = variant !== 'default' ? `lg-shell--${variant}` : ''

  return (
    <>
      {useRefract && (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width={0}
          height={0}
          style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
          aria-hidden="true"
        >
          <defs>
            <filter id={filterId} colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
              <feImage
                result="dispMap"
                x={0}
                y={0}
                width={size.w}
                height={size.h}
                preserveAspectRatio="none"
                href={dispMap}
              />
              {chromatic ? (
                <>
                  <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={scale} xChannelSelector="R" yChannelSelector="G" result="dispR" />
                  <feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="Ronly" />
                  <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={Math.round(scale * 1.08)} xChannelSelector="R" yChannelSelector="G" result="dispG" />
                  <feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="Gonly" />
                  <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={Math.round(scale * 1.04)} xChannelSelector="R" yChannelSelector="G" result="dispB" />
                  <feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="Bonly" />
                  <feBlend in="Ronly" in2="Gonly" mode="screen" result="RG" />
                  <feBlend in="RG" in2="Bonly" mode="screen" />
                </>
              ) : (
                <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={scale} xChannelSelector="R" yChannelSelector="G" />
              )}
            </filter>
          </defs>
        </svg>
      )}
      <Tag ref={ref} className={`lg-shell ${variantClass} ${className}`.trim()} style={style} role={role} aria-label={ariaLabel}>
        <span
          className="lg-refract"
          aria-hidden="true"
          style={{ backdropFilter: refractFilter, WebkitBackdropFilter: refractFilter }}
        />
        <span className="lg-tint" aria-hidden="true" />
        <span className="lg-specular" aria-hidden="true" />
        {children}
      </Tag>
    </>
  )
}
