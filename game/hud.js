// Instruments on top of the playfield: clock or fuel, chart or gate scope, the
// robot's armour, the way back and the report after each stage.
import {courses} from './levels.js'
import {chart,landmarks} from './atlas.js'
import {pin} from './map.js'
import {hole,hitsWall} from './altitude.js'
import {exposed} from './fortress.js'
import {settings} from './settings.js'
const {max,min,ceil,floor,hypot,atan2}=Math

// Look along the runway: the wall ahead, its opening and the aircraft in it.
export function scope(g,w,h,run){
  const {p,level:L,time:t}=run,floorY=h*.93,k=min(w/13.6,floorY/7.1),cx=w/2
  const X=x=>cx+x*k,Y=y=>floorY-y*k
  g.clearRect(0,0,w,h)
  g.lineWidth=max(1,k*.06)
  const sea=L.open.some(([a,b])=>p.s>a-6&&p.s<b)
  g.fillStyle=sea?'#0b3a7c':'#0a1c4f';g.fillRect(X(-6.6),Y(6.8),13.2*k,6.8*k)
  g.strokeStyle='#ffffff26'
  for(let y=1;y<=6;y++){g.beginPath();g.moveTo(X(-6.6),Y(y));g.lineTo(X(6.6),Y(y));g.stroke()}
  g.fillStyle=sea?'#2b7fd0':'#5779a6';g.fillRect(X(-6.6),Y(0),13.2*k,k*.22)
  const wall=L.walls.find(q=>!q.hit&&q.s>p.s-.6),ahead=wall?wall.s-p.s:Infinity
  const clip=([l,r,b,a])=>[max(-6.6,l),min(6.6,r),max(0,b),min(6.8,a)]
  let safe=true
  if(ahead<34){
    const [l,r,b,a]=clip(hole(wall,t))
    g.globalAlpha=max(.35,min(1,1.35-ahead/34))
    g.fillStyle='#c23a5e';g.fillRect(X(-6.6),Y(6.8),13.2*k,6.8*k)
    g.fillStyle='#ffffff1c'
    for(let y=0;y<7;y++)for(let x=-6.6+(y%2)*.8;x<6.6;x+=1.6)g.fillRect(X(max(-6.6,x)),Y(min(6.8,y+.92)),min(1.5,6.6-x)*k,.84*k)
    g.globalAlpha=1
    g.fillStyle=sea?'#0b3a7c':'#0c3f4d';g.fillRect(X(l),Y(a),(r-l)*k,(a-b)*k)
    g.strokeStyle='#5dffb0';g.lineWidth=max(1.5,k*.17);g.strokeRect(X(l),Y(a),(r-l)*k,(a-b)*k)
    if(wall.move){
      const [l,r,b,a]=clip(hole(wall,t+max(0,ahead)/p.vs))
      g.strokeStyle='#ffe95c';g.setLineDash([k*.4,k*.3]);g.strokeRect(X(l),Y(a),(r-l)*k,(a-b)*k);g.setLineDash([])
    }
    safe=!hitsWall(p,wall,t)
    g.fillStyle='#071440';g.fillRect(X(-6.6),Y(-.35),13.2*k,k*.2)
    g.fillStyle=safe?'#5dffb0':'#ff5c7a';g.fillRect(X(-6.6),Y(-.35),13.2*k*max(0,1-ahead/34),k*.2)
  }
  const blip=(x,y,s,color)=>{
    const d=s-p.s
    if(d<1||d>24)return
    pin(g,[X(x),Y(y)],k*(.62-.017*d),color)
  }
  for(const q of L.targets)if(!q.gone)blip(q.x,.7,q.s,q.kind==='tank'?'#6dff8d':'#ff9d3a')
  for(const e of L.enemies)if(!e.gone&&!e.friendly)blip(e.x,e.y,e.s,e.kind===5?'#ff4a5e':'#ff7be0')
  for(const q of L.shots)blip(q.x,q.y,q.s,'#ff4a5e')
  const b=L.boss
  if(b?.on)pin(g,[X(b.x),Y(2.8)],k*.85,exposed(b)?'#35efff':'#6a7bb8')
  // A small biplane, green while it would fit through.
  const x=X(p.x),y=Y(p.y),u=k*.36
  g.fillStyle='#142351';g.fillRect(x-u*2.4,y-u*.75,u*4.8,u*1.5);g.fillRect(x-u*1.15,y-u*1.3,u*2.3,u*2.6)
  g.fillStyle=safe?'#fff16b':floor(t*8)%2?'#ff5c7a':'#fff16b'
  g.fillRect(x-u*2,y-u*.38,u*4,u*.76);g.fillRect(x-u*.75,y-u*.9,u*1.5,u*1.8)
  return ahead
}

const time=s=>s.toFixed(1)
export function instruments($,write){
  const canvas=$('radar'),hud=$('hud')
  let plot,base,frame=0,panel=0,guide=0
  function survey(run){
    plot=base=null
    if(run.flying)return
    plot=chart(canvas,run.level,courses[run.world].theme,3)
    if(!plot)return
    base=document.createElement('canvas')
    base.width=canvas.width;base.height=canvas.height
    base.getContext('2d').drawImage(canvas,0,0)
  }
  // The marble on the chart, together with what is still ahead of it.
  function live(run){
    const {g,at,scale,ratio}=plot,{p,level:L,time:t}=run
    g.clearRect(0,0,canvas.width,canvas.height)
    g.drawImage(base,0,0)
    landmarks(plot,L)
    for(const l of L.lifts)pin(g,at(l.x,l.s,l.h),max(scale*.8,2*ratio),'#ffef6b')
    const r=max(scale*.9,3.4*ratio),spot=at(p.x,p.s,p.y-.55)
    g.globalAlpha=.5-.5*(t%1);pin(g,spot,r*(1+1.6*(t%1)),'#ffffff');g.globalAlpha=1
    pin(g,spot,r,'#ffc21a')
  }
  function gauge(run){
    const {flying,phase}=run,value=flying?run.fuel:run.clock,low=flying?value<28:value<=10
    $('gauge').classList.toggle('fuel',flying)
    $('gauge').classList.toggle('low',low&&phase==='play')
    write('gaugeName',flying?'FUEL':'TIME')
    write('gaugeValue',flying?'':String(ceil(value)).padStart(2,'0'))
    if(flying)$('gaugeFill').style.width=max(0,value)+'%'
  }
  function robot(b){
    $('armour').hidden=!b?.on
    if(!b?.on)return
    $('armourFill').style.width=100*b.hp/b.max+'%'
    $('armour').classList.toggle('open',exposed(b))
    write('armourTip',exposed(b)?'コアが開いた！ 撃て！':'装甲が閉じている')
  }
  // Several seconds without progress: point at the next corner of the route.
  function compass(run,view){
    const {p,level:L}=run,show=!run.flying&&run.phase==='play'&&run.lost>5&&!run.ride
    $('compass').hidden=!show
    if(!show)return
    const main=L.segments.filter(a=>a.main),at=run.progress*L.total
    const a=main.find(a=>at<a.offset+a.len-2.5)??main.at(-1)
    const [x,y]=view.screen(p),[u,v]=view.screen({x:a.x+a.dx*a.len,s:a.s+a.ds*a.len,y:a.h+a.rise*a.len+.55})
    if(hypot(u-x,v-y)<40)return $('compass').hidden=true
    $('compass').style.transform='translate('+x+'px,'+y+'px) rotate('+atan2(v-y,u-x)+'rad)'
  }
  return {
    load(run){
      guide=run.time+14
      $('radarBox').hidden=false
      hud.classList.toggle('flying',run.flying)
      write('radarName',run.flying?'GATE SCOPE':'MAP')
      survey(run)
    },
    resize(run){survey(run)},
    clear(v,run){
      panel=run.time+4.8
      $('clear').hidden=false
      $('clear').classList.remove('show');void $('clear').offsetWidth;$('clear').classList.add('show')
      write('clearTitle',(v.flying?'AIRWAY ':'ISLAND ')+String(v.world+1).padStart(2,'0')+' CLEAR!')
      const third=v.flying?v.boss===null?'基地 '+v.targets+'/'+v.installations:v.boss?'ロボ撃破':'ロボを逃がした':'タイム '+time(v.seconds)+'秒'
      const names=['アイテム '+v.items+'/'+v.total,v.hurt?'ダメージ '+v.hurt:'ノーダメージ',third]
      $('clearMedals').innerHTML=names.map((n,i)=>'<span class="'+(v.medals[i]?'won':'')+'" style="--i:'+i+'"><svg><use href="#medal"/></svg>'+n+'</span>').join('')
      write('clearBonus',v.time?'TIME BONUS +'+v.time+'\nのこり '+ceil(v.clock)+'秒は次の島へ':'')
    },
    // Explanations wait until the report is gone.
    get busy(){return !$('clear').hidden},
    reset(){panel=0;$('clear').hidden=true},
    frame(run,view){
      frame++
      gauge(run);robot(run.level.boss)
      compass(run,view)
      if(run.time>panel)$('clear').hidden=true
      $('guide').classList.toggle('off',!settings.guide||run.time>guide)
      const radar=run.flying||!!plot
      $('radarBox').hidden=!radar||run.phase==='launch'
      if(!radar||frame%2)return
      if(run.flying){
        const ratio=min(2,window.devicePixelRatio||1),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
        if(!w)return
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
        const ahead=scope(canvas.getContext('2d'),w,h,run)
        write('radarNote',run.level.boss?.on?'要塞ロボ':ahead<60?'あと '+max(0,ahead).toFixed(0):'')
      }else{live(run);write('radarNote',floor(100*run.progress)+'%')}
    }
  }
}
