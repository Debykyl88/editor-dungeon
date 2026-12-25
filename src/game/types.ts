export type Direction = 'n' | 's' | 'e' | 'w'

export type ItemKind = 'potion' | 'weapon' | 'key'

export type Outcome = 'playing' | 'dead' | 'win'

export interface ItemSpec {
  kind: ItemKind
  name: string
  /** weapon 的攻击加成 */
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
  /** 逐行的房间描述，控制每行长度避免在编辑器里折行 */
  desc: string[]
  exits: Partial<Record<Direction, string>>
  /** 需要钥匙才能通过的出口方向 */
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
  /** 已清空怪物的房间 */
  cleared: Record<string, boolean>
  /** 已拾取过物品的房间 */
  looted: Record<string, boolean>
}
