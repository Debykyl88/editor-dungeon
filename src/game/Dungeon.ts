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
    this.push('你推开沉重的石门，走进了余烬地牢。')
    this.push('输入 help 查看指令，输入 go n 出发。')
  }

  get attackPower(): number {
    return this.state.baseAtk + (this.state.hasSword ? 5 : 0)
  }

  get room(): RoomSpec {
    return ROOMS[this.state.roomId]
  }

  restart() {
    this.state = this.createState()
    this.push('你推开沉重的石门，又一次走进余烬地牢。')
    this.push('输入 help 查看指令，输入 go n 出发。')
  }

  /** 执行一条指令，结果写进日志 */
  execute(raw: string) {
    const text = raw.trim()
    const state = this.state

    if (state.outcome !== 'playing') {
      if (this.isRestart(text)) {
        this.restart()
      } else {
        this.push('冒险已经结束，输入 restart 再来一局。')
      }
      return
    }

    state.turns += 1
    if (!text) {
      this.push('先输入指令，再按回车执行。')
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
          this.push('要去哪里？用法：go n / go s / go e / go w')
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
        this.push(`生命 ${state.hp}/${state.maxHp}，攻击 ${this.attackPower}，防御 ${state.def}，金币 ${state.gold}。`)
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
        this.push('指令：go <方向> 移动，attack 攻击，flee 逃跑，use 喝药，look 观察，status 状态。')
        return
      default:
        this.push(`看不懂的指令：${text}（输入 help 查看可用指令）`)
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
    this.push(`【${room.name}】${room.desc.join('')}`)
    if (this.state.monster) {
      this.push(`${this.state.monster.spec.name}正挡在你面前。`)
    }
  }

  private move(dir: Direction) {
    const state = this.state
    const room = this.room
    if (state.monster) {
      this.push(`${state.monster.spec.name}挡住了去路，先解决它！`)
      return
    }
    const target = room.exits[dir]
    if (!target) {
      this.push(`${DIRECTION_LABEL[dir]}面只有冰冷的石墙。`)
      return
    }
    if (room.requiresKey === dir && !state.hasKey) {
      this.push('北面的铁门被一把旧锁扣着，你还需要一把钥匙。')
      return
    }
    state.previousRoomId = room.id
    this.enter(target)
  }

  private enter(roomId: string) {
    const state = this.state
    const room = ROOMS[roomId]
    state.roomId = roomId
    this.push(`你走进了${room.name}。`)

    if (!state.looted[roomId] && room.items && room.items.length > 0) {
      state.looted[roomId] = true
      room.items.forEach((item) => this.pickup(item))
    }

    if (room.monster && !state.cleared[roomId]) {
      state.monster = { spec: room.monster, hp: room.monster.hp }
      this.push(`${room.monster.name}向你扑了过来！（生命 ${room.monster.hp}）`)
    } else {
      state.monster = null
    }
  }

  private pickup(item: ItemSpec) {
    const state = this.state
    switch (item.kind) {
      case 'potion':
        state.potions += 1
        this.push(`你捡到了${item.name}。`)
        break
      case 'key':
        state.hasKey = true
        this.push(`你捡到了${item.name}。`)
        break
      case 'weapon':
        state.hasSword = true
        this.push(`你拾起了${item.name}，攻击提升 ${item.value ?? 5} 点。`)
        break
    }
  }

  private attack() {
    const state = this.state
    const monster = state.monster
    if (!monster) {
      this.push('这里没有可以攻击的目标。')
      return
    }
    const damage = Math.max(1, this.attackPower + this.roll(-2, 2))
    monster.hp = Math.max(0, monster.hp - damage)
    this.push(`你击中${monster.spec.name}，造成 ${damage} 点伤害。`)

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
    this.push(`${name}倒下了，你获得 ${gold} 枚金币。`)
    if (boss) {
      state.outcome = 'win'
      this.push('地牢的诅咒散去了。你赢了！输入 restart 再来一局。')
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
    this.push(`${monster.spec.name}击中了你，你失去 ${damage} 点生命。`)
    if (state.hp <= 0) {
      state.outcome = 'dead'
      this.push('你倒在了冰冷的地面上。输入 restart 重新开始。')
    }
  }

  private flee() {
    const state = this.state
    if (!state.monster) {
      this.push('这里没有需要逃跑的东西。')
      return
    }
    if (this.chance(FLEE_CHANCE)) {
      const back = state.previousRoomId ?? START_ROOM
      this.push('你退出了战斗。')
      this.enter(back)
      return
    }
    this.push('你没能逃掉！')
    this.monsterTurn()
  }

  private usePotion() {
    const state = this.state
    if (state.potions <= 0) {
      this.push('你没有药水了。')
      return
    }
    if (state.hp >= state.maxHp) {
      this.push('你毫发无伤，不需要喝药。')
      return
    }
    state.potions -= 1
    const healed = Math.min(POTION_HEAL, state.maxHp - state.hp)
    state.hp += healed
    this.push(`你喝下治疗药水，恢复了 ${healed} 点生命。`)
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

  /** xorshift32，保证同一 seed 下复现同样的战斗结果 */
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
