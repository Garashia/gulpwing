// Pixel-painted backdrops. Clouds, reefs and wave fields are generated once;
// the live canvas only scrolls the layers and animates foam, glints and gulls.
const palettes=[
  {sea:['#135dce','#0388de','#00b9dc','#0ce5da'], foam:'#a1fffc',deep:'#053da5',spark:'#ffffec',
   air:['#1976ff','#03c8ff','#8afcff'],sun:'#fffbd3',halo:'#fffdac',
   cloud:['#4388df','#60acef','#81c5ff','#a3dbff','#d0edff','#f1fcff','#fffff6'],
   coast:['#175695','#138db7','#11d6d7','#86fff0','#ffce82','#fff4bc','#167e77','#36b85a','#adec46']},
  {sea:['#ff978f','#eb629d','#923ea4','#462e96'], foam:'#ffafa4',deep:'#4c277e',spark:'#fff2ad',
   air:['#e544a3','#ff867f','#ffcd72'],sun:'#fff4a0',halo:'#ffbb51',
   cloud:['#863e98','#b04b9e','#e16a9e','#ff95a1','#ffbda2','#ffe19c','#fff3c3'],
   coast:['#52236e','#8f367d','#e45596','#ff9587','#f78e5b','#ffd183','#6b2876','#bc418a','#ff8999']},
  {sea:['#3044a0','#242985','#16185d','#091340'], foam:'#53c8f6',deep:'#060f3e',spark:'#fff8ce',
   air:['#0c104d','#3b32ab','#8377df'],sun:'#fffde1',halo:'#a7f6ff',
   cloud:['#1c2163','#292f86','#3747ad','#4f63d5','#7b96ff','#a7caed','#c6fffe'],
   coast:['#101450','#20378c','#1257ae','#38c8f5','#6457a3','#9fbbed','#143472','#127899','#39e5d5']}
];

const tau=Math.PI*2, {sin,cos,floor,round,max,min,sqrt,abs}=Math;
const wrap=(x,n)=>x-n*floor(x/n);
function random(seed) {
  let v=seed>>>0;
  return ()=>((v=(Math.imul(v,1664525)+1013904223)>>>0)/4294967296);
}
function surface(w,h) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c.getContext('2d',{willReadFrequently:true});
}
function dot(g,c,x,y,w=1,h=1) {
  g.fillStyle=c; g.fillRect(round(x),round(y),w,h);
}
function oval(g,c,x,y,w,h) {
  for(let j=-h;j<=h;j++) {
    const dx=round(sqrt(1-(j/(h+.25))**2)*w);
    dot(g,c,x-dx,y+j,2*dx+1);
  }
}
function band(g,a,b,colors) {
  const grad=g.createLinearGradient(0,a,0,b);
  colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
  dot(g,grad,0,a,g.canvas.width,b-a);
}

// Wrapped value noise at several scales: shelf shadows, ripples, broken crests.
function waveField() {
  const r=random(8086), n=640, data=new Float32Array(n*n);
  for(const [cols,rows,gain] of [[6,9,1],[15,39,.54],[32,96,.35],[75,247,.25],[197,544,.16]]) {
    const noise=Float32Array.from({length:cols*rows},()=>r()-.5);
    for(let y=0,i=0;y<n;y++) {
      const v=y*rows/n, row=floor(v), dy=v-row, a=row*cols, b=(row+1)%rows*cols;
      for(let x=0;x<n;x++,i++) {
        const u=x*cols/n,l=floor(u),q=(l+1)%cols,dx=u-l;
        const p=noise[a+l]+(noise[a+q]-noise[a+l])*dx;
        data[i]+=gain*(p+(noise[b+l]+(noise[b+q]-noise[b+l])*dx-p)*dy);
      }
    }
  }
  return data;
}
function water(field,p) {
  const g=surface(640,640), bitmap=g.createImageData(640,640), data=bitmap.data;
  const tint=[p.deep,p.foam].map(c=>parseInt(c.slice(1),16));
  for(let i=0;i<field.length;i++) {
    const v=field[i], c=tint[+(v>0)], j=4*i;
    data[j]=c>>16; data[j+1]=(c>>8)&255; data[j+2]=c&255;
    data[j+3]=min(102,floor(abs(v)*6)*19);
  }
  g.putImageData(bitmap,0,0);
  return g.canvas;
}

// Rasterise overlapping domes into a tiny height field. Lighting is quantised
// into seven steps and neighbouring lobes cast short shadows on one another.
function cumulus(seed,p) {
  const w=180,h=92,g=surface(w,h),shade=surface(w,h),r=random(seed);
  const z=new Float32Array(w*h).fill(-999);
  function puff(x,y,d,radius,v) {
    const vRad=radius*v;
    for(let j=max(0,floor(y-vRad));j<=min(h-1,y+vRad);j++) {
      const line=radius**2-((j-y)/v)**2;
      if(line<0) continue;
      const edge=sqrt(line);
      for(let i=max(0,Math.ceil(x-edge));i<=min(w-1,x+edge);i++) {
        const k=i+j*w;
        z[k]=max(z[k],d+v*sqrt(max(0,line-(i-x)**2)));
      }
    }
  }
  function billow(x,y,d,radius,v) {
    puff(x,y,d,radius,v);
    for(let j=0;j<10;j++) {
      const a=(j+r()*.55)*tau/10, q=radius*(.16+r()*.23);
      const xx=x+cos(a)*radius*.82, yy=y+sin(a)*radius*v*.78;
      puff(xx,yy,d+radius*(.13+r()*.23),q,v);
      if(r()<.7) puff(xx+q*.67*cos(a),yy+q*.68*sin(a),d,q*.55,v);
    }
  }
  const center=66+r()*46;
  puff(90,63,-9,61,.218);
  billow(center,40+r()*8,-2,23+r()*9,.91);
  for(const side of [-1,1]) {
    for(let i=0;i<3;i++) {
      const x=center+side*(27+i*17), y=49+8*i-r()*8;
      if(x>17&&x<163) billow(x,y,i*2,21-i*5+r()*4,.78);
    }
  }
  for(let i=0;i<6;i++) billow(37+21*i+r()*9,59+r()*7,10+r()*8,10+r()*9,.76);
  for(let i=0;i<5;i++) billow(47+17*i+r()*9,65+r()*4,17+r()*6,5+r()*8,.65);
  for(let i=0;i<6;i++) {
    const x=(i%2?143:18)+r()*17, y=68+r()*9;
    puff(x,y,2,4+r()*9,.24);
  }
  const at=(i,j)=>z[j*w+i]??-999;
  const bitmap=g.createImageData(w,h), mask=shade.createImageData(w,h);
  const colors=p.cloud.map(c=>parseInt(c.slice(1),16)), deep=parseInt(p.deep.slice(1),16);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const d=at(x,y);
    if(d<-90) continue;
    const dx=(max(d-3,at(x-1,y))-max(d-3,at(x+1,y)))*.5;
    const dy=(max(d-3,at(x,y-1))-max(d-3,at(x,y+1)))*.5;
    const normal=(.49-.39*dx-.79*dy)/sqrt(1+dx*dx+dy*dy);
    const shadow=max(0,at(x-2,y-4)-d-3,at(x-5,y-9)-d-7);
    let light=normal*.52+.45-(y-43)*.0084-min(.3,shadow*.037);
    if(at(x-1,y-2)<-90) light=max(.98,light);
    const tier=min(6,max(0,floor(light*6.7)));
    const k=4*(x+y*w), c=colors[tier];
    bitmap.data[k]=c>>16; bitmap.data[k+1]=(c>>8)&255; bitmap.data[k+2]=c&255; bitmap.data[k+3]=255;
    mask.data[k]=deep>>16; mask.data[k+1]=(deep>>8)&255; mask.data[k+2]=deep&255; mask.data[k+3]=255;
  }
  g.putImageData(bitmap,0,0);shade.putImageData(mask,0,0);
  return {color:g.canvas,shadow:shade.canvas};
}

function islet(seed,p,world) {
  const g=surface(96,64), r=random(seed), c=p.coast;
  const peak=seed%2;
  // Atoll, surf, sand bars and volcanic crags.
  oval(g,c[1],47,45,41,12);
  oval(g,c[2],46,44,39,10);
  oval(g,c[3],47,44,34,8);
  for(let i=0;i<26;i++) {
    const a=tau*r(), d=35+r()*9;
    dot(g,r()<.4?c[3]:c[2],45+cos(a)*d,45+sin(a)*d*.29,1+floor(r()*6));
  }
  oval(g,c[4],46,44,30,6);
  oval(g,c[5],46,43,29,5);
  for(let i=0;i<(peak?8:4);i++) {
    const x=31+r()*30, y=41+r()*3, h=3+floor(r()*(peak?20:4)),w=4+floor(r()*6);
    oval(g,c[0],x,y-h*.5,w,round(h*.62));
    oval(g,c[6],x-1,y-h*.73,w,round(h*.48));
    oval(g,c[7],x-2,y-h,w-1,3);
    dot(g,c[8],x-w+1,y-h-2,w-2);
  }
  function tree(x,y,lean,h) {
    for(let i=0;i<h;i++) dot(g,c[0],x+lean*i*i/(h*h),y-i,2);
    x+=lean;y-=h;
    for(const sign of [-1,1]) {
      for(let i=0;i<8;i++) {
        const bend=round((i-3)**2*.19);
        dot(g,c[6],x+i*sign,y+bend-1,2,3);
        dot(g,c[7],x+i*sign,y+bend-2,2);
        dot(g,c[7],x+i*sign*.7,y+bend-5,2,2);
        if(i<5) dot(g,c[8],x+i*sign*.7,y+bend-6,2);
      }
    }
  }
  if(world===0) {
    tree(29,44,-4,10+floor(r()*5));
    tree(60,44,4,12);
    if(!peak) tree(44,43,2,17);
  } else {
    for(let j=0;j<6;j++) {
      const x=26+floor(r()*40), y=40-floor(r()*4);
      dot(g,c[0],x,y-4,2,7);
      if(world===1) {
        oval(g,c[6],x,y-5,6,4);
        oval(g,c[8],x-1,y-7,5,3);
      } else {
        for(let k=0;k<13;k++) dot(g,k%5?c[7]:c[8],x-floor(k/3),y-14+k,1+floor(k/3)*2);
        dot(g,p.spark,x,y-15);
      }
    }
  }
  return g.canvas;
}

function horizon(g,p,world,w,h,flying,clouds) {
  const line=flying?round(h*.104):0;
  band(g,line,h,p.sea);
  const x=round(w*.22), y=round(line*.54), radius=round(h*.043);
  if(flying) {
    band(g,0,line,p.air);
    const glow=g.createRadialGradient(x,y,1,x,y,radius*4.5);
    glow.addColorStop(0,p.halo);glow.addColorStop(1,p.halo+'00');
    dot(g,glow,0,0,w,line);
    if(world===2) {
      const r=random(766);
      for(let i=0;i<48;i++) dot(g,p.spark,r()*w,r()*line);
    }
    oval(g,p.sun,x,y,radius,radius);
    const r=random(331);
    for(let i=-20;i<w+20;i+=12+floor(r()*28)) {
      const l=17+floor(r()**2*66);
      if(abs(i-x)>radius+l*.38) g.drawImage(clouds[floor(r()*clouds.length)].color,i-l/2,line-l*.305,l,l*.35);
    }
    dot(g,p.foam,0,line,w,1);
    const reflected=g.createRadialGradient(x,line,3,x,line,h*.68);
    reflected.addColorStop(0,p.halo+'ba');reflected.addColorStop(1,p.halo+'00');
    dot(g,reflected,0,line+1,w,h);
  }
  return line;
}
function gleam(g,c,x,y,d) {
  dot(g,c,x-d,y,d*2+1);
  dot(g,c,x,y-d,1,d*2+1);
  if(d>=3) dot(g,c,x-1,y-1,3,3);
}

export function sky(canvas) {
  const g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const wave=waveField(), r=random(75912);
  const ripples=Array.from({length:510},()=>[r(),r(),r(),r()*tau]);
  const banks=Array.from({length:7},(_,i)=>[i%2,i*.167+r()*.044,.62+r()*.6]);
  const cache=[];
  let bg,w,h,line,key,last=-1,prevX=0,prevS=0;
  return function draw(world,time,x,s,flying) {
    const p=palettes[world];
    if(!cache[world]) cache[world]={
      water:water(wave,p),
      clouds:[314,7913,545,9284,6150,203].map(seed=>cumulus(seed,p)),
      islands:[65,318,874].map(seed=>islet(seed,p,world))
    };
    const {water:sea,clouds,islands}=cache[world];
    const width=canvas.clientWidth||innerWidth, height=canvas.clientHeight||innerHeight;
    const scale=min(300/min(width,height),680/max(width,height));
    const size=round(width*scale)+'x'+round(height*scale)+':'+world+':'+flying;
    // Parallax moves less than one pixel in a 30 Hz background frame.
    if(size===key && time>=last && time-last<1/32 && abs(x-prevX)+abs(s-prevS)<.48) return;
    last=time;prevX=x;prevS=s;
    if(key!==size) {
      key=size;
      w=canvas.width=round(width*scale);
      h=canvas.height=round(height*scale);
      g.imageSmoothingEnabled=false;
      bg=surface(w,h); bg.imageSmoothingEnabled=false;
      line=horizon(bg,p,world,w,h,flying,clouds);
    }
    g.drawImage(bg.canvas,0,0);
    const dx=-.868*x-.497*s,dy=(flying?.39:.55)*s-.31*x,seaH=h-line;
    const u=round(wrap(dx*1.19+time*.84,640))-640, v=round(wrap(dy*1.19,640))-640;
    g.save();g.beginPath();g.rect(0,line+1,w,h-line);g.clip();
    for(let a=u;a<w;a+=640) for(let b=v+line;b<h;b+=640) g.drawImage(sea,a,b);
    for(let i=0;i<ripples.length;i++) {
      const [a,b,k,o]=ripples[i], y=wrap(b*seaH+dy*1.21,seaH);
      const f=sin(time*(1+k*1.5)+o), d=y/seaH, size=1+floor(k*(f+1.1)*4);
      const xx=wrap(a*(w+24)+dx*1.21+time*.84+f*2,w+24)-12;
      const highlight=i<112;
      const cx=highlight?w*.22+(a-.5)*(.16+.34*d)*h+f*3:xx;
      const cy=line+(highlight&&flying?d*y:y);
      g.globalAlpha=(highlight?(flying?.85:.49)*(1-d*.75):.33)*(f*.46+.54);
      dot(g,highlight?p.spark:p.foam,cx,cy,size);
      if(k>.5) dot(g,p.foam,cx+size*.65,cy+2,max(1,size>>1));
      if(i%13===0&&f>.53) {
        g.globalAlpha=(f-.53)*1.9;
        gleam(g,p.spark,cx,cy,1+floor((f-.5)*5));
      }
    }
    g.globalAlpha=1;
    for(let i=0;i<3;i++) {
      const a=[.202,.866,.35][i], b=[.374,.673,.984][i];
      const y=wrap((seaH+88)*b+dy*1.27,seaH+88)-44;
      const l=round((flying?.34+.7*max(0,y)/seaH:.79)*[69,91,60][i]);
      const xx=round(wrap(a*(w+l)+dx*1.27,w+l)-l);
      g.globalAlpha=flying?min(1,max(0,y/24))*(.64+.33*(y+44)/(seaH+88)):.84;
      g.drawImage(islands[i],xx,round(y+line-l*.46),l,round(l*2/3));
    }
    g.restore();

    function cloud(i,cx,cy,z,alpha,shadow) {
      const dim=round(z*180), x0=round(cx-dim/2), y0=round(cy-z*46);
      const c=clouds[i%clouds.length];
      if(shadow) {
        g.globalAlpha=.155;
        g.drawImage(c.shadow,x0+9,y0+round(z*29),dim,round(z*92));
      }
      g.globalAlpha=alpha;
      g.drawImage(c.color,x0,y0,dim,round(z*92));
    }
    for(let i=0;i<7;i++) {
      const u=wrap(i*.37*(w+135)+dx*1.7+time*1.34,w+135)-68;
      const y=wrap((i*.28+.13)*(seaH+54)+dy*1.7,seaH+54)-27;
      if(y<0) continue;
      const z=(.19+.14*(i%3))*(flying?.56+.5*y/seaH:1);
      cloud(i,u,line+y,z,.74*min(1,y/14),false);
    }
    for(let i=0;i<banks.length;i++) {
      const [side,offset,k]=banks[i];
      const t=offset+(dy*3.17+time*.67)/(seaH+156);
      const y=wrap(t,1)*(seaH+156)-78;
      const z=k*(flying?.58+.52*(y+78)/(seaH+156):1)*min(1.07,w/414);
      const cx=side*w+sin(i*2.13+dx*.033+time*.068)*31;
      cloud(i,cx,line+y,z,flying?min(1,max(0,y/31)):1,y>36);
    }
    g.globalAlpha=1;
    // A small flock alternates gliding and flapping.
    for(let i=0;i<4;i++) {
      const xx=round(wrap(w*.78+dx*2.2-time*8+i*13,w+75)-25);
      const yy=round(line+wrap(seaH*.29+dy*2.2+time*3,seaH+60)-30+i*6+sin(time*.72+i)*3);
      if(yy<=line) continue;
      const lift=round(sin(time*5+i*2.1)*1.25);
      dot(g,p.deep,xx-1,yy+1,3);
      dot(g,p.spark,xx-1,yy,3);
      for(const dir of [-1,1]) {
        dot(g,p.spark,xx+dir*2-1,yy-1,3);
        dot(g,p.spark,xx+dir*4-1,yy-1-lift,2);
      }
    }
  };
}
