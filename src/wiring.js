const wireKeys=['mg','fast','oob'];
const portKey=(sw,p)=>sw==='dell'?'fast':p>24?'oob':'mg';
const jackKey=j=>optJack(j)?'fast':j==='imm'?'oob':'mg';
const plugTag=(optic,linked,sr=false)=>`<span class="plugSlot ${optic?'sfpJack':'rjJack'} ${linked?'linked':''} ${sr?'hasSR':''}"><i></i></span>`;
const pickStatus=(v,a='就绪',b='未完成')=>pill(v?a:b,v?'success':'');
let cableWatcher,wireDrag=null,portPages={mg:0,fast:0,oob:0};
function portRack(k){
  let sw=k==='fast'?'dell':'cisco',pg=portPages[k],from=(k==='oob'?25:1)+pg*5,count=k==='fast'?48:23,ports=range(Math.min(5,count-pg*5),from);
  return `<section class="switchBlock" style="--color:${netColor[k]}">
    <div class="laneTitle"><i></i><strong>${netLabel[k]}</strong>${act('switch:'+sw,swName[sw],'laneName')}</div>
    <div class="laneIntro">${k==='fast'?'SFP+ · 10 GbE':'RJ45 · VLAN '+subnet[k]}</div>
    <div class="portUnit ${!state.switches[sw]?'unpowered':''}">${ports.map(p=>{
      let pair=pairFor(sw,p),sel=ui.target?.sw===sw&&ui.target.port===p,sr=sw==='dell'&&srAt(p);
      return `<button class="portButton ${sel?'selected':''}" data-port="${sw}:${p}" data-act="port:${sw}:${p}" title="${swName[sw]} P${p} · VLAN ${vlanFor({sw,port:p})} · ${pair?pair.n.name+' '+nicName[pair.jack]:sr?'SR 已插入':'空闲'}"><small>${p}</small>${plugTag(sw==='dell',!!pair,sr)}</button>`;
    }).join('')}</div>
    <div class="pageLine">${ib('portPg:'+k+':-1','left','上一组端口','',!pg)}<span>P${from}–${ports.at(-1)}</span>${ib('portPg:'+k+':1','right','下一组端口','',(pg+1)*5>=count)}</div></section>`;
}
function patchNode(n){
  return `<section class="patchServer ${current()===n?'chosen':''}"><div class="jackLine">${wireKeys.map(k=>{
    let j=netJack[k],w=n.wires[j],sel=ui.source?.id===n.id&&ui.source.jack===j;
    return `<button class="jackButton ${sel?'selected':''}" data-jack="${n.id}:${j}" data-act="jack:${n.id}:${j}" title="${n.name} · ${nicName[j]} · ${w?swName[w.sw]+' P'+w.port:'未连接'}" style="--color:${netColor[k]}">${plugTag(k==='fast',!!w,k==='fast'&&n.sfp[0])}<small>${k==='fast'?'SFP+':nicName[j]}</small></button>`;
  }).join('')}</div><button class="patchName" data-act="wireSelect:${n.id}">${art('rack')}<span>${safe(n.name)}</span><i class="led ${(ui.real?vmUp(n):n.on)?'on':'off'}"></i></button></section>`;
}
function wireHelp(){
  if(ui.source)return '已选 '+nodeBy(ui.source.id).name+' · '+nicName[ui.source.jack]+'，请点选 '+swName[switchFor(ui.source.jack)]+' 端口';
  if(ui.target)return '已选 '+swName[ui.target.sw]+' P'+ui.target.port+'，请点选服务器接口';
  if(ui.cable)return '已选 '+(ui.cable==='optic'?'双芯光纤':'RJ45 网线')+'，请点选两端接口';
  return '从服务器接口拖到交换机端口，或依次点选两端。';
}
function patchBay(n){
  const nodes=state.nodes.slice(ui.wirePage*3,ui.wirePage*3+3),total=Math.ceil(state.nodes.length/3);
  const pager=total<2?'':'<div class="pageLine">'+ib('wirePg:-1','left','上一组节点','',ui.wirePage===0)+(ui.wirePage+1)+' / '+total+ib('wirePg:1','right','下一组节点','',ui.wirePage+1>=total)+'</div>';
  return `<div class="wireTool"><div class="wireMode">${[['','自动识别'],['cat','RJ45 网线'],['optic','LC 光纤']].map(([k,t])=>act('cableMode:'+k,(k?art(k):icon('cable',17))+t,k===ui.cable?'active':'')).join('')}</div>${act('cableClear','取消选择','ghost tiny','x','取消接线',!(ui.cable||ui.source||ui.target))}</div>
   <div class="patchBay gridbg"><div class="wireScroll"><div id="patchPanel"><div class="swRows">${wireKeys.map(portRack).join('')}</div>
   <svg id="wireSvg" aria-hidden="true"></svg><div class="rackRows">${nodes.map(patchNode).join('')}</div></div></div>
   <div class="wireTip">${icon(ui.source||ui.target?'plug':'mouse',16)}<span>${wireHelp()}</span>${pager}</div></div>
   ${wanView()}<div class="networkBottom">${act('autoWire','按方案接线','primary','cable')+act('wireList','全部链路','','list')+act('gateway','网关设置','','wifi')+act('address','配置 IP','','sliders')}</div>`;
}
function drawCables(temp=null){
  let svg=$('#wireSvg');if(!svg)return;
  const box=svg.getBoundingClientRect();
  const point=(el,k=.5)=>{let r=el.getBoundingClientRect();return [r.x+r.width/2-box.x,r.y+r.height*k-box.y]};
  function cable([x,y],[X,Y],color,partial=false,dim=false){
    let l=(Y<y?-1:1)*Math.max(34,Math.abs(Y-y)*.57),d=`M${x} ${y} C${x} ${y+l},${X} ${Y-l},${X} ${Y}`;
    const stroke=(w,c,o=0)=>`<path d="${d}" stroke="${c}" stroke-width="${w}" transform="translate(${o},0)" fill="none" stroke-linecap="round" ${partial?'stroke-dasharray="6 5"':''}/>`;
    return `<g opacity="${dim?.54:1}">${stroke(8,'#f9fbff')+stroke(5,color)+stroke(1.25,'#ffffff73',-1)}
    <circle cx="${x}" cy="${y}" r="4" fill="${color}" stroke="#fff" stroke-width="1.7"/><circle cx="${X}" cy="${Y}" r="4" fill="${color}" stroke="#fff" stroke-width="1.7"/></g>`;
  }
  let html='';
  for(const el of $$('[data-jack]')){
    let [id,j]=el.dataset.jack.split(':'),n=nodeBy(id),w=n.wires[j];if(!w)continue;
    let end=$('[data-port="'+w.sw+':'+w.port+'"] .plugSlot'),start=point($('.plugSlot',el),.08),color=netColor[jackKey(j)];
    if(end)html+=cable(start,point(end,.92),color,false,!plugged(n,j)||!vlanMatch(n,jackKey(j)));
    else html+=cable(start,[start[0],start[1]-30],color,true)+`<text x="${start[0]}" y="${start[1]-42}" fill="${color}" text-anchor="middle" font-size="13">P${w.port}</text>`;
  }
  if(temp)html+=cable(point($('.plugSlot',temp.el)),[temp.x-box.x,temp.y-box.y],temp.color,true);
  svg.innerHTML=html;
}
function mountWires(){
  cableWatcher?.disconnect();let panel=$('#patchPanel');if(!panel)return;
  cableWatcher=new ResizeObserver(()=>drawCables());cableWatcher.observe(panel);drawCables();
  panel.addEventListener('pointerdown',e=>{
    let el=e.target.closest('[data-jack],[data-port]');if(!el||e.button!==0)return;
    wireDrag={el,x:e.clientX,y:e.clientY,active:false,color:getComputedStyle(el).getPropertyValue('--color')};el.setPointerCapture(e.pointerId);
  });
  panel.addEventListener('pointermove',e=>{
    if(!wireDrag)return;
    if(Math.hypot(e.clientX-wireDrag.x,e.clientY-wireDrag.y)>5)wireDrag.active=true;
    if(wireDrag.active)drawCables({...wireDrag,x:e.clientX,y:e.clientY});
  });
  panel.addEventListener('pointerup',e=>{
    const d=wireDrag;wireDrag=null;if(!d?.active)return;
    const to=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-jack],[data-port]');
    const sk=d.el.dataset.jack||to?.dataset.jack,pk=d.el.dataset.port||to?.dataset.port;
    if(!sk||!pk){fail('请从服务器接口拖到交换机端口。');render();return}
    let [id,jack]=sk.split(':'),[sw,p]=pk.split(':');state.selected=+id;ui.source={id:+id,jack};ui.target={sw,port:+p};finishWire();
  });
  panel.addEventListener('pointercancel',()=>{wireDrag=null;drawCables()});
}
function clearWire(){ui.source=null;ui.target=null}
function finishWire(modules=false){
  if(!ui.source||!ui.target)return;
  const n=nodeBy(ui.source.id),j=ui.source.jack,{sw,port}=ui.target;
  // Preview validation in a copy so a rejected patch never consumes an optic.
  const temp=clone(n);
  let err=assignWire(temp,j,sw,port,ui.cable,false);
  if(err&&err!=='两端都需要 10G-SR 光模块。'){ui.target=null;render();return fail(err)}
  if(optJack(j)&&(!n.sfp[slotIdx(j)]||!srAt(port))&&!modules){
    render();
    return dialog('安装两端光模块',`<div class="product">${art('sfp')}<div><h3>SFP+ · 10GBASE-SR</h3><p>LC 双芯 OM3 多模跳线</p></div></div>
    ${kv(n.name+' · '+nicName[j],n.sfp[slotIdx(j)]?'已安装':'待插入')+kv('Dell P'+port,srAt(port)?'已安装':'待插入')+note('两端需要匹配的收发模块。可一次插入缺少的模块并完成光纤接线。')}`,act('cableClear','取消')+act('insertBoth','插入模块并连接','primary','plug'));
  }
  const done=commit(n.name+' '+nicName[j]+' 已连接 '+swName[sw]+' P'+port,()=>{
    const msg=assignWire(n,j,sw,port,ui.cable,modules);if(msg)return msg;
    clearWire();ui.cable='';state.selected=n.id;
  });
  if(done&&!vlanMatch(n,jackKey(j))&&netJack[jackKey(j)]===j)toast(linkError(n,jackKey(j)),false);
}
function wireInfo(n,j){
  const w=n.wires[j];if(!w)return;
  const k=jackKey(j),real=ui.real&&k!=='oob',msg=netJack[k]===j?(real?vmLinkHint(n,k):linkError(n,k)):'备用端口已接线，未配置实验 IP。';
  dialog('链路详情',`<div class="product">${art(optJack(j)?'optic':'cat')}<div><h3>${n.name} · ${nicName[j]}</h3><p>${swName[w.sw]} P${w.port} · ${optJack(j)?'OM3 双芯光纤':'Cat 6 网线'}</p></div></div>
  ${kv('物理接线',plugged(n,j)?'两端已连接':'检查模块或交换机电源')+kv('端口 VLAN',vlanFor(w))+kv('目标网络',netLabel[k]+' · VLAN '+subnet[k])+note(msg||(real?'虚拟网线已接通。在 Ubuntu 里运行 ip -br a 与 ip route 查看实际配置。':'网络配置就绪。'),msg?'warn':'good')}`,act('close','返回')+act('unwire:'+j+':'+n.id,'拔下线缆','dangerSoft','cable'));
}
function linkList(){
  let content=state.nodes.map(x=>{
    let keys=Object.keys(x.wires);
    return section(x.name,keys.length?keys.map(j=>{
      let w=x.wires[j];return `<div class="kv"><span>${nicName[j]} · ${swName[w.sw]} P${w.port}</span><strong>VLAN ${vlanFor(w)} ${act('unwire:'+j+':'+x.id,'拔线','tiny')}</strong></div>`;
    }).join(''):'<p class="small muted">尚未连接</p>');
  }).join('');
  dialog('全部物理链路',content,act('close','关闭'));
}
function vmLinkHint(n,k){
  if(!n.wires[netJack[k]])return '请先接线。';
  if(!plugged(n,netJack[k]))return k==='mg'?'检查 Cisco 交换机电源。':'检查 SR 模块、光网卡与 Dell 供电。';
  if(!vlanMatch(n,k))return '当前 VLAN '+vlanFor(n.wires[netJack[k]])+'，方案使用 VLAN '+subnet[k]+'。';
  return '';
}
function netSummary(n){
  return wireKeys.map(k=>{
    let j=netJack[k],w=n.wires[j],real=ui.real&&k!=='oob',msg=real?vmLinkHint(n,k):linkError(n,k);
    return `<div class="linkSummary" style="--color:${netColor[k]}"><div class="spread"><strong>${netLabel[k]}</strong>${real?pickStatus(!msg,'接线正常',w?'待检查':'未接线'):pickStatus(ipOnline(n,k),'连通',w?'待检查':'未接线')}</div><div class="portMeta">${nicName[j]} · ${w?swName[w.sw]+' P'+w.port:'未连接'}</div>
    <div class="portMeta mono">${real?'规划 '+plan(n,k)+'/24':n[k]?safe(n[k])+'/24':'—'}</div>
    <div class="row">${w?act('wireDetail:'+j,'详情','tiny')+act('unwire:'+j,'拔线','tiny'):act('wireFrom:'+j,'选择接口','tiny','plug')}${k==='oob'?act('view:bmc','IMM2','tiny'):k==='fast'?act('transceiver:fiber',n.sfp[0]?'SR 已插入':'插模块','tiny','','',!!w):''}</div>
    ${w&&msg?'<p class="small">'+safe(msg)+'</p>':''}</div>`;
  }).join('');
}
function networkPane(n){
  if(ui.net==='switches')return switchPanel(n);
  return paneTitle('网络详情','network')+`<div class="paneScroll panelBody"><div class="spread"><h2>${safe(n.name)}</h2>${ui.real?pill(vmStamp(n),vmUp(n)?'success':''):pill(statusText(n),n.on?'success':'')}</div>${ui.real?note('接线会同步到本地虚拟机。实际 IP 和网卡状态请在系统内用 ip -br a 检查。IMM2 使用独立的带外模型。'):''}${netSummary(n)}<div class="stack">
    ${(ui.real?act('vmMode:real','返回 Ubuntu 终端','primary wide','terminal')+act('notebook:net','网络检查命令','wide','scan'):act('testLinks','检查链路','wide','scan'))+act('view:hardware','返回装机向导','ghost wide','checklist')}</div></div>`;
}
function network(n){
  let title=ui.net==='patch'?'网络布线':ui.net==='ip'?'配置 IP 地址':'交换机管理';
  return `<div class="midScroll networkView">${pTitle(title,'',tabs([['patch','接线台'],['ip','IP 地址'],['switches','交换机']],ui.net,'netTab'))}
  ${ui.net==='patch'?patchBay(n):ui.net==='ip'?ipView(n):switchView(n)}</div>`;
}
function vmNetEditor(n){
  const manual=vmUp(n)&&liveGuest(n).mode!=='base',path='/etc/netplan/50-cloud-init.yaml';
  const files=manual?'ip -br address\nip route\nsudo ls -l /etc/netplan\nsudo cat /etc/netplan/*.yaml':'ip -br address\nip route\nsudo ls -l /etc/netplan\nsudo cat '+path+'\nsudo nano -m '+path;
  return card('',`<div class="spread"><h3>${vmLabel(n)} · Ubuntu Netplan</h3>${pill('真实系统','info')}</div>
    <p>${manual?'安装器写入的文件名与接口名可能不同。先查找已有的 YAML 文件，再运行 sudo nano -m 并补上实际路径。':'请在该节点的系统终端手动修改实际文件。预装系统使用 MAC 匹配设备，保留 match 和 set-name。'} 保存后先检查语法，再试用配置。</p>
    ${codeBox(files,'在 Ubuntu 中执行',true)}
    ${codeBox('sudo netplan generate && sudo netplan try --timeout 120','核对新地址后按 Enter 确认',true)}
    <div class="row">${act('vmMode:real','进入 Ubuntu 终端','primary','terminal')+act('notebook:net','查看示例与回滚步骤','','book')+act('offlineNet','编辑离线机架文件','ghost','file')}</div>`,'ipCard');
}
function ipView(n){
  const live=ui.real;
  return (live?vmNetEditor(n):card('',netEditor(n),'ipCard'))+
  card('地址规划 · /24',`<div class="tableWrap"><table><thead><tr><th>节点</th><th>管理网</th><th>计算网</th><th>IMM2</th></tr></thead><tbody>${state.nodes.map(x=>`<tr><td>${act('wireSelect:'+x.id,safe(x.name),'tiny ghost')}</td>${wireKeys.map(k=>`<td class="mono ${(live&&k!=='oob'||!x[k])?'muted':''}">${safe(live&&k!=='oob'?plan(x,k):x[k]||plan(x,k))}${(live&&k!=='oob'||!x[k])?' *':''}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="small muted">星号为建议值。${live?'实际地址以虚拟机内查询为准。':''}带外地址在 IMM2 面板中设置。</p>`);
}
function gatewayDialog(){
  const sw=state.switches;
  dialog('网关、外网与软件源',`<div class="product">${art('laptop')}<div><h3>双网口网关 · 192.168.137.1</h3><p>LAN 接 Cisco P24，WAN 接外网 RJ45 网线</p></div></div>
  ${check('wanLink','接入外网上联线（WAN）',sw.wan!==false)+check('laptopLink','连接以太网线到管理交换机',sw.laptop)+check('ics','开启上行网络共享（NAT）',sw.ics)+check('bmcLink','带外工作站接 Cisco P48 · 192.168.138.1',sw.admin)+check('offline','挂载本地离线软件源',state.offline)}
  ${note('现场以 Wi-Fi 共享上网，扩展练习改用有线 WAN。离线页模拟软件源，运行中的 Ubuntu 实例使用 QEMU 用户态 NAT，DNS 为 192.168.137.2。拔下 WAN 后保留同网段互联。')}`,act('close','返回')+act('saveGW','应用设置','primary'));
}
function testDialog(n){
  let result=wireKeys.map(k=>{const e=linkError(n,k);return kv(icon(e?'alert':'circlecheck',16,e?'amber':'green')+netLabel[k],e||n[k]+' · UP')}).join('');
  const peers=state.nodes.filter(x=>x!==n);
  dialog('连通性检查 · '+n.name,result+kv('外网与软件源',internet(n)?'模拟 NAT 可达':state.offline?'使用离线源':'外网不可达')+section('节点互联',peers.map(other=>kv(other.name,wireKeys.slice(0,2).map(k=>pill(netLabel[k],ipOnline(n,k)&&ipOnline(other,k)?'success':'err')).join(' '))).join(''))+note('绿色表示同 VLAN、IP 正确且对端已启动。可在控制台进一步运行 ping、iperf3 和 MPI 测试。'),act('close','关闭')+act('initialize','初始化环境','primary','terminal'));
}
function autoWireDialog(n){
  let rows=wireKeys.map(k=>{
    let j=netJack[k],w=n.wires[j],p=w?.port||preferredPort(n,k);
    return kv(nicName[j],swName[switchFor(j)]+' P'+p+(w?' · 保留':''))}).join('');
  dialog('按方案连接 '+n.name,rows+note('使用 Cat 6、双端 SR 模块与 OM3 光纤，保留现有连接。Dell 1 至 5 口初始同 VLAN，新增端口需核对 VLAN 4。')+check('allWire','同时为其他服务器补齐缺少的链路'),act('close','取消')+act('wirePlanned','确认接线','primary','cable'));
}
function switchView(n){
  let sw=ui.switchTab,dell=sw==='dell',cfg=state.switches,host=state.nodes.find(x=>x.serial);
  let ports=range(48).map(p=>{
    const k=portKey(sw,p),used=pairFor(sw,p),v=vlanFor({sw,port:p}),reserved=!dell&&[24,48].includes(p),linked=!!used||reserved&&(p===24?cfg.laptop:cfg.admin);
    return `<button data-act="swSelect:${p}" class="swPort ${ui.swport===p?'chosen':''} ${v!==subnet[k]?'otherVlan':''}" style="--color:${netColor[k]}" title="P${p} · VLAN ${v} · ${used?used.n.name:reserved?'工作站':'空闲'}">${plugTag(dell,linked,dell&&srAt(p))}<small>${p}</small></button>`;
  }).join('');
  return `<section class="card swView"><div class="spread"><div class="row">${art(sw)}<h3>${dell?'Dell · 48 × SFP+':'Cisco · 48 × RJ45'}</h3>${pickStatus(cfg[sw],'通电','断电')}</div>${tabs([['dell','Dell'],['cisco','Cisco']],sw,'switch')}</div>
    <div class="switchPortList">${ports}</div><div class="row">${act('swPower',cfg[sw]?'关闭电源':'接通电源','tiny','power')+act('drawer:side','端口详情','tiny showSmall','sliders')+act('netTab:patch','返回接线台','tiny','cable')}</div></section>
  ${dell&&cfg.dellAlert?note('沿用交接场景，Dell 的 1 号电源与风扇告警，当前为单路供电。可在此模拟维修和复核。'+act('swRepair','模拟检修','ghost tiny'),'warn','alert'):''}
  ${dell?card('Console 串口',`<div class="row">${art('serial')}<div><h3>${host?host.name+' · /dev/ttyUSB0':'未连接'}</h3><small>USB-A / Micro-USB · 教学串口</small></div>${act('serial',n.serial?'断开串口':'连接 '+n.name,'tiny','plug')}</div>
  <div class="formGrid">${pick('波特率','baud',[[9600,'9600'],[115200,'115200']],115200)}<div class="row alignEnd">${act('openSerial','打开 Console','primary','terminal')}</div></div>
  ${codeBox('screen /dev/ttyUSB0 115200','交接环境 · 8N1')}
  <p>选择端口即可在图形面板配置 VLAN。也可以从已启动 Linux 的节点建立串口会话，并练习查看端口状态。</p>`):card('端口分组',kv('P1 – P23','节点管理 · VLAN 137')+kv('P24','Windows 网关')+kv('P25 – P47','独立带外 · VLAN 138')+kv('P48','带外管理工作站')+note('此为扩展练习的逻辑分区。原记录仅说明 Cisco 用作二层管理交换机，未提供实机型号和带外拓扑。'))}`;
}
function switchPanel(n){
  const sw=ui.switchTab,p=ui.swport,wire={sw,port:p},v=vlanFor(wire),pair=pairFor(sw,p),dell=sw==='dell',reserved=!dell&&[24,48].includes(p);
  return paneTitle('交换机端口','sliders')+`<div class="paneScroll panelBody"><div class="spread"><h2>${swName[sw]} P${p}</h2>${pill('VLAN '+v,'info')}</div>
    ${kv('接口',dell?'SFP+':'RJ45')+kv('连接目标',pair?pair.n.name+' · '+nicName[pair.jack]:reserved?(p===24?'Windows 网关':'带外工作站'):'空闲')}
    ${dell?kv('10G-SR 模块',srAt(p)?'已插入':'空')+field('无标签 VLAN ID','swVlan',v,'type="number" min="1" max="4094"')+check('allFive','同时应用于 P1 至 P5'):''}
    <div class="stack">${dell?act('setVlan','应用 VLAN','primary','check')+act('srToggle',srAt(p)?'拔出光模块':'插入 10G-SR','','plug','',!!pair):''}
    ${pair?act('unwire:'+pair.jack+':'+pair.n.id,'拔下线缆','','cable'):reserved?act('gateway','工作站设置','','wifi'):act('patchTarget','在接线台选择此端口','','cable')}
    ${act('wireList','查看所有链路','ghost','list')}</div>
    ${note(dell?'原记录仅确认 1 至 5 口在同一 VLAN。本练习将计算网设为 VLAN 4。未配置的扩展口默认 VLAN 1。':'管理网与带外网在模拟器中采用固定的隔离 VLAN。')}</div>`;
}
function serialDialog(n){
  if(!n?.serial||!linux(n)||!state.switches.dell)return fail('需要先在运行 Linux 的节点接入串口线，并给 Dell 通电。');
  dialog('Dell Console · '+n.name,`<p>模拟串口 · 115200 8N1</p><div class="codebox"><pre id="serialOut">OS9 · Lab Console\n输入 help 查看练习命令。</pre></div><div class="row lineForm"><input id="serialIn" placeholder="show interfaces status" autofocus data-enter="serialRun" autocomplete="off" spellcheck="false">${act('serialRun','执行','primary')}</div><div class="row chips">${act('serialCmd:show interfaces status','端口状态','tiny')+act('serialCmd:show vlan','VLAN 表','tiny')+act('serialCmd:help','帮助','tiny')}</div>`,act('close','断开会话'),'large');
}
function serialRun(cmd){
  let t=cmd.trim().toLowerCase(),reply='';
  if(!t)return;
  if(t==='show vlan')reply=[...new Set(state.switches.vlans)].map(v=>'VLAN '+v+'   '+range(48).filter(p=>state.switches.vlans[p-1]===v).map(p=>'P'+p).join(' ')).join('\n');
  else if(t==='show interfaces status')reply='PORT  STATE  VLAN  MEDIA     PEER\n'+range(48).map(port=>{
    const h=pairFor('dell',port);
    return 'P'+pad(port)+'   '+(h&&h.n.on&&plugged(h.n,h.jack)?'up   ':'down ')+'  '+String(state.switches.vlans[port-1]).padEnd(6)+(srAt(port)?'10G-SR    ':'—         ')+(h?h.n.name+' '+nicName[h.jack]:'—');
  }).join('\n');
  else if(t==='show version')reply='Dell Networking · OS9 练习环境 · 48 SFP+';
  else if(t==='exit')return closeDialog();
  else reply='show version · show interfaces status · show vlan · exit\n使用端口面板设置无标签 VLAN。';
  $('#serialOut').textContent+='\n\nDell# '+cmd+'\n'+reply;$('#serialIn').value='';$('#serialIn').focus();$('#serialOut').scrollTop=$('#serialOut').scrollHeight;
}
const wireActions={
  offlineNet(){go('wire',{real:false,net:'ip'})},
  netTab(n,tab){clearWire();if(ui.view!=='wire')return go('wire',{net:tab});ui.net=tab;ui.drawer='';render(true)},
  switch(n,sw){ui.swport=1;go('wire',{net:'switches',switchTab:sw})},
  wireSelect(n,id){state.selected=+id;ui.wirePage=Math.floor((+id-1)/3);clearWire();save();render()},
  address(){go('wire',{net:'ip'})},
  gateway(){gatewayDialog()},
  saveGW(){
    const val=id=>$('#'+id).checked;
    commit('已更新网关与软件源',()=>{Object.assign(state.switches,{wan:val('wanLink'),laptop:val('laptopLink'),ics:val('ics'),admin:val('bmcLink')});state.offline=val('offline')});
  },
  testLinks(n){testDialog(n)},
  cableMode(n,a){if(ui.view!=='wire')go('wire',{net:'patch',cable:a});else{clearWire();ui.cable=a;render()}},
  cableClear(){clearWire();ui.cable='';closeDialog();render()},
  portPg(n,k,inc){portPages[k]+=+inc;render()},
  wirePg(n,x){ui.wirePage+=+x;clearWire();render()},
  wireFrom(n,j){go('wire',{net:'patch',source:{id:n.id,jack:j},cable:optJack(j)?'optic':'cat',wirePage:Math.floor((n.id-1)/3)})},
  jack(n,id,jack){
    const dest=nodeBy(id);
    if(dest.wires[jack]&&!ui.target)return wireInfo(dest,jack);
    ui.source={id:+id,jack};state.selected=+id;save();if(ui.target)return finishWire();render();
  },
  port(n,sw,p){
    const port=+p,pair=pairFor(sw,port);if(pair&&!ui.source)return wireInfo(pair.n,pair.jack);
    ui.target={sw,port};if(ui.source)return finishWire();render();
  },
  insertBoth(){finishWire(true)},wireDetail(n,jack){wireInfo(n,jack)},wireList(){linkList()},autoWire(n){autoWireDialog(n)},
  wirePlanned(n){
    const group=$('#allWire').checked?state.nodes:[n];
    commit('已为 '+group.length+' 台服务器补齐连接',()=>{
      for(let x of group){let err=autoWire(x);if(err)return err}
      clearWire();ui.cable='';
    });
  },
  unwire(n,j,id){
    const host=id?nodeBy(id):n;if(!host.wires[j])return;
    const run=()=>commit('已断开 '+host.name+' · '+nicName[j],()=>{delete host.wires[j];clearWire();eventMsg(host,nicName[j]+' 已拔线')});
    if(runningOn(host)&&['eno4','fiber'].includes(j))confirmLab('断开运行中的链路','<p>当前作业可能会中止。</p>',run,'拔线',true);
    else run();
  },
  transceiver(n,key){
    if(!n.parts.nic)return fail('请先装回网卡。');if(n.wires[key])return fail('请先拔下光纤。');
    let i=slotIdx(key);commit(n.sfp[i]?'已取下光模块':'已在 '+nicName[key]+' 插入光模块',()=>{n.sfp[i]=!n.sfp[i]});
  },
  swPower(){const key=ui.switchTab;const run=()=>commit(swName[key]+(state.switches[key]?' 已断电':' 已通电'),()=>{state.switches[key]=!state.switches[key]});
    if(state.switches[key])confirmLab('关闭交换机','<p>该交换机连接的所有节点将失去对应链路，可能导致作业失败。</p>',run,'确认断电',true);else run()},
  swSelect(n,p){ui.swport=+p;if(innerWidth<=1020)ui.drawer='side';render()},
  patchTarget(){
    const sw=ui.switchTab,k=portKey(sw,ui.swport);portPages[k]=Math.floor((ui.swport-(k==='oob'?25:1))/5);
    go('wire',{net:'patch',target:{sw,port:ui.swport}});
  },
  setVlan(){
    let v=Number(txt('swVlan')),ports=$('#allFive').checked?[...new Set([ui.swport,...range(5)])]:[ui.swport];
    if(!Number.isInteger(v)||v<1||v>4094)return fail('请输入 1 至 4094 的 VLAN ID。');
    commit('已将 P'+ports.join('、P')+' 设为 VLAN '+v,()=>{ports.forEach(p=>state.switches.vlans[p-1]=v)});
  },
  srToggle(){
    let port=ui.swport;if(pairFor('dell',port))return fail('请先拔下光纤。');
    commit(srAt(port)?'已移除光模块':'Dell P'+port+' 已插入 SR',()=>{if(srAt(port))state.switches.sr=state.switches.sr.filter(i=>i!==port);else state.switches.sr.push(port)});
  },
  swRepair(){confirmLab('模拟交换机维护','<p>记录告警并由维护人员检修电源和风扇。这里将维护过程压缩为一次模拟更换与复核。</p>',()=>commit('已复核双路电源与风扇，告警解除',()=>{state.switches.dellAlert=false}),'完成检修')},
  serial(n){commit(n.serial?'已拔下串口线':'已连接 '+n.name+' 与 Dell Console',()=>{let on=!n.serial;state.nodes.forEach(x=>x.serial=false);n.serial=on})},
  openSerial(){if(txt('baud')!=='115200')return fail('本练习按现场记录使用 115200，当前无响应。');serialDialog(state.nodes.find(n=>n.serial))},
  serialRun(){serialRun(txt('serialIn'))},serialCmd(n,t){serialRun(t)}
};
document.addEventListener('keydown',e=>{if(e.target.id==='serialIn'&&e.key==='Enter'){e.preventDefault();serialRun(txt('serialIn'))}});
