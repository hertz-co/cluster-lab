const tutorials=[
  ['从哪里开始','离线机架右侧列出装机检查项。较窄屏幕点顶栏的清单图标打开当前面板。左侧切换节点，下方“实验场景”可从双机交接现场或已部署的三节点环境开始。','view:hardware','进入装机工作台'],
  ['开盖与硬件维护','拖动模型旋转，按住 Shift 拖动平移，滚轮缩放。图层按钮切换爆炸视图，标签按钮可隐藏引线。点选零件或打开部件清单，在关机、拔掉全部电源、佩戴接地腕带后拆装。CPU 必须先拆散热器。','allparts','查看部件清单'],
  ['用鼠标装拆硬盘、内存、风扇和电源','点机箱右上角的“手动装拆”，选择部件与槽位。空槽可安装，已有部件可拆下。按提示断电并佩戴腕带。点击硬盘释放钮，沿导轨拖动托架，再合上拉手。安装内存要打开左右卡扣，横向对准缺口，再向下拖动并压紧两端。滑块可停在任意行程，按钮也能逐步操作。未完成就退出或换槽会放弃这次移动，完成后可在机架中撤销。','service:disk','手动装拆'],
  ['第三台服务器不识别磁盘','选中第三台服务器，依次检查背板、SAS 线束、物理盘与控制卡。进入维护状态，拆下控制卡后使用备用卡交叉验证，然后回到向导重新检查。真实交接记录只确认安装程序未见磁盘。模拟故障仅代表一种可能。','faultNode','选择第三台'],
  ['用 U 盘准备 Linux','检查硬件并合盖接电。选择 U 盘，校验 Ubuntu Server 镜像，写入并插入服务器。连接显示器和键鼠后开机。按 F1 建立 RAID 1 或 RAID 10，再按 F12 选 U 盘，核对目标盘与用户，完成后移除介质、重启。重装已有系统可直接接入 U 盘，在控制台按 F12。','usbSetup','准备 U 盘'],
  ['管理网、计算网和带外网','管理口 eno4 接 Cisco P1–23。enp17s0f0 使用两端 SR 模块和双芯光纤，前两台参考 Dell P1、P3。交换机 1–5 号口初始在同一 VLAN。IMM2 另接 Cisco P25–47。可手动接线，也可按方案接线。点击已占用的端口可拔线。','netTab:patch','进入接线台'],
  ['手动编辑 Netplan','笔记本网关为 192.168.137.1，两个节点管理地址末位为 11、12。计算网用 192.168.4.0/24，不设置第二条默认路由。超过五台时需把新 Dell 端口纳入 VLAN 4。接好外网 WAN，进入终端核对 YAML 文件，先 generate 检查，再 try 暂时应用。','notebook:net','查看命令与配置文件'],
  ['初始化与通信验证','统一用户、UID/GID 和时间，确认主机名解析及 SSH 互信。在两台已启动的节点上用 iperf3 和 mpirun 复现双机检查。SSH 默认用户名不一致可能使无调度器的远程启动等待输入。','initialize','初始化环境'],
  ['不依赖 Linux 的管理通道','连接专用 IMM2 口，保持至少一路交流电源。配置 192.168.138.0/24 中的专用地址，完成模拟管理员初始化。可测试关机后读取传感器、定位主机，或挂载远程光驱并用虚拟 KVM 装机。','view:bmc','带外管理'],
  ['命令行安装 Slurm','在各节点安装 slurm-wlm、MUNGE，核对 CPU 拓扑和内存。准备相同的密钥和 slurm.conf，分别启动 slurmctld 和 slurmd。用 sinfo、scontrol ping 和 srun hostname 验证，再用 sbatch 提交任务。','notebook:slurm','查看部署命令'],
  ['HPL 和 HPCG 调优','在离线性能调优页对比矩阵、网格、线程和网络参数，或用编辑器修改 HPL.dat 和 hpcg.dat，提交脚本并读取结果。真实 Ubuntu 手册另含从源码编译和运行小算例的步骤。','notebook:perf','查看测试流程'],
  ['维护与交接','先排空要维护的计算节点，等待作业结束后关机。测试结束后可下载 Markdown 报告，包含地址、端口、调度状态、模拟结果与日志。右上角更多菜单提供撤销、实验存档与批量装机。','report','导出报告']
];
function manual(sectionKey='guide'){
  let body='';
  if(sectionKey==='guide'){
    body=`<p>离线机架用于拆装、布线、系统配置和性能估算。本地启动器提供独立的 Ubuntu 虚拟机，命令会在来宾系统中执行。两者共用接线，磁盘分开保存。${act('notebook:base','打开终端手册','tiny ghost','terminal')}</p><div class="tutorials">${tutorials.map(([t,d,cmd,b],i)=>`<details ${i===0?'open':''}><summary>${t}</summary><p>${d}</p>${act(cmd,b,'tiny ghost')}</details>`).join('')}</div>`;
  }else if(sectionKey==='plan'){
    body=`<h3>交接记录中的双机网络</h3><div class="tableWrap"><table><thead><tr><th>设备</th><th>管理网</th><th>万兆网</th><th>Dell 光口</th></tr></thead><tbody>
    <tr><td>ESX08 · node001</td><td>192.168.137.11</td><td>192.168.4.11</td><td>P1</td></tr>
    <tr><td>ESX09 · node002</td><td>192.168.137.12</td><td>192.168.4.12</td><td>P3</td></tr>
    <tr><td>管理笔记本</td><td>192.168.137.1</td><td>—</td><td>—</td></tr></tbody></table></div>
    <p>两台 Linux 主机以 eno4 接入 Cisco，以 enp17s0f0 接入 Dell。笔记本共享上网，集群内互联不需要外网。登录首台服务器应使用 ssh asc@192.168.137.11。</p>
    <h3>补充的教学设定</h3>
    <ul><li>第三台以 ESX10 / node003 表示。参考 IMM2、双路各六核与 24 个逻辑 CPU 的信息，机箱采用 Lenovo System x3650 M5 的近似布局。硬盘、内存和板卡为可操作的示意配置。</li>
    <li>笔记中交换机名称无法与具体型号可靠对应，计算交换机参照 Dell S4048-ON 的 48 个 SFP+ 口。串口速率沿用交接现场。Cisco 型号未提供，训练用 48 口二层设备。</li>
    <li>模拟 VLAN 137、4、138 分别用于管理、计算和带外。Cisco 划出两组端口，各保留 1 口作上行，支持 23 台双管理连接的服务器。未复刻任何真实口令。</li>
    <li>Ubuntu 版本、RAID 故障成因、专用带外网络、Slurm 及批量部署是补充练习。原有成果止于双机 MPI 验证。</li></ul>`;
  }else{
    body=`<h3>两种运行方式</h3><p><b>离线机架</b>包含部件与接口模型、模拟固件、浏览器 Bash 和一套分节点的练习文件系统。网络服务、SSH、调度及系统命令按实验场景模拟。性能调优页中的 HPL、HPCG 与功耗均为模型估计，不作实测数据。</p>
    <p><b>本地 Ubuntu</b>由启动器通过 QEMU 启动。预装的 24.04 有真实的 /etc、APT、systemd 与独立的持久磁盘。另一块虚拟盘可从 Ubuntu Server 22.04.5 U 盘引导，手动完成安装。该模式会执行你输入的命令，并可通过接线台的 WAN 上联访问外网。请用单独的实验凭据。</p>
    <p>虚拟机的网络随管理口和光口接线改变。虚拟 CPU、磁盘、网卡、时钟与机架的双路硬件不同。切换场景可能中断网络。原版程序在 QEMU 中的实测时间仅供验证，不能作为物理服务器的性能依据。</p>
    <p>离线实验状态保存在当前浏览器中。移动 HTML 文件、使用隐私模式或清理浏览器数据可能影响存档。不同访问地址的进度独立。使用本地存档保存不同阶段，并可下载 Markdown 格式报告。</p>
    <div class="row">${act('oss','网页第三方许可','ghost tiny','file')}</div><h3>参考手册</h3><p>以下官方文档需联网。真实虚拟机中下载程序和更新软件源也需要外网。</p>
    <ul class="sources">${[
      ['Lenovo System x3650 M5 · 硬件规格','https://lenovopress.lenovo.com/lp0068'],
      ['Lenovo · 安装与维护手册、F12 启动菜单','https://pubs.lenovo.com/x3650-m5-8871/x3650_m5_8871_isg.pdf'],
      ['Dell S4048-ON · 接口参考','https://www.dell.com/support/manuals/en-in/force10-s4048-on/s4048_on_install_pub_test/introduction?guid=guid-dffee64e-823e-4690-908e-e4db29f688fe&lang=en-us'],
      ['Netplan · 静态地址','https://netplan.readthedocs.io/en/stable/using-static-ip-addresses/'],
      ['Open MPI · SSH 启动','https://docs.open-mpi.org/en/main/launching-apps/ssh.html'],
      ['SchedMD · Slurm 管理快速入门','https://slurm.schedmd.com/quickstart_admin.html'],
      ['SchedMD · MPI 与 Slurm','https://slurm.schedmd.com/mpi_guide.html'],
      ['Netlib · HPL 调优与参数','https://netlib.org/benchmark/hpl/tuning.html'],
      ['HPCG · 软件与文档','https://www.hpcg-benchmark.org/software/index.html'],
      ['Ubuntu · Server 安装镜像','https://releases.ubuntu.com/22.04/'],
      ['QEMU · 系统模拟器','https://www.qemu.org/docs/master/system/invocation.html']
    ].map(([t,u])=>`<li><a rel="noopener noreferrer" target="_blank" href="${safe(u)}">${t}</a></li>`).join('')}</ul>`;
  }
  dialog('实验手册',tabs([['guide','操作步骤'],['plan','交接与设定'],['refs','说明与资料']],sectionKey,'manual')+'<div class="manualBody">'+body+'</div>',act('scenarios','选择实验场景','ghost','layers')+act('close','返回实验','primary'),'large');
}
function scenarios(){
  const presets=[
    ['new','从零装机','3 台未装系统的服务器，第三台有存储故障。','rack'],
    ['handover','接手双机集群','前两台已装系统、双网互联并完成 MPI 初始化，第三台待排障。','dell'],
    ['ready','三节点调度练习','3 台已接入 IMM2 和 Slurm，可直接提交作业、排空节点或模拟故障。','display']
  ];
  dialog('实验场景',`<p>切换时会替换离线实验与接线。可先存档，也可在切换后使用撤销。${vmToken?'不会替换 Ubuntu 虚拟磁盘，运行中的虚拟机可能断网。':''}</p>
    <div class="presets">${presets.map(([key,t,d,im])=>`<button data-act="loadScenario:${key}">${art(im)}<span><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>`,act('slots','本地存档','','drive')+act('close','返回'));
}
function slots(){
  let body=range(3).map(i=>{
    let item;try{item=JSON.parse(localStorage.getItem(labKey+'.save'+i)||'null')}catch{}
    return `<div class="saveRow"><div><h3>存档 ${i}</h3><small>${item?safe(item.time)+' · '+item.state.nodes.length+' 台服务器':'空存档'}</small></div><div class="row">${act('writeSlot:'+i,item?'覆盖':'保存','tiny','drive')+act('readSlot:'+i,'读取','tiny','','',!item)}</div></div>`;
  }).join('');
  dialog('本地实验存档',body+note('自动保存与三个手动存档独立。存档只保留在当前浏览器和访问地址。保存时请等待安装结束。'),act('close','返回'));
}
function more(){
  dialog('实验工具',`<div class="moreGrid">
  ${act('undo','撤销','','undo','撤销上一步（Ctrl + Z）',!snapshots.length)+act('redo','重做','','redo','重做（Ctrl + Shift + Z）',!future.length)+act('slots','本地存档','','drive')+act('scenarios','实验场景','','layers')+act('batch','批量装机','','server')+act('benchmark','通信测试','','network')+act('chaos','故障练习','','wrench')+act('log','操作记录','','log')+act('report','下载实验报告','','download')+act('manual:refs','说明与资料','','book')}</div>`,act('close','返回'),'compact');
}
function logDialog(){
  dialog('操作记录',`<div class="timeline">${state.journal.map(e=>`<div><time>${safe(e.t)}</time><b>${safe(e.node)}</b><span>${safe(e.msg)}</span></div>`).join('')}</div>`,act('close','关闭')+act('report','下载报告','primary','download'),'large');
}
function reportText(){
  let s=state.slurm;
  const nodes=state.nodes.map(n=>{
    let rows=wireKeys.map(k=>{let j=netJack[k],w=n.wires[j];return `- ${netLabel[k]} · ${nicName[j]} · ${n[k]||'未设置'} · ${w?swName[w.sw]+' P'+w.port+' VLAN '+vlanFor(w):'未接线'} · ${ipOnline(n,k)?'连通':'离线'}`});
    return `### ${n.name} · ${n.asset}
- ${role(n)}，${statusText(n)}，${threads(n)} 线程，${memory(n)} GB，${disks(n)} 块 SAS，${n.raidMode?'RAID '+n.raidMode:'未创建阵列'}
- ${n.os||'未装系统'}，用户 ${n.user}，UID ${n.uid}，配置进度 ${progress(n).filter(Boolean).length}/10
${rows.join('\n')}
- 默认网关 ${n.gw||'无'}，DNS ${n.dns||'无'}，Slurm ${schedStatus(n)}，功耗示例 ${watts(n)} W
- 待完成项目 · ${guideSteps.filter((r,i)=>!progress(n)[i]).map(r=>r[0]).join('、')||'全部通过'}
${hardwareError(n)?'- 硬件提示 · '+hardwareError(n):''}
${n.mg?'~~~yaml\n'+netplan(n)+'\n~~~':''}`;
  });
  let test=state.test;
  const estimates=(state.scores||[]).map(r=>{
    const a=r.a,params=a.type==='hpl'?'N='+a.n+' NB='+a.nb+' P×Q='+a.p+'×'+a.q+' BCAST='+a.bcast+' DEPTH='+a.depth:'局部网格 '+[a.x,a.y,a.z].join('×')+' 目标 '+a.seconds+'s';
    return '| '+[r.stamp,a.type.toUpperCase(),r.jobId?'#'+r.jobId:r.origin,a.count+' / '+a.ranks+' / '+a.threads,a.fabric+' · '+a.bind,params,r.m.toFixed(2),r.elapsed.toFixed(2),r.score.toFixed(4)].join(' | ')+' |';
  });
  return `# ClusterLab · 超算集群搭建实验报告

生成时间 ${new Date().toLocaleString('zh-CN')}

> 本报告默认使用浏览器模型。仿真性能、功耗和作业数据仅供练习。手动导入的程序输出另列。服务器布局、带外网和 VLAN 编号均为教学设定。

## 节点与网络

${nodes.join('\n\n')}

## 最近的通信检查

${test?test.time+' · '+test.pair.join(' / ')+' · '+(test.passed?'通过':'未通过')+' · TCP '+test.streams+' 流 · '+test.rate+' Gbit/s · MPI '+test.ranks+' 进程 '+test.error:'尚未运行双机测试'}

## 调度状态

${s.configured?'~~~\n'+slurmConf()+'\n~~~':'尚未分发 slurm.conf'}

${s.jobs.map(j=>'- #'+j.id+' · '+j.type+' · '+j.status+' · '+j.count+' 台 / '+j.tasks+' 任务 · '+j.nodes.map(id=>nodeBy(id)?.name).join(', ')+(j.result?'\n\n~~~\n'+j.result+'\n~~~\n':'')).join('\n')||'暂无作业'}

## 基准测试与调优

以下计时和吞吐量来自离线模型。未进行数值校验，也不含本地虚拟机测量。HPL 记录预计耗时，HPCG 记录设置的目标时长。

${estimates.length?'| 时间 | 程序 | 来源 | 节点 / 进程 / 每进程线程 | 网络与绑定 | 参数 | GiB | 秒 | GFLOP/s |\n|---|---|---|---|---|---|---:|---:|---:|\n'+estimates.join('\n'):'尚无调优记录'}

${measuredMarkdown()}## 操作记录

${state.journal.map(e=>'- '+e.t+' · '+e.node+' · '+e.msg).join('\n')}
`;
}
function downloadReport(){
  let url=URL.createObjectURL(new Blob(['\uFEFF'+reportText()],{type:'text/markdown;charset=utf-8'}));
  let a=document.createElement('a');a.href=url;a.download='ClusterLab-实验报告-'+new Date().toISOString().slice(0,10)+'.md';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);toast('已生成 Markdown 实验报告。');
}
function batchDialog(){
  let src=head(),targets=state.nodes.slice(1).filter(n=>!n.os&&!hardwareError(n)&&n.boot!=='installing');
  if(!linux(src)||!initialized(src)||!online(src))return dialog('批量装机',note('请先手动完成 '+src.name+' 的系统、网络和环境初始化。它将作为配置模板。','warn'),act('close','返回')+act('template','定位控制节点','primary'));
  if(!targets.length)return dialog('批量装机',note('没有符合条件的空白机器。先修复硬件故障，或添加服务器。'),act('close','返回')+act('add','添加服务器','primary'));
  dialog('批量装机',`<p>复用 ${src.name} 的系统版本和集群用户。自动为选中节点检查硬件、合盖接电、建立 RAID 1、部署系统、连接网络并按编号分配地址。带外管理与 Slurm 另行配置。</p>
    <div class="members">${targets.map(x=>`<label class="member"><input type="checkbox" class="batchCheck" value="${x.id}" checked><span><b>${x.name}</b><small>${plan(x,'mg')} / ${plan(x,'fast')}</small></span></label>`).join('')}</div>
    ${note('此为教学快捷部署，只处理未装系统且硬件正常的机器。现有线缆保留，需自行检查扩展端口的 VLAN。')}`,act('close','取消')+act('batchApply','部署勾选的机器','primary'));
}
function faultDialog(n){
  dialog('故障练习 · '+n.name,pick('故障类型','faultType',[['vlan','计算网端口误入 VLAN 1'],['account','登录用户名与同伴不一致'],['clock','时间同步停止'],['mg','拔下 eno4 管理网线'],['daemon','slurmd 服务停止'],['psu','电源 B 路中断']],'vlan')+
    note('改变当前节点的实验状态，可能中断作业。可从链路检查、操作记录或控制台查找原因。支持撤销。','warn','alert'),act('close','取消')+act('injectFault','应用故障','primary','wrench'));
}
const manualActions={
  oss(){dialog('网页第三方许可',`<div class="manualBody"><pre class="cmdInventory">${safe($('#ossNotices')?.content.textContent||'')}</pre></div>`,act('manual:refs','返回资料'),'large')},
  manual(n,key){manual(key)},more(){more()},log(){logDialog()},scenarios(){scenarios()},report(){downloadReport()},
  faultNode(){chooseNode(3);go('hardware')},template(){chooseNode(1);go('hardware')},
  loadScenario(n,key){
    confirmLab('切换实验场景','<p>当前离线实验和接线将被替换，手动存档会保留。若有虚拟机正在运行，其网络可能中断。</p>',()=>{
      commit('已切换实验场景',()=>{scenario(key);resetUI();portPages={mg:0,fast:0,oob:0};Object.assign(ui,{real:false,view:key==='ready'?'slurm':'hardware',sched:key==='ready'?'queue':'setup',net:'patch',xray:false,tray:'all',bmcTab:'status',exploded:false})});
    },'载入场景');
  },
  slots(){slots()},
  writeSlot(n,i){
    if(state.nodes.some(x=>x.boot==='installing'))return fail('请等安装完成后再存档。');
    const key=labKey+'.save'+i;
    function write(){try{localStorage.setItem(key,JSON.stringify({time:new Date().toLocaleString('zh-CN'),state}));slots();toast('已写入存档 '+i)}catch{fail('浏览器存储不可用或空间不足。')}}
    try{if(localStorage.getItem(key))return confirmLab('覆盖存档 '+i,'<p>仅替换这个手动存档。</p>',write,'覆盖',true)}catch{}
    write();
  },
  readSlot(n,i){
    try{
      const slot=JSON.parse(localStorage.getItem(labKey+'.save'+i));
      if(!slot||slot.state.version!==3)return fail('存档版本不兼容。');
      confirmLab('读取存档 '+i,'<p>恢复 '+safe(slot.time)+' 的实验进度。可撤销。</p>',()=>commit('已读取存档 '+i,()=>{state=slot.state;resetUI();ui.view='hardware';ui.xray=false}));
    }catch{fail('无法读取存档。')}
  },
  batch(){batchDialog()},
  batchApply(){
    const src=head(),group=$$('.batchCheck:checked').map(e=>nodeBy(e.value));if(!group.length)return fail('请至少选择一台空白节点。');
    const ok=commit('已批量部署 '+group.length+' 台服务器',()=>{
      for(let x of group){
        if(x.os||hardwareError(x))return x.name+' 已安装系统或硬件未就绪。';
        let err=autoWire(x,['mg','fast']);if(err)return err;
        Object.assign(x,{cover:true,checked:true,ac:[x.parts.psu1,x.parts.psu2],on:true,boot:'linux',os:src.os,raidMode:'1',user:src.user,uid:src.uid,usb:false,esd:false});
        err=applyNetwork(x,plan(x,'mg'),plan(x,'fast'),src.gw,src.dns);if(err)return err;
        setInitialized(x);eventMsg(x,'由控制节点模板部署');
      }
    });
    if(ok)testDialog(src);
  },
  chaos(n){faultDialog(n)},
  injectFault(n){
    let k=txt('faultType');
    let actions={vlan:['计算网 VLAN 已更改',()=>{if(!n.wires.fiber)return '请先连接计算网。';state.switches.vlans[n.wires.fiber.port-1]=1}],
      account:['用户名已改为练习用异名',()=>{if(!n.os)return '请先安装 Linux。';n.user=n.user==='guestlab'?'asc':'guestlab';n.flags.ssh=false}],
      clock:['已停止时钟同步',()=>{if(!n.flags.time)return '尚未启用时钟同步。';n.flags.time=false}],
      mg:['已拔下管理网线',()=>{if(!n.wires.eno4)return '管理网线未连接。';delete n.wires.eno4}],
      daemon:['计算服务已停止',()=>{if(!n.daemon)return '该节点未运行 slurmd。';n.daemon=false}],
      psu:['B 路电源已断开',()=>{if(!n.ac[1])return 'B 路原本就未连接。';n.ac[1]=false;if(!powered(n))switchHost(n,false)}]};
    let [msg,fn]=actions[k];
    commit(msg,()=>{let e=fn();if(e)return e;eventMsg(n,'故障模拟 · '+msg)});
  }
};
