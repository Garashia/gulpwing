// Run with node --test test.mjs (Node.js 22.7+). No renderer or test-only physics.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion, Vector3} from 'three'
import {hero} from './game/actors.js'
import {Run} from './game/run.js'
import {courses} from './game/levels.js'

// Use only normal direction and action inputs. Compensate for inertia by
// releasing a direction shortly before reaching each turn or practice ring.
const axis = delta => Math.abs(delta) > .16 ? Math.sign(delta) : 0
function pilot(releaseSpring, route) {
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
    const path = route ?? courses[run.world].path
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
    let points = 0, springs = 0, crossings = 0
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

    for (let frame=0; frame<90*courses.length*hz && run.phase!=='win'; frame++) {
      const wasLaunched = run.toss > 0
      const crossing = run.phase==='launch' || run.phase==='arrive'
      const ahead = crossing && run.prepareNext()
      const {level, p, hp, score, charge} = run
      const before = crossing && {...p}
      run.step(1/hz, drive(run))
      if (level !== run.level) {
        crossings++
        assert.equal(run.level, ahead.level, 'reuse the preview map')
        assert.equal(run.shift, ahead.origin)
        const {x,y,s} = run.shift
        const jump = Math.hypot(before.x-x-run.p.x, before.s-s-run.p.s, before.y-y-run.p.y)
        assert.ok(jump < 12/hz, 'discontinuous crossing at '+crossings)
        assert.equal(run.air, 1)
        assert.equal(run.phase, run.flying ? 'play' : 'land')
        assert.equal(run.hp, Math.min(4,hp+1))
        assert.equal(run.score, score)
        assert.equal(run.charge, charge)
      }
      if (!wasLaunched && run.toss) springs++
      assert.equal(run.resets, 0, 'unexpected reset on island '+(run.world+1))
      assert.ok(Number.isFinite(run.p.x + run.p.s + run.p.y))
      assert.ok(run.charge >= 0 && run.charge <= 100)
    }
    assert.equal(run.phase, 'win')
    assert.equal(crossings, 2*courses.length-1)
    assert.equal(run.bonus, Math.max(0,Math.ceil(100*courses.length-run.runTime)*10)+run.hp*250)
    assert.deepEqual(stages, Array.from({length:2*courses.length},(_,i)=>i))
    assert.equal(springs, courses.reduce((n,c) => n+c.gaps.length, 0))
    assert.ok(sounds.jump && sounds.boom && sounds.gulp)
    assert.equal(sounds.launch, courses.length)
    assert.equal(sounds.gulp, caught.size)
    assert.equal(run.eaten, caught.size)
    assert.ok([...caught].every(e => e.gone))
    assert.equal(run.collected, sounds.gem+sounds.ring)
    assert.equal(run.score, points+run.bonus)
  })
}

test('Each gold bridge connects back to the main course with normal inputs', () => {
  let bridges = 0
  for (const [world, c] of courses.entries()) for (const [a,b,x,width] of c.bridges ?? []) {
    const start = c.path[a][1], end = c.path[b][1]
    const route = [...c.path.slice(0,a+1), [x,start], [x,end], ...c.path.slice(b+1)]
    const drive = pilot(false, route)
    const run = new Run(() => {}, {world})
    let crossed = false
    for (let i=0; i<75*60 && run.phase==='play'; i++) {
      run.step(1/60,drive(run))
      const p = run.p
      if (Math.abs(p.x-x)<width/2 && Math.abs(p.s-(start+end)/2)<.5) crossed = true
    }
    assert.ok(crossed, 'missed bridge '+x+' in '+c.name)
    assert.equal(run.phase, 'launch', c.name)
    assert.equal(run.resets, 0)
    bridges++
  }
  assert.equal(bridges,19)
})

test('All ports can start independently and a practice clear earns no campaign bonus', () => {
  assert.equal(courses.length,12)
  for (const world of courses.keys()) for (const flying of [false,true]) {
    const run = new Run(() => {}, {world,flying})
    assert.equal(run.practice, true)
    assert.equal(run.world, world)
    assert.equal(run.flying, flying)
    assert.equal(run.phase, 'play')
    assert.equal(run.p.on, !flying)
    if (!flying || world !== courses.length-1) continue
    assert.equal(run.prepareNext(),null)
    const drive = pilot(false)
    for (let i=0; i<60*60 && run.phase!=='win'; i++) run.step(1/60,drive(run))
    assert.equal(run.phase,'win')
    assert.equal(run.bonus,0)
  }
})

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

function reachCheckpointWithCharge(run) {
  const drive = pilot(false)
  for (let i=0; i<960 && !run.check.active; i++) run.step(1/120, {...drive(run), bite:false})
  assert.equal(run.check, run.level.checks[0])
  assert.equal(run.charge, 100)
}

test('Falling mid-bite releases the enemy and cannot finish the bite at the checkpoint', () => {
  const sounds = []
  const run = new Run((event, value) => { if (event==='audio') sounds.push(value) })
  const idle = {x:0,y:0}
  reachCheckpointWithCharge(run)
  // Roll off the south edge, then steer back into range while falling.
  for (let i=0; i<240 && run.p.y>0; i++) run.step(1/120, {x:0,y:run.p.on?-1:1})
  const {target, hp, score, check} = run
  run.step(1/120, {x:0,y:1,bite:true})
  assert.ok(target && run.bite===target && target.caught)
  assert.equal(run.charge, 0)
  for (let i=1; i<24; i++) run.step(1/120, idle)
  assert.ok(run.gulp>0 && target.swirl>0 && run.angularVelocity.length()>0)
  for (let i=0; i<120 && run.phase==='play'; i++) run.step(1/120, idle)
  assert.equal(run.phase, 'reset')
  assert.equal(run.bite, null)
  assert.equal(run.target, null)
  assert.equal(run.biteTime, 0)
  assert.equal(run.gulp, 0)
  assert.ok(!target.caught && !target.gone && !target.startRotation && !target.aim)
  assert.equal(target.swirl, 0)

  for (let i=0; i<120 && run.phase==='reset'; i++) run.step(1/120, idle)
  assert.equal(run.phase, 'play')
  assert.equal(run.p.x, check.x)
  assert.equal(run.p.s, check.s)
  const upright = new Quaternion()
  for (let i=0; i<120; i++) {
    assert.ok(run.orientation.angleTo(upright) < 1e-6)
    assert.equal(run.angularVelocity.length(), 0)
    run.step(1/120, idle)
  }
  assert.equal(run.hp, hp-1)
  assert.equal(run.score, score)
  assert.equal(run.charge, 0)
  assert.equal(run.eaten, 0)
  assert.ok(!sounds.includes('gulp'))
  assert.equal(run.target, target)

  run.fill(100)
  run.step(1/120, {...idle, bite:true})
  assert.equal(run.bite, target)
  for (let i=0; i<120; i++) run.step(1/120, idle)
  assert.ok(target.gone)
  assert.equal(run.eaten, 1)
  assert.equal(run.hp, hp)
  assert.equal(run.score, score+750)
})

test('Losing the last heart mid-bite keeps new charge and applies the restart penalty once', () => {
  const run = new Run(() => {})
  reachCheckpointWithCharge(run)
  for (let i=0; i<120 && run.p.x<run.check.x-1; i++) run.step(1/120, {x:1,y:0})
  run.hp = 1
  run.step(1/120, {x:0,y:1,bite:true})
  // Collect the next crystal before forcing the fall.
  for (let i=0; i<120 && !run.charge; i++) run.step(1/120, {x:0,y:1})
  const {score, bite} = run
  assert.ok(bite && score>800)
  assert.equal(run.charge, 20)
  run.hit(true)
  for (let i=0; i<240; i++) run.step(1/120, {x:0,y:0})
  assert.equal(run.phase, 'play')
  assert.equal(run.hp, 4)
  assert.equal(run.score, score-800)
  assert.equal(run.charge, 20)
  assert.equal(run.eaten, 0)
  assert.ok(!bite.gone && !bite.caught)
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

// Check the physical rotation itself, independently of the camera and renderer.
// Three.js uses -Z for north. A northward roll turns about -X, east about -Z.
const radius = .55
function checkTurn(actual, axis, angle) {
  const expected = new Quaternion().setFromAxisAngle(axis, angle)
  assert.ok(Math.abs(actual.length()-1) < 1e-6, 'rotation must stay normalized')
  assert.ok(actual.angleTo(expected) < 1e-5, 'unexpected roll about '+axis.toArray()+' by '+angle+' radians')
}

test('Ground rotation follows signed travel and reverses at any step rate', () => {
  for (const hz of [30,60,120]) {
    const run = new Run(() => {})
    for (let i=0; i<hz; i++) run.step(1/hz, {x:0,y:0})
    checkTurn(run.orientation, new Vector3(1,0,0), 0)
    for (const x of [1,-1]) {
      for (let i=0; i<hz*.3; i++) run.step(1/hz, {x,y:0})
      checkTurn(run.orientation, new Vector3(0,0,-1), run.p.x/radius)
    }
    assert.ok(run.p.vx < 0)
  }
})

test('Steering changes the roll axis in world space even after a turn', () => {
  const run = new Run(() => {})
  for (let i=0; i<36; i++) run.step(1/120, {x:0,y:1})
  checkTurn(run.orientation, new Vector3(-1,0,0), run.p.s/radius)
  for (let i=0; i<30; i++) {
    const {x,s} = run.p
    const inverse = run.orientation.clone().invert()
    run.step(1/120, {x:1,y:0})
    const dx=run.p.x-x, ds=run.p.s-s
    const delta = run.orientation.clone().multiply(inverse)
    checkTurn(delta, new Vector3(-ds,0,-dx).normalize(), Math.hypot(dx,ds)/radius)
  }
})

test('Rolling uphill counts the distance along the ramp', () => {
  const run = new Run(() => {})
  const forward = {x:0,y:1}
  for (let i=0; i<180 && run.p.s<5; i++) run.step(1/120,forward)
  const {y,s} = run.p
  const inverse = run.orientation.clone().invert()
  for (let i=0; i<120 && run.p.s<7; i++) run.step(1/120,forward)
  assert.ok(run.p.on && run.p.y>y)
  const arc = Math.hypot(run.p.s-s,run.p.y-y)
  checkTurn(run.orientation.clone().multiply(inverse),new Vector3(-1,0,0),arc/radius)
})

test('Spin carries into a jump and settles after a fall and respawn', () => {
  const run = new Run(() => {})
  for (let i=0; i<30; i++) run.step(1/120, {x:1,y:0})
  run.step(1/120, {x:1,y:0,hop:true})
  const takeoff = run.orientation.clone()
  for (let i=0; i<12; i++) run.step(1/120, {x:0,y:0})
  assert.ok(!run.p.on && run.orientation.angleTo(takeoff)>.05)
  for (let i=0; i<360 && run.phase==='play'; i++) run.step(1/120, {x:1,y:0})
  assert.equal(run.phase,'reset')
  for (let i=0; i<120 && run.phase==='reset'; i++) run.step(1/120, {})
  const spawn = run.orientation.clone()
  for (let i=0; i<180; i++) run.step(1/120, {x:0,y:0})
  assert.ok(run.p.on && run.orientation.angleTo(spawn)<1e-5)
})

test('Pushing against a rail does not rotate the ball in place', () => {
  let collisions = 0
  const run = new Run((event,fx) => {
    if (event==='audio' && fx==='bump') collisions++
  })
  for (let i=0; i<120; i++) run.step(1/120,{x:0,y:-1})
  assert.ok(collisions>0 && run.p.on)
  checkTurn(run.orientation, new Vector3(-1,0,0), run.p.s/radius)
})

test('The whole visible marble rotates, stays put at rest and straightens for flight', () => {
  const {root,animate}=hero()
  const ball=root.getObjectByName('marble')
  const pose=()=>{ root.updateMatrixWorld();return ball.getWorldQuaternion(new Quaternion()) }
  const initial=pose()
  const rotation=new Quaternion().setFromAxisAngle(new Vector3(-1,0,0),Math.PI/2)
  animate({time:.7,dt:.017,orientation:rotation})
  const rolled=pose()
  assert.ok(rolled.angleTo(rotation.clone().multiply(initial))<1e-6)
  for(const part of ['eyes','flight glasses','rolling trim','ear -1','ear 1']){
    assert.equal(ball.getObjectByName(part).parent,ball)
  }
  animate({time:5,dt:.017,orientation:rotation})
  assert.ok(pose().angleTo(rolled)<1e-6)
  animate({time:7,dt:.017,orientation:rotation,air:1})
  const pilot=pose()
  animate({time:7,dt:.017,orientation:new Quaternion(),air:1})
  assert.ok(pose().angleTo(pilot)<1e-6)
})
