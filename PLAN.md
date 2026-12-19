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
