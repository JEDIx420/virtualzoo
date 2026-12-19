// Park clock. Pause with the tour, interpolate changes across the 24:00 boundary.
const sequence = ['Sun', 'Cloud', 'Rain', 'Mist', 'Sun', 'Cloud']
const preset = { Dawn: 6.15, Day: 12.75, Dusk: 17.98, Night: 22 }
const ease = (from, to, k) => from + (to - from) * k
export const climate = {
  hour: 9.35,
  lighting: 'Cycle',
  weather: 'Cycle',
  elapsed: 0,
  state: 'Sun',
  day: 1,
  rain: 0,
  fog: 0,
  cloud: 0,
  warm: 0,
  east: 1,
  advance(dt) {
    this.elapsed += dt
    const automatic = (9.35 + this.elapsed / 18) % 24
    const h = preset[this.lighting] ?? automatic
    this.hour = (this.hour + (((h - this.hour + 36) % 24) - 12) * (1 - Math.exp(-2 * dt)) + 24) % 24
    const a = ((this.hour - 6) * Math.PI) / 12
    this.day = Math.max(0, Math.min(1, Math.sin(a) * 2.4 + 0.5))
    this.warm = Math.exp(-Math.pow(Math.sin(a) * 4, 2))
    this.east = Math.cos(a)
    this.state =
      this.weather === 'Cycle' ? sequence[Math.floor(this.elapsed / 54) % sequence.length] : this.weather
    const blend = 1 - Math.exp(-dt * (this.weather === 'Cycle' ? 0.36 : 2.4))
    this.rain = ease(this.rain, Number(this.state === 'Rain'), blend)
    this.fog = ease(this.fog, Number(this.state === 'Mist'), blend)
    this.cloud = ease(this.cloud, this.state === 'Sun' ? 0 : this.state === 'Cloud' ? 0.64 : 0.94, blend)
  },
  get clock() {
    const min = Math.floor(this.hour * 60)
    return (
      [Math.floor(min / 60), min % 60].map((v) => String(v).padStart(2, '0')).join(':') + '  ·  ' + this.state
    )
  },
}
