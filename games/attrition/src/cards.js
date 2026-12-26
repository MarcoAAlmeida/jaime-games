// The unit cards: every number the rules play with, in real units, in one
// table (see "Slice 5, decided" in the concept). The values are tentative
// and tuned by playing: changing one is all a tweak needs, and it bumps
// RULES_VERSION (src/rules.js), since a match must keep the rules it began
// with. The dossiers show these cards as they are (src/dossiers.js).
// No Babylon and no DOM: the rules, the AI worker and the match room read them.
//
// Units: metres (m), seconds (s), km/h, minutes, rounds, hits, chances 0..1.

export const ROUND = {
  minutes: 3, // game time a round stands for: drones fly and batteries drive this long in a resolve
  max: 60, // rounds: a match still going after this many ends in a stalemate (3 hours of game time)
}
export const roundSeconds = () => ROUND.minutes * 60
export const kmh = v => v / 3.6 // km/h to m/s

/** The board: a hex grid over the whole map, pointy side up, 40 across a 10 km map (src/hex.js). */
export const BOARD = {
  tile: 256, // m across a hex's flats, east to west
  rock: { slope: 0.12, height: 0.82 }, // a hex is rock where the ground is steeper than this (rise over run), or higher than this share of the map's height range
  // The ground is terraced: each hex is flat at one height (m), what the rules and the screen both use (src/terrain.js).
  terrace: {
    sand: 8, // m between sand levels
    levels: [0.4, 0.65, 0.83, 0.94], // shares of the sand hexes below each step up (from the map's own heights, so the map keeps its shape): 5 levels
    rock: [44, 76], // m: a rock hex's two cliff heights (the higher where the map rises highest)
    bed: -6, // m: the dry riverbed, a step below the lowest sand
    front: 1300, // m each side of the map's centre line where the ground is flat (level 0, sand), for the trenches
  },
}

export const CARDS = {
  battery: {
    name: 'Battery',
    footprint: { w: 60, d: 60, h: 22 }, // m
    muzzle: 245, // m/s at full charge: about 6 km on flat ground
    shots: 1, // a round
    speed: { sand: 15, rock: 5 }, // km/h over the ground under it (no roads yet)
    firesWhileMoving: false, // it doesn't fire in a round it moves
    margin: 50, // m it keeps inside its own sector when it moves
  },
  drone: {
    name: 'Surveillance drone',
    speed: 40, // km/h: a lap of a segment's loop (about 8.2 km) in about 4 rounds
    inset: 680, // m: its loop is a square this far inside the segment's edges, so the sensor reaches the corners and the middle
    altitude: 300, // m above the ground, for drawing
    sensor: 1200, // m: hexes this close to it are uncovered, and what stands there seen
    hits: 3, // it takes this many
    follow: { close: 400, clear: 1150, search: 900, rounds: 3 }, // m: on FOLLOW it circles the primary this near, a barracks from `clear` (out of its reach), and a battery gone from sight at `search` around its last sighting, for this many rounds
    replace: 1, // rounds after a drone is lost, the next is ready at the base
  },
  base: {
    name: 'Drone base',
    footprint: { w: 90, d: 90, h: 18 },
    perSide: 1,
    respawn: { first: 1, more: 1 }, // destroyed, it reappears in another of your segments this many rounds later, and this many more each time after
  },
  barracks: {
    name: 'Barracks',
    footprint: { w: 160, d: 100, h: 40 },
    antiDrone: { radius: 1000, kill: 100 }, // m: one roll a round per enemy drone this close; certain within `kill` (destroyed outright), falling to nothing at `radius`
    fromFront: 2400, // m: it stands at most this far from the front line (the map's centre; your sector's front edge is 1.7 km from it), well within reach of the enemy's gun
    // it also supplies the front: src/front.js (FRONT.supply, FRONT.perBarracks)
  },
  depot: {
    name: 'Fuel depot',
    footprint: { w: 120, d: 80, h: 28 },
    supply: 3000, // m: a battery this close to one of its own standing depots may fire
  },
  emplacement: {
    name: 'Front emplacement',
    footprint: { w: 40, d: 40, h: 12 },
    range: 3500, // m: the neighbouring segment too
    hits: 2, // it takes this many
    hit: 0.85, // the chance its shot hits
  },
  shell: {
    name: 'Shell',
    blast: 40, // m: the blast reaches this far from where it lands
  },
}

/**
 * The chance a barracks at `d` metres from an enemy drone hits it this round:
 * 1 within the kill radius (and then it is destroyed outright), falling in a
 * straight line to 0 at the anti-drone radius.
 */
export function antiDroneChance(d) {
  const { radius, kill } = CARDS.barracks.antiDrone
  if (d <= kill) return 1
  if (d >= radius) return 0
  return (radius - d) / (radius - kill)
}

/** A battery's reach on flat ground at full charge, 45°: the most any target can be, in metres. */
export const reachOnFlat = (g = 9.81) => CARDS.battery.muzzle ** 2 / g
