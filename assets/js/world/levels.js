// The three ways to play the zombie apocalypse, and the weapons for each.
// Speeds are in m/s: Hadi walks at 4.2 and runs at 8.6.

export const LEVELS = {
  kids: {
    id: 'kids',
    name: 'Kids',
    note: 'A few slow, silly zombies. Frying pan and water balloons. Cars knock them flat.',
    zombies: 9, // up at once (phones get the second number)
    phone: 7,
    walk: [1.5, 2.4],
    runners: 0, // share that sprint
    run: [0, 0],
    brutes: 0, // share that are big, slow and hard to knock down
    spawn: [16, 30], // how far from Hadi they rise
    hearts: 3,
    biteGap: 1.3, // seconds between bites
    people: 6, // panicking people about
    turn: 6, // seconds a bitten person takes to get back up as one of them
    infect: 0, // how much a bite slows Hadi down
    cars: null, // null: cars are safe
    booms: 0, // distant explosions a minute
    wrecks: 0, // burning cars in the street
    weapons: ['fists', 'pan', 'balloon'],
  },
  men: {
    id: 'men',
    name: 'Men',
    note: 'A big horde with runners and brutes. They climb on cars and stall them. Bat, shotgun, grenades.',
    zombies: 22,
    phone: 14,
    walk: [2.2, 3.2],
    runners: 0.32,
    run: [5.2, 6.3],
    brutes: 0.07,
    spawn: [12, 26],
    hearts: 3,
    biteGap: 0.9,
    people: 9,
    turn: 2.6,
    infect: 0.35,
    // grab: they hang on to a car going slower than this; stall: this many stop it
    cars: { grab: 13, stall: 3, shake: 0.6, burn: false },
    booms: 4,
    wrecks: 2,
    weapons: ['bat', 'shotgun', 'grenade'],
  },
  legends: {
    id: 'legends',
    name: 'Legends',
    note: 'An endless sprinting horde. Two lives. Swarmed cars catch fire and blow up. Tesla gun, rockets, airstrikes.',
    zombies: 34,
    phone: 20,
    walk: [2.8, 3.6],
    runners: 0.5,
    run: [6.4, 7.7],
    brutes: 0.11,
    spawn: [10, 22],
    hearts: 2,
    biteGap: 0.7,
    people: 11,
    turn: 1.4,
    infect: 0.5,
    cars: { grab: 24, stall: 2, shake: 0.35, burn: true },
    booms: 9,
    wrecks: 4,
    weapons: ['tesla', 'rocket', 'airstrike'],
  },
};

// kind: melee (in front of him), throw (lobbed, lands on a spot), cone (a
// spread of shot), chain (lightning that jumps zombie to zombie), rocket
// (straight, explodes on what it hits), strike (called in from the sky).
// gap: seconds between uses; damage: a brute takes 3; radius: of the blast.
export const WEAPONS = {
  fists: { name: 'Fists', kind: 'melee', range: 2.5, arc: 0.25, gap: 0.45, damage: 1, words: ['BONK!', 'THWACK!', 'POW!', 'OOF!', 'BOINK!', 'WHAM!'] },
  pan: { name: 'Frying pan', kind: 'melee', range: 3.1, arc: -0.1, gap: 0.5, damage: 1, words: ['CLANG!', 'BONG!', 'DOINK!', 'PANG!'], sound: 'clang' },
  balloon: { name: 'Water balloons', kind: 'throw', range: 14, radius: 2.6, gap: 0.6, damage: 1, flight: 13, words: ['SPLOOSH!', 'SPLASH!', 'SPLOSH!'], effect: 'splash' },
  bat: { name: 'Baseball bat', kind: 'melee', range: 3.2, arc: 0, gap: 0.42, damage: 1, words: ['WHACK!', 'CRACK!', 'HOME RUN!', 'THOCK!'], sound: 'swing' },
  shotgun: { name: 'Shotgun', kind: 'cone', range: 13, arc: 0.86, gap: 0.8, damage: 2, max: 5, words: ['BLAM!', 'KA-BLAM!'], sound: 'shotgun' },
  grenade: { name: 'Grenades', kind: 'throw', range: 19, radius: 5.5, gap: 1.1, damage: 3, flight: 14, fuse: 0.9, words: ['KA-BOOM!', 'BOOM!'], effect: 'boom' },
  tesla: { name: 'Tesla gun', kind: 'chain', range: 17, hop: 7.5, chain: 6, gap: 0.3, damage: 3, words: ['ZZZAP!', 'KZZT!', 'BZZT!'], sound: 'zap' },
  rocket: { name: 'Rocket launcher', kind: 'rocket', range: 36, radius: 6.8, gap: 1.3, damage: 3, speed: 40, words: ['KA-BOOM!', 'KRAKOOM!'], effect: 'boom' },
  airstrike: { name: 'Airstrike', kind: 'strike', range: 32, radius: 6.5, gap: 9, damage: 3, blasts: 7, words: ['BOOM!', 'KABOOM!', 'BOOM!'], effect: 'boom' },
};

// What panicking people shout.
export const SCREAMS = [
  'AAAAAH!', 'RUN!', 'They’re everywhere!', 'Not my laptop!', 'Who invited them?!',
  'Call IT!', 'Save the backups!', 'Is this the stand-up?', 'My visa appointment!',
  'Hadi, do something!', 'Not before my coffee!', 'I just pushed to prod!', 'HELP!',
  'Every man for himself!', 'Mind the deploy!', 'I’m too senior for this!',
];
// …and when they've been bitten
export const BITTEN = ['It’s just a scratch…', 'I feel… agile…', 'Tell my manager…', 'Ow! Ow! OW!', 'Why me?!', 'So… hungry…'];
