// Records the movie: finds a perfect run of the whole campaign and writes its
// inputs to game/film.js. Run it again after changing a course.
//   npm run film          every leg
//   npm run film -- 7     keep legs 0–6 and search again from leg 7
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {writeFileSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import {courses} from '../game/levels.js'
import {pack,unpack,STEP} from '../game/tape.js'
import {startOf,playLeg,roll,fly,variants,survey} from './search.mjs'

const OUT=new URL('../game/film.js',import.meta.url)
const LEGS=2*courses.length

if(!isMainThread){
  const {tapes,leg,job}=workerData
  const run=startOf(leg,tapes)
  let found
  if(job.variant){
    const way=variants(run.level,run.world).find(v=>v.name===job.variant)
    // Come up short at the goal and the next try plans to pass more crystals.
    for(let margin=job.margin??1,tries=0;tries<4;tries++){
      found=roll(run,way,{...job,margin})
      if(!found.short)break
      margin+=found.short+1
    }
  }else found=fly(run,job)
  parentPort.postMessage(found)
}else await record()

function search(tapes,leg,job){
  return new Promise(done=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{tapes,leg,job}})
    worker.once('message',done)
    worker.once('error',e=>done({failed:e.stack}))
  })
}
// Run jobs a few at a time, one for each core.
async function pool(tapes,leg,jobs){
  const results=[],queue=jobs.entries()
  await Promise.all(Array.from({length:availableParallelism()},async()=>{
    for(const [i,job] of queue)results[i]={job,...await search(tapes,leg,job)}
  }))
  return results
}

function jobsFor(run,leg,effort){
  if(leg%2)return [[60,1],[90,1],[60,3],[120,.5]].map(([width,calm])=>({width:width*effort,calm}))
  // The quickest looking ways across get the most attention.
  const ways=variants(run.level,run.world).map(v=>({v,plan:survey(run.level,v)}))
    .filter(w=>w.plan&&w.plan.reach>=w.plan.need).sort((a,b)=>a.plan.estimate-b.plan.estimate)
  const distinct=ways.filter((w,i)=>!ways.slice(0,i).some(o=>Math.abs(o.plan.estimate-w.plan.estimate)<.5))
  const job=(w,width,strict,gemWorth=1.4)=>({variant:w.v.name,width:width*effort,strict,gemWorth})
  const [first]=distinct
  return [
    ...distinct.slice(0,3).map(w=>job(w,100,true)),
    ...distinct.slice(0,2).map(w=>job(w,100,false)),
    job(first,240,false,2),
    ...distinct.slice(3,4).map(w=>job(w,80,true))
  ]
}

// Better means: every medal, then quicker (or more destroyed), then thorough.
function better(leg,a,b){
  if(!b)return true
  if(leg%2){
    const value=r=>100*r.items+100*r.targets+(r.boss?2000:0)
    return value(a)>value(b)
  }
  return a.steps<b.steps||a.steps===b.steps&&a.items>b.items
}
function medals(leg,r){
  if(leg%2)return [r.items>=.8*r.total,true,r.boss===null?r.targets>=.6*r.installations:r.boss]
  return [r.items>=r.need,true,r.steps*STEP<=courses[leg>>1].time*.6]
}

async function record(){
  const from=Number(process.argv[2]??0)
  const codes=from?(await import(OUT.href)).tapes.slice(0,from).map(unpack):[]
  if(codes.length<from)throw new Error('there are only '+codes.length+' tapes to keep')
  const only=process.argv[3]?from+Number(process.argv[3]):LEGS
  for(let leg=from;leg<Math.min(LEGS,only);leg++){
    const run=startOf(leg,codes),clock=performance.now()
    let best=null,failures=[]
    for(const effort of [1,2,4]){
      const results=await pool(codes,leg,jobsFor(run,leg,effort))
      for(const r of results){
        if(r.failed){failures.push((r.job.variant??'air')+'×'+r.job.width+': '+r.failed);continue}
        if(medals(leg,r).every(Boolean)&&better(leg,r,best))best=r
      }
      if(best)break
      const near=results.filter(r=>!r.failed)
      if(near.length)failures.push('short of medals: '+near.map(r=>JSON.stringify({...r,codes:undefined,job:r.job.variant??r.job.width})).join(' '))
    }
    const name=(leg>>1)+1+(leg%2?'a':'g')
    if(!best){console.log(name,'FAILED',failures.join(' | '));break}
    codes[leg]=Uint8Array.from(best.codes)
    save(codes)
    console.log(name,(best.steps*STEP).toFixed(1)+'s',best.job.variant??'width '+best.job.width,
      leg%2?'rings '+best.items+'/'+best.total+' targets '+best.targets+'/'+best.installations+(best.boss===null?'':' boss '+best.boss):'gems '+best.items+'/'+best.total,
      '('+((performance.now()-clock)/1000).toFixed(0)+'s to find)',failures.length?'also: '+failures.join(' | '):'')
  }
  save(codes)
}

// What each leg's tape rides, for its chapter card.
function rides(codes){
  const run=startOf(0,[])
  return codes.map(tape=>{
    let seen=null
    playLeg(run,tape,r=>{if(r.ride)seen=r.ride.kind==='pipe'?'pipes':'cannons'})
    return seen
  })
}

function save(codes){
  writeFileSync(OUT,'// Written by tools/film.mjs; do not edit. The inputs of a perfect run, a byte\n'+
    '// for each tenth of a second, one tape for each leg of the campaign.\n'+
    'export const tapes=[\n'+codes.map(c=>"  '"+pack(c)+"'").join(',\n')+'\n]\n'+
    '// The pipe or catapult each leg rides, if any.\n'+
    'export const tricks='+JSON.stringify(rides(codes))+'\n')
}
