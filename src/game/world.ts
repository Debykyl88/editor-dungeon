import type { Direction, RoomSpec } from './types'

export const DIRECTION_LABEL: Record<Direction, string> = {
  n: 'north',
  s: 'south',
  e: 'east',
  w: 'west',
}

export const DIR_ALIASES: Record<string, Direction> = {
  n: 'n',
  north: 'n',
  北: 'n',
  up: 'n',
  s: 's',
  south: 's',
  南: 's',
  down: 's',
  e: 'e',
  east: 'e',
  东: 'e',
  right: 'e',
  w: 'w',
  west: 'w',
  西: 'w',
  left: 'w',
}

export const ROOMS: Record<string, RoomSpec> = {
  entrance: {
    id: 'entrance',
    name: 'Stone Stair',
    desc: ['Cold steps lead up to the night; torches crackle along the wall.', 'North, a corridor vanishes into the dark.'],
    exits: { n: 'corridor' },
  },
  corridor: {
    id: 'corridor',
    name: 'Echo Corridor',
    desc: ['Moss covers the stone and your steps bounce back at you.', 'The guardroom is north, a ruined cellar lies east.'],
    exits: { s: 'entrance', n: 'guardroom', e: 'cellar' },
  },
  cellar: {
    id: 'cellar',
    name: 'Ruined Cellar',
    desc: ['Broken barrels rot in the corner, the air sour with old wine.', 'A wax-sealed bottle and a ring of iron keys sit in a crack.'],
    exits: { w: 'corridor' },
    items: [
      { kind: 'potion', name: 'Healing Potion' },
      { kind: 'key', name: 'Iron Key' },
    ],
  },
  guardroom: {
    id: 'guardroom',
    name: 'Guardroom',
    desc: ['A skeleton still wears rusted armour, a spear leaning by the door.', 'The north door carries an old lock; the armoury is west.'],
    exits: { s: 'corridor', w: 'armory', n: 'crypt' },
    requiresKey: 'n',
    monster: { name: 'Skeleton Guard', hp: 18, atk: 5 },
  },
  armory: {
    id: 'armory',
    name: 'Armoury',
    desc: ['The racks are empty, save for a longsword in the corner that never rusted.'],
    exits: { e: 'guardroom' },
    items: [{ kind: 'weapon', name: 'Steel Longsword', value: 5 }],
  },
  crypt: {
    id: 'crypt',
    name: 'Crypt',
    desc: ['Stone coffins line the walls, their inscriptions worn smooth.', 'Something above stirs. The throne hall lies north.'],
    exits: { s: 'guardroom', n: 'throne' },
    monster: { name: 'Gargoyle', hp: 30, atk: 8 },
  },
  throne: {
    id: 'throne',
    name: 'Throne Hall',
    desc: ['Torn banners hang beside the throne as a black-armoured knight rises.'],
    exits: { s: 'crypt' },
    monster: { name: 'Abyss Knight', hp: 48, atk: 10, gold: 50, boss: true },
  },
}
