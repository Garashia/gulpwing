// Harbor scenery. Each design is baked into a single vertex-coloured mesh.
// Only the self-lit pixels and the turbine rotor need a second draw.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const paint = new T.MeshLambertMaterial({vertexColors:true});
const light = new T.MeshBasicMaterial({vertexColors:true});
const models = new Map();
const ink=0x24436a, blue=0x3278a0, white=0xfff9df, ivory=0xffe8bb,
      red=0xff413e, vermilion=0xd72740, gold=0xffad2e;
const foliage = [
  [0x06766d,0x0ba669,0x34ce64,0x90e944,0xc2f967],
  [0xb54679,0xe95783,0xff829b,0xffacc0,0xffd5d7],
  [0x2d3378,0x3058a3,0x338ac5,0x50cee3,0x98fff3]
];

function bake(kind,world,seed) {
  const bodies=[], highlights=[];
  const leaves=foliage[world];
  const pi=Math.PI, tau=pi*2, sin=Math.sin, cos=Math.cos;
  // Flat faces keep the pixel-sized highlights crisp at a distance.
  function add(g,c,lit=false) {
    const count=g.attributes.position.count, rgb=new T.Color(c);
    const attr=new T.BufferAttribute(new Float32Array(count*3),3);
    for(let i=0;i<count;i++) attr.setXYZ(i,rgb.r,rgb.g,rgb.b);
    g.setAttribute('color',attr);
    g.deleteAttribute('uv');
    (lit?highlights:bodies).push(g);
  }
  function box(c,x,y,z,w,h,d,turn=0,tilt=0,lit=false) {
    const g=new T.BoxGeometry(w,h,d);
    g.rotateZ(tilt).rotateY(turn).translate(x,y,z);
    add(g,c,lit);
  }
  function rod(c,a,b,width,depth=width) {
    const start=new T.Vector3(...a), end=new T.Vector3(...b);
    const axis=end.clone().sub(start), mid=start.lerp(end,.5);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.clone().normalize());
    add(new T.BoxGeometry(width,axis.length(),depth).applyQuaternion(q).translate(...mid),c);
  }
  function patch(c,a,b,d,e,lit=false) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(e?[...a,...b,...d,...e]:[...a,...b,...d],3));
    g.setIndex(e?[0,1,2,0,2,3]:[0,1,2]);
    g.computeVertexNormals();
    add(g,c,lit);
  }
  function tier(c,y1,y2,r1,r2=r1,n=12,x=0,z=0,lit=false) {
    const g=new T.CylinderGeometry(r2,r1,y2-y1,n,1,false,pi/n);
    // Recreate the normals on the non-shared vertices of the polygon sides.
    const flat=g.toNonIndexed();
    flat.computeVertexNormals();
    flat.setIndex(Array.from({length:flat.attributes.position.count},(_,i)=>i));
    add(flat.translate(x,(y1+y2)*.5,z),c,lit);
  }
  // Ring of posts with a coloured cap, used on the gallery and lantern.
  function posts(c,y1,y2,r,w,n) {
    for(let i=0;i<n;i++) {
      const a=(i+.5)*tau/n;
      box(c,r*sin(a),(y1+y2)*.5,r*cos(a),w,y2-y1,w,a);
    }
  }
  function radial(c,x,y,z,a,r,w,h,d,tilt=0,lit=false) {
    box(c,x+r*cos(a),y,z-r*sin(a),w,h,d,a,tilt,lit);
  }
  function palm() {
    const lean=[0,-.072,-.127,-.142,-.117,-.066,.018,.113,.18];
    const turn=.6+seed*2.1;
    for(let i=0;i<lean.length-1;i++) {
      const y=.238*i, r=.176-i*.006;
      const x=lean[i]*cos(turn), z=-lean[i]*sin(turn);
      const x2=lean[i+1]*cos(turn), z2=-lean[i+1]*sin(turn);
      rod(i%2?0xe39445:0xc47335,[x,y,z],[x2,y+.25,z2],r*1.62);
      tier(0x9f5534,y,y+.052,r*1.06,r,7,x,z);
    }
    const x=.18*cos(turn), z=-.18*sin(turn);
    for(let i=0;i<8;i++) {
      const a=i*tau/8+turn, high=i%2, l=high?.86:1;
      const y=1.93+high*.21+sin(a*3)*.06;
      // Overlapping segments form the arc. Separated tips cut a notch into each leaf.
      radial(leaves[1],x,y-.02,z,a,.19,.55,.135,.31,.44);
      radial(leaves[high?3:2],x,y+.091,z,a,.55*l,.45,.142,.44,.06);
      radial(leaves[high?4:3],x,y+.168,z,a,.51*l,.42,.036,.073,.07);
      radial(leaves[high?2:1],x,y+.021,z,a,.876*l,.36,.131,.365,-.49);
      radial(leaves[high?3:2],x,y-.134,z,a,1.097*l,.25,.115,.26,-.88);
      radial(leaves[1],x,y-.308,z,a,1.188*l,.209,.10,.143,-1.26);
    }
    for(let i=0;i<3;i++) {
      const a=i*tau/3+.11;
      radial(0xae572b,x,1.783+i*.052,z,a,.197,.26,.276,.233,.25);
      radial(0xf89a36,x,1.822+i*.052,z,a,.327,.04,.104,.073,.25);
      radial(leaves[3],x,2.21,z,a,.1,.409,.108,.132,1.11);
    }
  }
  function blossomTree() {
    tier(0x824052,0,.22,.31,.18,6);
    rod(0x994351,[0,.06,0],[-.15,1.06,0],.27);
    rod(0x994351,[-.15,1,0],[.21,1.83,.1],.244);
    for(let i=0;i<6;i++) {
      const a=i*tau/6+seed*2.11, r=.684+.095*sin(a*5), h=1.37+i%2*.39;
      const x=r*cos(a), z=-r*sin(a);
      rod(0x723656,[-.08,h-.64,0],[x,h,z],.15);
      tier(leaves[1],h-.14,h+.08,.43,.586,8,x,z);
      tier(leaves[2+i%2],h+.08,h+.427,.59,.542,8,x,z);
      tier(leaves[4],h+.427,h+.545,.538,.31,8,x,z);
      radial(leaves[3],x,h+.11,z,a,.5,.28,.29,.293);
      radial(leaves[4],x,h-.12,z,a,.42,.085,.21,.087);
      radial(white,x,h+.59,z,a,.18,.126,.13,.13);
    }
    tier(leaves[2],1.85,2.28,.64,.65,8);
    tier(leaves[3],2.28,2.5,.674,.52,8);
    tier(leaves[4],2.5,2.586,.515,.33,8);
  }
  function pine() {
    tier(ink,0,.97,.204,.106,6);
    for(let i=0;i<4;i++) {
      const y=.37+i*.435, r=.923-i*.151;
      tier(leaves[0],y,y+.102,r*.82,r,8);
      tier(leaves[i>=2?2:1],y+.102,y+.39,r,r*.58,8);
      tier(leaves[i>=2?4:3],y+.39,y+.793,r*.594,.029,8);
      for(let j=0;j<5;j++) radial(gold,0,y+.23,0,j*tau/5+seed+i*.44,r*.78,.109,.112,.111,0,true);
    }
    box(0xffde52,0,2.514,0,.25,.25,.25,.53,.785,true);
    box(white,0,2.512,0,.08,.52,.074,.53,0,true);
  }
  function bush() {
    for(let i=0;i<9;i++) {
      const a=i*tau/9+seed*2.7, y=.158+sin(a*4)*.063;
      radial(leaves[i%2+1],0,y,0,a,.28,.54,.211,.236,.5);
      radial(leaves[i%2+2],0,y+.133,0,a,.185,.465,.186,.172,.97);
      radial(leaves[4],0,y+.201,0,a,.28,.229,.056,.098,.97);
    }
    for(let i=0;i<4;i++) {
      const a=i*tau/3+seed, r=i===3?0:.346, h=i===3?.658:.478+sin(a*4)*.091;
      const c=[i%2?0xff5d52:white,white,0xffde54][world];
      radial(leaves[1],0,h*.5,0,a,r,.049,h,.049);
      radial(c,0,h,0,a,r,.264,.105,.102,.34);
      radial(c,0,h,0,a,r,.098,.115,.255,.38);
      radial(gold,0,h+.065,0,a,r,.092,.086,.093,0,world===2);
    }
  }
  function lighthouse() {
    tier(ink,0,.22,.98,.95);
    tier(blue,.22,.353,.952,.871);
    tier(white,.353,.51,.887,.879);
    tier(vermilion,.51,.651,.851,.823);
    for(let i=0;i<4;i++) {
      const r=.812-i*.061;
      tier(i%2?red:white,.651+i*.645,.651+(i+1)*.645,r,r-.061);
    }
    for(let i=0;i<4;i++) {
      const a=i*pi/2;
      for(let j=0;j<2;j++) {
        const y=2.252-j*1.29;
        if(i===3 && j===1) continue;
        radial(ink,0,y,0,a,.639+j*.12,.065,.346,.205);
        radial(0x89eaff,0,y+.059,0,a,.677+j*.12,.032,.16,.102);
        radial(blue,0,y-.187,0,a,.644+j*.12,.133,.064,.297);
      }
    }
    box(ink,0,.823,.796,.442,.68,.091);
    box(blue,0,.82,.849,.309,.594,.052);
    box(gold,.083,.807,.903,.071,.071,.069);
    box(blue,0,.448,.918,.603,.127,.385);
    tier(white,3.231,3.368,.575,.724);
    tier(ink,3.368,3.5,.745,.898);
    tier(blue,3.5,3.579,.926);
    posts(ink,3.567,3.906,.86,.046,12);
    for(let i=0;i<12;i++) radial(ink,0,3.91,0,i*tau/12,.831,.062,.064,.486);
    tier(vermilion,3.571,3.825,.479);
    tier(gold,3.825,3.893,.501);
    tier(0xffed84,3.893,4.377,.427,.427,8,0,0,true);
    posts(ink,3.864,4.435,.445,.065,8);
    tier(ink,4.377,4.471,.545);
    tier(red,4.471,4.586,.652,.526);
    tier(red,4.586,4.818,.466,.112);
    tier(ink,4.816,4.952,.066);
    box(gold,0,4.99,0,.146,.139,.146);
  }
  function windmill() {
    const y=2.541;
    tier(ink,0,.123,.446);
    tier(red,.123,.341,.386,.334,8);
    tier(white,.341,y,.245,.111,8);
    box(ivory,0,y,-.064,.368,.375,.668);
    box(blue,0,y,-.374,.371,.293,.119);
    // Local origin is the rotor's axle.
    for(let i=0;i<3;i++) {
      const a=i*tau/3+.492;
      const blade=(c,r,w,h,offset=0)=>box(c,r*cos(a)-offset*sin(a),r*sin(a)+offset*cos(a),0,w,h,.099,0,a,true);
      blade(white,.601,1.205,.159);
      blade(white,.608,.822,.11,.119);
      blade(red,1.277,.155,.16);
      blade(white,1.405,.114,.143);
    }
    box(blue,0,0,.027,.371,.357,.208,0,.785,true);
    box(red,0,0,.17,.247,.251,.155,0,.785,true);
    box(white,0,0,.266,.102,.106,.085,0,.785,true);
  }
  function balloon() {
    const a=[red,0xeb3c77,0x6a59d1][world], b=[vermilion,0xb53071,0x403ba5][world];
    box(0x984632,0,.141,0,.442,.282,.444);
    box(0xd87737,0,.18,0,.462,.188,.466);
    box(gold,0,.28,0,.502,.062,.511);
    for(const x of [-1,1]) for(const z of [-1,1]) {
      rod(ink,[x*.203,.26,z*.203],[x*.331,.966,z*.331],.026);
      box(ivory,x*.19,.162,z*.19,.101,.183,.105);
    }
    tier(ink,.581,.688,.178,.228,8);
    tier(gold,.688,.893,.101,.21,7,0,0,true);
    tier(b,.784,.955,.364,.421);
    const profile=[[.942,.407],[1.168,.577],[1.522,.916],[1.887,1.094],[2.016,1.128],
      [2.252,1.15],[2.513,1.099],[2.844,.973],[3.123,.714],[3.314,.332],[3.336,0]];
    const n=24;
    function point(k,j) {
      const [y,r]=profile[j], angle=tau*k/n;
      const radius=r*(k%2?1:.961);
      return [sin(angle)*radius,y,cos(angle)*radius];
    }
    for(let i=0;i<n;i++) for(let j=0;j<profile.length-1;j++) {
      const stripe=i%4<2, c=stripe?(j===0||j===1?b:a):(j<3?ivory:white);
      const p=point(i,j), q=point(i+1,j), s=point(i+1,j+1), t=point(i,j+1);
      if(stripe && (j===4||j===5)) {
        // Golden diamond around the envelope's equator.
        const alt=(i%2===0)===(j===5), vertices=alt?[p,q,s,t]:[q,s,t,p];
        patch(i%2===0?gold:c,...vertices.slice(0,3));
        patch(i%2===0?c:gold,vertices[0],vertices[2],vertices[3]);
      } else patch(c,p,q,s,j===9?null:t);
    }
    tier(b,3.313,3.389,.324,.197);
    tier(gold,3.389,3.464,.09);
  }
  function crystal() {
    const colors=[
      [0x007fb2,0x0ec4df,0x5cfff4,0xc4fff4],
      [0xc1226e,0xfa4f89,0xff9993,0xffebc6],
      [0xda6518,0xff9a16,0xffcd3e,0xfff6ac]
    ][world];
    for(let i=0;i<5;i++) {
      const a=i*tau/4+seed, center=i===4, h=center?1.48:.681+sin(a*3)*.226;
      const x=cos(a)*(center?0:.254), z=sin(a)*(center?0:.254), r=center?.311:.163;
      const tip=[x*2.39,h,z*2.39];
      function facet(k,end) {
        const angle=k*tau/5+.11, f=end?2:1;
        return [x*f+sin(angle)*r,end?h*.712:0,z*f+cos(angle)*r];
      }
      for(let j=0;j<5;j++) {
        patch(colors[j%3],facet(j,0),facet(j+1,0),facet(j+1,1),facet(j,1));
        patch(colors[2+j%2],facet(j,1),facet(j+1,1),tip,null,true);
      }
    }
    for(const [x,y,z] of [[.42,1.165,.148],[-.52,.848,.206]]) {
      box(white,x,y,z,.047,.232,.048,0,0,true);
      box(colors[3],x,y,z,.157,.046,.053,.565,0,true);
    }
  }
  function flag() {
    tier(ink,0,.096,.186,.15,8);
    tier(red,.096,.218,.136,.079,8);
    tier(ink,.218,1.589,.039,.033,6);
    box(gold,0,1.609,0,.129,.129,.129,.641);
    for(let i=0;i<6;i++) for(let j=0;j<4;j++) {
      const z=.091*sin(i*1.04), zn=.091*sin((i+1)*1.04);
      box((i+j)%2?white:ink,.105+i*.14,1.436-j*.14+.026*sin(i),.5*(z+zn),
        Math.hypot(.14,zn-z),.14,.036,Math.atan2(z-zn,.14));
    }
  }
  function buoy() {
    tier(ink,0,.081,.288);
    tier(red,.081,.261,.294,.217,8);
    tier(white,.261,.403,.217,.155,8);
    tier(red,.403,.501,.155,.112,8);
    tier(ink,.501,.592,.164);
    tier(0xffdc66,.592,.812,.095,.094,8,0,0,true);
    posts(ink,.588,.795,.112,.024,4);
    tier(red,.789,.876,.147,.047,8);
  }
  const make={palm:[palm,blossomTree,pine][world],bush,lighthouse,windmill,balloon,crystal,flag,buoy}[kind];
  if(!make) throw new RangeError('Unknown prop: '+kind);
  make();
  function merged(parts,material) {
    const mesh=new T.Mesh(mergeGeometries(parts,false),material);
    mesh.castShadow=mesh.receiveShadow=material===paint;
    return mesh;
  }
  const model=merged(bodies,paint);
  if(highlights.length) {
    const rotor=kind==='windmill', detail=merged(highlights,rotor?paint:light);
    if(rotor) {
      detail.name='rotor';
      detail.position.set(0,2.541,.353);
    }
    model.add(detail);
  }
  return model;
}

export function prop(kind,world=0,seed=0) {
  if(!['palm','bush','balloon','crystal'].includes(kind)) world=0;
  const variant=['palm','bush','crystal'].includes(kind)?Math.abs(Math.trunc(seed))%3:0;
  const key=kind+':'+world+':'+variant;
  if(!models.has(key)) models.set(key,bake(kind,world,variant));
  return models.get(key).clone();
}
