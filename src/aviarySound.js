import * as T from 'three'
import { climate } from './climate.js'

// Recordings stay local, prefetch with the park, then decode on first use
// of a live context. Credits and licenses are in calls/aviary-credits.txt.
const files = {}
function sample(name) {
  const base = import.meta.env?.BASE_URL ?? '/public/'
  if (typeof window === 'undefined') return null
  return (files[name] ??= fetch(base + 'calls/' + name + '.mp3')
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null))
}

export function aviarySound(big, roost, flyers) {
  // Use a matching visual source for the foreground call. The recording
  // is a military macaw, the synthesized soft hiss belongs to a condor.
  const speakers = roost.filter((b) => b.root.name === (big ? 'Andean condor' : 'Military macaw'))
  const ready = Promise.all(big ? [] : [sample('canopy'), sample('flock')])
  let engine,
    output,
    noise,
    playing = false,
    call,
    callTime = 0,
    light = -1,
    flightTime = 0
  const listener = new T.Vector3(),
    soundPoint = new T.Vector3(),
    right = new T.Vector3()
  function stereo(node, position, volume) {
    const pan = engine.createStereoPanner(),
      gain = engine.createGain()
    pan.pan.setValueAtTime(position, engine.currentTime)
    gain.gain.value = volume
    node.connect(gain).connect(pan).connect(output)
    return gain
  }
  function burst(when, pan, volume, length, hz, width) {
    const n = engine.createBufferSource()
    n.buffer = noise
    const f = engine.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = hz
    f.Q.value = width
    n.connect(f)
    const gain = stereo(f, pan, 0).gain
    gain.setValueAtTime(0, when)
    gain.linearRampToValueAtTime(volume, when + length * 0.177)
    gain.exponentialRampToValueAtTime(0.0001, when + length)
    n.start(when, Math.random() * 0.4)
    n.stop(when + length)
  }
  function connect(ctx, destination) {
    engine = ctx
    output = ctx.createGain()
    output.gain.value = 0
    output.connect(destination)
    noise = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    if (!big)
      ready.then(async ([canopy, flock]) => {
        if (canopy) {
          const ambient = await ctx.decodeAudioData(canopy.slice(0)).catch(() => null)
          if (ambient && ctx === engine && ctx.state !== 'closed') {
            const source = ctx.createBufferSource()
            source.buffer = ambient
            source.loop = true
            const gain = ctx.createGain()
            gain.gain.value = 0.48
            source.connect(gain).connect(output)
            source.start()
          }
        }
        if (flock) call = await ctx.decodeAudioData(flock.slice(0)).catch(() => null)
      })
  }
  function pan(bird) {
    bird.root.getWorldPosition(soundPoint).sub(listener)
    return soundPoint.normalize().dot(right)
  }
  function audio(ctx, destination, active, camera) {
    if (!ctx || !destination) return
    if (!active && !playing) return
    if (engine !== ctx) connect(ctx, destination)
    const now = ctx.currentTime
    if (playing !== active) {
      playing = active
      if (!active) output.gain.setTargetAtTime(0, now, 0.045)
      light = -1
      if (active) {
        callTime = now + 0.44
        flightTime = now + 0.13
      }
    }
    if (!active || !camera) return
    if (Math.abs(light - climate.day) > 0.025) {
      light = climate.day
      output.gain.setTargetAtTime(0.17 + 0.83 * light, now, 0.23)
    }
    camera.getWorldPosition(listener)
    right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    if (now > callTime && climate.day > 0.36) {
      let nearest,
        d = Infinity
      for (const bird of speakers) {
        if (!bird.perched) continue
        const distance = bird.root.getWorldPosition(soundPoint).distanceTo(listener)
        if (distance < d) {
          nearest = bird
          d = distance
        }
      }
      if (!nearest) {
        callTime = now + 0.45
      } else {
        const x = pan(nearest)
        const attenuation = 1 / (1 + d * 0.035)
        if (big) {
          // Condors have no syrinx. Build a low airy hiss with a soft beak tap.
          nearest.call(0.96)
          burst(now, x, attenuation * 0.12, 0.76, 1160, 0.71)
          burst(now + 0.095, x, 0.093, 0.42, 208, 1.25)
          burst(now + 0.87, x, 0.31, 0.029, 1400, 1.6)
          burst(now + 0.924, x, 0.19, 0.026, 1950, 1.08)
        } else if (call) {
          const phrase = ctx.createBufferSource()
          phrase.buffer = call
          phrase.playbackRate.value = 0.93 + Math.random() * 0.14
          nearest.call(Math.min(2.1, phrase.buffer.duration))
          stereo(phrase, x, 0.51 * attenuation)
          phrase.start(now)
        }
        callTime = !big && !call ? now + 0.16 : now + (big ? 3.6 : 8.3) + 5 * Math.random()
      }
    }
    if (now > flightTime) {
      let distance = 1e3,
        nearest
      for (const bird of flyers) {
        if (bird.perched) continue
        const d = bird.root.getWorldPosition(soundPoint).distanceTo(listener)
        if (d < distance) {
          distance = d
          nearest = bird
        }
      }
      if (distance < 10) {
        const side = pan(nearest)
        const energy = 0.21 * (1 - distance / 10)
        for (let i = 0; i < 3; i++) {
          const start = now + i * (big ? 0.54 : 0.32)
          burst(start, side, energy, big ? 0.44 : 0.21, big ? 217 : 510, 0.88)
          burst(start + 0.05, side, energy * 0.14, 0.24, 2250, 1.21)
        }
        flightTime = now + 1.32 + Math.random() * 0.91
      } else flightTime = now + 0.14
    }
  }
  return { ready, audio }
}
