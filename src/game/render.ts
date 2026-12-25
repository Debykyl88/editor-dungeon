import { DIRECTION_LABEL, ROOMS } from './world'
import type { Direction, GameState } from './types'

const WIDTH = 58
const HP_BAR = 12
const MONSTER_BAR = 6

function bar(value: number, max: number, size: number) {
  const ratio = max <= 0 ? 0 : value / max
  const filled = Math.max(0, Math.min(size, Math.round(ratio * size)))
  return '█'.repeat(filled) + '░'.repeat(size - filled)
}

function bagText(state: GameState) {
  const bag: string[] = []
  if (state.potions > 0) {
    bag.push(`Healing Potion x${state.potions}`)
  }
  if (state.hasKey) {
    bag.push('Iron Key')
  }
  if (state.hasSword) {
    bag.push('Steel Longsword')
  }
  return bag.length > 0 ? bag.join('  ') : 'nothing'
}

/**
 * Render the state as the block that gets inserted into the document.
 * The last line is always `> input`: the caret is parked at the end of the block,
 * so whatever the player types lands right behind the input line.
 */
export function renderPanel(state: GameState, input: string, showHints: boolean): string {
  const room = ROOMS[state.roomId]
  const turnText = `Turn ${state.turns}`
  const lines: string[] = []

  lines.push('━'.repeat(WIDTH))
  lines.push(`${' Ember Dungeon'.padEnd(WIDTH - turnText.length)}${turnText}`)
  lines.push('━'.repeat(WIDTH))
  lines.push(
    ` HP   [${bar(state.hp, state.maxHp, HP_BAR)}] ${state.hp}/${state.maxHp}` +
      `  ATK ${state.baseAtk + (state.hasSword ? 5 : 0)}  DEF ${state.def}  GOLD ${state.gold}`,
  )
  lines.push(` Bag  ${bagText(state)}`)
  lines.push('')
  lines.push(` ◇ ${room.name}`)
  room.desc.forEach((line) => lines.push(`   ${line}`))
  const exits = Object.keys(room.exits) as Direction[]
  if (exits.length > 0) {
    lines.push(`   Exits  ${exits.map((dir) => `${DIRECTION_LABEL[dir]}(${dir})`).join('  ')}`)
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
    lines.push(' ★ The dungeon falls silent. You walk out with the loot.')
  } else if (state.outcome === 'dead') {
    lines.push('')
    lines.push(' ✝ Your adventure ends here.')
  }

  if (showHints) {
    lines.push('')
    lines.push(' go <n|s|e|w>  look  attack  flee  use  status  restart')
  }
  lines.push(`> ${input}`)

  return lines.join('\n')
}
