// Browsers need not agree on the last bit of a sine or a hypotenuse. Nudge every
// such result by about one bit and the recorded run must still come out perfect.
import {test} from 'node:test'
import assert from 'node:assert/strict'

let seed=1
for (const name of ['sin','cos','exp','pow','hypot','atan2']) {
  const exact=Math[name]
  Math[name]=(...args) => {
    seed=seed*48271%2147483647
    return exact(...args)*(seed%3===0 ? 1+Number.EPSILON : seed%3===1 ? 1-Number.EPSILON/2 : 1)
  }
}
// Imported afterwards: the game takes its own references to these functions.
const {reel}=await import('./game/reel.js')

test('The movie survives a browser which rounds differently', () => {
  let hits=0
  const film=reel(event => { if (event==='hurt') hits++ })
  while (!film.done&&film.run.time<1500) film.step()
  assert.ok(film.done,'the movie stopped on leg '+film.leg)
  assert.deepEqual({hits,resets:film.run.resets,medals:film.run.medals},{hits:0,resets:0,medals:72})
})
