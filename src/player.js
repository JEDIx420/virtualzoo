// The lead resident owns the habitat clock, food allowance and shared hunt.
// Possession only changes the input target. Rigs and AI state stay in place.
export function roster(a) {
  const members = a.hunters || []
  const role = {
    lion: 'Male lion',
    tiger: 'Male tiger',
    crocodile: (a.h.variant ? 'Male ' : 'Bull ') + a.h.play,
    hippo: 'Bull hippo',
    elephant: 'Bull elephant',
  }
  const names = [role[a.h.id] || a.h.name]
  for (const m of members) {
    const siblings = members.filter((other) => other.name === m.name)
    const suffix = siblings.length > 1 ? ' ' + (siblings.indexOf(m) + 1) : ''
    const title =
      m.name === 'Female' ? m.name + ' ' + a.h.play : a.h.id === 'elephant' ? m.name + ' elephant' : m.name
    names.push(title + suffix)
  }
  return { names, selected: members.indexOf(a.player) + 1 }
}

export function control(a, member = null) {
  const previous = a.player || a
  previous.action = 0
  previous.manual = 0
  previous.wait = 1.1
  a.player = member
  const next = member || a
  next.plan = next.pause = null
  next.foraging = next.wait = 0
  if (a.meal?.stage === 'hunt') a.meal.auto = true
}

export function cycleMember(a, delta = 1) {
  const { selected, names } = roster(a)
  const next = (selected + delta + names.length) % names.length
  if (selected !== next) control(a, next ? a.hunters[next - 1] : null)
  return a.player || a
}

// Audio, the HUD, and the camera need the chosen animal's pose but use
// enclosure time so switching to a calf doesn't advance digestion.
export function playerSubject(a) {
  if (!a.player) return a
  return {
    ...a.player,
    h: a.h,
    time: a.time,
    meal: a.meal,
    meals: a.meals,
    digestUntil: a.digestUntil,
    eaten: a.eaten,
  }
}

// Estimate the line of sight over nearby backs in the automatic cameras.
// Sample the spine so a side-on adult can't completely hide a calf.
export function clearAngle(lead, focus, yaw, range) {
  const body = lead.player || lead
  const h = lead.h
  const dx = Math.cos(yaw),
    dz = Math.sin(yaw)
  let rise = 0
  for (const b of [lead, ...lead.hunters]) {
    if (b === body) continue
    const s = b.scale || 1
    const radius = (h.id === 'crocodile' ? 0.52 : h.height * 0.61) * s
    const top = b.y + (b.leap?.height || 0) + h.height * s * (h.id === 'elephant' ? 2.06 : 1.68)
    for (const offset of [-0.61, 0, 0.59]) {
      const along = offset * h.reach * s
      const x = h.x + b.x + along * Math.cos(b.yaw) - focus.x
      const z = b.z + along * Math.sin(b.yaw) - focus.z
      const depth = x * dx + z * dz
      if (depth <= 0 || depth > range + radius) continue
      const width = Math.abs(x * dz - z * dx)
      const weight = Math.min(
        1,
        (radius * 1.82 - width) / (0.78 * radius),
        (range + radius - depth) / radius,
        depth / radius
      )
      if (weight <= 0) continue
      rise = Math.max(rise, weight * Math.atan2(top + 0.15 - focus.y, Math.max(0.32, depth - 0.4 * radius)))
    }
  }
  return Math.min(0.99, rise)
}
