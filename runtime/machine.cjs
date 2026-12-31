'use strict';
// A loopback-only Ethernet fabric and serial console for a fixed set of guests.
// Guest input uses the serial port and virtual keyboard/pointer events.
// There is no host-shell, path parameter, bridged adapter or file-share API.
const fs=require('node:fs'),net=require('node:net'),path=require('node:path');
const {spawn,execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {randomBytes}=require('node:crypto');
const {Display}=require('./display.cjs');
const {SerialHistory}=require('./serial.cjs');
const {mac,createSeed,nameOf}=require('./seed.cjs');
const dir=path.resolve(__dirname,'..','..','UbuntuLab-data');
const exe=path.join(dir,'qemu','bin','qemu-system-x86_64.exe');
const img=path.join(dir,'qemu','bin','qemu-img.exe');
const opts={cwd:dir,windowsHide:true,env:{...process.env,LANG:'C',LC_ALL:'C'}};
const newId=()=>randomBytes(12).toString('hex');
const base='ubuntu-24.04-base.qcow2';
const RAM=1280,CORES=2,LIMIT=4;
const iso='ubuntu-22.04.5-live-server-amd64.iso';
function hasQemu(folder=dir){
  const q=path.join(folder,'qemu');
  return !fs.existsSync(path.join(q,'.preparing'))&&
    ['bin/qemu-system-x86_64.exe','bin/qemu-img.exe','share/qemu/bios-256k.bin','share/qemu/vgabios-stdvga.bin',
      'share/qemu/edk2-x86_64-code.fd','share/qemu/edk2-i386-vars.fd'].every(f=>fs.statSync(path.join(q,f),{throwIfNoEntry:false})?.size>0);
}
function hasISO(folder=dir){
 try{
  const meta=JSON.parse(fs.readFileSync(path.join(folder,'installer.json'),'utf8'));
  return meta.image===iso&&meta.sha256==='9bc6028870aef3f74f4e16b900008179e78b130e6b0b9a140635434a46aa98b0'&&fs.statSync(path.join(folder,iso)).size===2136926208;
 }catch{return false}
}
const usbDisk=(id,test)=>{checkId(id);return (test?'test-install-':'install-')+nameOf(id)+'.qcow2'};
const common=['-L','qemu/share/qemu','-display','none','-nodefaults','-no-user-config','-monitor','none','-audiodev','none,id=audio0'];
function checkId(id){
  if(!Number.isInteger(id)||id<1||id>23)throw Error('节点号应在 1–23 之间。');
}
function diskFor(id,test=false){checkId(id);return (test==='prep'?'builder':test==='cluster'?'slurm-check':test==='display'?'display-check':test?'check':'node')+String(id).padStart(3,'0')+'.qcow2'}
function netArgs(id,port){
  return ['-netdev','stream,id='+id+',server=off,addr.type=inet,addr.host=127.0.0.1,addr.port='+port];
}
function publicPacket(frame){
  if(frame.length<14)return false;
  const proto=frame.readUInt16BE(12);
  if(proto===0x0806)return frame.length>=42&&frame.readUInt32BE(38)>>>8===0xc0a889; // gateway ARP
  if(proto!==0x0800||frame.length<34||(frame[14]>>4)!==4)return false;
  const a=frame[30],b=frame[31];
  // Only DNS proxy and public unicast via user-mode NAT. Never use the
  // gateway as a route to a host loopback, link-local or private subnet.
  if(frame.readUInt32BE(30)===0xc0a88902){
    const off=14+(frame[14]&15)*4;
    return off>=34&&frame.length>=off+4&&[6,17].includes(frame[23])&&frame.readUInt16BE(off+2)===53;
  }
  return !!(a&&a!==127&&a!==10&&a<224&&!(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&[0,168].includes(b))&&!(a===198&&(b===18||b===19)));
}
function port(owner,accept){
  return new Promise((resolve,reject)=>{
    const srv=net.createServer(sock=>{
      if(!srv.listening||owner.dead)return sock.destroy();
      srv.close();sock.setNoDelay(true);sock.on('error',()=>sock.destroy());owner.resources.add(sock);accept(sock);
    });
    owner.resources.add(srv);srv.once('error',reject);
    srv.listen(0,'127.0.0.1',()=>resolve(srv.address().port));
    const timer=setTimeout(()=>{if(srv.listening)srv.close()},30000);
    timer.unref();
  });
}
function stopPorts(owner){
  owner.dead=true;
  for(const x of owner.resources){if(x.destroy)x.destroy();else if(x.listening)x.close()}
  owner.resources.clear();
}
function packetReader(sock,send){
  let pending=Buffer.alloc(0);
  sock.on('data',bytes=>{
    pending=pending.length?Buffer.concat([pending,bytes]):bytes;
    while(pending.length>=4){
      let length=pending.readUInt32BE(0);
      if(length>65536){sock.destroy();return}
      if(pending.length<length+4)return;
      if(length>=14)send(pending.subarray(0,length+4));
      pending=pending.subarray(length+4);
    }
  });
}
function openOwner(id){
  return {
    id,nonce:newId(),links:{},ports:{},resources:new Set(),dead:false,
    history:new SerialHistory(),error:'',started:Date.now(),state:'booting',
    get serial(){return this.history.read(this.history.offset,this.history.capacity).bytes}
  };
}
function qmp(g,name,args){
  if(g.qmp?.writable&&!g.dead)g.qmp.write(JSON.stringify({execute:name,...(args?{arguments:args}:{})})+'\r\n');
}
class Rack{
  constructor(test=false){
    this.nodes=new Map();this.router=null;this.test=test;this.wan=false;
    this.topology={};this.error='';this.closing=false;
  }
  available(){return hasQemu()&&fs.existsSync(path.join(dir,base))}
  frame(src,key,packet){
    const vlan=key==='wan'?(this.wan?137:0):this.topology[src.id]?.[key];
    if(!vlan)return;
    if(key!=='wan'&&vlan===137&&this.wan&&publicPacket(packet.subarray(4)))this.deliver(this.router?.ports.wan,packet);
    for(const g of this.nodes.values()){
      if(g.dead||g===src)continue;
      for(const k of ['mg','fast'])if(this.topology[g.id]?.[k]===vlan)this.deliver(g.ports[k],packet);
    }
  }
  deliver(sock,packet){if(sock?.writable&&!sock.destroyed&&sock.writableLength<4*1024*1024)sock.write(packet)}
  bind(g,key){return port(g,sock=>{g.ports[key]=sock;packetReader(sock,p=>this.frame(g,key,p))})}
  async routerOn(){
    if(this.router&&!this.router.dead)return;
    const r=this.router=openOwner(0);
    try{
      const p=await this.bind(r,'wan');
      if(this.closing||!this.wan||r.dead){stopPorts(r);return}
      const child=r.child=spawn(exe,[...common,'-machine','none','-serial','none',
        '-netdev','user,id=nat,net=192.168.137.0/24,host=192.168.137.1,dns=192.168.137.2,dhcpstart=192.168.137.200,ipv6=off',
        '-netdev','hubport,id=uplink,hubid=0,netdev=nat',...netArgs('wire',p),
        '-netdev','hubport,id=lan,hubid=0,netdev=wire'],{...opts,stdio:['ignore','ignore','pipe']});
      child.stderr.on('data',d=>{r.error=(r.error+d).slice(-1400)});
      child.once('error',e=>{r.error=e.message});
      child.once('close',code=>{if(!r.dead)this.error=r.error||'Gateway exit '+code;stopPorts(r)});
    }catch(e){stopPorts(r);this.error=e.message}
  }
  routerOff(){const r=this.router;if(r){stopPorts(r);r.child?.kill();this.router=null}}
  update(lan,wan){
    let t={};
    if(!Array.isArray(lan)||lan.length>23)throw Error('节点列表无效。');
    for(const n of lan){
      checkId(n.id);
      t[n.id]={mg:[137,138].includes(n.mg)?n.mg:0,fast:Number.isInteger(n.fast)&&n.fast>0&&n.fast<4095?4096+n.fast:0};
    }
    this.topology=t;this.wan=wan===true;
    for(const g of this.nodes.values())if(!g.dead)this.applyLinks(g);
    if(!this.wan)this.routerOff();
    else if(this.active().length)this.routerOn();
  }
  applyLinks(g){
    if(!g.qmpReady)return;
    for(const key of ['mg','fast']){
      const up=!!this.topology[g.id]?.[key];
      if(g.links[key]!==up){qmp(g,'set_link',{name:'nic'+key,up});g.links[key]=up}
    }
  }
  handleQmp(g,sock){
    g.qmp=sock;let buff='';sock.setEncoding('utf8');
    sock.on('data',chunk=>{
      buff+=chunk;const lines=buff.split('\n');buff=lines.pop();
      if(buff.length>500000)return sock.destroy();
      for(const line of lines){
        let value;try{value=JSON.parse(line)}catch{continue}
        if(value.QMP){qmp(g,'qmp_capabilities');continue}
        if(value.error){g.error='QMP: '+value.error.desc;continue}
        if(value.return&&!g.qmpReady){g.qmpReady=true;this.applyLinks(g);if(g.state==='stopping')qmp(g,'system_powerdown');else if(g.mode!=='base')g.state='running'}
        if(value.event==='SHUTDOWN')g.state='stopping';
        if(value.event==='DEVICE_DELETED'&&value.data?.device==='usbstick')g.media=false;
        if(value.event==='RESET'&&g.state==='stopping')g.state='running';
      }
    });
  }
  active(){return [...this.nodes.values()].filter(g=>!g.dead)}
  async start(id,mode='base'){ 
    checkId(id);if(this.closing||!this.available())throw Error('缺少可移植 QEMU 或 Ubuntu 基础镜像。');
    const old=this.nodes.get(id);if(old&&!old.dead)return;
    if(this.active().length>=LIMIT)throw Error('最多同时启动 '+LIMIT+' 台 Ubuntu 虚拟机，请先关闭一台。');
    if(!['base','usb','installed'].includes(mode))throw Error('启动选项无效。');
    const custom=mode!=='base',media=mode==='usb',ram=custom?3072:RAM;
    if(media&&!hasISO())throw Error('缺少已校验的 Ubuntu 安装镜像。');
    if(this.active().reduce((s,x)=>s+x.ram,0)+ram>7168)throw Error('虚拟机总内存已到本地实验上限，请先关闭部分实例。');
    const g=openOwner(id);Object.assign(g,{mode,media,ram});this.nodes.set(id,g);
    try{
      const file=custom?usbDisk(id,this.test):diskFor(id,this.test);
      if(!fs.existsSync(path.join(dir,file))){
        if(mode==='installed')throw Error('还没有手动安装的系统盘，请先从虚拟 U 盘装机。');
        const toolsDisk='ubuntu-24.04-tools.qcow2';
        const source=this.test!=='prep'&&fs.existsSync(path.join(dir,toolsDisk))?toolsDisk:base;
        await promisify(execFile)(img,custom?['create','-f','qcow2',file,'24G']:['create','-f','qcow2','-F','qcow2','-b',source,file,'12G'],{...opts,timeout:20000});
      }
      if(!custom)createSeed(dir,id,'v1',file+'.seed');
      if(custom&&!fs.existsSync(path.join(dir,file+'.vars.fd')))fs.copyFileSync(path.join(dir,'qemu','share','qemu','edk2-i386-vars.fd'),path.join(dir,file+'.vars.fd'),fs.constants.COPYFILE_EXCL);
      const [videoPort,control,mg,fast,serialPort]=await Promise.all([port(g,sock=>{g.display=new Display(sock)}),port(g,sock=>this.handleQmp(g,sock)),this.bind(g,'mg'),this.bind(g,'fast'),
        port(g,sock=>{g.tty=sock;sock.on('data',d=>{if(g.state==='booting')g.state='running';g.history.append(d)})})]);
      if(this.wan)await this.routerOn();
      if(this.closing||g.dead){stopPorts(g);return}
      const card=(key,pt)=>[...netArgs('eth'+key,pt),'-device','virtio-net-pci,id=nic'+key+',netdev=eth'+key+',mac='+mac(id,key)+',romfile='];
      const storage=custom?[
        '-drive','if=pflash,unit=0,format=raw,readonly=on,file=qemu/share/qemu/edk2-x86_64-code.fd',
        '-drive','if=pflash,unit=1,format=raw,file='+file+'.vars.fd',
        '-drive','if=none,id=targetdisk,file='+file+',format=qcow2,discard=unmap',
        '-device','virtio-blk-pci,drive=targetdisk,bootindex=2',
        ...(media?['-drive','if=none,id=mediausb,format=raw,readonly=on,file='+iso,'-device','usb-storage,bus=xhci.0,drive=mediausb,id=usbstick,serial=ClusterLab-USB,removable=on,bootindex=1']:[])
      ]:['-drive','file='+file+',if=virtio,format=qcow2,discard=unmap','-drive','file='+file+'.seed.img,if=virtio,format=raw,readonly=on'];
      const args=[...common,'-name','ClusterLab-'+nameOf(id),'-machine',custom?'q35':'pc','-accel','tcg,thread=multi','-cpu','max','-smp',String(CORES),'-m',String(ram),
        '-boot',custom?'menu=on':'order=c,menu=off','-rtc','base=utc','-device','virtio-rng-pci',
        '-device','VGA,vgamem_mb=16','-vnc','127.0.0.1:'+videoPort+',reverse=on',
        '-device','qemu-xhci,id=xhci','-device','usb-tablet,bus=xhci.0','-device','usb-kbd,bus=xhci.0',
        ...storage,
        ...card('mg',mg),...card('fast',fast),'-qmp','tcp:127.0.0.1:'+control,'-chardev','socket,id=serial0,host=127.0.0.1,port='+serialPort+',server=off','-serial','chardev:serial0'];
      const c=g.child=spawn(exe,args,{...opts,stdio:['ignore','ignore','pipe']});
      c.stderr.on('data',d=>{g.error=(g.error+d).slice(-1800)});
      c.on('error',e=>{g.error=e.message});
      c.once('close',code=>{
        stopPorts(g);g.state=code!==0&&g.state!=='stopping'?'failed':'off';
        if(g.state==='failed'&&!g.error)g.error='QEMU exited ('+code+')';
        if(!this.active().length)this.routerOff();
      });
    }catch(e){stopPorts(g);g.state='failed';g.error=e.message;throw e}
  }
  display(id,rev){
    checkId(id);const g=this.nodes.get(id);
    if(!g||g.dead||!g.display)return {ready:false,error:g?.error||''};
    return g.display.screen(rev);
  }
  event(id,events){
    checkId(id);const g=this.nodes.get(id);
    if(!g?.display||g.dead)throw Error('图形控制台已关闭。');
    g.display.input(events);
  }
  eject(id){
    checkId(id);const g=this.nodes.get(id);
    if(!g||g.dead||!g.media||!g.qmpReady)throw Error('未检测到虚拟 U 盘。');
    qmp(g,'device_del',{id:'usbstick'});
  }
  input(id,data){
    checkId(id);const g=this.nodes.get(id);
    if(!g?.tty?.writable||g.dead)throw Error('虚拟机已关闭。');
    if(!Buffer.isBuffer(data)||data.length>16384||g.tty.writableLength>131072)throw Error('输入过长，请分段粘贴。');
    if((g.pendingInput?.length||0)+data.length>131072)throw Error('串口正在接收数据，稍后再试。');
    g.pendingInput=Buffer.concat([g.pendingInput||Buffer.alloc(0),data]);
    if(g.sending)return;g.sending=true;
    const send=()=>{
      if(!g.tty?.writable||g.dead||!g.pendingInput.length){g.sending=false;return}
      const part=g.pendingInput.subarray(0,64);g.pendingInput=g.pendingInput.subarray(part.length);
      g.tty.write(part);
      if(g.pendingInput.length)setTimeout(send,10);else g.sending=false;
    };send();
  }
  stop(id,force=false){
    checkId(id);const g=this.nodes.get(id);if(!g||g.dead)return;
    g.state='stopping';
    if(force){if(g.child)g.child.kill();else stopPorts(g)}
    else if(g.qmpReady)qmp(g,'system_powerdown');
  }
  status(id=1,pos=0,nonce=''){
    checkId(id);
    const g=this.nodes.get(id);
    const cursor=g?.nonce===nonce?pos:0;
    const page=g?.history.read(cursor);
    const now=Date.now();
    // A connected terminal polls frequently. Probe the on-disk media at most
    // once per second and always recheck inside start() before opening a VM.
    if(!this.mediaInfo||now-this.mediaInfo.time>=1000){
      this.mediaInfo={time:now,available:this.available(),installer:hasISO()};
    }
    return {available:this.mediaInfo.available,installer:this.mediaInfo.installer,manualDisk:fs.existsSync(path.join(dir,usbDisk(id,this.test))),nodes:[...this.nodes.values()].map(node=>({id:node.id,nonce:node.nonce,state:node.state,links:node.links,mode:node.mode,media:node.media,ram:node.ram,started:node.started,error:node.error})),ram:RAM,cpus:CORES,limit:LIMIT,
      wan:!!(this.wan&&this.router?.ports?.wan?.writable),gatewayError:this.error,
      output:page?.bytes.toString('base64')||'',pos:page?.pos||0,nonce:g?.nonce||'',more:!!page?.more,dropped:!!page?.dropped};
  }
  async shutdown(){
    this.closing=true;
    for(const g of this.active())this.stop(g.id);
    const until=Date.now()+30000;
    while(this.active().length&&Date.now()<until)await new Promise(r=>setTimeout(r,300));
    for(const g of this.active())this.stop(g.id,true);
    this.routerOff();
  }
}
module.exports={Rack,dir,exe,img,diskFor,publicPacket,base,hasISO,hasQemu};

