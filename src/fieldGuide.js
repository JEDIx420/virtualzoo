// Each entry has a source for its natural history and a camera for observing
// the relevant feature on the in-game animal. Keep custom species independent.
const records = {
  crocodile: {
    title: 'Built for the estuary',
    notes: [
      'Salt glands in its tongue help this crocodile get rid of excess salt. That lets it move between fresh water and salty coastal channels.',
      'Its tail stores fat and drives the animal through the water. Watch the legs draw in as the tail starts to sweep from side to side.',
      'This is the largest living crocodilian. An adult male can grow longer than a family car.',
    ],
    view: 4,
    source: 'https://animals.sandiegozoo.org/animals/crocodilian',
  },
  tiger: {
    title: 'A coat that breaks the outline',
    notes: [
      'Vertical stripes break up the outline of a crouching tiger among grass and tree trunks. The cat uses that cover to get close before it springs.',
      'Every tiger has a different stripe pattern. In the wild a clear photograph of its flank can help identify an individual.',
      'Tigers are strong swimmers. They rest in streams and ponds in hot weather and sometimes wait there for prey.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/tiger',
  },
  lion: {
    title: 'A hunt with shifting roles',
    notes: [
      'A lioness on the wing can drive prey toward another waiting in the middle. Watch the pride from above to see their paths come together.',
      'Who gives chase can change from one hunt to the next. The prey and the lionesses present both influence which animal takes each role.',
      'Lionesses also raise cubs together. Even a yawn can travel through a resting pride as one lion after another joins in.',
    ],
    view: 4,
    source: 'https://animals.sandiegozoo.org/animals/lion',
  },
  elephant: {
    title: 'Two fingertips on a nose',
    notes: [
      'The African elephant has two finger-like tips on its trunk. Together they can pinch a small leaf or grip an armful of branches.',
      'The trunk combines the nose and upper lip. When an elephant drinks, it draws water up into the trunk and then pours it into its mouth.',
      'Deep rumbles can travel for kilometres. Elephants can stay in touch even when other members of the herd are out of sight.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/elephant',
  },
  hippo: {
    title: 'The art of staying submerged',
    notes: [
      'The ears, eyes and nostrils sit high on the head. A hippo can listen, look around and breathe while most of its body stays under water.',
      'Hippos push off the riverbed in long, slow bounds. Their feet touch down between glides.',
      'A sleeping hippo can surface to take a breath without waking up. After sunset it often leaves the water to graze.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/hippo',
  },
  shark: {
    title: 'A warm hunter in cool water',
    notes: [
      'An adult white shark can keep parts of its body as much as 15 °C warmer than the surrounding sea.',
      'Some white sharks travel from the California coast to a patch of open ocean halfway to Hawaii. Researchers call it the White Shark Café.',
      'Young white sharks eat schooling fish, skates and rays. As the sharks grow, many begin hunting seals and other marine mammals.',
    ],
    view: 1,
    source: 'https://www.montereybayaquarium.org/animals/animals-a-to-z/white-shark',
  },
  hammerhead: {
    title: 'Sensing prey beneath the sand',
    notes: [
      'Tiny pores across the broad head detect faint electrical signals. Even a stingray buried in sand can give away its position.',
      'The flattened head has a name of its own, the cephalofoil. Look from overhead to see how far apart the eyes sit.',
      'Look for the tall, curved first dorsal fin. Its shape helps distinguish a great hammerhead from other members of the family.',
    ],
    view: 4,
    source: 'https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/sphyrna-mokarran/',
  },
  gharial: {
    title: 'A snout made for fishing',
    notes: [
      'The long, narrow jaws carry rows of interlocking teeth. With a quick sideways strike, an adult gharial can catch a slippery fish.',
      'The knob on an adult male’s snout is the ghara, named after an Indian pot. It helps turn a breath through the nostrils into a loud buzz.',
      'Gharials spend most of their lives in large rivers. They come ashore on sandbanks to warm up and to lay eggs.',
    ],
    view: 2,
    source: 'https://nationalzoo.si.edu/animals/gharial',
  },
  mugger: {
    title: 'An engineer of the riverbank',
    notes: [
      'Muggers dig burrows in the banks of rivers and marshes. Underground shelter buffers them against both extreme heat and cold.',
      'The mugger has an unusually broad snout for a true crocodile. Compare its outline from above with the narrow jaws of the gharial.',
      'Even young muggers dig their own shelters. As the animals grow, they can tackle larger prey.',
    ],
    view: 4,
    source: 'https://animaldiversity.org/accounts/Crocodylus_palustris/',
  },
  alligator: {
    title: 'Eyes above the bayou',
    notes: [
      'Look at the rounded end of the snout. Upward-facing nostrils let the alligator breathe with barely any of its body above the water.',
      'An alligator can excavate a depression beside a waterway. This “gator hole” gives it shelter as temperatures drop.',
      'A muscular tail powers a sudden rush from the water. Small prey such as fish and frogs can disappear in a single swallow.',
    ],
    view: 2,
    source: 'https://nationalzoo.si.edu/animals/american-alligator',
  },
}

export function fieldRecord(h) {
  const entry = records[h.profile]
  if (h.notes) return { title: h.place, notes: h.notes, view: 2 }
  return (
    entry || {
      title: h.place,
      view: 2,
      notes: [
        'The keeper offers ' +
          h.food.map((item) => item.toLowerCase()).join(', ') +
          '. Watch how this animal moves as it approaches food.',
        'Use the close-up camera to study its head, then switch to the overhead view to follow its route.',
      ],
    }
  )
}
