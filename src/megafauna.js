import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clamp, damp, smooth, ground } from './simulation.js'

const { abs, acos, atan2, cos, hypot, PI, sin } = Math

export async function createMegafauna(id) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene, animations } = await loader.loadAsync('./animals/' + id + '.glb')
  const root = new T.Group()
  root.add(scene)
  scene.traverse((node) => {
    if (!node.isMesh) return
    node.castShadow = node.receiveShadow = true
    if (node.material.map) node.material.map.anisotropy = 4
    // Rest-pose bounds exclude the tip of a swinging trunk.
    node.frustumCulled = false
  })
  const animal = id === 'elephant' ? elephant(scene, animations) : hippo(scene)
  animal.update(0, { time: 0, speed: 0, turn: 0, swim: 0, bite: 0, eat: 0 })
  return { root, ...animal }
}

function elephant(scene, clips) {
  scene.rotation.y = PI / 2
  scene.position.x = -1.366
  const mixer = new T.AnimationMixer(scene)
  const action = (name) => mixer.clipAction(T.AnimationClip.findByName(clips, name)).play()
  const idle = action('01_Idle')
  const walk = action('02_Walk')
  const run = action('03_Run')
  const graze = action('04_Eating')
  const feedPoint = scene.getObjectByName('DEF-trunk_finger_up')
  graze.paused = true
  let reach = 0

  function update(dt, { speed, turn, bite, eat, meal }) {
    const pace = Math.max(abs(speed), 0.69 * abs(turn))
    const running = smooth((pace - 1.45) / 2.15)
    const moving = smooth(pace / 0.53)
    const direction = speed < -0.08 ? -1 : 1
    // The two authored cycles each contain two full strides.
    walk.timeScale = direction * clamp(pace / 1.25, 0.38, 1.85)
    run.timeScale = direction * clamp(pace / 4, 0.55, 1.3)

    // The trunk reaches the ground a quarter into the clip and the mouth at 56%.
    reach = damp(reach, meal || eat ? 0 : bite, 6, dt)
    graze.time = graze.getClip().duration * (eat || reach * 0.25)
    const feeding = eat ? smooth(eat * 12) * smooth((1 - eat) * 12) : smooth(reach) * (1 - moving)
    graze.weight = feeding
    idle.weight = (1 - moving) * (1 - feeding)
    walk.weight = moving * (1 - running) * (1 - feeding)
    run.weight = moving * running * (1 - feeding)
    mixer.update(dt)
  }
  return { update, feedPoint }
}

// Solve a two-link leg in its sagittal plane. Angles are relative to the
// bind pose, with opposite bend directions at the elbow and stifle.
function hippoLeg(scene, fore, left) {
  const name = (fore ? 'Fore' : 'Hind') + (left ? 'L' : 'R')
  const upper = scene.getObjectByName(name)
  const lower = scene.getObjectByName(name + 'Knee')
  const foot = scene.getObjectByName(name + 'Ankle')
  const a = lower.position.length()
  const b = foot.position.length()
  const baseA = atan2(lower.position.x, -lower.position.y)
  const baseB = atan2(foot.position.x, -foot.position.y)
  const side = left ? 1 : -1
  const bend = fore ? -1 : 1
  return (phase, effort, trot, swim, bob, turn) => {
    const offset = (left ? 0.5 : 0) + (fore ? 0.24 + 0.26 * trot : 0)
    const cycle = (1 + phase + offset) % 1
    const contact = 0.62 - 0.13 * trot
    const swing = clamp((cycle - contact) / (1 - contact))
    const lift = sin(PI * swing) ** 2
    const stride = (0.32 + 0.16 * trot) * effort * (1 - swim * 0.32)
    const x =
      lower.position.x +
      foot.position.x +
      stride * (cycle < contact ? 1 - (2 * cycle) / contact : 2 * smooth(swing) - 1)
    const y = 0.84 + bob - lift * effort * (0.118 + 0.045 * trot) - swim * 0.12
    const d = clamp(hypot(x, y), abs(a - b) + 0.001, a + b - 0.001)
    const line = atan2(x, y)
    const A = line + bend * acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)) - baseA
    const B = line - bend * acos(clamp((b * b + d * d - a * a) / (2 * b * d), -1, 1)) - baseB
    upper.rotation.z = A
    upper.rotation.x = side * swim * 0.12 + turn * 0.039
    lower.rotation.z = B - A
    foot.rotation.z = -B - sin(swing * PI * 2) * effort * 0.24 - swim * 0.28
  }
}

function hippo(scene) {
  const skin = scene.getObjectByProperty('isSkinnedMesh', true).material
  const torso = scene.getObjectByName('Torso')
  const neck = scene.getObjectByName('Neck')
  const skull = scene.getObjectByName('Skull')
  const jaw = scene.getObjectByName('Jaw')
  const tail = scene.getObjectByName('Tail')
  const ears = ['EarL', 'EarR'].map((name) => scene.getObjectByName(name))
  const legs = [0, 1, 2, 3].map((i) => hippoLeg(scene, i < 2, i % 2 === 0))
  const restY = torso.position.y
  let phase = 0

  function update(dt, state) {
    const { time: t, speed, turn, swim, bite, eat, h, yaw, x, z } = state
    if (h) {
      // The riverbank is steep enough that the hind feet can still be on dry land.
      const front = ground(h, x + 0.39 * cos(yaw), z + 0.39 * sin(yaw))
      const rear = ground(h, x - 1.44 * cos(yaw), z - 1.44 * sin(yaw))
      const grade = clamp((front - rear) / 1.83, -0.25, 0.25)
      scene.rotation.z = damp(scene.rotation.z, grade, 9, dt)
    }
    skin.roughness = 1 - 0.42 * swim
    const pace = Math.max(abs(speed), abs(turn) * 0.58)
    const trot = smooth((pace - 1.23) / 1.8)
    const effort = smooth(pace / 0.54)
    const frequency = clamp(pace / (1.08 + trot * 0.89), 0.43, 2.4)
    phase = (1 + phase + (speed < -0.1 ? -1 : 1) * dt * frequency) % 1
    const stride = 2 * PI * phase
    const bob = (0.016 + 0.021 * trot) * effort * sin(2 * stride) + swim * 0.025 * sin(t * 2.2)
    for (const leg of legs) leg(phase, effort, trot, swim, bob, turn)
    torso.position.y = restY + bob
    torso.rotation.x = 0.031 * sin(stride) * effort + 0.013 * sin(t * 1.49)
    torso.scale.z = 1 + 0.011 * sin(t * 1.7)
    const gulp = eat ? sin(PI * smooth(eat * 1.35)) : 0
    const yawn = Math.max(0, cos(t * 0.37 + 2.2)) ** 19
    const gape = Math.max(yawn * (1 - effort) * (1 - swim) * (eat ? 0 : 1), bite)
    const pitch =
      -0.73 +
      0.22 * swim +
      0.58 * gape -
      0.33 * gulp +
      0.021 * sin(t * 1.76) +
      0.025 * effort * cos(stride * 2)
    neck.rotation.z = pitch * 0.63
    skull.rotation.z = pitch * 0.37
    neck.rotation.y = -0.125 * turn + 0.055 * sin(t * 0.78)
    skull.rotation.x = 0.05 * sin(t * 1.35) - 0.036 * turn
    jaw.rotation.z = 0.895 * (1 - gape)
    tail.rotation.y = 0.36 * sin(4 * t) + 0.19 * sin(stride)
    ears.forEach((ear, i) => {
      const flick = Math.max(0, sin(t * 1.69 + i * 0.69)) ** 21
      ear.rotation.x = (i ? -1 : 1) * flick * 0.48 * sin(26 * t)
    })
  }
  return { update }
}
