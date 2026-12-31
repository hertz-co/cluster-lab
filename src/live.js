// The static build never contacts localhost. Only our loopback server injects
// this ephemeral capability, and the browser must also match the exact origin.
const vmToken=location.hostname==='127.0.0.1'?document.querySelector('meta[name="clusterlab-serial"]')?.content:'';
const realAvailable=()=>!!vmToken;
const vmState={sessions:new Map(),nodes:[],signature:'',status:{},network:'',running:false,polling:false,timer:0,syncTimer:0,broken:'',pending:false};
const vmLabel=n=>num(n.id);
const guestListView=()=>!!vmToken&&(ui.real&&['console','slurm','wire'].includes(ui.view)||ui.view==='bmc'&&ui.bmcTab==='guests'&&bmcOnline(current()));
const liveGuest=n=>n&&vmState.nodes.find(x=>x.id===n.id);
const vmUp=n=>['running','booting','stopping'].includes(liveGuest(n)?.state);
const vmText={off:'已关机',booting:'正在启动',running:'运行中',stopping:'正在关机',failed:'启动失败'};
async function rpc(op,params={},timeout=6000){
  if(!vmToken)throw Error('请使用本地 Ubuntu 启动器。');
  const signal=new AbortController(),timer=setTimeout(()=>signal.abort(),timeout);
  try{
    const res=await fetch('/__lab',{method:'POST',headers:{'Content-Type':'application/json','X-Cluster-Lab':vmToken},body:JSON.stringify({op,...params}),cache:'no-store',signal:signal.signal});
    let body=await res.json();if(!res.ok)throw Error(body.error||'当前连接不可用。');return body;
  }finally{clearTimeout(timer)}
}
function linksForVM(n){
  return {id:n.id,mg:plugged(n,'eno4')?vlanFor(n.wires.eno4):0,fast:plugged(n,'fiber')?vlanFor(n.wires.fiber):0};
}
function virtualNetwork(){
  const s=state.switches;
  return {ports:state.nodes.map(linksForVM),wan:!!(s.cisco&&s.ics&&s.laptop&&s.wan!==false)};
}
async function syncVM(force=false){
  // A stale rack in another tab must not disconnect the current guests.
  if(!vmToken||!vmState.running||savePaused())return;
  let body=virtualNetwork(),sig=JSON.stringify(body);
  if(!force&&vmState.network===sig)return;
  vmState.network=sig;
  try{await rpc('network',body)}catch(e){vmState.network='';vmState.broken=e.message;throw e}
}
function scheduleVM(){
  if(!vmToken||!vmState.running)return;
  clearTimeout(vmState.syncTimer);vmState.syncTimer=setTimeout(()=>syncVM().catch(e=>toast(e.message,false)),80);
}
function sendBytes(id,bytes){
  if(!vmToken||!bytes.length)return;
  if(bytes.length>64000)return fail('请分段粘贴，每段小于 64 KB。');
  const s=vmState.sessions.get(id);
  if(!nodeBy(id)||!vmUp(nodeBy(id))||!s?.nonce)return fail('请先等待虚拟机串口就绪。');
  const nonce=s.nonce;
  // Serialize each guest independently. Abort the rest of a paste on failure.
  s.queue=s.queue.then(async()=>{
    for(let i=0;i<bytes.length;i+=8192){
      if(nonce!==s.nonce)return;
      const data=btoa(String.fromCharCode(...bytes.subarray(i,i+8192)));
      await rpc('input',{id,nonce,data});
    }
    if(id===current().id)planVMPoll(28);
  }).catch(e=>toast(vmLabel({id})+' · '+e.message,false));
}
const sendString=(id,s)=>sendBytes(id,new TextEncoder().encode(s));
function getVMTerm(id){
  let s=vmState.sessions.get(id);if(s)return s;
  const el=document.createElement('div');el.className='xtermHost';
  const term=new LabModules.Terminal({
    cols:82,rows:26,fontSize:14,fontFamily:'"Cascadia Mono", Consolas, "DejaVu Sans Mono", monospace',lineHeight:1.18,cursorBlink:true,
    cursorStyle:'block',scrollback:5500,allowProposedApi:false,convertEol:false,
    theme:{background:'#0c1728',foreground:'#e3ebf6',cursor:'#73efbd',selectionBackground:'#41628e',black:'#15223a',blue:'#86b5ff',brightBlue:'#89c8ff',red:'#ff796e',green:'#64e4ad',brightGreen:'#79edbb',yellow:'#f9c779',brightBlack:'#849ab7'}
  });
  s={id,el,term,opened:false,pos:0,nonce:'',queue:Promise.resolve(),observer:null};
  term.onData(data=>sendString(id,data));
  term.onBinary(data=>sendBytes(id,Uint8Array.from(data,ch=>ch.charCodeAt(0))));
  term.attachCustomKeyEventHandler(ev=>{
    if((ev.ctrlKey||ev.metaKey)&&ev.shiftKey&&ev.key.toLowerCase()==='c'){
      if(ev.type==='keydown'&&term.hasSelection())copyText(term.getSelection());
      return false;
    }
    return true;
  });
  vmState.sessions.set(id,s);return s;
}
function planVMPoll(ms=180){
  if(!vmToken||!vmState.running)return;
  clearTimeout(vmState.timer);vmState.timer=setTimeout(pollVM,ms);
}
async function pollVM(){
  if(!vmToken||!vmState.running||vmState.polling)return;
  vmState.polling=true;
  let n=current(),id=n.id,active=ui.real&&['console','slurm'].includes(ui.view),s=vmState.sessions.get(id),delay=active?240:3000;
  try{
    const data=await rpc('poll',{id,pos:s?.pos||0,nonce:s?.nonce||''});
    vmState.broken='';vmState.nodes=data.nodes;data.selectedId=id;vmState.status=data;
    const changed=JSON.stringify(data.nodes.map(g=>[g.id,g.nonce,g.state,g.error,g.links,g.mode,g.media]))+String(data.installer)+String(data.wan)+String(data.gatewayError);
    if(changed!==vmState.signature){
      if(!$('#overlay').firstChild)vmState.signature=changed;
      if(active&&($('#vmTerminal')||$('#guestVGA'))&&!$('#overlay').firstChild)render();
      else if(active&&data.nodes.length&&!$('#overlay').firstChild&&document.querySelector('.vmIdle'))render();
      else if(ui.view==='bmc'&&$('#vmBmc')&&!$('#overlay').firstChild)render();
      else updateVmLeds();
    }
    if(data.nonce&&((active&&$('#vmTerminal')&&id===current().id)||s)){
      s=s||getVMTerm(id);
      if(data.nonce!==s.nonce){s.nonce=data.nonce;s.pos=0;s.term.reset()}
      if(data.dropped)s.term.writeln('\r\n[串口历史已满，仅显示最近输出]');
      if(data.output){
        const raw=Uint8Array.from(atob(data.output),c=>c.charCodeAt(0));
        s.term.write(raw);s.pos=data.pos;delay=data.more?10:70;
      }
    }
    if(!vmUp(n))delay=1300;
    if(vmState.network==='')await syncVM();
    if($('#vmWarning'))$('#vmWarning').textContent=data.gatewayError||liveGuest(current())?.error||'';
  }catch(e){
    vmState.broken=e.message;delay=2500;
    if($('#vmWarning'))$('#vmWarning').textContent='本地服务连接中断。请检查启动窗口并刷新页面。';
  }finally{vmState.polling=false;planVMPoll(delay)}
}
function vmStamp(n){
  const g=liveGuest(n);return vmText[g?.state||'off'];
}
function updateVmLeds(){
  if(!vmToken)return;
  for(const n of state.nodes){
    const item=$('#devices [data-act="select:'+n.id+'"]');
    if(item&&guestListView()){const s=$('small',item),led=$('.led',item);if(s)s.textContent=n.asset+' · '+vmStamp(n);if(led)led.className='led '+(vmUp(n)?'on':'off')}
  }
}
function attachTerm(n){
  const target=$('#vmTerminal');if(!target)return;
  const s=getVMTerm(n.id);
  target.appendChild(s.el);
  if(!s.opened){s.term.open(s.el);s.opened=true}
  s.observer?.disconnect();
  const fit=()=>{
    if(!target.isConnected)return;
    const cols=s.term.cols,rows=s.term.rows;
    const size=bound(Math.floor(Math.min((target.clientWidth-32)/(cols*.60),(target.clientHeight-18)/(rows*1.39))),12,19);
    if(s.term.options.fontSize!==size)s.term.options.fontSize=size;
    s.term.refresh(0,rows-1);
  };
  s.observer=new ResizeObserver(fit);s.observer.observe(target);fit();
  if(!$('#overlay').firstChild&&vmUp(n)){s.term.focus();requestAnimationFrame(()=>{if(target.isConnected)s.term.refresh(0,s.term.rows-1)})}
}
function mountVM(){
  if(!vmToken)return;
  if(!vmState.running){
    vmState.running=true;syncVM().catch(e=>toast(e.message,false));planVMPoll(10);
  }
  for(const s of vmState.sessions.values())if(s.observer&&!s.el.isConnected){
    s.observer.disconnect();s.observer=null;
  }
  updateVmLeds();mountGraphics(current());
  if(ui.real&&['console','slurm'].includes(ui.view)){
    attachTerm(current());planVMPoll(40);
  }
}
function vmModeSwitch(){
  return tabs([['offline','离线机架','monitor'],['real','真实 Ubuntu','terminal']],ui.real?'real':'offline','vmMode','modeSwitch');
}
function vmIntro(){
  dialog('本地 Ubuntu 实验室',`<div class="product">${art('rack')}<div><h3>Ubuntu Server 真实系统</h3><p>24.04 LTS 预装盘 · 22.04.5 原版 U 盘</p></div></div>
    <p>当前 HTML 可独立练习装机和命令。需要真实 Ubuntu 时，请在 Windows x64 电脑上完成以下步骤。</p>
    <ol class="vmSteps">
      <li><a href="https://github.com/hertz-co/cluster-lab/archive/refs/heads/main.zip" target="_blank" rel="noopener noreferrer">下载完整项目 ZIP</a> 并解压，准备 Node.js 22 或以上版本、Python 3.14。<a href="https://github.com/hertz-co/cluster-lab#readme" target="_blank" rel="noopener noreferrer">查看使用说明</a></li>
      <li>双击 <b>启动 Ubuntu 实验室.cmd</b>。首次选 <b>1</b> 下载预装系统，选 <b>2</b> 另加 U 盘镜像。已有环境可直接打开。</li>
      <li>保留启动窗口，在打开的本机网页选中节点，点击「启动虚拟机」。预装系统出现 <code>asc@node001</code> 后即可输入命令。</li>
      <li>退出前执行 <code>sudo poweroff</code>，等待各节点关机后再关闭启动器。</li>
    </ol>
    ${note('真实系统中的 /etc、软件包和用户数据保存在独立虚拟磁盘。网页静态版不连接你的 Windows 命令行。') }`,
    act('close','返回')+act('notebook:real','查看实机指令','','book'));
}
function vmConsole(n,slurm=false){
  const g=liveGuest(n),up=vmUp(n),ready=g?.state==='running',ports=linksForVM(n);
  const err=g?.error||'',vga=videoMode(n),custom=up&&g.mode!=='base',media=up&&g.media;
  const videoKeys=act('vmKey:Escape','Esc','tiny')+act('vmKey:F2','F2','tiny')+act('vmKey:Tab','Tab','tiny')+act('vmKey:Enter','Enter','tiny')+
    (media?act('vmEject','拔出 U 盘','tiny mediaOut','usb'):'');
  const displaySwitch=up&&!custom?act('vmView:'+(vga?'serial':'vga'),vga?'串口':'VGA 屏幕','tiny',vga?'terminal':'monitor'):'';
  const helpLine=vga?'单击图像捕获本机键鼠。文本安装器用方向键、Tab、空格与 Enter。屏幕较小时可点击右上角放大。':up?'单击终端即可输入。Ctrl+Shift+C 复制，Ctrl+V 粘贴。nano -m 和 Vim 的鼠标模式支持定位光标。':'使用预装系统可直接练习命令。选择 U 盘则会启动 Ubuntu Server 安装器，手动设置分区、账户与网络。';
  let title=slurm?'Slurm · Ubuntu':'系统控制台';
  const term=vga?guestView(n):up?
    `<div id="vmTerminal" tabindex="-1" aria-label="${vmLabel(n)} 真实 Ubuntu 串口终端"></div>`:
    `<div class="vmIdle"><div class="vmSymbol">${icon('terminal',36)}</div><h2>${vmLabel(n)} · Ubuntu Server</h2>
      <p>独立系统盘 · 预装 24.04 LTS${vmState.status.installer?' / U 盘安装 22.04.5':''}<br>启动后可使用本机键盘、鼠标与剪贴板。</p>
      ${act('vmStart','启动虚拟机','primary','power','',vmState.pending)}
      <small>首次启动需要几分钟。虚拟机与离线装机进度分开保存。</small></div>`;
  return `<div class="midScroll vmView ${vga?'hasVideo':''} ${ui.wide?'termWide':''}">${pTitle(title,'',vmModeSwitch())}
    <div class="vmConsole">
      <div class="vmBar"><div><i class="led ${up?'on':'off'}"></i><b>${vmLabel(n)}</b><small id="videoFlag">${vga?(media?'UEFI / USB':'VGA')+' · ':up?'ttyS0 · ':''}${vmStamp(n)}</small></div>
      <div>${displaySwitch}${up?act('vmStop','关机','tiny','power','',g.state==='stopping')+act('vmKill','强制断电','tiny','stop'):act('vmStart','开机','tiny','power','',vmState.pending)}${ib('wideTerm',ui.wide?'exit':'focus',ui.wide?'还原窗口':'放大终端')}</div></div>
      ${term}
      <div class="vmBar bottom"><div><small>${ports.mg?(custom?'管理':'eno4')+' · VLAN '+ports.mg:(custom?'管理':'eno4')+' · 未接线'} &nbsp; ${ports.fast?(custom?'计算':'enp17s0f0')+' · VLAN '+ports.fast:'光口 · 未接线'}</small></div>
      <div class="${vga?'videoKeys':''}">${vga?videoKeys:ib('vmCopy','copy','复制选中文本','',!ready)+act('vmPaste','粘贴','tiny','file','',!ready)+act('vmCtrl','Ctrl+C','tiny','','',!ready)+act('vmSize','行列','tiny','grid','在 Shell 提示符处调整 stty 行列',!ready)}</div></div>
    </div>
    <div id="vmWarning" role="alert">${safe(vmState.broken||vmState.status.gatewayError||err)}</div>
    <div class="vmShortcuts">${act('vmInstallHelp','U 盘安装','tiny','usb')+act('view:wire','检查布线','tiny','network')+act('notebook:'+(slurm?'slurm':'real'),'操作手册','tiny','book')+act('notebook:net','Netplan','tiny','file')+act('notebook:slurm','Slurm','tiny','jobs')+act('notebook:perf','基准测试','tiny','chart')+act('measureIn','导入实测','tiny','file')}</div>
    ${!up&&(!ports.mg||!ports.fast)?note('节点网线尚未接齐。开机时可以选择补齐接线，也可先在接线台手动连接。','warn','cable'):''}
    <p class="vmReason">${helpLine}</p>
  </div>`;
}
function vmPane(n){
  const ports=linksForVM(n),s=vmState.status,g=liveGuest(n),custom=vmUp(n)&&g.mode!=='base';
  return paneTitle('Ubuntu 实例','terminal')+`<div class="paneScroll panelBody">
    <div class="spread"><h3>${vmLabel(n)}</h3>${pill(vmStamp(n),vmUp(n)?'success':'')}</div>
    ${kv('架构','x86_64 · TCG')+kv('计算资源','2 vCPU / '+(custom?3072:1280)+' MiB')+kv('持久磁盘',(custom?'24':'12')+' GiB · QCOW2')+(custom?kv('启动介质',g.media?'Ubuntu Server USB':'UEFI · 磁盘'):'')+kv('管理口',ports.mg?'VLAN '+ports.mg:'未接线')+kv('光口',ports.fast?'VLAN '+ports.fast:'未接线')+kv('NAT 出口',s.wan?'已接通':virtualNetwork().wan?'待启动':'已断开')}
    <div class="stack">${act('notebook:'+(ui.view==='slurm'?'slurm':'real'),'打开操作手册','primary wide','book')+act('gateway','网关与网络共享','wide','wifi')}</div>
    <h3>切换终端</h3><div class="vmMembers">${state.nodes.map(x=>act('select:'+x.id,'<i class="led '+(vmUp(x)?'on':'off')+'"></i>'+vmLabel(x)+'<small>'+vmStamp(x)+'</small>',x===n?'active':'')).join('')}</div>
    ${note('系统盘以节点编号区分，退出网页不会关机。请在终端执行 sudo poweroff。撤销、离线场景和模拟重装都不会改写真实磁盘。')}
    <p>真实系统与机架共用数据线状态，CPU、RAID、BMC、光模块带宽为机架示意。请用 ip -br a、sinfo 和 squeue 检查真实状态。</p>
    ${act('notebook:real','首次启动与常用指令','wide ghost','terminal')}</div>`;
}
async function promptVMStart(n,mode='base'){
  if(!vmToken)return vmIntro();
  try{
    let s=await rpc('poll',{id:n.id,pos:0,nonce:''});
    if(n.id!==current().id)return;
    vmState.status={...s,selectedId:n.id};vmState.nodes=s.nodes;
    if(vmUp(n)){closeDialog();render();return}
    if(mode==='usb'&&!s.installer)return fail('本地未找到校验通过的安装镜像。');
  }catch(e){return fail(e.message)}
  ui.bootNext=mode;
  const links=linksForVM(n),missing=!links.mg||!links.fast;
  dialog('启动 '+vmLabel(n),`<div class="product">${art('rack')}<div><h3>Ubuntu Server · x86_64</h3><p>QEMU · 最多 4 台 · 总内存上限 7 GiB</p></div></div>
    ${chooseDisk(n)}
    ${missing?check('vmCabling','为本节点补齐管理网与计算网接线',true):''}
    ${kv('网关',virtualNetwork().wan?'已连接 · 允许出站访问':'外网断开')}
    ${note('使用本机现有联网能力，经用户态 NAT 访问外网。没有共享主机文件夹或开放入站端口。勿在练习中输入真实凭据。','warn')}`,
    act('close','取消')+act('vmConfirm:'+n.id,'启动系统','primary','power'));
}
async function doStartVM(n){
  if(vmState.pending||!vmToken)return;
  if(savePaused())return fail('当前机架与自动存档不一致，请先在「本地存档」中选择要使用的接线和进度。');
  const mode=txt('vmDiskType','base');
  if(mode==='usb'&&$('#allowInstall')&&!$('#allowInstall').checked)return fail('请先核对手动装机盘，再确认从 U 盘引导。');
  if($('#vmCabling')?.checked){
    let backup=clone(state),err=autoWire(n,['mg','fast']);
    if(err){state=backup;return fail(err)}
    save();
  }
  ui.video??={};ui.video[n.id]=mode!=='base';
  closeDialog();vmState.pending=true;render();
  try{
    if(savePaused())return fail('另一个页面已更新接线，请先在「本地存档」中选择进度。');
    await syncVM(true);await rpc('start',{id:n.id,mode},30000);
    planVMPoll(10);toast(vmLabel(n)+' 正在启动，等待'+(mode==='base'?'串口':'VGA')+'输出。');
  }catch(e){fail(e.message)}
  finally{vmState.pending=false;render()}
}
function screenPaste(){
  const s=getVMTerm(current().id);
  dialog('粘贴到 Ubuntu 虚拟机',`<p>请确认终端当前位于正确的提示符。多行内容可能触发命令执行。</p>
    <textarea id="vmClip" aria-label="粘贴到虚拟串口的文字" class="configText" rows="8" maxlength="32000" spellcheck="false" autofocus></textarea>`,act('close','返回')+act('vmSend','发送到串口','primary','terminal'));
}
const vmActions={
  vmMode(n,mode){
    if(mode==='real'&&!vmToken)return vmIntro();
    ui.real=mode==='real';ui.remote=false;ui.wide=false;ui.drawer='';
    if(!['console','slurm'].includes(ui.view))ui.view='console';
    closeDialog();render(true);
  },
  vmStart(n){promptVMStart(n)},vmConfirm(n,id){doStartVM(nodeBy(id))},
  vmStop(n){rpc('stop',{id:n.id,nonce:liveGuest(n)?.nonce}).then(()=>{toast('已发送 ACPI 关机信号，等待系统停止。');planVMPoll(20)}).catch(e=>fail(e.message))},
  vmKill(n){const nonce=liveGuest(n)?.nonce;confirmLab('强制关闭 '+vmLabel(n),note('相当于立即切断该虚拟机电源，未写入磁盘的数据可能丢失。优先使用 sudo poweroff。','warn','alert'),()=>rpc('stop',{id:n.id,nonce,force:true}).then(()=>planVMPoll(20)).catch(e=>fail(e.message)),'强制断电',true)},
  vmCtrl(n){sendString(n.id,'\x03');getVMTerm(n.id).term.focus()},
  vmCopy(n){let term=getVMTerm(n.id).term;return term.hasSelection()?copyText(term.getSelection()):toast('先在终端中拖动选择文字。')},
  vmPaste(){screenPaste()},
  vmSend(n){let s=$('#vmClip').value;closeDialog();let term=getVMTerm(n.id).term;term.focus();term.paste(s)},
  vmSize(n){
    const s=getVMTerm(n.id);dialog('终端行列',note('串口需要 stty 同步行列。请在 Bash 提示符下操作，退出编辑器后再调整。')+
      pick('终端大小','sttyGrid',[[82,'82 列 × 26 行'],[100,'100 列 × 28 行'],[120,'120 列 × 36 行'],[72,'72 列 × 24 行'],[48,'48 列 × 24 行']],s.term.cols),
      act('close','取消')+act('vmResize','同步到 Bash','primary'));
  },
  vmResize(n){
    const cols=+txt('sttyGrid'),rows=({82:26,100:28,120:36,72:24,48:24})[cols];
    if(!rows)return;const s=getVMTerm(n.id);s.term.resize(cols,rows);
    closeDialog();render();sendString(n.id,'stty cols '+cols+' rows '+rows+'\r');
  },
  wideTerm(){ui.wide=!ui.wide;ui.drawer='';render()},
  realIntro(){vmIntro()}
};

