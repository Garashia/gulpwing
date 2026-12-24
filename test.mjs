// Run with node --test test.mjs (Node.js 22.7+). No renderer or test-only physics.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Run} from './game/run.js'
import {courses} from './game/levels.js'

// Use only normal direction and action inputs. Compensate for inertia by
// releasing a direction shortly before reaching each turn or practice ring.
const axis = delta => Math.abs(delta) > .16 ? Math.sign(delta) : 0
function pilot(releaseSpring) {
  let waypoint = 1, level
  return run => {
    if (run.phase !== 'play') return {}
    const {p, target, charge} = run
    const bite = charge === 100 && !!target
    if (level !== run.level) {
      level = run.level
      waypoint = 1
    }
    if (run.flying) {
      // Keep the line through the wall beyond the ring, then start turning.
      const ring = level.rings.find(g => p.s <= g.s+3) || {x:0, y:3}
      return {
        x:axis(ring.x-p.x-.10*p.vx), y:axis(ring.y-p.y-.09*p.vy),
        fire:charge < 100, bite
      }
    }
    if (releaseSpring && run.toss) return {x:0, y:0, bite}
    const path = courses[run.world].path
    if (waypoint < path.length-1 &&
        Math.hypot(path[waypoint][0]-p.x, path[waypoint][1]-p.s) < .95) waypoint++
    const x = axis(path[waypoint][0]-p.x-.18*p.vx)
    const y = axis(path[waypoint][1]-p.s-.18*p.vs)
    const scale = Math.hypot(x,y) || 1
    const hop = p.on && !run.bite && !bite && target &&
      Math.hypot(target.x-p.x, target.s-p.s) < 2.3 &&
      !level.pads.some(q => q.spring && Math.hypot(q.x-p.x,q.s-p.s) < 3.9)
    return {x:x/scale, y:y/scale, hop, bite}
  }
}

for (const hz of [30,60,120]) for (const release of [false,true]) {
  test('Full run at '+hz+' Hz, '+(release?'coast':'steer')+' after springs', () => {
    const drive = pilot(release)
    const stages = [], caught = new Set(), sounds = {}
    let points = 0, springs = 0
    const run = new Run((event, value, point, game) => {
      if (event === 'load') stages.push(2*game.world + Number(game.flying))
      if (event !== 'audio') return
      sounds[value] = (sounds[value] || 0) + 1
      if (value === 'goal' && game.flying) {
        assert.ok(game.level.walls.every(w => w.passed && !w.hit), 'gate collision')
        assert.ok(game.level.rings.every(g => g.gone), 'missed a ring')
      }
      if (value === 'chomp') {
        assert.equal(game.charge, 0)
        assert.ok(game.bite?.caught && !caught.has(game.bite))
        caught.add(game.bite)
      }
      if (value === 'goal') points += game.flying ? 1500 : 1000
      points += ({gem:100,ring:200,gulp:750,boom:300,check:250})[value] || 0
    })

    for (let frame=0; frame<180*hz && run.phase!=='win'; frame++) {
      const wasLaunched = run.toss > 0
      run.step(1/hz, drive(run))
      if (!wasLaunched && run.toss) springs++
      assert.equal(run.resets, 0, 'unexpected reset on island '+(run.world+1))
      assert.ok(Number.isFinite(run.p.x + run.p.s + run.p.y))
      assert.ok(run.charge >= 0 && run.charge <= 100)
    }
    assert.equal(run.phase, 'win')
    assert.deepEqual(stages, [0,1,2,3,4,5])
    assert.equal(springs, courses.reduce((n,c) => n+c.gaps.length, 0))
    assert.ok(sounds.jump && sounds.boom && sounds.gulp)
    assert.equal(sounds.launch, 3)
    assert.equal(sounds.gulp, caught.size)
    assert.equal(run.eaten, caught.size)
    assert.ok([...caught].every(e => e.gone))
    assert.equal(run.collected, sounds.gem+sounds.ring)
    assert.equal(run.score, points+run.bonus)
  })
}

test('Falling after a checkpoint restores position and keeps collected gems gone', () => {
  const run = new Run(() => {})
  const drive = pilot(false)
  for (let i=0; i<600 && run.p.s<17; i++) run.step(1/60, drive(run))
  assert.equal(run.check, run.level.checks[0])
  for (let i=0; i<180 && run.phase==='play'; i++) run.step(1/60, {x:1,y:0})
  assert.equal(run.phase, 'reset')
  const {score, collected} = run
  for (let i=0; i<60 && run.phase==='reset'; i++) run.step(1/60, {})
  assert.equal(run.phase, 'play')
  assert.equal(run.p.x, run.check.x)
  assert.equal(run.p.s, run.check.s)
  assert.equal(run.level.gems.filter(g => g.gone).length, collected)
  assert.equal(run.score, score)
})

test('An early bite cannot consume an enemy or spend partial charge', () => {
  const run = new Run(() => {})
  const forward = {x:0, y:1}
  for (let i=0; i<120 && !run.target; i++) run.step(1/60, forward)
  const {charge, target} = run
  assert.ok(target && charge > 0 && charge < 100)
  run.step(1/60, {...forward, bite:true})
  assert.equal(run.charge, charge)
  assert.equal(run.bite, null)
  assert.ok(!target.caught && !target.gone)
  for (let i=0; i<60 && run.charge<100; i++) run.step(1/60, forward)
  assert.equal(run.charge, 100)
  run.step(1/60, {...forward, bite:true})
  assert.equal(run.bite, target)
  assert.equal(run.charge, 0)
  for (let i=0; i<40; i++) run.step(1/60, forward)
  assert.ok(target.gone)
  assert.equal(run.eaten, 1)
})
