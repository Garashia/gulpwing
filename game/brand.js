export function brand(){
  const glyphs={
    G:'M2 0H8V1H9V3H6V2H3V7H6V6H5V4H9V8H8V9H1V8H0V1H2Z',
    U:'M0 0H3V7H6V0H9V8H8V9H1V8H0Z',
    L:'M0 0H3V7H8V9H0Z',
    P:'M0 0H8V1H9V6H8V7H3V9H0ZM3 2V5H6V2Z',
    W:'M0 0H3V6H4V3H7V6H8V0H11V8H10V9H6V8H5V9H1V8H0Z',
    I:'M0 0H5V2H4V7H5V9H0V7H1V2H0Z',
    N:'M0 0H3V1H4V2H5V3H6V0H9V9H6V7H5V6H4V5H3V9H0Z'
  }
  function row(text,at,stroke,fill,shadow){
    let paths=Array.from(text,(s,i)=>'<path fill-rule="evenodd" d="'+glyphs[s]+'" transform="translate('+at[i]+' 0)"/>').join('')
    const layer=(x,y,color,w)=>'<g transform="translate('+x+' '+y+')" fill="'+color+'" stroke="'+color+'" stroke-width="'+w+'" paint-order="stroke">'+paths+'</g>'
    return layer(-.26,1.07,'#101348',1.26)+layer(0,.4,'#101348',1.35)+layer(0,0,'#161a56',1.15)+layer(0,.67,shadow,.11)+layer(0,0,stroke,.24)+layer(0,0,'url(#'+fill+')',0)
  }
  const wing='<path d="M0 0H74V69H44V64H33V57H29V50H39V46H24V41H17V34H13V28H25V23H10V18H5V11H0Z" fill="#fffbe2" stroke="#11174c" stroke-width="7"/><path d="M7 11H12V15H65V20H11V16H7ZM20 34H25V38H66V43H25V40H20ZM37 56H43V59H66V65H46V61H37Z" fill="#76dcff"/>'
  const star='<path d="M0 -14L4 -4L14 0L4 4L0 14L-4 4L-14 0L-4 -4Z" fill="#ffed48" stroke="#101d5a" stroke-width="3"/>'
  document.getElementById('logo').insertAdjacentHTML('afterbegin',`<svg viewBox="0 0 480 269" aria-hidden="true">
   <defs>
    <linearGradient id="cream" x2="0" y2="1"><stop stop-color="white"/><stop offset=".48" stop-color="#ffffea"/><stop offset=".49" stop-color="#a6f3ff"/><stop offset="1" stop-color="#58d6ff"/></linearGradient>
    <linearGradient id="butter" x2="0" y2="1"><stop stop-color="#ffffa0"/><stop offset=".13" stop-color="#ffe940"/><stop offset=".47" stop-color="#ffdc1b"/><stop offset=".48" stop-color="#ffb209"/><stop offset=".94" stop-color="#ff941e"/><stop offset="1" stop-color="#ffbc25"/></linearGradient>
   </defs>
   <g transform="rotate(-4 240 130)">
    <g transform="translate(21 46)">${wing}</g><g transform="translate(477 46) scale(-1 1)">${wing}</g>
    <g transform="translate(97 27) skewX(-10) scale(8.45 9.6)">${row('GULP',[0,9.92,19.85,28.6],'#fffac0','cream','#236ad5')}</g>
    <g transform="translate(70 122) skewX(-10) scale(9.25 10.1)">${row('WING',[0,11.88,17.76,27.64],'#fff780','butter','#e63834')}</g>
    <g transform="translate(63 23) scale(.84)">${star}</g><g transform="translate(433 147)">${star}</g>
    <path d="M84 221H394L378 237L389 251H78L95 236Z" fill="#b61c3b" stroke="#12194b" stroke-width="6"/>
    <path d="M128 211H354L345 254H119Z" fill="#ff3940" stroke="#12194b" stroke-width="7"/>
    <path d="M131 216H348" stroke="#ff9781" stroke-width="3"/>
    <path d="M125 248H342" stroke="#cd163f" stroke-width="5"/>
   </g></svg>`)
  for(const [i,[x,y,w]] of [[7,18,1],[38,14,1.3],[4,55,.8],[44,62,.85],[36,80,1.45],[76,18,2],[92,48,1.5],[53,19,1.1],[63,68,1.6],[81,60,1.25],[7,88,1.6],[29,8,.8],[96,79,1.2],[73,83,1.5]].entries()){
    const s=document.createElement('i')
    s.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'vw;height:'+w+'vw;animation-delay:-'+(i*.718)+'s'
    document.getElementById('shine').append(s)
  }
}
