// Player preferences and progress. Everything lives in this browser only.
const read=key=>{try{return localStorage.getItem('gulpwing.'+key)}catch{return null}}
const write=(key,value)=>{try{localStorage.setItem('gulpwing.'+key,value)}catch{}}
const parse=(key,fallback)=>{
  try{
    const value=JSON.parse(read(key))
    return value&&typeof value==='object'?value:fallback
  }catch{return fallback}
}
const choices={
  steer:[['auto','おまかせ'],['grid','ナナメ'],['screen','画面どおり']],
  shake:[[true,'あり'],[false,'なし']],
  rumble:[[true,'あり'],[false,'なし']],
  guide:[[true,'表示'],[false,'なし']],
  hints:[[true,'表示'],[false,'なし']]
}
const defaults={bgm:7,se:8,steer:'auto',shake:true,rumble:true,guide:true,hints:true}
export const settings={...defaults}
const stored=parse('settings',{})
for(const key in defaults){
  const v=stored[key]
  if(choices[key]?choices[key].some(([c])=>c===v):Number.isInteger(v)&&v>=0&&v<=10)settings[key]=v
}

export const store={
  get best(){return Number(read('score'))||0},
  set best(v){write('score',v)},
  get muted(){return read('mute')==='1'},
  set muted(v){write('mute',v?'1':'0')},
  // The campaign as it stood at the last crossing.
  get campaign(){
    const c=parse('campaign',null)
    return c&&Number.isInteger(c.world)&&c.saved?c:null
  },
  set campaign(c){write('campaign',c?JSON.stringify(c):'')},
  // Best medals and time for each stage, as [medals, seconds].
  records:parse('records',{}),
  record(id,medals,seconds){
    const old=this.records[id]||[[],Infinity]
    this.records[id]=[medals.map((m,i)=>m||!!old[0][i]?1:0),Math.min(old[1]??Infinity,Math.round(seconds*10)/10)]
    write('records',JSON.stringify(this.records))
  },
  // Gimmicks which have already been explained once.
  seen:new Set(parse('seen',[])),
  learn(kind){this.seen.add(kind);write('seen',JSON.stringify([...this.seen]))},
  forget(){this.seen.clear();write('seen','[]')}
}

const labels={
  bgm:'音楽',se:'効果音',steer:['地上で進む向き','ナナメ＝↑でマス目に沿って右上へ。画面どおり＝↑で画面の上へ。おまかせはキーボードがナナメ、スティックが画面どおり。'],
  shake:'画面のゆれ',rumble:'振動',guide:'操作ガイド',hints:'しかけの説明'
}
export function settingsPanel(box,changed){
  const rows=[]
  for(const key in defaults){
    const [name,note]=[labels[key]].flat(),row=document.createElement('div'),title=document.createElement('span')
    row.className='option';title.textContent=name
    const value=document.createElement('div')
    row.append(title,value)
    let sync
    if(choices[key]){
      value.className='segments'
      value.setAttribute('role','group');value.setAttribute('aria-label',name)
      const buttons=choices[key].map(([v,text])=>{
        const b=document.createElement('button')
        b.type='button';b.textContent=text
        b.onclick=()=>set(key,v)
        value.append(b)
        return [b,v]
      })
      sync=()=>{for(const [b,v] of buttons)b.setAttribute('aria-pressed',String(settings[key]===v))}
    }else{
      const range=document.createElement('input'),out=document.createElement('output')
      Object.assign(range,{type:'range',min:0,max:10,step:1})
      range.setAttribute('aria-label',name)
      range.oninput=()=>set(key,Number(range.value))
      value.className='volume';value.append(range,out)
      sync=()=>{range.value=settings[key];out.textContent=settings[key];range.style.setProperty('--fill',settings[key]*10+'%')}
    }
    box.append(row)
    if(note){
      const p=document.createElement('small')
      p.textContent=note
      box.append(p)
    }
    rows.push(sync);sync()
  }
  function set(key,value){
    settings[key]=value
    // Switching the explanations back on starts them from the beginning.
    if(key==='hints'&&value)store.forget()
    write('settings',JSON.stringify(settings))
    for(const sync of rows)sync()
    changed(key)
  }
}
