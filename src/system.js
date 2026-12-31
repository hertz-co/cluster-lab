// Linux training environment, small command vocabulary and link diagnostics.
const setupRows=[
  ['hosts','主机名解析','按已分配地址同步 /etc/hosts，并添加计算网别名。'],
  ['time','时钟同步','启用 chrony 并模拟校时，防止认证时间偏差。'],
  ['ssh','SSH 互信','启动 OpenSSH，核对主机指纹并分发训练公钥。'],
  ['tools','工具链','安装 GCC、G++、Make、iperf3、ethtool 与 OpenBLAS。'],
  ['mpi','MPI 运行库','安装 OpenMPI 和开发头文件，保持各节点版本一致。']
];
const hostsFile=()=>['127.0.0.1 localhost',...state.nodes.flatMap(n=>[n.mg?n.mg+' '+n.name:'',n.fast?n.fast+' '+n.name+'-fast':'']).filter(Boolean)].join('\n');
function initDialog(n){
  if(!linux(n))return dialog('环境初始化',note('请先在 '+n.name+' 上安装并启动 Linux。','warn','info'),act('close','返回')+act('startKVM','查看控制台','primary'));
  let ready=online(n);
  dialog('初始化 Linux 环境',`<div class="spread"><h3>${safe(n.name)} · ${safe(n.os)}</h3>${pickStatus(ready,'双网连通','检查网络')}</div>
    <div class="formGrid">${field('集群用户','initUser',head().os?head().user:n.user,'maxlength="20"')+field('统一 UID / GID','initUid',head().os?head().uid:n.uid,'type="number" min="1000" max="60000"')}</div>
    <div class="setupList">${setupRows.map(([key,title,desc])=>`<label><input type="checkbox" id="init-${key}" checked><span><b>${title}</b><small>${desc}</small></span>${pickStatus(n.flags[key],'已完成','未设置')}</label>`).join('')}</div>
    <div class="formGrid">${pick('应用范围','initScope',[['one',n.name],['online','全部双网在线节点']], 'one')+pick('软件源','initSource',[['ics','管理网 · Windows ICS'],['offline','本地离线软件源']],state.offline?'offline':'ics')}</div>
    ${note('同一用户和身份编号用于 SSH、共享文件及调度。本练习采用模拟密钥，不读取真实凭据。')}
    <details><summary>查看初始化配置示例</summary>${codeBox(hostsFile(),'/etc/hosts')+codeBox('sudo apt update\nsudo apt install build-essential openssh-server chrony iperf3 ethtool \\\n  openmpi-bin libopenmpi-dev libopenblas-dev\nsudo systemctl enable --now ssh chrony\nchronyc tracking\nmpirun --version','软件包与服务示意',true)}</details>`,
    act('shellBook:ssh','手动部署命令','','book')+act('toShell:base','进入终端','primary','terminal')+act('applyEnv','批量模拟配置','','check'),'large');
}
function applyEnv(n){
  const user=txt('initUser'),uid=+txt('initUid'),group=txt('initScope')==='one'?[n]:state.nodes.filter(online);
  const keys=setupRows.filter(([k])=>$('#init-'+k).checked).map(x=>x[0]),offline=txt('initSource')==='offline';
  if(!group.length||!group.includes(n))return fail('请先配置当前节点的管理网和计算网。');
  if(!validUser(user)||!Number.isInteger(uid)||uid<1000||uid>60000)return fail('请输入有效的普通用户名和 1000 至 60000 的整数 UID。');
  if(group.some(x=>!online(x)))return fail('双网尚未连通。请先配置网络。');
  if(group.some(x=>!internet(x))&&!offline&&keys.some(k=>k!=='hosts'))return fail('软件源不可达。检查网关、ICS 和 DNS，或选择本地离线源。');
  if(group.some(x=>runningOn(x)&&(x.user!==user||x.uid!==uid)))return fail('变更身份前请等待运行中的作业结束。');
  let msg='已更新 '+group.length+' 台节点的用户和环境';
  commit(msg,()=>{
    state.offline=offline;
    for(let x of group){
      if(x.user!==user||x.uid!==uid){x.flags.ssh=false;x.munge=false}
      Object.assign(x,{user,uid});
      keys.forEach(k=>x.flags[k]=true);if(keys.includes('ssh'))x.sshd=true;
      eventMsg(x,'初始化 '+keys.join(' · '));
    }
  });
  const others=state.nodes.filter(x=>x!==n&&online(x));
  dialog('环境检查',group.map(x=>kv(x.name+' · '+x.user+' / '+x.uid,pickStatus(initialized(x)&&uniform(x),'就绪','待补全'))).join('')+
    (!uniform(n)?note('当前账号与控制节点不一致。使用控制节点的用户名及 UID 重新初始化。','warn','alert'):note(others.length?'可以进行 SSH、带宽和 MPI 检查。':'再准备一台节点即可进行双机通信测试。')),
    act('view:hardware','装机向导')+act('view:bmc','带外管理','','bmc')+act('benchmark','通信测试','primary','chart'));
}
function benchDialog(n){
  const peers=state.nodes.filter(x=>x!==n);
  dialog('网络与 MPI 验证',`<div class="formGrid">${pick('源节点','benchSrc',state.nodes.map(x=>[x.id,x.name]),n.id)+pick('目标节点','benchDst',state.nodes.map(x=>[x.id,x.name]),(peers.find(online)||peers[0]).id)+pick('iperf3 并行流','streams',[[1,'1 · 单流'],[4,'4 · 多流'],[8,'8 · 多流']],4)+pick('MPI 总进程数','ranks',[[2,'2'],[4,'4'],[8,'8'],[24,'24']],2)}</div>
    <div id="benchResult">${note('将按顺序检查管理网、计算网、SSH 用户和 MPI 运行库。吞吐量、延迟和功耗均为教学模拟值。')}</div>
    <details><summary>为什么 MPI 启动会卡住？</summary><p>无调度器时，Open MPI 常借助 SSH 拉起远端进程。缺少同名用户、未确认主机指纹或公钥不匹配都会导致交互等待。先在两个方向验证非交互 SSH，再检查计算网和运行库。</p></details>`,act('close','关闭')+act('runBench','运行测试','primary','play'),'large');
}
function runBench(){
  const a=nodeBy(txt('benchSrc')),b=nodeBy(txt('benchDst')),streams=+txt('streams'),ranks=+txt('ranks');
  if(a===b)return fail('请选择不同的两台服务器。');
  const err=mpiError([a,b]),mg=[a,b].every(x=>ipOnline(x,'mg')),fast=[a,b].every(x=>ipOnline(x,'fast')),tool=[a,b].every(x=>x.flags.tools);
  let rate=fast&&tool?({1:7.82,4:9.19,8:9.34})[streams]:0;
  const result=kv('管理网 · ping',pickStatus(mg,'0.32 ms','不通'))+kv('万兆网 · ping',pickStatus(fast,'0.09 ms','不通'))+
    kv('iperf3 · '+streams+' 流',rate?rate+' Gbit/s':!fast?'计算网不通':'缺少工具链')+
    kv('mpirun · '+ranks+' 进程',pickStatus(!err,'通过','未通过'));
  const cmds=`# ${b.name}\niperf3 -s\n# ${a.name}\niperf3 -c ${b.fast||plan(b,'fast')} -P ${streams}\nmpirun -np ${ranks} -H ${a.fast||plan(a,'fast')}:${ranks/2},${b.fast||plan(b,'fast')}:${ranks/2} --mca btl_tcp_if_include 192.168.4.0/24 hostname`;
  let passed=!!rate&&!err&&mg;
  $('#modalError').innerHTML='';
  $('#benchResult').innerHTML=result+note(err||(!mg?'检查管理网。':!tool?'安装两端工具链。':'双机通信通过。hostname 只验证进程启动与分布，消息传递还需用 MPI 程序验证。'),passed?'good':'warn',passed?'circlecheck':'alert')+codeBox(cmds+(!err?'\n\n'+list(ranks,i=>i<ranks/2?a.name:b.name).join('\n'):''),'模拟测试 · 非实测',true);
  state.test={time:atTime(),pair:[a.name,b.name],mg,fast,rate,streams,ranks,passed,error:err};log('双机通信检查 · '+a.name+' / '+b.name+' · '+(passed?'通过':'未通过'),a);save();
}
const commandGroups=[
  ['主机与硬件',['hostname','whoami','lscpu','numactl -H','free -h','lsblk','lspci','dmesg -T','ipmitool sensor']],
  ['网络诊断',['ip -br addr','ip route','ip link','ethtool eno4','ethtool enp17s0f0','ethtool -m enp17s0f0','ping -c 3 192.168.4.12','ping 192.168.137.1','cat /etc/hosts','ss -lnt','screen /dev/ttyUSB0 115200']],
  ['双机测试',['ssh asc@192.168.137.12 hostname','iperf3 -s','iperf3 -c 192.168.4.12 -P 4','mpirun --version','mpirun -np 2 -H node001,node002 hostname','chronyc tracking','g++ --version']],
  ['Slurm 调度',['slurmd -C','systemctl status munge','scontrol ping','sinfo','srun -N 2 -n 2 hostname','sbatch demo.sh','squeue','sacct','cat /etc/slurm/slurm.conf']],
  ['会话',['help','clear','exit']]
];
const commandList=commandGroups.flatMap(x=>x[1]);
function cmdDialog(n){
  dialog('终端命令速查',`<p class="muted">命令仅在模拟终端解析。进入 Linux 后，点击任一示例可填入命令行，再按 Enter 执行。</p><br>${commandGroups.map(([t,commands])=>section(t,'<div class="cmds">'+commands.map(c=>act('fillCmd:'+commandList.indexOf(c),safe(c),'tiny','','',!$('#cmdline'))).join('')+'</div>')).join('')}`,act('close','关闭'),'large');
}
function shellHost(n){return n.remoteId?nodeBy(n.remoteId)||n:n}
function promptText(n){return getPrompt(n)}
function terminalScreen(n){
  const host=shellHost(n);
  if(editSession(n))return editorMarkup(n);
  return `<div class="termTop">${icon('terminal',16)}${n.remoteId?'SSH · '+host.name:'tty1 · '+n.name} · Bash 离线环境 ${ib('shellBook','help','命令手册')}</div>${netBanner(host)}
    <div class="termOut" data-act="focusLine"><p class="quiet">${safe(n.os)} · ${n.name} tty1<br>输入 help 查看命令。Tab 补全，↑ ↓ 历史，Ctrl+L 清屏。</p>
    ${n.shell.map(x=>`<p><span class="prompt">${safe(x.prompt)}</span> ${safe(x.cmd)}</p><pre class="${x.code?'cmdError':''}">${safe(x.output)}</pre>`).join('')}</div>
    <form class="termLine" id="shellForm" autocomplete="off"><span class="prompt">${safe(promptText(host))}</span>
    <input id="cmdline" aria-label="离线 Linux 命令行" spellcheck="false" maxlength="8192" autocomplete="off" autocapitalize="off" ${!hasKeyboard(n)?'disabled placeholder="未接键盘"':''}>
    ${act('runCmd','执行','tiny','','',!hasKeyboard(n))}</form>`;
}
function rememberPrompt(el){
  // The selected node may already have changed while the previous DOM is still visible.
  if(el?.line)Object.assign(el.line,{value:el.value,start:el.selectionStart,end:el.selectionEnd});
}
function mountPrompt(n,el){
  const host=shellHost(n);
  let line=promptDrafts.get(n);
  if(line?.host!==host){
    line={host,index:0,scratch:'',value:'',start:0,end:0};promptDrafts.set(n,line);
  }
  el.line=line;el.value=line.value;el.setSelectionRange(line.start,line.end);
  el.oninput=()=>{line.index=0;line.scratch=''};
}
function setPrompt(n,value=''){
  const line={host:shellHost(n),index:0,scratch:'',value,start:value.length,end:value.length};
  const el=$('#cmdline');
  promptDrafts.set(n,line);
  if(el&&n===current())mountPrompt(n,el);
}
function historyMove(n,d){
  const el=$('#cmdline');if(!el?.line)return;
  const line=el.line;
  if(!line.index)line.scratch=el.value;
  line.index=bound(line.index+d,0,n.shell.length);
  el.value=line.index?n.shell[n.shell.length-line.index].cmd:line.scratch;
  el.focus();el.setSelectionRange(el.value.length,el.value.length);
}
function completeCmd(el){shellComplete(el)}
function resolveTarget(src,str){return unwrapHost(src,str)}
function runSimCmd(local,src,cmd){
  const c=cmd.replace(/^sudo\s+/,'').replace(/\s+/g,' ').trim(),w=c.split(' '),arg=w.at(-1);
  const ifList=()=>['eno1','eno2','eno3','eno4','fiber','fiber2'].map(j=>{
    let key=j==='eno4'?'mg':j==='fiber'?'fast':'',ip=key?src[key]:'';
    return nicName[j].padEnd(16)+(plugged(src,j)&&!src.adminDown?.[key]?'UP':'DOWN').padEnd(12)+(ip?ip+'/24':'');
  }).join('\n');
  if(c==='help')return commandGroups.map(([name,cmds])=>name+'\n  '+cmds.join('  ·  ')).join('\n')+'\n点击右上角问号，可填入练习命令。';
  if(c==='exit'){if(local.remoteId){local.remoteId=null;return 'Connection closed.'}return '这是本地模拟终端。可切换工作区或关机。'}
  if(c==='hostname')return src.name;
  if(c==='whoami')return src.user;
  if(c==='id')return 'uid='+src.uid+'('+src.user+') gid='+src.uid+'('+src.user+')';
  if(c==='lscpu'||c==='numactl -H'||c==='numactl --hardware')return `Architecture:       x86_64
CPU(s):             ${threads(src)}
Thread(s) per core:  2
Core(s) per socket: 6
Socket(s):          ${cpus(src)}
NUMA node(s):       2
NUMA node0 CPU(s):  0-5,12-17
NUMA node1 CPU(s):  6-11,18-23`;
  if(c==='free -h')return 'Mem:   '+memory(src)+' GiB   used: 3.2 GiB  (sim)';
  if(c.startsWith('lsblk'))return `NAME   TYPE  SIZE  MOUNTPOINT
sda    disk  ${driveSize(src)} GB
├─sda1 part  1 GB  /boot/efi
└─sda2 part  ${driveSize(src)-1} GB  ${src.layout==='lvm'?'LVM\n  └─vg-root lvm   /':'/'}${src.usb?'\nsdb    disk  16 GB':''}`;
  if(c.startsWith('lspci'))return 'RAID bus controller: ServeRAID SAS\nEthernet: 4-port GbE\n11:00.0 Ethernet: 10 Gigabit SFP+\n11:00.1 Ethernet: 10 Gigabit SFP+';
  if(c.startsWith('dmesg'))return '[UEFI] system boot\n[megaraid_sas] VD0 RAID '+src.raidMode+' online\n'+ifList();
  if(c.startsWith('ipmitool'))return 'CPU 1 Temp | '+sensors(src).cpu+' C\nFan 1 | '+sensors(src).fan+' RPM\nPower | '+watts(src)+' W\nIMM2: '+(src.oob||'unconfigured');
  if(['ip a','ip addr','ip -br addr','ip -br a','ip link','ip -br link','ip address'].includes(c))return 'lo              UNKNOWN     127.0.0.1/8\n'+ifList();
  if(c==='ip route'||c==='ip r')return [src.gw?'default via '+src.gw+' dev eno4':'',src.mg?'192.168.137.0/24 dev eno4 src '+src.mg:'',src.fast?'192.168.4.0/24 dev enp17s0f0 src '+src.fast:''].filter(Boolean).join('\n')||'没有已配置的路由。';
  if(c==='cat /etc/hosts')return src.flags.hosts?hostsFile():'127.0.0.1 localhost';
  if(c==='netplan get'||c==='cat /etc/netplan/60-cluster.yaml')return src.mg?netplan(src):'未配置，打开 IP 地址面板设置。';
  if(c.startsWith('ss '))return [src.sshd?'LISTEN 0.0.0.0:22 sshd':'',src.flags.iperf?'LISTEN 0.0.0.0:5201 iperf3':'',src===head()&&controllerLive()?'LISTEN 0.0.0.0:6817 slurmctld':'',nodeRegistered(src)?'LISTEN 0.0.0.0:6818 slurmd':''].filter(Boolean).join('\n')||'未监听练习端口。';
  if(c.startsWith('ethtool ')){
    const j=allJacks.find(j=>nicName[j]===arg);if(!j||j==='imm')return 'No such device';
    if(w.includes('-m'))return optJack(j)&&src.sfp[slotIdx(j)]?'SFP+ · 10GBASE-SR · 850nm':'No compatible transceiver';
    return 'Settings for '+arg+':\nSpeed: '+(plugged(src,j)?optJack(j)?'10000Mb/s':'1000Mb/s':'Unknown')+'\nLink detected: '+(plugged(src,j)?'yes':'no');
  }
  if(w[0]==='ping'){
    const {ok,k}=resolveTarget(src,arg);let reply=ok;
    if(arg===gateway)reply=ipOnline(src,'mg')&&state.switches.laptop;
    if(['baidu.com','www.baidu.com','archive.ubuntu.com'].includes(arg))reply=internet(src);
    if(!reply)return 'Destination Host Unreachable · 检查名称解析、布线、VLAN 和 IP。';
    const count=bound(parseInt(w[w.indexOf('-c')+1])||3,1,6);
    return range(count).map(i=>'64 bytes from '+arg+': icmp_seq='+i+' time='+(k==='fast'?'0.091':arg.endsWith('.com')?'19.8':'0.323')+' ms').join('\n')+'\n0% packet loss · sim';
  }
  if(w[0]==='ssh'){
    let [user,host]=w[1]?.includes('@')?w[1].split('@'):[src.user,w[1]];
    if(!host)return '用法 · ssh [用户@]节点 [hostname]';
    const {ok,target}=resolveTarget(src,host);
    if(!ok)return 'No route to host · 检查网络或 /etc/hosts。';
    if(!target.sshd)return 'Connection refused · 目标 SSH 服务未启动。';
    if(user!==target.user||!src.flags.ssh||!target.flags.ssh)return 'Permission denied (publickey) · 核对用户名及 SSH 互信。';
    if(w[2]==='hostname')return target.name;
    if(w.length>2)return '仅支持 SSH 会话与 hostname 示例。';
    local.remoteId=target.id;return 'Connected to '+target.name+'. 输入 exit 返回。';
  }
  if(w[0]==='iperf3'){
    if(!src.flags.tools)return '请先安装工具链。';
    if(w.includes('-s')){src.flags.iperf=true;return 'Server listening on 5201 (模拟后台运行)，使用 iperf3 stop 结束。'}
    if(arg==='stop'){src.flags.iperf=false;return 'Stopped.'}
    if(w.includes('-c')){
      const {ok,k,target}=resolveTarget(src,w[w.indexOf('-c')+1]);
      if(!ok)return 'No route to host';if(!target.flags.iperf)return 'Connection refused · 请先在对端执行 iperf3 -s';
      const streams=+w[w.indexOf('-P')+1]||1;
      return '[SUM]  0.00–10.00 sec   '+(k==='mg'?.94:streams>=8?9.34:streams>=4?9.19:7.82)+' Gbits/sec   (模拟)';
    }
  }
  if(['mpirun','mpiexec'].includes(w[0])){
    if(!src.flags.mpi)return '请先安装 OpenMPI。';
    if(w.includes('--version'))return 'Open MPI · 4.1.x（教学环境）';
    const ix=Math.max(w.indexOf('-H'),w.indexOf('--host'));
    if(ix<0)return '练习用法 · mpirun -np 2 -H node001,node002 hostname';
    let group=(w[ix+1]||'').split(',').map(h=>resolveTarget(src,h.split(':')[0]).target);
    if(group.some(x=>!x))return 'Host resolution failed · 检查 /etc/hosts 或计算网 IP。';
    let fail=mpiError([...new Set([src,...group])]);if(fail)return fail;
    const count=bound(parseInt(w[Math.max(w.indexOf('-np'),w.indexOf('-n'))+1])||group.length,1,96);
    return list(count,i=>(arg==='hostname'?'':'rank '+i+' · ')+group[i%group.length].name).join('\n');
  }
  if(['g++','gcc','make'].includes(w[0]))return src.flags.tools?w[0]+' · available (sim)':'工具链尚未安装。';
  if(c==='chronyc tracking'||c==='timedatectl')return 'Time zone: '+(src.tz||'Asia/Shanghai')+'\nSystem clock synchronized: '+(src.flags.time?'yes':'no');
  if(w[0]==='screen'){
    if(!src.serial||!state.switches.dell)return '请连接 Dell Console 串口线并确认供电。';
    if(c!=='screen /dev/ttyUSB0 115200')return '无响应。本实验使用 screen /dev/ttyUSB0 115200';
    setTimeout(()=>serialDialog(src),50);return 'Connected · ttyUSB0 / 115200 8N1';
  }
  if(w[0]==='systemctl'&&w[1]==='status'){
    const services={ssh:src.sshd,sshd:src.sshd,munge:src.munge,chrony:src.flags.time,slurmd:src.daemon,slurmctld:src===head()&&state.slurm.ctld};
    const name=arg.replace(/\.service$/,'');
    return Object.hasOwn(services,name)?name+'.service\nActive: '+(services[name]?'active (running)':'inactive (dead)'):'Unit not found.';
  }
  if(w[0]==='apt'||w[0]==='apt-get'){
    if(!packagesAvailable(src))return '软件源不可达，请检查 ICS、DNS 或选择离线源。';
    if(w.includes('update'))return 'Reading package lists... Done (sim)';
    return '请通过“环境初始化”或 Slurm 面板安装配套软件包。';
  }
  if(/^(sinfo|squeue|scontrol|sacct|srun|sbatch|scancel|slurmd)\b/.test(c)||c==='cat /etc/slurm/slurm.conf')return slurmCmd(src,c);
  return '不支持此练习指令。输入 help 查看可用命令。';
}
document.addEventListener('submit',e=>{if(e.target.id==='shellForm'){e.preventDefault();submitCommand(current(),txt('cmdline'))}});
document.addEventListener('keydown',e=>{
  if(e.target.id!=='cmdline'||e.isComposing)return;
  if(e.key==='Enter'){e.preventDefault();submitCommand(current(),txt('cmdline'))}
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();historyMove(current(),e.key==='ArrowUp'?1:-1)}
  if(e.key==='Tab'&&!e.shiftKey&&e.target.value){e.preventDefault();completeCmd(e.target)}
  if(['F1','F12'].includes(e.key)){e.preventDefault();sendKey(current(),e.key)}
});
// Simulated IMM2 operations use AC standby and the dedicated management port.
function sensors(n){
  let work=!!runningOn(n),base=20+n.id%4;
  return {cpu:n.on?base+(work?43:16):null,fan:n.on?4100+n.id*20+(work?2600:0):0,inlet:base,watts:watts(n)};
}
function bmcProblem(n){
  if(!n.wires.imm)return '将专用 IMM2 电口接入带外网络。';
  if(!powered(n))return '请先接通至少一路电源，主机可以保持关机。';
  if(!vlanMatch(n,'oob'))return '专口接错 VLAN，请改接 Cisco 的 P25 至 P47。';
  if(!state.switches.cisco||!state.switches.admin)return '请检查 Cisco 供电及 P48 带外工作站连接。';
  if(!n.oob||!n.bmc)return '请设置独立地址并完成首次账号初始化。';
  return '';
}
function bmcSetup(n){
  const error=bmcProblem(n),p=n.wires.imm?.port||preferredPort(n,'oob');
  let onlineNow=bmcOnline(n);
  return card('IMM2 · 首次接入',`<div class="bmcDiagram"><div>${art('laptop')}<span>带外工作站</span><small>192.168.138.1</small></div><i class="${state.switches.admin?'ready':''}"></i><div>${art('cisco')}<span>Cisco P${p}</span><small>VLAN 138</small></div><i class="${n.wires.imm&&vlanMatch(n,'oob')?'ready':''}"></i><div>${art('rack')}<span>${n.name}</span><small>IMM2 · RJ45</small></div></div>
    ${!onlineNow?note(error,'warn','info'):note('通道在线。此处可更改模拟管理地址。','good','circlecheck')}
    ${kv('待机供电',powered(n)?pickStatus(true,'待机就绪'):act('psuSetup','接电','tiny','power'))+
    kv('专用网口',n.wires.imm?act('wireDetail:imm','Cisco P'+n.wires.imm.port+' · 接线详情','tiny','plug'):act('connectImm','接入 P'+p,'tiny','plug'))+
    kv('隔离的带外工作站',state.switches.admin?pickStatus(true,'已接入 P48'):act('gateway','连接工作站','tiny'))}
    <div class="formGrid">${field('IMM2 静态 IP · /24','bmcIp',n.oob||plan(n,'oob'))+field('带外管理员（模拟）','bmcUser',n.bmcUser||'labadmin','maxlength="20"')}</div>
    ${check('bmcChanged','模拟停用初始口令并配置专用管理员',n.bmc)}
    <div class="row">${act('bmcApply','保存并进入 IMM2','primary','bmc')+act('netTab:patch','手动布线','','cable')+act('gateway','工作站设置','','sliders')}</div>
    <p class="small muted">本实验用独立的带外 VLAN 和专用工作站演示隔离。无需填写真实密码。</p>`);
}
function metric(label,value,unit,symbol){
  return `<div class="metric"><small>${icon(symbol,17)}${label}</small><strong>${value} <small>${unit}</small></strong></div>`;
}
function instanceManagement(n){
  const g=liveGuest(n),up=vmUp(n),links=linksForVM(n),sketch=g?.mode==='base'?'Ubuntu 24.04 LTS':g?.mode==='usb'?'UEFI · 原版安装器':'UEFI · 手动装机盘';
  return card('',`<div id="vmBmc" class="spread"><div class="productInline">${art('rack')}<div><h3>${vmLabel(n)} · 本地虚拟机</h3><small>${up?sketch:'独立持久盘'} · ${n.oob}</small></div></div>${pill(vmStamp(n),up?'success':'')}</div>
    ${kv('带外接入','IMM2 · Cisco P'+n.wires.imm.port)+kv('虚拟管理口',links.mg?'VLAN '+links.mg:'未接线')+kv('虚拟计算口',links.fast?'VLAN '+links.fast:'未接线')+kv('已分配资源',up?'2 vCPU · '+g.ram+' MiB':'未运行')}
    <div class="row">${(up?act('oobVM:stop','请求虚拟机关机','dangerSoft','power','',g.state==='stopping'):act('oobVM:start','启动虚拟机','primary','power'))+act('oobVM:vga','打开 VGA 控制台',up?'primary':'','monitor','',!up)+act('vmMode:real','进入系统控制台','','terminal')}</div>
    ${note('带外通道由机架模拟。此页的电源与 KVM 操作会控制本地 QEMU 实例。来宾系统不需要 IP。远程管理与物理网卡均未向外部开放。')}`)+
    card('各节点虚拟机',`<div class="tableWrap"><table><thead><tr><th>节点</th><th>带外通道</th><th>虚拟机</th><th>控制台</th></tr></thead><tbody>${state.nodes.map(x=>`<tr><td>${act('select:'+x.id,vmLabel(x),'tiny ghost')}</td><td>${pickStatus(bmcOnline(x),'在线','离线')}</td><td>${vmStamp(x)}</td><td>${act('oobVM:vga:'+x.id,'VGA','tiny','monitor','',!bmcOnline(x)||!vmUp(x))}</td></tr>`).join('')}</tbody></table></div>`);
}
function bmcView(n){
  let ok=bmcOnline(n),s=sensors(n);
  let manage=`<div class="metrics">${metric('主机功耗',s.watts,'W','bolt')+metric('CPU 温度',s.cpu??'—','°C','temp')+metric('风扇转速',s.fan,'rpm','air')}</div>`+
    card('',`<div class="spread"><div class="productInline">${art('rack')}<div><h3>${n.name} · ${n.asset}</h3><small>${n.os||'未安装系统'} · ${n.locate?'定位灯点亮':'UID 关闭'}</small></div></div>${pill(statusText(n),n.on?'success':'')}</div>
    <div class="row">${act('remotePower',n.on?'远程关机':'远程开机',n.on?'dangerSoft':'primary','power')+act('remoteRestart','重启','','rotate','',!n.on)+act('identify',n.locate?'熄灭定位灯':'点亮定位灯','','pin')+act('remoteView','启动远程 KVM','','monitor')}</div>
    ${n.fault?note('存储告警，RAID 控制器未枚举磁盘。'+act('faultHelp','故障排查','tiny ghost'),'warn','alert'):''}`)+
    card('硬件传感器',kv('PSU 1 / PSU 2',n.ac.map((a,i)=>pill(n.parts['psu'+(i+1)]?a?'AC 正常':'无输入':'未安装',a?'success':'warn')).join(' '))+kv('风扇模组',fans(n)+' / 6 · 进风 '+s.inlet+' °C')+kv('存储',n.fault?'RAID 告警':disks(n)+' 块 SAS · '+(volumeOK(n)?'RAID '+n.raidMode:'未创建阵列'))+kv('处理器与内存',threads(n)+' 线程 · '+memory(n)+' GB')+'<p class="small muted">传感器显示教学估算值。提交作业后可观察负载与功耗的变化。</p>');
  const guest=ok&&vmToken&&ui.bmcTab==='guests';
  let body=guest?instanceManagement(n):!ok||ui.bmcTab==='setup'?bmcSetup(n):ui.bmcTab==='events'?card('硬件事件日志',n.events.length?n.events.map(e=>kv(e.t,safe(e.msg))).join(''):empty('暂无硬件事件','log')):manage;
  return `<div class="midScroll">${pTitle('带外管理',n.name+' · '+(n.oob||'尚未分配地址'),ok?tabs([['status',vmToken?'机架':'监控'],...(vmToken?[['guests','Ubuntu']]:[]),['events','事件'],['setup','设置']],ui.bmcTab,'bmcTab'):pill('未接入'))}
    ${body}${guest?'':card('集群带外状态',`<div class="tableWrap"><table><thead><tr><th>节点</th><th>专用 IP</th><th>通道</th><th>功耗</th><th>电源</th></tr></thead>
    <tbody>${state.nodes.map(x=>`<tr><td>${act('select:'+x.id,x.name,'tiny ghost')}</td><td class="mono">${x.oob||'—'}</td><td>${pickStatus(bmcOnline(x),'在线','离线')}</td><td>${bmcOnline(x)?watts(x)+' W':'—'}</td><td>${act('remotePower:'+x.id,x.on?'关机':'开机','tiny','power','',!bmcOnline(x))}</td></tr>`).join('')}</tbody></table></div>`)}</div>`;
}
function bmcPane(n){
  const ok=bmcOnline(n);
  if(ok&&vmToken&&ui.bmcTab==='guests')return paneTitle('带外控制','bmc')+`<div class="paneScroll panelBody"><h3>${vmLabel(n)}</h3>${kv('独立地址',n.oob)+kv('管理账号',n.bmcUser||'labadmin')+kv('主机状态',vmStamp(n))}
    <p>断开管理网和计算网后，仍可从独立带外通道进入 VGA。查看安装或引导画面、登录本地 TTY，手动恢复 Netplan 后再接线。</p>
    <div class="stack">${act('oobVM:vga','打开 VGA 控制台','primary wide','monitor','',!vmUp(n))+act('view:wire','检查管理网线','wide','network')+act('bmcTab:status','机架传感器模型','wide ghost','temp')}</div>
    ${note('断开 IMM2 或拔掉机架的模拟电源将使此入口离线。虚拟机会保留运行状态，仍可用本地系统控制台管理。')}</div>`;
  return paneTitle('远程管理','bmc')+`<div class="paneScroll panelBody"><div class="spread"><h3>IMM2</h3>${pickStatus(ok,'在线','离线')}</div>
    ${kv('管理员',n.bmcUser||(n.bmc?'labadmin':'尚未初始化'))+kv('独立地址',n.oob||'未设置')+kv('管理网口',n.wires.imm?'P'+n.wires.imm.port:'未连接')}
    <div class="stack">${act('remoteView','远程 KVM','primary wide','monitor','',!ok)+act('view:wire','查看网络布线','wide','network')}</div>
    ${section('虚拟光驱',`<p>${n.virtualISO?'已挂载 '+n.virtualISO:'通过 IMM2 挂载系统镜像，无需物理 U 盘。远程开机后按 F12 选择 Virtual CD/DVD。'}</p><div class="stack">${pick('镜像','virtualImage',systems,n.virtualISO||systems[0])+act('virtualCD',n.virtualISO?'弹出虚拟介质':'挂载镜像','','disk','',!ok)}</div>`)}
    ${note('主机关机后，只要仍有交流待机电源，IMM2 可以继续工作。远程控制与虚拟媒体在本练习中假设已授权。')}
    <div class="stack">${act('view:hardware','返回装机向导','ghost wide','checklist')}</div></div>`;
}
const systemActions={
  initialize(n){initDialog(n)},applyEnv(n){applyEnv(n)},benchmark(n){benchDialog(n)},runBench(){runBench()},
  cmdHelp(n){shellNotebook('base',false)},focusLine(){if(!window.getSelection().toString())$('#cmdline')?.focus()},
  fillCmd(n,id){closeDialog();if($('#cmdline')){setPrompt(n,commandList[+id]);$('#cmdline').focus()}},
  runCmd(n){submitCommand(n,txt('cmdline'))},
  connectImm(n){commit('已接入 IMM2 专用网',()=>autoWire(n,['oob']))},
  bmcApply(n){
    let ip=txt('bmcIp'),user=txt('bmcUser');
    if(!powered(n)||!n.wires.imm||!carrier(n,'oob')||!state.switches.admin)return fail(bmcProblem(n));
    const e=addressError(n,'oob',ip);if(e)return fail(e);
    if(!validUser(user))return fail('请输入普通管理员账号名称。');
    if(!$('#bmcChanged').checked)return fail('请先确认模拟替换初始口令。');
    commit('带外管理通道已启用',()=>{Object.assign(n,{oob:ip,bmcUser:user,bmc:true});ui.bmcTab=vmToken&&ui.real?'guests':'status';eventMsg(n,'IMM2 已配置，地址 '+ip)});
  },
  bmcTab(n,a){ui.bmcTab=a;render(true)},
  oobVM(n,op,id){
    const dest=id?nodeBy(id):n;
    if(!vmToken||!dest||!bmcOnline(dest))return fail('请先连接该节点的带外通道。');
    if(op==='stop')return confirmLab('请求关闭 '+vmLabel(dest),'将向正在运行的真实 Ubuntu 虚拟机发送 ACPI 关机信号。请先保存数据，等待作业结束。',()=>vmActions.vmStop(dest),'请求关机',true);
    if(op==='start'){go('console',{real:true});return promptVMStart(dest)}
    if(!vmUp(dest))return fail('请先启动该虚拟机。');
    state.selected=dest.id;save();ui.video??={};ui.video[dest.id]=true;
    go('console',{real:true});
  },
  remotePower(n,id){powerAction(id?nodeBy(id):n,false,true)},
  remoteRestart(n){powerAction(n,true,true)},
  remoteView(n){if(!bmcOnline(n))return fail('当前节点带外离线。');go('console',{real:false,remote:true})},
  virtualCD(n){
    if(!bmcOnline(n))return fail('请先接入带外管理。');
    if(n.installSource==='virtual'&&n.boot==='installing')return fail('请在安装结束后弹出介质。');
    const image=txt('virtualImage');commit(n.virtualISO?'已弹出远程镜像':'已挂载 '+image,()=>{n.virtualISO=n.virtualISO?'':image;eventMsg(n,'远程镜像 '+(n.virtualISO||'已弹出'))});
  }
};
