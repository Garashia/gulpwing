// The movie is played live, so a changed course could leave the pilot stranded
// in front of an audience. Play all of it here first.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reel,showcase,LEGS} from './game/reel.js'
import {detour} from './game/pilot.js'
import {courses} from './game/levels.js'

function screening(film,watch=()=>{}){
  while(!film.done&&film.run.time<1500){film.step();watch(film.run)}
}

test('The movie reaches the finale without a fall and shows every trick it promises', () => {
  const rides=courses.map(()=>new Set()), nearest=courses.map(()=>Infinity), cleared=[]
  let stop
  const film=reel((event,value,point,run) => {
    if (event==='load') {
      const pick=!run.flying && showcase[run.world]
      // The last stopover of a branch is the branch itself, after any key.
      stop=pick && pick[0]==='branch' ? detour(run.level,courses[run.world].branches[pick[1]]).at(-1) : null
    }
    if (event==='clear') cleared.push(2*value.world+Number(value.flying))
  })
  screening(film,run => {
    if (run.flying) return
    if (run.ride) rides[run.world].add(run.ride.kind)
    if (stop) nearest[run.world]=Math.min(nearest[run.world],Math.hypot(run.p.x-stop.x,run.p.s-stop.s))
  })
  assert.ok(film.done,'the movie stopped on leg '+film.leg)
  assert.equal(film.run.resets,0)
  assert.equal(film.run.practice,false)
  assert.deepEqual(cleared,Array.from({length:LEGS},(_,i) => i))
  for (const [world,pick] of showcase.entries()) {
    if (!pick) continue
    const where='island '+(world+1)
    if (pick[0]==='branch') assert.ok(nearest[world]<1.2,'the side route is skipped on '+where)
    else assert.ok(rides[world].has(pick[0]==='pipes'?'pipe':'cannon'),'no ride on '+where)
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
