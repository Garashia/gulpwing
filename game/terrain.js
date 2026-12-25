// Ground under the marble. Every tile is a small plane with a height and a tilt
// along both axes, so ramps, bowls and half-pipes share one physics path. A
// second layer lets a lane cross above another. Swells, lifts and vanishing
// tiles only depend on the level clock: drawing and physics cannot disagree.
const {abs,max,min,cos,sin,PI,round,floor}=Math
export const VOID=-99, TALL=1.55, LEDGE=1, STAIR=.35
// Lanes at least this far apart in height cross instead of merging.
const DECK=2.2
export const clamp=(n,l=0,h=1)=>max(l,min(h,n))
export const smooth=t=>clamp(t)**2*(3-2*clamp(t))
export const wrap=(n,m)=>n-m*floor(n/m)
// The x range of a course is limited to ±49 tiles.
export const key=(x,s)=>round(x)+100*round(s)

// Two sets of tiles take turns. Their solid windows overlap for .6 seconds.
export const BLINK=3.8
const beat=(phase,t)=>wrap(t+phase*BLINK/2,BLINK)
export const solid=(phase,t)=>beat(phase,t)<2.5
export const fading=(phase,t)=>beat(phase,t)>1.75

// A hump rolls down the deck and is flattened towards both ends.
export function swell(w,s,t){
  const u=(s-w.s0)/(w.s1-w.s0)
  if(u<=0||u>=1)return 0
  return w.amp*min(1,4*u,4-4*u)*(.5-.5*cos(2*PI*(s-w.speed*t)/w.length))**2
}

// Lifts rest at both ends for a fifth of their period.
function ride(l,t){
  const u=wrap(t/l.period+l.phase,1)
  const k=u<.5?smooth((u-.1)/.3):1-smooth((u-.6)/.3)
  return k
}

export class Terrain{
  constructor(){
    this.cells=new Map();this.over=new Map()
    this.lifts=[];this.waves=[]
    this.time=0;this.low=0
    this.hit={h:VOID,kx:0,slope:0,cell:null,lift:null}
  }
  // Sample a height function over one tile. Central differences keep the seams
  // between neighbouring planes closed on straight and curved ground alike.
  put(x,s,height,tag){
    const h=height(x,s),k=key(x,s),old=this.cells.get(k)
    const c={x:round(x),s:round(s),h,...tag,
      slope:height(x,s+.5)-height(x,s-.5),kx:height(x+.5,s)-height(x-.5,s)}
    this.low=min(this.low,h)
    if(old&&h-old.h>DECK)this.over.set(k,c)
    else if(old&&old.h-h>DECK){
      this.over.set(k,old);this.cells.set(k,c)
    }else this.cells.set(k,c)
    return c
  }
  // The tile at this height, or null where the marble would cross below or above.
  at(x,s,h){
    const k=key(x,s)
    for(const c of [this.cells.get(k),this.over.get(k)])if(c&&abs(c.h-h)<=DECK)return c
    return null
  }
  remove(x,s,h){
    const k=key(x,s),c=this.at(x,s,h)
    if(!c)return
    const upper=this.over.get(k)
    if(c===upper)this.over.delete(k)
    else if(upper){this.cells.set(k,upper);this.over.delete(k)}
    else this.cells.delete(k)
  }
  // y is the centre of the marble. Without it, look down from above.
  cell(x,s,y=Infinity){
    const k=key(x,s),upper=this.over.get(k)
    if(upper&&y>plane(upper,x,s)+.1)return upper
    return this.cells.get(k)
  }
  // Returns one reused object: copy the fields to keep them.
  probe(x,s,y=Infinity){
    const out=this.hit
    out.lift=null;out.kx=out.slope=0
    for(const l of this.lifts)if(abs(x-l.x)<=l.half&&abs(s-l.s)<=l.half&&y>=l.h-.3){
      out.h=l.h;out.cell=null;out.lift=l
      return out
    }
    const c=out.cell=this.cell(x,s,y)
    if(!c||c.blink!==undefined&&!solid(c.blink,this.time)){
      out.h=VOID;out.cell=null
      return out
    }
    out.h=plane(c,x,s);out.kx=c.kx;out.slope=c.slope
    if(c.wave){
      out.h+=swell(c.wave,s,this.time)
      out.slope+=(swell(c.wave,s+.05,this.time)-swell(c.wave,s-.05,this.time))*10
    }
    return out
  }
  floor(x,s,y){return this.probe(x,s,y).h}
  addLift([x0,s0,h0,x1,s1,h1,period=6,phase=0,size=3]){
    const l={from:[x0,s0,h0],to:[x1,s1,h1],period,phase,half:size/2,dx:0,ds:0}
    this.lifts.push(l)
    this.low=min(this.low,h0,h1)
  }
  tick(time){
    this.time=time
    for(const l of this.lifts){
      const k=ride(l,time),{from:a,to:b}=l
      const x=a[0]+(b[0]-a[0])*k,s=a[1]+(b[1]-a[1])*k
      l.dx=l.x===undefined?0:x-l.x;l.ds=l.s===undefined?0:s-l.s
      l.x=x;l.s=s;l.h=a[2]+(b[2]-a[2])*k
    }
  }
  // The tile next door on the same storey, and the drop to it. A positive drop
  // is a cliff, a negative one a wall, Infinity the open sea.
  side(c,dx,ds){
    const k=key(c.x+dx,c.s+ds)
    const edge=c.h+.5*(dx*c.kx+ds*c.slope)
    let next=null,drop=Infinity
    for(const n of [this.cells.get(k),this.over.get(k)]){
      if(!n)continue
      const d=edge-n.h+.5*(dx*n.kx+ds*n.slope)
      if(abs(d)<abs(drop)&&d<DECK+.5&&d>-DECK-.5){next=n;drop=d}
    }
    return {next,drop}
  }
  *tiles(){yield* this.cells.values();yield* this.over.values()}
}
function plane(c,x,s){return c.h+(s-c.s)*c.slope+(x-c.x)*c.kx}

// Rooms are drawn from the north edge down, as on a map. Each character is one
// tile. Digits are stairs the marble can roll up (A to D hold a crystal), = needs
// a jump and # is a wall.
const legend={
  '.':{},'*':{gem:true},'#':{lift:TALL,wall:true},'=':{lift:LEDGE,ledge:true},'+':{lift:LEDGE,ledge:true,gem:true},
  i:{ice:true},I:{ice:true,gem:true},m:{mud:true},M:{mud:true,gem:true},a:{blink:0},b:{blink:1}
}
export function room(terrain,x0,s1,h,rows){
  rows.forEach((row,j)=>[...row].forEach((char,i)=>{
    const x=x0+i,s=s1-j
    terrain.remove(x,s,h)
    if(char===' ')return
    const step='ABCD'.indexOf(char)+1
    const tag=legend[char]??{lift:STAIR*(step||Number(char)),stair:true,gem:step>0}
    const y=h+(tag.lift||0)
    terrain.put(x,s,()=>y,{...tag,room:true})
  }))
}
// Dishes and domes: positive heights rise, negative ones sink.
export function mound(terrain,cx,cs,r,height,h,tag){
  const shape=(x,s)=>h+height*(.5+.5*cos(PI*min(1,Math.hypot(x-cx,s-cs)/r)))
  for(let x=cx-r;x<=cx+r;x++)for(let s=cs-r;s<=cs+r;s++)
    terrain.put(x,s,shape,{room:true,...tag})
}
// A plane between two opposite edges. Its long axis is 'x' or 's'.
export function ramp(terrain,x0,s0,x1,s1,h0,h1,axis='s',tag){
  const [a,b]=axis==='x'?[x0-.5,x1+.5]:[s0-.5,s1+.5]
  const shape=(x,s)=>h0+(h1-h0)*clamp(((axis==='x'?x:s)-a)/(b-a))
  for(let x=x0;x<=x1;x++)for(let s=s0;s<=s1;s++)terrain.put(x,s,shape,{room:true,...tag})
}
export function waveDeck(terrain,x0,s0,x1,s1,h,amp=1,speed=2,length=6){
  const wave={x0,x1,s0:s0-.5,s1:s1+.5,h,amp,speed,length}
  terrain.waves.push(wave)
  for(let x=x0;x<=x1;x++)for(let s=s0;s<=s1;s++)terrain.put(x,s,()=>h,{room:true,wave})
}
