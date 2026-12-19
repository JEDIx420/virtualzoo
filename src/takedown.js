import { angle, clamp, ground, smooth } from './simulation.js'

const { sin, cos, abs, hypot, atan2, PI } = Math

// Work in enclosure metres, even when a smaller cat's skeleton is posed
// in native rig units. Both rigs evaluate the same contact in the same
// frame. Neither has to read the previous frame's bone matrices.
export function takedown(a) {
  const m = a.meal
  const unit = a.h.rigScale || 1
  const h = a.h.terrain || a.h
  const size = a.scale || unit
  const dx = (m.x - a.x) * unit,
    dz = (m.z - a.z) * unit
  const distance = hypot(dx, dz)
  const direction = atan2(dz, dx)
  const x = cos(direction),
    z = sin(direction)
  const t = a.eat
  const swing = smooth(t / 0.144)
  const fall = smooth((t - 0.042) / 0.135)
  const settle = smooth(t / 0.072)
  // Turn to the nearest flank. Roll the hooves *away* from the cat on
  // either approach, so the back takes the load and the legs cannot
  // rotate through the hunter's chest.
  const initial = angle(m.yaw - direction)
  const side = initial < 0 ? -1 : 1
  const heading = initial + ((side * PI) / 2 - initial) * swing
  const yaw = direction + heading
  const fx = cos(yaw),
    fz = sin(yaw)
  const roll = side * (1.525 * fall + 0.05 * sin(PI * fall))
  const along = cos(heading)
  // The deer presents a capsule from rump to shoulder. Slip the grip
  // toward the shoulder during the fall. Settle the torso independently
  // of subsequent chewing, instead of hanging it from the moving jaw.
  const reach = 1.12 * size
  const depth = 0.15 + 0.28 * abs(cos(m.yaw - a.yaw))
  const bias = 0.118 * fall ** 2
  const radius = 0.173 + 0.015 * fall + (along < 0 ? 0.062 : 0.024) * along ** 2
  const start = clamp(distance, reach + depth - 0.04, reach + depth + 0.04)
  const end = reach - 0.061 * fall + radius + 0.28 * along ** 2
  const span = start + (end - start) * settle
  const cx = a.x * unit + span * x - bias * fx
  const cz = a.z * unit + span * z - bias * fz
  const floor = ground(h, cx, cz)
  const pitch =
    fall *
    clamp(ground(h, cx + 0.5 * fx, cz + 0.5 * fz) - ground(h, cx - 0.5 * fx, cz - 0.5 * fz), -0.23, 0.23)
  const standing = m.food === 'Goat' ? 0.54 : 0.679
  const height = Math.max(0.17, standing * cos(roll) + 0.133 * abs(sin(roll)))
  const cy = floor + height
  const grip = bias - 0.28 * along
  const mx = cx + grip * fx - radius * x
  const mz = cz + grip * fz - radius * z
  const my = Math.max(cy + 0.034 + grip * sin(pitch), ground(h, mx, mz) + 0.188)
  const aim = smooth((0.76 - abs(angle(direction - a.yaw))) / 0.47)
  const weight =
    t > 0 ? 1 - smooth((t - 0.73) / 0.19) : aim * smooth((reach + depth + 0.78 - distance) / 0.67)
  return { cx, cy, cz, yaw, roll, pitch, mx, my, mz, fall, weight, side }
}
