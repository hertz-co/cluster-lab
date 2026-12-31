// Physical keyboard events and absolute tablet coordinates for the VGA path.
// The serial xterm session is intentionally independent of the graphical tty.
const graphics={epoch:0,timer:0,id:0,nonce:'',release:null,queue:Promise.resolve(),held:new Map(),lastPos:0};
const videoMode=n=>vmUp(n)&&(liveGuest(n)?.mode!=='base'||!!ui.video?.[n.id]);
function guestView(n){
  return `<div class="videoHost" id="guestVGA"><div class="waitingVGA">等待虚拟显卡输出…</div>
   <img id="guestFrame" draggable="false" tabindex="0" alt="${vmLabel(n)} 的虚拟 VGA 屏幕，单击后可用本机键鼠控制">
   </div>`;
}
const keysyms={Backspace:0xff08,Tab:0xff09,Enter:0xff0d,Escape:0xff1b,Insert:0xff63,Delete:0xffff,Home:0xff50,ArrowLeft:0xff51,ArrowUp:0xff52,ArrowRight:0xff53,ArrowDown:0xff54,PageUp:0xff55,PageDown:0xff56,End:0xff57,Shift:0xffe1,Control:0xffe3,Alt:0xffe9,Meta:0xffeb,CapsLock:0xffe5,NumLock:0xff7f,ScrollLock:0xff14,Pause:0xff13,PrintScreen:0xff61};
function keyCodeFor(ev){
  if(keysyms[ev.key])return keysyms[ev.key];
  if(/^F([1-9]|1[0-2])$/.test(ev.key))return 0xffbd+Number(ev.key.slice(1));
  if(ev.key.length===1)return ev.key.codePointAt(0);
  return 0;
}
function sendEvents(id,events){
  if(!vmToken||!events.length)return;
  const nonce=graphics.nonce;
  graphics.queue=graphics.queue.then(()=>rpc('events',{id,events,nonce})).catch(e=>{if($('#guestFrame')&&id===current().id&&vmUp(current()))toast(e.message,false)});
}
function mountGraphics(n){
  clearTimeout(graphics.timer);const el=$('#guestFrame'),epoch=++graphics.epoch;
  graphics.release?.();graphics.release=null;
  graphics.held.clear();graphics.id=el?n.id:0;
  graphics.nonce=el?liveGuest(n)?.nonce:'';
  if(!el)return;
  const id=n.id,host=$('#guestVGA'),label=$('.waitingVGA',host);let last=-1,w=1,h=1,downMask=0;
  const paint=async()=>{
    if(graphics.epoch!==epoch||!el.isConnected)return;
    let delay=document.hidden?1100:145;
    try{
      const frame=await rpc('screen',{id,rev:last});
      if(graphics.epoch!==epoch||!el.isConnected)return;
      if(frame.error&&!frame.ready){label.textContent=frame.error;delay=1300}
      else if(frame.data){
        w=frame.w;h=frame.h;last=frame.rev;
        el.src='data:image/png;base64,'+frame.data;
        host.classList.add('videoReady');delay=80;
      }
    }catch(e){label.textContent=e.message;delay=1300}
    if(graphics.epoch===epoch)graphics.timer=setTimeout(paint,delay);
  };
  const keys=ev=>{
    const code=ev.code||ev.key,k=ev.type==='keydown'?keyCodeFor(ev):graphics.held.get(code)||keyCodeFor(ev);
    if(!k||ev.isComposing)return;
    if(ev.type==='keydown')graphics.held.set(code,k);else graphics.held.delete(code);
    ev.preventDefault();ev.stopPropagation();sendEvents(id,[{k:'key',key:k,down:ev.type==='keydown'}]);
  };
  el.onkeydown=el.onkeyup=keys;
  graphics.release=()=>{if(graphics.held.size||downMask)sendEvents(id,[{k:'release'}]);graphics.held.clear();downMask=0};
  el.onblur=()=>{if(graphics.epoch===epoch)graphics.release?.()};
  const point=(ev,mask)=>{
    const r=el.getBoundingClientRect(),sx=bound((ev.clientX-r.left)/r.width,0,.99999),sy=bound((ev.clientY-r.top)/r.height,0,.99999);
    return {k:'pointer',x:Math.floor(sx*w),y:Math.floor(sy*h),mask};
  };
  el.oncontextmenu=e=>e.preventDefault();
  el.onpointermove=e=>{
    if(document.activeElement!==el)return;
    if(performance.now()-graphics.lastPos<24)return;
    graphics.lastPos=performance.now();sendEvents(id,[point(e,downMask)]);
  };
  el.onpointercancel=el.onlostpointercapture=()=>{if(downMask&&graphics.epoch===epoch)graphics.release?.()};
  el.onpointerdown=el.onpointerup=e=>{
    e.preventDefault();e.stopPropagation();el.focus({preventScroll:true});
    if(e.type==='pointerdown')el.setPointerCapture(e.pointerId);
    downMask=(e.buttons&1)|((e.buttons&2)<<1)|((e.buttons&4)>>1);
    sendEvents(id,[point(e,downMask)]);
  };
  el.onwheel=e=>{if(document.activeElement!==el)return;e.preventDefault();sendEvents(id,[point(e,downMask|(e.deltaY>0?16:8)),point(e,downMask)])};
  if(!$('#overlay').firstChild)el.focus({preventScroll:true});paint();
}
function chooseDisk(n){
  const s=vmState.status,has=!!s.manualDisk&&s.selectedId===n.id;
  let disks=[['base','Ubuntu 24.04 LTS · 已装系统 · 12 GiB']];
  if(s.installer)disks.push(['usb','U 盘安装 Ubuntu 22.04.5 · 独立 24 GiB 盘']);
  if(has)disks.push(['installed','手动安装的系统 · 24 GiB 盘']);
  return `<div class="startGallery">${pick('启动介质','vmDiskType',disks,ui.bootNext||'base',has?'data-exists="true"':'')}
    <div id="startInfo">${diskHints(ui.bootNext||'base',has)}</div></div>`;
}
function diskHints(mode,has){
  if(mode==='base')return `<p>已装好的 Ubuntu 24.04 使用独立持久盘，串口自动登录 asc。每台 2 vCPU、1.25 GiB，可直接练习 Netplan、Slurm 和 MPI。</p>`;
  if(mode==='installed')return `<p>从手动装机盘引导，保留你创建的账户、分区和网络。请在 VGA 屏幕登录。若上次安装未完成，请重新选择 U 盘。</p>`;
  return note((has?'此节点已有手动装机盘。安装器内的格式化会清除该盘上的旧内容。':'首次使用将创建空白的 24 GiB 虚拟系统盘。')+'原版安装器使用独立磁盘和只读安装介质，不会访问 Windows 分区或预装的 24.04 虚拟盘。','warn','alert')+
    '<p>UEFI · USB 存储 · 2 vCPU · 3 GiB。按方向键和 Enter 操作原版安装器。在提示拔除介质时点击「拔出 U 盘」。</p>'+
    (has?check('allowInstall','我已确认将从 U 盘引导，安装时会核对目标虚拟盘',false):'');
}
document.addEventListener('change',e=>{
  if(e.target.id==='vmDiskType')$('#startInfo').innerHTML=diskHints(e.target.value,e.target.dataset.exists==='true');
});
function usbManual(){
  dialog('从虚拟 U 盘安装 Ubuntu Server',`<div class="manualBody">
    ${note('适用于本地启动器的 U 盘选项。虚拟机不会访问真实磁盘、USB 设备或 Windows 分区。')}
    ${!vmState.status.installer?note('尚未检测到安装镜像。在完整项目文件夹内打开 PowerShell，运行 <code>node runtime/setup.cjs</code> 并选 2。下载完成后重新打开启动对话框。','warn','usb'):''}
    <h3>1　启动与选择语言</h3><p>在关机状态点「启动虚拟机」，选择 U 盘安装。VGA 中单击屏幕获取焦点，选择 Try or Install Ubuntu Server 并按 Enter。启动和探测硬件需要几分钟，耐心等待语言列表。安装器为文本模式，以方向键、Tab、空格和回车操作。</p>
    <h3>2　设置键盘与网络</h3><p>选择键盘布局。对照 MAC 地址识别网卡。实测管理口 enp0s5 对应 52:54:00:4c:89:${current().id.toString(16).padStart(2,'0')}，计算口 enp0s6 对应 52:54:00:4c:04:${current().id.toString(16).padStart(2,'0')}。以安装器实际显示为准。选中网卡后进入 Edit IPv4 → Manual。</p>
    ${kv('管理网子网','192.168.137.0/24')+kv('地址',plan(current(),'mg'))+kv('网关','192.168.137.1')+kv('DNS','192.168.137.2')+kv('计算网地址',plan(current(),'fast')+'/24')}
    <p>计算口不填网关。两张网卡各设一个地址。若暂时不联网，跳过镜像更新，在安装完成后再配置网卡。</p>
    <h3>3　分区与身份</h3><p>选择 24 GiB 的 /dev/vda 虚拟系统盘。约 1.99 GiB 的 ClusterLab-USB 是安装介质。可用引导式分区或手动分区。核对 EFI 系统分区与根挂载点。若已有数据，请先确认可以覆盖。设置主机名 ${vmLabel(current())}、统一的用户和单独的实验口令。可勾选 OpenSSH Server。</p>
    <h3>4　移除安装盘</h3><p>安装完成后按提示用下方按钮拔出虚拟 U 盘。若自动重启又回到安装菜单，可关机后选择「手动安装的系统」从磁盘启动。该盘与快速启动盘相互独立。进入系统终端后先检查 ip -br a、lsblk 与 /etc/netplan/。</p>
    </div>`,act('close','返回')+(!vmUp(current())&&vmState.status.installer?act('vmChooseUSB','选择 U 盘','primary','usb'):''),'large');
}
const videoActions={
  vmView(n,mode){ui.video??={};ui.video[n.id]=mode==='vga';render()},
  vmEject(n){
    const nonce=liveGuest(n)?.nonce;
    confirmLab('拔出虚拟 U 盘',note('请先等待安装完成。复制文件时拔出介质会导致本次安装失败。','warn','alert'),async()=>{
      try{await rpc('eject',{id:n.id,nonce});planVMPoll(60);toast('已向虚拟机发送拔盘信号。')}catch(e){fail(e.message)}
    },'拔出 U 盘');
  },
  vmKey(n,key){
    let codes=key==='cad'?[0xffe3,0xffe9,0xffff]:[keysyms[key]||keyCodeFor({key})];
    if(!codes[0])return;
    sendEvents(n.id,[...codes.map(key=>({k:'key',key,down:true})),...codes.reverse().map(key=>({k:'key',key,down:false}))]);
    $('#guestFrame')?.focus({preventScroll:true});
  },
  vmInstallHelp(){usbManual()},
  vmChooseUSB(n){promptVMStart(n,'usb')}
};

