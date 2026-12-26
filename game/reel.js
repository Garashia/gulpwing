// The movie is no video: it is the game itself, played from the first island to
// the finale with inputs worked out beforehand (tools/film.mjs). The same
// inputs on the same fixed step give the same film every time, at any speed.
import {Run} from './run.js'
import {courses} from './levels.js'
import {tapes,tricks} from './film.js'
import {STEP,MACRO,REST,settle,press,unpack} from './tape.js'

export {STEP,tricks}
// An island and its airway are two legs.
export const LEGS=2*courses.length
const idle={x:0,y:0}

export function reel(emit){
  const run=new Run(emit)
  let leg=-1,n=0,codes
  return {
    run,
    get leg(){return 2*run.world+Number(run.flying)},
    get done(){return run.phase==='win'},
    step(){
      // Take-offs and landings need no hands.
      if(run.phase!=='play')return run.step(STEP,idle)
      if(leg!==this.leg){
        leg=this.leg;n=0;codes=unpack(tapes[leg]??'')
        settle(run)
      }
      press(run,codes[n/MACRO|0]??(run.flying?12:REST),n)
      if(++n%MACRO===0)settle(run)
    },
    // Play on towards the start of a later leg, for at most `ms` at a time.
    skip(target,ms=Infinity){
      const end=performance.now()+ms
      for(let i=1;this.leg<target&&!this.done;i++){
        this.step()
        if(i%120===0&&performance.now()>end)break
      }
      return this.leg>=target
    }
  }
}
