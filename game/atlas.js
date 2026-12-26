// Stage select. The charts are drawn from the same tiles the marble rolls on.
import {courses,island} from './levels.js'
import {installMachines} from './gimmicks.js'
import {bounds,drawTerrain,drawRoutes,pin,project} from './map.js'
import {store} from './settings.js'
const {min}=Math
const names={press:'プレス機',slime:'酸だまり',vacuum:'吸いこみ口',key:'鍵の扉',ice:'氷'}
const cache=new Map()
export function survey(world){
  if(!cache.has(world)){
    const L=island(world)
    installMachines(L,courses[world].machines)
    cache.set(world,L)
  }
  return cache.get(world)
}
// Fit a course into a canvas. Returns a function that places points on it.
export function chart(canvas,L,theme,margin=6){
  const ratio=min(2,window.devicePixelRatio||1),w=canvas.clientWidth*ratio,h=canvas.clientHeight*ratio
  if(!w||!h)return null
  canvas.width=w;canvas.height=h
  const g=canvas.getContext('2d'),box=bounds(L),m=margin*ratio
  const scale=min((w-2*m)/box.w,(h-2*m)/box.h),dx=(w-box.w*scale)/2,dy=(h-box.h*scale)/2
  g.translate(dx,dy)
  const local=drawTerrain(g,L,theme,scale,box)
  drawRoutes(g,L,local,scale)
  g.setTransform(1,0,0,1,0,0)
  const at=(x,s,y)=>{const [a,b]=project(x,s,y);return [(a-box.l)*scale+dx,(b-box.t)*scale+dy]}
  return {g,at,scale,ratio}
}
export function landmarks({g,at,scale,ratio},L){
  const r=Math.max(scale*.55,2.4*ratio)
  for(const c of L.checks)pin(g,at(c.x,c.s,c.h),r*.8,c.active?'#3affa0':'#8bffff')
  for(const q of L.gems)if(q.time&&!q.gone)pin(g,at(q.x,q.s,q.y),r*.8,'#45ffc4')
  for(const m of L.machines||[])if(m.kind==='key')pin(g,at(m.x,m.s,m.y),r*.8,'#ffe14d')
  pin(g,at(0,0,0),r*1.25,'#7eff7d')
  pin(g,at(L.goal.x,L.goal.s,L.goal.h),r*1.35,'#ff4e62')
}
// A campaign earns up to three medals on each island and three on each airway.
export const rank=n=>{const all=courses.length*6;return n>=.85*all?'S':n>=.65*all?'A':n>=.4*all?'B':'C'}
export function medals(box,id){
  const got=store.records[id]?.[0]||[]
  box.innerHTML=[0,1,2].map(i=>'<svg class="'+(got[i]?'won':'')+'"><use href="#medal"/></svg>').join('')
}
export function features(world){
  const c=courses[world],L=survey(world),list=[]
  const count=(n,name)=>{if(n)list.push(name+(n>1?' ×'+n:''))}
  count(c.areas?.filter(a=>a[0]==='mound'||a[0]==='ramp').length,'起伏')
  count(L.waves.length,'大波');count(L.lifts.length,'リフト');count(L.pipes.length,'パイプ');count(L.cannons.length,'射出台')
  if([...L.tiles()].some(t=>t.blink!==undefined))list.push('消える床')
  for(const kind in names)if(c.machines.some(m=>m[0]===kind))list.push(names[kind])
  count(c.branches?.length,'近道')
  return list.slice(0,6)
}

export function atlas($,launch,sound){
  let selected=0
  function choose(i){
    selected=(i+courses.length)%courses.length
    const level=courses[selected]
    for(const item of $('ports').children)item.setAttribute('aria-pressed',String(item.dataset.index===String(selected)))
    $('portName').textContent=level.name
    $('airName').textContent=level.flight
    $('portHint').textContent=level.hint
    $('portInfo').replaceChildren(...features(selected).map(text=>{const b=document.createElement('span');b.textContent=text;return b}))
    $('airInfo').textContent='関門 '+level.gates.length+(level.squads?'・編隊 '+level.squads.length:'')+(level.boss?'・要塞ロボ':'')
    for(const [box,time,id] of [['rollMedals','rollTime',selected+'g'],['flyMedals','flyTime',selected+'a']]){
      medals($(box),id)
      const best=store.records[id]?.[1]
      $(time).textContent=best?'BEST '+best.toFixed(1)+'秒':'未クリア'
    }
    const L=survey(selected),plot=chart($('portMap'),L,level.theme)
    if(plot)landmarks(plot,L)
  }
  for(const [i,course] of courses.entries()){
    const b=document.createElement('button')
    b.innerHTML=String(i+1).padStart(2,'0')+'<i></i>'
    b.dataset.index=i
    b.setAttribute('aria-label',b.textContent+' '+course.name)
    b.onclick=()=>{sound.fx('tick');choose(i)}
    $('ports').append(b)
  }
  $('rollStart').onclick=()=>launch({world:selected,flying:false})
  $('flyStart').onclick=()=>launch({world:selected,flying:true})
  // Called without a step when the screen opens: refresh what was won meanwhile.
  return (step=0)=>{
    for(const b of $('ports').children){
      const n=['g','a'].reduce((n,k)=>n+(store.records[b.dataset.index+k]?.[0]||[]).filter(Boolean).length,0)
      b.querySelector('i').textContent=n?'★'+n:''
    }
    choose(selected+step)
  }
}
