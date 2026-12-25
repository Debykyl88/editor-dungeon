import { DIRECTION_LABEL, ROOMS } from './world'
import type { Direction, GameState } from './types'

const WIDTH = 58
const HP_BAR = 12
const MONSTER_BAR = 6

const CJK = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/

function textWidth(text: string) {
  let width = 0
  for (const char of text) {
    width += CJK.test(char) ? 2 : 1
  }
  return width
}

function spaces(count: number) {
  return ' '.repeat(Math.max(0, count))
}

function bar(value: number, max: number, size: number) {
  const ratio = max <= 0 ? 0 : value / max
  const filled = Math.max(0, Math.min(size, Math.round(ratio * size)))
  return '█'.repeat(filled) + '░'.repeat(size - filled)
}

function bagText(state: GameState) {
  const bag: string[] = []
  if (state.potions > 0) {
    bag.push(`治疗药水 x${state.potions}`)
  }
  if (state.hasKey) {
    bag.push('铁钥匙')
  }
  if (state.hasSword) {
    bag.push('精钢长剑')
  }
  return bag.length > 0 ? bag.join('  ') : '空空如也'
}

/**
 * 把游戏状态渲染成插入文档的整块文本。
 * 最后一行固定是 `> 输入内容`：光标停在块末尾，敲下的字符才会正好接在输入行后面。
 */
export function renderPanel(state: GameState, input: string, showHints: boolean): string {
  const room = ROOMS[state.roomId]
  const turnText = `回合 ${state.turns}`
  const lines: string[] = []

  lines.push('━'.repeat(WIDTH))
  lines.push(` 余烬地牢${spaces(WIDTH - 9 - textWidth(turnText))}${turnText}`)
  lines.push('━'.repeat(WIDTH))
  lines.push(
    ` 生命 [${bar(state.hp, state.maxHp, HP_BAR)}] ${state.hp}/${state.maxHp}` +
      `  攻击 ${state.baseAtk + (state.hasSword ? 5 : 0)}  防御 ${state.def}  金币 ${state.gold}`,
  )
  lines.push(` 背包  ${bagText(state)}`)
  lines.push('')
  lines.push(` ◇ ${room.name}`)
  room.desc.forEach((line) => lines.push(`   ${line}`))
  const exits = Object.keys(room.exits) as Direction[]
  if (exits.length > 0) {
    lines.push(`   出口  ${exits.map((dir) => `${DIRECTION_LABEL[dir]}(${dir})`).join('  ')}`)
  }

  const monster = state.monster
  if (monster) {
    lines.push('')
    lines.push(
      ` ⚔ ${monster.spec.name} [${bar(monster.hp, monster.spec.hp, MONSTER_BAR)}] ${monster.hp}/${monster.spec.hp}`,
    )
  }

  if (state.log.length > 0) {
    lines.push('')
    state.log.forEach((entry) => lines.push(`  · ${entry}`))
  }

  if (state.outcome === 'win') {
    lines.push('')
    lines.push(' ★ 地牢重归寂静，你带着战利品走了出去。')
  } else if (state.outcome === 'dead') {
    lines.push('')
    lines.push(' ✝ 你的冒险在这里结束了。')
  }

  if (showHints) {
    lines.push('')
    lines.push(' go <n|s|e|w>  look  attack  flee  use  status  restart')
  }
  lines.push(`> ${input}`)

  return lines.join('\n')
}
