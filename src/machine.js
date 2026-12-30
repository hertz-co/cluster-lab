// A 2U education model following the System x3650 M5 layout, with a choice
// of storage and expansion options. Front is y=0. Each working item owns an id.
function makeMachine(n,explode=false){
  let g=new Assembly(),B=g.box.bind(g),P=g.plate.bind(g),T=g.tube.bind(g),W=g.wire.bind(g),part=g.part.bind(g);
  const metal=0xb9c3ca,light=0xd8dfe3,rail=0x828f9c,dark=0x2a343f,abs=0x172029,black=0x0f151b,steel=0x586674,orange=0xfb8f1c,lock=0x2698ed,blue=0x1264ae,green=0x116854,pcb=0x11604c,gold=0xd5ab4d,red=0xe44c32,ok=0x77f345;
  const open=!n.cover, lift=explode?1:0;
  let seed=142;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function screw(x,y,z,r=2.5){
    T([x,y,z],[x,y,z+1.9],r,rail,8);
    P(x-r*.74,y-.49,z+2,r*1.48,1,dark);P(x-.49,y-r*.74,z+2,1,r*1.48,dark);
  }
  function barcode(x,y,z,w,h,code=1){
    P(x,y,z,w,h,0xe3e7e0);
    for(let i=2;i<w-2;i+=1.32+rnd()*1.8)P(x+i,y+h*.45,z+.15,Math.min(w-2-i,.5+rnd()*1.1),h*.41,dark);
    P(x+2,y+2,z+.1,w*.5,1.2,steel);if(code)P(x+2,y+4,z+.1,w*.78,1,rail);
  }
  function punch(x,y,z,w,h,side,rad=3.2,pitch=7.4,col=dark){
    for(let j=0;j<h;j++)for(let i=0;i<w-(j%2);i++){
      let v=(i+(j%2)*.5)*pitch,u=j*pitch*.91;
      let c=col;
      if(side===2)P(x+v,y+u,z,rad*1.74,rad*1.43,c,2);
      else if(side===0||side===3)P(x,y+v,z+u,rad*1.78,rad*1.34,c,side);
      else P(x+v,y,z+u,rad*1.78,rad*1.34,c,side);
    }
  }
  function cyl(x,y,z,r,d,c){T([x,y,z],[x,y,z+d],r,c,10)}
  function fan(x,y,z,r,sign){
    const edge=y+sign*2;
    T([x,y,z],[x,edge,z],r,black,16);
    for(let i=0;i<9;i++){
      let theta=i*TAU/9;
      let v=(s,a)=>[x+r*s*Math.cos(theta+a),edge+sign*.65,z+r*s*Math.sin(theta+a)];
      g.face(v(.27,.4),v(.9,.05),v(.92,.52),v(.28,.85),0x414b55,[0,sign,0]);
    }
    T([x,edge,z],[x,edge+sign*2,z],r*.36,dark,12);
    T([x,edge+sign*2,z],[x,edge+sign*2.2,z],r*.21,steel,10);
  }
  function io(name,x,y,z,w,h,type,dir,on=false){
    // RJ45 notch, LC/SFP cage, USB tongue, IEC socket and DE-15 pins.
    const s=dir,front=y+3.3*s;
    part(name,x+w/2,front,z+h/2);
    function pad(a,b,ww,hh,col,depth=0){P(x+a,front+s*depth,z+b,ww,hh,col,s)}
    B(x,dir===1?y-7:y-3,z,w,10,h,type==='usb'?steel:light,true);
    pad(.8,.8,w-1.6,h-1.6,black);
    if(type==='rj'){
      pad(1,1,w-2,h-2,abs,.3);pad(2,3,w-4,h-5,black,.45);
      pad(w*.33,1,w*.34,4,black,.6);
      pad(1,1,3,1.7,on?ok:0x456a4a,.7);pad(w-4,1,3,1.7,on?orange:0x947945,.7);
      for(let j=0;j<8;j++)pad(2.7+j*(w-5.5)/8,h-4,.67,2.1,gold,.8);
      if(on){B(x+2,dir>0?front:front-8,z+2,w-4,8,h-5,name==='imm'?0xa98afc:lock);B(x+3,dir>0?front+6:front-12,z+3,w-6,6,h-7,name==='imm'?0x7950cf:blue)}
    }else if(type==='usb'){
      pad(2,2,w-4,2.1,dir>0?lock:rail,.4);
      for(let j=0;j<4;j++)pad(3+2.5*j,2,.9,.75,gold,.5);
      if(on)B(x+1,dir>0?front:front-27,z+.2,w-2,27,h-.4,dir>0?abs:blue,true);
    }else if(type==='vga'){
      pad(1.5,1,w-3,h-2,0x234ab3,.25);
      for(let j=0;j<3;j++)for(let i=0;i<5;i++)pad(3+i*3+(j%2),2+j*2.6,1.3,1.3,black,.55);
      for(const a of [-2,w+2])T([x+a,y,z+h/2],[x+a,front+s,z+h/2],2.4,light,6);
      if(on)B(x-1,dir>0?front:front-14,z-1,w+2,14,h+2,blue,true);
    }else if(type==='sfp'){
      pad(1,1,w-2,1.6,gold,.3);
      if(on){B(x+1,y+2,z+.5,w-2,12,h-1,rail,true);P(x+2,y+14.1,z+1,w-4,h-2,abs,1);for(let j=0;j<2;j++)P(x+2.5+j*6,y+14.4,z+2,5,5,0x25cfc7,1)}
    }else if(type==='ac'){
      pad(1,1,w-2,h-2,0x20242b,.3);pad(3,3,w-6,h-6,black,.5);
      for(let j=0;j<3;j++)pad(5+j*6,6+(j%2)*4,1.75,4,metal,.8);
      if(on)B(x-1,y+3,z-1,w+2,18,h+2,abs,true);
    }
  }
  // Folded chassis, pressed guide rails and front rack ears.
  part('case',445,284,69);
  B(0,0,0,450,650,5,rail,true);B(4,5,5,442,642,3,metal);
  for(let i=0;i<2;i++){
    let x=i?445:0,s=i?1:-1;
    B(x,0,2,5,650,80,0xa3adb8,true);B(x-(i?3:0),0,80,8,650,3,metal,true);
    B(i?450:-3,22,19,3,601,37,rail,true);
    B(i?453:-4,26,22,1,596,31,metal,true);
    B(i?454:-5,26,23,1,585,3,light);B(i?454:-5,26,49,1,580,2,light);
    for(let j=0;j<7;j++){
      const y=47+j*87;
      B(i?451:-4,y,9,3,27,3,steel);B(i?451:-4,y+2,13,3,23,2,metal);
      B(i?451:-4,y+4,60,3,17,6,0x869199);
      P(i?454.1:-4.1,y+4,31,11,5,steel,i?0:3);
      T([x+3,y+12,34],[x+3+s*11,y+12,34],3.6,0x66727d,8);
      T([x+3+s*11,y+12,34],[x+3+s*12,y+12,34],2,light,8);
      screw(x+2.5,y+8,83,1.65);
    }
    punch(i?450.15:-.15,388,67,27,2,i?0:3,1.55,4.6,steel);
    B(i?450:-13,-10,0,13,24,86,abs,true);B(i?450:-13,-13,7,13,6,70,dark,true);
    B(i?450:-13,-15,26,13,2,31,0x343f49);
    for(let j=0;j<6;j++)B(i?452:-11,-16,30+j*4,9,1,1.4,steel);
    B(i?454:-10,-14,68,5,2,3,i&&n.locate?lock:rail);
  }
  // Front I/O, two perforated expansion blanks, eight vertical SAS sleds.
  B(1,-6,2,448,15,79,black);B(1,-8,0,448,8,3,metal);B(2,-7,81,446,10,2,rail);
  for(let i=0;i<8;i++){
    const x=5+i*22,has=n.parts['disk'+(i+1)],dy=has?lift*(-38-(i%2)*20):0;
    part('disk'+(i+1),x+10,dy-9,40);
    B(x,-8,4,21,10,76,0x10151b);
    if(has){
      B(x+.8,dy-13,4,20,18,76,dark,true);
      B(x+1.6,dy-14.8,5.2,18.2,2,72,abs);
      B(x+3.4,dy-17,15,14.6,2.2,52,0x313a44,true);B(x+5,dy-18,19,11.5,2,44,black);
      for(let j=0;j<10;j++)B(x+5,dy-18.4,19+j*4.6,11.5,1.4,1.5,0x424852);
      B(x+4,dy-19,8,13.3,5,8.4,orange,true);B(x+6,dy-20,10,9,1,1.5,0xffbd43);
      P(x+4,dy-15.6,70,3,3,n.on?ok:0x456455,-1);P(x+9,dy-15.6,70,2.5,3,n.fault?orange:steel,-1);
      P(x+13,dy-15.6,67,3,8,metal,-1);
      if(open){
        B(x+2,dy+5,7,17,132,70,rail,true);B(x+1,dy+5,72,19,130,6,0x727d88,true);
        B(x+3,dy+8,77,15,112,2,0xb3bac0);B(x+7,dy+123,49,8,16,24,black);
        for(let j=0;j<7;j++)P(x+6,dy+16+12*j,79.3,7,5,steel);
        P(x+4,dy+96,79.5,12,20,light);screw(x+9,dy+7,78,2);
      }
    }else{
      B(x+.9,-13,5,19.4,6,74,dark,true);punch(x+4,-13.3,9,3,15,-1,1.5,4.6,black);
      if(open){B(x,8,8,1,125,65,steel);P(x+1,9,8.2,19,131,dark);B(x+1,2,7,19,7,69,abs)}
    }
  }
  part('case');
  B(181,-10,4,3,16,76,rail);
  for(const [x,y,w,h] of [[185,4,130,76],[317,4,93,50]]){
    B(x,-12,y,w,13,h,dark,true);
    B(x+2,-13,y+2,w-4,1,h-4,0x101419);
    for(let i=0;i<Math.floor((h-5)/5);i++)B(x+3,-14,y+3+i*5,w-6,1,1.35,0x46505b);
    for(let i=0;i<Math.floor((w-6)/10);i++)B(x+6+i*10,-14,y+2,1.5,1,h-4,0x39434d);
  }
  B(317,-12,55,93,12,25,dark,true);B(321,-14,60,84,3,15,abs);
  P(325,-14.2,63,17,7,blue,-1);P(347,-14.2,66,31,2,light,-1);P(347,-14.2,62,21,1.3,rail,-1);
  B(412,-11,4,34,20,76,abs,true);
  part('power',429,-16,69);T([429,-10,68],[429,-15,68],6,steel,16);T([429,-15,68],[429,-16,68],4,n.on?ok:dark,16);
  part('locate',428,-13,54);
  for(let i=0;i<3;i++)T([421+i*8,-11,54],[421+i*8,-13,54],2.1,[n.locate?lock:blue,n.on?ok:steel,n.fault?orange:steel][i],8);
  io('usb',420,-12,15,17,8,'usb',-1,n.usb);
  io('usbAux',420,-12,29,17,8,'usb',-1,n.serial);
  io('vgaF',380,-13,25,21,11,'vga',-1);
  // Rear panel with expansion slots, dedicated management jack and two PSUs.
  part('case');
  B(2,646,4,444,4,77,rail);
  for(let i=0;i<3;i++){
    let x=8+i*111;
    for(let j=0;j<3;j++){
      if(i===1&&j===0)continue;
      B(x,649,32+15*j,105,3,13,metal,true);
      punch(x+5,652.2,34+15*j,17,2,1,2.1,5.5,steel);
      T([x+100,652,38+15*j],[x+100,653,38+15*j],2.3,steel,8);
    }
  }
  B(5,647,6,330,4,23,metal);punch(233,651.3,10,19,3,1,1.95,5,dark);
  io('imm',14,652,11,19,16,'rj',1,!!n.wires.imm);
  io('vga',47,652,12,22,12,'vga',1,n.display);
  io('kbd',84,652,18,17,8,'usb',1,n.keyboard);io('mouse',84,652,9,17,8,'usb',1,n.mouse);
  for(let j=0;j<4;j++)io('eno'+(j+1),119+j*23,652,11,20,16,'rj',1,!!n.wires['eno'+(j+1)]);
  if(n.parts.nic){
    part('nic');B(119,649,32,105,4,14,steel,true);
    io('fiber',129,654,33,17,11,'sfp',1,n.sfp[0]);io('fiber2',151,654,33,17,11,'sfp',1,n.sfp[1]);
    part('nic');P(176,653.3,36,22,5,green,1);
  }
  for(let i=0;i<2;i++){
    const x=340+51*i,y=lift*(i?60:28);
    part('psu'+(i+1),x+24,576+y,81);
    if(!n.parts['psu'+(i+1)]){B(x,649,4,50,3,75,abs);continue}
    B(x,465+y,8,49,188,70,0x9daab6,true);B(x+1,467+y,77,47,179,3,metal,true);
    barcode(x+5,522+y,80.15,39,36);
    punch(x+4,472+y,80.2,7,6,2,2.1,6,steel);punch(x+5,575+y,80.2,6,9,2,2.2,6.6,steel);
    for(let j=0;j<2;j++)screw(x+5+j*37,640+y,80,2);
    B(x+1,650+y,6,47,5,72,dark);fan(x+24,656+y,54,19,1);
    for(let j=0;j<8;j++)B(x+6,y+660,38+j*4.5,36,1,1.5,rail);
    B(x+1,y+656,12,6,5,18,orange);B(x+39,656+y,15,4,4,6,n.ac[i]?ok:steel);
    io('ac'+(i+1),x+11,y+658,10,25,21,'ac',1,n.ac[i]);
  }
  if(!open){
    part('cover',225,350,86);
    B(0,1,81,450,646,5,0xadb8c4,true);B(7,10,86,436,631,.7,0xc4cbd1,true);
    B(3,18,87,444,5,.7,rail);B(3,623,87,444,5,.7,rail);
    for(let i=0;i<3;i++)punch(35+i*139,40,87,18,9,2,2.4,6.6,steel);
    for(let i=0;i<3;i++)punch(35+i*139,540,87,18,8,2,2.4,6.6,steel);
    B(171,307,87,108,45,2,steel);B(176,310,89,98,39,1,dark);
    B(181,311,90,87,25,3,0x7e8993,true);B(218,338,90,16,9,2,lock,true);
    barcode(29,434,87,92,40);barcode(306,140,87,107,57);
    for(let i=0;i<2;i++)for(let j=0;j<6;j++)screw(13+424*i,38+j*112,87,2.5);
    return g.bake();
  }
  // Front internal hot-swap backplane, stamped metal media cage, I/O cable.
  part('case');
  B(181,0,8,261,146,68,0x939fab,true);B(183,5,75,256,136,3,0xbcc6ce,true);
  for(let j=0;j<2;j++){
    B(189+j*122,13,78,114,119,1,rail);
    B(190+j*122,14,79,112,117,1,0xb6c0c9);
    punch(197+j*122,20,80.25,13,8,2,2.45,7.7,0x434f5d);
    for(let k=0;k<4;k++)B(197+k*26+j*122,82,80,18,4,2,light,true);
    for(let k=0;k<2;k++)screw(197+k*95+j*122,122,80,2.6);
  }
  barcode(215,94,80.45,56,26);P(332,94,80.3,59,22,0xe1e5e8);
  P(334,95,80.5,13,19,0xeeb433);for(let j=0;j<4;j++)P(351,97+j*4.5,80.5,35-(j%3)*4,1.8,rail);
  part('backplane',145,147,70);
  if(n.parts.backplane){
    B(7,140,11,173,6,62,pcb,true);
    for(let j=0;j<8;j++){B(11+j*21,144,22,15,7,30,abs);B(12+j*21,144,63,11,4,7,black)}
    B(7,142,75,173,6,5,green,true);
  }
  part('cables',36,238,71);
  if(n.parts.cables){
    for(let i=0;i<3;i++){
      W([[34+i*8,148,54],[20+i*4,161,65],[13+i*4,212,73],[13+i*4,310,48],[13+i*4,414,51],[61+i*8,473,53]],3.5,[0x1472b9,0x2f8cd4,0x202832][i]);
      W([[409+i*4,145,44],[415+i*5,160,73],[432+i*4,204,65],[436+i*3,343,42],[425+i*3,423,37],[376+i*5,444,29]],2.4,[black,0xebbb34,red][i]);
    }
    for(let i=0;i<5;i++)W([[128+i*4,145,46],[130+i*3,155,61],[221+i*5,160,51],[289+i*3,151,38]],2,[red,black,0xf1b532,black,blue][i]);
  }
  // Main board, traces, chokes, capacitors and discrete components.
  part('board',222,443,12);
  B(10,232,7,424,406,4,pcb,true);B(15,238,11,413,393,.5,green);
  for(let i=0;i<78;i++){
    let x=18+rnd()*395,y=244+rnd()*365;
    for(let j=0;j<3;j++){
      let w=Math.min(430-x,10+rnd()*30),h=Math.min(634-y,9+rnd()*32),a=x+j*1.6,b=y+j*1.6;
      P(a,b,11.8,w,.6,0x56927c);P(a+w,b,11.8,.6,h,0x538573);
    }
  }
  for(let i=0;i<340;i++){
    const x=22+rnd()*399,y=248+rnd()*370,w=1+rnd()*4;
    P(x,y,12,w,1.6,[0x9ebeb0,gold,0x89a294,abs][i%4]);
  }
  for(let k=0;k<21;k++){
    const x=27+k*18.8;
    B(x,414,12,11,10,9,dark,true);B(x+.5,415,20.8,10,8,1,steel);
    cyl(x+3,432,12,4,10,0x588695);cyl(x+3,432,22,4,.9,light);
    if(k%2===0){cyl(x+12,430,12,3.6,8,rail);cyl(x+12,430,20,3.6,.9,metal)}
    cyl(x+3,246,12,3.8,10,rail);cyl(x+3,246,22,3.8,.8,light);
  }
  for(let i=0;i<9;i++)screw(35+46*i,448,12,3);
  // Six separately serviceable fan packs with latches, guards and rotor blades.
  for(let i=0;i<6;i++){
    let x=25+i*66,y=173,z=15+lift*(i%2?62:41),key='fan'+(i+1);
    part(key,x+32,y+26,z+66);
    B(x,y-5,7,65,65,6,steel,true);
    if(!n.parts[key]){P(x+6,y,13.4,50,48,abs);continue}
    B(x,y,z,63,49,65,0x262f38,true);B(x+2,y-2,z+2,59,52,60,dark,true);
    fan(x+31,y-3,z+32,28,-1);fan(x+31,y+51,z+32,28,1);
    for(let j=0;j<6;j++)B(x+3,y-6,z+8+j*9,56,1.1,1.2,0x46505b);
    B(x+1,y+1,z+64,61,46,2,abs);B(x+4,y+3,z+66,55,41,2,0x343d46,true);
    for(let j=0;j<8;j++)B(x+7+j*6.2,y+7,z+68,3.5,33,1,0x151a20);
    B(x+4,y+19,z+69,54,10,2,abs,true);B(x+7,y+20,z+71,48,8,2,0x596371,true);
    B(x+2,y+24,z+70,10,12,4,orange,true);B(x+48,y+4,z+67,11,8,4,orange,true);
    B(x+25,y+33,z+69,13,7,1,metal,true);
    for(let j=0;j<=i;j++)P(x+26+j*1.7,y+34,z+70.3,.8,4,dark);
  }
  // Twelve slots per socket, with keyed sockets, catches, DDR4 modules and labels.
  for(let socket=0;socket<2;socket++){
    let center=socket?325:123;
    for(let i=0;i<12;i++){
      let a=socket*12+i+1,x=center+(i<6?-96+i*8.6:52+(i-6)*8.6),y=263,key='ram'+a,z=22+lift*(i%2?51:28);
      const slot=i%3===0?0x1282d5:0x222d34;
      part(key,x+3,y+66,n.parts[key]?z+32:22);B(x,y,12,6,140,10,slot,true);
      P(x+2,y+3,22.1,2,135,black);
      for(let j=0;j<2;j++){B(x-.4,y+j*136-1,17,7,6,10,slot===0x1282d5?lock:0xddddcf,true);B(x+1,y+j*133,26,4,7,2,slot===0x1282d5?0x1871b9:metal)}
      if(!n.parts[key])continue;
      B(x+1.7,y+3,z,2.4,133,33,0x007459,true);B(x+1.2,y+3,z+31,3.4,131,1.2,0x1eac79);
      for(let j=0;j<9;j++){
        B(x+.5,y+8+j*13.6,z+5,5,11.5,21,0x151e21,true);
        P(x+5.6,y+9+j*13.6,z+9,7,1.25,0x929a97,0);
      }
      B(x+.6,y+54,z+6,5,35,20,0xe1e8db);
      for(let j=0;j<10;j++)P(x+5.7,y+59+j*2.4,z+10,1,9,0x748783,0);
      if(lift)B(x+1.7,y+6,z-3,2.4,125,3,gold);
    }
    // Intel-style LGA bracket, CPU package and separate full-depth heatsink.
    let x=center-42,y=279;
    let num=socket+1;
    part('cpu'+num,center,335,29+lift*44);
    B(x-2,y-5,12,88,121,8,abs,true);B(x+2,y,20,80,112,4,metal,true);
    B(x+10,y+14,24,64,83,1,0xb6954d);
    for(let j=0;j<4;j++)screw(x+4+(j%2)*74,y+5+Math.floor(j/2)*101,24,3);
    if(n.parts['cpu'+num]){
      const z=25+lift*44;
      B(x+12,y+18,z,60,74,3,0x1b5647,true);B(x+16,y+22,z+3,52,66,3,light,true);
      P(x+22,y+37,z+6.2,31,2,rail);P(x+22,y+42,z+6.2,23,1,rail);P(x+22,y+47,z+6.2,29,1,rail);
    }
    if(n.parts['sink'+num]){
      let z=31+lift*115;
      part('sink'+num,center,335,z+48);
      B(x-2,y-7,z,88,127,4,0xb77541,true);B(x-3,y-8,z+4,90,129,6,rail,true);
      B(x-2,y-8,z+10,88,129,1,0x414b50);
      for(let j=0;j<25;j++){
        let fx=x-1+j*3.54;
        B(fx,y-7,z+11,1.48,126,39,j%4?0xbfcad0:0xced5d8);
        P(fx,y-7,z+50.12,1.5,126,0xeaedef);
        P(fx,y-7.12,z+13,1.5,36,0xaab8c1,-1);
      }
      for(let j=0;j<4;j++){
        let xx=x-1+83*(j%2),yy=y+2+108*Math.floor(j/2);
        cyl(xx,yy,z+8,4.7,42,steel);cyl(xx,yy,z+50,4.8,1,light);screw(xx,yy,z+51,3.2);
      }
      B(x-3,y+52,z+50,90,4,1.3,0xd2dade,true);
      for(let j=0;j<4;j++){let xx=x+12+18*j;T([xx,y-10,z+21],[xx,y-7,z+21],3,0xc28b62,8)}
    }
  }
  // Rear power distribution, PCIe risers, SAS controller, network mezzanine.
  part('board');
  for(let i=0;i<6;i++){
    B(24+i*54,528,12,9,93,12,i%2===0?abs:0x338ccc,true);
    P(26+i*54,532,24.3,4,84,black);B(23+i*54,526,19,10,7,9,0xdedfd1);
  }
  for(let i=0;i<3;i++){
    let x=27+i*101;
    B(x,573,13,29,34,5,black,true);B(x+7,576,18,18,24,1,steel);
    for(let j=0;j<5;j++)cyl(x+7+j*10,617,12,3.9,10,metal);
  }
  for(let i=0;i<2;i++){
    let x=i?301:26,key='riser'+(i+1);
    if(!n.parts[key])continue;
    const z=16+lift*40;
    part(key,x+6,557,z+59);
    B(x,517,z,4,121,57,green,true);
    for(let j=0;j<3;j++)B(x-2,535,z+8+16*j,11,92,8,abs,true);
    B(x-3,510,z+55,12,134,6,rail,true);B(x-7,511,z+60,20,130,2,metal,true);
    for(let j=0;j<4;j++)P(x-3,526+j*26,z+62.3,12,14,steel);
    B(x-5,531,z+63,17,19,4,lock,true);screw(x+3,518,z+62,2);
  }
  function card(name,x,y,z,w,l,c){
    part(name,x+w*.55,y+l*.5,z+19);
    B(x,y,z,w,l,3,c,true);B(x+8,y+10,z+3,44,42,3,dark,true);
    for(let j=0;j<13;j++)B(x+9+j*3.3,y+11,z+6,1.7,40,12,rail,true);
    for(let j=0;j<4;j++){
      B(x+58,y+9+j*13,z+3,16,10,3,abs,true);P(x+60,y+11+j*13,z+6.1,10,1,rail);
    }
    for(let j=0;j<6;j++)cyl(x+8+j*9,y+l-13,z+3,3,7,light);
    barcode(x+w-31,y+l-34,z+3.1,25,20);
    for(const s of [0,1])screw(x+4+s*(w-8),y+4,z+3,1.8);
  }
  if(n.parts.raid){
    let z=37+lift*82;card('raid',34,455,z,104,101,0x007951);
    B(41,450,z+3,41,16,15,black,true);B(88,450,z+3,41,16,15,black,true);
    for(let i=0;i<2;i++)B(45+i*47,448,z+13,32,12,7,n.fault?orange:lock,true);
    P(128,535,z+4,5,9,n.fault?orange:green);
  }
  if(n.parts.nic){
    let z=34+lift*68;card('nic',126,545,z,99,88,0x085843);
    B(128,609,z+3,19,35,14,metal,true);B(150,609,z+3,19,35,14,metal,true);
    B(126,640,z,95,4,22,rail,true);
  }
  part('immchip',210,492,21);
  B(183,469,12,48,46,5,black,true);B(185,471,17,44,42,1,dark,true);
  P(191,483,18.4,29,2,rail);P(191,490,18.4,16,2,rail);
  for(let i=0;i<4;i++)B(236,470+i*13,13,16,10,4,black,true);
  part('battery',277,484,22);cyl(277,484,12,14,6,black);cyl(277,484,18,12,4,light);
  P(272,483,22.3,10,1.4,steel);P(276,479,22.3,1.5,9,steel);
  part('board');B(310,443,12,100,13,14,black,true);
  for(let i=0;i<8;i++)B(318+i*10,447,25,5,4,2,light);
  for(let i=0;i<9;i++)B(235+i*5,538,14,2,65,22,rail,true);
  for(let j=0;j<3;j++)B(14+j*112,635,76,102,8,6,rail,true);
  B(320,463,12,12,166,60,steel,true);
  B(318,458,71,21,182,5,metal,true);punch(322,473,76.3,2,21,2,2.1,7,steel);
  return g.bake();
}
