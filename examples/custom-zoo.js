// Copy this file to zoo.config.js. Every resource below ships with the project.
export default {
  title: 'Forest to Reef',
  cover: { url: 'field-cover.webp', species: 'Bengal tiger', latin: 'Panthera tigris tigris' },
  exhibits: [
    {
      template: 'elephant',
      name: 'Bull elephant',
      play: 'elephant',
      latin: 'Loxodonta africana',
      place: 'River forest',
      food: ['Leaves', 'Apples'],
      // Replace this self-contained GLB, its clip names and the food attachment
      // with those from your own animal. Face +X, with +Y up and feet at y = 0.
      model: {
        src: 'animals/elephant.glb',
        scale: 1,
        rotation: [0, Math.PI / 2, 0],
        position: [0, 0, 0],
        clips: { idle: '01_Idle', walk: '02_Walk', run: '03_Run', bite: '05_Attack', eat: '04_Eating' },
        mouth: { bone: 'DEF-trunk_finger_up' },
        // Optional local rotations in radians. The elephant's source clips leave
        // the jaw open, so close it between bites and feeding animations.
        restPose: { 'DEF-jaw': [-0.655, 0, 0], 'DEF-lip_lower': [-0.13, 0, 0] },
      },
    },
    { template: 'tiger', place: 'Bamboo grove', live: false },
    'hammerhead',
  ],
}
