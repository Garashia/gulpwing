// The screen around the movie: the opening, chapter cards, the controls and the
// end roll. Nothing watched here is ever saved as the player's own.
import {reel,tricks,LEGS,STEP} from './reel.js'
import {tapes} from './film.js'
import {MACRO,unpack} from './tape.js'
import {courses,clamp} from './levels.js'
import {chart,landmarks,survey,features,rank} from './atlas.js'

const OPENING=3.4,SPEEDS=[1,2,4]
const TRICKS={pipes:'パイプでワープ',cannons:'射出台でひとっ飛び'}
const two=n=>String(n).padStart(2,'0')
const clockface=s=>Math.floor(s/60)+':'+two(Math.floor(s%60))
const medalIcons=m=>[0,1,2].map(i=>'<svg class="'+(m?.[i]?'won':'')+'"><use href="#medal"/></svg>').join('')

// stage: what main.js shares — the event handler, the renderer and the screens.
export function cinema($,{sound,click,events,draw,forget,busy,open,close}){
  let film,results=[],hurt=0,speed=1,elapsed=0,paused=false,target=null,from=0,hold=0,since=0,idle=0,ended=false,scroll=null,pending=null

  // Take-offs and landings add a few seconds to every island.
  const length=tapes.reduce((n,t)=>n+unpack(t).length*MACRO*STEP,0)+3.7*courses.length
  $('runningTime').textContent='全12島ノーカット 約'+Math.round(length/60)+'分　2倍速・4倍速もあります'
  const strip=$('strip')
  strip.innerHTML=courses.map((c,i)=>'<button aria-label="'+(i+1)+'番目の島 '+c.name+'へ">'+(i+1)+'</button>').join('')
  function mark(leg){
    for(const [i,b] of [...strip.children].entries()){
      b.classList.toggle('done',i<leg>>1)
      b.classList.toggle('half',i===leg>>1&&leg%2===1)
      b.setAttribute('aria-current',String(i===leg>>1))
    }
    $('reelNext').disabled=leg>=LEGS-1
  }
  function controls(){
    $('reelPlay').querySelector('use').setAttribute('href',paused?'#play':'#halt')
    $('reelPlay').setAttribute('aria-label',paused?'再生':'一時停止')
    $('reelSpeed').textContent='×'+speed
    $('deck').classList.toggle('paused',paused)
  }
  function wake(){
    idle=0
    $('deck').classList.remove('idle')
  }
  for(const name of ['pointermove','pointerdown','keydown'])window.addEventListener(name,wake)

  function make(){
    return reel((event,value,point,run)=>{
      if(event==='load')since=run.time
      if(event==='clear')results[2*value.world+Number(value.flying)]=value
      if(event==='hurt')hurt++
      // While skipping ahead, the film runs with the screen and sound off.
      if(target!==null)return
      events(event,value,point,run)
      if(event==='clear')$('chapter').classList.remove('show')
      if(event==='load')chapter(run)
    })
  }
  // What this leg is about, in one line.
  function preview(run){
    if(run.flying)return run.level.boss?'要塞ロボが待ちうける！':'かべの穴をくぐって要塞を抜けろ'
    const notes=features(run.world).filter(n=>!n.startsWith('近道')).slice(0,3)
    const trick=TRICKS[tricks[2*run.world]]
    if(trick)notes.push('最速ルートは'+trick)
    return notes.join('・')||'ノーダメージで駆け抜けろ'
  }
  // A new leg has its card ready. It is shown once the screen is free: after
  // the opening titles and after the report on the last leg.
  function chapter(run){
    pending=run
    mark(2*run.world+Number(run.flying))
  }
  function announce(){
    const run=pending,c=courses[run.world],card=$('chapter')
    pending=null
    $('chapterNo').textContent=(run.flying?'AIRWAY ':'ISLAND ')+two(run.world+1)+' / '+courses.length
    $('chapterName').textContent=run.flying?c.flight:c.name
    $('chapterNote').textContent=preview(run)
    card.hidden=false
    card.classList.remove('show');void card.offsetWidth;card.classList.add('show')
  }
  function raise(){hold=0;$('opening').hidden=true}

  function start(){
    results=[];hurt=0;speed=1;elapsed=0;paused=ended=false;target=null;hold=OPENING;scroll=null
    $('cinema').hidden=false
    $('opening').hidden=false
    $('seeking').hidden=true
    $('deck').hidden=false
    film=make()
    mark(0);controls();wake()
  }
  function stop(){
    film=null;target=pending=null;ended=false
    $('cinema').hidden=true
    $('chapter').classList.remove('show')
  }
  function toggle(){
    if(ended||target!==null)return
    if(hold>0)raise()
    else paused=!paused
    sound.pause(paused)
    controls();wake()
  }
  function pace(step){
    const i=SPEEDS.indexOf(speed)
    speed=SPEEDS[(i+step+SPEEDS.length)%SPEEDS.length]
    controls();wake()
  }
  // Jump to the start of a leg. The film can only run forwards, so going back
  // means starting over and skipping to the place.
  function seek(leg){
    if(ended)return
    leg=clamp(leg,0,LEGS-1)
    hold=0;elapsed=0
    target=leg
    if(leg<=film.leg){hurt=0;film=make()}
    from=film.leg
    $('opening').hidden=true
    $('chapter').classList.remove('show');pending=null
    sound.hurry=false
    mark(leg);wake()
  }
  // Like a video player: first back to the start of this leg, then the last one.
  function previous(){
    if(target!==null)return seek(target-1)
    seek(film.run.time-since>3?film.leg:film.leg-1)
  }
  const next=()=>seek((target??film.leg)+1)

  function skipping(){
    if(!film.skip(target,14)){
      $('seeking').hidden=false
      $('seekName').textContent=(target%2?'AIRWAY ':'ISLAND ')+two((target>>1)+1)+' まで'
      $('seekFill').style.width=100*(film.leg-from)/Math.max(1,target-from)+'%'
      return
    }
    target=null;elapsed=0
    $('seeking').hidden=true
    forget()
    events('load',undefined,film.run.p,film.run)
    chapter(film.run)
    sound.pause(paused)
    draw(0)
  }
  function frame(dt){
    if(!film)return
    if(ended)return roll(dt)
    if(target!==null)return skipping()
    if(hold>0){
      if((hold-=dt)<=0)raise()
      return draw(dt)
    }
    if(!paused){
      idle+=dt
      if(idle>3)$('deck').classList.add('idle')
      elapsed+=dt*speed
      while(elapsed>=STEP&&!film.done){film.step();elapsed-=STEP}
      // The last step raises the curtain; leave the final frame behind it.
      if(film.done)return
    }
    draw(paused?0:dt*speed)
    if(pending&&!busy())announce()
  }

  function finale(run){
    ended=true;pending=null
    scroll=-2.5 // a moment before the names move
    $('deck').hidden=true
    $('chapter').classList.remove('show')
    const islands=courses.map((c,i)=>{
      const [land,air]=[results[2*i],results[2*i+1]]
      return '<li><canvas aria-hidden="true"></canvas><div><small>ISLAND '+two(i+1)+'</small><b>'+c.name+'</b><small>'+c.flight+'</small>'+
        '<span class="medals">'+medalIcons(land?.medals)+medalIcons(air?.medals)+'</span>'+
        '<em>地上 '+clockface(land?.seconds??0)+'　空路 '+clockface(air?.seconds??0)+'</em></div></li>'
    }).join('')
    $('roll').innerHTML='<p class="tally"><b>全12島クリア！</b>ランク '+rank(run.medals)+'　メダル '+run.medals+' / '+courses.length*6+
      '<br>タイム '+clockface(run.runTime)+'　SCORE '+String(run.score).padStart(6,'0')+'<br>被弾 '+hurt+'回　丸呑み '+run.eaten+'体　アイテム '+run.collected+'個</p>'+
      '<ol>'+islands+'</ol>'+
      '<dl><dt>主演</dt><dd>ビー玉（飛行機と二役）</dd><dt>敵役</dt><dd>島のみなさん　要塞ロボ 3体</dd><dt>操縦</dt><dd>何度も巻き戻して見つけた操作テープ</dd><dt>撮影</dt><dd>すべてプログラム。録画は1コマもありません</dd></dl>'+
      '<p class="thanks">ごらんいただき<br>ありがとうございました！</p>'
    open('finale')
    for(const [i,canvas] of [...$('roll').querySelectorAll('canvas')].entries()){
      const level=survey(i),plot=chart(canvas,level,courses[i].theme,2)
      if(plot)landmarks(plot,level)
    }
    $('rollWindow').scrollTop=0
  }
  // The names drift past until the viewer takes hold of the list.
  function roll(dt){
    const box=$('rollWindow')
    if(scroll===null)return
    scroll=scroll<0?Math.min(0,scroll+dt):scroll+dt*46
    if(scroll>0)box.scrollTop=scroll
    if(scroll>box.scrollHeight-box.clientHeight)scroll=null
  }
  for(const name of ['pointerdown','wheel'])$('rollWindow').addEventListener(name,()=>{scroll=null},{passive:true})

  click('reelPlay',toggle)
  click('opening',toggle)
  click('reelPrev',previous)
  click('reelNext',next)
  click('reelSpeed',()=>pace(1))
  click('reelExit',close)
  for(const [i,b] of [...strip.children].entries())b.onclick=()=>{
    sound.unlock();sound.fx('tick')
    seek(2*i)
    if(!document.body.dataset.nav)b.blur()
  }
  // Keys and gamepads work the player like a video.
  function menu(action){
    wake()
    if(action==='ok')toggle()
    else if(action==='left')previous()
    else if(action==='right')next()
    else if(action==='up')pace(1)
    else if(action==='down')pace(-1)
    else if(action==='alt')pace(1)
  }
  return {start,stop,frame,finale,menu,toggle,get paused(){return paused}}
}
