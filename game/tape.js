// How a recorded run is played back. One byte holds the stick and buttons for a
// tenth of a second; the search which wrote the tapes and the movie which
// plays them share these rules, so both see exactly the same game.
export const STEP=1/120
export const MACRO=12
const {cos,sin,PI,hypot,max,round}=Math

// Engines may differ in the last bit of a sine or a hypotenuse. Rounding the
// moving things to a millionth between bytes keeps that from ever adding up.
const GRID=1<<20
const snap=v=>round(v*GRID)/GRID
const fields=['x','s','y','vx','vs','vy']
export function settle(run){
  const L=run.level
  for(const list of [[run.p],L.enemies,run.bullets,L.shots??[]])for(const o of list){
    for(const k of fields)if(o[k]!==undefined)o[k]=snap(o[k])
  }
  if(L.boss)L.boss.s=snap(L.boss.s)
}

// On the ground: 32 headings (32 means hands off), a brake and a jump.
export const REST=32, BRAKE=64, HOP=128
// In the air: five positions of the stick on each axis.
export const STICK=[-1,-.4,0,.4,1]
export function command(code,flying){
  if(flying){
    const x=STICK[code%5],y=STICK[code/5|0],m=max(1,hypot(x,y))
    return {x:snap(x/m),y:snap(y/m),fire:true}
  }
  const k=code&63,a=k*PI/16
  return {x:k<REST?snap(cos(a)):0,y:k<REST?snap(sin(a)):0,brake:!!(code&BRAKE),hop:!!(code&HOP)}
}

// One physics step of a byte. Jumps and gulps are presses, not holds.
export function press(run,code,n){
  const input=command(code,run.flying),first=n%MACRO===0
  input.hop&&=first
  // A full gauge is never left waiting while there is something to catch.
  input.bite=first&&run.charge===100&&!!run.target&&!run.bite
  run.step(STEP,input)
}

export const pack=codes=>btoa(String.fromCharCode(...codes))
export const unpack=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
