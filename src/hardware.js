const kit={
  usb:['U 盘','外设','16 GB · USB 3.0','将经校验的 Ubuntu Server 镜像写入 U 盘，再接入前置 USB 口。'],
  cat:['RJ45 网线','线材','Cat 6 · 2 m','接入 Cisco 交换机。eno4 用于管理，IMM2 专口用于带外管理。'],
  optic:['光纤跳线','线材','OM3 · LC-LC 双芯','两端需要匹配的 10G-SR 收发模块。双芯跳线连接 TX 与对端 RX。'],
  sfp:['光模块','部件','SFP+ · 10GBASE-SR','将 SR 模块插入服务器和 Dell 交换机，再连接 LC 双芯多模光纤。'],
  power:['电源线','线材','IEC C13 · PDU','两个 PSU 可分别接到 A、B 路 PDU。主机关闭时，任一路电源仍可为 IMM2 供电。'],
  display:['显示器','外设','VGA · 1920 × 1080','显示本地 POST、UEFI 启动菜单和系统终端。'],
  keyboard:['键盘','外设','USB · 功能键','使用 F1 进入固件配置，F12 打开一次性启动菜单。'],
  mouse:['鼠标','外设','USB · 双键','移动虚拟指针，点击屏幕上的启动项和安装按钮。'],
  serial:['串口线','线材','USB-A / Micro-USB','从节点连接 Dell Console，按原记录使用 /dev/ttyUSB0 和 115200。'],
  vga:['VGA 线','线材','DE-15 · 1.5 m','连接后置视频接口与工作站显示器。'],
  esd:['防静电腕带','工具','ESD · 接地','在断电维护时佩戴并正确接地，减少静电放电对板卡和内存的损害。'],
  driver:['螺丝刀','工具','十字 · PH2','拆装上盖、散热器和 PCIe 支架。模拟器将固定螺钉的操作合并到部件拆装中。'],
  disk:['SAS 硬盘','部件','2.5 英寸 · 600 GB','装入空闲托架。系统镜像阵列使用 01、02 盘位。'],
  raid:['RAID 卡','部件','ServeRAID · 12 Gb/s','通过 SAS 线缆连接背板，为系统提供虚拟磁盘。故障练习提供经过验证的备用卡。'],
  ram:['内存条','部件','16 GB · DDR4 ECC','插入处理器对应的空闲 DIMM 槽。两路尽量对称分配。'],
  nic:['万兆网卡','部件','PCIe · 双口 SFP+','第一个光口 enp17s0f0 用于 MPI 计算网络。'],
  fan:['风扇模组','部件','双路机箱 · 6 组','从机箱前部向后部建立气流，维护后检查全部模组是否复位。']
};
const guideSteps=[
  ['硬件检查','检查处理器、内存和硬盘，确认 RAID 控制器能识别磁盘。','开始检查','scanHW','scan'],
  ['合盖与接通电源','装回机箱上盖，连接电源模块至机柜 PDU。','连接电源','psuSetup','plug'],
  ['制作并插入启动盘','校验系统镜像，写入 U 盘并插到当前节点。','准备 U 盘','usbSetup','usb'],
  ['安装操作系统','接好键鼠和显示器。用 F1 建立阵列，按 F12 从 U 盘启动。','进入控制台','startKVM','monitor'],
  ['连接管理网与计算网','用 RJ45 网线连接 eno4 和 Cisco，用万兆光纤连接 Dell。','开始布线','view:wire','network'],
  ['配置 IP 地址','按两个网段填写静态地址，默认路由只走 eno4。','配置地址','address','sliders'],
  ['初始化软件环境','统一用户和时间，建立 SSH 互信，安装编译器、OpenMPI 和 OpenBLAS。','初始化环境','initialize','terminal'],
  ['设置带外管理','将 IMM2 专口接入隔离网络，验证关机后仍可管理硬件。','配置 IMM2','view:bmc','bmc'],
  ['配置 Slurm 调度','选择节点并同步 MUNGE，生成配置，启动控制器与计算服务。','部署 Slurm','view:slurm','jobs'],
  ['提交与验证作业','至少运行一次覆盖该节点的作业，查看分配和输出。','提交作业','queue','play']
];
function guide(n){
  const done=progress(n),count=done.filter(Boolean).length,active=ui.step>=0?ui.step:done.findIndex(d=>!d);
  let steps=guideSteps.map(([title,desc,cta,cmd,ico],i)=>{
    if(i===0&&n.fault){desc='控制器没有识别到磁盘。检查背板与线束，使用备用控制卡交叉验证。';cta='排查 RAID';cmd='faultHelp';ico='wrench'}
    if(i===2&&state.usb.ready&&!n.usb){desc='启动盘已就绪。将它从其他机器拔下，再插到当前节点。';cta='插入启动盘'}
    if(i===3&&n.os&&!linux(n)){desc='系统已写入，检查电源和磁盘启动项。';cta='检查启动项'}
    if(i===5&&n.mg&&!online(n)){desc='地址已保存。检查电源、交换机、光模块及 VLAN。';cmd='view:wire';cta='检查链路'}
    return `<div class="step ${done[i]?'done':''} ${i===active?'current':''}"><button class="stepBtn" data-act="step:${i}" aria-expanded="${i===active}"><span class="stepNo">${done[i]?icon('check',15):i+1}</span><span>${title}</span>${i===active?icon('up',15):icon('down',15)}</button>${i===active?`<div class="stepInfo"><p>${desc}</p>${act(cmd,cta,done[i]?'':'primary',ico)}</div>`:''}</div>`;
  }).join('');
  return `<div class="guideHead">${paneTitle('装机向导','checklist')}<div class="progressLabel"><span>${safe(n.name)} · 实验进度</span><b>${count} <span>/ 10</span></b></div><div class="progress"><i style="width:${count*10}%"></i></div></div>
  <div class="paneScroll guideSteps">${count===10?note('该节点已通过装机与调度验证。','good','circlecheck'):''}${steps}</div>
  <div class="guideFoot">${act('cover',n.cover?'打开机箱':'盖上机箱','','cube')+act('power',n.on?'关机':'开机',n.on?'dangerSoft':'','power')}</div>`;
}
function hardware(n){return viewportMarkup(n)+tray(n)}
function tray(n){
  return `<div id="tray"><div class="trayTop"><h2>${icon('toolbox',19)}工具与耗材</h2><div class="trayTabs">${[['all','全部'],['线材','线材'],['部件','部件'],['外设','外设'],['工具','工具']].map(([k,t])=>act('tray:'+k,t,k===ui.tray?'active':'')).join('')}</div><div class="trayArrows">${ib('scrollTray:-1','left','向左浏览')+ib('scrollTray:1','right','向右浏览')}</div></div>
   <div class="trayItems">${Object.entries(kit).filter(([,item])=>ui.tray==='all'||item[1]===ui.tray).map(([key,[name,,spec]])=>`<button type="button" class="tool" draggable="true" title="${spec} · 单击使用或拖到服务器" data-act="tool:${key}" data-tool="${key}">${art(key)}<span>${name}</span>${({usb:n.usb,display:n.display,keyboard:n.keyboard,mouse:n.mouse,esd:n.esd,power:powered(n),serial:n.serial})[key]?'<i class="equipped"></i>':''}</button>`).join('')}</div></div>`;
}
function faceShortcuts(n){
  const rear=ui.camera==='rear';
  let rows=rear?[['ac2','PSU 2'],['ac1','PSU 1'],['fiber2','SFP+ 2'],['fiber','SFP+ 1'],['eno4','eno4'],['eno3','eno3'],['eno2','eno2'],['eno1','eno1'],['kbd','USB 1'],['mouse','USB 2'],['vga','VGA'],['imm','IMM2']]:[...range(8).map(i=>['disk'+i,'盘 '+pad(i)]),['vgaF','VGA'],['usb','USB 1'],['usbAux','USB 2'],['power','电源键']];
  return `<div class="facePorts">${rows.map(([k,t])=>act('part:'+k,t,ui.part===k?'pressed':'')).join('')}</div>`;
}
function partInfo(n,key){
  const i=+(key.match(/\d+$/)||[0])[0],kind=key.replace(/\d+$/,'');
  let info={
    disk:['SAS 硬盘 '+pad(i),'disk','2.5 英寸 · 600 GB · 10K RPM','独立的热插拔盘位。为便于教学，拆装练习在断电后进行。'+(i<=(n.raidMode==='10'?4:2)?' 此盘位用于系统阵列。':' 可作为数据盘或备用盘。')],
    cpu:['处理器 '+i,'cpu','Xeon E5 · 6 核 / 12 线程','双路处理器共享一套操作系统。每颗 CPU 有自己的本地内存，NUMA 节点属于这台机器。拆 CPU 前先取下散热器。'],
    sink:['CPU '+i+' 散热器','sink','铜底座 · 铝制散热鳍片','通过风扇气流带走处理器热量。拆卸后可点选下方 CPU，装回时模拟重新涂布导热材料并交叉紧固。'],
    ram:['DIMM '+pad(i),'ram','DDR4 ECC · 16 GB / 条','此槽连接 CPU '+(i>12?2:1)+'。按通道对称安装，容量变化后需重新核对 Slurm 的 RealMemory。'],
    fan:['风扇模组 '+pad(i),'fan','系统风扇 · 风道 '+(i>3?'B':'A'),'将冷风从前方硬盘区送向内存、CPU 和 PCIe 区。开盖会影响设计风道。'],
    psu:['电源模块 '+i,'power','750 W · 冗余电源','接入交流电后，管理控制器可以先于主机运行。拆卸前需断开两路电源。'],
    riser:['PCIe 转接板 '+i,'nic','PCI Express 3.0','为扩展卡提供横向安装空间。拆转接板前先取下对应扩展卡。'],
    ac:['电源输入 '+i,'power','IEC C14 · '+(n.ac[i-1]?'已连接 PDU '+(i===1?'A':'B'):'未连接'),'在本实验中，A、B 路分别对应两组独立 PDU。'],
  }[kind]||{
    case:['2U 机箱','rack','System x3650 M5 · 结构参考','包含前置磁盘笼、主板、风扇墙、扩展槽和双路热插拔电源。可旋转或切换到前后面板。'],
    cover:['机箱上盖','rack','滑动锁扣 · 导流盖','断开两路电源后可打开上盖。主机运行时可用透视模式检查内部布局。'],
    raid:['RAID 控制器','raid','ServeRAID · SAS 12 Gb/s','连接硬盘背板，在 UEFI 中创建虚拟磁盘。'+(n.fault?' 本机未检测到磁盘，请使用备用卡交叉验证。':' 本练习支持 RAID 1 和 RAID 10。')],
    backplane:['SAS 硬盘背板','disk','8 个 2.5 英寸盘位','负责向硬盘分配供电并连接 SAS 控制器。排查无盘故障时，还要检查线缆、控制器和阵列配置。'],
    cables:['SAS 与供电线束','serial','内部线束 · Mini-SAS','背板与控制器之间的数据通道。开启自检前确认连接器已锁定且线缆不影响风道。'],
    board:['服务器主板','rack','双路 CPU · 24 个内存槽','主板连接处理器、内存与 PCIe 设备，承载启动固件和 IMM2 芯片。可从部件清单选择被遮挡的插槽。'],
    immchip:['IMM2 管理芯片','nic','BMC · 由待机电源供电','专用 RJ45 端口独立于主机 Linux 网卡。连接受控的管理网后可以查看传感器和事件日志。'],
    nic:['万兆网卡','nic','双口 SFP+ · PCIe','enp17s0f0 连接计算网，enp17s0f1 留作扩展。两个光口需要分别安装收发模块。'],
    battery:['主板电池','cpu','RTC · 纽扣电池','主机完全断电时维持实时时钟。时间错误可能影响认证与日志排查。'],
    usb:['前置 USB 1','usb','USB-A · 启动介质','连接制作好的 U 盘，重启并按 F12 选择一次性启动。'],
    usbAux:['前置 USB 2','serial','USB-A · 串口转接','连接 Dell 交换机的 Micro-USB Console 口。'],
    vga:['后置 VGA','display','DE-15 · 本地视频输出','连接 KVM 显示器，观察自检、引导和系统控制台。'],
    vgaF:['前置 VGA','vga','可选 · DE-15','前部现场维护视频口。本练习的 KVM 使用后置 VGA 连接。'],
    kbd:['后置 USB 1','keyboard','USB 3.0 · 键盘','连接虚拟键盘，使用 F1、F12、方向键和回车。'],
    mouse:['后置 USB 2','mouse','USB 3.0 · 鼠标','连接虚拟鼠标，使用触控区移动和点击指针。'],
    power:['前面板电源键','power',statusText(n),'接电并合盖后按下电源键启动主机。'],
    locate:['定位指示灯','rack','蓝色 UID · '+(n.locate?'点亮':'熄灭'),'用于在机架中识别目标主机。可从前面板或 IMM2 控制。']
  }[key];
  if(allJacks.includes(key)){
    let fiber=optJack(key),imm=key==='imm';
    info=[nicName[key]+(imm?' 专口':fiber?' 光口':' 电口'),fiber?'sfp':'cat',fiber?'10 GbE · SFP+':'1 GbE · RJ45',imm?'连接 Cisco 的独立带外 VLAN。即使主机操作系统没有启动，也可登录管理界面。':key==='eno4'?'连接 Cisco 管理网，承载 SSH、软件安装与 Slurm 控制流量。':key==='fiber'?'连接 Dell 计算网。先在两端插入 10G-SR 模块，再连接多模光纤。':'备用接口，可接线和验证物理连接。本实验的默认 IP 配置只使用 eno4 和 enp17s0f0。'];
  }
  let [title,image,spec,desc]=info||[key,'rack','服务器组件','在部件清单中查看。'];
  return {title,image,spec,desc,removable:partKeys.includes(key)};
}
function partPane(n,key){
  let p=partInfo(n,key),extra='',actions='',wired=n.wires[key],idx=slotIdx(key);
  if(p.removable){
    let has=n.parts[key];
    extra=kv('安装状态',pill(has?'已安装':'空槽',has?'success':''));
    if(key.startsWith('disk'))extra+=kv('当前磁盘',disks(n)+' / 8 块');
    if(key.startsWith('ram'))extra+=kv('内存总量',memory(n)+' GB');
    if(key==='raid'&&n.fault)actions+=act('faultHelp','排查磁盘识别故障','wide primary','wrench');
    if(serviceKind(key))actions+=act('service:'+key,has?'手动拆下':'手动安装','wide primary','hand');
    else if(n.cover||powered(n)||n.on||!n.esd)actions+=act('maintenance','进入维护状态','wide '+(!n.fault?'primary':''),'wrench');
    if(!serviceKind(key))actions+=act('partChange:'+key,has?'拆下部件':(key==='raid'&&n.fault?'安装备用控制卡':'安装部件'),'wide '+(has?'':'primary'),has?'minus':'plus');
    if(key.startsWith('sink'))actions+=act('part:cpu'+key.slice(-1),'查看下方处理器','wide','cpu');
    if(key.startsWith('cpu'))actions+=act('part:sink'+key.slice(-1),'查看对应散热器','wide','layers');
  }else if(allJacks.includes(key)){
    extra=kv('线缆',wired?swName[wired.sw]+' P'+wired.port:'未连接');
    if(wired)extra+=kv('所属 VLAN',vlanFor(wired));
    if(optJack(key))actions+=act('transceiver:'+key,n.sfp[idx]?'拔出光模块':'插入 SR 光模块','wide','plug');
    actions+=wired?act('unwire:'+key,'断开连接','wide','cable'):act('wireFrom:'+key,'连接到交换机','primary wide','cable');
    if(key==='imm')actions+=act('view:bmc','打开带外管理','wide','bmc');
  }else{
    let z=({usb:'usbSetup',usbAux:'serial',vga:'station',vgaF:'station',kbd:'station',mouse:'station',power:'power',locate:'identify',immchip:'view:bmc',cover:'cover',case:'cover',board:'allparts'})[key]||'psuSetup';
    actions+=act(z,({cover:n.cover?'打开上盖':'装回上盖',power:n.on?'关机':'开机',usbSetup:'管理启动盘',station:'连接 KVM',serial:'连接串口线','view:bmc':'带外管理',identify:'切换定位灯',allparts:'部件清单',psuSetup:'管理电源线'})[z],'wide primary');
  }
  return paneTitle('部件详情','cube','partBack')+`<div class="paneScroll panelBody"><div class="detailArt gridbg">${art(p.image)}</div><h2>${p.title}</h2><p class="muted">${p.spec}</p><p>${p.desc}</p>${extra}${p.removable?kv('维护条件',!n.cover&&!powered(n)&&n.esd?'已就绪':'断电 · 开盖 · 防静电'):''}<div class="stack">${actions}${act('partBack','返回装机向导','wide ghost','checklist')}</div></div>`;
}
function showPart(key){
  if(!key)return;closeDialog();ui.part=key;ui.focus=false;
  if(innerWidth<=1020)ui.drawer='side';
  render();let p=$('.paneScroll');if(p)p.scrollTop=0;
}
function allPartsDialog(n,filter=''){
  const groups=[
    ['内置组件',['cpu1','sink1','cpu2','sink2','nic','raid','backplane','cables','riser1','riser2','psu1','psu2','battery','board','immchip']],
    ['前置盘位',range(8).map(i=>'disk'+i)],['风扇',range(6).map(i=>'fan'+i)],
    ['前后面板',['usb','usbAux','power','locate','vgaF','vga','kbd','mouse',...allJacks,'ac1','ac2']],
    ['内存插槽',range(24).map(i=>'ram'+i)]
  ];
  const content=groups.map(([title,items])=>{
    let filtered=items.filter(k=>!filter||k.startsWith(filter));
    if(!filtered.length)return '';
    return section(title,'<div class="partsGrid">'+filtered.map(key=>{
      let p=partInfo(n,key),off=p.removable&&!n.parts[key];
      return act('choosePart:'+key,'<i class="led '+(off?'off':key==='raid'&&n.fault?'amber':'on')+'"></i>'+p.title+(off?' · 空':''),'slot '+(off?'blank':''));
    }).join('')+'</div>');
  }).join('');
  dialog('部件与接口清单 · '+n.name,content,act('close','关闭'),'large');
}
function setupPower(n){
  dialog('机箱与供电',`<div class="product">${art('power')}<div><h3>${n.name} · 双电源</h3><p>PSU 1 接 A 路，PSU 2 接 B 路</p></div></div>
  ${check('coverSet','装回机箱上盖',true)}${check('psuA','PSU 1 · PDU A'+(!n.parts.psu1?' （模块已拆下）':''),n.parts.psu1&&(n.ac[0]||!powered(n)),!n.parts.psu1)}${check('psuB','PSU 2 · PDU B'+(!n.parts.psu2?' （模块已拆下）':''),n.parts.psu2&&(n.ac[1]||!powered(n)),!n.parts.psu2)}
  ${note('合盖并接电后，IMM2 进入待机。按电源键才会启动主机。检修内部组件时请先关机并拔下所有电源线。')}`,act('close','取消')+act('savePower','应用供电设置','primary','plug'),'compact');
}
function inspectDialog(n){
  const err=hardwareError(n);
  const results=[
    ['处理器与散热',cpus(n)+' 路 · '+threads(n)+' 线程',cpus(n)===2&&n.parts.sink1&&n.parts.sink2],
    ['内存',''+dimms(n)+' 条 · '+memory(n)+' GB',range(12).some(i=>n.parts['ram'+i])&&range(12,13).some(i=>n.parts['ram'+i])],
    ['磁盘阵列',storageError(n)?'检查连接':disks(n)+' × 600 GB SAS',!storageError(n)],
    ['风扇墙',fans(n)+' / 6 组',fans(n)===6],
    ['万兆网卡',n.parts.nic?'双口 SFP+':'未安装',n.parts.nic&&n.parts.riser1&&n.parts.riser2],
    ['冗余电源',(+n.parts.psu1+ +n.parts.psu2)+' 个模块',n.parts.psu1||n.parts.psu2]
  ];
  dialog('硬件检查 · '+n.name,results.map(([t,v,yes])=>kv(icon(yes?'circlecheck':'alert',17,yes?'green':'amber')+t,v)).join('')+note(err||'装配检查通过。开机后还需完成 POST 和逻辑盘检查。',err?'warn':'good',err?'alert':'circlecheck'),act('close','返回')+(err?act(n.fault?'faultHelp':'allparts','排查部件','primary','wrench'):act('psuSetup','合盖并接电','primary','plug')));
}
function togglePart(n,k,options={}){
  if(!partKeys.includes(k))return;
  if(n.on||powered(n)||n.cover||!n.esd)return fail('请先进入维护状态，关机、拔下电源、打开机盖并佩戴防静电腕带。');
  let has=n.parts[k],last=k.slice(-1);
  if(k.startsWith('cpu')&&has&&n.parts['sink'+last])return fail('先拆下 CPU '+last+' 的散热器。');
  if(k.startsWith('sink')&&!has&&!n.parts['cpu'+last])return fail('请先装回对应处理器。');
  if(k==='nic'&&has&&(n.wires.fiber||n.wires.fiber2||n.sfp.some(Boolean)))return fail('先拔下两路光纤和 SFP+ 模块。');
  if(k==='riser1'&&has&&n.parts.raid||k==='riser2'&&has&&n.parts.nic)return fail('请先拆下该转接板关联的'+(k==='riser1'?' RAID 控制卡。':'万兆网卡。'));
  if(!has&&(k==='raid'&&!n.parts.riser1||k==='nic'&&!n.parts.riser2))return fail('请先安装对应的 PCIe 转接板。');
  if(k==='backplane'&&has&&(n.parts.cables||disks(n)))return fail('拆背板前请先取下硬盘与 SAS 线束。');
  let name=partInfo(n,k).title;
  return commit((has?'已拆下 ':'已安装 ')+(k==='raid'&&n.fault&&!has?'备用控制器':name),()=>{
    n.parts[k]=!has;n.checked=false;ui.step=-1;
    if(k==='raid'&&!has&&n.fault){n.fault=false;eventMsg(n,'更换备用 RAID 控制器后，物理盘可枚举。请重新检查。')}
    if(k.startsWith('ram')||k.startsWith('cpu'))n.conf=false;
    if(has)n.removed.push(k);else n.removed=n.removed.filter(x=>x!==k);
    eventMsg(n,(has?'拆下 ':'安装 ')+name);
  },options);
}
function maintenance(n,after){
  const apply=()=>{commit('已切断主机与待机供电，打开上盖，佩戴腕带',()=>{
    if(n.on)switchHost(n,false);
    n.ac=[false,false];n.cover=false;n.esd=true;n.locate=false;ui.xray=false;setCamera('inside',false);
  });after?.()};
  if(n.on||powered(n))confirmLab('进入断电维护',`<p>将关闭 ${n.name}、拔下两路电源、打开上盖并佩戴防静电腕带。远程管理会暂时离线，运行中的作业会中止。</p>`,apply,'关机并维护');
  else apply();
}
function powerAction(n,post=false,remote=false){
  if(remote&&!bmcOnline(n))return fail('IMM2 当前离线。');
  if(n.on&&!post){
    return confirmLab('关闭 '+n.name,'<p>关闭模拟主机，进行中的任务将中止。保留交流待机电源时仍可通过 IMM2 管理。</p>',()=>commit(n.name+' 已关机',()=>switchHost(n,false)),'确认关机',true);
  }
  let err=powerError(n);
  if(err)return dialog('启动前检查',note(err,'warn','alert'),act('close','返回')+act(n.fault?'faultHelp':(!n.cover||!powered(n))?'psuSetup':'scanHW','处理问题','primary'),'compact');
  let run=()=>commit(post?'已重启到 POST':'主机已开机',()=>{ui.kmenu=0;return switchHost(n,true,post)});
  if(n.on&&runningOn(n))confirmLab('重启主机','<p>重启会中止当前作业，继续重启吗？</p>',run,'重启',true);
  else run();
}
function useTool(n,key){
  if(!kit[key])return;
  if(serviceTypes[key])return openService(n,key);
  const [title,,spec,desc]=kit[key];
  if(key==='usb')return usbDialog(n);
  if(key==='power')return setupPower(n);
  if(['display','keyboard','mouse','vga'].includes(key))return stationDialog(n,key);
  const action=({cat:'cableMode:cat',optic:'cableMode:optic',sfp:'choosePart:fiber',esd:'esd',driver:'maintenance',serial:'serial',raid:'choosePart:raid',nic:'choosePart:nic'})[key];
  const label=({cat:'选择电口',optic:'选择光口',sfp:'定位光口',esd:n.esd?'取下腕带':'佩戴腕带',driver:'进入维护状态',serial:n.serial?'拔下串口线':'接入 Dell Console',raid:'查看控制器',nic:'查看网卡'})[key];
  dialog(title,`<div class="product">${art(key)}<div><h3>${spec}</h3><p>${n.name}</p></div></div><p>${desc}</p>`,act('close','返回')+act(action,label,'primary'),'compact');
}
const hardwareActions={
  step(n,i){ui.step=+i===ui.step?-1:+i;render();$('.step.current')?.scrollIntoView({block:'nearest'})},
  scanHW(n){commit(hardwareError(n)?'硬件检查发现异常':'硬件检查通过',()=>{n.checked=!hardwareError(n);ui.step=-1;eventMsg(n,hardwareError(n)||'硬件检查通过')},{silent:true});inspectDialog(n)},
  psuSetup(n){setupPower(n)},
  savePower(n){
    let closed=$('#coverSet').checked,a=$('#psuA').checked,b=$('#psuB').checked;
    if(!closed&&(a||b))return fail('本练习需先合上上盖再通电。');
    if(n.on&&(!closed||!(a||b)))return fail('先关闭主机，再断开全部电源。');
    commit(!a&&!b?'已断开电源':a&&b?'已接通 A、B 两路电源':'已接通单路电源',()=>{
      n.cover=closed;n.ac=[a,b];if(closed)n.esd=false;if(!powered(n))n.locate=false;
      Object.assign(ui,{xray:false,part:'',step:-1,exploded:false});
    });
  },
  camera(n,mode){
    ui.part='';ui.xray=!!n.cover&&(mode==='inside'||mode==='top');ui.exploded=false;setCamera(mode);
    if(ui.xray)toast('机盖保持闭合，正在透视内部。');
  },
  cover(n){
    if(n.cover&&powered(n))return maintenance(n);
    commit(n.cover?'已打开上盖':'已合上机箱',()=>{n.cover=!n.cover;if(n.cover)n.esd=false;ui.xray=false;ui.exploded=false;ui.part='';setCamera('inside',false)});
  },
  power(n){powerAction(n)},
  maintenance(n){maintenance(n)},
  esd(n){commit(n.esd?'已取下防静电腕带':'已佩戴接地腕带',()=>{n.esd=!n.esd})},
  faultHelp(n){
    dialog('故障排查 · 安装程序找不到磁盘',`<p>原交接记录仅能确定第三台机器装机时看不到硬盘。本练习模拟控制卡故障，现场还需排查驱动和逻辑盘配置。</p>
    ${kv('背板',n.parts.backplane?'已安装':'缺失')+kv('SAS 线束',n.parts.cables?'已接好':'断开')+kv('物理盘',disks(n)+' 块')+kv('控制器',n.parts.raid?'未枚举磁盘':'已拆下')}
    ${note('先进入断电维护，拆下 RAID 卡，再点击“安装备用控制卡”。装好后返回向导重新检查，开机按 F1 创建阵列。','warn','wrench')}`,act('close','返回')+act('fixStart','定位控制卡并维护','primary','wrench'));
  },
  fixStart(n){closeDialog();ui.view='hardware';maintenance(n,()=>showPart('raid'))},
  part(n,key){showPart(key)},partBack(){ui.part='';ui.drawer='';render()},
  allparts(n,filter){allPartsDialog(n,filter)},
  choosePart(n,k){
    ui.view='hardware';setCamera(allJacks.includes(k)||['kbd','mouse','vga','ac1','ac2'].includes(k)?'rear':['usb','usbAux','locate','power','vgaF'].includes(k)?'front':'inside',false);
    ui.xray=n.cover&&ui.camera==='inside';showPart(k);
  },
  service(n,k){openService(n,k)},
  partChange(n,k){if(serviceKind(k))return openService(n,k);togglePart(n,k)},
  tool(n,key){useTool(n,key)},
  tray(n,key){ui.tray=key;render();$('.trayItems').scrollLeft=0},
  scrollTray(n,x){$('.trayItems').scrollBy({left:+x*Math.max(220,$('.trayItems').clientWidth*.73),behavior:'smooth'})},
  zoom(n,a){changeZoom(a==='one'?0:a==='in'?.2:-.2)},
  home(n){ui.exploded=false;ui.xray=false;setCamera('inside')},
  labels(){ui.labels=!ui.labels;render()},
  explode(n){ui.exploded=!ui.exploded;ui.xray=ui.exploded&&n.cover;setCamera('inside')},
  focus(){ui.focus=!ui.focus;render()},
  identify(n){if(!powered(n))return fail('定位灯需要待机供电。');commit(n.locate?'已熄灭定位灯':'已点亮蓝色定位灯',()=>{n.locate=!n.locate;eventMsg(n,'UID 灯 '+(n.locate?'点亮':'熄灭'))})}
};
document.addEventListener('dragstart',e=>{let item=e.target.closest('[data-tool]');if(item){e.dataTransfer.setData('text/plain','kit:'+item.dataset.tool);e.dataTransfer.effectAllowed='copy'}});
document.addEventListener('dragover',e=>{if(e.target.closest('#workbench'))e.preventDefault()});
document.addEventListener('drop',e=>{
  if(!e.target.closest('#workbench'))return;
  e.preventDefault();const val=e.dataTransfer.getData('text/plain');
  if(!val.startsWith('kit:')||!Object.hasOwn(kit,val.slice(4)))return;
  const id=hitAt(e),key=val.slice(4),n=current();
  if((key==='cat'||key==='optic')&&allJacks.includes(id)){
    if((key==='optic')!==optJack(id))return fail('线缆与接口不匹配，请核对光口和电口。');
    return wireActions.wireFrom(n,id);
  }
  if(key==='sfp'&&optJack(id)&&!n.sfp[slotIdx(id)])return wireActions.transceiver(n,id);
  if(serviceTypes[key])return openService(n,id?.startsWith(key)&&partKeys.includes(id)?id:key);
  if(id?.startsWith(key)&&partKeys.includes(id)&&!n.parts[id])return togglePart(n,id);
  useTool(n,key);
});
