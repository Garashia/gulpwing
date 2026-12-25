// One short explanation, the first time a player comes close to something new.
import {settings,store} from './settings.js'
const {hypot,abs}=Math
export const lessons={
  lock:'緑の床をふむと、2マス先のゲートが開く',
  piston:'つき出すピストン。引っこんだ側をすり抜けよう',
  bumper:'バンパーに当たると強くはじかれる',
  pulse:'光った瞬間にのると、はね上がる床',
  belt:'矢印の向きに流れるコンベア',
  wind:'横風の橋。風上にスティックをたおし続けよう',
  ice:'氷の上はすべる。早めに曲がり、ブレーキは長めに',
  magnet:'磁石のレーン。まん中に引き寄せてくれる',
  key:'鍵をふむと、近道の扉がしばらく開く。急ごう',
  press:'プレス機。ふるえたら落ちる合図、上がった直後に走り抜けよう',
  vacuum:'吸いこみ口。風が止まっている間に通り抜けよう',
  slime:'酸だまり。はい回る先を読んで反対側へ',
  spring:'ピンクの床は自動ジャンプ台。まっすぐ走りこもう',
  boost:'青い床で一気に加速',
  pipe:'パイプに入ると、出口まで一直線',
  cannon:'射出台にのると、的まで大ジャンプ',
  lift:'動く床。むかえに来るまで、ふちで待とう',
  wave:'大波の床。波の背にのって進もう',
  blink:'消える床。点滅したら次の色へ移ろう',
  ledge:'白い段は、ジャンプで飛びのれる',
  mud:'ぬかるみではスピードが半分になる',
  steelie:'ライバルの黒玉。ぶつけて島から落とせば +500',
  hopper:'スプリングの怪物。はねた下をくぐり抜けよう',
  clock:'時計を取ると、残り時間が10秒ふえる',
  shortcut:'金の道は近道。せまいぶん、早い',
  gate:'GATE SCOPE に、かべの穴と自機の位置が映る',
  move:'動く穴。点線は、着くころの位置',
  tank:'緑のタンクを撃つと、燃料が回復する',
  turret:'砲台はねらって撃ってくる。止まらず動こう',
  silo:'サイロは真上へミサイルを打ち上げる',
  radar:'レーダー基地をこわすと +1000',
  open:'ここから先は床がない。高度計とスコープをたよりに飛ぼう',
  squad:'編隊を全滅させると +1000',
  boss:'むねが開いている間に、青いコアを撃とう'
}
// The kind of thing the player is about to meet, nearest first.
export function upcoming(run,known){
  const {p,level:L}=run,open=kind=>!known.has(kind)
  let best=null,near=Infinity
  const see=(kind,d,reach)=>{if(d<reach&&d<near&&open(kind)){best=kind;near=d}}
  if(run.flying){
    if(L.boss?.on)see('boss',0,1)
    for(const [a] of L.open)if(a>p.s-2)see('open',a-p.s,16)
    const wall=L.walls.find(w=>w.s>p.s)
    if(wall)see(wall.move?'move':'gate',wall.s-p.s,20)
    for(const t of L.targets)if(!t.gone&&t.s>p.s+4)see(t.kind,t.s-p.s,19)
    for(const e of L.enemies)if(e.squad&&!e.gone&&e.s>p.s)see('squad',e.s-p.s,20)
    return best
  }
  const from=(x,s,y)=>hypot(x-p.x,s-p.s,(y-p.y)*2)
  for(const m of L.machines)see(m.kind,from(m.x,m.s,m.y)-m.width*.2,m.kind==='door'?0:6.2)
  for(const q of L.pads)see(q.spring?'spring':'boost',from(q.x,q.s,q.y),6)
  for(const q of L.pipes)see('pipe',from(q.points[0].x,q.points[0].s,q.points[0].y),6)
  for(const q of L.cannons)see('cannon',from(q.x,q.s,q.y),6)
  for(const l of L.lifts)for(const q of [l.from,l.to])see('lift',hypot(q[0]-p.x,q[1]-p.s),6)
  for(const e of L.enemies)if(!e.gone&&e.kind>2)see(['steelie','hopper'][e.kind-3],from(e.x,e.s,e.y),8)
  for(const g of L.gems)if(g.time&&!g.gone)see('clock',from(g.x,g.s,g.y),7)
  for(let i=1;i<6;i+=2)for(const [x,s] of [[i,0],[-i,0],[0,i],[0,-i]]){
    const c=L.cell(p.x+x,p.s+s,p.y+.8)
    if(!c||abs(c.h-p.y)>2)continue
    see(c.wave?'wave':c.blink!==undefined?'blink':c.mud?'mud':c.ledge?'ledge':c.shortcut?'shortcut':c.ice?'ice':'',i,c.wave||c.blink!==undefined?6:4)
  }
  return best
}
// Returns the text to show, or an empty string. Asks only a few times a second.
export function tutor(){
  let text='',until=0,next=0,waiting=null
  return {
    reset(){text='';until=next=0;waiting=null},
    frame(run){
      const t=run.time
      if(text&&(t>until||run.phase!=='play'))text=''
      if(!settings.hints||run.phase!=='play'||t<next||text)return text
      next=t+.2
      const kind=upcoming(run,store.seen)
      // Boosters and the like pass quickly, so a short glimpse is not enough.
      if(kind&&kind===waiting){
        store.learn(kind)
        text=lessons[kind];until=t+4.2;next=t+5.4;waiting=null
      }else waiting=kind
      return text
    }
  }
}
