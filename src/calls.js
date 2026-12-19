// Source and editing notes for these short, local excerpts are in credits.txt.
import { bearCall } from './bearCall.js'
const voices = {
  grizzly: ['grizzly'],
  brownBear: ['brownBear'],
  blackBear: ['blackBear'],
  crocodile: ['crocodile'],
  gharial: ['buzz'],
  alligator: ['alligator', 'alligator-low'],
  mugger: ['mugger'],
  elephant: ['elephant'],
  lion: ['lion', 'lion-low'],
  tiger: ['tiger', 'tiger-low'],
  hippo: ['hippo', 'hippo-low'],
}

export const hasVoice = (h) => !!voices[h.voice]

// An approximation of the nasal buzz of the adult male gharial.
// Two pulses of breath excite the same resonant harmonics.
function buzz(context) {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * 2.1), context.sampleRate)
  const data = buffer.getChannelData(0)
  let phase = 0,
    air = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / buffer.sampleRate
    const u = t < 1.26 ? t / 1.13 : (t - 1.26) / 0.8
    const breath = Math.max(0, Math.sin(Math.PI * u)) ** 0.69
    air = 0.8 * air + 0.2 * (Math.random() * 2 - 1)
    phase +=
      (2 * Math.PI * (101 + 15 * breath - 11 * u + 2 * Math.sin(39 * t) + air * 26)) / buffer.sampleRate
    data[i] =
      breath *
      (0.11 * Math.sin(phase) +
        0.085 * Math.sin(phase * 2) +
        0.071 * Math.sin(phase * 3) +
        0.057 * Math.sin(phase * 5) +
        0.024 * Math.sin(phase * 6) +
        air * 0.26)
  }
  return buffer
}

// Measure each clip in short windows to drive the jaw without modifying
// the simulation's bite state or triggering a hunt.
function envelope(buffer) {
  const pcm = buffer.getChannelData(0),
    width = Math.round(buffer.sampleRate / 24)
  const levels = []
  let max = 0
  for (let i = 0; i < pcm.length; i += width) {
    let energy = 0
    for (let j = i; j < Math.min(i + width, pcm.length); j++) energy += pcm[j] * pcm[j]
    const value = Math.sqrt(energy / width)
    max = Math.max(max, value)
    levels.push(value)
  }
  return levels.map((level) => Math.sqrt(level / (max || 1)))
}

export function makeCalls(habitats) {
  const files = new Map()
  for (const h of habitats) {
    for (const file of voices[h.voice] || []) {
      if (h.bear || file === 'buzz' || files.has(file)) continue
      const url = (import.meta.env.BASE_URL || './') + 'calls/' + file + '.mp3'
      files.set(
        file,
        fetch(url)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null)
      )
    }
  }
  let context,
    master,
    current,
    next = 0,
    count = 0,
    serial = 0,
    active,
    pending = false
  const clips = new Map()
  function connect(ctx, bus) {
    context = ctx
    master = bus
  }
  function stop() {
    serial++
    pending = false
    if (!active) return
    const now = context.currentTime
    active.level.gain.setTargetAtTime(0, now, 0.024)
    active.source.stop(now + 0.12)
    active = null
  }
  async function play(h, manual = false) {
    if (!context || !hasVoice(h)) return false
    stop()
    current = h
    const id = serial
    const choices = voices[h.voice]
    const name = choices[count++ % choices.length]
    pending = true
    if (!clips.has(name)) {
      clips.set(
        name,
        (async () => {
          if (h.bear) {
            const sample = bearCall(context, null, h)
            return { sample, levels: envelope(sample) }
          }
          const raw = await files.get(name)
          if (!raw && name !== 'buzz') return null
          const sample = name === 'buzz' ? buzz(context) : await context.decodeAudioData(raw)
          return { sample, levels: envelope(sample) }
        })().catch(() => null)
      )
    }
    const clip = await clips.get(name)
    if (id !== serial) return false
    pending = false
    const now = context.currentTime
    next = now + 19 + Math.random() * 18
    if (!clip) return false
    const source = context.createBufferSource(),
      pan = context.createStereoPanner(),
      level = context.createGain()
    source.buffer = clip.sample
    const rate = 0.966 + Math.random() * 0.068
    source.playbackRate.value = rate
    level.gain.value = manual ? 0.88 : 0.45
    source.connect(level).connect(pan).connect(master)
    active = { source, pan, level, manual, rate, levels: clip.levels, start: now }
    source.onended = () => {
      if (active?.source === source) active = null
    }
    source.start(now)
    return true
  }
  function update(a, direction, distance, paused) {
    const { h } = a
    const now = context.currentTime
    if (h !== current) {
      stop()
      current = h
      count = 0
      next = now + 1.25 + Math.random() * 1.8
    }
    if (!hasVoice(h)) return
    // Quiet during a stalk or feeding. A visitor can audition a call from
    // the field guide even when the scene is paused.
    if (!active && !pending && !paused && now >= next && !a.meal && Math.abs(a.speed) < h.pace * 1.3) play(h)
    if (!active) return
    if (!active.manual) {
      if (a.meal) return stop()
      active.pan.pan.setTargetAtTime(direction, now, 0.05)
      active.level.gain.setTargetAtTime(0.66 * Math.min(1, 9 / Math.max(1, distance)), now, 0.095)
    }
  }
  function pose(a) {
    if (!active || current !== a.h || a.meal || a.h.model) return a
    const i = Math.floor(24 * active.rate * (context.currentTime - active.start))
    const amp =
      ((active.levels[i - 1] || 0) + 2 * (active.levels[i] || 0) + (active.levels[i + 1] || 0)) * 0.25
    const strength =
      a.h.id === 'crocodile'
        ? a.h.variant === 'gharial'
          ? 0.045
          : 0.14
        : a.h.bear
          ? 0.46
          : a.h.id === 'elephant'
            ? 0.44
            : 0.77
    return { ...a, bite: Math.max(a.bite, amp * strength) }
  }
  return {
    connect,
    stop,
    update,
    pose,
    play,
    ready: Promise.all(files.values()),
    get playing() {
      return !!active || pending
    },
  }
}
