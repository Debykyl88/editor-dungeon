import type { Direction, RoomSpec } from './types'

export const DIRECTION_LABEL: Record<Direction, string> = {
  n: '北',
  s: '南',
  e: '东',
  w: '西',
}

export const DIR_ALIASES: Record<string, Direction> = {
  n: 'n',
  north: 'n',
  北: 'n',
  up: 'n',
  s: 's',
  south: 's',
  南: 's',
  down: 's',
  e: 'e',
  east: 'e',
  东: 'e',
  right: 'e',
  w: 'w',
  west: 'w',
  西: 'w',
  left: 'w',
}

export const ROOMS: Record<string, RoomSpec> = {
  entrance: {
    id: 'entrance',
    name: '石阶入口',
    desc: ['冰冷的石阶通向上方的夜色，墙上的火把噼啪作响。', '往北是一段被黑暗吞没的走廊。'],
    exits: { n: 'corridor' },
  },
  corridor: {
    id: 'corridor',
    name: '回音走廊',
    desc: ['青苔爬满石墙，脚步声在走廊里来回碰撞。', '北面通往卫兵室，东面是一间废弃的酒窖。'],
    exits: { s: 'entrance', n: 'guardroom', e: 'cellar' },
  },
  cellar: {
    id: 'cellar',
    name: '废弃酒窖',
    desc: ['碎木桶堆在角落，空气里混着酒酸和霉味。', '墙缝里塞着还封着蜡的玻璃瓶和一串铁钥匙。'],
    exits: { w: 'corridor' },
    items: [
      { kind: 'potion', name: '治疗药水' },
      { kind: 'key', name: '铁钥匙' },
    ],
  },
  guardroom: {
    id: 'guardroom',
    name: '卫兵室',
    desc: ['一具枯骨还套着锈蚀的铠甲，长矛斜靠在门边。', '北面的铁门被一把旧锁扣着，西面是军械库。'],
    exits: { s: 'corridor', w: 'armory', n: 'crypt' },
    requiresKey: 'n',
    monster: { name: '骷髅兵', hp: 18, atk: 5 },
  },
  armory: {
    id: 'armory',
    name: '军械库',
    desc: ['架子上空空荡荡，只有角落还斜插着一把没生锈的长剑。'],
    exits: { e: 'guardroom' },
    items: [{ kind: 'weapon', name: '精钢长剑', value: 5 }],
  },
  crypt: {
    id: 'crypt',
    name: '地下墓室',
    desc: ['石棺沿墙排开，碑文早已被磨平。', '穹顶的石像忽然动了，北面就是王座大厅。'],
    exits: { s: 'guardroom', n: 'throne' },
    monster: { name: '石像鬼', hp: 30, atk: 8 },
  },
  throne: {
    id: 'throne',
    name: '王座大厅',
    desc: ['破碎的旗帜垂在王座两侧，一个披着黑甲的骑士缓缓起身。'],
    exits: { s: 'crypt' },
    monster: { name: '深渊骑士', hp: 48, atk: 10, gold: 50, boss: true },
  },
}
