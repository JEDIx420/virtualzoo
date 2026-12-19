// An irregular glottal pulse train excites three broad resonances. Each
// call has its own pitch, duration and noisy exhale. Keep the audio in
// short mono buffers independent of the device's playback sample rate.
function resonator(hz, width, rate) {
  const decay = Math.exp((-Math.PI * width) / rate)
  const pole = 2 * decay * Math.cos((2 * Math.PI * hz) / rate)
  const amplitude = (1 - decay) * 2 * Math.sin((2 * Math.PI * hz) / rate)
  let last = 0,
    prev = 0
  return (sample) => {
    const y = amplitude * sample + pole * last - decay * decay * prev
    prev = last
    last = y
    return y
  }
}

export function bearCall(context, master, h) {
  const rate = 24000
  const tone = (h.id === 'blackBear' ? 1.27 : h.id === 'brownBear' ? 1.09 : 1) * (0.93 + 0.14 * Math.random())
  const length = Math.ceil((rate * (1.28 + Math.random() * 0.67)) / tone)
  const buffer = context.createBuffer(1, length, rate)
  const pcm = buffer.getChannelData(0)
  const body = resonator(195 * tone, 129, rate)
  const throat = resonator(530 * tone, 226, rate)
  const rasp = resonator(1080 * tone, 410, rate)
  const puff = 0.69 + 0.18 * Math.random()
  let phase = 0,
    pitch = 1,
    force = 0.7,
    peak = 1e-6
  for (let i = 0; i < length; i++) {
    const u = i / (length - 1)
    const swell = Math.sin(Math.PI * u)
    const contour = 39 + 23 * swell + 8 * Math.sin(13 * u) - 6 * u
    phase += (tone * contour * pitch) / rate
    if (phase >= 1) {
      phase -= 1
      pitch = 0.76 + Math.random() * 0.46
      force = 0.52 + Math.random() * 0.48
    }
    const pulse = phase < 0.36 ? force * Math.sin(phase * 17.45) : 0
    const breath = Math.max(0, 1 - Math.abs(puff - u) * 8)
    const noise = (Math.random() - 0.5) * (0.39 + 1.56 * Math.abs(pulse) + 0.6 * u + 1.4 * breath)
    const source = pulse + noise
    const amplitude = Math.min(1, u * 10, (1 - u) * 4) * (0.75 + 0.25 * Math.sin(u * 15))
    pcm[i] = amplitude * ((1 - 0.72 * breath) * body(source) + 0.41 * throat(source) + 0.22 * rasp(noise))
    peak = Math.max(peak, Math.abs(pcm[i]))
  }
  for (let i = 0; i < length; i++) pcm[i] *= 0.39 / peak
  if (!master) return buffer
  const call = context.createBufferSource()
  call.buffer = buffer
  call.connect(master)
  call.start()
}
