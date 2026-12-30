// Small, locally drawn interface symbols and equipment miniatures.
const paths={
 cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 network:'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4M5 16v-4h14v4',
 monitor:'M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM12 17v4M7 21h10M7 8l2.5 2L7 12m5 0h4',
 terminal:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM7 9l3 3-3 3m6 0h4',
 bmc:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5ZM7 12h3l1.5-3 2 6 1.5-3h2',
 jobs:'M4 5h5v5H4zM15 5h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z',
 chart:'M3 4v16h18M8 15v-4m5 4V5m5 10V8',
 cloud:'M6 18a4 4 0 0 1-1-8 7 7 0 0 1 13.6-1.4A4.8 4.8 0 0 1 19 18M8.5 14.6l2.5 2.5 5-5',
 book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1ZM12 6v14',
 file:'M6 2h8l5 5v15H5V2ZM14 2v6h5M9 12h6M9 16h4',
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',x:'m6 6 12 12M18 6 6 18',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',
 check:'m5 12 4 4L19 6',circlecheck:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7.5 12l3 3 6-6',
 power:'M12 2v9M6 5.5a9 9 0 1 0 12 0',info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5M12 7v.3',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9q0-3 3-3t3 3c0 2-3 2-3 4M12 17v.1',
 alert:'M10.4 4a1.8 1.8 0 0 1 3.2 0l8.1 14a1.8 1.8 0 0 1-1.6 2.7H3.9A1.8 1.8 0 0 1 2.3 18ZM12 9v4m0 3.5v.2',
 toolbox:'M3 8h18q1 0 1 1v10q0 1-1 1H3q-1 0-1-1V9q0-1 1-1Zm5 0V6q0-2 2-2h4q2 0 2 2v2M2 13h20m-15-1v3m10-3v3',
 wrench:'M20 4.5 16 8l-3-3 3-3a6 6 0 0 0-7 8L2.7 16.3a2.8 2.8 0 0 0 4 4L13 14a6 6 0 0 0 7-9.5Z',
 detail:'M4 4h16v16H4zM8 8h8M8 12h8M8 16h4',
 checklist:'M8 5H6q-2 0-2 2v12q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-2M8 3h8v4H8ZM8 14l3 3 5-6',
 layers:'m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
 server:'M4 3h16q1 0 1 1v5q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM4 14h16q1 0 1 1v5q0 1-1 1H4q-1 0-1-1v-5q0-1 1-1ZM7 6.5h.1M7 17.5h.1M12 6.5h5m-5 11h5',
 undo:'M4 10h10a6 6 0 0 1 0 12h-4M9 5l-5 5 5 5',redo:'M20 10H10a6 6 0 0 0 0 12h4m1-17 5 5-5 5',
 rotate:'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5',
 reset:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5M9 9h6v6H9z',
 focus:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5',
 exit:'M8 4v5H3M21 9h-5V4M16 20v-5h5M3 15h5v5',
 tag:'M3 4h8l10 10-7 7L3 10ZM7.5 8a.6.6 0 1 1 1.2 0 .6.6 0 0 1-1.2 0Z',
 eye:'M2 12Q12-2 22 12 12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 eyeOff:'M3 3l18 18M5 6q-2 2-3 6 7 10 15 5M9 5q8-3 13 7l-2 3M10 10q-2 5 4 4',
 hand:'M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 3L3 13a1.6 1.6 0 0 1 2-2l2 2',
 mouse:'M5 10a7 7 0 0 1 14 0v4a7 7 0 0 1-14 0ZM12 7v4',
 cursor:'m5 3 15 10-7 1-4 6Z',
 plug:'M8 3v5m8-5v5M5 8h14v3a7 7 0 1 1-14 0ZM12 18v4',
 cable:'M4 3h5v5H4zM15 16h5v5h-5zM6.5 8v3q0 1 1 1h9q1 0 1 1v3',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 dots:'M5 11.6a.6.6 0 1 1 0 1.2.6.6 0 0 1 0-1.2M12 11.6a.6.6 0 1 1 0 1.2.6.6 0 0 1 0-1.2M19 11.6a.6.6 0 1 1 0 1.2.6.6 0 0 1 0-1.2',
 log:'M3 10a9 9 0 1 1 1.5 7M3 4v6h5M12 7v5l3 2',
 scan:'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3M3 12h18M8 8h8M8 16h8',
 cpu:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 disk:'M3 14h18l-3-9H6ZM3 14v5h18v-5M7 16.5h.1m4 0h.1',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
 copy:'M9 9h11v12H9zM5 15H3V3h11v2',
 drive:'M5 3h14v18H5zM9 3v6h6V3M9 21v-7h6v7',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 upload:'M12 15V3M7 8l5-5 5 5M4 16v5h16v-5',
 light:'M9 17c0-3-4-4-4-8a7 7 0 0 1 14 0c0 4-4 5-4 8ZM10 21h4',
 bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',
 play:'M6 4v16l13-8Z',stop:'M5 5h14v14H5z',
 wifi:'M2 8a15 15 0 0 1 20 0M5 12a10.5 10.5 0 0 1 14 0M8 16a6 6 0 0 1 8 0M12 20h.1',
 sliders:'M4 7h6m4 0h6M4 17h10m4 0h2M10 5h4v4h-4zM14 15h4v4h-4z',
 key:'M14 13a6 6 0 1 0-3-3l-9 9v3h4l2-2v-2h2l1-2zM16 7h.1',
 keyboard:'M2 5h20v14H2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
 usb:'M12 3v15m-2-13 2-2 2 2M6 9v3l6 3m6-6v2l-6 3M18 7v2M6 7v2M14 20a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
 air:'M2 8h12a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M4 16h9a2.5 2.5 0 1 1-2.5 2.5',
 pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 temp:'M9 13V5a3 3 0 1 1 6 0v8a5 5 0 1 1-6 0ZM12 9v9',
 panel:'M3 4h18v16H3zM9 4v16',
 };
function icon(key,size=18,cls=''){return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" class="ic ${cls}"><path d="${paths[key]||paths.cube}"/></svg>`}
const logo=`<svg viewBox="0 0 40 40" width="37" height="37" aria-hidden="true"><defs><linearGradient id="brandblue" x2=".86" y2=".95"><stop stop-color="#528dff"/><stop offset="1" stop-color="#1552ed"/></linearGradient></defs><path d="m20 1 18 9-18 9L2 10Z" fill="url(#brandblue)"/><path d="m2 14 16 8v7L2 21z" fill="#1d5ff1"/><path d="m38 14-16 8v7l16-8z" fill="#1345c4"/><path d="m2 25 16 8v6L2 31z" fill="#4c8cff"/><path d="m38 25-16 8v6l16-8z" fill="#2255de"/></svg>`;
let assetSeq=0;
function art(kind,ink='#3078ed'){
  let p='t'+(++assetSeq),url=id=>'url(#'+p+id+')';
  let box=(x,y,w,h,c,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  let line=(d,color,width=1)=>`<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round"/>`;
  let path=(d,color)=>`<path d="${d}" fill="${color}"/>`;
  let oval=(cx,cy,rx,ry,c,stroke='none',s=0)=>`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${c}" stroke="${stroke}" stroke-width="${s}"/>`;
  const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  let silver=url('M'),plastic=url('D'),blue=url('B'),copper=url('G'),dark='#1b2536',s='';
  let grad=(k,colors)=>`<linearGradient id="${p+k}" x1="0" x2=".22" y1="0" y2="1">${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  let head=`<svg class="art art-${kind}" viewBox="0 0 100 65" fill="none" aria-hidden="true"><defs>${grad('M',['#909ca9','#edf2f4','#bbc8d3','#7a8899'])+grad('D',['#606b7a','#303b49','#18212c','#111b23'])+grad('B',['#609cfc','#387aec','#0644c7'])+grad('G',['#efb358','#a86626','#ffcf6e'])}</defs>`;
  if(['rack','dell','cisco'].includes(kind)){
    let rack=kind==='rack',h=rack?25:17,x=5,y=rack?22:26;
    s=path(`M5 ${y}l8 -9h75l7 9Z`,rack?'#adb9c5':kind==='cisco'?'#98acb4':'#475363')+box(x,y,90,h,plastic,2)+box(7,y+1.5,86,h-3,kind==='cisco'?'#7896a3':'#111a26',1.5);
    if(rack)s+=rep(8,i=>box(10+i*5.2,y+3,4.3,19,'#495460',.6)+box(11+i*5.2,y+4,2.4,13,'#151e29')+box(11+i*5.2,y+18,2.4,2,'#f9a429'))+rep(6,i=>line('M54 '+(y+4+i*3)+'h24','#434c58',1.7))+box(83,y+9,6,2,'#39ddac')+box(83,y+15,4,2,'#428cfd');
    else s+=box(10,y+5,8,3,'#d8edf5')+rep(12,i=>box(22+i*5,y+3,4,11,'#9aa6ae')+box(22.5+i*5,y+4,3,4,'#121921')+box(22.5+i*5,y+9,3,4,'#121921'))+box(85,y+6,5,3,'#63ed80');
    s+=line('M10 '+y+'h80','#dee4e9',1);
  }else if(kind==='usb'){
    s=`<g transform="rotate(-29 50 35)">`+box(12,24,35,22,'#6a778b',2)+box(12,23,32,18,silver,1)+box(19,27,5,5,'#404851')+box(29,27,5,5,'#404851')+box(36,19,52,33,'#16202c',5)+box(36,16,52,31,plastic,5)+box(39,18,46,26,'#384554',4)+box(40,18,5,27,blue,1)+line('M52 31h15m-3-3 3 3-3 3m-7-3 3-5m0 5 3 5','#c4d3e2',1.4)+oval(80,31,3,6,'#131923','#63718c',1.2)+'</g>';
  }else if(['cat','optic','power','serial','vga','oob'].includes(kind)){
    let col=({cat:'#2069e7',oob:'#825acf',optic:'#18b9b0',vga:'#22324c',power:'#242c35',serial:'#414852'})[kind],c2=({cat:'#7db4ff',oob:'#bc9df6',optic:'#8bf7eb',vga:'#9eaabe',power:'#6b7683',serial:'#a3afc2'})[kind];
    for(let i=0;i<3;i++)s+=oval(48+i*1.3,34-i*4,28-i*2,17-i*1.5,'none',col,kind==='optic'?3:4.7)+oval(48+i*1.3,32.7-i*4,28-i*2,17-i*1.5,'none',c2,.94);
    s+=line('M27 39Q10 34 18 20T35 17M71 26Q89 30 78 44L68 48',col,4)+line('M27 38Q10 33 18 19M71 25Q89 29 78 43',c2,1);
    for(let i=0;i<2;i++){
      s+=`<g transform="translate(${i?74:31} ${i?46:15}) rotate(${i?-22:19})">`;
      if(kind==='cat'||kind==='oob')s+=box(-12,-5,16,11,col,2)+box(-20,-7,12,14,'#b6c7d1',1)+box(-19,-5,10,10,silver)+rep(5,j=>box(-18,-4+j*1.8,5,1.3,copper))+box(-12,-8,11,3,'#cbd8e8',1)+rep(3,j=>box(-6+j*2.6,-5,1,10,c2));
      else if(kind==='optic')s+=rep(2,j=>box(-14,-6+j*6,15,5,'#0da99e',1)+box(-19,-6+j*6,7,5,'#dae4df',.8)+box(-22,-5+j*6,4,3,'#a2b4bd'))+box(-11,-7,6,14,blue,1);
      else if(kind==='power')s+=box(-18,-7,20,14,plastic,3)+box(-21,-6,6,12,'#111722',1)+rep(3,j=>box(-18+j*4,-4,2,4,i?'#68778b':'#131a21'));
      else if(kind==='vga')s+=box(-20,-8,20,16,blue,2)+box(-23,-6,5,12,silver);
      else s+=box(-14,-6,16,12,plastic,2)+box(-20,-4,8,8,silver);
      s+='</g>';
    }
  }else if(kind==='sfp'){
    s=`<g transform="rotate(-23 50 32)">`+box(14,23,70,23,'#596675',1)+box(15,19,68,22,silver,1)+box(60,18,16,24,metalColor(),1)+box(14,20,14,22,'#334655')+box(15,22,5,15,'#101820')+box(22,22,4,15,'#101820')+line('M14 20h14v22H14V20','#2687d8',3)+box(33,23,22,14,'#eef2f4')+rep(9,i=>box(34+i*2,25,1,6,dark))+box(34,33,15,1,dark)+box(80,21,7,18,copper)+rep(5,i=>box(81,21+i*3.6,5,1.2,'#6b4621'))+'</g>';
  }else if(kind==='display'||kind==='laptop'){
    if(kind==='display')s+=box(43,39,14,17,silver)+box(30,55,40,4,plastic,2);
    s+=box(14,6,72,43,plastic,3)+box(17,9,66,36,'#13213a',1)+path('M17 9h66v36H17Z',url('B'))+path('M17 39Q42 12 61 36T83 16V45H17Z','#163c84')+path('M24 37Q54 17 83 32V45H17Z','#152c52')+line('M25 17l4 3-4 3m7 0h7','#d4e6fc',2);
    if(kind==='laptop')s+=path('M14 49h72l8 7H6Z',silver)+box(6,56,88,2,'#515f71',1);
  }else if(kind==='keyboard'){
    s=`<g transform="rotate(-9 50 32) skewX(-5)">`+box(7,16,91,34,'#1f2734',3)+box(7,13,91,34,'#697581',3)+rep(4,j=>rep(13,i=>box(11+i*6.5,16+j*6,5.2,4.8,plastic,.65)))+box(30,40,35,5,dark,1)+box(73,40,18,4,dark,1)+box(11,40,16,4,dark,1)+'</g>';
  }else if(kind==='mouse'){
    s=`<g transform="rotate(23 50 32)">`+box(33,7,34,53,plastic,17)+box(34,5,32,51,plastic,16)+line('M50 6v20M36 30h28','#141e29',1.5)+box(47,12,6,13,'#131f2e',3)+box(48,13,4,9,silver,1.5)+'</g>';
  }else if(kind==='esd'){
    s=oval(39,32,25,17,'none','#204da3',13)+oval(38,28,25,17,'none','#3a7cea',11)+box(32,36,22,15,blue,3)+oval(43,43,5,4,silver)+line('M43 44c20 20 40-20 34-31s-10 14 0 12 11 4 13 6','#1d395c',2.4)+box(83,27,12,9,plastic,1);
  }else if(kind==='driver'){
    s=`<g transform="rotate(-35 50 32)">`+box(9,29,55,6,silver,1)+box(47,24,44,16,plastic,6)+box(43,21,9,22,blue,3)+box(57,27,29,4,blue,1)+box(5,30,8,4,metalColor())+'</g>';
  }else if(kind==='disk'){
    s=`<g transform="translate(20 4) skewX(-12)">`+box(0,5,67,46,plastic,3)+box(2,2,63,39,silver,3)+box(9,7,48,26,'#eef0ec',1)+rep(12,i=>box(14+i*2,11,1.4,9,dark))+box(13,24,38,1.2,dark)+box(13,27,32,1.2,dark)+box(1,41,65,12,dark,1)+box(5,44,12,6,'#ef941a',1)+rep(9,i=>box(22+i*4,44,2,6,'#768390'))+'</g>';
  }else if(kind==='ram'||kind==='nic'||kind==='raid'){
    s=`<g transform="rotate(-18 50 33)">`+box(11,19,76,30,'#126550',1)+box(14,47,69,4,copper)+rep(8,i=>box(14+i*9,22,7,19,plastic,.6))+box(39,24,24,14,'#e6e9df',1)+rep(10,i=>box(41+i*1.8,26,1,7,'#283532'));
    if(kind!=='ram')s+=box(13,16,12,37,silver,2)+box(65,22,20,22,plastic)+rep(6,i=>box(66+i*3,22,1.5,21,silver));
    s+='</g>';
  }else if(kind==='fan'){
    s=box(24,6,52,52,plastic,4)+oval(50,32,23,23,'#111821')+rep(8,i=>`<path d="M50 32Q46 20 51 11Q65 17 50 32Z" transform="rotate(${i*45} 50 32)" fill="#536170"/>`)+oval(50,32,9,9,plastic)+box(27,7,11,6,'#ea9429');
  }else if(kind==='cpu'){
    s=`<g transform="translate(28 2) skewX(-12)">`+box(0,6,53,51,'#145a45',4)+box(3,7,47,46,copper,4)+box(6,8,41,42,silver,3)+box(10,12,33,34,'#cbd2d9',2)+rep(3,i=>box(16,22+i*4,20-i*3,1.4,'#72808d'))+'</g>';
  }else{
    s=path('M10 23 37 8h54L67 23Z',silver)+path('M10 23h57v33H10Z',plastic)+path('M67 23l24-15v33L67 56Z','#84909d')+rep(12,i=>box(12+i*4.5,24,2,30,kind==='sink'?silver:'#657988'));
  }
  function metalColor(){return '#909fab'}
  return head+s+'</svg>';
}
