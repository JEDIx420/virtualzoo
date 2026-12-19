// Original eight-bar island groove. Schedule in audio time so a heavy
// frame, a map pan or a tab pause can't move the notes off the beat.
export function islandScore(ctx, master, noise) {
  const bus = ctx.createGain(),
    echo = ctx.createDelay(),
    send = ctx.createGain()
  bus.gain.value = 0
  bus.connect(master)
  echo.delayTime.value = 0.327
  send.gain.value = 0.16
  bus.connect(echo).connect(send).connect(master)
  const chords = [
    [41, 57, 60, 64, 67],
    [41, 57, 60, 64, 69],
    [38, 53, 57, 60, 65],
    [38, 53, 57, 62, 65],
    [34, 53, 57, 62, 65],
    [36, 55, 58, 62, 64],
    [33, 52, 55, 60, 64],
    [36, 55, 58, 62, 65],
  ]
  const melody = [[72, 76, 79], [81, 79], [77, 72, 69], [], [70, 74, 77], [79, 76], [72, 69, 67], [67, 70]]
  const beat = 60 / 92
  let next = ctx.currentTime + 0.045,
    tick = 0,
    level = 0
  function note(at, key, gain, len, pan, harmonic = false) {
    const env = ctx.createGain(),
      spatial = ctx.createStereoPanner()
    spatial.pan.value = pan
    env.connect(spatial).connect(bus)
    env.gain.setValueAtTime(0.00001, at)
    env.gain.exponentialRampToValueAtTime(gain, at + 0.009)
    env.gain.exponentialRampToValueAtTime(0.00001, at + len)
    if (!key) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter()
      source.buffer = noise
      filter.type = 'highpass'
      filter.frequency.value = 6400
      source.connect(filter).connect(env)
      source.start(at, 0.13 * (tick % 27))
      source.stop(at + len)
      return
    }
    const frequency = 440 * 2 ** ((key - 69) / 12)
    for (const [ratio, amp, tail] of harmonic
      ? [
          [1, 1, 1],
          [2.01, 0.25, 0.32],
          [3.99, 0.12, 0.12],
        ]
      : [
          [1, 1, 1],
          [2, 0.22, 0.42],
        ]) {
      const osc = ctx.createOscillator(),
        part = ctx.createGain()
      osc.frequency.value = frequency * ratio
      part.gain.setValueAtTime(amp, at)
      // The shared envelope already damps the fundamental. Only the
      // brighter partials decay early, leaving a pitched, ringing note.
      if (ratio > 1) part.gain.exponentialRampToValueAtTime(0.00001, at + len * tail)
      osc.connect(part).connect(env)
      osc.start(at)
      osc.stop(at + len * tail)
    }
  }
  return (on, duck) => {
    const t = ctx.currentTime
    const value = on ? (duck ? 0.36 : 0.91) : 0
    if (level !== value) {
      level = value
      bus.gain.setTargetAtTime(value, t, 0.29)
    }
    if (next < t) next = t + 0.018
    while (next < t + 0.65) {
      const bar = Math.floor(tick / 8) % 8,
        k = tick % 8,
        c = chords[bar]
      if (level) {
        if (k === 0 || k === 5) note(next, c[0] + (k ? 7 : 0), 0.099, 1.8, 0)
        if (k === 3 || k === 6)
          for (let n = 1; n <= 4; n++) note(next + n * 0.012, c[n], 0.036, 1.07, -0.38, true)
        if (k === 0 || k === 3 || k === 5) note(next, 0, 0.024, 0.137, -0.71)
        const phrase = melody[bar]
        const pitch = phrase[[0, 2, 5].indexOf(k)]
        if (pitch && Math.floor(tick / 64) % 3 !== 2) note(next, pitch, 0.077, 1.61, 0.32, true)
        if (k === 1 || k === 7) note(next, 55 + k, 0.039, 0.29, 0.56, true)
      }
      next += beat * (k % 2 ? 0.474 : 0.526)
      tick++
    }
  }
}
