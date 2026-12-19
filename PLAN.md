# Virtual Zoo • first release plan

The starting point at `4d01581` is a static Three.js scene. Its joystick, camera, jaw and keeper logic live in the same loop. The hand-built animal and the software fallback depend on globals from that scene. Preserve this playable version in `dist/` and its original test, and build the six-species version from the root entry point.

1. **Visitor route.** Build a continuous timber path, enclosure boundaries, signs, a first-person camera and drag or touch look. Provide a habitat selector for direct travel and a way to return to walking after playing.
2. **Environments.** Build the estuary, forest, savanna, elephant range and riverbank around a shared terrain and instanced foliage system. Vary ground, waterline, lighting and planting. Give the great white a separate deep tank with an underwater viewing window, moving light and schooling fish.
3. **Animals.** Use distributable textured models with a common animation interface. Drive locomotion, turning, rest and feeding from simulation time. Blend between land and water for the crocodile and hippo, and keep the shark moving. Record asset provenance.
4. **Interaction.** Extend the original keeper request, toss, automatic pursuit, manual steering and bite loop. Provide diet-specific food. The crocodile can stalk, lunge, snap and roll in water. Keep camera control and support keyboard, pointer and touch.
5. **Release.** Simulate repeated feed cycles, test the built site in a real browser at desktop and phone sizes, check asset loads and publish the build directory to GitHub Pages. Check the public URL and exercise the deployed application.

## Second release • animation and enclosure review

The first release tested game states, but its tests did not measure foot contact or show how much the viewing glass disappeared from the trail. A short loop and abrupt steering made unrelated species move alike.

1. Give each land animal terrain-aware legs and a separate weight transfer, stance and swing. Correct the elephant jaw in the idle and walk clips. Test each rig for sliding and check close views of the mouth, coat and feet.
2. Extend enclosure dimensions and traversal limits together. Make each route follow curves, slow under braking and anticipate bends. Add bank transitions, crocodile tail follow-through, and climbing and banking turns for the shark.
3. Build a continuous visitor gallery with handrails, supported glass, structural beams, gates, planted margins, and habitat-specific shelters. Keep the visitor collision boundary aligned to the gallery. Landscape a full depth tank with smaller species and schooling behavior.
4. Provide a visible chooser on both sides of the glass, including a wide view. Use the visitor's actual location when returning to the path. Exercise play, feeding, walking and camera modes on desktop and phone layouts for all six stops.
5. Verify the public Pages build and document the scope of the tests, source assets and remaining approximations.

## Third release • living groups and hunting

1. Record the existing browser build. Review the fixed food targets, straight approaches, shallow water and views looking away from the animal. Compare the timing with [a saltwater crocodile feeding](https://commons.wikimedia.org/wiki/File:Feeding_a_saltwater_crocodile_(Crocodylus_porosus).webm), [a walking tigress](https://commons.wikimedia.org/wiki/File:A_walk_with_the_Tigress.webm), [a lioness feeding](https://commons.wikimedia.org/wiki/File:Lion_kill,_Madikwe_(53506050026).webm) and [a great white turning near the surface](https://commons.wikimedia.org/wiki/File:Cage_diving_with_a_great_white_shark.webm). These videos are movement references only.
2. Keep each player-controlled adult. Add independently posed companions, maneless lionesses, a hippo mother with calves and a mixed-size elephant herd. Keep one great white.
3. Offer live prey alongside the existing prepared meals for predators. Model alert distance, changes of direction, fatigue, interception, contact, feeding and recovery. Keep plant foods for the herbivores. Make the blood effects optional.
4. Extend the visible world beyond the boardwalk with actual terrain and vegetation. Render depth, ripples, wakes and disturbance in the pools and improve the shark's swimming and pursuit.
5. Load all groups and prey, prepare each scene on the GPU and block inputs until ready. Test the hunts at multiple time steps, switch exhibits quickly in Chrome, inspect views from both sides of the glass, then repeat the walkthrough on GitHub Pages.

## Fourth release • competing hunters and the coral shelf

1. Replay the existing lion, tiger, crocodile and great white catches. Measure muzzle travel, body separation and prey motion at capture. Use [Stander’s study of individual roles in lion hunts](https://the-eis.com/elibrary/search/9415) to inform complementary flanking and interception paths.
2. Let prey respond to all nearby hunters. Resolve one catch by reach and bearing. Drive the winning rig, prey, effects and camera from that decision. Separate competing crocodiles and allow the other lions to approach a catch.
3. Brake cats before contact, estimate the visible edge of the deer from its heading and model the fall from a shared grip point. Test both sides of the body and multiple approach angles with the loaded rigs.
4. Add a seventh stop beside Open Ocean. Use the [Florida Museum’s great hammerhead profile](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/great-hammerhead/) for anatomy and [research on rolled swimming](https://www.nature.com/articles/ncomms12289) for the cruising pose. Give each shark its own approach depth, pursuit and recovery. Keep the reef clear of the principal feeding lane.
5. Exercise repeated hunts and manual takeovers, walk between both tanks and test all seven stops on the built site and GitHub Pages. Review footage for obscured contact and camera jumps.

## Fifth release • field guide and wetlands

1. Replace the paw, loading screen and instruction panels. Capture the animals as the scenes load for the map and field guide. Add camera shortcuts, sound previews and a way to hide the HUD.
2. Build a trail from a shared configuration, include a working custom rig and validate assets before deployment. Document the code license and asset credits.
3. Add the gharial, mugger and alligator with separate anatomy, habitats and feeding behaviour. Preserve animal activity between visits and vary initial encounters.
4. Refine the shark models, strikes and steering. Test depth changes, shoal movement, long hunts and turns.
5. Check the phone and desktop layouts, guided cameras and sound. Test the reference roster and a smaller custom collection. Repeat the browser tour on GitHub Pages.

## Park sections and animal movement

1. Put the four crocodilian habitats first. Keep the numbered signs, arrows, visitor map and walking order in sync.
2. Plot the ten habitats on an illustrated plan. Fit each section to the viewport and support mouse, keyboard and touch navigation while the scene is paused.
3. Separate the saltwater and mugger bounds from the alligator trot and gharial slide. Measure stance, takeoff and landing. Check the cats’ paw timing and trunk motion and the larger herbivores’ foot contact during turns.
4. Tune both sharks’ stroke, glide and tail reversal against skeletal motion tests. Check that fish still evade predators and that hunts finish.
5. Exercise the whole route on the preview and public build. Check zoom, drag, touch input, all ten exhibits and the smaller custom collection.

## Connected park and expanded collection

1. Keep visitor movement in park coordinates. Use a shared route network for map paths, paving, collision limits, junctions, the location marker and the two aviary trails. Keep each habitat's animation in local metres.
2. Keep all animals active off screen. Draw nearby exhibits, warm each model before entry and start the sound mix on Continue. Vary light, weather and water across a simulated day. Keep the adjoining aquarium galleries sheltered.
3. Add the three bears, two walk-through aviaries and four giant snakes. Provide observation points for birds, species-specific snake feeding and field guide notes for each new stop.
4. Check turn clearance, gradual starts, paw loading, shark curvature, wake direction and rooted kelp. Exercise all 19 stops on desktop and phone layouts, then verify the published build and the example fork.

## Four aquariums and daily activity

1. Join four gallery windows along one continuous indoor walkway. Give the [bull shark](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/bull-shark/) a broad body and tidal channel. Give the [tiger shark](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/tiger-shark/) a tapered tail and striped flanks above a reef drop-off. Validate contact, swimming depth, camera clearance and repeated hunts.
2. Move both aviaries’ perches into shared tree crowns away from the path. Check for wing clearance during turns and in the approaches to the night roosts.
3. Rework the [bear profiles](https://www.nps.gov/glba/learn/nature/bear-identification.htm), paw placement and foraging posture. Give each snake a distinct environment, movement choices and a feeding camera that follows the strike.
4. Use daylight to influence choices such as [hippos leaving the water to graze](https://animals.sandiegozoo.org/animals/hippo) and [lions resting during the day](https://animals.sandiegozoo.org/animals/lion). Use recent destinations and individual movement history to discourage repetitive routes.
5. Test ten-minute observations and feeding interruptions. Walk the four-window gallery and verify all 21 stops in a browser before publishing.
