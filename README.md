# Virtual Zoo

[Walk through the zoo](https://jedix420.github.io/virtualzoo/)

Start at the saltwater crocodile and follow the boardwalk to the Bengal tiger, African lion, African elephant, hippopotamus, great white shark and great hammerhead. The map and previous/next buttons take you directly to a viewing window. You can feed from the path or control the lead animal in each habitat.

The opening screen loads all seven habitats, their 18 residents and the prey, then draws each exhibit to prepare the graphics hardware. This makes first entry take longer and lets you switch exhibits without fetching more models or scenery.

**Content note** Live hunts include simulated blood and injury by default. Uncheck **Show blood and injury** in the feed menu or under **?** to turn the effects off. The browser remembers the setting when local storage is available.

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
| Release live prey | H for the first option | Feed or Request feed, then choose a live animal |
| Offer prepared food | F for the first option | Select a prepared meal in the same menu |
| Open controls | ? | Question mark |

The first camera is **Visitor** while walking and **Orbit** while playing. Select **2** for Follow, **3** for Close-up, **4** for Far view or **5** for Overhead. Drag to adjust an angle. Select the same view again to reset it. Releasing live prey from Visitor on a narrow portrait screen switches to Follow. Moving on the boardwalk returns to first person.

## Feeding

Release a fish in the pool or a chicken on the crocodile bank. Offer deer or chicken to the big cats, or tuna to either shark. The elephant and hippo menus offer plants. The original prepared food options are still available.

Every predator in the enclosure responds to live prey. A deer can veer away from one lioness and run toward another. The two crocodiles race for fish, while the tigress and male tiger pursue independently. The first hunter to reach the prey with its jaws aligned gets the catch. A message identifies the successful hunter. The other animals can approach or yield space during the meal.

Try **E**, then **H** for an automatic hunt in Orbit. The camera widens for a group pursuit and follows the hunter taking the catch. Use **5** to see the flanking routes from above. The cats brace at the edge of the deer as it falls. Look for a roll in deep water, a rising attack by the great white, and a dive toward the coral shelf by the hammerhead.

The lead animal pursues the food automatically. Steer in animal mode to take over the lead animal. The other hunters remain active and can still catch the prey. Automatic pursuit resumes after six seconds without steering. Ambient sound starts muted.

## Habitats and movement

The five outdoor enclosures each measure 48 × 44 metres. The two adjacent aquariums each measure 72 × 70 metres. These are the outer dimensions in the simulation. Rocks, planting, service areas and room to turn reduce the walkable area. A handrail and glazed wall separate the visitor route from the habitats. Prepared food launches from a dispenser inside the glass. The landscape beyond the boardwalk uses layered 3D trees, understory and terrain. Pool depth, shore foam, reflections and wakes change with the view and activity in the water.

| Residents | Motion to look for |
| --- | --- |
| Bull and smaller female crocodile | Planted feet on the bank, folded legs in water, a tail that follows turns, stalking, a snap and a rolling recovery |
| Bengal tiger and tigress | Shoulder movement over each paw, changes in stride during pursuit, ear flicks, a low feeding posture and textured guard hairs |
| African lion and two lionesses | Weight transfer from the back to the forepaws during a bound, a turning head and a delayed tail swing |
| Elephant bull, cow, juvenile and calf | An idle jaw that stays closed, steps synchronized with travel and a trunk that picks up food and brings it to the mouth |
| Adult hippo, mother and three calves | A four-beat walk, faster paired footfalls, buoyancy in the pool and a feeding gape |
| One great white shark | A rising strike, banking after a miss and a glide through the bite |
| One great hammerhead | Alternating rolled glides, a sweeping head and lower passes over plate corals and sea fans |

The models use real-time skeletal animation. The elephant combines the source animation clips with inverse kinematics (IK). The other four land animals use procedural gaits with IK. The sharks use separate skinned models and share a swimming controller. The great hammerhead mesh and skeleton are generated in the browser. The tiger retains its original base mesh with changes to proportions and coat shading. The crocodile uses an adapted generic crocodile mesh. The companions have independent motion and share adapted base rigs with the playable adults. The lionesses have reshaped necks and ears. Close encounters can cause occasional overlap. Tight turns and steep banks can still cause some foot sliding, and an orbiting camera can pass through foliage.

## Run locally

Use Node.js 24 and a WebGL 2 browser. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

## Verification

- `npm test` runs the simulation, aquatic and heavy animal rig tests, and aquarium tests. These include plant and swing phases, jaw closure, trunk delivery, the death roll, swimming, enclosure boundaries, pursuit, food choices and shoal avoidance. Group and prey tests cover the family sizes, companion movement, prey escape, catch alignment and repeated hunts across eight predator and prey combinations. Contact tests sample five cat rigs from six angles. A repeat-release test exercises 240 shark hunts at 40, 60 and 90 simulation updates per second.
- `node tests/feline-rigs.mjs` starts a temporary Vite server and samples each cat's loaded skin in Chrome at simulated update rates of 30, 60 and 90 Hz. It measures one vertex per paw, muzzle distance at pickup and joint stability. The rates describe the test inputs.
- Run `npm run build`, start `npm run preview`, then run `npm run test:tour` in another terminal with Chrome installed. The browser test checks all eight model loads before entry, rapid switching without new asset requests, walking between habitats including both aquariums, camera changes and the crocodile hunt and roll. It uses touch input at a phone viewport to complete a feeding cycle for each species. Set `ZOO_URL` to run against another deployment.

## Implementation

- [Release plans](PLAN.md)
- [Simulation](src/simulation.js) contains the route, per-species parameters, terrain, patrols, movement and feeding.
- [Groups](src/groups.js) creates the companions and controls their paths and poses.
- [Hunt logic](src/hunt.js) coordinates prey and predator movement. [Deer contact](src/takedown.js) supplies the same grip and fall trajectory to the cat and deer rigs. [Prey](src/prey.js) animates the prey and feeding effects.
- [Main loop](src/main.js) connects the visitor camera, animal cameras and simulation to Three.js.
- [Environment](src/environment.js) assembles [visitor galleries](src/gallery.js), [planting and shelters](src/habitat.js), [background terrain](src/reserve.js), [vegetation](src/botany.js), [reflective pools](src/water.js) and the [aquarium](src/ocean.js).
- [Hammerhead geometry](src/hammerhead.js) builds the hammer, jaw, gills, fins and body.
- [Aquatic animals](src/aquatics.js), [cats](src/cats.js) and [megafauna](src/megafauna.js) drive the individual rigs. Their IK solvers live in [crocodileIK.js](src/crocodileIK.js), [catGait.js](src/catGait.js) and [megaik.js](src/megaik.js).
- [Credits and licenses](public/credits.txt) cover the local models, textures, fonts and libraries.

The [Pages workflow](.github/workflows/pages.yml) tests and builds pushes to main, then publishes only `build/`. The original standalone crocodile prototype remains in `dist/`. Open its index file locally or run `node tests/habitat.cjs` to check its original simulation.
