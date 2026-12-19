import { parkLayout, fitMap } from './park.js'

const $ = (id) => document.getElementById(id)
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

export function parkMap(habitats, position) {
  const { stops, zones, trail, layout } = parkLayout(habitats)
  const viewport = $('mapViewport'),
    sheet = $('mapSheet'),
    pins = [...$('stops').children]
  const f = layout.frame
  sheet.querySelector('svg').setAttribute('viewBox', [f.left, f.top, f.width, f.height].join(' '))
  $('parkArt').hidden = !trail
  $('trailLine').setAttribute(
    'd',
    layout.paths
      .map((p) => 'M' + p.points.map(([x, z]) => x.toFixed(2) + ' ' + z.toFixed(2)).join(' L'))
      .join(' ')
  )
  // Use short common names in the phone overview. Keep the full name
  // accessible and show it again when someone selects a section.
  const shortNames = {
    'Eurasian brown bear': 'Brown bear',
    'American black bear': 'Black bear',
    'Reticulated python': 'Reticulated',
    'Indian rock python': 'Rock python',
    'Green anaconda': 'Anaconda',
    'Tropical aviary': 'Tropical birds',
    'Saltwater crocodile': 'Saltwater croc',
    'American alligator': 'Alligator',
    'Mugger crocodile': 'Mugger',
    'Bengal tiger': 'Tiger',
    'African lion': 'Lion',
    'African elephant': 'Elephant',
    Hippopotamus: 'Hippo',
    'Great white shark': 'Great white',
    'Great hammerhead': 'Hammerhead',
  }
  pins.forEach((pin, i) => {
    const h = habitats[i]
    if (h.id === 'crocodile' && !h.model) pin.querySelector('canvas').style.objectPosition = '83% center'
    pin.setAttribute('aria-label', i + 1 + '. ' + h.name + ', ' + h.place)
    pin.querySelector('span').dataset.short = shortNames[h.name] || h.name
  })
  const pointers = new Map()
  let current, selected, width, height, animation, dragging
  let view = { x: 0, y: 0, zoom: 1 }

  function paint({ x, y, zoom }) {
    x = clamp(x, width * (1 - zoom), 0)
    y = clamp(y, height * (1 - zoom), 0)
    view = { x, y, zoom }
    const p = position(),
      you = layout.mapPoint(p.x, p.z)
    Object.assign($('you').style, {
      left: x + width * zoom * you.x + 'px',
      top: y + height * zoom * you.y + 'px',
      transform: 'translate(-50%,-50%) rotate(' + p.yaw + 'rad)',
    })
    sheet.style.transform = `translate(${x}px,${y}px) scale(${zoom})`
    viewport.classList.toggle('detail', !!selected || zoom > (width < 700 ? 1.68 : 1.4))
    $('zoomLevel').textContent = Math.round(zoom * 100) + '%'
    $('zoomOut').disabled = zoom <= 1
    $('zoomIn').disabled = zoom >= 4
    // Project pins separately so labels and hit areas keep their screen size.
    pins.forEach((pin, i) => {
      const px = x + width * zoom * stops[i].x,
        py = y + height * zoom * stops[i].y
      pin.style.left = px + 'px'
      pin.style.top = py + 'px'
      pin.style.setProperty('--left', px + 'px')
      pin.style.setProperty('--right', width - px + 'px')
      pin.classList.toggle('flip', !selected && zoom > 1 && py > height - Math.min(height * 0.25, 102))
      pin.hidden = !!(selected && stops[i].zone !== selected) || px < 0 || px > width || py < 0 || py > height
    })
    for (const button of $('zones').children)
      button.setAttribute(
        'aria-pressed',
        String(button.textContent === (selected || (zoom === 1 ? 'Whole park' : '')))
      )
  }
  function fit(zone, animate = true) {
    cancelAnimationFrame(animation)
    selected = zone
    const target = fitMap(
      stops.filter((p) => p.zone === zone),
      width,
      height
    )
    const start = view,
      begin = performance.now()
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return paint(target)
    function tween(now) {
      const t = clamp((now - begin) / 300, 0, 1),
        w = 1 - (1 - t) ** 3
      const blend = (key) => start[key] + w * (target[key] - start[key])
      if (t === 1) return paint(target)
      paint({ x: blend('x'), y: blend('y'), zoom: blend('zoom') })
      animation = requestAnimationFrame(tween)
    }
    animation = requestAnimationFrame(tween)
  }
  for (const name of ['Whole park', ...zones]) {
    const button = document.createElement('button')
    button.textContent = name
    button.onclick = () => fit(name === 'Whole park' ? null : name)
    $('zones').append(button)
  }
  function transform(factor, cx = width / 2, cy = height / 2, dx = 0, dy = 0) {
    cancelAnimationFrame(animation)
    selected = null
    const zoom = clamp(view.zoom * factor, 1, 4),
      k = zoom / view.zoom
    paint({ zoom, x: cx + (view.x - cx) * k + dx, y: cy + (view.y - cy) * k + dy })
  }
  $('zoomIn').onclick = () => transform(1.4)
  $('zoomOut').onclick = () => transform(1 / 1.4)
  $('zoomLevel').onclick = () => fit(null)
  $('locate').onclick = () => fit(stops[current].zone)
  function point(e) {
    const r = viewport.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  viewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const { x, y } = point(e)
      transform(
        Math.exp(clamp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.012 : 0.002), -0.6, 0.6)),
        x,
        y
      )
    },
    { passive: false }
  )
  viewport.ondblclick = (e) => {
    if (e.target.closest('button')) return
    const { x, y } = point(e)
    transform(1.7, x, y)
  }
  function gesture() {
    const [a, b] = pointers.values()
    if (!b) return { ...a, d: 1 }
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
  }
  viewport.onpointerdown = (e) => {
    if (e.button !== 0) return
    if (!pointers.size) dragging = false
    pointers.set(e.pointerId, point(e))
    const target = e.target.closest('button') || viewport
    target.setPointerCapture(e.pointerId)
    if (pointers.size > 1) dragging = true
  }
  viewport.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return
    const before = gesture(),
      p = point(e)
    if (!dragging && Math.hypot(before.x - p.x, before.y - p.y) < 5) return
    dragging = true
    pointers.set(e.pointerId, p)
    const after = gesture()
    transform(after.d / before.d, before.x, before.y, after.x - before.x, after.y - before.y)
  }
  viewport.onlostpointercapture =
    viewport.onpointerup =
    viewport.onpointercancel =
      (e) => pointers.delete(e.pointerId)
  viewport.addEventListener(
    'click',
    (e) => {
      if (dragging && e.detail) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true
  )
  function resize() {
    if (!viewport.clientWidth) return
    width = viewport.clientWidth
    height = viewport.clientHeight
    fit(selected, false)
  }
  new ResizeObserver(resize).observe(viewport)
  function keydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'KeyM') {
      e.preventDefault()
      $('panel').close()
      return
    }
    if (e.key === '+' || e.key === '=') transform(1.4)
    else if (e.key === '-') transform(1 / 1.4)
    else if (e.key === '0') fit(null)
    else if (e.key.startsWith('Arrow')) {
      const i = pins.indexOf(document.activeElement)
      const n =
        ((i < 0 ? current : i) + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1) + pins.length) %
        pins.length
      if (view.zoom > 1 || selected) fit(stops[n].zone, false)
      pins[n].focus({ preventScroll: true })
    } else return
    e.preventDefault()
  }
  return {
    keydown,
    open(index) {
      current = index
      selected = null
      pointers.clear()
      $('locate').querySelector('b').textContent = habitats[current].name
      resize()
      pins[current].focus({ preventScroll: true })
    },
  }
}
