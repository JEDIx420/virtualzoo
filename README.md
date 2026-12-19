# Virtual Zoo

[Walk through the zoo](https://jedix420.github.io/virtualzoo/) · [Build your own zoo](CUSTOMIZE.md) · [MIT license](LICENSE)

The boardwalk starts with **Crocodilians**. Meet the saltwater crocodile, gharial, mugger crocodile and American alligator before visiting **Big cats** (Bengal tiger and African lion), **Giants** (African elephant and hippopotamus) and the **Aquarium** (great white and great hammerhead).

Press **M** or choose **Zoo map**. Select a section to see its habitat names. Tap an animal portrait to go there, or choose **You are here** to find the current habitat. The painted route shows the order of the viewing windows. The playable boardwalk runs in a straight line. You can feed from the path or control the lead animal in each habitat.

The opening screen loads all ten habitats, their 24 residents and the prey, then draws each exhibit to prepare the graphics hardware. This makes first entry take longer and lets you switch exhibits without fetching more models or scenery.

**Content note** Live hunts include simulated blood and injury by default. Uncheck **Show blood and injury** in the feed menu or under **?** to turn the effects off. The browser remembers the setting when local storage is available.

Open **Field guide** at a viewing window to flip through three notes about that animal. Each guide links to its source and offers a camera angle for a closer look. Try **Hear call** on the eight land and wetland species. Sound starts muted. Playing a call enables audio and the speaker icon turns it off. The aquariums have underwater ambience. The gharial’s buzz is synthesized, and the mugger and saltwater crocodile use different excerpts of a general crocodilian sound effect.

## Make your own version

Edit [zoo.config.js](zoo.config.js) to change the name, cover, trail, placards and feeding menus. The [customization guide](CUSTOMIZE.md) walks through adding a local animated GLB and publishing a fork. The [Forest to Reef example](examples/custom-zoo.js) demonstrates a three-stop collection with a custom elephant rig.

The original Virtual Zoo code and documentation use the [MIT license](LICENSE). Keep the copyright and license notice when redistributing. [Asset credits](public/credits.txt) document the separate licenses of the models, textures, audio, fonts and libraries. The archived prototype in `dist/` retains its own notices.

## Controls

| Action | Keyboard | Pointer or touch |
| --- | --- | --- |
| Walk | WASD, Shift for speed | Joystick on touch screens |
| Look around | Drag with mouse | Drag the scene |
| Zoom | | Scroll or pinch |
| Choose a habitat | Left and right arrows on the trail, M for map | Map, route markers or arrows |
| Explore the map | + and − to zoom, 0 to reset, arrows to select, Enter to visit | Select a section, scroll or pinch, drag to pan, tap the percentage to reset |
| Sprint as an animal | Hold Shift while moving | Hold Sprint and move with the joystick |
| Play as an animal or return to the path | E | Play as / Back to trail |
| Steer an animal | W/S for speed, A/D to turn | Joystick |
| Change camera | C to cycle, 1–5 to select | Camera menu in the upper right |
| Bite or reach | Hold and release Space | Hold and release Bite or Reach |
| Release live prey | H for the first option | Feed or Request feed, then choose a live animal |
| Offer prepared food | F for the first option | Select a prepared meal in the same menu |
| Field guide | G, then left or right to read more | Field guide, then the arrows |
| Hear a call | V | Hear call in the field guide |
| Hide or show the interface | I, Esc to restore | Crossed eye, tap the scene to restore |
| Open controls | ? | Question mark |

The first camera is **Visitor** while walking and **Orbit** while playing. Select **2** for Follow, **3** for Close-up, **4** for Far view or **5** for Overhead. Drag to adjust an angle. Select the same view again to reset it. Releasing live prey from Visitor on a narrow portrait screen switches to Follow. Moving on the boardwalk returns to first person.

## Feeding

Release a fish in the pool or a chicken on the crocodile bank. Offer deer or chicken to the big cats, or tuna to either shark. The elephant and hippo menus offer plants. Gharials have a fish-only menu. The original prepared food options are still available.

Every predator in the enclosure responds to live prey. A deer can veer away from one lioness and run toward another. The two crocodiles race for fish, while the tigress and male tiger pursue independently. The first hunter to reach the prey with its jaws aligned gets the catch. A message identifies the successful hunter. The other animals can approach or yield space during the meal.

Try **E**, then **H** for an automatic hunt in Orbit. The camera widens for a group pursuit and follows the hunter taking the catch. Use **5** to see the flanking routes from above. The cats brace at the edge of the deer as it falls. Look for a roll in deep water, a rising attack by the great white, and a dive toward the coral shelf by the hammerhead.

The lead animal pursues the food automatically. Steer in animal mode to take over the lead animal. The other hunters remain active and can still catch the prey. Automatic pursuit resumes after six seconds without steering.

## Habitats and movement

The eight outdoor enclosures each measure 48 × 44 metres. The two adjacent aquariums each measure 72 × 70 metres. These are the outer dimensions in the simulation. Rocks, planting, service areas and room to turn reduce the walkable area. A handrail and glazed wall separate the visitor route from the habitats. Prepared food launches from a dispenser inside the glass. The landscape beyond the boardwalk uses layered 3D trees, understory and terrain. Pool depth, shore foam, reflections and wakes change with the view and activity in the water.

| Residents | Motion to look for |
| --- | --- |
| Bull and smaller female saltwater crocodile | A bounding sprint on dry ground, folded legs in water, a tail that follows turns, stalking, a snap and a rolling recovery |
| Male and female gharial | Long narrow jaws, a low belly slide, a raised ghara on the male and a quick fish strike without a roll |
| Mugger crocodile pair | Stocky build, broad snouts, bounding strides and competing approaches through the marsh |
| American alligator pair | Rounded jaws, diagonal footfalls and low swimming profiles in the cypress bayou |
| Bengal tiger and tigress | Shoulder movement over each paw, changes in stride during pursuit, ear flicks, a low feeding posture and textured guard hairs |
| African lion and two lionesses | Weight transfer from the back to the forepaws during a bound, a turning head and a delayed tail swing |
| Elephant bull, cow, juvenile and calf | An idle jaw that stays closed, steps synchronized with travel and a trunk that picks up food and brings it to the mouth |
| Adult hippo, mother and three calves | A four-beat walk, faster paired footfalls, buoyancy in the pool and a feeding gape |
| One great white shark | A rising strike, banking after a miss and a glide through the bite |
| One great hammerhead | Alternating rolled glides, a sweeping head and lower passes over plate corals and sea fans |

Each visit starts with different locations and activities. Animals continue moving and feeding while you visit other habitats. The lion and tiger can settle on rock shelves and rise again. Sharks follow curved paths at changing depths, banking into turns. The shoals scatter around a passing hunter and regroup.

To see a bound, play as a saltwater crocodile or mugger, turn along the dry bank and hold **W + Shift**. Watch the hind legs drive off the sand, the feet tuck and the forefeet catch the landing. The game exaggerates the largest adults’ bounds for visibility. [Crocodilian gait research](https://www.nature.com/articles/s41598-019-55768-6) informed the different stride patterns. The hammerhead’s banked glides draw on [observations of wild hammerheads](https://www.nature.com/articles/ncomms12289).

The models use real-time skeletal animation. The elephant combines the source animation clips with inverse kinematics (IK). The other land animals use procedural gaits with IK. The sharks use separate skinned models and share a swimming controller. The great hammerhead mesh and skeleton are generated in the browser. The tiger retains its original base mesh with changes to proportions and coat shading. The four crocodilians share a base mesh with separate shapes, colours and jaw alignment. The companions have independent motion and share adapted base rigs with the playable adults. The lionesses have reshaped necks and ears. Close encounters can cause occasional overlap. Tight turns and steep banks can still cause some foot sliding, and an orbiting camera can pass through foliage.

## Run locally

Use Node.js 24 and a WebGL 2 browser. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

## Verification

- `npm test` runs the simulation, aquatic and heavy animal rig tests, and aquarium tests. These include plant and swing phases, jaw closure, trunk delivery, the death roll, swimming, enclosure boundaries, pursuit, food choices and shoal avoidance. Group and prey tests cover the family sizes, companion movement, prey escape, catch alignment and repeated hunts across thirteen predator and prey combinations. Contact tests sample five cat rigs from six angles. A repeat-release test exercises 240 shark hunts at 40, 60 and 90 simulation updates per second.
- `node tests/feline-rigs.mjs` starts a temporary Vite server and samples each cat's loaded skin in Chrome at simulated update rates of 30, 60 and 90 Hz. It measures one vertex per paw, muzzle distance at pickup and joint stability. The rates describe the test inputs.
- Run `npm run build`, start `npm run preview`, then run `npm run test:tour` in another terminal with Chrome installed. The browser test checks section zoom, drag, wheel, pinch, keyboard navigation, map previews, interactive guides, controls, sound and all eight model loads before entry, rapid switching without new asset requests, walking between habitats including both aquariums, camera changes and the crocodile hunt and roll. It uses touch input at a phone viewport to complete a feeding cycle for each species. Set `ZOO_URL` to run against another deployment.

## Implementation

- [Release plans](PLAN.md)
- [Exhibits](src/exhibits.js) resolves the route, species templates and local assets. [Field guide](src/fieldGuide.js) contains the natural history and source links.
- [Simulation](src/simulation.js) handles movement and feeding. [Encounters](src/life.js) vary the starting poses and [swimming](src/swim.js) steers the sharks.
- [Crocodilian anatomy](src/crocodilians.js) adapts the shared base skeleton and mesh. [Calls](src/calls.js) synchronizes recorded clips and synthesized sound with the animals.
- [Groups](src/groups.js) creates the companions and controls their paths and poses.
- [Hunt logic](src/hunt.js) coordinates prey and predator movement. [Deer contact](src/takedown.js) supplies the same grip and fall trajectory to the cat and deer rigs. [Prey](src/prey.js) animates the prey and feeding effects.
- [Main loop](src/main.js) connects the visitor camera, animal cameras and simulation to Three.js.
- [Environment](src/environment.js) assembles [visitor galleries](src/gallery.js), [planting and shelters](src/habitat.js), [background terrain](src/reserve.js), [vegetation](src/botany.js), [reflective pools](src/water.js) and the [aquarium](src/ocean.js).
- [Hammerhead geometry](src/hammerhead.js) builds the hammer, jaw, gills, fins and body.
- [Aquatic animals](src/aquatics.js), [cats](src/cats.js) and [megafauna](src/megafauna.js) drive the individual rigs. Their IK solvers live in [crocodileIK.js](src/crocodileIK.js), [catGait.js](src/catGait.js) and [megaik.js](src/megaik.js).
- [Credits and licenses](public/credits.txt) cover the local models, textures, fonts and libraries.

The [Pages workflow](.github/workflows/pages.yml) tests and builds pushes to main, then publishes only `build/`. The original standalone crocodile prototype remains in `dist/`. Open its index file locally or run `node tests/habitat.cjs` to check its original simulation.

## Park map artwork

The [visitor plan](public/park-map.webp) was generated using OpenAI’s built-in imagegen tool and encoded as WebP. The illustration has no text. [Map layout](src/park.js) and [map controls](src/parkMap.js) position the stops and handle navigation. The animal portraits come from the game.

<details>
<summary>Generation prompt</summary>

Create an extraordinarily detailed, hand-painted, overhead visitor MAP for a beautiful wildlife park. Wide horizontal landscape, ratio 16:9. This is the panoramic BACKGROUND illustration of an interactive zoo map. No text of any kind, no numbers, labels, logos, icons or markers, no compass or legend. No animal figures and no people. Full bleed bird’s-eye MAP, looking almost straight down with a very slight isometric angle so the little roofs of lodges, wooden boardwalks, rockwork, bridges, trees and enclosure fences are legible. No sky or horizon. An exquisitely crafted zoo atlas plate with tiny ink contours and soft layered gouache watercolor washes, rich and natural and sunny. Deep pine, jade, eucalyptus, golden ochre, sandy paths, blue lagoons. Earthy pigments and subtle tooth of watercolor paper. Luxurious illustrated guide book for grown ups. Lush trees and forest at the outside edges, warm lemon sunlight and cool shadow. Park fills all edges of the image. A pale buff winding footpath runs around all the areas through the trees. There are ten separate spacious irregular habitats with mostly natural edges, curved fences, warm timber viewing shelters and tiny palisades, separated by dense vegetation. They make a clear organized composition, in these four distinct regions:
LEFT THIRD: Crocodile country. FOUR SEPARATE irregular small turquoise/jade green pools with golden sand banks, wetland grassy marshes, a little waterfall, mangrove islands, wooden viewing decks. Pool centers roughly (14% across,75% down), (27%,53%), (12%,30%), (31%,21%). A little thatched entry gate at the bottom left edge.
UPPER MIDDLE: two neighboring land habitats. A tropical bamboo forest with a lush green clearing for tigers at (50%,26%) and a warm golden grassland with shade trees, rocks and dead logs for lions at (69%,22%).
RIGHT SIDE: a big sunny savanna enclosure with a mud bath and acacia trees for elephants at (87%,39%), and below a leafy riverside paddock with a broad pale teal pool for hippos at (80%,72%).
LOWER CENTER: a spectacular coastal aquarium facility among palms with TWO adjoining large deep ocean-blue oval outdoor marine lagoons, tiny wraparound viewing paths, big natural rocks and two elegant teal curved glass roofs along the water edges. Centers at (61%,76%) and (43%,68%). Keep the water visible.
All areas connected by curving walking paths and vegetation. This should look like one unified highly detailed painted zoo site plan with distinct habitat colors, pleasing natural organic curves. Do not add any writing, digits or graphic overlays.

</details>

## Cover art

The [tiger cover](public/field-cover.webp) was generated with OpenAI’s built-in imagegen tool and encoded as WebP. The habitat portraits are rendered in the browser from the game itself.

<details>
<summary>Generation prompt</summary>

A photorealistic nature photograph, 16:9 landscape format, to accompany the title of a wildlife documentary. A Bengal tiger wading in a forest pool in the evening light. Intimate portrait seen from water level. The tiger's face occupies the right half of the frame, gaze toward the camera, amber eyes at 72% across and 42% down. Whiskers, water droplets and natural fur catch the last rays of warm sunset light. Subtle ripples and reflections in the pool. On the left half of the photo keep quiet, dark green negative space with out-of-focus forest and just a few distant golden glints among the trees. Natural soft shadows, true to life colors, crisp details, fine film grain. Photograph only. No typography or graphics.

</details>
