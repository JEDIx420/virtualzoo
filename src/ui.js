import { capacity, portions, remaining } from './feeding.js'
import { climate } from './climate.js'
import { viewsFor } from './aviary.js'
import { parkMap, onSwipe } from './parkMap.js'
import { sectionName } from './park.js'
import {
  Gamepad2,
  Coffee,
  BookOpen,
  Footprints,
  AudioLines,
  Binoculars,
  Crosshair,
  Orbit,
  MoveUp,
  ScanEye,
  Telescope,
  createIcons,
  createElement,
  Map as MapIcon,
  VolumeX,
  Volume2,
  Maximize,
  Minimize,
  CircleHelp,
  ArrowLeft,
  ArrowRight,
  Camera,
  ArrowUpRight,
  ArrowUpFromLine,
  Waves,
  Zap,
  Fish,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Mouse,
  ScanSearch,
  X,
  Beef,
  Rabbit,
  Rat,
  Drumstick,
  Apple,
  LeafyGreen,
  Navigation,
  ChevronsUp,
} from 'lucide'
import { habitats } from './simulation.js'
import { hasVoice } from './calls.js'
import { fieldRecord } from './fieldGuide.js'
import { makeAudio } from './audio.js'

const $ = (id) => document.getElementById(id)
const icons = {
  'Live chicken': Drumstick,
  'Live rabbit': Rabbit,
  Rabbit,
  'Live rat': Rat,
  Rat,
  Deer: [
    [
      'path',
      {
        d: 'M9 10C6 8 3 7 3 2m3 6V4M15 10c3-2 6-3 6-8m-3 6V4M8 11l-6-1q1 4 6 4l2 6q2 3 4 0l2-6q5 0 6-4l-6 1q-4-3-8 0zM11 18h2',
      },
    ],
  ],
  Goat: [
    [
      'path',
      {
        d: 'M9 8Q8 4 4 2q6 0 7 6h2q1-6 7-6-4 2-5 6l-1 1q4 0 7 3-3 2-5 1l-2 5-2 4-2-4-2-5q-2 1-5-1 3-3 7-3zM10 17h4M10 12h.1M14 12h.1',
      },
    ],
  ],
  Mutton: Beef,
  Chicken: Drumstick,
  Apples: Apple,
  Melon: Apple,
  Leaves: LeafyGreen,
  Grass: LeafyGreen,
  'Acacia leaves': LeafyGreen,
  Bamboo: LeafyGreen,
  Hay: LeafyGreen,
}
const set = (el, str) => {
  if (el.textContent !== str) el.textContent = str
}
const number = (n) => String(n).padStart(2, '0')
function iconButton(el, icon, title) {
  el.replaceChildren(createElement(icon))
  el.title = title
  el.setAttribute('aria-label', title)
}
export function interfaceFor(game) {
  const audio = makeAudio(habitats),
    motion = game.motion
  const canvas = $('view'),
    panel = $('panel'),
    foods = $('foods'),
    leap = $('leap'),
    leapName = leap.querySelector('span'),
    dive = $('dive'),
    diveName = dive.querySelector('span'),
    stick = $('stick')
  let current = 0,
    playing = false,
    timer,
    dragging = {},
    pinch = 0
  createIcons({
    icons: {
      Gamepad2,
      Coffee,
      Navigation,
      ChevronsUp,
      BookOpen,
      Footprints,
      AudioLines,
      Binoculars,
      Map: MapIcon,
      VolumeX,
      Maximize,
      CircleHelp,
      ArrowLeft,
      ArrowRight,
      Camera,
      ArrowUpRight,
      ArrowUpFromLine,
      Waves,
      Zap,
      Fish,
      ChevronUp,
      ChevronLeft,
      ChevronRight,
      EyeOff,
      Mouse,
      ScanSearch,
      X,
    },
  })
  function toast(message) {
    clearTimeout(timer)
    set($('toast'), message)
    $('toast').hidden = false
    timer = setTimeout(() => ($('toast').hidden = true), 2100)
  }
  function menu(open) {
    foods.hidden = !open
    $('feed').setAttribute('aria-expanded', String(open))
  }
  function order(food) {
    if ($('feed').disabled || $('feed').hidden) return
    menu(false)
    game.feed(food)
    // Block a second pointer or hotkey event before the next frame.
    $('feed').disabled = true
  }
  const effects = $('blood')
  try {
    effects.checked = localStorage.getItem('zooBlood') !== 'off'
  } catch {}
  function setEffects(on) {
    effects.checked = on
    if ($('mealEffects')) $('mealEffects').checked = on
    try {
      localStorage.setItem('zooBlood', on ? 'on' : 'off')
    } catch {}
  }
  effects.onchange = () => setEffects(effects.checked)
  function feedState(a, ready) {
    const left = remaining(a)
    const full = left === 0
    const feed = $('feed')
    feed.hidden = !!a.h.aviary || full
    feed.disabled = !!a.meal || !ready || full
    $('digestion').hidden = !full
    if (full) {
      const seconds = Math.ceil(a.digestUntil - a.time)
      set($('digestion'), 'Full · ' + Math.floor(seconds / 60) + ':' + number(seconds % 60))
      if (!foods.hidden) menu(false)
    }
    if ($('ration')) set($('ration'), left + ' of ' + capacity + ' portions left')
  }
  function actionState(a) {
    const wet = playing && !!habitats[current].wet
    if (dive.hidden !== !wet) dive.hidden = !wet
    if (wet) {
      set(diveName, a?.diving ? 'Surface' : 'Dive')
      const busy = !!a?.meal || !!a?.leap
      if (dive.disabled !== busy) dive.disabled = busy
    }
    const label = playing && game.leapLabel()
    if (leap.hidden !== !label) leap.hidden = !label
    if (!label) return
    set(leapName, label)
    const busy = !!a?.meal || !!a?.leap || a?.leapCooldown > 0
    if (leap.disabled !== busy) leap.disabled = busy
  }
  function player() {
    actionState()
    const members = playing && game.roster()
    $('roster').hidden = !members || members.names.length < 2
    if ($('roster').hidden) return
    const { names, selected } = members
    set($('memberCount'), selected + 1 + ' / ' + names.length)
    set($('memberName'), names[selected])
    $('memberPrev').title = 'Play as ' + names[(selected + names.length - 1) % names.length] + ' (Shift + Q)'
    $('memberNext').title = 'Play as ' + names[(selected + 1) % names.length] + ' (Q)'
  }
  function location(a, i, play) {
    const { h } = a
    // Switch the menu state with the exhibit, even between animation frames.
    feedState(a, true)
    if (!a.meal)
      set(
        $('feed').querySelector('span'),
        a.h.grazer ? 'Hand feed' : play && !h.wet ? 'Request feed' : 'Feed'
      )
    current = i
    playing = play
    motion.held = false
    motion.sprint = false
    menu(false)
    $('toast').hidden = true
    document.body.classList.toggle('playing', play)
    player()
    set($('zone'), sectionName(h))
    set($('place'), h.place)
    set($('name'), h.name)
    set($('species'), h.latin)
    set(
      $('play').querySelector('span'),
      h.aviary ? 'Next viewpoint' : h.snake ? 'Close-up' : 'Play as ' + h.play
    )
    set($('move'), play ? 'Move' : 'Walk')
    set($('drag'), play ? 'Drag to orbit' : 'Drag to look')
    set($('bite').querySelector('span'), h.id === 'elephant' ? 'Reach' : 'Bite')
    $('count').innerHTML = '<b>' + number(i + 1) + '</b> / ' + number(habitats.length)
    $('feed')
      .querySelector('svg')
      .replaceWith(createElement(icons[h.food[0]] || Fish))
    const ration = document.createElement('div')
    ration.id = 'ration'
    ration.textContent = remaining(a) + ' of ' + capacity + ' portions left'
    foods.replaceChildren(ration)
    function section(title, options, live = false) {
      const head = document.createElement('small')
      head.textContent = title
      foods.append(head)
      for (const food of options) {
        const b = document.createElement('button')
        if (live) b.dataset.live = ''
        const cost = portions(food)
        b.dataset.portions = cost === capacity ? 'Full meal' : cost === 2 ? '2 portions' : '1 portion'
        b.setAttribute('aria-label', food)
        b.title = b.dataset.portions
        b.setAttribute('aria-description', b.title)
        b.append(createElement(icons[food] || Fish), food)
        b.onclick = () => order(food)
        foods.append(b)
      }
    }
    if (h.live) section('Live hunt · H', h.live, true)
    section(h.grazer ? 'Offer by hand · F' : h.live ? 'Prepared food · F' : 'Keeper feed · F', h.food)
    if (h.live) {
      const setting = document.createElement('label')
      setting.className = 'effects'
      const toggle = document.createElement('input')
      toggle.id = 'mealEffects'
      toggle.type = 'checkbox'
      toggle.checked = effects.checked
      toggle.onchange = () => setEffects(toggle.checked)
      setting.append(toggle, 'Show blood and injury')
      foods.append(setting)
    }
    for (const [n, b] of [...$('stops').children].entries()) {
      $('track').children[n].setAttribute('aria-current', String(i === n))
      b.setAttribute('aria-current', String(i === n))
    }
  }
  for (let i = -56; i <= 56; i++) {
    const s = document.createElement('span')
    s.style.left = i * 13 + 'px'
    if (i % 6 === 0) {
      s.textContent = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(i / 6 + 16) % 8]
      s.className = 'major'
    }
    $('scale').append(s)
  }
  for (const [i, h] of habitats.entries()) {
    const tick = document.createElement('button')
    tick.setAttribute('aria-label', 'Visit ' + h.name)
    tick.title = sectionName(h) + ' · ' + h.name
    if (i && sectionName(habitats[i - 1]) !== sectionName(h)) tick.className = 'sectionStart'
    tick.onclick = () => game.jump(i)
    $('track').append(tick)
  }
  const atlas = parkMap(habitats, (i) => {
    panel.close()
    game.jump(i)
  })
  $('track').hidden = habitats.length > 12
  document.querySelector('.pager').hidden = habitats.length === 1
  const hasHunts = habitats.some((h) => h.live)
  $('contentNote').hidden = !hasHunts
  $('huntGuide').hidden = !hasHunts
  function openPanel(section) {
    reset()
    menu(false)
    showCameras(false)
    for (const id of ['tips', 'guide', 'journal']) $(id).hidden = id !== section
    panel.dataset.page = section
    panel.setAttribute('aria-label', $(section).querySelector('h2').textContent)
    panel.showModal()
    panel.scrollTop = 0
    if (section === 'guide') atlas.open(current)
  }
  $('climate').onclick = () => {
    openPanel('tips')
    $('conditions').scrollIntoView({ block: 'center' })
  }
  for (const k of ['lighting', 'weather'])
    $(k).onchange = () => {
      climate[k] = $(k).value
    }
  $('map').onclick = () => openPanel('guide')
  $('help').onclick = () => openPanel('tips')
  $('close').onclick = () => panel.close()
  panel.onclick = (e) => {
    if (e.target === panel) panel.close()
  }
  $('prev').onclick = () => game.jump((current + habitats.length - 1) % habitats.length)
  $('next').onclick = () => game.jump((current + 1) % habitats.length)
  function toggleSound() {
    const on = audio.toggle()
    iconButton($('sound'), on ? Volume2 : VolumeX, on ? 'Mute sound' : 'Turn sound on')
    $('sound').setAttribute('aria-pressed', String(on))
  }
  $('sound').onclick = toggleSound
  async function hear() {
    const h = habitats[current]
    if (!hasVoice(h)) return
    if (!audio.enabled) toggleSound()
    if (!(await audio.calls.play(h, true)) && h === habitats[current] && !audio.calls.playing) {
      if (panel.open) set($('listen').querySelector('span'), 'Unavailable')
      else toast('Sound unavailable')
    }
  }
  $('listen').onclick = hear
  onSwipe($('spread'), (delta) => $(delta > 0 ? 'nextNote' : 'backNote').click())
  $('learn').onclick = () => {
    const h = habitats[current],
      record = fieldRecord(h)
    set($('common'), h.name)
    set($('latin'), h.latin)
    set($('location'), number(current + 1) + '   /   ' + h.place)
    $('specimen').src = $('stops').children[current].querySelector('img').src
    let page = 0
    const size = record.notes.length
    const tabs = record.notes.map((_, i) => {
      const button = document.createElement('button')
      button.setAttribute('aria-label', 'Fact ' + (i + 1))
      button.onclick = () => turn(i - page)
      return button
    })
    $('dots').replaceChildren(...tabs)
    function turn(delta) {
      page = (page + delta + size) % size
      set($('folio'), number(page + 1) + ' / ' + number(size))
      set($('feature'), record.headings[page])
      set($('note'), record.notes[page])
      tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === page)))
    }
    $('backNote').onclick = () => turn(-1)
    $('nextNote').onclick = () => turn(1)
    turn(0)
    document.querySelector('.pageTurn').hidden = size === 1
    $('listen').hidden = !hasVoice(h)
    set($('listen').querySelector('span'), 'Hear call')
    $('reference').hidden = !record.source
    $('reference').href = record.source || ''
    set(
      $('observe').querySelector('span'),
      h.aviary ? viewsFor(h)[record.view].name : { 1: 'Follow', 2: 'Close-up', 4: 'Overhead' }[record.view]
    )
    $('observe').onclick = () => {
      panel.close()
      game.changeCamera(record.view)
    }
    openPanel('journal')
  }
  panel.onkeydown = (e) => {
    if (panel.dataset.page === 'guide') return atlas.keydown(e)
    const forward = e.code === 'ArrowRight'
    if (panel.dataset.page === 'journal' && ['ArrowRight', 'ArrowLeft'].includes(e.code)) {
      $(forward ? 'nextNote' : 'backNote').click()
      e.preventDefault()
    }
  }
  $('full').hidden = !document.fullscreenEnabled
  $('full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  document.onfullscreenchange = () =>
    iconButton(
      $('full'),
      document.fullscreenElement ? Minimize : Maximize,
      document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'
    )
  $('play').onclick = $('leave').onclick = game.switchMode
  function showCameras(open) {
    $('cameraList').hidden = !open
    $('camera').setAttribute('aria-expanded', String(open))
    if (open) menu(false)
  }
  function view(mode) {
    const h = habitats[current]
    if (h.snake) set($('play').querySelector('span'), mode ? 'Back to trail' : 'Close-up')
    const names = h.aviary
      ? viewsFor(h).map((v) => v.name)
      : h.snake
        ? ['Visitor', 'Side view', 'Close-up', 'Far view', 'Overhead']
        : [playing ? 'Orbit' : 'Visitor', 'Follow', 'Close-up', 'Far view', 'Overhead']
    set($('camera').querySelector('span'), h.aviary && !game.station() ? 'Visitor' : names[mode])
    $('cameraList').replaceChildren()
    names.forEach((name, i) => {
      const option = document.createElement('button')
      option.innerHTML = '<kbd>' + (i + 1) + '</kbd>' + name
      option.prepend(
        createElement([playing ? Orbit : Footprints, Crosshair, ScanEye, Telescope, MoveUp, Telescope][i])
      )
      option.setAttribute('aria-pressed', String(i === mode))
      option.onclick = () => {
        game.changeCamera(i)
        showCameras(false)
      }
      $('cameraList').append(option)
    })
    showCameras(false)
  }
  function clean(on) {
    menu(false)
    showCameras(false)
    reset()
    document.body.classList.toggle('clean', on)
    $('hud').inert = on
    if (on) canvas.focus({ preventScroll: true })
  }
  $('hide').onclick = () => clean(true)
  let tap
  canvas.onclick = () => {
    if (tap && document.body.classList.contains('clean')) clean(false)
  }
  $('camera').onclick = () => showCameras($('cameraList').hidden)
  $('feed').onclick = () => menu(foods.hidden)
  function cycle(delta) {
    if ($('roster').hidden) return
    menu(false)
    showCameras(false)
    motion.held = false
    game.cycle(delta)
  }
  $('memberPrev').onclick = () => cycle(-1)
  $('memberNext').onclick = () => cycle(1)
  leap.onclick = () => {
    if (!leap.hidden) game.leap()
  }
  dive.onclick = () => {
    if (!dive.hidden) game.dive()
  }
  $('sprint').onpointerdown = (e) => {
    $('sprint').setPointerCapture(e.pointerId)
    motion.sprint = true
  }
  $('sprint').onlostpointercapture = () => (motion.sprint = false)
  $('bite').onpointerdown = (e) => {
    $('bite').setPointerCapture(e.pointerId)
    motion.held = true
    game.bite()
  }
  $('bite').onlostpointercapture = () => (motion.held = false)
  $('bite').onclick = (e) => {
    if (e.detail === 0) game.bite()
  }
  addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.anchor')) menu(false)
    if (!e.target.closest('#cameraBar')) showCameras(false)
  })
  function resetStick() {
    motion.dx = motion.dy = 0
    stick.firstChild.style.transform = ''
  }
  function reset() {
    resetStick()
    motion.keys = {}
    motion.held = false
    motion.sprint = false
    dragging = {}
    pinch = 0
    tap = null
  }
  function joystick(e) {
    if (!stick.hasPointerCapture(e.pointerId)) return
    const r = stick.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2
    const d = Math.max(r.width * 0.31, Math.hypot(x, y))
    motion.dx = x / d
    motion.dy = -y / d
    stick.firstChild.style.transform =
      'translate(' + motion.dx * r.width * 0.31 + 'px,' + -motion.dy * r.width * 0.31 + 'px)'
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId)
    joystick(e)
  }
  stick.onpointermove = joystick
  stick.onlostpointercapture = resetStick
  canvas.onpointerdown = (e) => {
    tap = Object.keys(dragging).length ? null : e
    canvas.setPointerCapture(e.pointerId)
    dragging[e.pointerId] = e
    pinch = 0
  }
  canvas.onlostpointercapture = (e) => {
    delete dragging[e.pointerId]
    pinch = 0
  }
  canvas.onpointermove = (e) => {
    const prev = dragging[e.pointerId]
    if (!prev) return
    if (tap && Math.hypot(tap.clientX - e.clientX, tap.clientY - e.clientY) > 4) tap = null
    dragging[e.pointerId] = e
    const [a, b] = Object.values(dragging)
    if (b) {
      const d = Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
      if (pinch) game.zoom(Math.log(pinch / d))
      pinch = d
    } else game.look(e.clientX - prev.clientX, e.clientY - prev.clientY)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    game.zoom(e.deltaY * 0.001)
  }
  addEventListener('keydown', (e) => {
    if (!$('loading').hidden || !$('error').hidden) return
    if (e.ctrlKey || e.metaKey || e.altKey || panel.open || e.defaultPrevented) return
    const c = e.code
    motion.keys[c] = true
    if (e.repeat) return
    if (c === 'KeyI') return clean(!document.body.classList.contains('clean'))
    if (document.body.classList.contains('clean')) {
      if (c === 'Escape') clean(false)
      return
    }
    if (c === 'KeyG') $('learn').click()
    if (c === 'KeyV') hear()
    if (!playing && habitats.length > 1 && (c === 'ArrowLeft' || c === 'ArrowRight')) {
      e.preventDefault()
      $(c === 'ArrowRight' ? 'next' : 'prev').click()
      return
    }
    if (c === 'KeyM') openPanel('guide')
    if (c === 'Slash') openPanel('tips')
    if (c === 'KeyC') game.changeCamera()
    if (/^Digit[1-5]$/.test(c) || (c === 'Digit6' && habitats[current].aviary))
      game.changeCamera(Number(c.at(-1)) - 1)
    if (c === 'KeyE') game.switchMode()
    if (c === 'KeyQ') cycle(e.shiftKey ? -1 : 1)
    if (c === 'KeyJ') leap.click()
    if (c === 'KeyB') dive.click()
    if (c === 'KeyH' && habitats[current].live && !$('feed').disabled) order(habitats[current].live[0])
    if (c === 'KeyF' && !habitats[current].aviary && !$('feed').disabled) order(habitats[current].food[0])
    if (c === 'Escape') {
      if (!$('cameraList').hidden) showCameras(false)
      else if (!foods.hidden) menu(false)
      else if (playing) game.switchMode()
    }
    if (c === 'Space' && playing) {
      e.preventDefault()
      motion.held = true
      game.bite()
    }
  })
  addEventListener('keyup', (e) => {
    motion.keys[e.code] = false
    if (e.code === 'Space') motion.held = false
  })
  addEventListener('blur', reset)
  return {
    ready: Promise.all([audio.calls.ready, atlas.ready]),
    startSound: () => {
      if (!audio.enabled) toggleSound()
    },
    pose: audio.calls.pose,
    toast,
    view,
    location,
    player,
    get paused() {
      return panel.open
    },
    tick(a, status, play, ready, yaw, walking, camera) {
      set($('climate'), climate.clock)
      const distance = game.trailDistance()
      set($('place'), distance > 13 ? 'Nearest stop · ' + Math.round(distance) + ' m' : a.h.place)
      if (play || a.h.snake) set($('species'), play || a.meal ? status : a.h.latin)
      $('play').disabled = !ready
      feedState(a, ready)
      const offering = !!a.meal?.hand && !a.meal.watch
      $('hud').classList.toggle('offering', offering)
      $('hud').classList.toggle('handoff', offering && a.meal.stage === 'eat' && a.meal.age < 2.66)
      if (play) actionState(a)
      set(
        $('feed').querySelector('span'),
        a.meal
          ? play && !a.meal.hand
            ? a.meal.live && a.meal.stage !== 'eat'
              ? 'Hunting'
              : 'Feeding'
            : status
          : a.h.grazer
            ? 'Hand feed'
            : play && !a.h.wet
              ? 'Request feed'
              : 'Feed'
      )
      $('scale').style.transform = 'translateX(' + (-yaw * 312) / Math.PI + 'px)'
      audio.update(a, walking && !panel.open, camera, panel.open, game.rig(), $('music').checked)
      if (panel.open && panel.dataset.page === 'journal') {
        $('listen').setAttribute('aria-pressed', String(audio.calls.playing))
      }
    },
  }
}
