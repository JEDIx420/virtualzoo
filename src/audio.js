// A shared noise buffer supplies the wind, water, insects and short transients.
import { climate } from './climate.js'
import { bearCall } from './bearCall.js'
import { islandScore } from './score.js'
import { makeCalls } from './calls.js'
export function makeAudio(habitats) {
  const calls = makeCalls(habitats)
  const heard = new WeakSet()
  let context, master, noise, wind, stream, insects, depths, rain, score, aviary
  let enabled = false,
    lastMeal,
    lastStage,
    lastHabitat,
    lastRoll = false
  let nextCall = 0,
    nextStep = 0,
    nextWake = 0,
    nextMix = 0,
    stepSide = 1,
    suspendTimer
  const random = (a, b) => a + Math.random() * (b - a)

  function panToMaster(node, x) {
    const panner = context.createStereoPanner()
    panner.pan.value = Math.max(-1, Math.min(x, 1))
    node.connect(panner).connect(master)
  }

  function layer(frequency, q, pan) {
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    const band = context.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = frequency
    band.Q.value = q
    const gain = context.createGain()
    gain.gain.value = 0
    source.connect(band).connect(gain)
    panToMaster(gain, pan)
    source.start(0, random(0, noise.duration))
    return gain.gain
  }

  function fade() {
    clearTimeout(suspendTimer)
    if (enabled && !document.hidden) {
      context.resume().catch(() => {})
      master.gain.setTargetAtTime(0.62, context.currentTime, 0.07)
    } else {
      calls.stop()
      aviary?.audio(context, master, false)
      aviary = null
      master.gain.setTargetAtTime(0, context.currentTime, 0.035)
      suspendTimer = setTimeout(() => context.suspend().catch(() => {}), 185)
    }
  }

  function toggle() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return false
      context = new Audio()
      master = context.createGain()
      master.gain.value = 0
      master.connect(context.destination)
      calls.connect(context, master)
      noise = context.createBuffer(1, 5 * context.sampleRate, context.sampleRate)
      const channel = noise.getChannelData(0)
      for (let i = 0; i < channel.length; i++) channel[i] = random(-1, 1)
      score = islandScore(context, master, noise)
      rain = layer(2950, 0.47, 0.04)
      wind = layer(420, 1.15, -0.29)
      stream = layer(1850, 0.65, 0.33)
      insects = layer(6400, 11, -0.64)
      depths = layer(123, 0.86, 0.05)
      document.addEventListener('visibilitychange', fade)
    }
    enabled = !enabled
    fade()
    return enabled
  }

  // Every source has a finite lifetime and fades to silence before stopping.
  function sound(start, duration, pan, volume, notes, bandwidth = 0) {
    const source = bandwidth ? context.createBufferSource() : context.createOscillator()
    let tone = source
    if (bandwidth) {
      source.buffer = noise
      tone = context.createBiquadFilter()
      tone.type = 'bandpass'
      tone.Q.value = bandwidth
      source.connect(tone)
    }
    notes.forEach((pitch, i) => {
      const time = start + (duration * i) / (notes.length - 1)
      if (i) tone.frequency.exponentialRampToValueAtTime(pitch, time)
      else tone.frequency.setValueAtTime(pitch, time)
    })
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0, start)
    envelope.gain.linearRampToValueAtTime(volume, start + duration * 0.12)
    envelope.gain.exponentialRampToValueAtTime(0.00001, start + duration)
    tone.connect(envelope)
    panToMaster(envelope, pan)
    if (bandwidth) source.start(start, random(0, noise.duration - duration))
    else source.start(start)
    source.stop(start + duration)
  }

  function birds(now, forest) {
    const x = random(-0.93, 0.93)
    const pitch = forest ? random(1650, 2900) : random(1070, 1920)
    const level = random(0.009, 0.024)
    const count = Math.floor(random(2, 5))
    let at = now
    for (let i = 0; i < count; i++) {
      const f = pitch * random(0.94, 1.07)
      const length = random(0.14, 0.34)
      const notes = i % 2 ? [f * 1.35, f * 1.54, f, f * 0.87] : [f, f * 1.21, f * 1.57, f * 1.43]
      sound(at, length, x, level, notes)
      sound(
        at,
        length * 0.57,
        x,
        level * 0.13,
        notes.map((n) => n * 2)
      )
      sound(at + 0.16, length + 0.11, -x * 0.5, level * 0.1, notes)
      at += length * random(0.73, 1.22)
    }
  }

  function splash(now, x, scale) {
    sound(now, 0.39, x, 0.65 * scale, [410, 168, 86], 0.74)
    sound(now + 0.05, 0.78, x, 0.18 * scale, [1300, 3800, 1700], 0.67)
    for (let i = 0; i < 6; i++) {
      const pitch = random(400, 1400)
      sound(now + random(0.04, 0.35), random(0.045, 0.13), x + random(-0.2, 0.2), 0.023 * scale, [
        pitch,
        pitch * 2.2,
      ])
    }
  }

  function update(a, walking, camera = null, paused = false, rig, music) {
    if (!enabled || !a || document.hidden) return
    const { h, meal } = a
    const sea = h.ocean && Math.abs(camera.position.x - h.x) < 37 && camera.position.z < 7.4
    const nearby = camera.position.distanceTo({ x: h.x + a.x, y: a.y, z: a.z }) < 24
    const birdsHere = h.aviary && camera.position.z < 7 && Math.abs(camera.position.x - h.x) < 18 ? rig : null
    if (aviary && birdsHere !== aviary) aviary.audio(context, master, false)
    aviary = birdsHere
    aviary?.audio(context, master, true, camera)
    score(music, aviary || meal || calls.playing)
    const forest = h.id === 'tiger' || h.id === 'crocodile'
    const now = context.currentTime
    // Dot the horizontal source direction with the camera's right axis.
    const pan = (x, z) => {
      if (!camera) return Math.atan2(x, -z) * 0.76
      const q = camera.quaternion
      const dx = h.x + x - camera.position.x
      const dz = z - camera.position.z
      return (
        (dx * (1 - 2 * (q.y * q.y + q.z * q.z)) + dz * 2 * (q.x * q.z - q.w * q.y)) /
        Math.max(1, Math.hypot(dx, dz))
      )
    }
    calls.update(a, pan(a.x, a.z), camera?.position.distanceTo({ x: h.x + a.x, y: a.y, z: a.z }) || 1, paused)
    if (lastHabitat !== h) {
      lastHabitat = h
      lastMeal = meal
      lastStage = meal?.stage
      nextCall = now + random(0.45, 1.6)
    }
    if (now >= nextMix) {
      const breeze = 1 + 0.18 * Math.sin(now * 1.1) + 0.12 * Math.sin(now * 0.45)
      rain.setTargetAtTime(sea ? 0 : 0.138 * climate.rain, now, 0.25)
      wind.setTargetAtTime(sea ? 0.038 : 0.146 * breeze, now, 0.35)
      stream.setTargetAtTime(sea ? 0.006 : h.wet ? 0.046 * breeze : 0.013, now, 0.35)
      insects.setTargetAtTime(sea ? 0 : (forest ? 0.024 : 0.009) * (1 + 0.5 * Math.sin(now * 17)), now, 0.04)
      depths.setTargetAtTime(sea ? 0.45 * breeze : 0.044, now, 0.32)
      nextMix = now + 0.04
    }
    if (h.snake && nearby && meal && meal !== lastMeal) {
      sound(now, 0.91, 0.02, 0.23, [3500, 4300, 2900], 0.83)
    }
    if (nearby && h.bear && meal && meal !== lastMeal) bearCall(context, master, h)
    if (now > nextCall) {
      if (sea) {
        const side = random(-0.85, 0.85)
        for (let i = 0; i < 4; i++) {
          const f = random(160, 485)
          sound(now + random(0, 0.65), random(0.09, 0.28), side, 0.012, [f, 1.9 * f])
        }
      } else if (!birdsHere) birds(now, forest)
      nextCall = now + (sea || forest ? random(2.8, 6.5) : random(5.3, 10.8))
    }
    if (walking && now > nextStep) {
      stepSide *= -1
      sound(now, 0.22, stepSide * 0.2, 0.24, [230, 104, 74], 0.74)
      sound(now + 0.022, 0.17, stepSide * 0.2, 0.038, [1230, 720], 1.2)
      nextStep = now + 0.445
    }
    if (meal && meal === lastMeal && lastStage === 'flight' && meal.stage !== 'flight') {
      const impact = pan(meal.x, meal.z)
      if (sea || h.wet) splash(now, impact, sea ? 0.39 : 0.95)
      else sound(now, 0.22, impact, 0.41, [610, 142, 98], 0.75)
    }
    // Trigger once on contact, even when switching away and back during
    // recovery. Underwater actions displace water without a footfall.
    const j = a.leap
    if (j && nearby && !paused && !heard.has(j)) {
      const x = pan(a.x, a.z)
      if (j.kind === 'surge' && j.phase > 0.08) {
        sound(now, 1.28, x, 0.21, [80, 195, 90], 0.64)
        heard.add(j)
      } else if (j.kind === 'trunk' && j.phase > 0.38) {
        sound(now, 0.78, x, 0.11 * j.size, [320, 890, 214], 0.83)
        heard.add(j)
      } else if (j.phase === 1) {
        if (h.wet && a.swim > 0.34) {
          splash(now, x, j.size * (j.kind === 'push' ? 0.44 : 0.81))
          nextWake = now + 0.7
        } else {
          const weight = (h.bear || h.id === 'hippo' ? 1.42 : 1) * j.size
          sound(now, 0.31, x, 0.37 * weight, [176, 89, 48], 1.27)
          sound(now + 0.071, 0.24, x, 0.133 * weight, [1210, 660, 187], 0.76)
        }
        heard.add(j)
      }
    }
    const hunter = meal?.winner || a
    if (
      h.wet &&
      hunter.swim > 0.55 &&
      ((a.roll && !lastRoll) || (now > nextWake && Math.abs(hunter.speed) > 0.65))
    ) {
      splash(now, pan(hunter.x, hunter.z), a.roll ? 1.1 : 0.16)
      nextWake = now + random(0.56, 1.25)
    }
    lastRoll = !!a.roll
    lastStage = meal?.stage
    lastMeal = meal
  }

  return {
    toggle,
    update,
    calls,
    get enabled() {
      return enabled
    },
  }
}
