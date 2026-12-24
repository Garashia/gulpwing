import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guidance,hitsWall,flightHUD} from './game/altitude.js'

const low={kind:'low',k:2.6,s:10}
const high={kind:'high',k:3.4,s:35}

test('The marked clearance band agrees with the collision edges, including equality',()=>{
  for(const [wall,edge,sign,arrow] of [[low,2.6+.18,1,'↑'],[high,3.4-.19,-1,'↓']]){
    const onEdge={y:edge}
    const g=guidance(onEdge,wall)
    assert.equal(g.direction,arrow)
    assert.equal(sign===1?g.bottom:g.top,edge)
    assert.ok(g.safe&&!hitsWall(onEdge,wall))
    const short={y:edge-sign*.01}
    assert.equal(guidance(short,wall).delta,.1)
    assert.ok(!guidance(short,wall).safe&&hitsWall(short,wall))
  }
  assert.equal(guidance({y:1.5},low).delta,1.3)
  assert.equal(guidance({y:5},high).delta,1.8)
})

test('Side-wall prompts point to the open lane regardless of altitude',()=>{
  for(const k of [1,-1]){
    const side={kind:'side',k}
    const g=guidance({x:k,y:5.9},side)
    assert.equal(g.direction,k>0?'←':'→')
    assert.equal(g.delta,1.4)
    assert.ok(!g.safe&&hitsWall({x:k,y:.8},side))
    assert.ok(guidance({x:-k*.34,y:3},side).safe)
  }
})

test('The altitude needle moves independently of the safe band and hides between stages',()=>{
  const nodes={}
  const get=id=>nodes[id]??={style:{setProperty(){}},classList:{toggle(){}}}
  const draw=flightHUD(get,(id,value)=>get(id).textContent=value)
  const run={flying:true,phase:'play',p:{x:0,y:1.5,s:0,vs:9},level:{walls:[low,high]}}
  const view={screen:({y})=>[150,300-y*12,20]}
  draw(run,view)
  const band=nodes.safe.style.bottom
  assert.equal(nodes.altNeedle.style.bottom,'25%')
  assert.equal(nodes.flightMark.style.height,'18px')
  assert.equal(nodes.alert.textContent,'↑ +1.3')
  run.p.y=4.5
  draw(run,view)
  assert.equal(nodes.safe.style.bottom,band)
  assert.equal(nodes.altNeedle.style.bottom,'75%')
  assert.equal(nodes.flightMark.style.height,'54px')
  assert.equal(nodes.alert.textContent,'高度 OK')
  run.p.s=11
  draw(run,view)
  assert.ok(nodes.safe.hidden&&nodes.alert.hidden)
  run.phase='arrive'
  draw(run,view)
  assert.ok(nodes.alt.hidden&&nodes.flightMark.hidden)
})
