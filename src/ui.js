import {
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
  MapPin,
  Zap,
  Fish,
  ChevronUp,
  PawPrint,
  Mouse,
  ScanSearch,
  X,
  Beef,
  Drumstick,
  Apple,
  LeafyGreen,
  Navigation,
  ChevronRight,
} from 'lucide'
import { habitats } from './simulation.js'
import { makeAudio } from './audio.js'

const $ = (id) => document.getElementById(id)
const icons = {
  'Live chicken': Drumstick,
  Deer: PawPrint,
  Mutton: Beef,
  Chicken: Drumstick,
  Apples: Apple,
  Melon: Apple,
  Leaves: LeafyGreen,
  Grass: LeafyGreen,
}
const set = (el, str) => {
  if (el.textContent !== str) el.textContent = str
}
const names = ['crocodile', 'tiger', 'lion', 'elephant', 'hippo', 'shark', 'hammerhead']
function iconButton(el, icon, title) {
  el.replaceChildren(createElement(icon))
  el.title = title
  el.setAttribute('aria-label', title)
}
export function interfaceFor(game) {
  const audio = makeAudio(),
    motion = game.motion
  const canvas = $('view'),
    panel = $('panel'),
    foods = $('foods'),
    stick = $('stick')
  let current = 0,
    playing = false,
    timer,
    dragging = {},
    pinch = 0
  createIcons({
    icons: {
      Map: MapIcon,
      VolumeX,
      Maximize,
      CircleHelp,
      ArrowLeft,
      ArrowRight,
      Camera,
      MapPin,
      Zap,
      Fish,
      ChevronUp,
      PawPrint,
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
    menu(false)
    game.feed(food)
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
  function location(h, i, play) {
    current = i
    playing = play
    motion.held = false
    menu(false)
    $('toast').hidden = true
    document.body.classList.toggle('playing', play)
    set($('place'), h.place)
    set($('name'), h.name)
    set($('species'), h.latin)
    set($('play').querySelector('span'), 'Play as ' + names[i])
    set($('move'), play ? 'Move' : 'Walk')
    set($('drag'), play ? 'Drag to orbit' : 'Drag to look')
    set($('bite').querySelector('span'), i === 3 ? 'Reach' : 'Bite')
    $('count').innerHTML = '<b>0' + (i + 1) + '</b> / ' + String(habitats.length).padStart(2, '0')
    $('feed')
      .querySelector('svg')
      .replaceWith(createElement(icons[h.food[0]] || Fish))
    foods.replaceChildren()
    function section(title, options, live = false) {
      const head = document.createElement('small')
      head.textContent = title
      foods.append(head)
      for (const food of options) {
        const b = document.createElement('button')
        if (live) b.dataset.live = ''
        b.append(createElement(icons[food] || Fish), food)
        b.onclick = () => order(food)
        foods.append(b)
      }
    }
    if (h.live) section('Live hunt · H', h.live, true)
    section(h.live ? 'Prepared food · F' : 'Keeper feed · F', h.food)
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
      b.setAttribute('aria-current', String(i === n))
      b.lastChild.replaceWith(createElement(i === n ? Navigation : ChevronRight))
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
    const b = document.createElement('button')
    b.innerHTML = '<b>0' + (i + 1) + '</b><span>' + h.name + '<small>' + h.place + '</small></span>'
    b.append(createElement(ChevronRight))
    b.onclick = () => {
      panel.close()
      game.jump(i)
    }
    $('stops').append(b)
  }
  function openMap(map) {
    reset()
    menu(false)
    $('tips').hidden = map
    $('guide').hidden = !map
    panel.showModal()
  }
  $('map').onclick = () => openMap(true)
  $('help').onclick = () => openMap(false)
  $('close').onclick = () => panel.close()
  panel.onclick = (e) => {
    if (e.target === panel) panel.close()
  }
  $('prev').onclick = () => game.jump((current + habitats.length - 1) % habitats.length)
  $('next').onclick = () => game.jump((current + 1) % habitats.length)
  $('sound').onclick = () => {
    const on = audio.toggle()
    iconButton($('sound'), on ? Volume2 : VolumeX, on ? 'Mute sound' : 'Turn sound on')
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
    const names = [playing ? 'Orbit' : 'Visitor', 'Follow', 'Close-up', 'Far view', 'Overhead']
    set($('camera').querySelector('span'), names[mode])
    $('cameraList').replaceChildren()
    names.forEach((name, i) => {
      const option = document.createElement('button')
      option.innerHTML = '<kbd>' + (i + 1) + '</kbd>' + name
      option.setAttribute('aria-pressed', String(i === mode))
      option.onclick = () => {
        game.changeCamera(i)
        showCameras(false)
      }
      $('cameraList').append(option)
    })
    showCameras(false)
  }
  $('camera').onclick = () => showCameras($('cameraList').hidden)
  $('feed').onclick = () => menu(foods.hidden)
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
    dragging = {}
    pinch = 0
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
    if (e.ctrlKey || e.metaKey || e.altKey || panel.open) return
    const c = e.code
    motion.keys[c] = true
    if (e.repeat) return
    if (c === 'KeyM') openMap(true)
    if (c === 'Slash') openMap(false)
    if (c === 'KeyC') game.changeCamera()
    if (/^Digit[1-5]$/.test(c)) game.changeCamera(Number(c.at(-1)) - 1)
    if (c === 'KeyE') game.switchMode()
    if (c === 'KeyH' && habitats[current].live && !$('feed').disabled) order(habitats[current].live[0])
    if (c === 'KeyF' && !$('feed').disabled) order(habitats[current].food[0])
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
    toast,
    view,
    location,
    get paused() {
      return panel.open
    },
    tick(a, status, play, ready, yaw, walking, camera) {
      if (play) set($('species'), status)
      $('play').disabled = !ready
      $('feed').disabled = !!a.meal || !ready
      set(
        $('feed').querySelector('span'),
        a.meal
          ? play
            ? a.meal.live && a.meal.stage !== 'eat'
              ? 'Hunting'
              : 'Feeding'
            : status
          : play
            ? 'Request feed'
            : 'Feed'
      )
      $('scale').style.transform = 'translateX(' + (-yaw * 312) / Math.PI + 'px)'
      audio.update(a, walking && !panel.open, camera)
    },
  }
}
