import {atlas,chart,landmarks,survey} from './atlas.js'
import {brand} from './brand.js'
import {Run} from './run.js'
import {courses,clamp} from './levels.js'
import {Sound} from './sound.js'
import {View} from './view.js'
import {flightHUD} from './altitude.js'
import {instruments} from './hud.js'
import {controls} from './input.js'
import {tutor} from './hints.js'
import {settings,store,settingsPanel} from './settings.js'

const $=id=>document.getElementById(id)
const sound=new Sound()
// Screens stack on top of the title or the game, so “back” always works.
const dialogs=[],openers=[],firstButton={atlas:'rollStart',manual:'closeHelp',pauseMenu:'resume',result:'again',error:'reload'}
let best=store.best,muted=store.muted,game,view,state='title',device='',checkpoint=null
let messageUntil=0,toastUntil=0,elapsed=0,lastTime=0
const digits=n=>String(n).padStart(6,'0')
const write=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
const icon=(id,ref)=>$(id).querySelector('use').setAttribute('href','#'+ref)
const playing=()=>state==='game'&&!dialogs.length
const showAltitude=flightHUD($,write),panel=instruments($,write),hint=tutor()
const selectPort=atlas($,launch,sound)
const input=controls($,{playing,menu,device:use})
settingsPanel($('optionRows'),key=>{
  sound.volume(settings.bgm,settings.se)
  if(key==='steer')guide()
  if(key!=='bgm')sound.fx('tick')
})
sound.volume(settings.bgm,settings.se)
brand()
write('record',digits(best))
function audio(){
  sound.mute(muted);icon('audio',muted?'muted':'speaker')
  $('audio').setAttribute('aria-pressed',String(!muted))
  store.muted=muted
}
audio()

function show(){
  const id=dialogs.at(-1)
  $('dialog').hidden=!id
  for(const child of $('dialog').children)child.hidden=child.id!==id
  document.activeElement?.blur?.()
  // Volumes are easier to set while the music plays.
  sound.pause(document.hidden||state==='game'&&!!id&&id!=='settings')
  if(document.body.dataset.nav)landing()?.focus()
}
function open(id){
  input.clear()
  openers[dialogs.length]=document.activeElement
  dialogs.push(id)
  show()
}
function title(){
  input.clear();game=null;state='title'
  $('hud').hidden=$('pause').hidden=true;$('title').hidden=$('tools').hidden=false
  const saved=store.campaign
  $('resumeRun').hidden=!saved
  $('start').classList.toggle('second',!!saved)
  $('start').querySelector('span').textContent=saved?'はじめから':'GAME START'
  if(saved)write('resumeStage',String(saved.world+1).padStart(2,'0')+(saved.flying?' '+courses[saved.world].flight:' '+courses[saved.world].name))
  dialogs.length=0;show()
  sound.setMode('menu')
}
function resume(){
  dialogs.length=0;show()
  input.clear();sound.unlock()
  elapsed=0;lastTime=performance.now()
}
function pause(){
  if(!playing())return
  $('pauseRoute').hidden=game.flying
  $('pauseMenu').classList.toggle('withRoute',!game.flying)
  open('pauseMenu')
  if(!game.flying){
    const plot=chart($('positionMap'),game.level,courses[game.world].theme)
    if(plot){
      landmarks(plot,game.level)
      const {g,at,scale,ratio}=plot,[x,y]=at(game.p.x,game.p.s,game.p.y-.55),r=Math.max(scale,5*ratio)
      for(const [k,c] of [[1.5,'#142351'],[1.25,'#fff'],[.8,'#ffbc0b']]){g.fillStyle=c;g.beginPath();g.arc(x,y,r*k,0,7);g.fill()}
    }
    write('routeTip',courses[game.world].hint)
  }
}
function back(){
  if(state==='win'||state==='error')return title()
  if(!dialogs.length)return pause()
  dialogs.pop()
  if(state==='game'&&!dialogs.length)return resume()
  show()
  // Keyboards and gamepads continue from the button which opened the panel.
  const from=openers[dialogs.length]
  if(document.body.dataset.nav&&from?.offsetParent)from.focus()
}
function retry(){
  // The campaign returns to the last crossing. Time spent still counts.
  if(game.practice)launch({world:game.world,flying:game.flying})
  else if(checkpoint)launch({...checkpoint,saved:{...checkpoint.saved,runTime:game.runTime,resets:game.resets+1}})
  else launch()
}
function launch(start){
  input.clear()
  sound.unlock()
  if(!view){
    try{view=new View()}
    catch(e){console.error(e);state='error';dialogs.length=0;return open('error')}
  }
  state='game';dialogs.length=0;show()
  $('title').hidden=true
  $('hud').hidden=$('pause').hidden=$('tools').hidden=false
  $('popups').replaceChildren()
  sound.fx('start')
  elapsed=0;checkpoint=null
  hint.reset();panel.reset()
  game=new Run(events,start)
  view.draw(game,0);hud()
  lastTime=performance.now()
}
function use(name){
  if(!playing()&&name!=='touch')document.body.dataset.nav='on'
  if(device===name)return
  device=document.body.dataset.device=name
  guide()
}
const keycap=s=>'<b>'+s+'</b>'
function guide(){
  if(!game)return
  const pad=device==='pad',aim=settings.steer==='screen'?'画面の向きに移動':'マス目に沿って移動'
  const list=game.flying?
    [[pad?'スティック':'← →','旋回'],pad?null:['↑ ↓','高度'],[pad?'A':'SPACE','連射'],[pad?'X':'X','丸呑み']]:
    pad?[['スティック','移動'],['A','ジャンプ'],['L / R','ブレーキ'],['X','丸呑み']]:
    [[settings.steer==='screen'?'↑ ↓ ← →':'↑ ↗　→ ↘',aim],['SPACE','ジャンプ'],['SHIFT','ブレーキ'],['X','丸呑み']]
  $('guide').innerHTML=list.filter(Boolean).map(([k,v])=>keycap(k)+' '+v).join('　 ')
}
function events(event,value,pt,r){
  switch(event){
    case 'load':{
      const c=courses[r.world]
      game=r
      view.load(r);panel.load(r);hint.reset()
      sound.setMode(r.flying?'fly':'roll',r.world)
      write('stageNo',String(r.world+1).padStart(2,'0')+'/'+courses.length+(r.flying?'  FLY':'  ROLL'))
      write('stageName',r.flying?c.flight:c.name)
      write('jump',r.flying?'FIRE':'JUMP')
      guide()
      toastUntil=0;write('toast','')
      if(!r.practice){
        checkpoint=r.world||r.flying?r.snapshot():null
        if(checkpoint)store.campaign=checkpoint
      }
      break
    }
    case 'spawn':view.snap=true;break
    case 'spawnFoe':view.spawn(value);break
    case 'spark':view.spark(value,pt);break
    case 'hurt':
      $('flash').classList.remove('on');void $('flash').offsetWidth;$('flash').classList.add('on')
      input.rumble(120,.8)
      break
    case 'clear':
      store.record(value.world+(value.flying?'a':'g'),value.medals,value.seconds)
      panel.clear(value,r)
      input.rumble(60,.4)
      break
    case 'banner':
      if(value.startsWith('ROLL!'))value=courses[r.world].hint||value
      write('notice',value)
      $('notice').classList.toggle('alarm',value.startsWith('WARNING'))
      messageUntil=r.time+(r.phase==='land'?3:r.phase==='play'?2.25:1.29)
      break
    case 'toast':
      if(value==='GULP READY!')value+=device==='touch'?'　右の GULP':'　[X] で丸呑み'
      write('toast',value);toastUntil=r.time+1.6
      break
    case 'points':{
      const [x,y,size]=view.screen(pt),pop=document.createElement('b')
      pop.textContent=value
      if(value.endsWith('秒'))pop.className='extra'
      pop.style.left=x+'px';pop.style.top=(y-.56*size)+'px'
      $('popups').append(pop)
      pop.onanimationend=()=>pop.remove()
      break
    }
    case 'audio':
      sound.fx(value,r.collected)
      if(value==='boom'||value==='clack')input.rumble(45,.45)
      break
    case 'win':{
      state='win';sound.setMode('win',2)
      $('hud').hidden=true;$('tools').hidden=true
      write('finishMessage',r.practice?'練習プレイ完走！':courses.length+'の島をめぐって、ただいま！')
      const m=Math.floor(r.runTime/60),s=String(Math.floor(r.runTime%60)).padStart(2,'0'),n=r.medals
      const all=courses.length*6,rank=n>=.85*all?'S':n>=.65*all?'A':n>=.4*all?'B':'C'
      $('rank').hidden=r.practice
      $('rank').innerHTML='<b>'+rank+'</b><span><svg><use href="#medal"/></svg>'+n+' / '+all+'</span>'
      write('total',digits(r.score))
      $('details').innerHTML='タイム '+m+'分'+s+'秒　クリアボーナス +'+r.bonus+'<br>丸呑み '+r.eaten+'体　アイテム '+r.collected+'個　やりなおし '+r.resets+'回'
      if(!r.practice){
        store.campaign=null
        if(r.score>best){best=r.score;store.best=best;write('record',digits(best));$('details').innerHTML+='<br>★ NEW HI-SCORE ★'}
      }
      open('result');break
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
  showAltitude(r,view);panel.frame(r,view)
  write('tip',panel.busy?'':hint.frame(r))
  if(r.time>messageUntil)write('notice','')
  if(r.time>toastUntil)write('toast','')
  sound.hurry=r.phase==='play'&&(r.flying?!!r.level.boss?.on:r.clock<=10)
  if(ready&&r.target&&r.phase==='play'){
    const [x,y,size]=view.screen(r.target)
    $('marker').style.cssText='display:block;left:'+x+'px;top:'+y+'px;width:'+size*1.62+'px;height:'+size*1.62+'px'
  }else $('marker').style.display='none'
}

// Arrow keys, a gamepad or the pointer: every screen answers to all of them.
const choices=()=>[...(dialogs.length?$(dialogs.at(-1)):$('title')).querySelectorAll('button,input')].filter(b=>b.offsetParent)
function landing(){
  const id=dialogs.at(-1)
  if(!id)return state==='title'?$($('resumeRun').hidden?'start':'resumeRun'):null
  return $(firstButton[id])??choices()[0]
}
function menu(action){
  if(action==='mute')return $('audio').click()
  if(action==='back')return back()
  if(playing())return
  document.body.dataset.nav='on'
  const id=dialogs.at(-1),list=choices(),now=document.activeElement,i=list.indexOf(now)
  if(id==='atlas'&&action in steps){
    const columns=getComputedStyle($('ports')).gridTemplateColumns.split(' ').length
    if(list.includes(now))now.blur()
    selectPort(steps[action]*(action==='up'||action==='down'?columns:1))
    return sound.fx('tick')
  }
  if(action==='alt')return id==='atlas'?$('flyStart').click():undefined
  if(action==='ok')return (i<0?landing():now)?.click()
  if(now?.type==='range'&&(action==='left'||action==='right')){
    action==='left'?now.stepDown():now.stepUp()
    return now.dispatchEvent(new Event('input'))
  }
  const next=i<0?landing():list[(i+(steps[action]>0?1:-1)+list.length)%list.length]
  next?.focus()
  next?.scrollIntoView?.({block:'nearest'})
}
const steps={left:-1,right:1,up:-1,down:1}
window.addEventListener('pointerdown',()=>{delete document.body.dataset.nav})
function click(id,fn){$(id).onclick=()=>{sound.unlock();sound.fx('tick');fn();if(!document.body.dataset.nav)$(id).blur()}}
click('start',()=>launch());click('again',()=>launch())
click('resumeRun',()=>launch(store.campaign))
click('select',()=>{open('atlas');selectPort()})
click('how',()=>open('manual'));click('info',()=>open('manual'))
click('options',()=>open('settings'));click('pauseOptions',()=>open('settings'))
click('pause',pause);click('resume',resume);click('retry',retry)
click('reload',()=>location.reload())
for(const b of document.querySelectorAll('.back'))b.onclick=()=>{sound.unlock();sound.fx('tick');back()}
for(const b of document.querySelectorAll('.home'))b.onclick=title
click('audio',()=>{muted=!muted;audio()})
if(!document.fullscreenEnabled)$('full').hidden=true
click('full',async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{$('full').hidden=true}
})
document.addEventListener('fullscreenchange',()=>icon('full',document.fullscreenElement?'shrink':'expand'))
window.addEventListener('blur',()=>{pause();input.clear()})
window.addEventListener('resize',()=>{
  if(state==='game'&&game)panel.resize(game)
  if(dialogs.at(-1)==='atlas')selectPort()
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)pause()
  sound.pause(document.hidden||state==='game'&&dialogs.length>0)
})
device=document.body.dataset.device=matchMedia('(pointer:coarse)').matches?'touch':'keys'
title()
// The first island is ready before anyone presses start.
window.requestIdleCallback?.(()=>survey(0))
mainLoop(performance.now())
function mainLoop(now){
  requestAnimationFrame(mainLoop)
  input.poll(now)
  if(!playing())return
  const dt=clamp((now-lastTime)/1000,0,.085);lastTime=now
  const command=input.read(game.flying)
  elapsed+=dt
  while(elapsed>=1/120&&state==='game'){
    game.step(1/120,command)
    elapsed-=1/120;command.hop=command.bite=false
    input.spend()
  }
  if(state==='game'){view.draw(game,dt);hud()}
}
