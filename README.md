# Virtual Zoo

[Walk through the zoo](https://jedix420.github.io/virtualzoo/)

Start at the saltwater crocodile and follow the boardwalk to the Bengal tiger, African lion, African elephant, hippopotamus and great white shark. The map and previous/next buttons take you directly to a viewing window. You can feed from the path or take control of any of the six animals.

## Controls

| Action | Keyboard | Pointer or touch |
| --- | --- | --- |
| Walk | WASD, Shift for speed | Joystick on touch screens |
| Look around | Left and right arrows | Drag the scene |
| Zoom | | Scroll or pinch |
| Choose a habitat | M | Zoo map or the arrows at the bottom |
| Play as an animal or return to the path | E | Play as / Back to trail |
| Steer an animal | W/S for speed, A/D to turn | Joystick |
| Change camera | C to cycle, 1–5 to select | Camera menu in the upper right |
| Bite or reach | Hold and release Space | Hold and release Bite or Reach |
| Feed | F for the first option | Feed or Request feed, then choose food |
| Open controls | ? | Question mark |

The first camera is **Visitor** while walking and **Orbit** while playing. Select **2** for Follow, **3** for Close-up, **4** for Far view or **5** for Overhead. Drag to adjust an angle. Select the same view again to reset it. Moving on the boardwalk returns to first person.

When you call the keeper, the animal automatically pursues the food. Steer to take over. If you stop steering, automatic pursuit resumes after six seconds. The crocodile stalks fish and mutton, chases chicken, snaps, and rolls when it catches food in deep enough water. Ambient sound starts muted.

## Habitats and movement

The five outdoor enclosures each measure 48 × 44 metres. The aquarium measures 72 × 70 metres. These are the outer dimensions in the simulation. Rocks, planting, service areas and room to turn reduce the walkable area. A handrail and glazed wall separate the visitor route from the habitats. Food launches from a dispenser inside the glass.

| Animal | Motion to look for |
| --- | --- |
| Saltwater crocodile | Planted feet on the bank, folded legs in water, a tail that follows turns, stalking, a snap and a rolling recovery |
| Bengal tiger | Shoulder movement over each paw, changes in stride during pursuit, ear flicks, a low feeding posture and textured guard hairs |
| African lion | Weight transfer from the back to the forepaws during a bound, a turning head and a delayed tail swing |
| African elephant | An idle jaw that stays closed, steps synchronized with travel and a trunk that picks up food and brings it to the mouth |
| Hippopotamus | A four-beat walk, faster paired footfalls, buoyancy in the pool and a feeding gape |
| Great white shark | Continuous swimming, changes of depth, banking turns, gill movement and five shoals that separate and regroup |

The models use real-time skeletal animation. The elephant combines the source animation clips with inverse kinematics (IK). The other four land animals use procedural gaits with IK. The shark has a separate swimming rig. The tiger retains its original base mesh with changes to proportions and coat shading. The crocodile uses an adapted generic crocodile mesh. Tight turns and steep banks can still cause some foot sliding, and an orbiting camera can pass through foliage.

## Run locally

Use Node.js 24 and a WebGL 2 browser. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

## Verification

- `npm test` runs the simulation, aquatic and heavy animal rig tests, and aquarium tests. These include plant and swing phases, jaw closure, trunk delivery, the death roll, swimming, enclosure boundaries, pursuit, food choices and shoal avoidance.
- `node tests/feline-rigs.mjs` starts a temporary Vite server and samples each cat's loaded skin in Chrome at simulated update rates of 30, 60 and 90 Hz. It measures one vertex per paw, muzzle distance at pickup and joint stability. The rates describe the test inputs.
- Run `npm run build`, start `npm run preview`, then run `npm run test:tour` in another terminal with Chrome installed. The browser test checks all six model loads, walking between habitats, camera changes and the crocodile hunt and roll. It uses touch input at a phone viewport to complete a feeding cycle for each species. Set `ZOO_URL` to run against another deployment.

## Implementation

- [Release plans](PLAN.md)
- [Simulation](src/simulation.js) contains the route, per-species parameters, terrain, patrols, movement and feeding.
- [Main loop](src/main.js) connects the visitor camera, animal cameras and simulation to Three.js.
- [Environment](src/environment.js) assembles [visitor galleries](src/gallery.js), [planting and shelters](src/habitat.js), [reflective pools](src/water.js) and the [aquarium](src/ocean.js).
- [Aquatic animals](src/aquatics.js), [cats](src/cats.js) and [megafauna](src/megafauna.js) drive the individual rigs. Their IK solvers live in [crocodileIK.js](src/crocodileIK.js), [catGait.js](src/catGait.js) and [megaik.js](src/megaik.js).
- [Credits and licenses](public/credits.txt) cover the local models, textures, panoramas, fonts and libraries.

The [Pages workflow](.github/workflows/pages.yml) tests and builds pushes to main, then publishes only `build/`. The original standalone crocodile prototype remains in `dist/`. Open its index file locally or run `node tests/habitat.cjs` to check its original simulation.
