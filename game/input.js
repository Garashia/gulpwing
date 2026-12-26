// Keyboard, touch and gamepad share one reading per frame. Menus receive
// plain actions, so every screen works with all three.
import {settings} from './settings.js'
const {hypot,min,max,abs,atan2,cos,sin,PI,round}=Math

// Turn a direction on screen into one on the tilted ground. Directions close to
// the two axes of the course snap to them, which keeps narrow paths comfortable.
export function toGround(u,v){
  const size=min(1,hypot(u,v))
  if(!size)return [0,0]
  let angle=atan2(.329*u+.868*v,.572*u-.497*v)
  const axis=round(angle/(PI/2))*PI/2
  if(abs(angle-axis)<.26)angle=axis
  return [size*cos(angle),size*sin(angle)]
}
const arrows={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}
const buttons=[[0,'ok'],[1,'back'],[2,'alt'],[9,'start'],[12,'up'],[13,'down'],[14,'left'],[15,'right']]
export function controls($,{playing,menu,device}){
  const keys=new Set(),pad=$('pad'),before=[]
  let id,stickX=0,stickY=0,hop=false,bite=false,fire=false,brake=false,padX=0,padY=0,padFire=false,padBrake=false,repeat=0
  const release=()=>{id=undefined;stickX=stickY=0;$('stick').style.transform=''}
  function clear(){
    keys.clear();release()
    hop=bite=fire=brake=padFire=padBrake=false;padX=padY=0
  }
  window.addEventListener('keydown',e=>{
    const k=e.code,typing=e.target.type==='range'
    if(e.metaKey||e.altKey||e.ctrlKey)return
    if(e.target.tagName==='BUTTON'&&['Enter','Space'].includes(k)&&!playing())return
    if(typing&&['ArrowLeft','ArrowRight'].includes(k))return
    if(['Space','Enter'].includes(k)||arrows[k])e.preventDefault()
    if(e.repeat&&(playing()||!arrows[k]))return
    device('keys')
    if(k==='KeyM')return menu('mute')
    if(k==='Escape')return menu('back')
    if(k==='KeyP')return menu('pause')
    if(!playing()){
      if(arrows[k])menu(arrows[k])
      else if(k==='Enter'||k==='Space')menu('ok')
      else if(k==='KeyF')menu('alt')
      return
    }
    keys.add(k)
    if(k==='Space'||k==='KeyZ')hop=true
    if(k==='KeyX')bite=true
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  function steer(e){
    if(id!==e.pointerId)return
    const b=pad.getBoundingClientRect(),r=b.width*.32
    const x=(e.clientX-b.left-b.width/2)/r,y=(e.clientY-b.top-b.height/2)/r,m=hypot(x,y),k=m<.14?0:1/max(1,m)
    stickX=x*k;stickY=-y*k
    $('stick').style.transform='translate('+stickX*r+'px,'+(-stickY*r)+'px)'
  }
  pad.onpointerdown=e=>{if(id==null){device('touch');id=e.pointerId;pad.setPointerCapture(id);steer(e)}}
  pad.onpointermove=steer
  pad.onlostpointercapture=e=>{if(e.pointerId===id)release()}
  $('jump').onpointerdown=e=>{device('touch');$('jump').setPointerCapture(e.pointerId);fire=hop=true}
  $('jump').onlostpointercapture=()=>{fire=false}
  $('brake').onpointerdown=e=>{device('touch');$('brake').setPointerCapture(e.pointerId);brake=true}
  $('brake').onlostpointercapture=()=>{brake=false}
  $('bite').onpointerdown=()=>{device('touch');bite=true}

  function poll(now){
    const g=[...navigator.getGamepads?.()||[]].find(g=>g?.connected&&g.mapping==='standard')??null
    if(!g)return
    const on=i=>!!g.buttons[i]?.pressed,[ax=0,ay=0]=g.axes,m=hypot(ax,ay),k=m<.2?0:min(1,(m-.2)/.7)/m
    const active=k||g.buttons.some(b=>b.pressed)
    if(active)device('pad')
    if(playing()){
      padX=ax*k+on(15)-on(14);padY=-ay*k+on(12)-on(13)
      padFire=on(0)||on(7);padBrake=on(4)||on(5)||on(6)
      if(on(0)&&!before[0])hop=true
      if(on(2)&&!before[2]||on(1)&&!before[1])bite=true
      if(on(9)&&!before[9])menu('back')
    }else{
      for(const [i,action] of buttons)if(on(i)&&!before[i])menu(action==='start'?'ok':action)
      // The stick walks through menus as well, with a calm repeat.
      if(k*m<.5)repeat=0
      else if(now>repeat){
        repeat=now+(repeat?190:380)
        menu(abs(ax)>abs(ay)?ax>0?'right':'left':ay>0?'down':'up')
      }
    }
    for(let i=0;i<g.buttons.length;i++)before[i]=on(i)
  }
  function rumble(ms,strength){
    if(!settings.rumble)return
    try{
      navigator.vibrate?.(ms)
      for(const g of navigator.getGamepads?.()||[])g?.vibrationActuator?.playEffect?.('dual-rumble',{duration:ms,strongMagnitude:strength,weakMagnitude:strength*.6})
    }catch{}
  }
  const down=(a,b)=>Number(keys.has(a)||keys.has(b))
  function read(flying){
    const kx=down('ArrowRight','KeyD')-down('ArrowLeft','KeyA'),ky=down('ArrowUp','KeyW')-down('ArrowDown','KeyS')
    let [x,y]=!flying&&settings.steer==='screen'?toGround(kx,ky):[kx,ky]
    const [a,b]=!flying&&settings.steer!=='grid'?toGround(stickX+padX,stickY+padY):[stickX+padX,stickY+padY]
    x+=a;y+=b
    const m=max(1,hypot(x,y))
    const input={x:x/m,y:y/m,fire:fire||padFire||!!down('Space','KeyZ'),brake:brake||padBrake||!!down('ShiftLeft','ShiftRight'),hop,bite}
    return input
  }
  return {clear,poll,read,rumble,spend(){hop=bite=false}}
}
