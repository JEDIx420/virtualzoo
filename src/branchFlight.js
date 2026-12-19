import * as T from 'three'
import { climate } from './climate.js'
import { roosts } from './aviaryLayout.js'

const { atan2, sin, cos, min, max, abs, hypot, PI } = Math
const { smoothstep, clamp } = T.MathUtils
const angle = (x) => atan2(sin(x), cos(x))

// Let a bird spring off its toes, accelerate over the first metre and
// brake on spread wings over a longer distance before making contact.
function along(route, seconds, point, direction) {
  const { span, brake, path } = route
  const t = clamp(seconds, 0, span)
  const remaining = span - t
  const rise = 0.31
  const s =
    t < rise
      ? (0.5 * t * t) / rise
      : remaining < brake
        ? span - (rise + brake) / 2 - (0.5 * remaining * remaining) / brake
        : t - rise / 2
  const u = clamp(s / (span - (rise + brake) / 2), 0, 1)
  path.getPointAt(u, point)
  if (direction) path.getTangentAt(u, direction)
}

// Check the whole arc before launch. The destination is reserved until
// departure. A second bird can cross this route at a different time.
function safe(route, seats, flights, big) {
  const p = new T.Vector3(),
    q = new T.Vector3()
  const gap = big ? 1.81 : 0.99
  for (let t = 0; t < route.span; t += 0.095) {
    along(route, t, p)
    for (const site of seats) {
      if (site !== route.from && site !== route.to && p.distanceToSquared(site.point) < gap * gap)
        return false
      if (p.y < site.point.y + 0.57 && hypot(p.x - site.cx, p.z - site.cz) < (big ? 1.24 : 0.81)) return false
    }
    for (const bird of flights) {
      const other = bird.route
      const at = t + route.align
      if (!other || at + other.age > other.span) continue
      along(other, other.age + at, q)
      if (p.distanceToSquared(q) < (gap + 0.42) ** 2) return false
    }
  }
  return true
}

function plan(from, seats, birds, big, random) {
  const start = from.point
  const choices = seats.filter((s) => !s.occupied && s.cx !== from.cx && start.distanceTo(s.point) > 6.2)
  for (let j = 0; j < 9 && choices.length; j++) {
    const to = choices[Math.floor(random() * choices.length)]
    const end = to.point
    const span = start.distanceTo(end)
    const turn = (random() - 0.5) * min(10, span * 0.83)
    const top = (big ? 4.69 : 4.83) + random() * (big ? 0.34 : 0.62)
    const control = (fraction, site) => {
      const p = start.clone().lerp(end, fraction)
      // Bow out into the clearing and clear the fork on the side
      // opposite the trunk. Leave the high lanes for the soaring flock.
      p.x += ((end.z - start.z) * turn) / span + (site.point.x - site.cx) * 0.67
      p.z += ((start.x - end.x) * turn) / span + (site.point.z - site.cz) * 0.67
      p.x = clamp(p.x, -16.25, 16.25)
      p.z = clamp(p.z, -35.5, -3)
      p.y = top + random() * 0.32
      return p
    }
    const path = new T.CubicBezierCurve3(start, control(0.29, from), control(0.71, to), end)
    path.arcLengthDivisions = 48
    const brake = big ? 0.89 : 0.64
    const duration = path.getLength() / ((big ? 5.05 : 5.59) + random() * 1.14) + (0.31 + brake) / 2
    const startDir = path.getTangentAt(0),
      endDir = path.getTangentAt(1)
    const launch = atan2(startDir.z, startDir.x),
      arrival = atan2(endDir.z, endDir.x)
    const turnAngle = angle(launch - from.yaw)
    const align = abs(turnAngle) * (big ? 0.28 : 0.21) + 0.16
    const yaw = to.yaw + (cos(arrival - to.yaw) < 0 ? PI : 0)
    const route = { path, from, to, span: duration, age: -align, align, turnAngle, yaw, brake }
    if (safe(route, seats, birds, big)) return route
  }
}

// These are the same individuals the visitor hears and sees on the
// branches. Swap folded and spread plumage at the exact same foot point.
export function branchFlock(parent, big, birdRig, random = Math.random) {
  const seats = roosts(big, true).map(([, x, y, z, yaw, cx, cz]) => ({
    point: new T.Vector3(x, y, z),
    yaw,
    cx,
    cz,
    occupied: false,
  }))
  let last = 0,
    next = 0.42
  const birds = roosts(big).map(([id], i) => {
    const idle = birdRig(id),
      air = birdRig(id, true)
    const seat = seats[i]
    seat.occupied = true
    idle.root.position.copy(seat.point)
    idle.root.rotation.y = -seat.yaw
    parent.add(idle.root)
    const dir = new T.Vector3(),
      look = new T.Vector3()
    let voice = 0,
      elapsed = 0
    function exchange(a, b) {
      parent.remove(a.root)
      parent.add(b.root)
    }
    const bird = {
      route: null,
      seat,
      // Stagger the first departures along the whole length of the trail.
      wait: i === 0 ? 0.25 : 1 + random() * (big ? 12 : 17),
      get root() {
        return this.route?.age >= 0 ? air.root : idle.root
      },
      get perched() {
        return !this.route || this.route.age < 0
      },
      call(duration) {
        voice = duration
        elapsed = 0
      },
      launch(route) {
        route.to.occupied = true
        this.route = route
      },
      advance(t, dt) {
        elapsed += dt
        const phase = t * (1 + 0.066 * sin(i * 2.1)) + i * 5.12
        const route = this.route
        if (route) {
          const turning = route.age < 0
          route.age += dt
          if (route.age < 0) {
            const u = smoothstep(route.age, -route.align, 0)
            idle.root.rotation.y = -route.from.yaw - u * route.turnAngle
            idle.pose(phase, 0, 0, 0, 1 - climate.day)
            return
          }
          if (turning) {
            route.from.occupied = false
            exchange(idle, air)
          }
          const { age, span, to, brake, path } = route
          if (age < span) {
            const root = air.root
            along(route, age, root.position, dir)
            const remaining = span - age
            const opening = 1 - smoothstep(age, 0, big ? 0.55 : 0.37)
            const closing = 1 - smoothstep(remaining, 0, big ? 0.54 : 0.36)
            const fold = opening + closing
            const flare = 1 - smoothstep(remaining, 0.08, brake)
            const yaw = atan2(dir.z, dir.x)
            const heading = yaw + closing * angle(route.yaw - yaw)
            const slope = atan2(dir.y, hypot(dir.x, dir.z))
            const u = clamp(age / span, 0.05, 0.95)
            const before = path.getTangentAt(u - 0.05, look)
            const bearing = atan2(before.z, before.x)
            path.getTangentAt(u + 0.05, look)
            const bank = clamp(angle(atan2(look.z, look.x) - bearing) * 1.55, -0.53, 0.53) * (1 - fold)
            const pitch = (1 - fold) * (slope * (1 - flare) * 0.68 + 0.38 * flare)
            root.rotation.set(bank, -heading, pitch, 'YZX')
            air.pose(phase, bank, 0, slope, 1 - climate.day, flare, fold)
            return
          }
          this.route = null
          this.seat = to
          to.yaw = route.yaw
          idle.root.position.copy(to.point)
          idle.root.rotation.y = -route.yaw
          exchange(air, idle)
          this.wait = (big ? 9 : 4) + random() * (big ? 28 : 18)
        }
        this.wait -= dt
        const call = elapsed < voice ? (0.56 + 0.44 * sin(elapsed * 17)) * min(1, (voice - elapsed) * 12) : 0
        idle.pose(phase, 0, call, 0, 1 - climate.day)
      },
    }
    return bird
  })
  function update(t) {
    // Re-enter a hall already in motion, without replaying a whole visit
    // during a map jump or triggering a simultaneous flock departure.
    const dt = clamp(t - last, 0, 12)
    last = t
    const steps = max(1, Math.ceil(dt / 0.15))
    for (let j = 0; j < steps; j++) {
      const delta = dt / steps
      const daylight = climate.day * (1 - 0.4 * climate.rain)
      next -= delta * daylight
      if (daylight > 0.25 && next <= 0) {
        let waiting
        for (const b of birds) if (!b.route && b.wait <= 0 && (!waiting || b.wait < waiting.wait)) waiting = b
        if (waiting) {
          const route = plan(waiting.seat, seats, birds, big, random)
          if (route) waiting.launch(route)
          else waiting.wait = 0.72 + random() * 2.1
          next = route ? (big ? 1.53 : 0.62) + random() * (big ? 2.58 : 1.02) : 0.19
        }
      }
      birds.forEach((b) => b.advance(t - dt + (j + 1) * delta, delta))
    }
  }
  return { birds, update }
}
