export type Direction = 'n' | 's' | 'e' | 'w'

export type ItemKind = 'potion' | 'weapon' | 'key'

export type Outcome = 'playing' | 'dead' | 'win'

export interface ItemSpec {
  kind: ItemKind
  name: string
  /** Attack bonus granted by a weapon */
  value?: number
}

export interface MonsterSpec {
  name: string
  hp: number
  atk: number
  gold?: number
  boss?: boolean
}

export interface RoomSpec {
  id: string
  name: string
  /** One entry per line, kept short so the panel never wraps in the editor */
  desc: string[]
  exits: Partial<Record<Direction, string>>
  /** Exit that needs the key */
  requiresKey?: Direction
  monster?: MonsterSpec
  items?: ItemSpec[]
}

export interface Monster {
  spec: MonsterSpec
  hp: number
}

export interface GameState {
  roomId: string
  previousRoomId: string | null
  hp: number
  maxHp: number
  baseAtk: number
  def: number
  gold: number
  potions: number
  hasKey: boolean
  hasSword: boolean
  monster: Monster | null
  log: string[]
  turns: number
  outcome: Outcome
  /** Rooms whose monster is already dead */
  cleared: Record<string, boolean>
  /** Rooms whose items were already taken */
  looted: Record<string, boolean>
}
