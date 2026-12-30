// Local and remote consoles share a single UEFI / installer / Linux state
// machine. The virtual USB key and each local peripheral can be on one host.
const mediaHolder=()=>state.nodes.find(n=>n.usb);
const hasUSB=n=>n.usb&&state.usb.ready;
const remoteKVM=n=>ui.remote&&bmcOnline(n);
const canSee=n=>remoteKVM(n)||(!ui.remote&&n.display);
const hasKeyboard=n=>remoteKVM(n)||(!ui.remote&&n.keyboard);
const hasMouse=n=>remoteKVM(n)||(!ui.remote&&n.mouse);
const driveSize=n=>n.raidMode==='10'?1200:600;
const bootMedia=n=>n.installSource==='virtual'?n.virtualISO:hasUSB(n)?state.usb.image:'';
function usbDialog(n,fresh=false){
  let usb=state.usb,owner=mediaHolder();
  const ready=usb.ready&&!fresh;
  let status=ready?'可启动 · GPT / UEFI':usb.verified&&!fresh?'校验通过':'空白 U 盘';
  let body=`<div class="product">${art('usb')}<div><h3>USB Flash Drive · 16 GB</h3><p>${status}${owner?' · 已插入 '+owner.name:''}</p></div></div>`;
  let actions='';
  if(!ready){
    body+=pick('系统镜像','iso',systems,usb.image||systems[0])+kv('目标介质','USB Flash Drive · 16 GB')+kv('引导方式','UEFI · GPT')+kv('完整性校验',usb.verified&&!fresh?pill('SHA-256 匹配','success'):pill('待校验'))+
      note('只会写入网页里的虚拟 U 盘。真实装机应核对发行方签名和镜像摘要，并再次确认目标盘。');
    actions=act('close','取消')+act('checkISO','校验镜像',usb.verified&&!fresh?'':'primary','scan')+act('writeUSB','写入 U 盘','primary','usb','',!usb.verified||fresh);
  }else{
    body+=kv('系统镜像',safe(usb.image))+kv('校验结果',pill('SHA-256 匹配','success'))+
      note(n.usb?'已连接到前置 USB 口。可开机进入 POST，按 F12 选择 USB。':owner?'插入当前节点时将从 '+owner.name+' 移除。':'可插入 '+n.name+' 的前置 USB 口。');
    actions=act('reimage','重新制作','ghost')+(n.usb?act('eject','拔出 U 盘')+act('startKVM','打开控制台','primary','monitor'):act('attachUSB','插入 '+n.name,'primary','usb'));
  }
  dialog('启动 U 盘',body,actions);
}
function attachPeripherals(n,items=['display','keyboard','mouse']){
  for(const key of items){
    for(const x of state.nodes)x[key]=false;n[key]=true;
  }
}
function stationDialog(n,highlight=''){
  const rows=[['display','显示器','后置 VGA'],['keyboard','虚拟键盘','后置 USB 1'],['mouse','虚拟鼠标','后置 USB 2']];
  if(highlight==='vga')highlight='display';
  let body=`<p>选择接入 <b>${n.name}</b> 的设备。每件设备只能连接一台主机，切换时会从上一台主机移除。</p><div class="kvmDevices">${rows.map(([key,t,port])=>{
    let owner=state.nodes.find(x=>x[key]);
    return `<label>${art(key)}<span><strong>${t}</strong><small>${port} · ${owner?owner.name:'空闲'}</small></span><input type="checkbox" id="dev-${key}" ${!highlight||key===highlight||n[key]?'checked':''}></label>`;
  }).join('')}</div>`;
  dialog('本地 KVM 工作站',body,act('saveKvm:only','仅应用接线')+act('saveKvm:go','连接并查看','primary','monitor'));
}
function raidDialog(n){
  if(!n.on)return fail('主机尚未开机。');
  if(storageError(n)&&!n.raidMode)return dialog('ServeRAID · 物理盘',note(storageError(n),'warn','alert'),act(n.fault?'faultHelp':'allparts','排查存储','primary'));
  let bays=range(8).map(i=>`<div class="bay ${n.parts['disk'+i]?'filled':''}">${n.parts['disk'+i]?art('disk'):icon('minus')}<span>${pad(i)}</span></div>`).join('');
  dialog('ServeRAID · 创建虚拟磁盘',`<p>${n.name} · 8 个 SAS 盘位，每块容量 600 GB</p><div class="bays">${bays}</div>
   ${pick('磁盘阵列级别','raidLevel',[['1','RAID 1 · 01 + 02 镜像 · 600 GB'],['10','RAID 10 · 01 至 04 镜像条带 · 1.2 TB']],n.raidMode||'1')+
   note('RAID 1 需要前两块盘，RAID 10 需要前四块盘。创建后安装程序将看到逻辑盘 /dev/sda。RAID 不能替代独立备份。')+
   (n.os?note('修改阵列会清除当前节点的模拟系统和软件配置。保留相同阵列可返回启动菜单。','warn','alert'):'')}`,
   act('close','返回')+act('makeRaid',n.raidMode?'应用阵列设置':'创建逻辑盘','primary','disk'));
}
function formatRaid(n,mode){
  const e=commit('已配置 RAID '+mode+' · VD0',()=>{
    if(!raidOK(n)||!range(mode==='10'?4:2).every(i=>n.parts['disk'+i]))return '所需盘位不完整，请检查前 '+(mode==='10'?4:2)+' 块硬盘。';
    if(n.raidMode!==mode&&n.os)resetOS(n);
    n.raidMode=mode;n.boot=n.boot==='install'?'install':'post';ui.kmenu=0;
    eventMsg(n,'VD0 · RAID '+mode+' · '+driveSize(n)+' GB');
  });
  if(e&&n.boot==='post')toast('VD0 已就绪，按 F12 选择启动介质。');
}
function bootOptions(n){
  return [
    ['usb','UEFI · USB Flash Drive',hasUSB(n)?state.usb.image:'未插入启动盘',hasUSB(n)],
    ['disk','UEFI · ServeRAID VD0',!volumeOK(n)?'未创建逻辑盘':n.os||'空白逻辑盘',volumeOK(n)&&n.os],
    ['virtual','IMM2 · Virtual CD/DVD',n.virtualISO||'未挂载远程镜像',!!n.virtualISO&&bmcOnline(n)],
    ['pxe','PXE · IPv4 / eno4','未部署 DHCP / TFTP 服务',false]
  ];
}
function kvmScreen(n){
  const noSignal=(title,desc,buttons)=>`<div class="noSignal">${icon('monitor',38)}<h3>${title}</h3><p>${desc}</p><div class="row">${buttons}</div></div>`;
  if(ui.remote&&!remoteKVM(n))return noSignal('远程会话已断开','请检查 IMM2 待机供电和带外管理网。',act('view:bmc','返回 IMM2'));
  if(!canSee(n))return noSignal('无视频信号','将本地显示器、键盘和鼠标连接到 '+n.name+'。',act('station','连接 KVM','primary','plug'));
  if(!n.on)return noSignal('主机已关闭',powered(n)?'待机电源已接通，可以开机。':'请先连接电源线。',act(powered(n)?'startPower':'psuSetup',powered(n)?'开机':'连接电源','primary','power'));
  let headBar=t=>`<div class="biosBar"><b>System x</b><span>${t}</span><small>${n.name}</small></div>`;
  let bottom=txt=>`<div class="biosBottom">${txt}</div>`;
  if(n.boot==='post')return headBar('UEFI · POST')+
    `<div class="biosText"><div class="firmwareLogo">System <b>x3650</b> M5</div>
    <pre>2 × Intel Xeon · ${threads(n)} logical CPUs
Memory              ${memory(n)*1024} MB  <em>OK</em>
ServeRAID           ${disks(n)} physical / ${volumeOK(n)?1:0} logical
Boot media          ${hasUSB(n)?'USB Flash Drive':n.virtualISO?'Virtual CD/DVD':'—'}</pre>
    <p>${!volumeOK(n)?'未创建逻辑盘。按 F1 进入存储设置。':n.os?'按 Enter 从系统盘启动，或按 F12 重装。':'逻辑盘就绪。按 F12 选择 U 盘启动。'}</p>
    <div class="row">${act('kbd:F1','F1 · 存储设置','biosKey')+act('kbd:F12','F12 · 启动菜单','biosKey')+(n.os?act('boot:disk','Enter · 启动系统','biosKey'):'')}</div></div>`+bottom('POST 完成 · 教学暂停，等待输入');
  if(n.boot==='bootmenu'){
    return headBar('Boot Manager')+`<div class="bootList"><h3>选择一次性启动设备</h3>${bootOptions(n).map(([key,title,desc,enabled],i)=>`<button class="bootOption ${ui.kmenu===i?'active':''}" data-act="boot:${key}"><b>${title}</b><span class="${enabled?'':'cut'}">${safe(desc)}</span></button>`).join('')}</div>`+bottom('↑ ↓ 选择　 Enter 确认　 Esc 返回　 F1 存储设置');
  }
  if(n.boot==='install'){
    return headBar('Ubuntu · Installer')+`<div class="biosText"><h3>${safe(bootMedia(n)||'安装介质已断开')}</h3>
    <pre>Mode         UEFI · GPT
Source       ${n.installSource==='virtual'?'IMM2 Virtual Media':'USB Flash Drive'}
Target       ${volumeOK(n)?'/dev/sda  '+driveSize(n)+' GB':'No disk available'}
Network      Configure later</pre><p>${volumeOK(n)?'请核对安装目标，设置主机名和管理员账号。':'未找到可用逻辑盘。请先在存储设置中创建 RAID。'}</p>
    <div class="row">${act(volumeOK(n)?'osSettings':'kbd:F1',volumeOK(n)?'配置安装':'创建 RAID','biosKey')+act('kbd:Escape','返回启动菜单','biosKey')}</div></div>`+bottom('Enter 确认　 Esc 返回');
  }
  if(n.boot==='installing')return headBar('Ubuntu · Installer')+`<div class="biosText"><h3>正在安装 ${safe(n.install.image)}</h3><div class="osInstallProgress"><i></i></div><pre id="bootSteps"></pre></div>`+bottom('正在写入模拟系统盘，请保持介质连接');
  if(n.boot==='installed')return headBar('Ubuntu · Installer')+`<div class="biosText"><h3 class="termSuccess">安装完成</h3><pre>✓ EFI System Partition
✓ ext4 · /
✓ GRUB · UEFI boot entry
✓ ${n.name} · ${n.user}</pre><p>请移除安装介质并从 VD0 启动。</p><div class="row">${act('firstBoot','移除介质并重启','biosKey')}</div></div>`+bottom('Enter 重新启动');
  if(linux(n))return terminalScreen(n);
  return noSignal('未找到引导设备','检查 RAID、U 盘和启动顺序。',act('restart','重新启动'));
}
function osSettings(n){
  if(n.boot!=='install'||!bootMedia(n))return fail('请插入启动介质并按 F12 选择它。');
  if(!volumeOK(n))return raidDialog(n);
  dialog('安装 '+safe(bootMedia(n)),`<div class="formGrid">
    ${pick('目标磁盘','osDisk',[['sda','VD0 · /dev/sda · '+driveSize(n)+' GB'],['usb','USB 启动介质 · 禁止写入']],'sda')+
    pick('自动分区','layoutOS',[['ext4','GPT · EFI + ext4 /'],['lvm','GPT · EFI + LVM + ext4 /']],'ext4')+
    field('主机名','hostOS',n.name,'maxlength="24"')+field('登录用户','userOS',n.user,'maxlength="20"')+
    field('用户与主组 ID','userUID',n.uid,'type="number" min="1000" max="60000"')+
    pick('时区','tz',[['Asia/Shanghai','Asia/Shanghai'],['UTC','UTC']],'Asia/Shanghai')}</div>
    ${check('openSSH','安装 OpenSSH Server',true)+note('本地模拟不收集口令。请让各节点的用户名、UID 和 GID 保持一致。网络和 SSH 公钥稍后配置。')+
    check('eraseOK','已确认目标盘，同意覆盖该逻辑盘内的模拟数据')}`,act('close','返回')+act('installOS',n.os?'确认重装':'开始安装','primary','disk'));
}
const validUser=user=>/^[a-z_][a-z0-9_-]{0,19}$/.test(user)&&!['root','slurm','munge','nobody','daemon'].includes(user);
function startInstall(n){
  let name=txt('hostOS'),user=txt('userOS'),uid=+txt('userUID'),sshd=$('#openSSH').checked,layout=txt('layoutOS'),tz=txt('tz');
  let err=nameError(n,name);if(err)return fail(err);
  if(!validUser(user))return fail('使用小写字母或下划线开头的普通用户，长度不超过 20。');
  if(!Number.isInteger(uid)||uid<1000||uid>60000)return fail('请填写 1000 至 60000 的整数 UID。');
  if(txt('osDisk')!=='sda')return fail('不能覆盖正在使用的启动介质，请选择 VD0。');
  if(!$('#eraseOK').checked)return fail('请先核对目标盘并勾选覆盖确认。');
  const image=bootMedia(n);
  if(!image||!volumeOK(n)||!n.on||n.boot!=='install')return fail('介质或目标盘当前不可用。');
  commit('开始安装 '+image,()=>{
    resetOS(n);n.install={name,user,uid,sshd,layout,tz,image,time:Date.now()};n.boot='installing';
    ui.drawer='';ui.terminalDraft='';
  });
}
const installDuration=4600,installSteps=['创建 GPT 和 EFI 系统分区','格式化目标卷，挂载根文件系统','展开基础系统与驱动','写入用户和服务配置','注册 GRUB 和 UEFI 启动项'];
function installTick(){
  for(let n of state.nodes){
    if(n.boot!=='installing')continue;
    if(!bootMedia(n)||!volumeOK(n)||!n.on||n.installSource==='virtual'&&!bmcOnline(n)){
      n.boot=n.on?'post':'off';delete n.install;eventMsg(n,'安装中止，检查介质与电源。');log('安装介质中断',n);save();render();continue;
    }
    let f=bound((Date.now()-n.install.time)/installDuration,0,1);
    if(current()===n&&$('#bootSteps')){
      $('.osInstallProgress i').style.width=(f*100)+'%';
      $('#bootSteps').textContent=installSteps.map((s,i)=>((i+1)<=f*5?'[ OK ]  ':i<=f*5?'[ .. ]  ':'        ')+s).join('\n');
    }
    if(f>=1){
      let {image,time,...details}=n.install;Object.assign(n,details,{boot:'installed',os:image,checked:true});delete n.install;
      eventMsg(n,'已安装 '+image);log('系统安装完成，等待移除介质',n);save();render();toast(n.name+' 安装完成');
    }
  }
}
setInterval(installTick,190);
function chooseBoot(n,key){
  const opt=bootOptions(n).find(o=>o[0]===key);if(!opt)return;
  if(!opt[3]){
    if(key==='usb')return usbDialog(n);
    if(key==='disk'&&!volumeOK(n))return raidDialog(n);
    if(key==='virtual')return fail('需要在线的 IMM2 及已挂载的远程镜像。');
    return fail(key==='pxe'?'此实验没有部署 PXE 服务，请使用 U 盘或虚拟媒体。':'当前逻辑盘尚未安装操作系统。');
  }
  commit('启动 '+opt[1],()=>{n.installSource=key;n.boot=key==='disk'?'linux':'install';ui.kmenu=0;ui.terminalDraft=''});
}
const keyRows=[
  ['Escape','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12'],
  [...'1234567890-=','Backspace'],
  ['Tab',...'qwertyuiop[]'],
  ['CapsLock',...'asdfghjkl',";","'",'Enter'],
  ['Shift',...'zxcvbnm,./','ArrowUp','Shift'],
  ['CtrlC','-','Space','_','ArrowLeft','ArrowDown','ArrowRight']
];
const keyLegends={Escape:'Esc',Backspace:'退格',CapsLock:'Caps',Shift:'Shift',Tab:'Tab',CtrlC:'Ctrl C',Space:'空格',Enter:'Enter',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓'};
const shifted={'1':'!','2':'@','3':'#','4':'$','5':'%','6':'^','7':'&','8':'*','9':'(','0':')','-':'_','=':'+',';':':',"'":'"',',':'<','.':'>','/':'?','[':'{',']':'}'};
function virtualKeyboard(n){
  return `<div class="keyboardBox ${hasKeyboard(n)?'':'deviceOff'}" aria-label="虚拟键盘">${keyRows.map((row,i)=>`<div class="keyRow r${i}">${row.map(k=>`<button class="key ${k.length>1?'special '+k:''} ${['F1','F12'].includes(k)?'accent':''} ${(k==='Shift'&&ui.shift||k==='CapsLock'&&ui.caps)?'held':''}" data-act="kbd:${safe(k)}" title="${safe(k)}">${safe(keyLegends[k]||k.toUpperCase())}</button>`).join('')}</div>`).join('')}</div>`;
}
function virtualMouse(n){
  return `<div class="mousePad ${hasMouse(n)?'':'deviceOff'}" title="按住滑动区域移动屏幕指针，左键确认，右键返回"><div class="mouseShell">
  <button data-act="mouseClick" title="鼠标左键" aria-label="鼠标左键"></button><button data-act="mouseBack" title="鼠标右键 · 返回" aria-label="鼠标右键"></button><div class="wheel"></div>
  <div id="touchPad">${icon('hand',19)}<span>滑动</span></div></div></div>`;
}
function consoleView(n){
  const remote=ui.remote;
  return `<div class="midScroll consoleView">
    ${pTitle((remote?'远程 KVM':'系统控制台')+' · '+safe(n.name),'',`<div class="row">${act(remote?'view:bmc':'station',remote?'返回 IMM2':'接入外设','tiny',remote?'bmc':'plug')+act('restart','重启','tiny','rotate','',!n.on)+act('startPower',n.on?'关机':'开机',n.on?'tiny dangerSoft':'tiny primary','power')}</div>`)}
    <div class="modeStrip">${vmModeSwitch()+ib('wideTerm',ui.wide?'exit':'focus',ui.wide?'还原窗口':'放大控制台')}</div>
    <div class="desk gridbg"><div class="monitorBody"><div id="glass" class="screen ${linux(n)?'linux':''}">${kvmScreen(n)}
      ${hasMouse(n)&&canSee(n)&&n.on?'<div id="virtualPointer">'+icon('cursor',23)+'</div>':''}</div>
      <div class="bezel"><span>ClusterLab</span><i class="led ${canSee(n)&&n.on?'on':'off'}"></i></div></div>
      <div class="monitorStand"></div><div class="desktopIO">${virtualKeyboard(n)+virtualMouse(n)}</div></div>
    <div class="quickKeys">${act('usbSetup',n.usb?'U 盘已接入':'启动 U 盘','tiny','usb')+act('kbd:F1','F1 存储设置','tiny','disk')+act('kbd:F12','F12 启动菜单','tiny','keyboard')+act('address','配置 IP','tiny','network')+act('initialize','环境初始化','tiny','terminal')+act('cmdHelp','命令速查','tiny','book')}</div>
    ${!remote&&(!n.mouse||!n.keyboard)&&n.display?note('外设未接齐。点击“接入外设”连接键盘与鼠标。','warn','plug'):''}
  </div>`;
}
function consolePane(n){
  let remote=remoteKVM(n);
  const tasks=[
    [canSee(n)&&hasKeyboard(n)&&hasMouse(n),'连接外设','station'],
    [n.on,'通过上电自检','startPower'],
    [volumeOK(n),'F1 · 创建 RAID','kbd:F1'],
    [hasUSB(n)||!!n.virtualISO||!!n.os,'接入系统镜像','usbSetup'],
    [['install','installing','installed','linux'].includes(n.boot),'F12 · 选择启动设备','kbd:F12'],
    [!!n.os,'配置主机名与安装','osSettings'],
    [!!linux(n),'移除介质并重启','firstBoot']
  ];
  let active=tasks.findIndex(r=>!r[0]);
  return paneTitle(remote?'远程会话':'控制台助手','monitor')+`<div class="paneScroll panelBody">
    <div class="spread"><h3>${n.name}</h3>${pill(statusText(n),n.on?'success':'')}</div>
    ${kv('当前会话',remote?'IMM2 · 虚拟 KVM':'本地 KVM')+kv('启动模式','UEFI')+kv('系统盘',volumeOK(n)?'RAID '+n.raidMode+' · '+driveSize(n)+' GB':'未配置')+kv('操作系统',n.os||'未安装')}
    ${linux(n)?`<div class="stack">${act('address','配置网络地址','primary','network')+act('initialize','初始化环境','','sliders')+act('benchmark','双机通信测试','','chart')+act('shellBook:slurm','Slurm 命令行','','jobs')+act('shellBook:perf','HPL / HPCG','','chart')+act('cmdHelp','命令速查','','book')+act('reinstall','重新安装系统','','usb')}</div>${note('离线命令只改动此节点的虚拟文件。需要真实内核、APT 与完整编辑器时请选择真实 Ubuntu。')}`:
    `<h3>装机步骤</h3><div class="taskList">${tasks.map(([done,text,cmd],i)=>act(cmd,text,done?'complete':i===active?'next':'',done?'circlecheck':'right','',done)).join('')}</div>
    ${note(n.boot==='post'?'在开机自检画面按 F1 或 F12，也可以直接点选显示器上的选项。':'键盘可直接点击。按住鼠标下部滑动区移动指针，左键选择，右键返回。','','light')}`}
    <div class="stack">${act('view:hardware','返回装机向导','ghost','checklist')}</div></div>`;
}
function physicalKey(e){
  let key=e.key,n=current();
  if(!canSee(n)||!hasKeyboard(n)||!n.on)return;
  if(e.target.closest('button')&&['Enter',' '].includes(key))return;
  if(['F1','F12','ArrowUp','ArrowDown','Enter'].includes(key)){e.preventDefault();sendKey(n,key)}
  else if(linux(n)&&$('#cmdline')&&key.length===1){
    e.preventDefault();$('#cmdline').focus();sendKey(n,key,true);
  }
}
function writeKey(input,value){
  const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;
  if(value==='Backspace'){
    if(start>0||start!==end)input.setRangeText('',start===end?start-1:start,end,'end');
  }else input.setRangeText(value,start,end,'end');
  input.focus({preventScroll:true});ui.terminalDraft=input.value;
}
function sendKey(n,k,direct=false){
  if(!hasKeyboard(n))return fail('先连接 USB 键盘，或打开远程 KVM。');
  if(!n.on)return fail('请先给主机开机。');
  if(!canSee(n))return fail('当前会话没有显示信号。');
  if(linux(n)&&editSession(n))return virtualEditKey(k);
  if(n.boot==='installing')return fail('安装进行中，请等待文件写入完成。');
  if(k==='F1'||k==='F12'){
    if(linux(n)||n.boot==='installed'){
      return confirmLab('重启进入固件菜单','<p>将重启 '+n.name+' 并打开'+(k==='F1'?'存储设置':'一次性启动菜单')+'。运行中的作业将中止。</p>',()=>{
        if(commit('已重启进入 UEFI',()=>switchHost(n,true,true)))sendKey(n,k);
      },'重启');
    }
    if(k==='F1')return raidDialog(n);
    n.boot='bootmenu';ui.kmenu=0;ui.drawer='';save();return render();
  }
  if(k==='Escape'&&!linux(n)){
    if(n.boot==='installed')return;
    n.boot=n.boot==='install'?'bootmenu':'post';save();return render();
  }
  if(n.boot==='bootmenu'){
    if(k==='ArrowUp'||k==='ArrowDown'){ui.kmenu=(ui.kmenu+(k==='ArrowUp'?-1:1)+4)%4;return render()}
    if(k==='Enter')return chooseBoot(n,bootOptions(n)[ui.kmenu][0]);
  }
  if(k==='Enter'&&n.boot==='post')return n.os?chooseBoot(n,'disk'):sendKey(n,volumeOK(n)?'F12':'F1');
  if(k==='Enter'&&n.boot==='install')return osSettings(n);
  if(k==='Enter'&&n.boot==='installed')return kvmActions.firstBoot(n);
  if(!linux(n))return toast('当前画面可用 F1、F12、方向键、Enter 与 Esc。');
  const input=$('#cmdline');if(!input)return;
  if(k==='Enter')return submitCommand(n,input.value);
  if(k==='Shift'||k==='CapsLock'){
    const prop=k==='Shift'?'shift':'caps';ui[prop]=!ui[prop];$$('.key.'+k).forEach(el=>el.classList.toggle('held',ui[prop]));return;
  }
  if(k==='CtrlC'||k==='Escape'){input.value='';ui.terminalDraft='';input.focus();return}
  if(k==='ArrowUp'||k==='ArrowDown')return historyMove(n,k==='ArrowUp'?1:-1);
  if(k==='ArrowLeft'||k==='ArrowRight'){
    let pos=bound(input.selectionStart+(k==='ArrowLeft'?-1:1),0,input.value.length);input.setSelectionRange(pos,pos);input.focus();return;
  }
  if(k==='Tab')return completeCmd(input);
  if(k==='Backspace')return writeKey(input,k);
  if(k==='Space')k=' ';
  if(k.length!==1)return toast('该功能键在当前练习中没有绑定。');
  if(!direct){
    if(ui.shift&&shifted[k])k=shifted[k];
    else if(ui.caps!==ui.shift)k=k.toUpperCase();
  }
  writeKey(input,k);ui.shift=false;$$('.key.Shift').forEach(el=>el.classList.remove('held'));
}
let pointerPos=[.72,.64];
function drawPointer(){
  const p=$('#virtualPointer');if(!p)return;
  p.style.left=pointerPos[0]*100+'%';p.style.top=pointerPos[1]*100+'%';
}
function mountMouse(){
  const pad=$('#touchPad'),screen=$('#glass');if(!pad||!screen)return;
  drawPointer();let last=null;
  screen.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||!hasMouse(current())||!$('#virtualPointer'))return;
    const rect=screen.getBoundingClientRect();pointerPos=[bound((e.clientX-rect.left)/rect.width,0,.99),bound((e.clientY-rect.top)/rect.height,0,.99)];drawPointer();screen.classList.add('following');
  });
  screen.addEventListener('pointerleave',()=>screen.classList.remove('following'));
  pad.onpointerdown=e=>{
    if(!hasMouse(current()))return fail('请连接鼠标。');
    pad.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY];e.preventDefault();
  };
  pad.onpointermove=e=>{
    if(!last)return;
    pointerPos[0]=bound(pointerPos[0]+(e.clientX-last[0])*3.2/screen.clientWidth,.005,.98);
    pointerPos[1]=bound(pointerPos[1]+(e.clientY-last[1])*2.6/screen.clientHeight,.005,.98);
    last=[e.clientX,e.clientY];drawPointer();
  };
  pad.onpointerup=pad.onpointercancel=()=>{last=null};
  pad.onwheel=e=>{if(!hasMouse(current()))return;e.preventDefault();($('.termOut')||screen).scrollTop+=e.deltaY};
}
function mouseClick(n){
  if(!hasMouse(n))return fail('先连接鼠标。');
  const p=$('#virtualPointer');if(!p)return fail('请先接入显示器并开机。');
  const r=p.getBoundingClientRect(),el=document.elementFromPoint(r.left+3,r.top+3)?.closest('#glass button, #glass input, #glass textarea, #glass .termOut');
  if(!el)return toast('请将指针移到显示器上的按钮。');
  el.focus({preventScroll:true});el.click();
}
const kvmActions={
  station(n){stationDialog(n)},
  saveKvm(n,mode){
    const keys=['display','keyboard','mouse'].filter(k=>$('#dev-'+k).checked);
    commit('已更新本地外设',()=>{
      n.display=n.mouse=n.keyboard=false;attachPeripherals(n,keys);
      if(mode==='go')Object.assign(ui,{view:'console',remote:false,drawer:'',focus:false});
    });
  },
  startKVM(n){
    if(!kvm(n))return stationDialog(n);
    go('console',{real:false});
  },
  startPower(n){powerAction(n,false,ui.remote)},
  restart(n){powerAction(n,true,ui.remote)},
  usbSetup(n){usbDialog(n)},
  reimage(n){usbDialog(n,true)},
  checkISO(n){
    const image=txt('iso'),h=mediaHolder();if(h?.boot==='installing')return fail('其他主机正在安装，请等待完成。');
    commit('镜像摘要校验通过',()=>{
      if(h)h.usb=false;
      state.usb={image,verified:true,ready:false};
    },{silent:true});usbDialog(n);
  },
  writeUSB(n){
    if(!state.usb.verified||txt('iso')!==state.usb.image)return fail('镜像已变化，请重新校验。');
    commit('已写入可启动 U 盘',()=>{state.usb.ready=true});usbDialog(n);
  },
  attachUSB(n){
    const prev=mediaHolder();if(prev&&['install','installing'].includes(prev.boot))return fail(prev.name+' 正在使用安装介质。先退出安装程序。');
    if(!state.usb.ready)return fail('请先制作启动盘。');
    commit('U 盘已连接 '+n.name,()=>{if(prev)prev.usb=false;n.usb=true;ui.step=-1});
  },
  eject(n){
    if(n.boot==='installing')return fail('请等待安装完成再拔出介质。');
    commit('已拔出 U 盘',()=>{n.usb=false;if(n.boot==='install'&&n.installSource==='usb')n.boot='post'});
  },
  kbd(n,k){sendKey(n,k)},
  mouseClick(n){mouseClick(n)},
  mouseBack(n){if(hasMouse(n))sendKey(n,'Escape');else fail('先接入鼠标。')},
  boot(n,k){chooseBoot(n,k)},
  makeRaid(n){
    const mode=txt('raidLevel');
    if(n.os&&mode!==n.raidMode)return confirmLab('重建阵列','<p>该操作将移除当前节点的模拟系统和存储配置。</p>',()=>formatRaid(n,mode),'重建',true);
    formatRaid(n,mode);
  },
  osSettings(n){osSettings(n)},installOS(n){startInstall(n)},
  firstBoot(n){
    if(!n.os||n.boot!=='installed')return fail('请先完成安装。');
    commit('已从 VD0 启动 Linux',()=>{n.usb=false;n.virtualISO='';n.boot='linux';ui.drawer='';ui.terminalDraft='';eventMsg(n,'GRUB → kernel / initramfs → systemd')});
  },
  reinstall(n){
    if(!hasUSB(n)&&!n.virtualISO)return usbDialog(n);
    sendKey(n,'F12');
  }
};
