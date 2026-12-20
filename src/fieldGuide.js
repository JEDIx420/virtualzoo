// Headings and notes follow the same page order. Keep custom species independent.
const records = {
  crocodile: {
    headings: ['Built for the estuary', 'A tail with two jobs', 'Longer than a car'],
    notes: [
      'Salt glands in its tongue help this crocodile get rid of excess salt. That lets it move between fresh water and salty coastal channels.',
      'Its tail stores fat and drives the animal through the water. Watch the legs draw in as the tail starts to sweep from side to side.',
      'This is the largest living crocodilian. An adult male can grow longer than a family car.',
    ],
    view: 4,
    source: 'https://animals.sandiegozoo.org/animals/crocodilian',
  },
  tiger: {
    headings: ['Hidden in the grass', 'Whose stripes are these?', 'A swim in the heat'],
    notes: [
      'Vertical stripes break up the outline of a crouching tiger among grass and tree trunks. The cat uses that cover to get close before it springs.',
      'Every tiger has a different stripe pattern. In the wild a clear photograph of its flank can help identify an individual.',
      'Tigers are strong swimmers. They rest in streams and ponds in hot weather and sometimes wait there for prey.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/tiger',
  },
  lion: {
    headings: ['A lioness lies in wait', 'Who gives chase?', 'A yawn goes round the pride'],
    notes: [
      'A lioness on the wing can drive prey toward another waiting in the middle. Watch the pride from above to see their paths come together.',
      'Who gives chase can change from one hunt to the next. The prey and the lionesses present both influence which animal takes each role.',
      'Lionesses also raise cubs together. Even a yawn can travel through a resting pride as one lion after another joins in.',
    ],
    view: 4,
    source: 'https://animals.sandiegozoo.org/animals/lion',
  },
  elephant: {
    headings: ['Two fingertips on a nose', 'How elephants drink', 'A rumble from afar'],
    notes: [
      'The African elephant has two finger-like tips on its trunk. Together they can pinch a small leaf or grip an armful of branches.',
      'The trunk combines the nose and upper lip. When an elephant drinks, it draws water up into the trunk and then pours it into its mouth.',
      'Deep rumbles can travel for kilometres. Elephants can stay in touch even when other members of the herd are out of sight.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/elephant',
  },
  hippo: {
    headings: ['Just above the waterline', 'Bounding along the riverbed', 'A breath without waking'],
    notes: [
      'The ears, eyes and nostrils sit high on the head. A hippo can listen, look around and breathe while most of its body stays under water.',
      'Hippos push off the riverbed in long, slow bounds. Their feet touch down between glides.',
      'A sleeping hippo can surface to take a breath without waking up. After sunset it often leaves the water to graze.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/hippo',
  },
  shark: {
    headings: ['A warm hunter in cool water', 'The White Shark Café', 'From fish to seals'],
    notes: [
      'An adult white shark can keep parts of its body as much as 15 °C warmer than the surrounding sea.',
      'Some white sharks travel from the California coast to a patch of open ocean halfway to Hawaii. Researchers call it the White Shark Café.',
      'Young white sharks eat schooling fish, skates and rays. As the sharks grow, many begin hunting seals and other marine mammals.',
    ],
    view: 1,
    source: 'https://www.montereybayaquarium.org/animals/animals-a-to-z/white-shark',
  },
  hammerhead: {
    headings: ['Sensing prey beneath the sand', 'Eyes set far apart', 'The curve of the fin'],
    notes: [
      'Tiny pores across the broad head detect faint electrical signals. Even a stingray buried in sand can give away its position.',
      'The flattened head has a name of its own, the cephalofoil. Look from overhead to see how far apart the eyes sit.',
      'Look for the tall, curved first dorsal fin. Its shape helps distinguish a great hammerhead from other members of the family.',
    ],
    view: 4,
    source: 'https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/sphyrna-mokarran/',
  },
  bullShark: {
    headings: ['Spot the rounded snout', 'From the surf to the river', 'Teeth that grip and cut'],
    notes: [
      'Watch the outline as the shark turns. A short, rounded snout and a deep body give the bull shark its stocky profile.',
      'Bull sharks can cross from salt water into fresh water. Some travel thousands of kilometres up the Amazon.',
      'The two jaws have different tools. Narrow lower teeth hold prey while broad, serrated upper teeth cut.',
    ],
    view: 2,
    source: 'https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/bull-shark/',
  },
  tigerShark: {
    headings: ['Stripes that fade with age', 'Trace the tapering tail', 'A night hunt near shore'],
    notes: [
      'Look along the flanks behind the dorsal fin. Young tiger sharks have dark blotches that form bars as they grow. The markings fade in older sharks.',
      'Follow the outline from head to tail. The broad head and shoulders taper into a slender tail with a long upper lobe.',
      'A tiger shark often hunts alone at night, moving closer to shore and toward the surface in search of a meal.',
    ],
    view: 1,
    source: 'https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/tiger-shark/',
  },
  gharial: {
    headings: ['A snout made for fishing', 'A buzz from the snout', 'Sun and sandbanks'],
    notes: [
      'The long, narrow jaws carry rows of interlocking teeth. With a quick sideways strike, an adult gharial can catch a slippery fish.',
      'The knob on an adult male’s snout is the ghara, named after an Indian pot. It helps turn a breath through the nostrils into a loud buzz.',
      'Gharials spend most of their lives in large rivers. They come ashore on sandbanks to warm up and to lay eggs.',
    ],
    view: 2,
    source: 'https://nationalzoo.si.edu/animals/gharial',
  },
  mugger: {
    headings: ['A burrow in the riverbank', 'How wide is that snout?', 'Young diggers'],
    notes: [
      'Muggers dig burrows in the banks of rivers and marshes. Underground shelter buffers them against both extreme heat and cold.',
      'The mugger has an unusually broad snout for a true crocodile. Compare its outline from above with the narrow jaws of the gharial.',
      'Even young muggers dig their own shelters. As the animals grow, they can tackle larger prey.',
    ],
    view: 4,
    source: 'https://animaldiversity.org/accounts/Crocodylus_palustris/',
  },
  alligator: {
    headings: ['A nose above the bayou', 'Inside a gator hole', 'A rush from the water'],
    notes: [
      'Look at the rounded end of the snout. Upward-facing nostrils let the alligator breathe with barely any of its body above the water.',
      'An alligator can excavate a depression beside a waterway. This “gator hole” gives it shelter as temperatures drop.',
      'A muscular tail powers a sudden rush from the water. Small prey such as fish and frogs can disappear in a single swallow.',
    ],
    view: 2,
    source: 'https://nationalzoo.si.edu/animals/american-alligator',
  },
  grizzly: {
    headings: ['Shoulders built for digging', 'What makes a grizzly?', 'Pine seeds before winter'],
    notes: [
      'Look for the hump just behind the neck. Powerful shoulder muscles and long claws help a grizzly dig up roots and bulbs.',
      'Grizzlies belong to the brown bear species. In North America the name usually refers to bears that live inland.',
      'In autumn, Yellowstone grizzlies seek out the seeds of whitebark pines. The bears need to store enough fat to see them through winter.',
    ],
    view: 2,
    source: 'https://www.nps.gov/subjects/bears/brown-bears.htm',
  },
  brownBear: {
    headings: ['A winter under the roots', 'Ten beats a minute', 'Watch the front paws'],
    notes: [
      'A brown bear can dig a winter den under tree roots or into the side of a hill. A cave or a hollow tree can work just as well.',
      'Inside the den its heartbeat can slow to about ten beats a minute. Some bears spend as long as six months there.',
      'Watch the front paws as the bear walks. Like many bears, brown bears often turn their toes slightly inward.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/brown-bear',
  },
  blackBear: {
    headings: ['Claws that grip the bark', 'Can a black bear be white?', 'Berries or salmon?'],
    notes: [
      'How would you recognise a cinnamon-coloured black bear? Look at the paws. The curved claws give the bear a grip on tree bark as it climbs.',
      'Some American black bears have blond, blue-grey or even white coats. All belong to the same species.',
      'In the Great Smoky Mountains, nuts and berries make up most of the menu. In Alaska’s Glacier Bay a bear may spend autumn catching salmon.',
    ],
    view: 2,
    source: 'https://www.nps.gov/subjects/bears/black-bears.htm',
  },
  aviary: {
    headings: ['A call through the canopy', 'How a macaw cracks a nut', 'Wings that act as brakes'],
    notes: [
      'Listen for the loud calls of the macaws. A screech can help a bird keep in touch with its flock through dense leaves, even during play.',
      'Find the blue-and-gold macaw and look at its feet. A macaw can grip a nut in one foot and use its curved bill to crack the shell.',
      'A flock may fly 24 kilometres in a day to find ripe fruit. On the way back, a macaw lowers its feet and tail and brakes with its wings to land.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/macaw',
  },
  vultures: {
    headings: ['Spot the male condor', 'Riding the rising air', 'Hisses and clicks'],
    notes: [
      'Find the Andean condor with a white collar and a fleshy comb above its bill. The comb tells you this bird is male.',
      'Watch the long feathers spread at the wingtips. They help the condor steer as it rides columns of rising warm air called thermals.',
      'Listen for a hiss or a click. The condor lacks a syrinx, the organ that most birds use to sing.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/andean-condor',
  },
  butterflies: {
    headings: ['A taste with every step', 'Wings like mosaics', 'A pause among the petals'],
    notes: [
      'Watch a butterfly touch down on a flower. Its feet taste the surface, and a long drinking tube called a proboscis lets it sip the nectar.',
      'A butterfly wing is nearly transparent underneath thousands of tiny scales. Those scales form the patterns you see as the wings open.',
      'Look for pairs of wings folded upright like the pages of a closed book. Many butterflies rest this way, while most moths spread their wings flat.',
    ],
    view: 5,
    source: 'https://animals.sandiegozoo.org/animals/butterfly-moth-and-skipper',
  },
  anaconda: {
    headings: ['An ambush at water level', 'The world’s heaviest snake', 'Swallowing prey whole'],
    notes: [
      'Look at the top of the head. The eyes and nostrils sit high enough for the anaconda to see and breathe with the rest of its body underwater.',
      'The green anaconda is the world’s heaviest snake. Water supports its bulk and hides it from animals coming to the bank to drink.',
      'An anaconda wraps its coils around prey. Stretchy ligaments between the jaw bones let it swallow a large meal whole.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/anaconda',
  },
  reticulated: {
    headings: ['Diamonds in the undergrowth', 'Waiting for prey', 'A tooth for hatching'],
    notes: [
      'Follow the dark lines along the python’s back. They cross in a series of X shapes, forming a net of diamonds.',
      'In the wetlands of Southeast Asia, the python can wait in water or under brush until prey comes within striking distance.',
      'A hatchling has a special tool on its upper lip. This tiny egg tooth cuts through the shell from the inside.',
    ],
    view: 2,
    source: 'https://animaldiversity.org/accounts/Python_reticulatus/',
  },
  rockpython: {
    headings: ['A shiver that warms the eggs', 'Guarding the clutch', 'Patches or diamonds?'],
    notes: [
      'A female Indian rock python curls around her eggs. By shivering in short bursts she generates just enough heat to warm the clutch.',
      'The mother rarely leaves her eggs while they develop. After hatching, the young snakes soon fend for themselves.',
      'Look for rectangular brown patches on a pale background. Compare them with the diamonds on the reticulated python next door.',
    ],
    view: 2,
    source: 'https://animaldiversity.org/accounts/Python_molurus/',
  },
  zebra: {
    headings: ['A striped signature', 'Clipping the grass', 'Family in the crowd'],
    notes: [
      'Trace a stripe from the mane down the neck. Its twists and forks form a pattern unique to that zebra. Researchers can recognise individuals from photos.',
      'A zebra uses its front teeth to snip the tips off grass blades. It can spend hours moving across the plain, grazing a little with each step.',
      'Even when hundreds of zebras travel together, small families stay close. Two zebras standing head to tail may be grooming each other with their teeth.',
    ],
    view: 1,
    source: 'https://animals.sandiegozoo.org/animals/zebra',
  },
  giraffe: {
    headings: ['Reaching past thorns', 'Seven very long bones', 'A net of pale lines'],
    notes: [
      'A giraffe can curl its tongue around thorny acacia twigs. The tongue reaches about 46 cm, and flexible lips help it pluck leaves between the thorns.',
      'Try counting the bones in that long neck. A giraffe has seven neck vertebrae, just as you do. A single one can measure more than 25 cm.',
      'A fine web of pale lines outlines the dark patches on this giraffe. That net-like pattern gives the reticulated giraffe its name.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/giraffe',
  },
  stag: {
    headings: ['A new crown each year', 'A flash of white', 'A winter coat'],
    notes: [
      'A male white-tailed deer, called a buck, sheds his antlers every year. A layer of soft skin called velvet covers the next pair as they grow.',
      'Look under the tail for a patch of white. A startled deer raises its tail as it bounds away, flashing a bright flag through the trees.',
      'A buck’s summer coat is often reddish brown. In winter it takes on a greyer shade, but the chin, belly and underside of the tail stay white.',
    ],
    view: 2,
    source: 'https://mdc.mo.gov/discover-nature/field-guide/white-tailed-deer',
  },
  panda: {
    headings: ['A thumb at the wrist', 'A long lunch', 'Messages on trees'],
    notes: [
      'An enlarged wrist bone works like an extra thumb. The panda presses a bamboo stem against it to keep a grip while peeling the tough outer layer.',
      'Giant pandas spend at least half the day eating bamboo. Strong cheek muscles and broad back teeth help crush the tough stalks.',
      'Pandas often travel alone. A waxy scent mark on a tree can leave a message for the next panda that passes.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/giant-panda',
  },
  kangaroo: {
    headings: ['A tail to lean on', 'A cooler hour', 'Going the distance'],
    notes: [
      'Watch the tail when a kangaroo slows to graze. It braces on the ground and helps support the body as the hind feet swing forward together.',
      'On hot days red kangaroos rest in the shade. Look for more movement around dawn and dusk, when the outback is cooler.',
      'A red kangaroo can cover up to nine metres in a single hop. Long, muscular back legs launch this giant marsupial across open plains.',
    ],
    view: 1,
    source:
      'https://www.taronga.org.au/siteassets/learn/animal-fact-files/redkangaroo_set2_factfile_tarongazoogtt.pdf',
  },
  camel: {
    headings: ['What’s in the hump?', 'A wider footprint', 'Keeping out the sand'],
    notes: [
      'The dromedary’s single hump stores fat. When food runs short the camel draws on this energy reserve, and the hump can lean to one side.',
      'Watch where the camel puts its weight. Each broad foot spreads as it touches down, helping the animal stay on top of loose sand.',
      'Two rows of long eyelashes help shield a camel’s eyes from blowing sand. It can even close its nostrils in a dust storm.',
    ],
    view: 2,
    source: 'https://animals.sandiegozoo.org/animals/camel',
  },
  cobra: {
    headings: ['The ribs behind the hood', 'A snake that eats snakes', 'A nest of warm leaves'],
    notes: [
      'When a king cobra feels threatened, it spreads the ribs in its neck to form a hood. It can also rise with the hood folded to see over tall grass.',
      'What does a king cobra hunt? Other snakes are on the menu, including other cobras.',
      'A female piles leaves and twigs into a nest. As the leaves decay, they release heat that helps her eggs develop while she stands guard.',
    ],
    view: 2,
    source: 'https://nationalzoo.si.edu/animals/king-cobra',
  },
}

export function fieldRecord(h) {
  const entry = records[h.profile]
  if (h.notes) return { title: h.place, headings: h.notes.map(() => h.place), notes: h.notes, view: 2 }
  if (entry) return { ...entry, title: entry.headings[0] }
  return {
    title: h.place,
    headings: [h.place, 'A closer look'],
    view: 2,
    notes: [
      'The keeper offers ' +
        h.food.map((item) => item.toLowerCase()).join(', ') +
        '. Watch how this animal moves as it approaches food.',
      'Use the close-up camera to study its head, then switch to the overhead view to follow its route.',
    ],
  }
}
