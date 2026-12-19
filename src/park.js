// Habitat centres in the illustrated plan, in source-image pixels.
const sites = {
  crocodile: [215, 618],
  gharial: [386, 386],
  mugger: [176, 224],
  alligator: [466, 140],
  tiger: [797, 182],
  lion: [1097, 142],
  elephant: [1450, 239],
  hippo: [1440, 629],
  shark: [977, 676],
  hammerhead: [672, 535],
}
export function sectionName(h) {
  if (h.id === 'crocodile') return 'Crocodilians'
  if (h.ocean) return 'Aquarium'
  if (h.id === 'lion' || h.id === 'tiger') return 'Big cats'
  return 'Giants'
}
export function parkLayout(habitats) {
  const names = habitats.map((h) => h.variant || h.id)
  const custom = new Set(names).size < names.length
  const cols = Math.ceil(Math.sqrt(names.length * 1.6))
  const rows = Math.ceil(names.length / cols)
  const stops = habitats.map((h, i) => {
    // Forks with repeated species need a unique target for every stop.
    const row = Math.floor(i / cols)
    const column = row % 2 ? cols - 1 - (i % cols) : i % cols
    const [x, y] = sites[names[i]]
    return {
      zone: sectionName(h),
      x: custom ? (column + 0.5) / cols : x / 1672,
      y: custom ? (row + 0.42) / rows : y / 941,
    }
  })
  return {
    stops,
    zones: [...new Set(stops.map((s) => s.zone))],
    trail: names.join() === Object.keys(sites).join(),
  }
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
      (1 - Math.min(0.46, 218 / width)) / (r - l || 0.01),
      (1 - (top + bottom) / height) / (b - t || 0.01)
    )
  )
  return {
    zoom,
    x: ((1 - (l + r) * zoom) * width) / 2,
    y: ((1 - (t + b) * zoom) * height + top - bottom) / 2,
  }
}
