export type GoodId = 'potion' | 'torch' | 'ration'

export type UpgradeId = 'signboard' | 'shelves' | 'lanterns' | 'clerk'

export type Outcome = 'playing' | 'win' | 'bankrupt'

export interface GoodSpec {
  id: GoodId
  name: string
  /** Short label used in the panel so a line never wraps */
  short: string
  /** Wholesale price the caravan charges */
  cost: number
  /** What adventurers consider a fair price */
  fair: number
  /** Relative share of the crowd that walks in for this good */
  weight: number
}

export interface UpgradeSpec {
  id: UpgradeId
  name: string
  cost: number
  desc: string
}

export interface ShopModifiers {
  /** Multiplier on today's wholesale prices */
  costFactor: number
  /** Extra customers per opening */
  visitorBonus: number
  /** Extra price tolerance, so adventurers accept a higher tag */
  priceBonus: number
}

export type EventEffect =
  | { kind: 'costFactor'; value: number }
  | { kind: 'visitorBonus'; value: number }
  | { kind: 'gold'; value: number }
  | { kind: 'reputation'; value: number }

export interface ShopEvent {
  id: string
  text: string
  effect: EventEffect
}

export interface ShopState {
  day: number
  /** Slots already spent today, 0..SLOTS_PER_DAY */
  slot: number
  gold: number
  reputation: number
  stock: Record<GoodId, number>
  price: Record<GoodId, number>
  upgrades: Partial<Record<UpgradeId, boolean>>
  modifiers: ShopModifiers
  /** Today's headline, shown in the panel */
  news: string
  soldToday: number
  revenueToday: number
  spentToday: number
  log: string[]
  outcome: Outcome
}
