# Virtual Zoo · Saltwater

An interactive saltwater crocodile (*Crocodylus porosus*) habitat built with Three.js. Walk along the bank, swim in the pool, or request a fish from the keeper.

## Play

Open `dist/index.html` in a browser. All scripts are bundled locally. For static hosting, serve the `dist` directory directly. No build step is required.

| Action | Touch or mouse | Keyboard |
| --- | --- | --- |
| Walk, swim and turn | Drag the joystick | WASD or arrow keys |
| Orbit and zoom | Drag, pinch or scroll | |
| Cycle cameras | Camera button | C |
| Open jaws and snap | Hold and release Bite | Space |
| Call the keeper | Request feed | F |

The crocodile tracks the fish automatically. Steer to take over, then bite when the fish is within reach.

## Source

- `dist/animal.js` builds and animates the crocodile.
- `dist/world.js` creates the habitat, keeper, lighting and water.
- `dist/play.js` handles movement, cameras and feeding.
- `dist/cpu.js` provides a reduced-detail software renderer when WebGL is unavailable.
- `dist/three.js` is Three.js r160. Its MIT license is included in `dist/LICENSE.txt`.

Run `node tests/habitat.cjs` from the repository root with Node.js 20 or later to simulate movement and ten feeding cycles. This test uses a mock canvas and does not test graphics.
