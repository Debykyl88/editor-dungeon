import { Dungeon } from './Dungeon'
import { renderPanel } from './render'

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`)
  }
}

function fight(game: Dungeon, label: string) {
  let guard = 0
  while (game.state.monster && guard < 100) {
    game.execute('attack')
    guard += 1
  }
  assert(game.state.outcome !== 'dead', `${label}: the adventurer must survive the fight`)
  assert(game.state.monster === null, `${label}: the monster must be gone`)
}

const game = new Dungeon(20261225)

// Entrance -> corridor -> guardroom
game.execute('go n')
assert(game.state.roomId === 'corridor', 'go n should reach the corridor')
game.execute('go n')
assert(game.state.roomId === 'guardroom', 'go n should reach the guardroom')
assert(game.state.monster?.spec.name === 'Skeleton Guard', 'the guardroom should hold a Skeleton Guard')

// A living monster blocks the way
game.execute('go s')
assert(game.state.roomId === 'guardroom', 'you cannot leave while the monster is alive')

fight(game, 'Skeleton Guard')

// The north door stays locked without the key
game.execute('go n')
assert(game.state.roomId === 'guardroom', 'the locked door must not open without the key')

// The armoury holds a sword
game.execute('go w')
assert(game.state.roomId === 'armory', 'go w should reach the armoury')
assert(game.state.hasSword, 'the armoury should hold the longsword')
assert(game.attackPower === game.state.baseAtk + 5, 'the longsword should add 5 ATK')

// Back to the corridor, then the cellar for potion and key
game.execute('go e')
game.execute('go s')
game.execute('go e')
assert(game.state.roomId === 'cellar', 'go e should reach the cellar')
assert(game.state.hasKey, 'the cellar should hold the iron key')
assert(game.state.potions === 1, 'the cellar should hold one potion')

// Back to the guardroom, now the key opens the north door
game.execute('go w')
game.execute('go n')
game.execute('go n')
assert(game.state.roomId === 'crypt', 'the key should open the way into the crypt')
fight(game, 'Gargoyle')

// Drinking a potion heals
if (game.state.hp < game.state.maxHp) {
  const before = game.state.hp
  game.execute('use')
  assert(game.state.hp > before, 'a potion should restore HP')
}

// Final boss
game.execute('go n')
assert(game.state.roomId === 'throne', 'go n should reach the throne hall')
fight(game, 'Abyss Knight')
assert(game.state.outcome === 'win', 'defeating the Abyss Knight should win the run')

// Restart
game.execute('restart')
assert(game.state.outcome === 'playing', 'restart should reset the outcome')
assert(game.state.roomId === 'entrance', 'restart should send you back to the entrance')
assert(game.state.hp === game.state.maxHp, 'restart should refill HP')

// Command handling
game.execute('foo')
assert(game.state.log[game.state.log.length - 1].includes('Unknown command'), 'unknown commands should be reported')
game.execute('help')
assert(game.state.log[game.state.log.length - 1].includes('Commands:'), 'help should print the command list')

console.log('Smoke test passed\n')
console.log(renderPanel(game.state, 'go n', true))
