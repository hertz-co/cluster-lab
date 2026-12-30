'use strict';
const {Rack}=require('../runtime/machine.cjs');
const {writeFileSync}=require('node:fs'),path=require('node:path');
const lab=new Rack(true);
const wait=n=>new Promise(r=>setTimeout(r,n));
const startTime=Date.now(),usb=process.argv.includes('usb');
const dir=path.join(__dirname,'artifacts');
const id=usb?7:4;
async function main(){
 lab.update([{id,mg:137,fast:4}],true);
 await lab.start(id,usb?'usb':'base');const g=lab.nodes.get(id);
 let last=-1,step=-1,clock=Date.now(),didInput=false;
 let schedule=usb?[8,22,38,60,100,150,200,280,360,480,600,720,840,960]:[5,24,52,93,136,177,215];
 while(true){
   const elapsed=(Date.now()-startTime)/1000;
   if(g.dead||g.display?.error)throw Error('Stopped: '+g.error+' display '+g.display?.error);
   const r=lab.display(id,last);
   if(r.data)last=r.rev;
   if(elapsed>=schedule[step+1]){
     step++;const img=lab.display(id,-1);
     console.log('t='+schedule[step],g.state,g.error,img.ready,img.w,img.h,img.rev,'links',g.links,'media',g.media);
     if(!img.data)throw Error('No image captured');
     writeFileSync(path.join(dir,(usb?'usb':'vga')+schedule[step]+'.png'),Buffer.from(img.data,'base64'));
     if(step===0&&!usb)lab.event(id,[{k:'pointer',mask:0,x:320,y:210}]);
     if(step+1===schedule.length)break;
   }
   if(!usb&&!didInput&&g.serial.toString().includes('asc@node004:')&&elapsed>125){
     const keys=[...'echo vga-ok'].map(c=>c.codePointAt(0));keys.push(0xff0d);
     lab.event(id,keys.flatMap(key=>[{k:'key',key,down:true},{k:'key',key,down:false}]));
     didInput=true;clock=Date.now();
   }
   if(!usb&&didInput&&Date.now()>=clock+4000){
     const img=lab.display(id,-1);writeFileSync(path.join(dir,'vga-typing.png'),Buffer.from(img.data,'base64'));break;
   }
   await wait(330);
 }
 if(!usb&&g.tty?.writable)lab.input(id,Buffer.from('sudo poweroff\r'));
 await wait(4000);
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{await lab.shutdown();console.log('Guest stopped')});

