// Orthographic CAD renderer. Positions are approximate millimetres. A software
// depth buffer and a second, per-part buffer keep picking available with no GPU.
const TAU=Math.PI*2, D2R=Math.PI/180;
const vadd=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const vmul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const vcross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vnorm=a=>vmul(a,1/(Math.hypot(...a)||1));
const vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const bound=(v,min,max)=>Math.min(max,Math.max(min,v));
const shade=(c,v)=> (Math.min(255,Math.round(((c>>16)&255)*v))<<16) | (Math.min(255,Math.round(((c>>8)&255)*v))<<8) | Math.min(255,Math.round((c&255)*v));
class Assembly {
  constructor(){
    this.p=[];this.faces=[];this.names=[''];this.map=new Map();this.anchors={};this.part('case');
  }
  part(name,x,y,z) {
    if(!this.map.has(name)) {this.map.set(name,this.names.length);this.names.push(name)}
    this.id=this.map.get(name);
    if(x!==undefined) this.anchors[name]=[x,y,z];
  }
  face(a,b,c,d,rgb,normal){
    let v=normal||vnorm(vcross(vsub(b,a),vsub(c,a)));
    this.faces.push([a,b,c,d,rgb,this.id,v]);
  }
  box(x,y,z,w,l,h,col,edges=false){
    const q0=[x,y,z],q1=[x+w,y,z],q2=[x+w,y+l,z],q3=[x,y+l,z];
    const p0=[x,y,z+h],p1=[x+w,y,z+h],p2=[x+w,y+l,z+h],p3=[x,y+l,z+h];
    this.face(p0,p1,p2,p3,col,[0,0,1]);this.face(q3,q2,q1,q0,col,[0,0,-1]);
    this.face(q0,q1,p1,p0,col,[0,-1,0]);this.face(q2,q3,p3,p2,col,[0,1,0]);
    this.face(q1,q2,p2,p1,col,[1,0,0]);this.face(q3,q0,p0,p3,col,[-1,0,0]);
    if(edges){
      const br=shade(col,1.22),s=.72;
      this.face(p0,p1,[x+w,y+s,z+h],[x,y+s,z+h],br,[0,0,1]);
      this.face(p1,p2,[x+w-s,y+l,z+h],[x+w-s,y,z+h],br,[0,0,1]);
    }
  }
  plate(x,y,z,w,h,col,axis=2){
    if(axis===2)this.face([x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z],col,[0,0,1]);
    else if(axis===-1)this.face([x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h],col,[0,-1,0]);
    else if(axis===1)this.face([x+w,y,z],[x,y,z],[x,y,z+h],[x+w,y,z+h],col,[0,1,0]);
    else if(axis===0)this.face([x,y,z],[x,y+w,z],[x,y+w,z+h],[x,y,z+h],col,[1,0,0]);
    else this.face([x,y+w,z],[x,y,z],[x,y,z+h],[x,y+w,z+h],col,[-1,0,0]);
  }
  tube(a,b,r,color,n=10,caps=true){
    const direction=vnorm(vsub(b,a));
    const u=vmul(vnorm(vcross(direction,Math.abs(direction[2])>.95?[0,1,0]:[0,0,1])),r),v=vcross(direction,u);
    let p=vadd(a,u),q=vadd(b,u);
    for(let i=1;i<=n;i++){
      const a0=i*TAU/n,o=vadd(vmul(u,Math.cos(a0)),vmul(v,Math.sin(a0)));
      let p2=vadd(a,o),q2=vadd(b,o);
      this.face(p,p2,q2,q,color);
      if(caps) {
        this.face(a,p2,p,null,color,vmul(direction,-1));
        this.face(b,q,q2,null,color,direction);
      }
      p=p2;q=q2;
    }
  }
  wire(path,r,col,quality=6){
    // Catmull-Rom interpolation for cable strain relief and natural bends.
    let a=path[0];
    for(let i=0;i<path.length-1;i++){
      let p0=path[i-1]||path[i],p1=path[i],p2=path[i+1],p3=path[i+2]||p2;
      for(let k=1;k<=quality;k++){
        let t=k/quality;
        let b=p1.map((p,j)=>.5*(2*p+(-p0[j]+p2[j])*t+(2*p0[j]-5*p+4*p2[j]-p3[j])*t*t+(-p0[j]+3*p-3*p2[j]+p3[j])*t*t*t));
        this.tube(a,b,r,col,7,false);a=b;
      }
    }
  }
  bake(){
    let pos=[],ids=new Map(),faces=[], normals=[],materials=[],parts=[];
    const idx=p=>{let i=ids.get(p);if(i!==undefined)return i;i=pos.length;pos.push(...p);ids.set(p,i);return i};
    for(let f of this.faces){
      faces.push(idx(f[0]),idx(f[1]),idx(f[2]),f[3]?idx(f[3]):-1);
      normals.push(...f[6]);materials.push(f[4]);parts.push(f[5]);
    }
    return {v:new Float32Array(pos),f:new Int32Array(faces),norm:new Float32Array(normals),materials:new Int32Array(materials),parts:new Uint16Array(parts),names:this.names,map:this.map,anchors:this.anchors};
  }
}
function cameraBasis(yaw,pitch) {
  let s=Math.sin(yaw*D2R),c=Math.cos(yaw*D2R),v=Math.sin(pitch*D2R),k=Math.cos(pitch*D2R);
  return {x:[c,s,0],y:[s*v,-c*v,-k],z:[s*k,-c*k,v]};
}
function projection(width,height,yaw,pitch,zoom,panX,panY,flat=false,exploded=false){
  const a=cameraBasis(yaw,pitch);
  const cx=width*.5+panX,cy=height*.505+panY;
  const pw=Math.abs(a.x[0])*478+Math.abs(a.x[1])*690;
  const ph=Math.abs(a.y[0])*478+Math.abs(a.y[1])*690+Math.abs(a.y[2])*(exploded?225:92);
  const k=Math.min(width*(flat?.92:.89)/pw,height*(flat?.94:.875)/ph)*zoom;
  const o=[225,322,exploded?94:43];
  const m=[a.x[0]*k,a.x[1]*k,0,cx-vdot(o,a.x)*k,a.y[0]*k,a.y[1]*k,a.y[2]*k,cy-vdot(o,a.y)*k,a.z[0]*k,a.z[1]*k,a.z[2]*k,-vdot(o,a.z)*k];
  return {a,k,m,p:(x,y,z)=>[m[0]*x+m[1]*y+m[3],m[4]*x+m[5]*y+m[6]*z+m[7],m[8]*x+m[9]*y+m[10]*z+m[11]]};
}
// Draw opaque triangles with interpolation in screen space, front and rear I/O
// share the same solids as the open-chassis view.
// Keep one reusable reduced-resolution frame per moving assembly. The full
// quality frame has its own pick map and can be cached while the model moves.
const motionFrames=new WeakMap();
function drawAssembly(ctx,model,cam,width,height,low,selected){
  const count=width*height,{v,f,norm,materials,parts}=model;
  let frame=low&&motionFrames.get(model);
  if(!frame||frame.width!==width||frame.height!==height){
    const image=ctx.createImageData(width,height);
    frame={width,height,image,pixels:new Uint32Array(image.data.buffer),depth:new Float32Array(count),
      ids:new Uint16Array(count),vertex:new Float32Array(v.length)};
    if(low)motionFrames.set(model,frame);
  }else{
    frame.ids.fill(0);frame.pixels.fill(0);
  }
  const {depth,ids,image,pixels,vertex}=frame,m=cam.m,c=cam.a;
  depth.fill(-1e5);
  const sx=c.x[0],sy=c.x[1],ux=c.y[0],uy=c.y[1],uz=c.y[2],vx=c.z[0],vy=c.z[1],vz=c.z[2];
  for(let i=0;i<v.length;i+=3){
    let x=v[i],y=v[i+1],z=v[i+2];
    vertex[i]=m[0]*x+m[1]*y+m[3];vertex[i+1]=m[4]*x+m[5]*y+m[6]*z+m[7];vertex[i+2]=m[8]*x+m[9]*y+m[10]*z+m[11];
  }
  let rgb=0,id=0;
  function tri(a,b,d){
    let x0=vertex[a],y0=vertex[a+1],z0=vertex[a+2],x1=vertex[b],y1=vertex[b+1],z1=vertex[b+2],x2=vertex[d],y2=vertex[d+1],z2=vertex[d+2];
    if(y1<y0){let t=x1;x1=x0;x0=t;t=y1;y1=y0;y0=t;t=z1;z1=z0;z0=t}
    if(y2<y0){let t=x2;x2=x0;x0=t;t=y2;y2=y0;y0=t;t=z2;z2=z0;z0=t}
    if(y2<y1){let t=x2;x2=x1;x1=t;t=y2;y2=y1;y1=t;t=z2;z2=z1;z1=t}
    const top=Math.max(0,Math.ceil(y0)),end=Math.min(height,Math.ceil(y2));
    if(top>=end||y2-y0<1e-6)return;
    const b1=(x1-x0)/(y1-y0),b2=(x2-x0)/(y2-y0),b3=(x2-x1)/(y2-y1);
    const dY=(z2-z0)/(y2-y0),dX=(z1-z0-dY*(y1-y0))/(x1-x0-b2*(y1-y0));
    if(!Number.isFinite(dX))return;
    for(let y=top;y<end;y++){
      let l=x0+b2*(y-y0),r=y<y1?x0+b1*(y-y0):x1+b3*(y-y1);
      const from=Math.max(0,Math.ceil(Math.min(l,r))),to=Math.min(width,Math.ceil(Math.max(l,r)));
      let z=z0+(y-y0)*dY+(from-l)*dX;
      for(let j=from+y*width,h=to+y*width;j<h;j++,z+=dX){
        if(z>=depth[j]-.001){depth[j]=z;ids[j]=id;pixels[j]=rgb}
      }
    }
  }
  for(let i=0,j=0,t=0;i<f.length;i+=4,j+=3,t++){
    const nx=norm[j],ny=norm[j+1],nz=norm[j+2];
    const front=nx*vx+ny*vy+nz*vz;
    if(front<=.001)continue;
    const side=nx*sx+ny*sy,up=-(nx*ux+ny*uy+nz*uz);
    const albedo=materials[t],r=(albedo>>16)&255,g=(albedo>>8)&255,b=albedo&255;
    const light=bound(.67+.30*nz-.15*side+.12*up+.1*front,.48,1.23);
    const edge=(1-front)**4,gloss=(Math.max(0,.89*front+.33*up-.28*side))**12;
    const spec=(.15+.8*Math.min(r,g,b)/255)*(edge*38+gloss*37);
    id=parts[t];
    const highlight=id===selected,boost=highlight?.72:1;
    const red=Math.min(255,boost*(r*light+spec)+(highlight?10:0)),green=Math.min(255,boost*(g*light+spec)+(highlight?41:0)),blue=Math.min(255,boost*(b*light+spec*1.065)+(highlight?82:0));
    rgb=(255<<24)|(blue<<16)|(green<<8)|red;
    tri(f[i],f[i+1],f[i+2]);if(f[i+3]>=0)tri(f[i],f[i+2],f[i+3]);
  }
  if(!low){
    // Approximate contact shadows by comparing opposite depth samples. The
    // pair cancels depth gradients on flat surfaces but darkens inner corners.
    const s=Math.max(1,Math.round(cam.k*2.6)),s2=Math.max(3,Math.round(cam.k*9)),s3=Math.max(7,Math.round(cam.k*22));
    let seed=59;
    for(let j=0;j<count;j++){
      if(!ids[j])continue;
      let z=depth[j],col=pixels[j],oc=0;
      const dx1=depth[j-1]-z,dx2=depth[j+1]-z,dy1=depth[j-width]-z,dy2=depth[j+width]-z;
      let gx=Math.abs(dx1)<Math.abs(dx2)?-dx1:dx2,gy=Math.abs(dy1)<Math.abs(dy2)?-dy1:dy2;
      if(Math.abs(gx)>6)gx=0;if(Math.abs(gy)>6)gy=0;
      for(let i=0;i<3;i++){
        const rad=i===0?s:i===1?s2:s3,eps=rad*.08;
        let h=rad*width;
        let u=depth[j+rad]-z-gx*rad,v0=depth[j-rad]-z+gx*rad,w=depth[j+h]-z-gy*rad,t=depth[j-h]-z+gy*rad;
        oc+=((u>eps?Math.min(1,u/rad):0)+(v0>eps?Math.min(1,v0/rad):0)+(w>eps?Math.min(1,w/rad):0)+(t>eps?Math.min(1,t/rad):0))*(i===0?.107:i===1?.076:.046);
      }
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      let k=Math.max(.42,1-oc),shine=(seed>>>29)-3;
      if(dx1<-2.5||dy1<-2.5)shine+=13;
      if(dx2<-4||dy2<-4)shine+=4;
      if(ids[j]===selected&&(ids[j+1]!==selected||ids[j-1]!==selected||ids[j-width]!==selected||ids[j+width]!==selected)){pixels[j]=0xfffc6a1d;continue}
      let diffuse=1-.000044*(j%width-width*.5)+.025*Math.sin((j%width)*.011+(j/width)*.007);
      k*=diffuse;
      pixels[j]=(255<<24)|(bound(((col>>16)&255)*k+shine,0,255)<<16)|(bound(((col>>8)&255)*k+shine,0,255)<<8)|(bound((col&255)*k+shine,0,255)|0);
    }
  }
  ctx.putImageData(image,0,0);
  return {ids,width,height,names:model.names};
}
