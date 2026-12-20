import './entrance.css'
import { mapPages } from './park.js'

// Percentage positions on the landscape painting and its narrower centre crop.
// The latter keeps palms and pavilions in proportion on portrait screens.
const pins = {
  Crocodiles: [15, 60, 19, 61],
  'Big cats': [49, 50, 49, 50],
  Giants: [84, 57, 82, 59],
  Aquarium: [50, 88, 50, 88],
  Bears: [49, 68, 51, 73],
  Aviaries: [79, 36, 76, 36],
  Snakes: [27, 37, 24, 36],
  Grasslands: [30, 20, 31, 21],
  'World trail': [58, 8, 61, 8],
}
const two = (n) => String(n).padStart(2, '0')
const mark = '<img class="admit-mark" src="./mark.svg" alt="">'
const arrow =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>'

function ticket(habitats) {
  const el = document.createElement('div')
  el.className = 'admit-ticket'
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = `
    <div class="admit-stock">
      <img class="admit-print" alt="">
      <div class="admit-copy">
        ${mark}
        <strong></strong>
        <span>Wildlife explorer</span>
      </div>
      <div class="admit-stub">
        <span>Admit one</span>
        <div class="admit-seal">${mark}<b>Admitted</b></div>
        <i></i>
      </div>
    </div>`
  el.querySelector('strong').textContent = document.querySelector('.brand span')?.textContent || 'Virtual Zoo'
  const exhibit = habitats.find((h) => h.id === 'tiger') || habitats[0]
  el.querySelector('.admit-print').src = './' + encodeURI(exhibit.mapArt)
  return el
}

function habitatButton(h, index, visit) {
  const button = document.createElement('button')
  button.dataset.visit = index
  const picture = new Image()
  picture.alt = ''
  picture.draggable = false
  picture.onerror = () => {
    picture.onerror = null
    picture.src = './map/grove.webp'
  }
  picture.src = './' + encodeURI(h.mapArt)
  const caption = document.createElement('span')
  caption.innerHTML = '<small></small><strong></strong>'
  caption.querySelector('small').textContent = h.place
  caption.querySelector('strong').textContent = h.name
  button.append(picture, caption)
  button.insertAdjacentHTML('beforeend', arrow)
  button.onclick = () => visit(index)
  return button
}

// Only the destination is committed. The park can keep its current clock,
// camera and group state until the visitor has finished choosing.
export async function pickEntrance(habitats) {
  if (habitats.length < 2) return 0
  const pages = mapPages(habitats)
  const dialog = document.createElement('dialog')
  dialog.id = 'entrance'
  dialog.setAttribute('aria-labelledby', 'entry-heading')
  dialog.innerHTML = `
    <section class="entry-book" hidden>
      <header>
        <button data-return-map>${arrow} Zoo map</button>
        <h2 id="entry-heading" tabindex="-1" aria-live="polite"></h2>
        <span class="entry-hint">Pick a section</span>
        <div class="entry-pager">
          <button aria-label="Previous section">${arrow}</button>
          <span></span>
          <button aria-label="Next section">${arrow}</button>
        </div>
      </header>
      <div class="entry-sheet">
        <div class="entry-park"></div>
        <div class="entry-stops" hidden></div>
      </div>
    </section>`
  const $ = (selector) => dialog.querySelector(selector)
  const book = $('.entry-book'),
    heading = $('h2'),
    back = $('[data-return-map]')
  const map = $('.entry-park'),
    stops = $('.entry-stops'),
    pager = $('.entry-pager')
  const pass = ticket(habitats)
  dialog.append(pass)
  let current = -1,
    timer
  const labels = pages.map(({ name }, i) => {
    const pin = document.createElement('button')
    pin.dataset.zone = i
    const [x, y, sx, sy] = pins[name] || []
    if (x) pin.style.cssText = `--x:${x}%;--y:${y}%;--sx:${sx}%;--sy:${sy}%`
    else map.classList.add('entry-index') // custom parks with split sections
    const flag = document.createElement('span')
    const n = document.createElement('b')
    n.textContent = two(i + 1)
    n.setAttribute('aria-hidden', 'true')
    flag.append(n, name)
    pin.append(flag)
    pin.onclick = () => show(i)
    map.append(pin)
    return pin
  })
  function show(index) {
    const page = pages[index]
    const from = current
    current = index
    map.hidden = !!page
    back.hidden = !page
    stops.hidden = !page
    pager.hidden = !page || pages.length === 1
    $('.entry-hint').hidden = !!page
    if (page) {
      heading.textContent = page.name
      pager.querySelector('span').textContent = two(index + 1) + ' / ' + two(pages.length)
      stops.dataset.count = page.indices.length
      stops.replaceChildren(...page.indices.map((i) => habitatButton(habitats[i], i, visit)))
    } else {
      heading.innerHTML = 'Where to <em>first?</em>'
    }
    const target = !page && from >= 0 ? labels[from] : heading
    target.focus({ preventScroll: true })
  }
  function turn(delta) {
    show((current + delta + pages.length) % pages.length)
  }
  function openMap() {
    clearTimeout(timer)
    pass.remove()
    book.hidden = false
    show(-1)
  }
  function visit(i) {
    dialog.close(String(i))
  }
  back.onclick = () => show(-1)
  pager.firstElementChild.onclick = () => turn(-1)
  pager.lastElementChild.onclick = () => turn(1)
  // Keep keys off global game shortcuts while the modal is open.
  dialog.oncancel = (event) => {
    event.preventDefault()
    if (book.hidden) openMap()
    else if (current >= 0) show(-1)
  }
  dialog.onkeydown = (event) => {
    event.stopPropagation()
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (book.hidden) {
      if (event.key !== 'Enter' && event.key !== ' ') return
      openMap()
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const delta = event.key === 'ArrowRight' ? 1 : -1
      if (current >= 0) turn(delta)
      else {
        const i = labels.indexOf(document.activeElement)
        labels[(i < 0 ? (delta > 0 ? 0 : pages.length - 1) : i + delta + pages.length) % pages.length].focus()
      }
    } else return
    event.preventDefault()
  }
  dialog.onkeyup = dialog.onwheel = dialog.onpointerdown = (e) => e.stopPropagation()
  document.body.append(dialog)
  dialog.showModal()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) openMap()
  else timer = setTimeout(openMap, 1450)
  await new Promise((done) => (dialog.onclose = done))
  dialog.remove()
  return Number(dialog.returnValue)
}
