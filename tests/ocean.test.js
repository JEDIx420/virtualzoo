import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { ocean } from '../src/ocean.js'
import { bounds, newAnimal, step } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
const { habitats } = standardZoo

function aquarium() {
  const tank = new T.Group()
  const advance = ocean(
    tank,
    () => {},
    () => {}
  )
  const schools = tank.children.filter((mesh) => mesh.geometry?.hasAttribute('swimPhase'))
  return { advance, schools }
}

test('aquarium shoals swim independently, stay inside the glass and stop on pause', () => {
  const shark = newAnimal(habitats.find((h) => h.ocean))
  const { schools, advance } = aquarium()
  assert.equal(new Set(schools.map((mesh) => mesh.name)).size, 3)
  const matrix = new T.Matrix4()
  const point = new T.Vector3()
  const limit = bounds(shark.h)
  let maxDistance = 0
  const previous = schools.map((mesh) => Array.from({ length: mesh.count }, () => new T.Vector3()))
  for (let i = 0; i < 1350; i++) {
    for (let j = 0; j < 4; j++) step(shark, 0.025)
    advance(shark.time, shark)
    for (let s = 0; s < schools.length; s++) {
      const school = schools[s]
      for (let j = 0; j < school.count; j++) {
        school.getMatrixAt(j, matrix)
        point.setFromMatrixPosition(matrix)
        assert.ok(Math.abs(point.x) < 36 && point.z < -0.3 && point.z > -69 && point.y > -9 && point.y < 12)
        if (i) maxDistance = Math.max(maxDistance, previous[s][j].distanceTo(point))
        previous[s][j].copy(point)
      }
    }
  }
  assert.ok(shark.x <= limit.width)
  assert.ok(maxDistance > 0.1 && maxDistance < 0.73, 'large discontinuity in schooling path ' + maxDistance)
  const paused = schools.map((s) => s.instanceMatrix.array.slice())
  advance(shark.time, shark)
  schools.forEach((mesh, i) => assert.deepEqual(mesh.instanceMatrix.array, paused[i]))
})

test('fish break formation around an approaching shark and regroup afterwards', () => {
  const shark = newAnimal(habitats.find((h) => h.ocean))
  const one = aquarium(),
    two = aquarium()
  const get = ({ schools }) => new T.Vector3().fromArray(schools[0].instanceMatrix.array, 12)
  one.advance(0)
  two.advance(0)
  assert.ok(get(one).equals(get(two)))
  const p = get(one)
  shark.x = p.x - 1
  shark.y = p.y - 0.75
  shark.z = p.z
  for (let i = 1; i <= 12; i++) {
    one.advance(i / 30)
    two.advance(i / 30, shark)
  }
  assert.ok(get(one).distanceTo(get(two)) > 1.5)
  for (let i = 13; i <= 150; i++) {
    one.advance(i / 30)
    two.advance(i / 30)
  }
  assert.ok(get(one).distanceTo(get(two)) < 0.01)
})
