import * as T from 'three'
import {prop} from './props.js'
import {drawMachines} from './machines.js'
import {TALL} from './terrain.js'
import {drawDecks} from './decks.js'
import {hole} from './altitude.js'
import {project} from './map.js'
import {courses} from './levels.js'
const {abs,sin,cos,PI,min,max}=Math
const cache=new Map()
const white=0xfffae1,red=0xff3d4b, yellow=0xffd635,ink=0x163967
const staticMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
const palettes=[
 [0xfff3cd,0x63dfc0,0x168fa0,0x246197,0x113970,0x48edf6,0x87e463,0x349d71],
 [0xffefcc,0xffaa94,0xb74971,0x783a83,0x4d275b,0xffce47,0xffb468,0xc85a67],
 [0x969ee9,0x5561bc,0x554498,0x372d71,0x211747,0x59fff5,0x6bd5ef,0x385095]
]
function paint(hex){
  if(!cache.has(hex))cache.set(hex,new T.Color(hex))
  return cache.get(hex)
}
// Batch all flat scenery with baked, palette-specific face lighting.
class Shapes{
  constructor(){this.vertices=[];this.colors=[];this.indices=[]}
  face(c,a,b,d,e,f=1){
    const n=this.vertices.length/3, {r,g,b:blue}=paint(c)
    for(const point of e?[a,b,d,e]:[a,b,d]){
      this.vertices.push(...point)
      this.colors.push(r*f,g*f,blue*(.2+.8*f))
    }
    this.indices.push(n,n+1,n+2)
    if(e)this.indices.push(n+2,n+3,n)
  }
  // The top follows a tilted tile: slope climbs to the north, kx to the east.
  box(c,x,y,s,w,h,d,slope=0,kx=0){
    const L=x-w/2,R=x+w/2,F=-s+d/2,B=-s-d/2
    const bottom=y-h/2,top=y+h/2,lift=slope*d/2,tilt=kx*w/2
    const a=[L,top-lift-tilt,F],b=[R,top-lift+tilt,F],m=[R,top+lift+tilt,B],n=[L,top+lift-tilt,B]
    const A=[L,bottom-lift-tilt,F],C=[R,bottom-lift+tilt,F],M=[R,bottom+lift+tilt,B],N=[L,bottom+lift-tilt,B]
    // Slopes catch the light from the west and the south, so hills read as hills.
    const sun=slope||kx?max(.55,min(1.22,(1+.62*kx-.46*slope)/Math.sqrt(1+slope*slope+kx*kx))):1
    this.face(c,a,b,m,n,sun)
    if(h<=0)return
    this.face(c,a,b,C,A,.76)
    this.face(c,b,m,M,C,.49)
    this.face(c,m,n,N,M,.53)
    this.face(c,n,a,A,N,.88)
    this.face(c,A,C,M,N,.32)
  }
  arrow(c,x,y,s,dx,ds,size,slope=0,kx=0){
    const point=(a,b)=>[x+size*(ds*a+dx*b),y+slope*size*(ds*b-dx*a)+kx*size*(ds*a+dx*b),-s-size*(ds*b-dx*a)]
    for(const dir of [-1,1])this.face(c,point(0,.62),point(dir*.86,.04),point(dir*.86,-.45),point(0,.13))
  }
  build(root){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setIndex(this.indices)
    const m=new T.Mesh(g,staticMat);m.userData.disposable=true;root.add(m)
    return m
  }
}
const edge=[[1,0],[0,1],[-1,0],[0,-1]]
// Split long routes into independently culled meshes. During the approach,
// build the nearest floor first, then spread the rest over subsequent frames.
const ice=[0xdffcff,0x9be6fb],mud=[0x8f6142,0x7c5236],gilt=[0xffe183,0xffb33e]
// A cliff hangs from the south or east edge of a tile. Those two sides face the
// camera. Its courses of stone show how far down the next floor is.
function cliff(batch,c,dx,ds,drop,P){
  const {x,s,h,slope,kx}=c,open=drop===Infinity,depth=open?2.1:drop
  const out=.5,a=dx?[out,-.5]:[-.5,-out],b=dx?[out,.5]:[.5,-out]
  const at=(q,y,push=0)=>[x+q[0]+dx*push,h+q[0]*kx+q[1]*slope-y,-(s+q[1]+ds*push)]
  const f=dx?.52:.8
  const band=(color,from,to,push)=>batch.face(color,at(a,from,push),at(b,from,push),at(b,to,push),at(a,to,push),f)
  band(P[3],0,depth,0)
  for(let y=.32;y<depth-.1;y+=.42)band(P[2],y,min(depth,y+.3),.008)
  band(open?P[5]:0xfff3d0,.17,.25,.014)
  if(open){
    const taper=(q,y,k)=>[x+q[0]*k,h-y,-(s+q[1]*k)]
    batch.face(P[4],at(a,depth),at(b,depth),taper(b,depth+.62,.5),taper(a,depth+.62,.5),f*.8)
  }
}
function* pavement(root,L,P){
  const blocks=new Map()
  for(const c of L.tiles()){
    const key=Math.floor(c.x/12)+','+Math.floor(c.s/12)
    if(!blocks.has(key))blocks.set(key,[])
    blocks.get(key).push(c)
  }
  // Walls of one maze share a mesh, which turns to glass around the marble.
  L.glass=[]
  for(const c of L.tiles())if(c.wall){
    let g=L.glass.find(g=>c.x>g.l-6&&c.x<g.r+6&&c.s>g.b-6&&c.s<g.t+6)
    if(!g)L.glass.push(g={l:c.x,r:c.x,b:c.s,t:c.s,top:c.h,see:1,batch:new Shapes()})
    g.l=min(g.l,c.x);g.r=max(g.r,c.x);g.b=min(g.b,c.s);g.t=max(g.t,c.s)
    c.glass=g
  }
  for(const cells of blocks.values()){
    const floor=new Shapes()
    for(const c of cells){
      const batch=c.glass?.batch??floor
      const {x,h,s,slope:k,kx}=c,odd=abs(x+s)%2
      if(c.blink!==undefined)continue
      if(!c.wave){
        batch.box(P[2],x,h-.25,s,1,.42,1,k,kx)
        const tiles=c.shortcut?gilt:c.ice?ice:c.mud?mud:c.wall?[P[5],P[3]]:c.ledge?[0xffffff,0xffe9b8]:P
        batch.box(tiles[odd],x,h-.052,s,.987,.104,.987,k,kx)
        if(c.ice){
          const gloss=(o,w)=>batch.face(white,...[[-.4,-.36],[-.4+w,-.36],[.1+w,.36],[.1,.36]].map(([a,b])=>[x+a+o,h+.008+(a+o)*kx+b*k,-s-b]))
          gloss(odd*.14,.1);if(odd)gloss(.36,.05)
        }else if(c.mud)for(const [a,b] of [[-.2,.18],[.23,-.12]])batch.box(0x5f3c28,x+a,h+.01,s+b,.3,0,.16)
        else if(c.wall){
          floor.box(P[4],x,h-TALL-.05,s,1,.1,1)
          batch.box(P[4],x,h+.012,s,.66,0,.66);batch.box(P[2],x,h+.02,s,.5,0,.5)
        }else batch.box(0xfff9df,x,h-.013-.454*k,s-.454,.945,.029,.034,k,kx)
      }
      for(const [dx,ds] of edge){
        const {next,drop}=L.side(c,dx,ds)
        if(drop<.12)continue
        // Neighbouring vanishing tiles are separate islands with their own sides.
        const free=!next||next.blink!==undefined
        if(dx>0||ds<0)cliff(batch,c,dx,ds,free?Infinity:drop,P)
        if(!free&&!c.ledge&&!c.wall||c.wave)continue
        const rim=(color,out,off,y,w,height,len)=>{
          const sx=x+dx*out-ds*off,ss=s+ds*out+dx*off
          batch.box(color,sx,h+y+(ss-s)*k+(sx-x)*kx,ss,dx?w:len,height,dx?len:w,k,kx)
        }
        if(free)rim(odd?white:red,.455,0,-.069,.22,.205,1)
        else rim(c.wall?P[5]:yellow,.46,0,-.03,.12,.1,1)
      }
    }
    floor.build(root)
    yield
  }
  for(const g of L.glass){
    g.mesh=g.batch.build(root)
    g.mesh.material=staticMat.clone()
    g.mesh.userData.ownMaterial=true
  }
}
function ground(batch,L,P,add,root){
  for(const r of L.rails){
    const {dx,ds,x,s,h}=r
    const n=Math.floor((r.r-.25)/.54)
    for(let j=-n;j<=n;j++){
      const a=x+j*.54*ds,b=s-j*.54*dx
      if(!(j%2))batch.box(ink,a,h+.22,b,.18,.44,.18)
      batch.box(j%2?red:white,a,h+.38,b,dx?.21:.54,.21,dx?.54:.21)
      if(abs(j)===n)batch.box(yellow,a,h+.535,b,.21,.11,.21)
    }
  }
  for(const q of L.pads){
    const {x,s,y,dx,ds,r,spring}=q,{slope:k,kx}=L.at(x,s,y)
    const tint=spring?0xff4771:0x038acf
    const stripe=(c,w,d,h)=>batch.box(c,x,y+h,s,dx?d:w,0,dx?w:d,k,kx)
    stripe(ink,2*r+1,1.01,.013)
    stripe(tint,2*r+.89,.83,.022)
    for(let j=-r;j<=r;j++){
      batch.arrow(spring?0xffef46:0x86fffb,x+ds*j,y+.033,s-dx*j,dx,ds,.48,k,kx)
    }
  }
  for(const q of L.turns){
    const {x,s,h,dx,ds}=q,c=L.at(x+dx,s+ds,h)
    // Domes, stairs and holes need no arrow painted into thin air.
    if(!c||abs(c.h-h)>.05||c.slope||c.kx)continue
    for(let i=0;i<2;i++){
      const a=x+dx*(i*.61+.57),b=s+ds*(i*.61+.57)
      batch.arrow(P[4],a,h+.022,b,dx,ds,.81)
      batch.arrow(q.shortcut?yellow:0xfffbec,a,h+.03,b,dx,ds,.61)
    }
  }
  for(const q of L.checks){
    const {x,s,h,r}=q,e=r+.25
    for(const a of [-1,1])for(const b of [-1,1]){
      const c=L.at(Math.round(x+e*a),Math.round(s+e*b),h)
      if(c&&!c.wall)add('buoy',x+e*a,c.h,s+e*b,.83)
    }
    for(const [dx,ds] of edge)for(let j=-r;j<=r;j++){
      const X=x+dx*e+abs(ds)*j,S=s+ds*e+abs(dx)*j,c=L.at(Math.round(X),Math.round(S),h)
      if(c&&!c.wall&&c.blink===undefined)batch.box(0x35faff,X,L.floor(X,S,c.h+.6)+.016,S,dx?.125:1,0,dx?1:.125,c.slope,c.kx)
    }
  }
  for(const d of [-1,1]){
    add('flag',d*2.17,0,1.45,1.05)
    add('buoy',d*2.14,0,-1.81)
  }
  const {x,s,h}=L.goal
  for(let i=-4;i<=4;i++)for(let j=0;j<2;j++)batch.box((i+j)%2?ink:white,x+i*.51,h+.015,s-1.1+j*.51,.51,0,.51)
  for(const a of [-1,1]){
    const X=x+2.09*a
    for(let j=0;j<7;j++)batch.box(j%2?red:white,X,h+.19+j*.39,s,.36,.39,.36)
    batch.box(ink,X,h+.25,s,.57,.5,.59)
    batch.box(yellow,X,h+3,s,.51,.56,.51)
    add('flag',X,h+3.28,s,.71)
  }
  // Split the gantry and hinge it clear before the wings deploy.
  L.doors=[-1,1].map(dir=>{
    const door=new Shapes()
    door.box(ink,-dir*1.02,0,0,2.04,.52,.39)
    for(let j=0;j<4;j++)door.box(0x42fff9,-dir*(j*.47+.35),0,-.215,.35,.19,.06)
    const m=door.build(root)
    m.position.set(x+dir*2.04,h+2.75,-s)
    return m
  })
}
function* tarmac(root,L,P){
  let b=new Shapes()
  const gap=s=>L.open.some(([a,e])=>s>a&&s<e)
  // Inlaid guide stripes and regularly spaced lamps give the eye a height reference.
  for(let s=-2;s<L.length+6;s+=2){
    const j=s/2
    if(!gap(s)){
      b.box(P[4],0,-.32,s,13.6,.54,2)
      for(let i=-3;i<=3;i++){
        const c=i===0?0x5779a6:i%2?0x39608d:0x335584
        b.box(c,i*1.82,-.03,s,1.79,.06,1.96)
      }
      if(!(j%3))b.box(white,0,.023,s,.16,.01,1.6)
      if(!(j%6))b.arrow(0x80eaff,0,.046,s,0,1,1)
      for(const d of [-1,1]){
        b.box(P[5],d*6.18,.022,s,.14,.02,2)
        b.box(j%2?red:white,d*6.58,.05,s,.38,.29,2)
        b.box(P[3],d*6.7,-.45,s,.3,.79,2)
        b.box(ink,d*3.66,.016,s,.09,0,2)
        if(!(j%5)){
          b.box(P[2],d*6.64,.25,s,.58,.5,.65)
          b.box(yellow,d*6.64,.61,s,.4,.24,.4)
        }
      }
      // Jagged ends where the fortress floor stops above the open sea.
      for(const e of [-2,2])if(gap(s+e)){
        b.box(ink,0,-.7,s+e*.45,13.4,1.3,.3)
        for(let i=-6;i<=6;i++)b.box(i%2?yellow:ink,i,.03,s+e*.42,.98,.02,.34)
      }
    }else if(!(j%4))for(const d of [-1,1]){
      // Floating beacons keep the edges of the airway visible.
      b.box(ink,d*6.4,-.1,s,.7,.3,.7)
      b.box(P[5],d*6.4,.14,s,.44,.22,.44)
    }
    if(j%10===8||s+2>=L.length+6){
      b.build(root)
      yield
      b=new Shapes()
    }
  }
}
// Fortress masonry between two corners, capped in red and white below the top.
function masonry(b,P,l,r,low,high,s){
  if(r-l<.1||high-low<.1)return
  b.box(P[4],(l+r)/2,(low+high)/2,s,r-l,high-low,.85)
  const n=max(1,Math.round((r-l)/1.3)),w=(r-l)/n,rows=max(1,Math.round((high-low)/1.5)),h=(high-low)/rows
  for(let i=0;i<n;i++){
    const x=l+(i+.5)*w
    for(let j=0;j<rows;j++){
      const y=low+(j+.5)*h
      b.box(P[2],x,y,s-.415,w*.92,h*.88,.12)
      b.box(P[3],x,y,s-.49,w*.78,h*.7,.05)
      b.box(yellow,x,y+h*.2,s-.55,.3*w,.1,.06)
    }
    if(high<6.4)b.box(i%2?white:red,x,high-.14,s,w,.31,1.07)
  }
}
function barrier(b,low,s){
  for(let j=low;j<7;j+=.56){
    b.box(0xff154c,0,j,s,13,.183,.14)
    b.box(0xffdb92,0,j,s-.09,13,.066,.05)
  }
}
function runway(b,L,P,add,root){
  for(const w of L.walls){
    const b=new Shapes(),{s,kind}=w,still={...w,move:null}
    let [l,r,low,high]=hole(still)
    b.box(0xff435a,0,.045,s,13,.04,.24)
    const beams=kind==='high'||kind==='gap'
    if(beams){
      for(const a of [-1,1]){
        b.box(ink,a*6.49,3.55,s,.4,7,.65)
        for(let i=0;i<7;i++)b.box(red,a*6.49,.7+i,s,.44,.35,.69)
        b.box(white,a*6.49,high,s,.82,.6,.82)
      }
      barrier(b,high,s)
    }
    // Sliding walls reach further, so their ends stay out of sight.
    const reach=w.move?.[1]||0
    const [L0,R0,floor]=[-6.5-(w.move?.[0]==='x'?reach:0),6.5+(w.move?.[0]==='x'?reach:0),w.move?.[0]==='y'?-reach:0]
    if(low>0)masonry(b,P,max(L0,l),min(R0,r),floor,low,s)
    if(l>-9)masonry(b,P,L0,l,0,6.7,s)
    if(r<9)masonry(b,P,r,R0,0,6.7,s)
    if(!beams&&high<6)masonry(b,P,max(L0,l),min(R0,r),high,6.7,s)
    // A glowing frame marks the way through.
    if(kind==='window'||kind==='slot'||kind==='gap'){
      const a=max(-6.4,l),c=min(6.4,r),y0=max(.06,low),y1=min(6.7,high),glow=0x7dff9a
      for(const y of kind==='slot'?[y0]:[y0,y1])b.box(glow,(a+c)/2,y,s-.6,c-a,.12,.1)
      if(kind!=='gap')for(const x of [a,c])b.box(glow,x,(y0+y1)/2,s-.6,.12,y1-y0,.1)
    }
    w.mesh=b.build(root)
    w.mesh.material=staticMat.clone()
    w.mesh.material.transparent=true
    w.mesh.userData.ownMaterial=true
  }
  for(let i=0;i<24;i++){
    b.box(i%2?white:ink,(i-11.5)*.54,.032,L.length,.54,.025,1.12)
  }
  for(const d of [-1,1])add('flag',d*6,.25,L.length,2)
}
export function scenery(root,world,flying,L){
  const theme=courses[world].theme??world
  const b=new Shapes(),P=palettes[theme].slice(),rotors=[],floaters=[],spots=[]
  // Keep the course markings consistent while varying the stone in each port.
  const paving=[null,null,null,[0xecfafa,0x55b7e0],[0xffedb2,0xfa977c],[0xbdd5fc,0x7971cd],
    [0xe3ffd8,0x8ad883],[0xffefd9,0xef89ad],[0xc4eaff,0x6082bc],
    [0xcaf9f0,0x42c6c9],[0xffe58f,0xf58658],[0xc4baff,0x7160b7]][world]
  if(paving)[P[0],P[1]]=paving
  let seed=world*2813+812
  const rand=()=>((seed=Math.imul(seed,48271)>>>0)/4294967296)
  function add(kind,x,y,s,scale=1){
    const node=prop(kind,theme,Math.floor(rand()*4))
    node.scale.setScalar(scale)
    node.position.set(x,y,-s)
    root.add(node)
    // Pixel-shaped patches of shade at the bases of plants and towers.
    if(['palm','bush','lighthouse','windmill','crystal'].includes(kind)){
      const radius=scale*({palm:.54,bush:.33,lighthouse:.95,windmill:.72,crystal:.5})[kind]
      for(let j=-2;j<=2;j++){
        b.box(P[7],x+radius*(.42+j*.13),y+.009,s+j*radius*.27,
          radius*(2-.22*j*j),0,radius*.27)
      }
    }
    if(kind==='windmill')rotors.push(node.getObjectByName('rotor'))
    if(kind==='balloon')floaters.push({node,y})
    return node
  }
  // Would scenery this wide and tall cover part of the course on screen?
  const floors=flying?[]:[...L.tiles()].map(c=>[...project(c.x,c.s,c.h),.374*c.x+.659*c.h-.653*c.s])
  function hides(x,h,s,r,tall){
    const [X,Y]=project(x,s,h),near=.374*x+.659*h-.653*s
    return floors.some(([a,b,d])=>d<near&&abs(a-X)<r+.6&&b>Y-tall*.75-.5&&b<Y+.5)
  }
  function island(x,h,s,r,type){
    if(!flying){
      const reach=Math.ceil(1.2*r+.5)
      for(let a=-reach;a<=reach;a++)for(let b=-reach;b<=reach;b++)
        if(L.cell(x+a,s+b))return false
      // Keep pipes and flight paths clear as well.
      for(const q of L.pipes)for(let i=1;i<q.points.length;i++){
        const a=q.points[i-1],b=q.points[i]
        for(let k=0;k<=8;k++)if(Math.hypot(a.x+(b.x-a.x)*k/8-x,a.s+(b.s-a.s)*k/8-s)<reach+1.4)return false
      }
      if(spots.some(q=>Math.hypot(q.x-x,q.s-s)<q.r+r+1))return false
      if(s>L.goal.s+1&&abs(x-L.goal.x)<10||s<0&&abs(x)<4)return false
      if(hides(x,h,s,.55*r,{palm:1.7,lighthouse:3,windmill:3}[type]*r))return false
      spots.push({x,s,r})
    }
    const size=r*.5
    for(let i=-2;i<=2;i++){
      const d=(abs(i)===2?2.9:abs(i)===1?4.15:4.75)*size,H=(i%2?2.5:2.1)*size
      b.box(P[4],x,h-H*.65-.35,s+i*size,d*.88,H*1.26,size*.9)
      b.box(P[3],x,h-H*.53,s+i*size,d*.95,H,size*.989)
      b.box(0xffd497,x,h-.39,s+i*size,d,.46,size)
      b.box(P[7],x,h-.24,s+i*size,d,.32,size*1.012)
      b.box(P[6],x,h-.055,s+i*size,d*.99,.11,size)
    }
    add(type,x-.36*size,h,s+.3*size,size)
    for(let j=0;j<16;j++){
      const i=Math.floor(rand()*5)-2, l=(rand()-.5)*(abs(i)===2?2.62:3.74)
      b.box(j%3?P[7]:white,x+l*size,h+.022,s+(i+rand()*.56-.28)*size,(.08+rand()*.12)*size,0,.079*size)
    }
    if(type!=='palm')add('palm',x+size,h,s-.59*size,.78*size)
    for(let j=0;j<3;j++)add(theme===2&&j===1?'crystal':'bush',x+(j-1)*.96*size,h,s-(1.4-rand()*.47)*size,(.68+.32*rand())*size)
    return true
  }
  if(flying)runway(b,L,P,add,root)
  else ground(b,L,P,add,root)
  const moveMachines=!flying&&drawMachines(root,L,Shapes)
  const moveDecks=!flying&&drawDecks(root,L,P,Shapes)
  if(!flying){
    island(-7.2,-1.5,1.55,2.07,'lighthouse')
    island(7.2,-1.5,1.5,2.15,'palm')
    if(!hides(-7.1,0,12,1.5,4.5))add('balloon',-7.1,1,12,1)
    // Fill the sea beside every leg, wherever nothing else needs the space.
    for(const [j,q] of L.segments.entries())for(const side of [1,-1])for(const u of [.2,.75]){
      const along=q.len*u,h=q.h+q.rise*along
      for(const far of [5.4,7,9.5]){
        const off=side*(far+q.width/2),x=q.x+q.dx*along+q.ds*off,s=q.s+q.ds*along-q.dx*off
        const k=(j+(u>.5)+(side>0))%3
        if(island(Math.round(x),h-2.2-rand()*.8,Math.round(s),1.6+rand()*.75,['palm','windmill','lighthouse'][k])){
          const at=[x+side*3,h+1.6+rand(),s+2.6]
          if(k===1&&!hides(at[0],at[1]-1,at[2],1.5,4.5))add('balloon',...at,1)
          break
        }
      }
    }
    island(L.goal.x-6.7,L.goal.h-1,L.goal.s-1.5,2.16,'palm')
  }else{
    for(let i=0;i<L.length;i+=17){
      const side=i%2?1:-1
      island(side*(10+rand()*3),-1,i+6,2.48,i%3?'windmill':'lighthouse')
      add('balloon',-side*(10+rand()*4),1.2+rand()*2,i+7,.98+rand()*.5)
    }
  }
  b.build(root)
  const tiles=flying?tarmac(root,L,P):pavement(root,L,P)
  function animate(t,{x,y,s},open,ride){
    for(const g of L.glass||[])if(g.mesh){
      const inside=x>g.l-1&&x<g.r+1&&s>g.b-1&&s<g.t+3&&y<g.top+.5&&y>g.top-3
      g.see+=((inside?.3:1)-g.see)*.12
      g.mesh.material.transparent=g.see<.98
      g.mesh.material.opacity=g.see<.98?g.see:1
    }
    if(moveMachines)moveMachines(t)
    if(moveDecks)moveDecks(t,s,ride)
    if(L.doors)L.doors.forEach((door,i)=>{door.rotation.z=(i?1:-1)*open*1.34})
    for(const w of L.walls||[]){
      const d=w.s-s
      w.mesh.visible=d>-7&&d<34
      if(w.move&&w.mesh.visible){
        const moved=hole(w,t),rest=hole({...w,move:null}),i=w.move[0]==='x'?0:2
        w.mesh.position[w.move[0]]=moved[i]-rest[i]
      }
      w.mesh.material.opacity=d>-.1?1:max(.11,1+(d+.1)*1.8)
      w.mesh.material.depthWrite=d>-.1
    }
    for(const r of rotors)if(r)r.rotation.z=t*1.27
    floaters.forEach(({node,y},i)=>{node.position.y=y+.29*sin(i+1.6*t);node.rotation.z=.066*cos(i+t)})
  }
  return {tiles,animate}
}
