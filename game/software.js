// Orthographic CPU rasterizer for browsers which cannot create a WebGL 2
// context. Consumes the same Three.js camera, transforms and geometry.
import {Matrix4, Matrix3, Frustum, GreaterDepth} from 'three'
const {min,max,ceil,floor}=Math
const gamma=new Uint8ClampedArray(4096)
for(let i=0;i<gamma.length;i++){
  const a=i/4095
  gamma[i]=255*(a<.0031308?12.92*a:1.055*a**(1/2.4)-.055)
}
const srgb=v=>gamma[min(4095,max(0,v*4095|0))]
const pack=(r,g,b)=>0xff000000 | srgb(b)<<16 | srgb(g)<<8 | srgb(r)
export class SoftwareRenderer{
  constructor(canvas){
    this.ctx=canvas.getContext('2d',{alpha:true,willReadFrequently:true})
    if(!this.ctx)throw new Error('Canvas 2D unavailable')
    this.frustum=new Frustum()
    this.vp=new Matrix4()
    this.mvp=new Matrix4()
    this.normals=new Matrix3()
    this.xyz=new Float32Array(0)
    this.info={render:{frame:0}}
  }
  setSize(w,h){
    const s=min(1,760/max(w,h),405/min(w,h))
    this.w=this.ctx.canvas.width=max(1,Math.round(w*s))
    this.h=this.ctx.canvas.height=max(1,Math.round(h*s))
    this.frame=this.ctx.createImageData(this.w,this.h)
    this.depth=new Float32Array(this.w*this.h)
    this.pixels=new Uint32Array(this.frame.data.buffer)
  }
  render(scene,camera){
    scene.updateMatrixWorld()
    this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.vp)
    this.depth.fill(1)
    this.pixels.fill(0)
    const solid=[],translucent=[],sprites=[]
    scene.traverseVisible(node=>{
      if(node.isSprite){sprites.push(node);return}
      if(!node.isMesh||!this.frustum.intersectsObject(node))return
      if(node.material.opacity<1){
        if(node.material.opacity>.18)translucent.push(node)
      }else solid.push(node)
    })
    // The sort is stable: only the marble and its silhouette leave tree order.
    solid.sort((a,b)=>a.renderOrder-b.renderOrder)
    for(const node of solid)this.draw(node)
    for(const node of translucent)this.draw(node)
    this.ctx.putImageData(this.frame,0,0)
    this.ctx.globalCompositeOperation='lighter'
    this.ctx.globalAlpha=.39
    for(const node of sprites){
      const m=this.mvp.multiplyMatrices(this.vp,node.matrixWorld).elements
      const k=node.scale.x*this.w/(camera.right-camera.left)
      this.ctx.drawImage(node.material.map.image,(this.w*(1+m[12])-k)*.5,(this.h*(1-m[13])-k)*.5,k,k)
    }
    this.ctx.globalAlpha=1
    this.ctx.globalCompositeOperation='source-over'
    this.info.render.frame++
  }
  draw(node){
    const geo=node.geometry,mat=node.material
    const pos=geo.attributes.position.array,idx=geo.index?.array
    const rgb=geo.attributes.color?.array,normal=geo.attributes.normal?.array
    const light=mat.isMeshLambertMaterial||mat.isMeshPhongMaterial
    const n=light?this.normals.getNormalMatrix(node.matrixWorld).elements:null
    const m=this.mvp.multiplyMatrices(this.vp,node.matrixWorld).elements
    const width=this.w,height=this.h
    if(pos.length>this.xyz.length)this.xyz=new Float32Array(pos.length)
    const v=this.xyz
    for(let i=0;i<pos.length;i+=3){
      const x=pos[i],y=pos[i+1],z=pos[i+2]
      v[i]=(1+m[0]*x+m[4]*y+m[8]*z+m[12])*width*.5-.5
      v[i+1]=(1-m[1]*x-m[5]*y-m[9]*z-m[13])*height*.5-.5
      v[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
    }
    const count=idx?idx.length:pos.length/3,base=mat.color
    const depth=this.depth,pixels=this.pixels,alpha=mat.opacity,behind=mat.depthFunc===GreaterDepth
    let cr=base.r,cg=base.g,cb=base.b
    for(let j=0;j<count;j+=3){
      let a=(idx?idx[j]:j)*3,b=(idx?idx[j+1]:j+1)*3,c=(idx?idx[j+2]:j+2)*3
      if(v[a+1]>v[b+1]){const tmp=a;a=b;b=tmp}
      if(v[b+1]>v[c+1]){const tmp=b;b=c;c=tmp}
      if(v[a+1]>v[b+1]){const tmp=a;a=b;b=tmp}
      const ay=v[a+1],by=v[b+1],cy=v[c+1],first=max(0,ceil(ay)),last=min(height,ceil(cy))
      if(last<=first)continue
      const ax=v[a],bx=v[b],cx=v[c]
      if(max(ax,bx,cx)<0||min(ax,bx,cx)>=width)continue
      const dy1=by-ay,dy2=cy-ay,dx1=bx-ax,dx2=cx-ax,area=dx1*dy2-dx2*dy1
      if(Math.abs(area)<.000001)continue
      const az=v[a+2],dz1=v[b+2]-az,dz2=v[c+2]-az
      const zx=(dz1*dy2-dz2*dy1)/area,zy=(dx1*dz2-dx2*dz1)/area
      const long=dx2/dy2,upper=dy1===0?0:dx1/dy1,lower=by===cy?0:(cx-bx)/(cy-by)
      if(rgb){
        cr=(rgb[a]+rgb[b]+rgb[c])/3
        cg=(rgb[a+1]+rgb[b+1]+rgb[c+1])/3
        cb=(rgb[a+2]+rgb[b+2]+rgb[c+2])/3
      }
      let f=1
      if(light&&normal){
        const x=normal[a],y=normal[a+1],z=normal[a+2]
        const u=n[0]*x+n[3]*y+n[6]*z,t=n[1]*x+n[4]*y+n[7]*z,w=n[2]*x+n[5]*y+n[8]*z
        f=.45+.76*max(0,(-.45*u+.81*t+.33*w)/Math.sqrt(u*u+t*t+w*w))
      }
      const color=pack(cr*f+(mat.emissive?.r||0),cg*f+(mat.emissive?.g||0),cb*f+(mat.emissive?.b||0))
      for(let y=first;y<last;y++){
        const x1=ax+(y-ay)*long,x2=y<by?ax+(y-ay)*upper:bx+(y-by)*lower
        const l=max(0,ceil(min(x1,x2))),r=min(width,ceil(max(x1,x2)))
        let z=az+zx*(l-ax)+zy*(y-ay)
        for(let k=y*width+l,end=y*width+r;k<end;k++,z+=zx){
          if(behind?z<=depth[k]||depth[k]===1:z>=depth[k])continue
          if(!behind)depth[k]=z
          if(alpha===1)pixels[k]=color
          else{
            const old=pixels[k],a=alpha,b=1-alpha
            pixels[k]=0xff000000|((color&255)*a+(old&255)*b)|
              (((color>>8&255)*a+(old>>8&255)*b)<<8)|(((color>>16&255)*a+(old>>16&255)*b)<<16)
          }
        }
      }
    }
  }
}
