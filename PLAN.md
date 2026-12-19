# Virtual Zoo • first release plan

The starting point at `4d01581` is a static Three.js scene. Its joystick, camera, jaw and keeper logic live in the same loop. The hand-built animal and the software fallback depend on globals from that scene. Preserve this playable version in `dist/` and its original test, and build the six-species version from the root entry point.

1. **Visitor route.** Build a continuous timber path, enclosure boundaries, signs, a first-person camera and drag or touch look. Provide a habitat selector for direct travel and a way to return to walking after playing.
2. **Environments.** Build the estuary, forest, savanna, elephant range and riverbank around a shared terrain and instanced foliage system. Vary ground, waterline, lighting and planting. Give the great white a separate deep tank with an underwater viewing window, moving light and schooling fish.
3. **Animals.** Use distributable textured models with a common animation interface. Drive locomotion, turning, rest and feeding from simulation time. Blend between land and water for the crocodile and hippo, and keep the shark moving. Record asset provenance.
4. **Interaction.** Extend the original keeper request, toss, automatic pursuit, manual steering and bite loop. Provide diet-specific food. The crocodile can stalk, lunge, snap and roll in water. Keep camera control and support keyboard, pointer and touch.
5. **Release.** Simulate repeated feed cycles, test the built site in a real browser at desktop and phone sizes, check asset loads and publish the build directory to GitHub Pages. Check the public URL and exercise the deployed application.
