import { Dungeon } from './Dungeon'
import { renderPanel } from './render'

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`断言失败：${message}`)
  }
}

function fight(game: Dungeon, label: string) {
  let guard = 0
  while (game.state.monster && guard < 100) {
    game.execute('attack')
    guard += 1
  }
  assert(game.state.outcome !== 'dead', `${label}：战斗后冒险者不应该阵亡`)
  assert(game.state.monster === null, `${label}：怪物应该被清空`)
}

const game = new Dungeon(20261225)

// 入口 -> 走廊 -> 卫兵室
game.execute('go n')
assert(game.state.roomId === 'corridor', 'go n 应该到达走廊')
game.execute('go n')
assert(game.state.roomId === 'guardroom', 'go n 应该到达卫兵室')
assert(game.state.monster?.spec.name === '骷髅兵', '卫兵室应该有骷髅兵')

// 怪物挡路时不能移动
game.execute('go s')
assert(game.state.roomId === 'guardroom', '怪物未清空时不应该能离开')

fight(game, '骷髅兵')

// 没有钥匙时北面铁门锁着
game.execute('go n')
assert(game.state.roomId === 'guardroom', '没有钥匙不应该能通过铁门')

// 军械库拿剑
game.execute('go w')
assert(game.state.roomId === 'armory', 'go w 应该到达军械库')
assert(game.state.hasSword, '军械库应该有长剑')
assert(game.attackPower === game.state.baseAtk + 5, '长剑应该提升攻击')

// 回走廊 -> 酒窖拿药水和钥匙
game.execute('go e')
game.execute('go s')
game.execute('go e')
assert(game.state.roomId === 'cellar', 'go e 应该到达酒窖')
assert(game.state.hasKey, '酒窖应该有钥匙')
assert(game.state.potions === 1, '酒窖应该有药水')

// 回到卫兵室，用钥匙开门
game.execute('go w')
game.execute('go n')
game.execute('go n')
assert(game.state.roomId === 'crypt', '有钥匙后应该能进入墓室')
fight(game, '石像鬼')

// 喝药
if (game.state.hp < game.state.maxHp) {
  const before = game.state.hp
  game.execute('use')
  assert(game.state.hp > before, '喝药应该回血')
}

// 最终 boss
game.execute('go n')
assert(game.state.roomId === 'throne', 'go n 应该到达王座大厅')
fight(game, '深渊骑士')
assert(game.state.outcome === 'win', '击败深渊骑士应该通关')

// 重开
game.execute('restart')
assert(game.state.outcome === 'playing', 'restart 应该重置结局')
assert(game.state.roomId === 'entrance', 'restart 应该回到入口')
assert(game.state.hp === game.state.maxHp, 'restart 应该回满血')

// 指令容错
game.execute('foo')
assert(game.state.log[game.state.log.length - 1].includes('看不懂'), '未知指令应该有提示')
game.execute('help')
assert(game.state.log[game.state.log.length - 1].includes('指令'), 'help 应该有说明')

console.log('冒烟测试通过\n')
console.log(renderPanel(game.state, 'go n', true))
