import { DIR_ALIASES, DIRECTION_LABEL, ROOMS } from './world'
import type { Direction, GameState, ItemSpec, RoomSpec } from './types'

const LOG_LIMIT = 5
const START_ROOM = 'entrance'
const POTION_HEAL = 30
const FLEE_CHANCE = 0.4

export class Dungeon {
  state: GameState
  private seed: number

  constructor(seed = Date.now()) {
    this.seed = seed >>> 0 || 1
    this.state = this.createState()
    this.push('You push the heavy stone door open and step into the Ember Dungeon.')
    this.push('Type help for the command list, or go n to set off.')
  }

  get attackPower(): number {
    return this.state.baseAtk + (this.state.hasSword ? 5 : 0)
  }

  get room(): RoomSpec {
    return ROOMS[this.state.roomId]
  }

  restart() {
    this.state = this.createState()
    this.push('You push the heavy stone door open and enter the Ember Dungeon again.')
    this.push('Type help for the command list, or go n to set off.')
  }

  /** Run one command and append the outcome to the log */
  execute(raw: string) {
    const text = raw.trim()
    const state = this.state

    if (state.outcome !== 'playing') {
      if (this.isRestart(text)) {
        this.restart()
      } else {
        this.push('The adventure is over. Type restart for another run.')
      }
      return
    }

    state.turns += 1
    if (!text) {
      this.push('Type a command first, then press Enter.')
      return
    }

    const lower = text.toLowerCase()
    const words = lower.split(/\s+/)
    const head = words[0]
    const arg = words.slice(1).join(' ')

    const direct = DIR_ALIASES[head]
    if (direct) {
      this.move(direct)
      return
    }

    switch (head) {
      case 'go':
      case 'move':
      case '走':
      case '前往': {
        const dir = DIR_ALIASES[arg] ?? DIR_ALIASES[arg.charAt(0)]
        if (!dir) {
          this.push('Where to? Usage: go n / go s / go e / go w')
          return
        }
        this.move(dir)
        return
      }
      case 'look':
      case 'l':
      case '看':
      case '观察':
        this.describeRoom()
        return
      case 'attack':
      case 'a':
      case 'hit':
      case '攻击':
      case '砍':
        this.attack()
        return
      case 'flee':
      case 'f':
      case 'run':
      case '逃':
      case '逃跑':
        this.flee()
        return
      case 'use':
      case 'u':
      case 'drink':
      case '喝':
        this.usePotion()
        return
      case 'status':
      case 'st':
      case '状态':
        this.push(`HP ${state.hp}/${state.maxHp}, ATK ${this.attackPower}, DEF ${state.def}, gold ${state.gold}.`)
        return
      case 'restart':
      case 'new':
      case '重来':
      case '重开':
        this.restart()
        return
      case 'help':
      case 'h':
      case '?':
      case '帮助':
        this.push('Commands: go <dir> to move, attack, flee, use, look, status, restart.')
        return
      default:
        this.push(`Unknown command: ${text} (type help for the list)`)
    }
  }

  private isRestart(text: string) {
    return /^(restart|new|重来|重开)$/i.test(text)
  }

  private createState(): GameState {
    return {
      roomId: START_ROOM,
      previousRoomId: null,
      hp: 72,
      maxHp: 72,
      baseAtk: 9,
      def: 3,
      gold: 0,
      potions: 0,
      hasKey: false,
      hasSword: false,
      monster: null,
      log: [],
      turns: 0,
      outcome: 'playing',
      cleared: {},
      looted: {},
    }
  }

  private push(line: string) {
    this.state.log.push(line)
    if (this.state.log.length > LOG_LIMIT) {
      this.state.log.splice(0, this.state.log.length - LOG_LIMIT)
    }
  }

  private describeRoom() {
    const room = this.room
    this.push(`[${room.name}] ${room.desc.join(' ')}`)
    if (this.state.monster) {
      this.push(`The ${this.state.monster.spec.name} is still in front of you.`)
    }
  }

  private move(dir: Direction) {
    const state = this.state
    const room = this.room
    if (state.monster) {
      this.push(`The ${state.monster.spec.name} blocks the way. Deal with it first!`)
      return
    }
    const target = room.exits[dir]
    if (!target) {
      this.push(`There is only cold stone to the ${DIRECTION_LABEL[dir]}.`)
      return
    }
    if (room.requiresKey === dir && !state.hasKey) {
      this.push('The north door is held by an old lock. You still need a key.')
      return
    }
    state.previousRoomId = room.id
    this.enter(target)
  }

  private enter(roomId: string) {
    const state = this.state
    const room = ROOMS[roomId]
    state.roomId = roomId
    this.push(`You enter the ${room.name}.`)

    if (!state.looted[roomId] && room.items && room.items.length > 0) {
      state.looted[roomId] = true
      room.items.forEach((item) => this.pickup(item))
    }

    if (room.monster && !state.cleared[roomId]) {
      state.monster = { spec: room.monster, hp: room.monster.hp }
      this.push(`A ${room.monster.name} lunges at you! (HP ${room.monster.hp})`)
    } else {
      state.monster = null
    }
  }

  private pickup(item: ItemSpec) {
    const state = this.state
    switch (item.kind) {
      case 'potion':
        state.potions += 1
        this.push(`You pick up the ${item.name}.`)
        break
      case 'key':
        state.hasKey = true
        this.push(`You pick up the ${item.name}.`)
        break
      case 'weapon':
        state.hasSword = true
        this.push(`You take the ${item.name}. ATK +${item.value ?? 5}.`)
        break
    }
  }

  private attack() {
    const state = this.state
    const monster = state.monster
    if (!monster) {
      this.push('There is nothing to attack here.')
      return
    }
    const damage = Math.max(1, this.attackPower + this.roll(-2, 2))
    monster.hp = Math.max(0, monster.hp - damage)
    this.push(`You hit the ${monster.spec.name} for ${damage} damage.`)

    if (monster.hp <= 0) {
      this.defeat(monster.spec.name, monster.spec.gold ?? 4, monster.spec.boss === true)
      return
    }
    this.monsterTurn()
  }

  private defeat(name: string, gold: number, boss: boolean) {
    const state = this.state
    state.monster = null
    state.cleared[state.roomId] = true
    state.gold += gold
    this.push(`The ${name} falls. You gain ${gold} gold.`)
    if (boss) {
      state.outcome = 'win'
      this.push('The curse lifts. You win! Type restart to play again.')
    }
  }

  private monsterTurn() {
    const state = this.state
    const monster = state.monster
    if (!monster) {
      return
    }
    const damage = Math.max(1, monster.spec.atk - state.def + this.roll(-1, 1))
    state.hp = Math.max(0, state.hp - damage)
    this.push(`The ${monster.spec.name} hits you for ${damage} damage.`)
    if (state.hp <= 0) {
      state.outcome = 'dead'
      this.push('You fall on the cold stone floor. Type restart to start over.')
    }
  }

  private flee() {
    const state = this.state
    if (!state.monster) {
      this.push('There is nothing to run from here.')
      return
    }
    if (this.chance(FLEE_CHANCE)) {
      const back = state.previousRoomId ?? START_ROOM
      this.push('You break away from the fight.')
      this.enter(back)
      return
    }
    this.push('You fail to escape!')
    this.monsterTurn()
  }

  private usePotion() {
    const state = this.state
    if (state.potions <= 0) {
      this.push('You have no potions left.')
      return
    }
    if (state.hp >= state.maxHp) {
      this.push('You are unhurt. No need to drink.')
      return
    }
    state.potions -= 1
    const healed = Math.min(POTION_HEAL, state.maxHp - state.hp)
    state.hp += healed
    this.push(`You drink a Healing Potion and recover ${healed} HP.`)
    if (state.monster) {
      this.monsterTurn()
    }
  }

  private roll(min: number, max: number) {
    return min + Math.floor(this.next() * (max - min + 1))
  }

  private chance(probability: number) {
    return this.next() < probability
  }

  /** xorshift32, so the same seed always replays the same fights */
  private next() {
    let x = this.seed | 0
    if (x === 0) {
      x = 0x9e3779b9 | 0
    }
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.seed = x >>> 0
    return this.seed / 0x100000000
  }
}
