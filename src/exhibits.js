// Local coordinates in metres. Positive X runs along the path, -Z into each exhibit.
export const templates = [
  {
    id: 'crocodile',
    live: ['Live fish', 'Live chicken', 'Goat'],
    name: 'Saltwater crocodile',
    latin: 'Crocodylus porosus',
    place: 'Mangrove estuary',
    z: -5.25,
    height: 0.49,
    reach: 2.15,
    pace: 1.1,
    sprint: 3.9,
    wet: true,
    food: ['Fish', 'Chicken', 'Mutton'],
  },
  {
    id: 'tiger',
    live: ['Deer', 'Live chicken', 'Goat'],
    name: 'Bengal tiger',
    latin: 'Panthera tigris tigris',
    place: 'Bamboo forest',
    z: -4,
    height: 0.79,
    reach: 1.0,
    pace: 1.22,
    sprint: 4.7,
    food: ['Chicken', 'Mutton', 'Fish'],
  },
  {
    id: 'lion',
    live: ['Deer', 'Live chicken', 'Goat'],
    name: 'African lion',
    latin: 'Panthera leo',
    place: 'Golden savanna',
    z: -4.25,
    height: 0.86,
    reach: 1.0,
    pace: 1.16,
    sprint: 4.3,
    food: ['Mutton', 'Chicken'],
  },
  {
    id: 'elephant',
    name: 'African elephant',
    latin: 'Loxodonta africana',
    place: 'Acacia plains',
    z: -6.65,
    height: 1.62,
    reach: 2.37,
    pace: 1.25,
    sprint: 4,
    food: ['Melon', 'Leaves', 'Apples'],
  },
  {
    id: 'hippo',
    name: 'Hippopotamus',
    latin: 'Hippopotamus amphibius',
    place: 'River shallows',
    z: -5.3,
    height: 1.03,
    reach: 1.85,
    pace: 1.2,
    sprint: 3.1,
    wet: true,
    food: ['Grass', 'Melon', 'Apples'],
  },
  {
    id: 'shark',
    live: ['Live tuna'],
    name: 'Great white shark',
    latin: 'Carcharodon carcharias',
    place: 'Open ocean',
    z: -6.2,
    height: 0,
    reach: 2.3,
    pace: 2.15,
    sprint: 5.6,
    ocean: true,
    food: ['Tuna', 'Mackerel'],
  },
  {
    id: 'hammerhead',
    live: ['Live tuna'],
    name: 'Great hammerhead',
    latin: 'Sphyrna mokarran',
    place: 'Coral shelf',
    z: -6.55,
    height: 0,
    reach: 1.86,
    pace: 1.85,
    sprint: 4.75,
    ocean: true,
    reef: true,
    food: ['Mackerel', 'Tuna'],
  },
  {
    id: 'bullShark',
    slot: 5,
    play: 'bull shark',
    live: ['Live tuna'],
    name: 'Bull shark',
    latin: 'Carcharhinus leucas',
    place: 'Tidal estuary',
    z: -5.45,
    height: 0,
    reach: 1.8,
    pace: 1.86,
    sprint: 5.35,
    rigSize: 0.82,
    ocean: true,
    food: ['Mackerel', 'Tuna'],
  },
  {
    id: 'tigerShark',
    slot: 5,
    play: 'tiger shark',
    live: ['Live tuna'],
    name: 'Tiger shark',
    latin: 'Galeocerdo cuvier',
    place: 'Lagoon drop-off',
    z: -5.95,
    height: 0,
    reach: 2.11,
    pace: 1.74,
    sprint: 5.1,
    rigSize: 0.93,
    ocean: true,
    food: ['Tuna', 'Mackerel'],
  },
]

// Related species share the crocodilian controller and bank profile.
// The variant selects the shape of the animal, feeding and its environment.
const crocodilians = [
  {
    variant: 'gharial',
    name: 'Gharial',
    latin: 'Gavialis gangeticus',
    place: 'Sandbar river',
    reach: 2.39,
    height: 0.46,
    rigSize: 0.94,
    sprint: 4.3,
    food: ['Fish'],
    live: ['Live fish'],
  },
  {
    variant: 'mugger',
    name: 'Mugger crocodile',
    latin: 'Crocodylus palustris',
    place: 'Monsoon marsh',
    reach: 1.64,
    height: 0.4,
    rigSize: 0.81,
    pace: 1.02,
    sprint: 3.66,
    play: 'mugger',
  },
  {
    variant: 'alligator',
    name: 'American alligator',
    latin: 'Alligator mississippiensis',
    place: 'Cypress bayou',
    reach: 1.49,
    height: 0.37,
    rigSize: 0.75,
    pace: 0.96,
    sprint: 3.7,
  },
]
for (const traits of crocodilians) templates.push({ ...templates[0], ...traits })
// Specialized rigs use the same habitat contract and local units as the original collection.
const additions = [
  {
    id: 'grizzly',
    name: 'Grizzly bear',
    latin: 'Ursus arctos horribilis',
    place: 'Granite creek',
    height: 0.92,
    reach: 0.88,
    pace: 1.23,
    sprint: 4.32,
  },
  {
    id: 'brownBear',
    name: 'Eurasian brown bear',
    latin: 'Ursus arctos arctos',
    place: 'Pine ravine',
    height: 0.83,
    reach: 0.8,
    pace: 1.14,
    sprint: 4.23,
  },
  {
    id: 'blackBear',
    name: 'American black bear',
    latin: 'Ursus americanus',
    place: 'Cedar hollow',
    height: 0.72,
    reach: 0.68,
    pace: 1.3,
    sprint: 4.5,
  },
]
for (const h of additions)
  templates.push({ ...h, play: h.name.toLowerCase(), bear: true, slot: 1, z: -5.5, food: ['Fish', 'Apples'] })
for (const [id, name, latin, place] of [
  ['aviary', 'Tropical aviary', 'Macaws, toucans & more', 'Canopy walk'],
  ['vultures', 'Vulture heights', 'Condors & vultures', 'Cliffside aerie'],
  ['butterflies', 'Butterfly park', 'Morphos, monarchs & swallowtails', 'Nectar garden'],
])
  templates.push({
    id,
    name,
    latin,
    place,
    aviary: true,
    butterfly: id === 'butterflies',
    slot: 1,
    z: -4,
    height: 2,
    pace: 0,
    sprint: 0,
    reach: 1,
    food: [],
  })
for (const [id, name, latin, place] of [
  ['anaconda', 'Green anaconda', 'Eunectes murinus', 'Amazon backwater'],
  ['reticulated', 'Reticulated python', 'Malayopython reticulatus', 'Rainforest floor'],
  ['rockpython', 'Indian rock python', 'Python molurus', 'Deccan outcrop'],
  ['cobra', 'King cobra', 'Ophiophagus hannah', 'Monsoon grove'],
])
  templates.push({
    id,
    name,
    latin,
    place,
    snake: true,
    slot: 1,
    z: -5.65,
    height: 0,
    pace: 0,
    sprint: 0,
    reach: 1,
    food: id === 'cobra' ? ['Snake'] : ['Rabbit', 'Rat'],
    live: id === 'cobra' ? ['Live snake'] : ['Live rabbit', 'Live rat'],
  })
// The northern loops have longer runs, open feeding bays and a drinking pool.
for (const [id, name, latin, place, food, height, reach, pace, sprint] of [
  ['zebra', 'Plains zebra', 'Equus quagga', 'Striped plains', 'Grass', 1.35, 1.33, 1.52, 8.7],
  [
    'giraffe',
    'Reticulated giraffe',
    'Giraffa reticulata',
    'Acacia ridge',
    'Acacia leaves',
    2.84,
    1.96,
    1.58,
    7.2,
  ],
  ['stag', 'White-tailed deer', 'Odocoileus virginianus', 'Woodland glade', 'Leaves', 1.06, 1.1, 1.48, 8.2],
  ['panda', 'Giant panda', 'Ailuropoda melanoleuca', 'Bamboo valley', 'Bamboo', 0.72, 0.77, 1, 3.6],
  ['kangaroo', 'Red kangaroo', 'Osphranter rufus', 'Outback', 'Grass', 1, 0.73, 1.15, 7.8],
  ['camel', 'Dromedary camel', 'Camelus dromedarius', 'Desert oasis', 'Hay', 1.9, 1.6, 1.45, 6.6],
]) {
  templates.push({
    id,
    name,
    latin,
    place,
    height,
    reach,
    pace,
    sprint,
    grazer: true,
    slot: 3,
    z: id === 'giraffe' ? -9.35 : -6.85,
    food: [food],
  })
}
const templateName = (h) => h.variant ?? h.id

export function extent(h) {
  if (h.grazer) return { width: 72, depth: 60 }
  return h.ocean ? { width: 72, depth: 70 } : { width: 48, depth: 44 }
}

function check(value, message) {
  if (!value) throw new Error('zoo.config.js — ' + message)
}
function text(value, path) {
  check(typeof value === 'string' && value.trim(), path + ' must be nonempty text')
  return value.trim()
}
function localFile(value, path) {
  const url = text(value, path).replace(/^\.\//, '')
  check(
    !/[\\:?#%]/.test(url) &&
      !url.split('/').some((p) => !p || p === '.' || p === '..') &&
      !url.startsWith('public/'),
    path + ' must be a local path relative to public/'
  )
  return url
}
function vector(value, path) {
  check(
    Array.isArray(value) && value.length === 3 && value.every(Number.isFinite),
    path + ' must be [x, y, z]'
  )
  return value
}

function modelSpec(model, path) {
  const src = localFile(model?.src, path + '.src')
  check(/\.glb$/i.test(src), path + '.src must point to a .glb file')
  const {
    scale = 1,
    position = [0, 0, 0],
    rotation = [0, 0, 0],
    mouth = {},
    clips = {},
    restPose = {},
  } = model
  check(Number.isFinite(scale) && scale > 0, path + '.scale must be positive')
  check(
    mouth && typeof mouth === 'object' && !Array.isArray(mouth),
    path + '.mouth must specify a bone or offset'
  )
  if (mouth.bone !== undefined) text(mouth.bone, path + '.mouth.bone')
  if (mouth.offset !== undefined) vector(mouth.offset, path + '.mouth.offset')
  check(
    clips && typeof clips === 'object' && !Array.isArray(clips),
    path + '.clips must map actions to clip names'
  )
  check(
    restPose && typeof restPose === 'object' && !Array.isArray(restPose),
    path + '.restPose must map bone names to rotation offsets'
  )
  for (const [bone, offset] of Object.entries(restPose)) vector(offset, path + '.restPose.' + bone)
  for (const [action, name] of Object.entries(clips)) {
    check(
      ['idle', 'walk', 'run', 'swim', 'bite', 'eat'].includes(action),
      path + '.clips.' + action + ' is not a supported action'
    )
    text(name, path + '.clips.' + action)
  }
  return {
    src,
    scale,
    position: vector(position, path + '.position'),
    rotation: vector(rotation, path + '.rotation'),
    mouth,
    clips,
    restPose,
  }
}

function menu(options, available, path) {
  check(Array.isArray(options) && options.length, path + ' must have at least one choice')
  for (const item of options)
    check(available?.includes(item), path + ' has an unsupported choice "' + item + '"')
  return [...new Set(options)]
}

// The template id drives simulation, the slot selects the original landscape
// and camera defaults, and the key identifies this particular enclosure.
export function buildZoo(config) {
  const title = text(config?.title, 'title')
  const art = config.cover
  const cover = art && {
    url: localFile(art.url, 'cover.url'),
    species: text(art.species, 'cover.species'),
    latin: text(art.latin, 'cover.latin'),
  }
  check(
    Array.isArray(config.exhibits) && config.exhibits.length,
    'exhibits must contain at least one exhibit'
  )
  const habitats = [],
    keys = new Set()
  let left = -24
  for (const [i, entry] of config.exhibits.entries()) {
    const path = 'exhibits[' + i + ']'
    const spec = typeof entry === 'string' ? { template: entry } : entry
    if (spec?.enabled === false) continue
    const base = templates.find((t) => templateName(t) === spec?.template)
    check(
      base,
      path +
        ' has unknown template "' +
        spec?.template +
        '". Choose ' +
        templates.map(templateName).join(', ')
    )
    const slot = base.slot ?? templates.findIndex((t) => t.id === base.id)
    const h = { ...base, slot }
    let key = templateName(base)
    if (spec.key !== undefined) key = text(spec.key, path + '.key')
    else for (let n = 2; keys.has(key); n++) key = templateName(base) + '-' + n
    check(!keys.has(key), path + ' has duplicate key "' + key + '"')
    keys.add(key)
    h.key = key
    for (const field of ['name', 'latin', 'place']) {
      if (spec[field] !== undefined) h[field] = text(spec[field], path + '.' + field)
    }
    h.play = text(spec.play ?? (spec.name ? h.name : (base.play ?? templateName(base))), path + '.play')
    for (const field of ['height', 'reach', 'pace', 'sprint']) {
      if (spec[field] === undefined) continue
      const value = spec[field]
      check(
        Number.isFinite(value) && (field === 'height' ? value >= 0 : value > 0),
        path + '.' + field + ' is out of range'
      )
      h[field] = value
    }
    check(h.sprint >= h.pace, path + '.sprint must be at least pace')
    if (spec.model !== undefined) {
      check(!h.snake && !h.aviary, path + ' needs a walking or swimming template to use a custom GLB')
      h.model = modelSpec(spec.model, path + '.model')
    }
    const native = h.latin === base.latin
    h.voice = native ? templateName(base) : null
    h.profile = native ? templateName(base) : null
    h.mapArt =
      spec.mapArt === undefined
        ? 'map/' + (h.profile || 'grove') + '.webp'
        : localFile(spec.mapArt, path + '.mapArt')
    if (spec.notes !== undefined) {
      check(Array.isArray(spec.notes) && spec.notes.length > 0, path + '.notes should be a list of facts')
      h.notes = spec.notes.map((note) => text(note, path + '.notes'))
    }
    h.food = base.aviary ? [] : menu(spec.food ?? base.food, base.food, path + '.food')
    // Imported clips have no automatic knowledge of the template's prey
    // skeleton. Allow explicit opt-in after checking jaw alignment.
    const live = spec.live ?? (h.model ? false : base.live)
    if (live === false) delete h.live
    else if (live !== undefined) h.live = menu(live, base.live, path + '.live')
    h.x = left + extent(h).width / 2
    left += extent(h).width
    habitats.push(h)
  }
  check(habitats.length, 'enable at least one exhibit')
  const trail = { left: -23.35, right: left - 0.65, near: 0.93, far: 5.3 }
  function nearest(x) {
    let i = 0
    while (i < habitats.length - 1 && x > habitats[i].x + extent(habitats[i]).width / 2) i++
    return i
  }
  return { title, cover, habitats, trail, nearest }
}

// Reference collection for regression tests, independent of a fork's roster.
export const standardZoo = buildZoo({
  title: 'Virtual Zoo',
  exhibits: [
    'crocodile',
    'gharial',
    'mugger',
    'alligator',
    'tiger',
    'lion',
    'elephant',
    'hippo',
    'shark',
    'hammerhead',
  ],
})
