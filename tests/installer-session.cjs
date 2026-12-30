// Interactive test protocol for the isolated installation disk #7.
// Commands below send key and pointer events only to its VGA screen.
const {Rack}=require('../runtime/machine.cjs'),fs=require('node:fs'),path=require('node:path'),readline=require('node:readline');
const {randomBytes}=require('node:crypto');
const id=7,rack=new Rack(true),start=Date.now();
const target=path.join(__dirname,'artifacts','install-screen.png'),sleep=n=>new Promise(r=>setTimeout(r,n));
let stopping=false,revision=0,writing=false;
let guestPassword=randomBytes(10).toString('hex'); // temporary test VM, never templates
async function stop(){
 if(stopping)return;stopping=true;await rack.shutdown();process.exit(0);
}
function update(){
 if(stopping)return;
 const g=rack.nodes.get(id);if(!g)return;
 if(g.dead){console.log('Stopped',g.error,g.state);return}
 const img=rack.display(id,revision);
 if(img.error&&!img.ready)console.log('Graphics',img.error);
 if(img.data){
  try{fs.writeFileSync(target,Buffer.from(img.data,'base64'));revision=img.rev}catch{}
 }
}
const codes={up:0xff52,down:0xff54,left:0xff51,right:0xff53,enter:0xff0d,tab:0xff09,back:0xff08,esc:0xff1b,home:0xff50,end:0xff57,del:0xffff,space:32,f1:0xffbe,f2:0xffbf,f3:0xffc0,f4:0xffc1,f5:0xffc2,f6:0xffc3,f10:0xffc7,f12:0xffc9};
async function key(k){rack.event(id,[{k:'key',key:k,down:true},{k:'key',key:k,down:false}]);await sleep(55)}
async function enter(text){
 for(const ch of text)await key(ch.codePointAt(0))
}
async function act(str){
 for(const p of str.trim().split(/\s+/)){
  if(!p)continue;
  if(p==='stop')return stop();
  if(p==='eject')rack.eject(id);
  else if(p==='poweroff')rack.stop(id,false);
  else if(p==='start')await rack.start(id,'installed');
  else if(p==='password')await enter(guestPassword);
  else if(p==='online')rack.update([{id,mg:137,fast:4}],true);
  else if(p==='offline')rack.update([{id,mg:0,fast:0}],false);
  else if(p.startsWith('wait:'))await sleep(Math.min(10000,Number(p.slice(5))));
  else if(p.startsWith('text:'))await enter(decodeURIComponent(p.slice(5)));
  else if(p==='shot')update();
  else if(p.startsWith('ctrl:')){rack.event(id,[{k:'key',key:0xffe3,down:true}]);await key(p.at(-1).codePointAt(0));rack.event(id,[{k:'key',key:0xffe3,down:false}])}
  else if(codes[p.split('*')[0]]){
   for(let i=0;i<Math.min(45,Number(p.split('*')[1]||1));i++)await key(codes[p.split('*')[0]]);
  }else console.log('Unknown key',p);
 }
 await sleep(580);update();
 const g=rack.nodes.get(id);console.log('STATE',Math.round((Date.now()-start)/1000)+'s',g.state,g.mode,'media',g.media,'frame',revision,g.display?.w,g.display?.h,'err',g.error);
}
async function main(){
 rack.update([{id,mg:0,fast:0}],false);await rack.start(id,'usb');
 const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:false});
 setInterval(update,220);
 console.log('USB TEST READY');
 for await(const cmd of rl){try{await act(cmd)}catch(e){console.warn(e.message)}}
 await stop();
}
main().catch(async e=>{console.error(e);await stop()});

