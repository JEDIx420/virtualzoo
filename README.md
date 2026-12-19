# Virtual Zoo

[Walk through the zoo](https://jedix420.github.io/virtualzoo/) · [Build your own zoo](CUSTOMIZE.md) · [MIT license](LICENSE)

Choose **Welcome to the Jungle** once the 21 habitats finish loading. This starts the wildlife sounds and an original tropical score. Use the speaker to mute everything. The on-screen clock or **?** opens the time, weather and music controls. A full day takes about seven minutes, with sun, clouds, showers and mist. Choose a fixed time of day and weather independently or use **Cycle**.

Start at the saltwater crocodiles. The route links **Crocodilians**, **Big cats**, **Giants**, **Aquarium**, **Bears**, **Aviaries** and **Snakes**. Follow the direction signs at the junctions. At each viewing shelter look for the numbered information board.

Press **M** or choose **Zoo map**. The dotted paths come from the same coordinates as the walkable paths and the blue marker shows your position and direction. Zoom by section or tap a portrait to travel. Left and right arrows cycle through the collection in exhibit order.

All models and the prey load before entry. The game draws each exhibit to prepare the graphics hardware and capture the local map portraits. Expect a longer wait the first time you load the park.

**Content note** Live hunts include simulated blood and injury by default. Uncheck **Show blood and injury** in the feed menu or under **?** to turn the effects off. The browser remembers the setting when local storage is available.

Open **Field guide** at a viewing window to flip through three notes about that animal. Each guide links to its source and offers a camera angle for a closer look. Try **Hear call** on the original eight land and wetland species and the three bears. Bear growls are synthesized. Listen for tropical forest recordings and positional wingbeats in the aviaries. The aquariums have underwater ambience. The gharial’s buzz is synthesized, and the mugger and saltwater crocodile use different excerpts of a general crocodilian sound effect.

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
| Switch animal while playing | Q for next, Shift + Q for previous | Arrows beside the animal’s name |
| Jump or use the species’ movement action | J | Leap, Bound, Hop, Lunge, Surge, Push off, Stamp or Raise trunk |
| Steer an animal | W/S for speed, A/D to turn | Joystick |
| Aviary viewpoints | E or 1–5 | Next viewpoint or camera menu |
| Observe a snake | E or 1–5 | Close-up or camera menu |
| Change camera | C to cycle, 1–5 to select | Camera menu in the upper right |
| Bite or reach | Hold and release Space | Hold and release Bite or Reach |
| Release live prey | H for the first option | Feed or Request feed, then choose a live animal |
| Offer prepared food | F for the first option | Select a prepared meal in the same menu |
| Field guide | G, then left or right to read more | Field guide, then the arrows |
| Hear a call | V | Hear call in the field guide |
| Hide or show the interface | I, Esc to restore | Crossed eye, tap the scene to restore |
| Open controls | ? | Question mark |

The first camera is **Visitor** while walking and **Orbit** while playing. Select **2** for Follow, **3** for Close-up, **4** for Far view or **5** for Overhead. Drag to adjust an angle. Select the same view again to reset it. Releasing live prey from Visitor on a narrow portrait screen switches to Follow. Moving on the boardwalk returns to first person.

In a group habitat, **E** puts you in control of the first adult. Use **Q** to take over another member where they are standing or swimming. Each animal keeps its own momentum. Cats leap, bears bound, crocodilians hop or lunge and sharks surge upward. Hippos push off underwater and stamp on shore. Elephants raise their trunks. The movement action rests briefly after each use and is unavailable during meals. The walk-in aviaries and snake displays use observation cameras.

## Feeding

Prepared food goes to the animal you controlled when you requested it. All hunters can compete for live prey. Each enclosure has three portions. A fish uses one, a chicken uses two, and a goat or deer uses the entire remaining ration. After the last portion is eaten, the feeding controls disappear for three minutes of active play. Switching viewpoints or walking to another animal keeps the timer running. Pausing the tour pauses digestion.

Release a fish in the pool or a chicken on the crocodile bank. Offer goats to saltwater and mugger crocodiles, American alligators and both big cats. The big cats can also hunt deer or chicken. Offer tuna to any of the four sharks. The elephant and hippo menus offer plants. Gharials have a fish-only menu. Bears accept fish and apples. The anaconda and both pythons take rabbits and rats. The anaconda rests beside a shallow pool with canopy reflections and ripples from falling drops. Offer the king cobra a snake. Snake feeding switches to a close observation camera. Use **E** to return to the path. The snakes are oversized and the strike, grip, constriction or envenomation and swallowing sequences compress feeding into about 7–14 seconds.

Every predator in the enclosure responds to live prey. A deer can veer away from one lioness and run toward another. The two crocodiles race for fish, while the tigress and male tiger pursue independently. The first hunter to reach the prey with its jaws aligned gets the catch. A message identifies the successful hunter. The other animals can approach or yield space during the meal.

Try **E**, then **H** for an automatic hunt in Orbit. The camera widens for a group pursuit and follows the hunter taking the catch. Use **5** to see the flanking routes from above. The cats brace at the edge of the deer as it falls. Look for a roll in deep water, a rising attack by the great white, and a dive toward the coral shelf by the hammerhead.

The lead animal pursues the food automatically. Steer in animal mode to take over the lead animal. The other hunters remain active and can still catch the prey. Automatic pursuit resumes after six seconds without steering.

## Habitats and movement

The seventeen outdoor enclosures each measure 48 × 44 metres. The four adjoining aquariums each measure 72 × 70 metres. These are the outer dimensions in the simulation. Rocks, planting, service areas and room to turn reduce the walkable area. A handrail and glazed wall separate the visitor route from the habitats. Prepared food launches from a dispenser inside the glass. The landscape beyond the boardwalk uses layered 3D trees, understory and terrain. Pool depth, shore foam, reflections and wakes change with the view and activity in the water.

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
| One large bull shark | Short turns over the tidal channel, with a close pass along the mangrove roots |
| One tiger shark | Longer descents along the reef drop-off, with a striped flank and a long upper tail lobe |
| Grizzly, Eurasian brown bear and American black bear | Weight shifts on each step, nose-led turns, a jaw that lifts and chews a serving |
| Tropical aviary | 40 birds across seven species, with flapping flight, perching, head movements and calls |
| Vulture heights | 15 birds across four species, including condors, with long glides and slower wingbeats |
| Green anaconda, reticulated python and Indian rock python | A strike, tightening coils, alternating jaw movement and the meal moving down the body |
| King cobra | Hood display, raised neck, a downward strike and a sustained grip |

**Aviaries** are walk-through habitats. Walk from the archway along the timber rails or use the five viewpoints to move between the entrance, canopy, crossing, lookout and skywatch. Bird and snake models use original procedural geometry. The three bear variations share one adapted base mesh, including the grizzly and Eurasian brown bear, which are both brown bears.

In both walk-in aviaries, follow the boardwalk or press **E** to move between lookouts. Look up for the high flock. At branch level, birds pivot before takeoff, fly between groves, brake and settle onto empty forks. Listen for wingbeats crossing the path.

**Try the same habitat at different hours.** Choose the clock, select **Day** or **Night** and close the controls to resume time. Give the animals a little time to change course. Watch for hippos leaving the pool to graze, big cats rising from the rocks and the last birds of the day settling on the high branches. **Cycle** runs a full day in just over seven minutes. A few birds keep flying after dark so you can still watch them at Skywatch.

Each visit starts with different locations and activities. Animals continue moving and feeding while you visit other habitats. The lion and tiger can settle on rock shelves and rise again. Sharks follow curved paths at changing depths, banking into turns. The shoals scatter around a passing hunter and regroup.

To see a bound, play as a saltwater crocodile or mugger, turn along the dry bank and hold **W + Shift**. Watch the hind legs drive off the sand, the feet tuck and the forefeet catch the landing. The game exaggerates the largest adults’ bounds for visibility. [Crocodilian gait research](https://www.nature.com/articles/s41598-019-55768-6) informed the different stride patterns. The hammerhead’s banked glides draw on [observations of wild hammerheads](https://www.nature.com/articles/ncomms12289).

The models use real-time skeletal animation. The elephant combines the source animation clips with inverse kinematics (IK). The other land animals use procedural gaits with IK. The sharks use separate skinned models and share a swimming controller. The browser builds the hammerhead, bull shark and tiger shark meshes and skeletons. Reference photographs and species descriptions from the Florida Museum informed the [bull shark](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/bull-shark/) and [tiger shark](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/tiger-shark/) shapes and markings. The bull shark is deliberately oversized at about 4.1 metres. The tiger shark measures about 4.9 metres. The tiger retains its original base mesh with changes to proportions and coat shading. The four crocodilians share a base mesh with separate shapes, colours and jaw alignment. You can control every member of each group. Their skeletons move independently. Both lionesses use a reshaped head, chest, neck and ears with individual coat shading. Close encounters can cause occasional overlap. Tight turns and steep banks can still cause some foot sliding, and an orbiting camera can pass through foliage.

## Run locally

Use Node.js 24 and a WebGL 2 browser. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

## Verification

- `npm test` runs the simulation, aquatic and heavy animal rig tests, and aquarium tests. These include plant and swing phases, jaw closure, trunk delivery, the death roll, swimming, enclosure boundaries, pursuit, food choices and shoal avoidance. Group and prey tests cover the family sizes, companion movement, prey escape, catch alignment and repeated hunts across the full live prey menu. Contact tests sample five cat rigs from six angles. The suite also runs ten-minute observations at several hours, checks for repeated destinations, samples dawn and dusk flights, and tests repeated shark feeds and corner recoveries.
- `node tests/feline-rigs.mjs` starts a temporary Vite server and samples each cat's loaded skin in Chrome at simulated update rates of 30, 60 and 90 Hz. It measures one vertex per paw, muzzle distance at pickup and joint stability. The rates describe the test inputs.
- Run `npm run build`, start `npm run preview`, then run `npm run test:tour` in another terminal with Chrome installed. The browser test checks section zoom, drag, wheel, pinch, keyboard navigation, map previews, interactive guides, controls, sound and all nine GLB loads before entry, rapid switching without new asset requests, walking between habitats including all four aquarium windows, camera changes and the crocodile hunt and roll. It uses touch input at a phone viewport to complete feeding cycles and aviary walks. Set `ZOO_URL` to run against another deployment.

## Implementation

- [Release plans](PLAN.md)
- [Trails](src/trails.js) supplies the visitor geometry, map projection, movement boundaries and indoor aquarium lighting. [Boardwalk](src/boardwalk.js) renders the paths, rails and signboards.
- [Climate](src/climate.js) controls daylight and weather. [Music](src/score.js) schedules an original instrumental loop in the browser.
- [Bears](src/bears.js), [birds](src/aviary.js) and [snakes](src/snakes.js) support the nine additional habitats.
- [Exhibits](src/exhibits.js) resolves the route, species templates and local assets. [Field guide](src/fieldGuide.js) contains the natural history and source links.
- [Simulation](src/simulation.js) handles movement and feeding. [Encounters](src/life.js) vary the starting poses. [Activity](src/activity.js) chooses the next destination and rest based on daylight, terrain and recent visits. [Swimming](src/swim.js) steers the sharks, [flight](src/aviaryFlight.js) coordinates landings and [snake trails](src/snakeTrails.js) vary each route.
- [Crocodilian anatomy](src/crocodilians.js) adapts the shared base skeleton and mesh. [Calls](src/calls.js) synchronizes recorded clips and synthesized sound with the animals.
- [Groups](src/groups.js) creates the companions and controls their paths and poses.
- [Hunt logic](src/hunt.js) coordinates prey and predator movement. [Contact](src/takedown.js) supplies the same grip and fall trajectory to the cats and their deer or [goat](src/goat.js) prey. [Feeding](src/feeding.js) controls portions and digestion. [Prey](src/prey.js) animates the prey and feeding effects.
- [Main loop](src/main.js) connects the visitor camera, animal cameras and simulation to Three.js.
- [Environment](src/environment.js) assembles [visitor galleries](src/gallery.js), [planting and shelters](src/habitat.js), [background terrain](src/reserve.js), [vegetation](src/botany.js), [reflective pools](src/water.js) and the [aquarium](src/ocean.js).
- [Hammerhead geometry](src/hammerhead.js) builds the hammer, jaw, gills, fins and body.
- [Aquatic animals](src/aquatics.js), [cats](src/cats.js) and [megafauna](src/megafauna.js) drive the individual rigs. Their IK solvers live in [crocodileIK.js](src/crocodileIK.js), [catGait.js](src/catGait.js) and [megaik.js](src/megaik.js).
- [Credits and licenses](public/credits.txt) cover the local models, textures, fonts and libraries.

The [Pages workflow](.github/workflows/pages.yml) tests and builds pushes to main, then publishes only `build/`. The original standalone crocodile prototype remains in `dist/`. Open its index file locally or run `node tests/habitat.cjs` to check its original simulation.

## Park map artwork

The [park illustration](public/park-atlas.webp) was generated using OpenAI’s built-in imagegen tool and encoded as WebP. The scenery is illustrative. The [walking routes](src/trails.js) and [map controls](src/parkMap.js) draw the actual paths, stops and live position over it. The animal portraits come from the game.

<details>
<summary>Generation prompt</summary>

Create a lush naturalist watercolor overhead illustrated zoo park landscape, 5:4 landscape canvas, bird's eye near straight down, for a premium wildlife park guide. FULL BLEED. High frequency fine crisp pen and watercolor miniature details, deep rich natural warm colors and sunlight as if a real painted tourist plan. No text, letters numbers or symbols, NO ANIMALS, no roads and no walking paths, those will be drawn separately. Lush continuous dark tropical park canopy of palm trees, flowering shrubs, winding streams and little open clearings with beautifully detailed individual habitats, little glass pavilions and wood viewing platforms. Compose in four horizontal bands separated by narrow rows of trees, exactly at the requested coordinates, with NO border. A very natural and organic illustration with irregularly rounded shapes and small timber pavilions on SOUTH edge of each habitat. View directly from overhead. Sky not visible.
Top band y=12% across whole image: four SEPARATE small tropical snake gardens with emerald palms, boulders and ponds on the left 60%, two beautifully detailed separate large circular green glass geodesic aviary domes, each surrounded by palms on the right 35%, centres x=73%,88%.
Upper middle band y=32%: far left two separate marshy sandy river pools x=12%,27%; across center a bamboo grove with clearing x=46%, a golden savanna exhibit with rocks and acacias x=61%, then a wide sunny elephant enclosure at x=83%.
Lower middle band y=54%: far left 2 separate little teal lagoons with green riverbanks for crocodiles x=12%,27%; across center are 3 separate little alpine mountain rock and evergreen clearings with boulders for bears x=42%,57%,72%, then a hippo pool at x=88%.
Bottom band y=80%: A pair of eye-catching deep marine blue oval ocean shark aquariums with crescent-shaped glass roofed viewing galleries, adjoining, centers at x=42% and 59%. Surrounded by dense trees. And at lower left x=12%, y=78%, a little welcome plaza with thatched roofs. Fill empty areas with intricate fine details, tiny flower beds, rock gardens, tropical palms, waterfalls. Entire thing is one continuous painted map without roads. No typography, characters or panels.

</details>

<details>
<summary>Four-aquarium update prompt</summary>

Edit the existing illustrated Virtual Zoo park atlas. Retain the same full bleed aspect ratio and natural history painterly illustration style. Preserve the entire upper 70 percent of the painting precisely as it is, all exhibit locations, details, building positions, colors and scale. Change ONLY the bottom row. Paint exactly FOUR separate, equally sized circular aquarium pools in one straight horizontal row, with distinct water and individual curved glass roofed galleries on the near side, in place of the two large existing pools. Their centers must be at 24%, 41%, 59% and 76% of image width, all at 84% of image height. Their front entrances are 94% down the picture. From left to right the water colors are deep ocean blue, turquoise coral shelf, jade green tidal estuary, clear blue with a bright coral drop-off. Narrow flowering shrubs between the four tanks. A small thatched entrance hut among palms on the far left of the bottom row, waterfall far right. No lettering, no symbols, no paths, no people, no animals. This artwork will sit under separately rendered game navigation.

</details>

## Cover art

The [tiger cover](public/field-cover.webp) was generated with OpenAI’s built-in imagegen tool and encoded as WebP. The habitat portraits are rendered in the browser from the game itself.

<details>
<summary>Generation prompt</summary>

A photorealistic nature photograph, 16:9 landscape format, to accompany the title of a wildlife documentary. A Bengal tiger wading in a forest pool in the evening light. Intimate portrait seen from water level. The tiger's face occupies the right half of the frame, gaze toward the camera, amber eyes at 72% across and 42% down. Whiskers, water droplets and natural fur catch the last rays of warm sunset light. Subtle ripples and reflections in the pool. On the left half of the photo keep quiet, dark green negative space with out-of-focus forest and just a few distant golden glints among the trees. Natural soft shadows, true to life colors, crisp details, fine film grain. Photograph only. No typography or graphics.

</details>
