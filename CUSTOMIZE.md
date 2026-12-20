# Build your own zoo

Fork [Virtual Zoo](https://github.com/JEDIx420/virtualzoo) on GitHub. Install Node.js 24, then replace `YOUR-USERNAME` with your GitHub username and run these commands.

```sh
git clone https://github.com/YOUR-USERNAME/virtualzoo.git
cd virtualzoo
npm ci
npm run dev
```

Open the local address printed by Vite. Edit [zoo.config.js](zoo.config.js) to change the zoo name, loading portrait and trail. The optional `chai` field is a Buy Me a chai username. Replace it with yours or remove the field to hide the support link.

## Try a three-stop trail

To start with a working example, run `cp examples/custom-zoo.js zoo.config.js` in a second terminal from the project folder. This replaces your current configuration. The [example](examples/custom-zoo.js) uses the bundled elephant as a custom animated model, followed by a tiger and a hammerhead.

For a smaller starting point, paste this into `zoo.config.js`.

```js
export default {
  title: 'River Walk',
  exhibits: [
    'gharial',
    {
      template: 'alligator',
      key: 'south-bayou',
      name: 'Bayou alligator',
      place: 'Cypress bend',
      play: 'alligator',
      food: ['Fish', 'Chicken'],
      live: false,
      notes: [
        'Look for the second alligator near the waterline.',
        'Switch to the overhead camera to follow the wake.',
      ],
    },
  ],
}
```

The order of `exhibits` sets the arrow-key order, exhibit numbers and section order. Repeat a template for a separate enclosure. Keys are generated automatically or you can supply a unique `key`. Set `enabled: false` to hide a stop. Keep at least one enabled.

The ticket opens a drawing of the park. [Entrance controls](src/entrance.js) use the same sections and habitat indices as the in-game map. If you change the layout, replace [the painting](public/entry-map.webp) and set the landscape and portrait pin coordinates in that file. A single-stop zoo opens directly.

The map groups exhibits by section in order of first appearance. A section with more than four stops continues on another page. The illustrated routes show the stops with spacing adjusted for readability.

The complete 28-template collection keeps each species at its physical site even if you reorder the list. A subset or repeated template gets a generated walking loop. To change the park layout, edit the sites and curves in [src/trails.js](src/trails.js) and direction labels in [src/boardwalk.js](src/boardwalk.js). Coordinates are metres east and south from the anaconda window. Each viewing window faces south.

- `name`, `latin` and `place` label the animal, scientific name and habitat. `play` sets the word or phrase after “Play as”.
- `notes` replaces the field guide entry with a nonempty array of short strings. When adding a different species, change `latin` to disable the template’s facts and recorded calls.
- The map and field guide share illustrations. They live in [public/map/](public/map/) under their template names. Changing `latin` selects `grove.webp` as a fallback for a new species. To supply your own illustration, save it as `public/map/my-animal.webp` and add `mapArt: 'map/my-animal.webp'` to the exhibit. Leave the name out of the image so the map can size the text for phones.
- [The mobile asset builder](scripts/mobile-assets.mjs) creates smaller textures for the bundled GLBs and environment maps in development and production. A custom model keeps its original URL, so size its textures for phones before adding it.
- To add a portrait, place an image in `public/` and set `cover` alongside `title`. The three fields are `url`, `species` and `latin`. Paths start inside `public/`, as in `url: 'field-cover.webp'`.

## Pick a template and menu

Each template supplies its habitat, movement, hunting or feeding behaviour and menu. Use the exact spelling below. Omit `food` to keep the full menu or supply a nonempty array of choices from that row. Use `live: false` to disable live prey or pick a supported subset such as `live: ['Live fish']`.

| Template | Animal | Food | Live prey |
| --- | --- | --- | --- |
| `crocodile` | Saltwater crocodile | Fish, Chicken, Mutton | Live fish, Live chicken, Goat |
| `tiger` | Bengal tiger | Chicken, Mutton, Fish | Deer, Live chicken, Goat |
| `lion` | African lion | Mutton, Chicken | Deer, Live chicken, Goat |
| `elephant` | African elephant | Melon, Leaves, Apples | None |
| `hippo` | Hippopotamus | Grass, Melon, Apples | None |
| `shark` | Great white shark | Tuna, Mackerel | Live tuna |
| `hammerhead` | Great hammerhead | Mackerel, Tuna | Live tuna |
| `bullShark` | Bull shark | Mackerel, Tuna | Live tuna |
| `tigerShark` | Tiger shark | Tuna, Mackerel | Live tuna |
| `gharial` | Gharial | Fish | Live fish |
| `mugger` | Mugger crocodile | Fish, Chicken, Mutton | Live fish, Live chicken, Goat |
| `alligator` | American alligator | Fish, Chicken, Mutton | Live fish, Live chicken, Goat |
| `grizzly`, `brownBear`, `blackBear` | Grizzly, Eurasian brown, American black bear | Fish, Apples | None |
| `aviary`, `vultures` | Tropical aviary, Vulture heights | None | None |
| `anaconda`, `reticulated`, `rockpython` | Green anaconda, reticulated python, Indian rock python | Rabbit, Rat | Live rabbit, Live rat |
| `cobra` | King cobra | Snake | Live snake |
| `butterflies` | Butterfly park | None | None |
| `zebra` | Plains zebra | Grass | None |
| `giraffe` | Reticulated giraffe | Acacia leaves | None |
| `stag` | White-tailed deer | Leaves | None |
| `panda` | Giant panda | Bamboo | None |
| `kangaroo` | Red kangaroo | Grass | None |
| `camel` | Dromedary camel | Hay | None |

Each exhibit has its own ration. [Feeding](src/feeding.js) defines portion sizes and digestion time in seconds of active play. The first live option is the keyboard shortcut for H.

The aviaries and butterfly park use observation points and the snakes use custom feeding rigs. For GLB imports use a walking or swimming template.

## Bring your own animated animal

Choose a template that moves and feeds like your animal. An imported model gives you **one animal per enclosure**. It uses its own animation clips without the built-in group behaviour or foot placement by inverse kinematics. New movement types and diets require changes to the simulation.

1. Export a self-contained glTF 2.0 binary with embedded textures and **in-place** animations. The game moves the animal along its route. Save it as `public/animals/my-animal.glb`.
2. Start with the `model` object in the [elephant example](examples/custom-zoo.js). Change `model.src` to `'animals/my-animal.glb'` and replace the elephant’s clip and bone names with yours.
3. Use `model.scale`, `model.rotation` and `model.position` to face +X with +Y up and feet at ground level. Positions are in metres and rotations are in radians, both in XYZ order.
4. Map `model.clips` roles to exact clip names. Supported roles are `idle`, `walk`, `run`, `swim`, `bite` and `eat`. A clip named for its role is detected automatically. A model without clips moves in a fixed pose.
5. Set `model.mouth.bone` to an animated node and fine-tune `model.mouth.offset` in that node’s local coordinates. Without a bone, the offset is relative to the animal. Optional `model.restPose` maps node names to XYZ rotation offsets between bites and meals.
6. On the exhibit itself, tune `height` and `reach` in metres, then `pace` and `sprint` in metres per second. Keep `sprint` at least as fast as `pace`. **Live prey is off by default for imports.** Check mouth alignment with regular food before opting in.

## Test and publish

```sh
npm test
npm run build
npm run preview
```

The regression tests use the reference collection and example configurations. The build checks your active roster, local files, clip names and attachment nodes. If a clip name is wrong, the error lists the available names.

With preview running on port 4173 and Chrome installed, run `npm run test:tour` in another terminal. The browser tour runs the full behaviour checks for the original roster and checks the configured map, models, controls and menus for a custom roster. Set `ZOO_URL` to test another preview URL.

To publish your fork, enable workflows in **Actions** and select **GitHub Actions** under [Settings → Pages → Source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site). Push your changes to `main` or run **Publish Virtual Zoo** from **Actions**. The [workflow](.github/workflows/pages.yml) tests and builds the zoo, then publishes `build/`.

The project code uses the [MIT license](LICENSE). Third-party models, textures and audio have separate terms in [public/credits.txt](public/credits.txt). Keep the applicable credits and add license and attribution details for any assets you distribute.
