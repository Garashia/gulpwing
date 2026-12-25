// The real terrain, seen from the rolling camera and drawn as a chart. Stage
// select, the pause screen and the live minimap all share this projection.
import {TALL} from './terrain.js'
const across=(x,s)=>.868*x+.497*s, down=(x,s,h)=>.329*x-.572*s-.75*h
export const project=(x,s,h)=>[across(x,s),down(x,s,h)]
const {min,max,abs,floor}=Math
const tones=[['#fff0c4','#5fdcc0','#1a8f9f','#135a86'],['#ffe9c4','#ffa795','#b84c72','#6b3577'],['#aab2f5','#626ed0','#4b3f96','#2b2464']]
const channel=(hex,f)=>'#'+[1,3,5].map(i=>max(0,min(255,Math.round(parseInt(hex.slice(i,i+2),16)*f))).toString(16).padStart(2,'0')).join('')

export function bounds(L){
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const c of L.tiles()){
    const [x,y]=project(c.x,c.s,c.h)
    l=min(l,x);r=max(r,x);t=min(t,y);b=max(b,y)
  }
  return {l:l-1.5,t:t-1.5,w:r-l+3,h:b-t+4.5}
}
// Returns a function which places course coordinates on the finished chart.
export function drawTerrain(g,L,theme,scale,box=bounds(L)){
  const at=(x,s,h)=>{const [a,b]=project(x,s,h);return [(a-box.l)*scale,(b-box.t)*scale]}
  const quad=(c,...points)=>{
    g.fillStyle=g.strokeStyle=c
    g.beginPath()
    points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p))
    g.closePath();g.fill();g.stroke()
  }
  g.lineWidth=.5;g.lineJoin='round'
  const [light,dark,side,shade]=tones[theme]
  const tiles=[...L.tiles()].sort((a,b)=>b.s*.868-b.x*.497-a.s*.868+a.x*.497||a.h-b.h)
  let low=Infinity,high=-Infinity
  for(const c of tiles){low=min(low,c.h);high=max(high,c.h)}
  // Low walls keep the corridors of a maze readable.
  const top=(c,dx,ds)=>at(c.x+dx,c.s+ds,c.h-(c.wall?TALL-.5:0)+dx*c.kx+ds*c.slope)
  for(const c of tiles){
    const depth=drop=>Number.isFinite(drop)?c.wall?min(drop,.5):drop:1.6
    const south=L.side(c,0,-1).drop,east=L.side(c,1,0).drop
    for(const [drop,a,b,tone] of [[south,[-.5,-.5],[.5,-.5],side],[east,[.5,-.5],[.5,.5],shade]]){
      if(drop<.2)continue
      const p=top(c,...a),q=top(c,...b),d=depth(drop)*.75*scale
      quad(tone,p,q,[q[0],q[1]+d],[p[0],p[1]+d])
    }
    const tone=c.shortcut?(abs(c.x+c.s)%2?'#ffe07a':'#ffb83f'):c.ice?(abs(c.x+c.s)%2?'#dcfbff':'#8fe6ff'):c.mud?'#8a5a3c':
      c.wave?'#3fb4ff':c.blink!==undefined?(c.blink?'#ff8ae2':'#9dff8a'):c.wall?'#6a7bb8':c.ledge?'#ffffff':abs(c.x+c.s)%2?light:dark
    const relief=.8+.3*(c.h-low)/max(1,high-low)+.22*(c.kx+c.slope*.7)
    quad(channel(tone,relief),top(c,-.5,-.5),top(c,.5,-.5),top(c,.5,.5),top(c,-.5,.5))
  }
  return at
}
export function pin(g,[x,y],r,fill){
  g.beginPath();g.arc(x,y,r,0,7)
  g.fillStyle=fill;g.strokeStyle='#142351';g.lineWidth=max(1,r*.45)
  g.stroke();g.fill()
}
export function drawRoutes(g,L,at,scale){
  g.lineCap=g.lineJoin='round'
  for(const q of L.pipes){
    g.strokeStyle='#7dffd9';g.lineWidth=max(2,scale*.7);g.globalAlpha=.85
    g.beginPath();q.points.forEach((p,i)=>i?g.lineTo(...at(p.x,p.s,p.y+.5)):g.moveTo(...at(p.x,p.s,p.y+.5)));g.stroke()
  }
  for(const {x,s,y,to} of L.cannons){
    const a=at(x,s,y),b=at(to.x,to.s,to.y)
    g.globalAlpha=.9;g.strokeStyle='#ff8a2a';g.lineWidth=max(1.5,scale*.3);g.setLineDash([scale*.8,scale*.8])
    g.beginPath();g.moveTo(...a);g.quadraticCurveTo((a[0]+b[0])/2,min(a[1],b[1])-scale*5,...b);g.stroke();g.setLineDash([])
    pin(g,a,scale*.7,'#ff8a2a')
  }
  g.globalAlpha=1
  for(const l of L.lifts){
    g.strokeStyle='#ffef6b';g.lineWidth=max(1.5,scale*.3);g.setLineDash([scale*.5,scale*.6])
    g.beginPath();g.moveTo(...at(...l.from));g.lineTo(...at(...l.to));g.stroke();g.setLineDash([])
  }
}
