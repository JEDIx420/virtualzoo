import { mapPages } from './park.js'

const $ = (id) => document.getElementById(id)
const number = (n) => String(n).padStart(2, '0')

// Positions are the centres of the printed labels, in percent of the sheet.
// Fold long walks into two rows and stagger the stops on narrow paper.
// Each route uses the same 100 by 100 coordinates as its labels. Draw the
// bends in the negative space between the paintings, including in portrait.
const layouts = {
  wide: [
    { points: [[50, 81]], route: 'M0 76 Q25 92 50 81 T100 81' },
    {
      points: [
        [28, 74],
        [72, 81],
      ],
      route: 'M0 82 Q15 69 28 74 C48 82 54 74 72 81 S91 79 100 80',
    },
    {
      points: [
        [20, 66],
        [50, 83],
        [80, 66],
      ],
      route: 'M0 77 Q12 62 20 66 C34 69 30 88 50 83 S63 72 80 66 Q90 64 100 74',
    },
    {
      points: [
        [16, 61],
        [39, 81],
        [61, 61],
        [84, 81],
      ],
      route: 'M0 72 Q9 57 16 61 C27 66 25 85 39 81 S49 56 61 61 S72 85 84 81 Q92 80 100 71',
    },
  ],
  spread: [
    { points: [[50, 80]], route: 'M0 78 Q25 90 50 80 T100 82' },
    {
      points: [
        [28, 71],
        [72, 78],
      ],
      route: 'M0 81 Q15 67 28 71 C50 79 48 69 72 78 S91 77 100 75',
    },
    {
      points: [
        [21, 59],
        [50, 82],
        [79, 59],
      ],
      route: 'M0 67 Q12 56 21 59 C34 64 29 86 50 82 S62 68 79 59 Q90 55 100 66',
    },
    {
      points: [
        [29, 45],
        [71, 49],
        [32, 86],
        [68, 90],
      ],
      route:
        'M0 54 C9 35 15 48 29 45 S41 53 50 49 S60 51 71 49 Q89 56 100 44 M50 49 C43 57 57 79 50 88 M0 90 Q17 79 32 86 Q43 92 50 88 T68 90 Q90 97 100 84',
    },
  ],
  tall: [
    { points: [[50, 72]], route: 'M0 60 C22 71 28 79 50 72 S74 71 100 84' },
    {
      points: [
        [40, 44],
        [60, 84],
      ],
      route: 'M0 52 Q19 40 40 44 C75 51 7 54 23 74 Q30 85 60 84 T100 75',
    },
    {
      points: [
        [27, 35],
        [73, 60],
        [27, 85],
      ],
      route: 'M0 40 Q12 32 27 35 C58 38 34 59 73 60 C88 62 85 71 67 74 S55 85 27 85 Q15 84 0 76',
    },
    {
      points: [
        [28, 34],
        [72, 48],
        [28, 71],
        [72, 85],
      ],
      route:
        'M0 42 Q14 32 28 34 C55 36 40 48 72 48 C85 57 58 54 54 61 Q50 70 28 71 C52 75 39 85 72 85 Q90 87 100 77',
    },
  ],
}

export function parkMap(habitats, visit) {
  const pages = mapPages(habitats)
  const viewport = $('mapViewport'),
    zones = $('zones')
  const lines = viewport.querySelectorAll('.mapTrail path')
  const images = [$('mapPaper'), $('mapPortrait')]
  const pins = habitats.map((h, i) => {
    const pin = document.createElement('button')
    const image = new Image()
    image.alt = ''
    image.draggable = false
    image.onerror = () => {
      image.onerror = null
      image.src = './map/grove.webp'
    }
    image.src = './' + encodeURI(h.mapArt)
    images.push(image)
    const label = document.createElement('span')
    const badge = document.createElement('b')
    badge.textContent = number(i + 1)
    label.append(badge, h.name)
    pin.append(image, label)
    pin.setAttribute('aria-label', i + 1 + '. ' + h.name + ', ' + h.place)
    pin.onclick = () => visit(i)
    $('stops').append(pin)
    return pin
  })
  let current,
    page = 0
  function draw() {
    const width = viewport.clientWidth,
      height = viewport.clientHeight
    if (!width || !height) return
    const format = width < height * 0.92 ? 'tall' : width > height * 2.15 ? 'wide' : 'spread'
    const { indices } = pages[page]
    const { points, route } = layouts[format][indices.length - 1]
    const folded = indices.length === 4 && format === 'spread'
    viewport.dataset.format = format
    viewport.dataset.size = indices.length
    for (const line of lines) line.setAttribute('d', route)
    // The marsh and bayou are on the northern path above the estuary.
    const northern =
      folded && indices.map((i) => habitats[i].profile).join() === 'crocodile,gharial,mugger,alligator'
    indices.forEach((index, slot) => {
      const [x, y] = points[northern ? (slot + 2) % 4 : slot]
      pins[index].style.left = x + '%'
      pins[index].style.top = y + '%'
    })
  }
  new ResizeObserver(draw).observe(viewport)

  const tabs = pages.map(({ name }, i) => {
    const tab = document.createElement('button')
    tab.textContent = name
    tab.onclick = () => turn(i)
    zones.append(tab)
    return tab
  })
  function turn(next) {
    page = (next + pages.length) % pages.length
    const { name, indices } = pages[page]
    $('mapTitle').textContent = name
    $('mapCount').textContent = number(page + 1) + ' / ' + number(pages.length)
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(page === i)))
    pins.forEach((pin, i) => {
      pin.hidden = !indices.includes(i)
    })
    draw()
    tabs[page].scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function locate() {
    turn(pages.findIndex((p) => p.indices.includes(current)))
    pins[current].focus({ preventScroll: true })
  }
  $('mapPager').hidden = pages.length === 1
  $('mapPrev').onclick = () => turn(page - 1)
  $('mapNext').onclick = () => turn(page + 1)
  $('locate').onclick = locate

  onSwipe(viewport, (delta) => turn(page + delta))
  function keydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'KeyM') $('panel').close()
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const onTab = zones.contains(document.activeElement)
      turn(page + (e.key === 'ArrowLeft' ? -1 : 1))
      const target = onTab ? tabs[page] : pins[pages[page].indices[0]]
      target.focus({ preventScroll: true })
    } else return
    e.preventDefault()
  }
  return {
    ready: Promise.allSettled(images.map((img) => img.decode())),
    keydown,
    open(index) {
      current = index
      $('locate').querySelector('b').textContent = habitats[current].name
      locate()
    },
  }
}

export function onSwipe(viewport, turn) {
  // Swipes may start on a button. Keep a short tap on that same target
  // clickable and suppress the synthetic click following a page turn.
  let start, swiped
  viewport.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    start = e
    swiped = false
    const target = e.target.closest('button') || viewport
    target.setPointerCapture(e.pointerId)
  }
  viewport.onpointercancel = () => {
    start = null
  }
  viewport.onpointerup = (e) => {
    if (start?.pointerId !== e.pointerId) return
    const dx = e.clientX - start.clientX,
      dy = e.clientY - start.clientY
    start = null
    if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.3)) {
      swiped = true
      turn(dx < 0 ? 1 : -1)
    }
  }
  viewport.addEventListener(
    'click',
    (e) => {
      if (swiped && e.detail) e.stopPropagation()
    },
    true
  )
}
