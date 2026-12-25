// GULPWING • The little pilot and the cloud pests.
// All pieces of a moving part share a draw call. Baking the palette into
// vertices preserves the same bright arcade silhouettes at dusk and noon.
import * as T from 'three';
import {RADIUS,START_YAW} from './run.js';

const pi = Math.PI, tau = 2 * pi;
const { cos, sin, max, min, abs } = Math;
const navy = 0x181531, ink = 0x190d2a, cream = 0xfff8ce, white = 0xffffff;
const gold = 0xffae19, red = 0xfb3240, wine = 0xa4193c, aqua = 0x35efff;
const material = new T.MeshBasicMaterial({ vertexColors:true });
const molds = new Map();
const unit = new T.Vector3(), normal = new T.Vector3(), light = new T.Vector3(-.48,.75,.46).normalize();
const gleam = new T.Vector3(-.42,.61,.68).normalize();
const rot = new T.Euler(), q = new T.Quaternion(), mat = new T.Matrix4(), nm = new T.Matrix3();
const block = new T.BoxGeometry();
const balls = new Map();
const sides = [-1,1];
function batch(parent, id, build) {
  if (!molds.has(id)) {
    const xyz=[], colors=[], indices=[];
    function paint(geo, hex, pos, scale, angle=[0,0,0], gloss=0) {
      q.setFromEuler(rot.set(angle[0]||0,angle[1]||0,angle[2]||0));
      mat.compose(unit.fromArray(pos), q, normal.fromArray(scale));
      nm.getNormalMatrix(mat);
      const base = new T.Color(hex), offset = xyz.length/3;
      const {position:p,normal:n} = geo.attributes;
      for (let i=0;i<p.count;i++) {
        unit.fromBufferAttribute(p,i).applyMatrix4(mat);
        xyz.push(unit.x,unit.y,unit.z);
        normal.fromBufferAttribute(n,i).applyNormalMatrix(nm);
        const d = normal.dot(light);
        const k = d<-.48 ? .47 : d<-.09 ? .65 : d<.26 ? .82 : d<.63 ? .98 : 1.08;
        const g = gloss * max(0, (normal.dot(gleam) - .86) * 7) ** 2;
        // Warm highlights, blue bounce under the shapes.
        colors.push(min(1,base.r*(k*.81+.19)+g), min(1,base.g*k+g),
                    min(1,base.b*(k*.65+.35)+g+(1-k)*.027));
      }
      const index=geo.index;
      for(let i=0;i<(index?index.count:p.count);i++) indices.push(offset+(index?index.array[i]:i));
    }
    function egg(hex,pos,scale,angle,detail=12,gloss=.06) {
      if (!balls.has(detail)) balls.set(detail,new T.SphereGeometry(1,detail,Math.round(detail*.66)));
      paint(balls.get(detail),hex,pos,scale,angle,gloss);
    }
    function box(hex,pos,scale,angle) { paint(block,hex,pos,scale,angle); }
    function pin(hex,pos,rTop,rBase,h,angle,detail=12) {
      paint(new T.CylinderGeometry(rTop,rBase,h,detail),hex,pos,[1,1,1],angle);
    }
    // Extrude a drawing in the xy plane. Its origin is the depth midpoint.
    function slab(hex,pts,pos,h,angle) {
      const path = new T.Shape(pts.map(p=>new T.Vector2(...p)));
      const g = new T.ExtrudeGeometry(path,{depth:h,bevelEnabled:false}).translate(0,0,-h*.5);
      paint(g,hex,pos,[1,1,1],angle);
    }
    build({egg,box,pin,slab});
    const data = new T.BufferGeometry();
    data.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    data.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    data.setIndex(indices);
    molds.set(id,data);
  }
  const mesh = new T.Mesh(molds.get(id),material);
  mesh.name=id;
  parent.add(mesh);
  return mesh;
}
function group(parent) {
  const item = new T.Group(); parent.add(item); return item;
}
const soften = (x,a,b) => T.MathUtils.smoothstep(x,a,b);
const spring = x => 1 - (1-x)**2*cos(5.4*x);

// Keep light and gloss fixed in the scene while the sphere rotates under them.
const marbleGeometry=new T.SphereGeometry(RADIUS,32,22);
const marblePaint=new T.MeshPhongMaterial({color:0xffcf13,emissive:0x853200,specular:0xfff0b4,shininess:30});
function pilot(parent) {
  const head=group(parent);
  head.name='marble';
  head.add(new T.Mesh(marbleGeometry,marblePaint));
  batch(head,'shell',({egg,box,pin,slab})=>{
    // A small star roundel keeps the direction of roll readable on the back.
    pin(wine,[0,0,-.526],.189,.189,.025,[-pi/2,0,0],24);
    pin(red,[0,0,-.541],.169,.169,.022,[-pi/2,0,0],24);
    const star=Array.from({length:10},(_,i)=>{
      const r=i%2?.066:.146;
      return [sin(i*pi/5)*r,cos(i*pi/5)*r];
    });
    slab(cream,star,[0,0,-.554],.012);
    // Aviator's cap band and ear cups.
    pin(wine,[0,.299,0],.428,.51,.125,[],32);
    pin(red,[0,.303,0],.441,.506,.095,[],32);
    for(const s of sides){
      const axis=[0,0,-s*pi/2];
      pin(navy,[s*.514,.067,-.05],.165,.19,.065,axis);
      pin(wine,[s*.561,.067,-.05],.14,.153,.059,axis);
      pin(red,[s*.59,.067,-.05],.12,.142,.044,axis);
      pin(cream,[s*.614,.067,-.05],.082,.086,.018,axis);
      pin(gold,[s*.629,.067,-.05],.045,.05,.021,axis);
      egg(0xff813b,[s*.305,-.125,.441],[.073,.036,.022],[.17,.6*s,0]);
    }
    // Tiny curved smile.
    for (let j=-2;j<=2;j++){
      box(ink,[j*.041,-.193+.01*j*j,.524],[.052,.032,.031],[0,0,j*.39]);
    }
  });
  const goggles=batch(head,'flight glasses',({pin,box,egg})=>{
    box(navy,[0,0,.515],[.135,.063,.084]);
    box(gold,[0,.014,.559],[.103,.034,.021]);
    for(const s of sides){
      const x=s*.177, a=s*.314, axis=[pi/2,0,-a];
      pin(navy,[x,0,.504],.185,.187,.095,axis,16);
      pin(gold,[x+s*.013,0,.552],.157,.162,.04,axis,16);
      pin(0x243256,[x+s*.022,0,.573],.132,.134,.013,axis,16);
      egg(0x27bada,[x+s*.027,0,.581],[.115,.115,.047],[0,a,0],16,.63);
      box(0xb6ffff,[x+s*.035-.03,.054,.618+s*.011],[.114,.031,.017],[0,a,.64]);
      box(white,[x+s*.037+.024,.044,.625-s*.009],[.022,.023,.012],[0,a,.64]);
    }
  });
  const flaps=sides.map(s=>{
    const part=batch(head,'ear '+s,({slab})=>{
      const pts=p=>p.map(([x,y])=>[x*s,y]);
      slab(wine,pts([[0,-.08],[.186,-.02],[.28,.109],[.228,.127],[.302,.27],[.137,.212],[-.04,.092]]),[0,0,0],.08);
      slab(red,pts([[0,-.046],[.18,-.004],[.266,.117],[.098,.057],[.236,.153],[.31,.28],[.147,.227],[-.041,.094]]),[0,0,.026],.065);
      slab(cream,pts([[.158,.137],[.259,.193],[.31,.281],[.205,.247]]),[0,0,.062],.01);
    });
    part.position.set(.555*s,.04,-.037);
    return part;
  });
  const eyes=batch(head,'eyes',({egg})=>{
    for(const s of sides){
      const x=s*.172, a=s*.31;
      egg(ink,[x,0,.512],[.094,.156,.043],[0,a,0],16,0);
      egg(white,[x+s*.011-.019,.061,.548+s*.006],[.033,.041,.013],[0,a,0],10,0);
      egg(0x716194,[x+s*.01+.015,-.088,.543-s*.004],[.029,.02,.011],[0,a,0],8,0);
    }
  });
  const mouth=batch(head,'bottomless',({egg})=>{
    egg(0xda5618,[0,0,-.019],[.45,.32,.124],[],24,0);
    egg(ink,[0,0,0],[.427,.301,.132],[],24,0);
    egg(0xf84e6b,[0,-.19,.096],[.231,.096,.038],[-.32,0,0],16,.06);
    egg(0xff9e89,[-.072,-.14,.13],[.072,.02,.008],[],10,0);
  });
  const tread=batch(head,'rolling trim',({box})=>{
    for (const s of sides) for(let i=0;i<9;i++){
      const a=i*tau/9;
      box(i%3 ? 0xff9422 : cream, [s*.408,.369*cos(a),.369*sin(a)],
        [.045,.014,.115],[a,0,-s*.835]);
    }
  });
  return {head,eyes,goggles,flaps,mouth,tread};
}

function aircraft(parent) {
  const body=group(parent);
  batch(body,'racer',({pin,box,slab})=>{
    const barrel=(hex,z1,z2,r1,r2)=>pin(hex,[0,0,(z1+z2)*.5],r1,r2,z2-z1,[-pi/2,0,0],16);
    barrel(wine,-.754,-.702,.205,.242);
    barrel(red,-.702,-.499,.242,.269);
    barrel(cream,-.499,-.387,.269,.272);
    barrel(red,-.387,.176,.272,.259);
    barrel(red,.176,.7,.26,.101);
    barrel(cream,.7,.782,.102,.084);
    barrel(wine,.782,.88,.084,.046);
    barrel(navy,-.8,-.746,.086,.095);
    // Floating gold rim under the cockpit.
    pin(navy,[0,.154,-.04],.324,.264,.095,[],16);
    pin(gold,[0,.203,-.04],.325,.325,.038,[],16);
    pin(ink,[0,.227,-.04],.302,.302,.019,[],16);
    slab(red,[[-.4,.114],[-.636,.375],[-.808,.375],[-.873,.042],[-.7,.02]], [0,0,0],.091,[0,pi/2,0]);
    slab(cream,[[-.543,.269],[-.613,.35],[-.808,.35],[-.822,.269]],[0,0,0],.094,[0,pi/2,0]);
    for (const s of sides){
      const tail=p=>p.map(([x,z])=>[s*x,z]);
      slab(wine,tail([[0,.485],[.45,.652],[.459,.799],[.09,.793]]),[0,-.02,0],.079,[pi/2,0,0]);
      slab(red,tail([[0,.48],[.45,.642],[.453,.76],[0,.768]]),[0,.013,0],.075,[pi/2,0,0]);
      box(cream,[s*.337,.052,.695],[.078,.012,.14]);
    }
  });
  const wings = sides.map(s=>{
    const hinge=group(body);
    hinge.position.set(.154*s,-.039,-.166);
    batch(hinge,'wing '+s,({slab,pin,box})=>{
      const wing=(hex,y,depth,profile)=>slab(hex,profile.map(([x,z])=>[x*s,z]),[0,y,0],depth,[pi/2,0,0]);
      wing(wine,-.02,.11,[[0,-.27],[.94,-.108],[1.104,-.018],[1.104,.259],[.99,.318],[.09,.303]]);
      wing(red,.039,.084,[[0,-.273],[.939,-.109],[1.099,-.019],[1.099,.21],[.985,.267],[0,.271]]);
      wing(cream,.085,.016,[[.362,-.206],[.65,-.158],[.65,.269],[.362,.272]]);
      wing(cream,.084,.013,[[.95,-.105],[1.023,-.064],[1.023,.244],[.95,.267]]);
      // A roundel on each wing and alternating cooling slots.
      pin(navy,[s*.506,.1,.052],.135,.135,.012,[],12);
      pin(gold,[s*.506,.11,.052],.093,.093,.013,[],12);
      box(cream,[s*.506,.12,.052],[.088,.009,.088],[0,pi/4,0]);
      for(let i=0;i<3;i++) box(wine,[s*.808,.085,.165-i*.065],[.156,.009,.028]);
      // Beacon at wingtip.
      box(s>0 ? aqua : 0xffb22f,[1.09*s,.039,.03],[.039,.081,.106]);
    });
    return hinge;
  });
  const prop=batch(body,'prop',({pin,slab,egg})=>{
    for(let i=0;i<3;i++){
      const a=tau*i/3;
      slab(navy,[[-.034,.02],[.084,.34],[.065,.53],[-.033,.504],[-.057,.278]], [0,0,0],.04,[0,0,a]);
      slab(gold,[[-.036,.445],[.076,.457],[.067,.53],[-.033,.507]],[0,0,0],.045,[0,0,a]);
    }
    pin(cream,[0,0,-.046],.131,.141,.067,[pi/2,0,0]);
    egg(gold,[0,0,-.079],[.125,.125,.117]);
  });
  prop.position.z=-.803;
  return {body,wings,prop};
}

export function hero() {
  const root=new T.Group(), bank=group(root);
  const {head,eyes,goggles,flaps,mouth,tread}=pilot(bank);
  const {body,wings,prop}=aircraft(bank);
  const initial=new T.Quaternion().setFromEuler(new T.Euler(-.464,START_YAW,0,'YXZ'));
  const forward=new T.Quaternion().setFromEuler(new T.Euler(-.061,pi,0,'YXZ'));
  const sideAxis=new T.Vector3();
  let rise=0, roll=0;
  function animate({time:t=0,dt=.016,air=0,vx=0,vy=0,speed=0,gulp=0,blink=0,orientation}={}) {
    const a=soften(air,0,1), gulpSize=soften(gulp,0,1);
    const steer=T.MathUtils.clamp(vx/7,-1,1);
    const blend=1-Math.exp(-dt*10);
    rise+=(T.MathUtils.clamp(vy*.042,-.22,.22)-rise)*blend;
    roll+=(-.46*steer-roll)*blend;
    bank.rotation.set(a*(rise+.028*cos(t*5)),-a*steer*.12,a*roll);
    // Before the wings snap into place the pilot ducks and spins around.
    head.position.set(0,a*(.377+.189*gulpSize)-.085*sin(a*pi),a*(-.04+.218*gulpSize));
    head.scale.setScalar(1-.411*a + gulpSize*(.067+.53*a));
    // Eyes, cap, trim and winglets all share the physical orientation.
    head.quaternion.copy(initial);
    if(orientation)head.quaternion.premultiply(orientation);
    head.quaternion.slerp(forward,a*(1-gulpSize));
    // Look up into the enemy's arc before closing the jaw.
    if(gulpSize>0&&a===0)head.rotateX(-1.06*gulpSize);
    eyes.position.set(0,.019+.212*gulpSize,-.022*gulpSize);
    const wink=max(0,1-abs((t+.6)%3.57-.093)*11);
    eyes.scale.y=max(.074,(1-max(blink,wink))*(1-.53*gulpSize));
    goggles.rotation.x=-.762-.255*gulpSize-.021*sin(t*6);
    mouth.visible=gulpSize>.002;
    mouth.scale.set(.225+.775*gulpSize, .021+.979*gulpSize, .45+.55*gulpSize);
    mouth.position.set(0,-.185+.04*gulpSize,.5-.031*gulpSize);
    tread.visible=a<.86;
    const tilt=sideAxis.set(1,0,0).applyQuaternion(head.quaternion).y;
    for(let i=0;i<2;i++){
      const s=sides[i];
      // Tuck the lower winglet in as it passes the contact patch.
      const fold=(1-a)*soften(-s*tilt,.32,.89);
      flaps[i].scale.x=1-.93*fold;
      flaps[i].position.x=s*(.555-.09*fold);
      flaps[i].rotation.set(-.22-.42*a,s*(.267+.38*speed),s*(.13*sin(6*t+i*.46)-rise*.94));
    }
    body.visible=air>.025;
    if (body.visible) {
      body.scale.setScalar(max(.001,spring(soften(air,.025,.71))));
      const open=spring(soften(air,.212,.956));
      for(let i=0;i<2;i++){
        wings[i].rotation.set(0,-sides[i]*.8*(1-open),sides[i]*(1.22*(1-open)+.065));
        wings[i].scale.x=.14+.86*open;
      }
      prop.rotation.z+=dt*(15+air*32);
    }
  }
  animate();
  return {root, animate};
}

// Taffy-colored silhouettes identify each pest long before the player arrives.
function scowl({egg,box},z,glow) {
  for (const s of sides) {
    egg(glow,[s*.134,-.006,z],[.095,.097,.042],[0,s*.23,s*.54],12,0);
    egg(ink,[s*.104,-.019,z+.038],[.038,.062,.017],[0,s*.23,s*.27],10,0);
    box(ink,[s*.133,.063,z+.051],[.255,.067,.032],[0,s*.23,s*.464]);
  }
}
function urchin(parent) {
  batch(parent,'urchin',tool=>{
    const {egg,pin}=tool;
    egg(0x853bd3,[0,0,0],[.414,.414,.401],[],16,.32);
    egg(0x371555,[0,-.047,.21],[.342,.235,.196],[],16,.16);
    scowl(tool,.382,0xffdd39);
    for (const s of sides) {
      pin(cream,[s*.075,-.179,.36],.038,0,.082,[.21,0,-s*.16],5);
      egg(0xf066ff,[s*.283,-.115,.329],[.028,.028,.019]);
    }
  });
  const barbs=batch(parent,'spines',({pin})=>{
    for(let i=0;i<10;i++){
      const a=i*tau/10;
      const ring=r=>[-sin(a)*r,cos(a)*r,0];
      pin(0x50218f,ring(.429),.06,.122,.154,[0,0,a],6);
      pin(0xe693ff,ring(.553),0,.062,.103,[0,0,a],6);
    }
  });
  return t=>{barbs.rotation.z=t*1.43};
}
function imp(parent) {
  batch(parent,'imp',tool=>{
    const {egg,pin,slab}=tool;
    egg(0xff487d,[0,0,0],[.35,.347,.346],[],16,.41);
    egg(0x4b153e,[0,-.013,.183],[.31,.186,.178],[],16,.09);
    scowl(tool,.338,0xfaffd8);
    for(const s of sides){
      pin(cream,[s*.097,-.181,.288],.044,0,.102,[.13,0,-s*.14],5);
      pin(0x76124c,[s*.239,.279,0],.009,.126,.362,[0,0,-s*.33],5);
      slab(0xff618f,[[s*.176,.221],[s*.264,.349],[s*.293,.204]],[0,0,.039],.082);
      egg(0xb41d5a,[s*.16,-.28,.027],[.113,.117,.14],[0,0,.56*s],8);
    }
  });
  const fins=sides.map(s=>{
    const m=batch(parent,'bat wing '+s,({slab})=>{
      const p=pts=>pts.map(([x,y])=>[x*s,y]);
      slab(0x661655,p([[0,.06],[.215,.29],[.427,.24],[.314,.164],[.375,-.066],[.251,-.006],[.216,-.139],[.116,-.08],[.06,-.198],[0,-.134]]),[0,0,0],.082);
      slab(0xe53778,p([[.008,.044],[.227,.242],[.316,.228],[.26,.169],[.319,.011],[.214,.069],[.18,-.053],[.102,.015],[.041,-.098]]),[0,0,.047],.011);
    });
    m.position.set(.282*s,.037,-.024);
    return m;
  });
  return t=>{fins.forEach((m,i)=>m.rotation.set(-.29,sides[i]*.269,sides[i]*sin(t*13)*.56))};
}
function drone(parent) {
  batch(parent,'drone',tool=>{
    const {egg,box,pin}=tool;
    egg(0xff652d,[0,.023,0],[.375,.348,.351],[],16,.37);
    pin(wine,[0,-.18,0],.34,.241,.154);
    pin(navy,[0,-.283,0],.209,.168,.092);
    pin(0xffd335,[0,-.341,0],.163,.157,.056);
    egg(0x251733,[0,-.007,.197],[.389,.184,.182],[],16,.09);
    for(const s of sides){
      box(0xffdc24,[s*.137,-.008,.371],[.161,.08,.027],[0,.211*s,s*.41]);
      box(0xfffc85,[s*.137,.004,.377],[.168,.038,.03],[0,.211*s,s*.41]);
      pin(gold,[s*.386,.004,0],.1,.158,.122,[0,0,-s*pi/2]);
      box(cream,[s*.139,.235,.237],[.074,.087,.084],[.28,0,-.07*s]);
    }
    pin(0x592443,[0,.367,0],.057,.095,.076);
  });
  const blades=batch(parent,'rotor',({box,egg})=>{
    for(const s of sides) {
      box(navy,[s*.239,0,0],[.475,.037,.106]);
      box(cream,[s*.426,0,0],[.07,.044,.113]);
    }
    egg(gold,[0,0,0],[.113,.081,.093]);
  });
  blades.position.y=.434;
  return t=>{blades.rotation.y=t*24};
}
// A polished black marble. Its motion decides the roll, like the hero's.
function steelie(parent) {
  const ball=group(parent);
  batch(ball,'steelie',({egg,pin})=>{
    egg(0x2b2f45,[0,0,0],[RADIUS,RADIUS,RADIUS],[],24,1.5);
    pin(0x8d9bc4,[0,0,0],RADIUS*1.012,RADIUS*1.012,.07,[],32);
    for(const s of sides){
      pin(red,[0,s*(RADIUS-.02),0],.17,.2,.06,s>0?[]:[pi,0,0],16);
      pin(cream,[0,s*(RADIUS+.012),0],.09,.1,.03,s>0?[]:[pi,0,0],12);
    }
  });
  const step=new T.Quaternion(),axis=new T.Vector3();
  let x,s;
  return (t,e)=>{
    if(!e)return;
    parent.rotation.set(0,0,0);parent.position.y=0;
    if(x!==undefined){
      const dx=e.x-x,ds=e.s-s,d=Math.hypot(dx,ds);
      if(d>1e-5&&d<2)ball.quaternion.premultiply(step.setFromAxisAngle(axis.set(-ds/d,0,-dx/d),d/RADIUS));
    }
    x=e.x;s=e.s;
  };
}
// All spring and teeth: it stretches in the air and folds on the ground.
function hopper(parent) {
  const coils=batch(parent,'coils',({pin})=>{
    for(let i=0;i<4;i++) pin(i%2?0x1d9b4c:0x7bf05c,[0,-.4+i*.13,0],.31,.35,.09,[],14);
  });
  const head=batch(parent,'hopper head',tool=>{
    const {egg,pin}=tool;
    egg(0x46d95a,[0,.16,0],[.4,.31,.4],[],16,.35);
    egg(ink,[0,.1,.23],[.31,.13,.19],[],14,0);
    for(let i=-2;i<=2;i++){
      pin(cream,[i*.105,.17,.385-abs(i)*.03],.045,0,.1,[],5);
      pin(cream,[i*.105,.03,.385-abs(i)*.03],0,.045,.09,[],5);
    }
    for(const s of sides){
      egg(white,[s*.17,.43,.13],[.13,.14,.12],[],12,.1);
      egg(ink,[s*.17,.44,.235],[.062,.075,.035],[],10,0);
    }
  });
  return (t,e)=>{
    parent.rotation.set(-.2,.5,0);parent.position.y=0;
    const air=e?.b?sin(min(1,e.t/.46)*pi):0,squish=e?.squish||0;
    coils.scale.y=1+.75*air-.45*squish;
    head.position.y=.34*air-.2*squish;
  };
}
function missile(parent) {
  const flame=batch(parent,'missile',({pin,slab,egg})=>{
    pin(cream,[0,0,0],.17,.17,.62,[-pi/2,0,0],12);
    pin(red,[0,0,.42],.17,.02,.26,[-pi/2,0,0],12);
    pin(navy,[0,0,-.33],.12,.15,.1,[-pi/2,0,0],12);
    for(let i=0;i<4;i++) slab(red,[[.1,-.32],[.36,-.4],[.36,-.24],[.1,-.05]],[0,0,0],.05,[-pi/2,0,i*pi/2]);
    egg(0xffd83c,[0,0,-.46],[.11,.11,.2],[],8,0);
  });
  return (t,e)=>{
    const up=e&&e.life>5.9&&!e.back&&e.y<7&&e.move?.name==='rocket';
    parent.position.y=0;
    parent.rotation.set(up?-pi/2:0,e?.back?pi:0,t*5);
    flame.scale.setScalar(1+.05*sin(t*40));
  };
}
export function foe(kind=0) {
  const root=new T.Group(), mask=group(root);
  const motion=[urchin,imp,drone,steelie,hopper,missile][kind](mask);
  const rate=[4.3,6.5,5.8,1,1,1][kind];
  function animate(t=0,e) {
    if(kind<3){
      const beat=rate*t;
      mask.rotation.order='YXZ';
      mask.rotation.set(-.397+.064*cos(beat),.518+.145*sin(.56*beat),.122*sin(beat*.69));
      mask.position.y=.033*sin(beat);
    }
    motion(t,e);
  }
  animate();
  return {root,animate};
}

// Ground installations of the airborne stages. The origin is the runway floor.
const works={
  tank(p){
    batch(p,'fuel tank',({pin,box})=>{
      box(navy,[0,.08,0],[1.7,.16,1.5]);
      pin(0x1fa35a,[0,.72,0],.66,.66,1.12,[],18);
      pin(0x8dffa6,[0,1.32,0],.5,.66,.12,[],18);
      pin(cream,[0,.95,0],.675,.675,.16,[],18);
      pin(0x0e6b3c,[0,.34,0],.675,.675,.1,[],18);
      box(gold,[0,.7,.66],[.34,.5,.08]);
      box(navy,[0,.78,.71],[.2,.2,.04]);
      box(red,[.52,1.45,0],[.12,.24,.12]);
    });
  },
  turret(p){
    batch(p,'turret base',({pin,box})=>{
      box(navy,[0,.09,0],[1.6,.18,1.6]);
      pin(0x7a4bd0,[0,.42,0],.5,.72,.5,[],8);
      pin(gold,[0,.7,0],.52,.52,.08,[],16);
    });
    const gun=batch(p,'turret gun',({egg,pin,box})=>{
      egg(0xff5a3c,[0,0,0],[.48,.42,.48],[],16,.3);
      for(const s of sides) pin(navy,[s*.16,.08,.55],.075,.09,.75,[pi/2-.25,0,0],10);
      box(0xfff06a,[0,.24,.3],[.5,.1,.1]);
    });
    gun.position.y=.92;
    return (t,q,pilot)=>{if(pilot)gun.rotation.y=Math.atan2(pilot.x-q.x,q.s-pilot.s)};
  },
  silo(p){
    batch(p,'silo',({pin,box})=>{
      box(navy,[0,.1,0],[1.8,.2,1.8]);
      pin(0x5a6fa8,[0,.32,0],.66,.8,.3,[],16);
      pin(ink,[0,.48,0],.5,.5,.04,[],16);
      for(let i=0;i<8;i++) box(i%2?gold:navy,[.73*cos(i*pi/4),.36,.73*sin(i*pi/4)],[.2,.24,.2],[0,-i*pi/4,0]);
    });
    const round=batch(p,'silo missile',({pin})=>{
      pin(cream,[0,.3,0],.2,.2,.6,[],12);
      pin(red,[0,.72,0],.02,.2,.28,[],12);
    });
    return (t,q)=>{round.visible=!q.fired;round.position.y=.2+.05*sin(t*8)};
  },
  radar(p){
    batch(p,'radar base',({pin,box})=>{
      box(navy,[0,.1,0],[1.5,.2,1.5]);
      pin(cream,[0,.55,0],.24,.46,.8,[],10);
      pin(red,[0,.55,0],.33,.37,.16,[],10);
    });
    const dish=batch(p,'radar dish',({pin,egg,box})=>{
      pin(0xbfe4ff,[0,.42,.08],.78,.2,.26,[1.1,0,0],18);
      pin(0x3278a0,[0,.45,.13],.62,.16,.22,[1.1,0,0],18);
      box(gold,[0,.62,.42],[.07,.07,.6],[-.5,0,0]);
      egg(red,[0,.78,.66],[.12,.12,.12],[],10,.3);
    });
    dish.position.y=.9;
    return t=>{dish.rotation.y=sin(t*1.1)*1.2};
  }
};
export function installation(kind) {
  const root=new T.Group(),body=group(root);
  const motion=works[kind](body);
  const wreck=batch(root,'wreck',({pin,box})=>{
    pin(ink,[0,.03,0],.7,.8,.06,[],10);
    for(let i=0;i<5;i++) box(i%2?0x5b4a56:0x392c3f,[.4*cos(i*2.1),.13,.4*sin(i*2.1)],[.3,.18,.24],[i,i*.7,0]);
  });
  function animate(t,q,pilot) {
    body.visible=!q.gone;wreck.visible=!!q.gone;
    if(!q.gone)motion?.(t,q,pilot);
  }
  return {root,animate};
}

// The guardian of the fortress. Its chest opens while the core can be hurt.
export function robot() {
  const root=new T.Group(),body=group(root);
  const legs=sides.map(s=>{
    const leg=batch(body,'leg '+s,({box,pin})=>{
      box(navy,[0,.18,.12],[.86,.36,1.3]);
      box(red,[0,.4,.16],[.7,.14,1]);
      box(0x7b8ac2,[0,.98,0],[.46,1.1,.5]);
      box(navy,[0,.98,.26],[.3,.8,.06]);
      pin(gold,[0,1.55,0],.3,.3,.62,[0,0,pi/2],14);
    });
    leg.position.x=s*.72;
    return leg;
  });
  const torso=group(body);
  batch(torso,'torso',({box,pin,egg})=>{
    box(0x5a69ad,[0,1.86,0],[1.9,.5,1]);
    box(0x8fa0dc,[0,2.95,-.12],[2.7,1.8,1.1]);
    box(navy,[0,2.82,.44],[1.62,1.32,.12]);
    for(const s of sides){
      box(red,[s*1.14,3.3,.42],[.5,.7,.16]);
      box(gold,[s*1.14,2.52,.42],[.5,.16,.14]);
      pin(navy,[s*1.55,3.35,-.1],.44,.44,.5,[0,0,pi/2],14);
      box(0x7b8ac2,[s*1.85,2.9,.02],[.5,1.1,.62]);
      box(red,[s*1.85,3.42,.36],[.62,.62,1]);
      pin(ink,[s*1.85,3.42,.9],.22,.24,.1,[pi/2,0,0],14);
      pin(cream,[s*1.85,3.42,.95],.05,.16,.18,[pi/2,0,0],10);
    }
    box(0x8fa0dc,[0,4.18,-.05],[1.05,.72,.86]);
    box(ink,[0,4.2,.4],[.86,.3,.08]);
    pin(gold,[-.62,4.4,-.05],.06,.09,.7);
    pin(gold,[.62,4.4,-.05],.06,.09,.7);
    egg(red,[-.62,4.78,-.05],[.12,.12,.12]);
    egg(red,[.62,4.78,-.05],[.12,.12,.12]);
  });
  const eye=batch(torso,'visor',({box})=>{box(0xff4040,[0,0,0],[.34,.15,.05]);box(white,[0,.02,.02],[.16,.06,.04]);});
  eye.position.set(0,4.2,.46);
  const core=batch(torso,'core',({egg,pin})=>{
    pin(gold,[0,0,0],.6,.62,.1,[pi/2,0,0],20);
    egg(0x35efff,[0,0,.05],[.46,.46,.24],[],18,.9);
  });
  core.position.set(0,2.8,.5);
  const lids=sides.map(s=>{
    const lid=batch(torso,'lid '+s,({box})=>{
      box(0x46529a,[s*.36,0,0],[.72,1.2,.12]);
      box(gold,[s*.08,0,.05],[.1,1.1,.06]);
    });
    lid.position.set(0,2.8,.62);
    return lid;
  });
  function animate(t,b,open) {
    const stride=b.t*4;
    legs.forEach((m,i)=>{m.position.y=.24*max(0,sin(stride+i*pi));m.position.z=.2*cos(stride+i*pi)});
    torso.position.y=.06*sin(stride*2);
    torso.rotation.y=.1*sin(b.t*.9);
    lids.forEach((m,i)=>{m.position.x=sides[i]*.74*open;m.visible=open<.96});
    core.scale.setScalar((.9+.1*sin(t*12))*(b.flash?1.25:1));
    eye.position.x=.25*sin(t*3);
    body.visible=!b.flash||Math.floor(t*40)%2===0;
    if(b.gone)body.scale.setScalar(max(.01,1-(t-b.since)*1.6));
  }
  return {root,animate};
}
