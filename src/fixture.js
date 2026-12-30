// Section views use the same depth buffer and part picking as the full rack.
// Bake once per component. The travel, latch angles and connector clearance
// are illustrative; the workshop does not describe production tolerances.
function serviceFixture(kind,number,backplane=true){
  const g=new Assembly(),B=g.box.bind(g),T=g.tube.bind(g),P=g.plate.bind(g),part=g.part.bind(g);
  const steel=0xa2b0be,silver=0xcbd5de,shine=0xe6ecf1,rail=0x708191,hole=0x101922,
    dark=0x242f3b,edge=0x475669,blue=0x267ee7,amber=0xff9415,sun=0xffbc47,
    board=0x086348,trace=0x288368,chip=0x1f2730,gold=0xffcb54,paper=0xf5f6ef;
  const decal=[],spots={},guides=[];
  let views,travel,frames,pose;
  const mark=(id,xyz,group=g.names[g.id])=>{spots[id]={xyz,group}};
  const label=(origin,right,down,content,size,ink='#253247',bold=500)=>{
    decal.push({origin,right,down,content,size,ink,bold,group:g.names[g.id]});
  };
  function pin(x,y,z,r,dir='z'){
    const offset=dir==='x'?[1,0,0]:dir==='y'?[0,-1,0]:[0,0,1],a=[x,y,z],b=vadd(a,vmul(offset,r*.32));
    T(a,b,r,steel,12);T(b,vadd(b,vmul(offset,.08)),r*.71,silver,10);
    const plate=(u,v,w,h)=>dir==='x'?P(b[0]+.14,y+u,z+v,w,h,dark,0):dir==='y'?P(x+u,b[1]-.14,z+v,w,h,dark,-1):P(x+u,y+v,b[2]+.14,w,h,dark);
    plate(-r*.55,-r*.112,r*1.1,r*.224);plate(-r*.112,-r*.55,r*.224,r*1.1);
  }
  function serial(x,y,z,w,h,face){
    let k=0;
    for(let u=0;u<w-.8;){
      const t=[.27,.51,.2,.28,.68,.26,.38][(k*k+3*k+number)%7];
      if(face===0)P(x,y+u,z,t,h,hole,0);else P(x+u,y,z,t,h,hole,face);
      k++;u+=t+.24+(k%3)*.075;
    }
  }
  function rotor(x,y,z,r){
    T([x,y,z],[x,y-1,z],r,hole,40);
    for(let i=0;i<9;i++){
      const a=i*TAU/9,v=(f,t)=>[x+r*f*Math.cos(a+t),y-1.25,z+r*f*Math.sin(a+t)];
      g.face(v(.21,.05),v(.89,.34),v(.93,.81),v(.36,.68),0x4b5968,[0,-1,0]);
      g.face(v(.29,.04),v(.87,.34),v(.89,.38),v(.31,.17),0x687786,[0,-1,0]);
    }
    T([x,y-1.32,z],[x,y-2.2,z],r*.32,dark,28);
    T([x,y-2.2,z],[x,y-2.4,z],r*.23,steel,20);
    for(let k=1;k<=4;k++)for(let i=0;i<28;i++){
      const a=i*TAU/28,b=(i+1)*TAU/28,l=r*(.18+k*.19);
      T([x+Math.cos(a)*l,y-3,z+Math.sin(a)*l],[x+Math.cos(b)*l,y-3,z+Math.sin(b)*l],r*.022,rail,6,false);
    }
    for(let a of [Math.PI/4,-Math.PI/4]){
      let dx=r*.72*Math.cos(a)*1.4,dz=r*.72*Math.sin(a)*1.4;
      T([x-dx,y-3.2,z-dz],[x+dx,y-3.2,z+dz],r*.032,edge,7);
    }
  }
  // Central dimensions are local to each fixture. The two camera presets
  // share an identical physical axis, including the lever's final travel.
  if(kind==='disk'){
    views=[[59,18],[83,5]];travel=[0,118,0];
    frames=[[-8,-181,-3],[27,119,84]];
    part('socket');
    // Cutaway bay. The nearest side plate is omitted to expose the mating joint.
    B(-5,0,0,31,115,3,rail,true);
    B(-4,0,3,3,115,75,steel,true);
    for(let j=0;j<2;j++){
      const x=j?20:-1;
      B(x,1,3,3.5,110,3.2,silver,true);
      B(x,1,6.1,3.5,109,1,dark);
      B(x,1,75,3.5,110,2.6,silver,true);
      B(x,1,74,3.5,110,1,edge);
      for(let i=0;i<6;i++)P(x+.4,6+i*17,77.7,2.3,8,rail);
      B(x,0,3,3.5,4,76,rail,true);
      B(x-.25,-1,3,4,3,76,edge,true);
      B(x,1,3,4,6,6,silver,true);B(x,1,70,4,6,7,silver,true);
    }
    for(let j=0;j<5;j++){
      for(let i=0;i<10;i++)P(-.94,6+i*10,15+10*j,5,4,rail,0);
      B(-.95,4,10+j*13,.3,100,1.1,silver);
    }
    for(let i=0;i<6;i++)B(20,9+i*17,4,4.5,8,1,rail);
    B(-5,109,0,32,8,4,silver,true);B(-5,109,77,32,7,3,steel,true);
    if(backplane){
      B(-4,112,3,30,3,75,board,true);
      for(let i=0;i<9;i++){
        B(-2+i*2.9,111.72,12,.52,.26,47,trace);
        B(23,110.8,8+i*7,1.6,1.5,3.6,i%3?gold:chip);
      }
      for(let x of [0,21])for(let z of [7,73])pin(x,112,z,1.65,'y');
      B(6,106,13,14,6,48,hole,true);B(7,105,14,10,4,46,dark);
      for(let z of [16,43]){
        B(8,104,z,7,5,21,hole);
        for(let j=0;j<10;j++)P(9,103.92,z+.5+j*1.82,4.8,1,gold,-1);
      }
      mark('mate',[17,105,35]);
    }else mark('mate',[14,114,40]);
    mark('target',[20,5,11]);mark('track',[23,62,6]);
    guides.push([[20,-12,7],[20,102,7]],[[20,-12,74],[20,102,74]]);
    // SAS disk in a vertical carrier. A separate latch releases a hinged handle.
    part('module');
    B(1,-7,7,18,111,67,dark,true);B(2,-3,9,16,106,64,rail,true);
    B(18,-2,9,1.1,104,63,silver,true);
    B(19.1,3,11,.55,96,59,steel,true);
    T([19.63,62,42],[19.86,62,42],25.1,silver,44);
    T([19.85,62,42],[19.94,62,42],21.8,steel,44);
    T([19.95,62,42],[20.02,62,42],19.7,silver,44);
    for(let z of [7,71]){B(1,-4,z,19,109,3,rail,true);B(2,0,z+.3,16,103,2.4,steel,true)}
    for(let i=0;i<8;i++){
      P(5,5+i*11,74.1,10,5,edge);P(6,6+i*11,74.17,8,2.4,hole);
    }
    for(let y of [4,48,98])for(let z of [11,69])pin(19.63,y,z,2,'x');
    B(5,103,15,10,3,46,hole);
    for(let i=0;i<21;i++)P(15.08,103,15+i*2.05,2.88,1.4,gold,0);
    P(20.1,14,19,66,42,paper,0);P(20.15,17,53,59,.55,rail,0);
    P(20.16,17,22,13,8,0xffc861,0);
    for(let j=0;j<5;j++)P(20.16,17,32+j*2.15,32-j%3*4,.74,edge,0);
    for(let j=0;j<3;j++)P(20.16,33,23+j*2.15,13+j*2,.74,rail,0);
    serial(20.2,51,23,24,18,0);
    const print=(y,z,s,sz,w=600)=>label([20.25,y,z],[0,1,0],[0,0,-1],s,sz,'#283648',w);
    print(17,55,'SAS  12G',5);print(17,44,'600 GB',8,750);print(54,45,'10K RPM',4.1);print(51,55,'2.5”  HDD',4.5);
    B(.1,-13,4,20,15,73,dark,true);B(1,-15,5,18,3,70,hole);
    B(1.4,-16,57,17,1.5,17,edge,true);
    for(let i=0;i<9;i++)P(2.2+i*1.8,-16.1,59,1,5,hole,-1);
    B(3,-16.8,67,4,1,3,0x497b67,true);B(9,-16.8,67,3,1,3,0x775335,true);B(14,-17,65,3,1.3,7,silver,true);
    for(let j=0;j<11;j++)for(let i=0;i<3;i++)B(2.8+i*5,-15.55,17+3.4*j,4,.65,1.1,edge);
    B(2,-16,5,16,2,11,dark,true);
    pin(10,-16,54,1.5,'y');
    mark('grab',[20,58,42]);mark('tip',[19,103,40]);
    part('tab');
    B(3.2,-20,6,13.7,5,9,amber,true);for(let i=0;i<3;i++)B(5,-20.6,7+i*2.65,10,1,1.05,sun);
    mark('release',[10,-20.5,10.5]);
    part('lever');
    T([1,-17.8,55],[19,-17.8,55],2.55,rail,12);
    for(let x of [2,15])B(x,-21,15,3.2,4.5,41,dark,true);
    B(2,-21,14,16,4.3,5.5,edge,true);B(3,-21,49,13,4.3,7,dark,true);
    for(let j=0;j<8;j++)B(5,-20.5,21+j*3.6,10.4,2.3,1.6,edge,true);
    B(4,-21.5,15,12,1.4,2.1,amber);
    mark('handle',[10,-20,16]);
    pose=({t,l})=>{
      const y=-118*(1-t)-5*l;
      return {module:[0,y,0],tab:[0,y+1.7*l,0],lever:[0,y,0,'x',-67*l,[10,-17.8,55]]};
    };
  }
  if(kind==='ram'){
    views=[[13,19],[0,6]];travel=[0,0,-35];
    frames=[[-23,-14,-3],[157,14,78]];
    part('socket');
    // PCB, contact lands and the empty keyed channel.
    B(-13,-13,-2,159,28,2.3,board,true);
    for(let i=0;i<48;i++){
      const x=-4+2.9*i,off=i%5*.95;
      P(x,-13,.4,.35,4+off,trace);P(x,-9+off,.4,1.95,.35,trace);
      P(x+1.63,-9+off,.4,.35,7-off,trace);
      for(let y of [-4.5,3.6])P(x,y,.46,1.1,.83,i%3?0x95ad97:gold);
    }
    for(let x of [-9,142])for(let y of [-8,9])pin(x,y,.5,2);
    for(let i=0;i<15;i++){
      const x=i*9.28;
      B(x,9,.5,5,2.8,.7,silver,true);B(x+.6,8.9,1.15,3.8,3,.9,chip);
      if(i%4===1){B(x,-10,.5,4.8,2,1.2,steel);B(x+.5,-10.1,.6,3.8,2.2,1.4,chip)}
    }
    for(let x of [22,104]){
      P(x,-11.8,.5,22,5,paper);serial(x+.8,-11.2,.56,20,3.5,2);
    }
    B(-3,-3,.6,139.4,6,4.7,dark,true);
    for(let y of [-3.3,1.1]){
      B(-1,y,5.2,135.4,2.15,6.7,edge,true);
      B(-1,y-.05,11.55,135.4,2.24,.65,0x657483,true);
    }
    for(let j=0;j<144;j++){
      const x=1.05+.898*j+(j>=80?2.72:0);
      for(let s of [-1,1])B(x,s===1?.88:-1.16,6,.55,.28,5.6,0xd9aa53);
      P(x,-3.37,2,.58,2.7,steel,-1);
    }
    for(let j=0;j<22;j++)B(1+j*6.1,-3.68,5.1,3,.42,4.7,dark);
    B(72.33,-1.15,5,2.1,2.3,6.9,amber,true);B(72.24,-3.8,8,2.28,1.3,4.2,amber);
    for(let x of [-5,133.4]){
      B(x,-3.8,1,5,7.6,15.8,dark,true);B(x,-3.9,12,5,7.8,5,edge,true);
    }
    P(52,-3.82,4,22,4.7,0xb1c0cc,-1);
    label([54,-3.9,5.1],[1,0,0],[0,0,-1],'DIMM '+pad(number),3.3);
    mark('target',[73.4,-3.8,12]);mark('mate',[73.4,-3.8,12]);
    for(let s of [-1,1]){
      const x=s<0?-2.8:136.2,id=s<0?'left':'right';
      part(id);
      // Ejector and locking tooth pivot about the fixed metal pin.
      B(x-1.8,-3.12,6,3.6,6.3,16,0xb9c6d4,true);
      B(x-2.15,-3.67,16,4.3,7.25,6.8,silver,true);
      B(x-2.48,-3.85,21,4.95,7.7,2.6,blue,true);
      for(let i=0;i<3;i++)B(x-1.8,-4.03,17+i*1.3,3.6,.4,.75,shine);
      B(x+(s<0?1:-4.7),-1.3,16.5,3.7,2.6,3.25,silver,true);
      B(x+(s<0?0:-7),-1,4.1,7,2,1.3,steel);
      T([x,-4.25,7],[x,4.25,7],1.75,rail,12);pin(x,-4.25,7,1.4,'y');
      mark(id,[x,-3.7,22.8]);
    }
    // Layered DIMM with a gap in the bottom edge and two side cutouts.
    part('module');
    const pcb=0x087454;
    B(.05,-.76,12,133.3,1.52,4.3,pcb);B(1.8,-.76,16.3,129.8,1.52,3.65,pcb);
    B(.05,-.76,19.95,133.3,1.52,16.9,pcb);
    B(.05,-.76,5.42,71.96,1.52,6.6,pcb);B(74.76,-.76,5.42,58.59,1.52,6.6,pcb);
    B(.05,-.73,36.8,133.3,1.46,.26,0x72ab7a);
    for(let j=0;j<144;j++){
      const x=1.02+.897*j+(j>=80?2.65:0),cut=Math.max(0,(Math.abs(j-71.5)-37)*.017);
      for(let y of [-.83,.77])B(x,y,5.58+cut,.637,.06,5.04-cut,j%4?gold:0xf2b745);
      P(x,-.825,10.5,.19,1.9+(j%5)*.45,trace,-1);
      if(j%3===0)P(x,-.84,34.2,1,.65,0x82bd85,-1);
    }
    for(let i=0;i<9;i++){
      let x=4.4+i*14.02;
      for(let y of [-2.33,.78])B(x,y,17,11.7,1.55,15.5,chip,true);
      P(x+.8,-2.38,30,1,.95,0x939eab,-1);
      if(i<3||i>5){
        label([x+1.1,-2.39,25],[1,0,0],[0,0,-1],'DRAM',2.25,'#b4c0c7',550);
        for(let j=0;j<2;j++)P(x+1.2,-2.38,21.27+1.7*j,5.26+2*j,.34,rail,-1);
      }
      for(let j=0;j<3;j++){
        let xx=x+.6+j*3.5;
        B(xx,-1.65,13.6,2.48,.88,1.42,steel);
        B(xx+.52,-1.73,13.6,1.46,.99,1.43,j===2?0xb88854:dark);
      }
      B(x-.85,-1.41,33.5,2.2,.77,1.32,steel);
      B(x-.4,-1.53,33.5,1.32,.88,1.32,dark);
    }
    B(44.2,-2.56,17.8,44,.21,14.43,paper);
    label([45.5,-2.82,28.15],[1,0,0],[0,0,-1],'16 GB   DDR4  ECC',3.35);
    label([45.5,-2.82,25.46],[1,0,0],[0,0,-1],'PC4   •   REGISTERED  DIMM',1.86);
    serial(45.9,-2.86,19.5,36,4.5,-1);P(83,-2.9,19.8,3.5,4.2,board,-1);
    mark('grab',[65,-2.8,26]);mark('press',[66,-1,36]);mark('tip',[73.4,-1,10.85]);
    for(let x of [1,132.4])guides.push([[x,0,13],[x,0,44]]);
    pose=({t,l,r,a})=>({
      module:[-12*(1-a),0,35*(1-t)+4.1*Math.min(l,r)],
      left:[0,0,0,'y',-38*l,[-2.8,0,7]],right:[0,0,0,'y',38*r,[136.2,0,7]]
    });
  }
  if(kind==='fan'){
    views=[[30,23],[7,10]];travel=[0,0,-75];frames=[[-14,-11,-3],[77,58,151]];
    part('socket');
    B(-13,-7,-2,89,65,3,rail,true);B(-11,-5,1,85,61,2,silver,true);
    B(-3,-1,3,69,52,2,dark,true);B(6,8,5,51,36,.6,board);
    B(18,25,5,26,9,5,hole,true);B(19,27,9,24,5,1,steel,true);
    for(let i=0;i<10;i++)B(20+i*2.3,28,9.4,.9,3,1.7,gold);
    for(let s of [-1,1]){
      const x=s===-1?-6:64;
      B(x,-2,2,5,54,6,steel,true);B(x,40,4,5,10,57,rail,true);
      B(x,-2,4,5,6,36,rail,true);B(x,36,54,5,12,8,silver,true);
      B(x,40,58,5.1,8,2,edge);
      for(let y of [1,47])pin(x+2, y, y===1?40:62,1.75);
    }
    for(let x of [2,61])guides.push([[x,-1,7],[x,-1,78]]);
    mark('target',[39,26,11]);mark('mate',[40,29,10]);
    part('module');
    B(.32,0,7,62,49,60,dark,true);B(2,-.73,8,59,3,59,edge,true);
    B(18,25,6,26,9,5,dark,true);B(19,26,5,24,7,3,board);
    for(let i=0;i<10;i++)P(20+i*2.3,25.95,5,1.2,3.4,gold,-1);
    rotor(31.5,-.84,37.4,28.4);
    for(let x of [5.2,57.8])for(let z of [11.7,62.75])pin(x,-.87,z,2.21,'y');
    B(0,-1,66,63,51,2.2,edge,true);B(2.4,1,68,58,47,1.2,dark,true);
    for(let i=0;i<10;i++){
      B(5+i*5.4,4,69,2.5,37,1,hole);
      B(62.3,2+i*4.45,10,1,1.8,51,edge);
    }
    B(9,20,69,46,9,3.3,rail,true);
    B(23,31,69.9,17,12,.2,paper);
    serial(24,32,70.2,15,5.5,2);
    label([25,39,70.25],[1,0,0],[0,-1,0],'FAN  '+pad(number),2.9);
    mark('grab',[32,-4,37]);mark('tip',[39,26,6]);mark('press',[32,24,72]);
    for(let x of [1.5,51]){
      part(x<5?'left':'right');
      B(x,16,69,10.5,17,6,amber,true);
      for(let i=0;i<4;i++)B(x+1+i*2.35,17,75,.9,15,1.1,sun);
      B(x,19,61,10,10,9,amber);
      mark(x<5?'left':'right',[x+5,21,76]);
    }
    pose=({t,l,r,a})=>{
      const z=75*(1-t),x=-12*(1-a);
      return {module:[x,0,z],left:[x+4*l,0,z-l*1.9],right:[x-4*r,0,z-r*1.9]};
    };
  }
  if(kind==='psu'){
    views=[[54,20],[78,7]];travel=[0,184,0];frames=[[-8,-230,-2],[59,185,83]];
    part('socket');
    B(-5,0,0,62,183,3,rail,true);B(-5,0,3,3,180,77,steel,true);
    B(-4,178,4,58,4,74,board,true);
    B(2,172,19,43,6,18,dark,true);
    for(let i=0;i<14;i++)P(5+i*2.7,171.92,22,1.7,11,gold,-1);
    for(let x of [-3,50]){
      B(x,0,3,4,179,3,silver,true);B(x,0,75,4,180,3.2,steel,true);
      B(x,-2,4,4,7,74,edge,true);B(x,160,5,4,16,72,rail,true);
      for(let i=0;i<11;i++)P(x+.6,5+i*15,78.3,2.5,8,edge);
      for(let j of [4,163])pin(x+2,j,78.3,1.6);
    }
    for(let i=0;i<6;i++)B(-2,2,10+i*11,.9,172,1,silver);
    for(let z of [6,75])guides.push([[49,-10,z],[49,165,z]]);
    mark('mate',[43,172,25]);mark('target',[51,6,8]);
    part('module');
    B(.1,-5,6,49,173,68,steel,true);B(2,-4,73.8,45,171,1,silver,true);
    B(6,166,22,36,9,3,board,true);
    for(let j=0;j<12;j++)P(7+j*2.8,168,25.1,1.75,6.8,gold);
    B(49.15,2,9,.7,162,62,silver,true);
    for(let y of [4,129])for(let j=0;j<5;j++)for(let k=0;k<7;k++)P(5+k*5.84,y+j*6.65,74.94,3.7,4,edge);
    for(let y of [6,129])for(let j=0;j<5;j++)for(let k=0;k<9;k++)P(49.96,y+j*6.2,13+k*6.2,3.67,3.7,edge,0);
    for(let y of [3,123,165])for(let z of [9,71])pin(49.83,y,z,1.9,'x');
    P(49.97,42,17,75,48,paper,0);
    for(let j=0;j<6;j++)P(50.06,47,36+j*2.6,52-(j%3)*8,1.15,rail,0);
    P(50.06,101,36,9,11,sun,0);serial(50.06,47,22,49,10,0);
    label([50.2,47,53],[0,1,0],[0,0,-1],'750 W',9.7);label([50.2,84,54],[0,1,0],[0,0,-1],'PSU  '+pad(number),5.7);
    B(0,-11,5,49,8,70,dark,true);B(1,-12,7,47,2,66,edge,true);
    rotor(24,-12,53,18.95);
    B(9,-14,10,26,5,21,hole,true);P(11,-14.1,11,22,18,dark,-1);
    for(let j=0;j<3;j++)B(14+7*j,-17,j===1?20:15,1.8,4,6,silver);
    B(40,-13,12,4,2,6,0x4d7969,true);
    for(let x of [2,46])T([x,-12,34],[x,-30,34],1.8,steel,12);
    T([2,-30,34],[46,-30,34],1.9,silver,14);T([8,-30,34],[40,-30,34],2.6,dark,14);
    mark('grab',[25,-30,34]);mark('tip',[44,172,25]);
    part('tab');B(-1,-17,10,8,5,18,amber,true);
    for(let j=0;j<5;j++)B(.2,-17.9,12+j*3,6,1.5,1.1,sun);
    mark('release',[4,-17,19]);
    pose=({t,l,a})=>({module:[-12*(1-a),-184*(1-t),0],tab:[3.9*l-12*(1-a),-184*(1-t),0]});
  }

  // Collect the vertex indices once. No slide, hinge or alignment animation
  // rebuilds the geometry or mutates the original full machine.
  const mesh=g.bake(),v0=mesh.v.slice(),n0=mesh.norm.slice(),groups={};
  for(let id=0;id<mesh.names.length;id++){
    let points=new Set(),faces=[];
    for(let i=0;i<mesh.parts.length;i++)if(mesh.parts[i]===id){
      faces.push(i*3);
      for(let k=0;k<4;k++){const index=mesh.f[i*4+k];if(index>=0)points.add(index)}
    }
    groups[mesh.names[id]]={points:[...points],faces};
  }
  function position(status){
    const move=pose(status),transforms={};
    for(const [name,[dx,dy,dz,axis,angle,pivot]] of Object.entries(move)){
      const {points,faces}=groups[name],v=mesh.v,norm=mesh.norm;
      if(!axis){
        for(let i of points){v[i]=v0[i]+dx;v[i+1]=v0[i+1]+dy;v[i+2]=v0[i+2]+dz}
        transforms[name]=q=>[q[0]+dx,q[1]+dy,q[2]+dz];
        continue;
      }
      const u=axis==='x'?1:0,s=Math.sin(angle*D2R)*(u?1:-1),c=Math.cos(angle*D2R);
      const off=[dx,dy,dz];
      off[u]+=pivot[u]*(1-c)+pivot[2]*s;off[2]+=pivot[2]*(1-c)-pivot[u]*s;
      for(let i of points){
        v[i+1-u]=v0[i+1-u]+off[1-u];
        v[i+u]=v0[i+u]*c-v0[i+2]*s+off[u];v[i+2]=v0[i+2]*c+v0[i+u]*s+off[2];
      }
      for(let i of faces){
        norm[i+u]=n0[i+u]*c-n0[i+2]*s;norm[i+2]=n0[i+2]*c+n0[i+u]*s;
      }
      transforms[name]=q=>{let v=vadd(q,off);v[u]=q[u]*c-q[2]*s+off[u];v[2]=q[2]*c+q[u]*s+off[2];return v};
    }
    const at=({xyz,group})=>transforms[group]?.(xyz)||xyz;
    return {marks:Object.fromEntries(Object.entries(spots).map(([k,v])=>[k,at(v)])),at};
  }
  function camera(width,height,view){
    const a=cameraBasis(...views[view]),[min,max]=frames,mid=vmul(vadd(min,max),.5),size=vsub(max,min);
    const span=dir=>vdot(dir.map(Math.abs),size);
    const k=Math.min(width*.92/span(a.x),height*.91/span(a.y));
    const m=[...vmul(a.x,k),width*.5-vdot(mid,a.x)*k,...vmul(a.y,k),height*.5-vdot(mid,a.y)*k,...vmul(a.z,k),-vdot(mid,a.z)*k];
    const project=p=>[m[0]*p[0]+m[1]*p[1]+m[3],m[4]*p[0]+m[5]*p[1]+m[6]*p[2]+m[7],m[8]*p[0]+m[9]*p[1]+m[10]*p[2]+m[11]];
    return {a,k,m,project};
  }
  function paint(canvas,view,status,w,h,quick){
    const factor=quick?Math.min(1,830/w):Math.min(2.6,Math.sqrt(1740000/(w*h)));
    const width=Math.round(w*factor),height=Math.round(h*factor);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    const cam=camera(width,height,view),{marks,at}=position(status),ctx=canvas.getContext('2d');
    const hit=drawAssembly(ctx,mesh,cam,width,height,quick,-1);
    for(const {origin,right,down,content,size,ink,bold,group} of decal){
      const point=at({xyz:origin,group}),p=cam.project(point);
      const u=vsub(cam.project(vadd(point,right)),p),v=vsub(cam.project(vadd(point,down)),p);
      if(u[0]*v[1]-u[1]*v[0]<.05)continue;
      ctx.save();
      ctx.transform(u[0],u[1],v[0],v[1],p[0],p[1]);
      ctx.scale(size/32,size/32);ctx.fillStyle=ink;ctx.font=bold+' 32px Arial, sans-serif';
      // Labels belong to the moving surface. Clip the ink to exposed pixels
      // so a passing rail or socket remains in front of the printed text.
      if(!quick&&(kind==='disk'||kind==='psu')){
        const tr=ctx.getTransform(),len=ctx.measureText(content).width;
        const xmin=Math.max(0,Math.floor(p[0]-Math.abs(tr.c)*35)-1);
        const xmax=Math.min(width,Math.ceil(p[0]+tr.a*len+Math.abs(tr.c)*35)+1);
        const ymin=Math.max(0,Math.floor(p[1]+Math.min(0,tr.b*len)-Math.abs(tr.d)*35)-1);
        const ymax=Math.min(height,Math.ceil(p[1]+Math.max(0,tr.b*len)+Math.abs(tr.d)*10)+1);
        const id=mesh.map.get(group);
        ctx.resetTransform();ctx.beginPath();
        for(let y=ymin;y<ymax;y++){
          let offset=y*width,x=xmin;
          while(x<xmax){
            while(x<xmax&&hit.ids[offset+x]!==id)x++;
            const start=x;
            while(x<xmax&&hit.ids[offset+x]===id)x++;
            if(x>start)ctx.rect(start,y,x-start,1);
          }
        }
        ctx.clip();ctx.setTransform(tr);
      }
      ctx.fillText(content,0,0);ctx.restore();
    }
    const screen=camera(w,h,view),project=screen.project;
    return {
      marks:Object.fromEntries(Object.entries(marks).map(([k,v])=>[k,project(v)])),
      lines:guides.map(line=>line.map(project)),
      along:vsub(project(travel),project([0,0,0])),
      across:vsub(project([12,0,0]),project([0,0,0])),
      hit(x,y){
        if(x<0||x>=w||y<0||y>=h)return '';
        const index=Math.floor(y*height/h)*width+Math.floor(x*width/w);
        return hit.names[hit.ids[index]]||'';
      }
    };
  }
  return {paint};
}
