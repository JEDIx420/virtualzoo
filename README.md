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
| Change animal camera | C | Camera button |
| Bite or reach | Hold and release Space | Hold and release Bite or Reach |
| Feed | F for the first option | Feed or Request feed, then choose food |
| Open controls | ? | Question mark |

When you call the keeper, the animal automatically pursues the food. Steer to take over. If you stop steering, automatic pursuit resumes after six seconds. The crocodile stalks fish and mutton, chases chicken, snaps, and rolls when it catches food in deep enough water. Ambient sound starts muted.

## Run locally

Use Node.js 24 and a WebGL 2 browser. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Run `npm test` for deterministic movement and feeding tests. To exercise the rendered app, run `npm run build`, start `npm run preview` and run `npm run test:tour` in another terminal with Chrome installed. The browser test checks the crocodile hunt and roll, walking in both directions, all six GLB loads, the map, playable modes and touch feeding. Set `ZOO_URL` to run it against another deployment.

## Implementation

- [First release plan](PLAN.md)
- [Simulation](src/simulation.js) contains the route, per-species parameters, terrain, patrols, movement and feeding.
- [Main loop](src/main.js) connects the visitor camera, animal cameras and simulation to Three.js.
- [Environment](src/environment.js) and [water](src/water.js) create the habitats, boardwalk, reflections and deep tank.
- [Aquatic animals](src/aquatics.js), [cats](src/cats.js) and [megafauna](src/megafauna.js) drive the individual rigs. The elephant uses authored clips. The other animals use procedural bone animation. Shoreline contacts, jaws and gaits are approximations. The saltwater crocodile uses an adapted generic crocodile mesh.
- [Credits and licenses](public/credits.txt) cover the local models, textures, panoramas, fonts and libraries.

The [Pages workflow](.github/workflows/pages.yml) tests and builds pushes to main, then publishes only `build/`. The original standalone crocodile prototype remains in `dist/`. Open its index file locally or run `node tests/habitat.cjs` to check its original simulation.
