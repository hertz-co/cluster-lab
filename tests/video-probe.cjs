const {exe,dir}=require('../runtime/machine.cjs');
const net=require('node:net'),{spawn}=require('node:child_process');
const srv=net.createServer(sock=>{console.log('RFB received on',sock.localPort);sock.once('data',d=>{console.log('Remote version',d.toString().slice(0,17));sock.destroy();end()})});
const resources=[srv];let guest;
function end(){guest?.kill();for(const s of resources)if(s.listening)s.close()}
srv.listen(0,'127.0.0.1',()=>{
 const port=srv.address().port;
 const start=()=>{
   guest=spawn(exe,['-L','qemu/share/qemu','-display','none','-nodefaults','-monitor','none','-S','-machine','pc','-m','128','-device','VGA','-vnc','127.0.0.1:'+port+',reverse=on'],{cwd:dir,windowsHide:true});
   console.log('Selected port',port);guest.stderr.on('data',c=>console.log(String(c)));guest.on('close',()=>end());setTimeout(end,8000).unref();
 };
 if(port<59600){
   const second=net.createServer(sock=>{console.log('Alternate port',sock.localPort);sock.destroy();end()});
   resources.push(second);second.on('error',end);second.listen(port+5900,'127.0.0.1',start);
 }else start();
});

