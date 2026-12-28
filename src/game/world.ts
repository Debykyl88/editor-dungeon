import type { GoodId, GoodSpec, ShopEvent, UpgradeSpec } from './types'

/** One command spends one slot; a day has this many */
export const SLOTS_PER_DAY = 8

/** Bank this much gold and you retire */
export const GOAL_GOLD = 1500

/** Gold the Ember Outpost opens with */
export const START_GOLD = 100

/** Shelf space per good before upgrades */
export const BASE_CAPACITY = 8

const SHELF_BONUS = 6
const RENT_BASE = 18
const RENT_STEP = 2
const RENT_CAP = 44

/** Rent grows as the outpost attracts more of the dungeon crowd */
export function rentFor(day: number) {
  return Math.min(RENT_CAP, RENT_BASE + RENT_STEP * (day - 1))
}

export function capacityFor(upgrades: Partial<Record<string, boolean>>) {
  return BASE_CAPACITY + (upgrades.shelves ? SHELF_BONUS : 0)
}

export const GOODS: GoodSpec[] = [
  {
    id: 'potion',
    name: 'Healing Potion',
    short: 'Potion',
    cost: 10,
    fair: 24,
    weight: 5,
  },
  {
    id: 'torch',
    name: 'Torch Bundle',
    short: 'Torch',
    cost: 4,
    fair: 10,
    weight: 3,
  },
  {
    id: 'ration',
    name: 'Trail Ration',
    short: 'Ration',
    cost: 3,
    fair: 7,
    weight: 2,
  },
]

export const GOOD_ALIASES: Record<string, GoodId> = {
  potion: 'potion',
  potions: 'potion',
  p: 'potion',
  药水: 'potion',
  治疗药水: 'potion',
  torch: 'torch',
  torches: 'torch',
  t: 'torch',
  火把: 'torch',
  ration: 'ration',
  rations: 'ration',
  r: 'ration',
  干粮: 'ration',
}

export const UPGRADES: UpgradeSpec[] = [
  {
    id: 'shelves',
    name: 'Shelves',
    cost: 60,
    desc: '+6 stock per good.',
  },
  {
    id: 'signboard',
    name: 'Signboard',
    cost: 90,
    desc: '+1 customer per opening.',
  },
  {
    id: 'lanterns',
    name: 'Lanterns',
    cost: 150,
    desc: 'Adventurers tolerate higher prices.',
  },
  {
    id: 'clerk',
    name: 'Clerk',
    cost: 220,
    desc: '+2 customers, 8 gold upkeep a day.',
  },
]

export const EVENTS: ShopEvent[] = [
  {
    id: 'caravan',
    text: 'News: a caravan camps at the stair, wholesale goods are 20% cheaper.',
    effect: { kind: 'costFactor', value: 0.8 },
  },
  {
    id: 'storm',
    text: 'News: a storm floods the stair steps, two fewer customers per opening.',
    effect: { kind: 'visitorBonus', value: -2 },
  },
  {
    id: 'rumour',
    text: 'News: a new crypt level opened below, two extra customers per opening.',
    effect: { kind: 'visitorBonus', value: 2 },
  },
  {
    id: 'thieves',
    text: 'News: thieves worked the back room overnight and skimmed the till.',
    effect: { kind: 'gold', value: 30 },
  },
  {
    id: 'bard',
    text: 'News: a bard is singing about your shop, reputation +6.',
    effect: { kind: 'reputation', value: 6 },
  },
  {
    id: 'rival',
    text: 'News: a rival stall opened across the street, one fewer customer per opening.',
    effect: { kind: 'visitorBonus', value: -1 },
  },
]

/** Flavour printed by `look`, one pair per shop description line */
export const SHOP_DESC = [
  'The stall leans against the dungeon stair, oil lamps and wet stone.',
  'Adventurers queue for potions, torches and rations before they descend.',
]

export const CALM_NEWS = 'News: a quiet night, the stair stays empty.'
