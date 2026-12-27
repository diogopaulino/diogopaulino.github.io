// Execute na página do lab, com o menu principal aberto, em um navegador
// com WebGL 2. Não grava progresso. O piloto usa os mesmos comandos da UI.
import {
  acts,
  bonus
} from '../labs/filho-do-sol/story.js'
import {
  createGame
} from '../labs/filho-do-sol/engine.js'
export async function verify(step = 1 / 60, draw = false) {
  const held = new Set()
  const input = {
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    wheel: 0,
    has: k => held.has(k)
  }
  const config = {
    assist: true,
    quality: 0,
    subs: true
  }
  let result, progress = [],
    count = 0
  const game = createGame({
    config,
    input,
    keyName: k => k,
    checkpoint: i => progress.push(i),
    finish: (ok, stats) => {
      result = {
        ok,
        ...stats
      }
    },
    notice: () => {}
  })
  for (const a of [...acts, ...bonus]) {
    const campaign = acts.includes(a)
    result = null;
    progress = [];
    held.clear()
    game.load(a, 0, campaign ? 'story' : 'bonus')
    if (draw) {
      game.resize()
      await new Promise(resolve => setTimeout(resolve, 200))
      game.render()
    }
    let index = -1,
      seconds = 0
    while (!result) {
      if (index !== game.index) {
        index = game.index;
        seconds = 0;
        count++
      }
      const type = a.steps[index].type
      const key = {
        rescue: 'act',
        rocket: 'act',
        lift: 'act',
        cargo: 'act',
        eclipse: 'act',
        repair: 'act',
        fight: 'hit'
      } [type] || type
      held.clear()
      held.add('forward')
      if (type === 'fight' && document.getElementById('guide').textContent.startsWith('Escudo')) held.add('ice')
      else held.add(key)
      game.update(step)
      seconds += step
      if (seconds > 40 || result && !result.ok) {
        const read = id => document.getElementById(id).textContent
        throw Error([a.zone, index, type, read('marker'), read('guide'), read('health'), read('boss')].join(' / '))
      }
    }
    if (index !== a.steps.length - 1 || campaign && progress.length !== a.steps.length) throw Error(a.title)
    console.log(a.title, progress.length, result.rescued)
  }
  if (count !== 83) throw Error('Total: ' + count)
  return count
}
