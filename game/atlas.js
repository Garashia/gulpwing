// Use the same projection as the rolling camera. Bridges join the two
// underlying legs, so the preview stays in sync with the collision map.
import {courses} from './levels.js'

export function chart(svg,world,pilot){
  const {path,bridges=[],checks,theme}=courses[world]
  const project=([x,s,h])=>[.868*x+.497*s,.329*x-.572*s-.75*h]
  const points=path.map(project)
  const extent=i=>Math.min(...points.map(p=>p[i]))
  const span=i=>Math.max(...points.map(p=>p[i]))-extent(i)
  const r=Math.max(span(0)/11,span(1)/6.4)
  const trail=['#55e6ce','#ffa68d','#adbaff'][theme]
  const line=(pts,c,w)=>'<polyline points="'+pts.join(' ')+'" stroke="'+c+'" stroke-width="'+r*w+'" />'
  const dot=([x,y],c,size)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r*size+'" fill="'+c+'" stroke="#142351" stroke-width="'+r*.095+'"/>'
  const routes=bridges.map(([a,b,x])=>[a,b].map(i=>project([x,path[i][1],path[i][2]])))
  svg.setAttribute('viewBox',[extent(0)-r,extent(1)-r,span(0)+2*r,span(1)+2*r].join(' '))
  svg.innerHTML=line(points,'#0a193f',.66)+line(points,trail,.44)+
    line(points,'#ecffff',.11)+routes.map(route=>line(route,'#ffdc49',.24)).join('')+
    checks.map(i=>dot(points[i],'#8bffff',.24)).join('')+
    dot(points[0],'#7eff7d',.35)+dot(points.at(-1),'#ff4e62',.37)+
    (pilot?dot(project([pilot.x,pilot.s,pilot.y]),'#fff',.51)+dot(project([pilot.x,pilot.s,pilot.y]),'#ffbc0b',.31):'')
}

export function atlas($,launch,sound){
  let selected=0
  function choose(i){
    selected=(i+courses.length)%courses.length
    const level=courses[selected]
    for(const item of $('ports').children)item.setAttribute('aria-pressed',item.dataset.index===String(selected))
    $('portName').textContent=level.name
    $('airName').textContent=level.flight
    $('portHint').textContent=level.hint
    $('portInfo').textContent='ジャンプ台 '+level.gaps.length+'　近道 '+(level.bridges?.length||0)+'　空の関門 '+level.gates.length
    chart($('portMap'),selected)
  }
  for(const [i,course] of courses.entries()){
    const b=document.createElement('button')
    b.textContent=String(i+1).padStart(2,'0')
    b.dataset.index=i
    b.setAttribute('aria-label',b.textContent+' '+course.name)
    b.onclick=()=>{sound.fx('tick');choose(i)}
    $('ports').append(b)
  }
  $('rollStart').onclick=()=>launch({world:selected,flying:false})
  $('flyStart').onclick=()=>launch({world:selected,flying:true})
  return step=>choose(selected+step)
}
