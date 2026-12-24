import {atlas,chart} from './atlas.js'
import {brand} from './brand.js'
import {Run} from './run.js'
import {courses,clamp} from './levels.js'
import {Sound} from './sound.js'
import {View} from './view.js'
import {flightHUD} from './altitude.js'

const $=id=>document.getElementById(id)
const sound=new Sound(), keys=new Set()
const read=(key)=>{try{return localStorage.getItem('gulpwing.'+key)}catch{return null}}
const save=(key,value)=>{try{localStorage.setItem('gulpwing.'+key,value)}catch{}}
let best=Number(read('score'))||0, muted=read('mute')==='1',game,view,state='title'
let padId,stickX=0,stickY=0,hop=false,bite=false,fire=false
let messageUntil=0,toastUntil=0,elapsed=0,lastTime=0
const digits=n=>String(n).padStart(6,'0')
const write=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
const icon=(id,ref)=>$(id).querySelector('use').setAttribute('href','#'+ref)
const showAltitude=flightHUD($,write)
const selectPort=atlas($,launch,sound)
brand()
write('record',digits(best))
function audio(){
  sound.mute(muted);icon('audio',muted?'muted':'speaker')
  $('audio').setAttribute('aria-pressed',String(!muted))
  save('mute',muted?'1':'0')
}
audio()
function modal(id){
  $('dialog').hidden=!id
  for(const child of $('dialog').children)child.hidden=child.id!==id
  document.activeElement?.blur?.()
}
function resetInput(){
  keys.clear();padId=undefined;stickX=stickY=0;fire=bite=hop=false
  $('stick').style.transform=''
}
function title(){
  resetInput();game=null;state='title'
  $('hud').hidden=$('pause').hidden=true;$('title').hidden=false
  $('tools').hidden=false
  modal()
  sound.pause(false);sound.setMode('menu')
}
function pause(flag){
  if(state!=='game'&&state!=='pause')return
  resetInput();state=flag?'pause':'game'
  if(!flag)sound.unlock()
  if(flag){
    $('pauseRoute').hidden=game.flying
    $('pauseMenu').classList.toggle('withRoute',!game.flying)
    if(!game.flying){
      chart($('positionMap'),game.world,game.p)
      write('routeTip',courses[game.world].hint)
    }
  }
  sound.pause(flag);modal(flag?'pauseMenu':null)
  elapsed=0;lastTime=performance.now()
}
function info(){
  state=game?'pauseHelp':'titleHelp'
  modal('manual')
}
function back(){
  if(state==='pauseHelp'){state='pause';modal('pauseMenu')}
  else if(state==='titleHelp'||state==='select'){state='title';modal()}
  else if(state==='game')pause(true)
  else if(state==='pause')pause(false)
  else if(state==='win')title()
}
function launch(start){
  resetInput()
  sound.unlock()
  if(!view){
    try{view=new View()}
    catch(e){console.error(e);modal('error');state='error';return}
  }
  modal()
  $('title').hidden=true
  $('hud').hidden=$('pause').hidden=$('tools').hidden=false
  document.getElementById('popups').replaceChildren()
  sound.pause(false);sound.fx('start')
  elapsed=0;state='game'
  game=new Run(events,start)
  view.draw(game,0);hud()
  lastTime=performance.now()
}
function events(event,value,pt,r){
  switch(event){
    case 'load':{
      const c=courses[r.world]
      view.load(r)
      sound.setMode(r.flying?'fly':'roll',r.world)
      write('stageNo',String(r.world+1).padStart(2,'0')+'/'+courses.length+(r.flying?'  FLY':'  ROLL'))
      write('stageName',r.flying?c.flight:c.name)
      write('jump',r.flying?'FIRE':'JUMP')
      $('guide').innerHTML=r.flying?'<b>← →</b> 旋回　 <b>↑ ↓</b> 高度　 <b>SPACE</b> 連射　 <b>X</b> 丸呑み':'<b>↑ ↗　→ ↘</b>　 移動　 <b>SPACE</b> ジャンプ　 <b>SHIFT</b> ブレーキ　 <b>X</b> 丸呑み'
      toastUntil=0;write('toast','')
      break
    }
    case 'spawn':view.snap=true;break
    case 'spark':view.spark(value,pt);break
    case 'banner':
      if(value.startsWith('ROLL!'))value=courses[r.world].hint||(r.world===0?'↑ で右上へ　旗の間を進もう':value)
      write('notice',value)
      messageUntil=r.time+(r.phase==='land'?3:r.phase==='play'?2.25:1.29)
      break
    case 'toast':
      if(value==='GULP READY!')value+=$('touch').offsetWidth?'　右の GULP':'　[X] で丸呑み'
      write('toast',value);toastUntil=r.time+1.38
      break
    case 'points':{
      const [x,y,size]=view.screen(pt),pop=document.createElement('b')
      pop.textContent=value
      pop.style.left=x+'px';pop.style.top=(y-.56*size)+'px'
      $('popups').append(pop)
      pop.onanimationend=()=>pop.remove()
      break
    }
    case 'audio':sound.fx(value,r.collected);break
    case 'win':{
      state='win';sound.setMode('win',2)
      $('hud').hidden=true;$('tools').hidden=true
      write('finishMessage',r.practice?'練習プレイ完走！':courses.length+'の島をめぐって、ただいま！')
      const m=Math.floor(r.runTime/60),s=String(Math.floor(r.runTime%60)).padStart(2,'0')
      write('total',digits(r.score))
      $('details').innerHTML='タイム '+m+'分'+s+'秒　クリアボーナス +'+r.bonus+'<br>丸呑み '+r.eaten+'体　アイテム '+r.collected+'個'
      if(!r.practice&&r.score>best){best=r.score;save('score',best);write('record',digits(best));$('details').innerHTML+='<br>★ NEW HI-SCORE ★'}
      modal('result');break
    }
  }
}
$('hearts').innerHTML='<svg><use href="#heart"/></svg>'.repeat(4)
function hud(){
  const r=game,ready=r.charge===100
  write('score',digits(r.score))
  for(let i=0;i<4;i++)$('hearts').children[i].classList.toggle('lost',i>=r.hp)
  $('progress').style.width=(100*clamp(r.progress))+'%'
  $('charge').style.width=r.charge+'%'
  $('hud').classList.toggle('charged',ready)
  $('bite').classList.toggle('hot',ready)
  write('powerText',ready?'READY':r.charge+'%')
  showAltitude(r,view)
  if(r.time>messageUntil)write('notice','')
  if(r.time>toastUntil)write('toast','')
  if(ready&&r.target&&r.phase==='play'){
    const [x,y,size]=view.screen(r.target)
    $('marker').style.cssText='display:block;left:'+x+'px;top:'+y+'px;width:'+size*1.62+'px;height:'+size*1.62+'px'
  }else $('marker').style.display='none'
}
function click(id,fn){$(id).onclick=()=>{sound.unlock();sound.fx('tick');fn();$(id).blur()}}
click('start',launch);click('again',launch)
click('select',()=>{state='select';selectPort(0);modal('atlas')})
click('how',info);click('info',info);click('closeHelp',back)
click('pause',()=>pause(true));click('resume',()=>pause(false))
click('reload',()=>location.reload())
document.querySelectorAll('.home').forEach(b=>b.onclick=title)
click('audio',()=>{muted=!muted;audio()})
if(!document.fullscreenEnabled)$('full').hidden=true
click('full',async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{$('full').hidden=true}
})
document.addEventListener('fullscreenchange',()=>icon('full',document.fullscreenElement?'shrink':'expand'))
window.addEventListener('blur',()=>{if(state==='game')pause(true);resetInput()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&state==='game')pause(true)
  sound.pause(document.hidden||state.startsWith('pause'))
})
window.addEventListener('keydown',e=>{
  const k=e.code
  if(e.metaKey||e.altKey||e.ctrlKey)return
  if(e.target.tagName==='BUTTON'&&['Enter','Space'].includes(k)&&state!=='game')return
  if(['Space','Enter','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(k))e.preventDefault()
  if(e.repeat)return
  if(state==='select'&&k.startsWith('Arrow')){
    if($('ports').contains(e.target))e.target.blur()
    const columns=getComputedStyle($('ports')).gridTemplateColumns.split(' ').length
    selectPort(({ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns})[k])
    sound.fx('tick')
    return
  }
  if(k==='KeyM')return $('audio').click()
  if(k==='Escape'||k==='KeyP')return back()
  if(k==='Enter'||k==='Space'){
    if(state==='select')return $('rollStart').click()
    if(state==='title'||state==='win')return launch()
    if(state==='pause'||state.endsWith('Help'))return back()
  }
  if(state!=='game')return
  keys.add(k)
  if(k==='Space'||k==='KeyZ')hop=true
  if(k==='KeyX')bite=true
})
window.addEventListener('keyup',e=>keys.delete(e.code))
const pad=$('pad')
function steer(e){
  if(padId!==e.pointerId)return
  const b=pad.getBoundingClientRect(),r=b.width*.32
  const x=(e.clientX-b.left-b.width/2)/r,y=(e.clientY-b.top-b.height/2)/r,m=Math.hypot(x,y)
  stickX=m<.12?0:x/Math.max(1,m);stickY=m<.12?0:-y/Math.max(1,m)
  if(Math.abs(stickX)<.24)stickX=0
  if(Math.abs(stickY)<.24)stickY=0
  $('stick').style.transform='translate('+stickX*r+'px,'+(-stickY*r)+'px)'
}
pad.onpointerdown=e=>{if(padId==null){padId=e.pointerId;pad.setPointerCapture(padId);steer(e)}}
pad.onpointermove=steer
pad.onlostpointercapture=e=>{if(e.pointerId===padId){padId=undefined;stickX=stickY=0;$('stick').style.transform=''}}
$('jump').onpointerdown=e=>{$('jump').setPointerCapture(e.pointerId);fire=hop=true}
$('jump').onlostpointercapture=()=>{fire=false}
$('bite').onpointerdown=()=>{bite=true}
mainLoop(performance.now())
function mainLoop(now){
  requestAnimationFrame(mainLoop)
  if(state!=='game')return
  const dt=clamp((now-lastTime)/1000,0,.085);lastTime=now
  const down=(a,b)=>Number(keys.has(a)||keys.has(b))
  const x=down('ArrowRight','KeyD')-down('ArrowLeft','KeyA')+stickX
  const y=down('ArrowUp','KeyW')-down('ArrowDown','KeyS')+stickY
  const divisor=Math.max(1,Math.hypot(x,y))
  const input={x:x/divisor,y:y/divisor,fire:fire||down('Space','KeyZ'),brake:down('ShiftLeft','ShiftRight'),hop,bite}
  elapsed+=dt
  while(elapsed>=1/120&&state==='game'){
    game.step(1/120,input)
    elapsed-=1/120;hop=bite=input.hop=input.bite=false
  }
  if(state==='game'){view.draw(game,dt);hud()}
}
