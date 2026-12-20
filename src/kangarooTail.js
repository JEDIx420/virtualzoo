import { clamp, ground } from './simulation.js'

// Tail vertebrae rotate relative to the previous link. Solve their
// absolute slopes first so a small pitch of the hip cannot drive the
// tapered end through the ground. O'Connor et al., Biology Letters (2014).
export function kangarooTail(b, h) {
  const chain = [b.Tail, b.TailTip, b.TailLink2, b.TailLink3, b.TailLink4, b.TailLink5].filter(Boolean)
  const links = chain.map((bone, i) => {
    const p = chain[i + 1]?.position ?? { x: -0.198, y: -0.017 }
    return { bone, length: Math.hypot(p.x, p.y), rest: Math.atan2(-p.y, -p.x) }
  })
  const clearance = [0.136, 0.159, 0.117, 0.056, 0.035, 0.025]
  const { cos, sin } = Math
  return (a, g, hop) => {
    const base = b.Tail.position
    const pitch = b.Hip.rotation.z
    let x = b.Hip.position.x + base.x * cos(pitch) - base.y * sin(pitch)
    let y = b.Torso.position.y + b.Hip.position.y + base.x * sin(pitch) + base.y * cos(pitch)
    let parent = pitch
    const swing = g.phase * 2 * Math.PI
    for (let i = 0; i < links.length; i++) {
      const { bone, length, rest } = links[i]
      const t = i / (links.length - 1)
      // The tail braces close under the rump while the hind feet swing.
      // Move the next contact backwards under the hips, then recover.
      const thrust = clamp(g.tailReach, -0.19, 0.19)
      const first = 1.18 + thrust * 2.28
      const load = g.tailLoad
      const slope = i === 0 ? first : i === 1 ? 0.94 + thrust * 1.32 : 0.25
      const stance = rest + (slope - rest) * g.brace
      const step = stance + 0.095 * load * (1 - t)
      const counter = 0.51 * (1 - t) ** 2 - 0.103 + 0.154 * sin(swing + 0.68 - 2.4 * t)
      let angle = step + (counter - step) * hop
      const sample = x - length * cos(angle)
      const floor = (ground(h, a.x + g.s * g.c * sample, a.z + g.s * g.t * sample) - a.y) / g.s
      const safe = floor + clearance[i] + g.air * 0.6
      const limit = Math.asin(clamp((y - safe) / length, -0.83, 0.995))
      if (i >= 2 && hop < 1) angle += (limit - angle) * (1 - hop) * (0.83 + 0.17 * load)
      angle = Math.min(limit, angle)
      bone.rotation.z = angle - rest - parent
      parent = angle - rest
      x -= length * cos(angle)
      y -= length * sin(angle)
    }
  }
}
