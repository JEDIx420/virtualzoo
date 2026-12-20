// Coordinates in metres. The centre of each viewing window is (x,z).
// Positive Z is south. Draw the map, mesh and collision limits from these same polylines.
const sites = {
  panda: [38, -174],
  kangaroo: [160, -168],
  camel: [282, -174],
  zebra: [38, -82],
  giraffe: [160, -76],
  stag: [282, -82],
  anaconda: [0, 0],
  reticulated: [64, 3],
  rockpython: [128, -2],
  cobra: [192, 0],
  aviary: [256, 4],
  vultures: [320, 0],
  butterflies: [406, 2],
  mugger: [0, 76],
  alligator: [64, 72],
  tiger: [144, 78],
  lion: [208, 73],
  elephant: [298, 77],
  crocodile: [0, 150],
  gharial: [64, 150],
  grizzly: [128, 148],
  brownBear: [192, 151],
  blackBear: [256, 146],
  hippo: [320, 150],
  shark: [52, 246],
  hammerhead: [124, 246],
  bullShark: [196, 246],
  tigerShark: [268, 246],
}
export const sectionName = (h) =>
  h.grazer
    ? ['panda', 'kangaroo', 'camel'].includes(h.id)
      ? 'World trail'
      : 'Grasslands'
    : h.aviary
      ? 'Aviaries'
      : h.snake
        ? 'Snakes'
        : h.bear
          ? 'Bears'
          : h.id === 'crocodile'
            ? 'Crocodilians'
            : h.ocean
              ? 'Aquarium'
              : h.id === 'lion' || h.id === 'tiger'
                ? 'Big cats'
                : 'Giants'
export const atlas = { left: -46, top: -252, width: 510, height: 514 }
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
function curve(points) {
  // Cut the corners twice, retaining exact endpoints for the junctions.
  for (let n = 0; n < 2; n++) {
    const out = [points[0]]
    for (let j = 1; j < points.length; j++)
      out.push(mix(points[j - 1], points[j], 0.24), mix(points[j - 1], points[j], 0.76))
    out.push(points.at(-1))
    points = out
  }
  return points
}
const birdWalk = [
  [0, 3.15],
  [0, 0],
  [-6, -10],
  [3, -19],
  [7, -28],
]
export function planTrails(habitats) {
  const keys = habitats.map((h) => h.variant || h.id)
  const standard =
    keys.length === Object.keys(sites).length &&
    new Set(keys).size === keys.length &&
    keys.every((k) => k in sites)
  const stops = habitats.map((h, i) => {
    const [x, z] = standard ? sites[keys[i]] : [i * 88, Math.sin(i * 1.7) * 6]
    return { x, z, h, zone: sectionName(h), i }
  })
  const paths = [],
    junctions = []
  const path = (points, indoors = false) => paths.push({ points, indoors })
  const link = (...points) => path(curve(points))
  const apron = (s) => [s.x, s.z + 3.15]
  const door = (s) => (s.h.ocean ? 36 : 10)
  // Gently bend the walks between flat viewing terraces.
  function promenade(row, nodes) {
    const pts = []
    for (const s of row) {
      const [x, z] = apron(s)
      const span = door(s)
      pts.push([x - span, z], [x, z], [x + span, z])
    }
    pts.push(...nodes)
    pts.sort((a, b) => a[0] - b[0])
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j],
        d = b[0] - a[0]
      if (d < 0.01) continue
      if (d <= 11 || row.some((s) => s.h.ocean && a[0] >= s.x - 36 && b[0] <= s.x + 36)) path([a, b])
      else {
        const bend = d > 24 ? Math.min(10, d * 0.2) : 0
        link(
          a,
          [a[0] + d * 0.24, a[1]],
          [a[0] + d * 0.47, Math.max(a[1], b[1]) + bend],
          [b[0] - d * 0.21, b[1]],
          b
        )
      }
    }
  }
  if (standard) {
    const lines = [
      [
        [-37, 12],
        [96, 12],
        [224, 13],
        [355, 10],
      ],
      [
        [-37, 87],
        [104, 89],
        [246, 87],
        [355, 89],
      ],
      [
        [-37, 161],
        [96, 162],
        [224, 161],
        [355, 162],
      ],
    ]
    const gardenCorner = [449, 10]
    lines.forEach((row, i) =>
      promenade(
        stops.filter((s) => Math.round(s.z / 75) === i),
        i === 0 ? [...row, gardenCorner] : row
      )
    )
    for (let i = 0; i < 4; i++) {
      const [a, b, c] = lines.map((row) => row[i])
      link(
        a,
        [a[0] + (i === 2 ? 15 : 0), 20],
        [b[0] + (i % 2 ? -4 : 5), 34],
        [b[0] + (i % 2 ? 5 : -4), 58],
        [b[0], 73],
        b
      )
      link(b, [c[0], 98], [c[0] + (i % 2 ? -3 : 3), 114], [c[0] + (i % 2 ? 3 : -3), 137], c)
    }
    junctions.push(...lines.flat())
    const [west, mid, east, far] = lines[2],
      entry = [-14, 229],
      left = [1, 249.15],
      right = [324, 249.15]
    link(west, [-36, 189], [-24, 196], [-33, 219], entry)
    link(entry, [-15, 243], [-8, 249], left)
    link(mid, [83, 167], [45, 169], [13, 169], [2, 186], [7, 218], [2, 236], left)
    link(east, [244, 168], [288, 169], [318, 171], [325, 194], [315, 223], right)
    link(far, [350, 195], [345, 220], [344, 247], right)
    const windows = stops
      .filter((s) => s.h.ocean)
      .sort((a, b) => a.x - b.x)
      .map(apron)
    path([left, [16, 249.15], ...windows, [304, 249.15], right])
    junctions.push(left, right, entry)

    // Both northern walks run from west to east in brochure order. Keep the
    // four northbound links in the gaps between the serpent houses and domes.
    let south = lines[0]
    for (const northZ of [-66, -158]) {
      const north = [
        [-37, northZ],
        [100, northZ],
        [220, northZ],
        [355, northZ],
      ]
      const row = stops.filter((s) => s.h.grazer && s.z < northZ && s.z > northZ - 30)
      promenade(row, north)
      for (const [i, a] of north.entries()) {
        const b = south[i]
        const bend = i % 2 ? -1 : 1
        link(
          a,
          [a[0], northZ + 13],
          [a[0] + 4 * bend, northZ + 30],
          [b[0] - 4 * bend, b[1] - 23],
          [b[0], b[1] - 10],
          b
        )
      }
      if (northZ === -66) link(north[3], [385, -64], [425, -68], [455, -50], [449, -15], gardenCorner)
      junctions.push(...north)
      south = north
    }
    junctions.push(gardenCorner)
  } else {
    promenade(stops, [])
    const first = stops[0],
      last = stops.at(-1)
    const start = [first.x - door(first), first.z + 3.15],
      end = [last.x + door(last), last.z + 3.15]
    link(start, [start[0] - 9, start[1]], [start[0] - 9, 30], [end[0] + 9, 30], [end[0] + 9, end[1]], end)
  }
  for (const s of stops)
    if (s.h.aviary)
      path(
        birdWalk.map(([x, z]) => [s.x + x, s.z + z]),
        true
      )
  const segments = []
  for (const { points, indoors } of paths) {
    for (let k = 1; k < points.length; k++) {
      const [x, z] = points[k - 1],
        dx = points[k][0] - x,
        dz = points[k][1] - z
      segments.push({ x, z, dx, dz, l2: dx * dx + dz * dz, indoors })
    }
  }
  function project(x, z) {
    let best = Infinity,
      px = x,
      pz = z,
      indoor = false
    for (const e of segments) {
      const u = Math.max(0, Math.min(1, ((x - e.x) * e.dx + (z - e.z) * e.dz) / e.l2))
      const tx = e.x + u * e.dx,
        tz = e.z + u * e.dz,
        d = (x - tx) ** 2 + (z - tz) ** 2
      if (d < best) {
        px = tx
        pz = tz
        best = d
        indoor = e.indoors
      }
    }
    return { x: px, z: pz, distance: Math.sqrt(best), indoor }
  }
  function constrain(x, z) {
    const p = project(x, z)
    const f = Math.min(1, (p.indoor ? 1.45 : 1.97) / Math.max(0.0001, p.distance))
    return [p.x + f * (x - p.x), p.z + f * (z - p.z)]
  }
  function nearest(x, z) {
    let best = Infinity,
      index = 0
    for (const s of stops) {
      const dz = z - s.z - 3.15,
        dx = x - s.x
      const d = dx * dx + dz * dz
      if (d < best) {
        best = d
        index = s.i
      }
    }
    return index
  }
  // Joined tanks share the same roof. Fade only at outdoor doors.
  const galleries = []
  for (const s of stops.filter((s) => s.h.ocean).sort((a, b) => a.x - b.x)) {
    const prev = galleries.at(-1)
    if (prev?.z === s.z && prev.right === s.x - 36) prev.right = s.x + 36
    else galleries.push({ left: s.x - 36, right: s.x + 36, z: s.z })
  }
  function galleryLight(x, z) {
    const smooth = (v) => {
      const t = Math.max(0, Math.min(1, v))
      return t * t * (3 - 2 * t)
    }
    return Math.max(
      0,
      ...galleries.map(
        (g) => smooth(Math.min(x - g.left, g.right - x) / 8) * smooth((7.8 - Math.abs(z - g.z)) / 2)
      )
    )
  }
  const frame = standard ? atlas : { left: -55, top: -84, width: stops.at(-1).x + 110, height: 136 }
  const mapPoint = (x, z) => ({ x: (x - frame.left) / frame.width, y: (z - frame.top) / frame.height })
  return { stops, paths, junctions, standard, frame, project, constrain, nearest, mapPoint, galleryLight }
}
