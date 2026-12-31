// Rack topology and local training state. Real guests have separate disks.
const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const range=(n,start=1)=>list(n,i=>start+i);
const pad=(i,n=2)=>String(i).padStart(n,'0');
const atTime=(time=Date.now())=>new Date(time).toLocaleTimeString('zh-CN',{hour12:false});
const clone=o=>JSON.parse(JSON.stringify(o));
const num=(id)=>'node'+pad(id,3);
const nicName={eno1:'eno1',eno2:'eno2',eno3:'eno3',eno4:'eno4',fiber:'enp17s0f0',fiber2:'enp17s0f1',imm:'IMM2'};
const allJacks=Object.keys(nicName);
const optJack=jack=>jack==='fiber'||jack==='fiber2';
const slotIdx=jack=>jack==='fiber'?0:1;
const netLabel={mg:'管理网',fast:'计算网',oob:'带外网'};
const subnet={mg:137,fast:4,oob:138};
const netJack={mg:'eno4',fast:'fiber',oob:'imm'};
const netColor={mg:'#3476ec',fast:'#00a499',oob:'#875bd6'};
const swName={cisco:'Cisco',dell:'Dell'};
const switchFor=jack=>optJack(jack)?'dell':'cisco';
const plan=(n,key)=>'192.168.'+subnet[key]+'.'+(10+n.id);
const gateway='192.168.137.1';
const systems=['Ubuntu Server 22.04 LTS','Ubuntu Server 24.04 LTS'];
const partKeys=['cpu1','cpu2','sink1','sink2','raid','nic','psu1','psu2','cables','backplane','riser1','riser2','battery',...range(8).map(i=>'disk'+i),...range(6).map(i=>'fan'+i),...range(24).map(i=>'ram'+i)];
const defaultRam=[1,4,9,12,13,16,21,24];
function makeNode(id,opts={}){
  let parts={};
  for(let key of partKeys)parts[key]=key.startsWith('ram')?defaultRam.includes(+key.slice(3)):key.startsWith('disk')?+key.slice(4)<=4:true;
  return {id,asset:opts.asset||'ESX'+pad(7+id),name:opts.name||num(id),parts,removed:[],fault:id===3,esd:false,cover:false,checked:false,ac:[false,false],on:false,locate:false,raidMode:'',display:false,keyboard:false,mouse:false,serial:false,usb:false,virtualISO:'',sfp:[false,false],wires:{},boot:'off',os:'',user:'asc',uid:1000,sshd:false,mg:'',fast:'',oob:'',dns:'',gw:'',bmc:false,
    flags:{hosts:false,time:false,ssh:false,tools:false,mpi:false,iperf:false},packages:false,munge:false,conf:false,daemon:false,drain:false,events:[],shell:[],...opts};
}
const allParts=(n,prefix,count)=>range(count).filter(i=>n.parts[prefix+i]);
const dimms=n=>allParts(n,'ram',24).length;
const disks=n=>allParts(n,'disk',8).length;
const fans=n=>allParts(n,'fan',6).length;
const cpus=n=>allParts(n,'cpu',2).length;
const memory=n=>dimms(n)*16;
const threads=n=>cpus(n)*12;
const powered=n=>n.ac.some((v,i)=>v&&n.parts['psu'+(i+1)]);
const raidOK=n=>n.parts.raid&&!n.fault&&n.parts.backplane&&n.parts.cables;
const volumeOK=n=>!!n.raidMode&&raidOK(n)&&range(n.raidMode==='10'?4:2).every(i=>n.parts['disk'+i]);
const linux=n=>n.on&&n.os&&n.boot==='linux'&&volumeOK(n);
const kvm=n=>n.display&&n.keyboard&&n.mouse;
const role=n=>n.id===1?'控制节点':'计算节点';
const eventMsg=(n,msg)=>{n.events.unshift({t:atTime(),msg});n.events=n.events.slice(0,45)};
const nodeBy=id=>state.nodes.find(n=>n.id===Number(id));
const head=()=>state.nodes[0];
const current=()=>nodeBy(state.selected)||head();
const labKey='clusterlab.sandbox.v1.3';
const nowToken=()=>Math.random().toString(36).slice(2,9);
const validName=name=>/^[a-z][a-z0-9-]{0,22}[a-z0-9]$/.test(name);
function nameError(n,name){
  if(!validName(name))return '主机名请用 2 至 24 位小写字母、数字或连字符，首位为字母，末位不能为连字符。';
  if(state.nodes.some(x=>x.id!==n.id&&x.name===name))return name+' 已被另一台服务器使用，请更换主机名。';
  return '';
}
function storageError(n){
  if(!n.parts.raid)return '缺少 RAID 控制器，请装回控制卡。';
  if(n.fault)return 'RAID 未枚举磁盘。核对背板与线束，再用备用控制卡交叉验证。';
  if(!n.parts.backplane||!n.parts.cables)return '硬盘背板或 SAS 线束缺失。';
  if(!n.parts.disk1||!n.parts.disk2)return '系统盘需要 01、02 号盘位各有一块 SAS 硬盘。';
  if(n.raidMode&&!volumeOK(n))return '阵列成员缺失。请检查原有盘位。';
  return '';
}
function hardwareError(n){
  if(cpus(n)<2||!n.parts.sink1||!n.parts.sink2)return '双路训练配置需要两颗 CPU 及其散热器。';
  if(!range(12).some(i=>n.parts['ram'+i])||!range(12,13).some(i=>n.parts['ram'+i]))return '至少为每颗处理器安装一条内存。';
  if(fans(n)<6)return '风扇模组未装齐。按双路练习配置补齐 6 组风扇。';
  if(!n.parts.psu1&&!n.parts.psu2)return '至少装回一台电源模块。';
  if(!n.parts.nic||!n.parts.riser1||!n.parts.riser2)return '检查 PCIe 转接板和万兆网卡。';
  if(!n.parts.battery)return '请装回主板电池再启动。';
  return storageError(n);
}
function powerError(n){
  if(!n.cover)return '请先装回机箱上盖。';
  if(!powered(n))return '请给至少一个电源模块接入电源线。';
  return hardwareError(n);
}
// Unsubmitted shell input belongs to a single live console, never to a saved image.
const promptDrafts=new WeakMap();
function switchHost(n,on,post=false){
  if(on&&powerError(n))return powerError(n);
  promptDrafts.delete(n);
  n.on=on;
  n.boot=on?(n.os&&volumeOK(n)&&!post?'linux':'post'):'off';
  n.flags.iperf=false;
  eventMsg(n,on?(post?'已重启，进入 UEFI POST':'主机通电，POST 通过'):'主机已关机，待机供电随 PSU 状态变化');
  return '';
}
function makeState(){
  return {version:3,session:nowToken(),selected:1,nodes:[1,2,3].map(id=>makeNode(id)),usb:{image:'',verified:false,ready:false},switches:{wan:true,dell:true,cisco:true,dellAlert:true,vlans:range(48).map(i=>i<=5?4:1),sr:[],laptop:true,ics:true,admin:true,console:false},offline:false,slurm:{name:'asc',partition:'compute',ids:[],configured:false,ctld:false,seq:1001,jobs:[]},journal:[],test:null};
}
let state=makeState();
const log=(msg,n=current())=>{state.journal.unshift({t:atTime(),msg,node:n?.name||'集群'});state.journal=state.journal.slice(0,200)};
const pairFor=(sw,port)=>state.nodes.flatMap(n=>Object.entries(n.wires).map(([jack,wire])=>({n,jack,wire}))).find(x=>x.wire.sw===sw&&x.wire.port===port);
const vlanFor=wire=>wire?.sw==='dell'?state.switches.vlans[wire.port-1]:wire?.sw==='cisco'?(wire.port<=24?137:138):0;
const srAt=port=>state.switches.sr.includes(port);
const vlanMatch=(n,key)=>vlanFor(n.wires[netJack[key]])===subnet[key];
const plugged=(n,jack)=>{
  const w=n.wires[jack];if(!w||!state.switches[w.sw])return false;
  return optJack(jack)?!!(n.parts.nic&&n.sfp[slotIdx(jack)]&&srAt(w.port)):true;
};
const carrier=(n,key)=>plugged(n,netJack[key])&&vlanMatch(n,key)&&(key==='oob'?powered(n):n.on);
const validIP=(ip,key)=>{
  const prefix='192.168.'+subnet[key]+'.',end=String(ip).slice(prefix.length);
  return String(ip).startsWith(prefix)&&/^[1-9]\d{0,2}$/.test(end)&&+end<255&&(+end!==1||key==='fast');
};
const ipOnline=(n,key)=>!n.adminDown?.[key]&&carrier(n,key)&&validIP(n[key],key)&&(key==='oob'?state.switches.admin:!!linux(n));
const bmcOnline=n=>ipOnline(n,'oob')&&n.bmc;
const online=n=>ipOnline(n,'mg')&&ipOnline(n,'fast');
const internet=n=>ipOnline(n,'mg')&&state.switches.laptop&&state.switches.ics&&state.switches.wan!==false&&n.gw===gateway&&!!n.dns;
const packagesAvailable=n=>!!linux(n)&&(internet(n)||state.offline);
const initialized=n=>!!linux(n)&&['time','ssh','hosts','tools','mpi'].every(k=>n.flags[k])&&n.sshd;
const uniform=n=>n.uid===head().uid&&n.user===head().user;
function addressError(n,key,ip){
  if(!validIP(ip,key))return netLabel[key]+'需要 192.168.'+subnet[key]+'.0/24 中的可用地址，避开网关、网络地址和广播地址。';
  const conflict=state.nodes.find(x=>x.id!==n.id&&x[key]===ip);
  return conflict?'地址冲突，'+ip+' 已分配给 '+conflict.name+'。':'';
}
function linkError(n,key){
  let j=netJack[key],w=n.wires[j];
  if(!w)return nicName[j]+' 尚未接线。';
  if(!state.switches[w.sw])return swName[w.sw]+' 交换机未通电。';
  if(key==='fast'&&!plugged(n,j))return '检查两端 SR 模块、万兆网卡及跳线。';
  if(!vlanMatch(n,key))return swName[w.sw]+' P'+w.port+' 属于 VLAN '+vlanFor(w)+'，本实验的'+netLabel[key]+'使用 VLAN '+subnet[key]+'。';
  if(key==='oob'&&!powered(n))return 'IMM2 需要至少一路交流待机供电。';
  if(key!=='oob'&&!linux(n))return '请启动已安装的操作系统。';
  if(key==='oob'&&!state.switches.admin)return '带外管理工作站未接入 Cisco P48。';
  return !n[key]?'未分配'+netLabel[key]+' IP。':'';
}
function assignWire(n,jack,sw,port,cable,modules=false){
  if(!allJacks.includes(jack)||!['dell','cisco'].includes(sw)||!Number.isInteger(port)||port<1||port>48)return '端口不存在。';
  if(switchFor(jack)!==sw)return '接口类型不匹配。SFP+ 接 Dell 光口，RJ45 接 Cisco 电口。';
  if(cable&&cable!==(optJack(jack)?'optic':'cat'))return optJack(jack)?'请选择 LC 双芯光纤。':'RJ45 端口需要 Cat 6 网线。';
  if(sw==='cisco'&&(port===24||port===48))return '此端口为管理笔记本或带外工作站保留。';
  if(n.wires[jack])return nicName[jack]+' 已接线，请先拔下原有线缆。';
  let used=pairFor(sw,port);
  if(used)return swName[sw]+' P'+port+' 已连接 '+used.n.name+'，请选择空闲端口。';
  if(optJack(jack)){
    if(!n.parts.nic)return '请先装回万兆网卡。';
    if(modules){
      n.sfp[slotIdx(jack)]=true;
      if(!srAt(port))state.switches.sr.push(port);
    }
    if(!n.sfp[slotIdx(jack)]||!srAt(port))return '两端都需要 10G-SR 光模块。';
  }
  n.wires[jack]={sw,port};
  eventMsg(n,nicName[jack]+' 已接入 '+swName[sw]+' P'+port);
  return '';
}
function preferredPort(n,key){
  const j=netJack[key],sw=switchFor(j);
  const ports=key==='oob'?range(23,25):key==='mg'?range(23):range(48).sort((a,b)=>(state.switches.vlans[a-1]!==4)-(state.switches.vlans[b-1]!==4));
  let want=key==='oob'?24+n.id:key==='mg'?n.id:([0,1,3,5,2,4][n.id]||n.id);
  return [want,...ports].find(p=>ports.includes(p)&&!pairFor(sw,p))||0;
}
function autoWire(n,keys=['mg','fast','oob']){
  for(const key of keys){
    const j=netJack[key];if(n.wires[j])continue;
    const p=preferredPort(n,key);if(!p)return '没有空闲端口。';
    const error=assignWire(n,j,switchFor(j),p,'',true);if(error)return error;
  }
  return '';
}
function applyNetwork(n,mg,fast,gw,dns){
  if(!linux(n))return '请先进入 Linux。';
  const e=addressError(n,'mg',mg)||addressError(n,'fast',fast);
  if(e)return e;
  if(gw&&gw!==gateway)return '交接环境的默认网关应为 '+gateway+'。也可以留空，使用离线软件源。';
  if(dns&&(!/^(\d{1,3}\.){3}\d{1,3}$/.test(dns)||dns.split('.').some(x=>+x>255||String(+x)!==x)||dns==='0.0.0.0'))return 'DNS 需填写有效的 IPv4 地址。';
  if(n.mg&&n.mg!==mg)n.conf=false;
  if(n.mg!==mg||n.fast!==fast)n.flags.hosts=false;
  Object.assign(n,{mg,fast,gw,dns});return '';
}
function netplan(n,mg=n.mg||plan(n,'mg'),fast=n.fast||plan(n,'fast'),gw=n.mg?n.gw:gateway,dns=n.mg?n.dns:gateway){
  return `network:
  version: 2
  ethernets:
    eno4:
      dhcp4: false
      addresses: [${mg}/24]${gw?'\n      routes:\n        - to: default\n          via: '+gw:''}${dns?'\n      nameservers:\n        addresses: ['+dns+']':''}
    enp17s0f0:
      dhcp4: false
      addresses: [${fast}/24]`;
}
function resetOS(n){
  promptDrafts.delete(n);
  delete n.disk;delete n.remoteId;delete n.work;delete n.savedNet;delete n.netTry;delete n.loadedKey;delete n.loadedConf;delete n.adminDown;
  Object.assign(n,{mg:'',fast:'',gw:'',dns:'',os:'',sshd:false,flags:makeNode(n.id).flags,packages:false,munge:false,daemon:false,conf:false,drain:false,shell:[]});
  if(n.id===1){state.slurm.ctld=false;delete state.slurm.loadedConf}
}
function setInitialized(n){
  Object.assign(n.flags,{hosts:true,time:true,ssh:true,tools:true,mpi:true});n.sshd=true;
}
function demoNode(n,full=true){
  Object.assign(n,{checked:true,cover:true,ac:[true,true],on:true,os:systems[0],boot:'linux',raidMode:'1',mg:plan(n,'mg'),fast:plan(n,'fast'),gw:gateway,dns:gateway});
  autoWire(n,full?['mg','fast','oob']:['mg','fast']);
  if(n.wires.fiber)state.switches.vlans[n.wires.fiber.port-1]=4;
  setInitialized(n);
  if(full){n.oob=plan(n,'oob');n.bmc=true;n.bmcUser='labadmin'}
}
function scenario(type){
  state=makeState();
  if(type!=='new'){
    state.usb={image:systems[0],verified:true,ready:true};
    demoNode(head(),type==='ready');demoNode(state.nodes[1],type==='ready');
    Object.assign(head(),{display:true,mouse:true,keyboard:true,serial:true});
    if(type==='ready'){
      state.nodes[2].fault=false;demoNode(state.nodes[2]);
      for(const n of state.nodes)Object.assign(n,{packages:true,munge:true,conf:true,daemon:true});
      Object.assign(state.slurm,{ids:[1,2,3],configured:true,ctld:true});
    }
  }
  log(({new:'新建三节点实验',handover:'载入双机交接现场，第三台待排障',ready:'已载入三节点 Slurm 练习环境'})[type]);
}
function initError(n){
  if(!linux(n))return n.name+' 没有进入已安装的操作系统。';
  if(!online(n))return n.name+' 的管理网或计算网不通。';
  if(!uniform(n))return n.name+' 的登录用户或 UID 与控制节点不一致。';
  if(!packagesAvailable(n))return '检查 '+n.name+' 的网关、DNS 和 ICS，或选用离线软件源。';
  return '';
}
function mpiError(nodes){
  if(nodes.length<2)return '至少需要两台 Linux 节点。';
  const src=nodes[0];
  for(const n of nodes){
    if(!ipOnline(n,'fast'))return n.name+' 计算网不通。'+linkError(n,'fast');
    if(n.user!==src.user||n.uid!==src.uid)return '用户不一致，SSH 默认使用本地用户名 '+src.user+'，目标为 '+n.user+'。请先统一用户和 UID。';
    if(!n.sshd||!n.flags.ssh)return n.name+' 尚未完成 SSH 互信。';
    if(!n.flags.mpi)return n.name+' 未安装 OpenMPI。';
  }
  return '';
}
function controllerLive(){return state.slurm.ctld&&state.slurm.configured&&head().conf&&head().munge&&head().packages&&ipOnline(head(),'mg')&&head().flags.time}
function nodeRegistered(n){return controllerLive()&&state.slurm.ids.includes(n.id)&&n.conf&&n.daemon&&n.munge&&n.packages&&n.flags.time&&uniform(n)&&ipOnline(n,'mg')&&clientCompatible(n)}
function runningOn(n){return state.slurm.jobs.find(j=>j.status==='RUNNING'&&j.nodes.includes(n.id))}
function schedStatus(n){
  if(!state.slurm.ids.includes(n.id))return '未加入';
  if(!nodeRegistered(n))return 'DOWN';
  if(runningOn(n))return n.drain?'DRAINING':'ALLOCATED';
  return n.drain?'DRAIN':'IDLE';
}
function watts(n){return !powered(n)?0:!n.on?9:Math.round(94+dimms(n)*3+disks(n)*6+fans(n)*2+(runningOn(n)?139:0))}
function statusText(n){return n.fault?'RAID 告警':linux(n)?'已开机':n.on?'已上电':powered(n)?'待机':'已关机'}
function jobReady(n,type,fabric='fast'){return nodeRegistered(n)&&!n.drain&&(type==='hostname'||(ipOnline(n,fabric)&&n.flags.mpi))}
function enqueue(type,count,tasks,extras={}){
  if(!controllerLive())return '控制器不可用。请先部署并启动 slurmctld。';
  if(!['hostname','mpi','hpl','hpcg'].includes(type))return '请选择已提供的练习脚本。';
  const nodes=state.nodes.filter(n=>state.slurm.ids.includes(n.id));
  if(!Number.isInteger(count)||count<1||count>nodes.length)return '节点数超出分区范围。';
  if(!Number.isInteger(tasks)||tasks<count||tasks>count*24)return '总任务数需在 '+count+' 到 '+(count*24)+' 之间。';
  if(isBench(type)&&!extras.params)extras.params=initialRun(type,count,tasks);
  const job={id:state.slurm.seq++,type,count,tasks,status:'PENDING',time:Date.now(),start:0,duration:({hostname:6500,mpi:9800,hpl:17000,hpcg:21000})[type],nodes:[],result:'',...extras};
  state.slurm.jobs.unshift(job);
  state.slurm.jobs=state.slurm.jobs.filter((j,i)=>i<60||['RUNNING','PENDING'].includes(j.status));
  tickJobs();return '';
}
function tickJobs(t=Date.now()){
  let changed=false;
  for(const j of state.slurm.jobs.slice().reverse()){
    if(j.status==='RUNNING'){
      let hosts=j.nodes.map(nodeBy);
      if(hosts.some(n=>!n||!nodeRegistered(n)||(j.type!=='hostname'&&(!ipOnline(n,j.params?.fabric||'fast')||!n.flags.mpi)))){
        j.status='FAILED';j.result='节点或必要链路离线，作业已中止。';changed=true;
      }else if(t-j.start>=j.duration){
        j.status='COMPLETED';changed=true;j.end=j.start+j.duration;
        let ranks=range(j.tasks,0).map(i=>hosts[i%hosts.length].name);
        j.result=j.type==='hostname'?shellJobOutput(j,hosts):j.type==='mpi'?ranks.map((h,i)=>'rank '+i+'/'+j.tasks+' @ '+h).join('\n'):benchComplete(j,hosts);
      }
      if(j.status!=='RUNNING'){
        if(!j.interactive&&j.owner&&typeof writeDisk==='function'){let user=nodeBy(j.owner);if(user)writeDisk(user,j.outputPath||'/home/'+user.user+'/slurm-'+j.id+'.out',j.result+'\n')}
        log('作业 #'+j.id+' · '+j.status,head());
      }
    }
    if(j.status==='PENDING'){
      const candidates=state.nodes.filter(n=>jobReady(n,j.type,j.params?.fabric)&&!runningOn(n));
      if(candidates.length>=j.count){
        j.nodes=candidates.slice(0,j.count).map(n=>n.id);j.start=t;j.status='RUNNING';changed=true;
        log('作业 #'+j.id+' 已分配 '+j.nodes.map(id=>nodeBy(id).name).join(', '),head());
      }
    }
  }
  return changed;
}
function jobReason(j){
  if(!controllerLive())return '控制器离线';
  if(state.nodes.filter(n=>jobReady(n,j.type,j.params?.fabric)).length<j.count)return '可用节点或必要网络不足';
  return '等待空闲节点';
}
function progress(n){
  return [
    n.checked&&!hardwareError(n),
    n.cover&&powered(n),
    (state.usb.ready&&(n.usb||n.os))||n.virtualISO||n.os,
    n.os&&volumeOK(n),
    ['mg','fast'].every(k=>plugged(n,netJack[k])&&vlanMatch(n,k)),
    online(n),
    initialized(n)&&uniform(n),
    bmcOnline(n),
    nodeRegistered(n),
    state.slurm.jobs.some(j=>j.status==='COMPLETED'&&j.nodes.includes(n.id))
  ].map(Boolean)
}
