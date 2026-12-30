// Smoke test. Only disposable checkNNN overlays; never user disks.
'use strict';
const {Rack,exe,img,dir,base}=require('../runtime/machine.cjs');
const {execFileSync}=require('node:child_process');
const rack=new Rack(true);
const mg=[{id:1,mg:137,fast:4},{id:2,mg:137,fast:4},{id:3,mg:137,fast:4}];
const delay=ms=>new Promise(r=>setTimeout(r,ms)),time=Date.now();
const plain=s=>s.replace(/\x1b\[[0-9;?]*[a-zA-Z~]/g,'').replace(/\x1b\][^\x07]*\x07/g,'').replace(/[\r\x00]/g,'');
const log=(...a)=>console.log('['+Math.round((Date.now()-time)/1000)+']',...a);
function serial(id){return plain(rack.nodes.get(id)?.serial.toString()||'')}
async function waitFor(id,re,max){
 let last=0,end=Date.now()+max*1000;
 while(Date.now()<end){
   const g=rack.nodes.get(id);if(g.dead)throw Error('node '+id+' exit: '+g.error);
   let s=serial(id);if(re.test(s))return s;
   if(Date.now()>last+15500){last=Date.now();log(id,g.state,g.error,rack.error,g.links,'NAT?',!!rack.router?.ports.wan,s.slice(-430))}
   await delay(300);
 }
 throw Error('Timeout '+id+' '+re+'...'+serial(id).slice(-950))
}
async function cmd(id,input,timeout=60){
 const marker='END'+String(Date.now()).slice(-8);
 let s=serial(id).length;
 rack.input(id,Buffer.from(input+'; echo END'+"''"+marker.slice(3)+'\r'));
 const out=await waitFor(id,new RegExp(marker+'\\n'),timeout);log('console #'+id,out.slice(s).slice(-2400));return out.slice(s);
}
async function boot(id){
 await rack.start(id);log('boot',id);
 await waitFor(id,/asc@node\d+:[^\n]*\$ ?$/,320);log('Up',serial(id).slice(-850));
}
async function main(){
 log(execFileSync(exe,['--version'],{cwd:dir,windowsHide:true,timeout:16000}).toString().trim());
 log(execFileSync(img,['info',base],{cwd:dir,windowsHide:true,timeout:12000}).toString().slice(0,220));
 rack.update(mg,true);
 const two=process.argv.includes('two');
 await Promise.all([boot(1),...(two?[boot(2)]:[])]);
 await cmd(1,'id; cat /etc/os-release | head -3; uname -a; ip -br a; ip route; ls -l /etc/netplan; ls /etc/apt/sources.list.d; command -v nano vim vi ping netplan; cat /etc/netplan/50-cloud-init.yaml 2>/dev/null || sudo cat /etc/netplan/50-cloud-init.yaml');
 await cmd(1,'getent ahostsv4 archive.ubuntu.com | head -2; timeout 12 bash -c "echo >/dev/tcp/ubuntu.com/443"; echo TLS-PORT=$?');
 if(two){
  await cmd(1,'ping -c2 -W3 node002-fast || (timeout 8 bash -c "echo >/dev/tcp/node002-fast/22"; echo SSH=$?)');
  rack.update(mg.map(x=>({...x,fast:0})),false);
  await delay(1700);
  await cmd(1,'ip -br link; ip -br a');
  rack.update(mg,true);
  await delay(1800);
  await cmd(1,'ip -br link; ip -br a')
 }
 if(process.argv.includes('apt'))await cmd(1,'sudo apt-get -o Acquire::Retries=0 update >/tmp/lab-apt.log 2>&1; echo APT=$?; tail -12 /tmp/lab-apt.log',420);
 log('DONE');
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{
 for(const g of rack.active())if(serial(g.id).includes('asc@node'))rack.input(g.id,Buffer.from('\x03sudo poweroff\r'));
 await delay(3000);await rack.shutdown();log('Shutdown');
});

