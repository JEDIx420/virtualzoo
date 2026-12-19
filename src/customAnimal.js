import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Local GLB exhibits deliberately do not enter the native rigs. Each model
// owns its animation clips, skeleton, and optional animated mouth marker.
export async function createCustomAnimal(h) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const url = (import.meta.env?.BASE_URL || './') + h.model.src
  return rigCustomAnimal(h, await loader.loadAsync(url))
}

export function rigCustomAnimal(h, { scene, animations = [] }) {
  const { scale, position, rotation, mouth, clips, restPose } = h.model
  const root = new T.Group(),
    pose = new T.Group(),
    basis = new T.Group()
  root.add(pose)
  pose.add(basis)
  basis.add(scene)
  basis.position.fromArray(position)
  basis.scale.setScalar(scale)
  basis.rotation.set(...rotation)
  scene.traverse((node) => {
    if (!node.isMesh) return
    node.castShadow = node.receiveShadow = true
    if (node.isSkinnedMesh) node.frustumCulled = false
  })
  const feedPoint = new T.Object3D()
  if (mouth.bone) {
    const bone = scene.getObjectByName(mouth.bone)
    if (!bone) throw new Error(h.key + ' has no mouth node "' + mouth.bone + '"')
    bone.add(feedPoint)
    feedPoint.position.fromArray(mouth.offset ?? [0, 0, 0])
  } else {
    pose.add(feedPoint)
    feedPoint.position.fromArray(mouth.offset ?? [h.reach, h.height, 0])
  }
  const offsets = Object.entries(restPose).map(([name, angles]) => {
    const bone = scene.getObjectByName(name)
    if (!bone) throw new Error(h.key + ' has no pose node "' + name + '"')
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(...angles))
    return { bone, rotation, authored: bone.quaternion.clone() }
  })
  const adjustment = new T.Quaternion()
  const mixer = new T.AnimationMixer(scene)
  const actions = new Map()
  // The same clip can be assigned to several actions. Accumulate the
  // contribution to each unique clip once to keep the weights normalized.
  function bind(role) {
    const name = clips[role]
    const clip = name
      ? animations.find((c) => c.name === name)
      : animations.find((c) => c.name.toLowerCase() === role)
    if (name && !clip) throw new Error(h.key + ' has no ' + role + ' clip "' + name + '"')
    if (!clip) return
    if (!actions.has(clip)) {
      const action = mixer.clipAction(clip).play()
      action.paused = true
      action.setLoop(T.LoopOnce, 1)
      action.clampWhenFinished = true
      actions.set(clip, { action, weight: 0 })
    }
    return actions.get(clip)
  }
  const idle = bind('idle'),
    walk = bind('walk'),
    run = bind('run'),
    swim = bind('swim'),
    eat = bind('eat'),
    bite = bind('bite')

  function add(track, weight, progress) {
    if (!track || weight <= 0) return
    const { action } = track
    if (weight > track.weight) action.time = action.getClip().duration * progress
    track.weight += weight
  }
  let previous = -1,
    cycle = 0,
    swimCycle = 0,
    strike = 1,
    wasBiting = false
  function update(dt, a) {
    if (a.time < previous) {
      cycle = swimCycle = 0
      strike = 1
      wasBiting = false
    }
    previous = a.time
    // In-place locomotion clips share a phase through the walk/run blend.
    // Seeking directly also handles pause, revisits and reverse movement.
    const speed = Math.abs(a.speed)
    const moving = T.MathUtils.smoothstep(speed, 0, h.pace * 0.7)
    const fast = T.MathUtils.smoothstep(speed, h.pace, h.sprint)
    const stride = (walk?.action.getClip().duration || 1) * h.pace
    const sprint = (run?.action.getClip().duration || 1) * h.sprint
    cycle = T.MathUtils.euclideanModulo(cycle + (dt * a.speed) / T.MathUtils.lerp(stride, sprint, fast), 1)
    if (swim) {
      const rate = Math.max(0.52, speed / h.pace)
      swimCycle = (swimCycle + (dt * rate) / (swim.action.getClip().duration || 1)) % 1
    }
    const feeding =
      eat && a.eat ? T.MathUtils.smoothstep(a.eat, 0, 0.075) * T.MathUtils.smoothstep(1 - a.eat, 0, 0.09) : 0
    // a.bite controls jaw openness on a native rig. An authored strike already
    // contains the closing motion, so trigger it once and let it play forward.
    const triggered = a.bite > 0.15 && !(a.meal && eat)
    if (bite && triggered && !wasBiting) strike = 0
    wasBiting = triggered
    if (strike < 1) strike = Math.min(1, strike + dt / (bite.action.getClip().duration || 1))
    const biting =
      (1 - feeding) * T.MathUtils.smoothstep(strike, 0, 0.09) * T.MathUtils.smoothstep(1 - strike, 0, 0.11)
    const base = 1 - feeding - biting
    const water = swim ? a.swim : 0
    const travel = base * (1 - water)
    for (const track of actions.values()) track.weight = 0
    add(idle, travel * (1 - moving), idle ? (a.time / (idle.action.getClip().duration || 1)) % 1 : 0)
    add(walk || run || idle, travel * moving * (1 - fast), cycle)
    add(run || walk || idle, travel * moving * fast, cycle)
    add(swim, base * water, swimCycle)
    add(eat, feeding, a.eat)
    add(bite, biting, strike)
    for (const track of actions.values()) track.action.setEffectiveWeight(track.weight)
    // Restore the sampled pose before the mixer runs. Constant animation
    // tracks can skip a write, so corrections must never accumulate.
    for (const { bone, authored } of offsets) bone.quaternion.copy(authored)
    mixer.update(0)
    for (const { bone, authored, rotation } of offsets) {
      authored.copy(bone.quaternion)
      bone.quaternion.multiply(adjustment.identity().slerp(rotation, base))
    }
    pose.rotation.x = a.roll * 2 * Math.PI
    pose.rotation.z = h.ocean ? a.pitch : 0
  }
  return { root, feedPoint, update, group: { root: new T.Group(), members: [], update() {} } }
}
