import { planTrails } from './trails.js'
export { sectionName } from './trails.js'
export function parkLayout(habitats) {
  const layout = planTrails(habitats)
  const stops = layout.stops.map((s) => ({
    zone: s.zone,
    ...layout.mapPoint(s.x, s.z - (s.h.ocean ? 36 : 24)),
  }))
  return { stops, zones: [...new Set(stops.map((s) => s.zone))], trail: layout.standard, layout }
}
export function fitMap(points, width, height) {
  if (!points.length) return { zoom: 1, x: 0, y: 0 }
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys)
  // Leave space for fixed-size badges and captions below the portraits.
  const top = Math.min(width < 700 ? 30 : 53, height * 0.12),
    bottom = Math.min(width < 700 ? 82 : 103, height * 0.24)
  const zoom = Math.max(
    1,
    Math.min(
      2.65,
      (1 - Math.min(width < 700 ? 0.26 : 0.38, 184 / width)) / (r - l || 0.01),
      (1 - (top + bottom) / height) / (b - t || 0.01)
    )
  )
  return {
    zoom,
    x: ((1 - (l + r) * zoom) * width) / 2,
    y: ((1 - (t + b) * zoom) * height + top - bottom) / 2,
  }
}
