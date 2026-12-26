// The movie replays inputs found beforehand, so any change to a course or to the
// physics can strand it. Play all of it here; `npm run film` records it anew.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reel,tricks,LEGS} from './game/reel.js'
import {courses} from './game/levels.js'

function screening(film,watch=()=>{}){
  while(!film.done&&film.run.time<1500){film.step();watch(film.run)}
}

test('The movie is a perfect run: no hit, no fall and every medal', () => {
  const cleared=[], rides=courses.map(()=>new Set())
  let hits=0
  const film=reel((event,value) => {
    if (event==='hurt') hits++
    if (event==='clear') cleared.push(value)
  })
  screening(film,run => { if (run.ride) rides[run.world].add(run.ride.kind) })
  assert.ok(film.done,'the movie stopped on leg '+film.leg)
  assert.equal(hits,0)
  assert.equal(film.run.resets,0)
  assert.equal(cleared.length,LEGS)
  for (const v of cleared) assert.deepEqual(v.medals,[true,true,true],'leg '+(v.world+1)+(v.flying?' air':' ground'))
  assert.equal(film.run.medals,6*courses.length)
  // The chapter cards only name what the run really does.
  for (let world=0; world<courses.length; world++) {
    const trick=tricks[2*world], where='island '+(world+1)
    if (trick==='pipes') assert.ok(rides[world].has('pipe'),'no pipe on '+where)
    if (trick==='cannons') assert.ok(rides[world].has('cannon'),'no catapult on '+where)
  }
})

test('Skipping ahead lands on the same film as watching it', () => {
  const frame=film => [film.leg,film.run.score,film.run.time,film.run.medals,film.run.p.x,film.run.p.s,film.run.p.y]
  const watched=reel(() => {})
  while (watched.leg<9) watched.step()
  const skipped=reel(() => {})
  // In slices, as the screen does it between frames.
  let slices=1
  while (!skipped.skip(9,0)) slices++
  assert.ok(slices>1)
  assert.deepEqual(frame(skipped),frame(watched))
})
