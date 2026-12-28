import { capacityFor, GOODS, GOAL_GOLD, rentFor, SLOTS_PER_DAY, UPGRADES } from './world'
import type { ShopState } from './types'

const WIDTH = 58
const REP_BAR = 12

function bar(value: number, max: number, size: number) {
  const ratio = max <= 0 ? 0 : value / max
  const filled = Math.max(0, Math.min(size, Math.round(ratio * size)))
  return '█'.repeat(filled) + '░'.repeat(size - filled)
}

function upgradeText(state: ShopState) {
  const owned = UPGRADES.filter((spec) => state.upgrades[spec.id]).map((spec) => spec.name)
  return owned.length > 0 ? owned.join(', ') : 'none'
}

/**
 * Render the state as the block that gets inserted into the document.
 * The last line is always `> input`: the caret is parked at the end of the block,
 * so whatever the player types lands right behind the input line.
 */
export function renderPanel(state: ShopState, input: string, showHints: boolean): string {
  const clock = `Day ${state.day}  ${state.slot}/${SLOTS_PER_DAY}`
  const lines: string[] = []

  lines.push('━'.repeat(WIDTH))
  lines.push(`${' Ember Outpost'.padEnd(WIDTH - clock.length)}${clock}`)
  lines.push('━'.repeat(WIDTH))
  lines.push(` Gold ${state.gold}   Goal ${GOAL_GOLD}   Rep [${bar(state.reputation, 100, REP_BAR)}] ${state.reputation}`)
  lines.push(` Rent ${rentFor(state.day)}/day   Upkeep ${state.upgrades.clerk ? 8 : 0}   Shelf ${capacityFor(state.upgrades)}/good`)
  lines.push(` Stock ${GOODS.map((good) => `${good.short} ${state.stock[good.id]}`).join('  ')}`)
  lines.push(` Price ${GOODS.map((good) => `${good.short} ${state.price[good.id]}`).join('  ')}`)
  lines.push(` Today ${state.soldToday} sold   ${state.revenueToday} in   ${state.spentToday} out`)
  lines.push('')
  lines.push(` ◇ ${state.news}`)
  lines.push(`   Upgrades  ${upgradeText(state)}`)

  if (state.log.length > 0) {
    lines.push('')
    state.log.forEach((entry) => lines.push(`  · ${entry}`))
  }

  if (state.outcome === 'win') {
    lines.push('')
    lines.push(' ★ You sell the stall and retire with a full purse.')
  } else if (state.outcome === 'bankrupt') {
    lines.push('')
    lines.push(' ✗ The stall is boarded up and the stair keeps its gold.')
  }

  if (showHints) {
    lines.push('')
    lines.push(' open  buy <good> <n>  price <good> <n>  upgrade  close')
  }
  lines.push(`> ${input}`)

  return lines.join('\n')
}
