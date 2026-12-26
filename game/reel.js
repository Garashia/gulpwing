// The movie is no recording: it is the game itself, played from the first island
// to the finale by the test pilot. The same inputs on the same fixed step give
// the same film every time, at any speed.
import {Run} from './run.js'
import {courses} from './levels.js'
import {pilot,detour} from './pilot.js'

// Something worth seeing on each island, besides the main road.
export const showcase=[
  null,['pipes',0],['branch',0],['branch',0],['cannons',0],['branch',1],
  ['branch',1],['cannons',0],['pipes',0],['cannons',0],['branch',0],['branch',0]]
// An island and its airway are two legs.
export const LEGS=2*courses.length
export const STEP=1/120

export function reel(emit){
  let bot,level
  const run=new Run(emit)
  function cast(){
    level=run.level
    if(run.flying)return pilot()
    const main={avoid:c=>c.shortcut},pick=showcase[run.world]
    let route=main
    if(pick){
      const [kind,i]=pick
      route=kind==='branch'?{through:detour(level,courses[run.world].branches[i])}:{...main,use:level[kind][i]}
    }
    return pilot({route:()=>route})
  }
  return {
    run,
    get leg(){return 2*run.world+Number(run.flying)},
    get done(){return run.phase==='win'},
    step(){
      // A fresh pilot for every map: it remembers nothing from the last one.
      if(run.level!==level)bot=cast()
      run.step(STEP,bot(run))
    },
    // Play on towards the start of a later leg, for at most `ms` at a time.
    skip(leg,ms=Infinity){
      const end=performance.now()+ms
      for(let n=1;this.leg<leg&&!this.done;n++){
        this.step()
        if(n%120===0&&performance.now()>end)break
      }
      return this.leg>=leg
    }
  }
}
