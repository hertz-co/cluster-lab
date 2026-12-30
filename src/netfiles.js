// The web editor writes exactly the same file seen by the offline shell.
const validIPv4=s=>typeof s==='string'&&/^(?:\d{1,3}\.){3}\d{1,3}$/.test(s)&&s.split('.').every(k=>+k<=255&&String(+k)===k)&&s!=='0.0.0.0';
function parseNetplan(n,files=diskFiles(n)){
  let names=Object.keys(files).filter(k=>/^\/etc\/netplan\/[^/]+\.yaml$/.test(k)).sort(),merged=Object.create(null),label='';
  if(!names.length)throw Error('没有找到 /etc/netplan/*.yaml 配置文件。');
  for(const p of names){
    label=p+': ';let doc;
    if(!files[p].trim())continue;
    try{doc=LabModules.parse(files[p],{maxAliasCount:10,merge:false,stringKeys:true})}
    catch(e){throw Error(label+e.message)}
    if(doc?.network?.version!==2)throw Error(label+'network.version 必须为 2，请检查缩进。');
    let eth=doc.network.ethernets;if(!eth||typeof eth!=='object'||Array.isArray(eth))throw Error(label+'缺少 network.ethernets 映射。');
    if(doc.network.renderer&&!['networkd','NetworkManager'].includes(doc.network.renderer))throw Error(label+'不支持的 renderer。');
    for(const [key,item]of Object.entries(eth)){
      let nic=item?.['set-name']||key;
      if(!Object.values(nicName).includes(nic)||nic==='IMM2')throw Error(label+'未找到接口 '+nic+'。请先运行 ip -br link。');
      if(!item||typeof item!=='object'||Array.isArray(item))throw Error(label+'接口 '+nic+' 需要键值配置。');
      for(const k of Object.keys(item)){
        if(!['dhcp4','dhcp6','addresses','routes','nameservers','gateway4','gateway6','optional','match','set-name','mtu','renderer','link-local','accept-ra','dhcp4-overrides','dhcp6-overrides','wakeonlan','activation-mode','macaddress','critical','ignore-carrier','optional-addresses','routing-policy'].includes(k))throw Error(label+nic+' 中未识别的字段 '+k);
      }
      merged[nic]={...merged[nic],...item};
    }
  }
  let mg='',fast='',gw='',dns='',seenRoute=false,notes=[];
  for(const [nic,it]of Object.entries(merged)){
    if(!['eno4','enp17s0f0'].includes(nic)){notes.push(nic+' 已保留，离线模型只启用 eno4 和 enp17s0f0。');continue}
    const k=nic==='eno4'?'mg':'fast';
    if(it.dhcp4!=null&&![true,false,'yes','no','on','off'].includes(it.dhcp4))throw Error(nic+': dhcp4 需要布尔值。');
    const addresses=it.addresses??[];
    if(!Array.isArray(addresses))throw Error(nic+': addresses 应为 YAML 列表，例如 ['+plan(n,k)+'/24]。');
    const addr=addresses.find(x=>typeof x==='string'&&!x.includes(':'));
    if(addr){
      const [ip,len]=addr.split('/');
      if(len!=='24'||addr!==ip+'/24')throw Error(nic+' 在本机架中需配置 /24 前缀。');
      const err=addressError(n,k,ip);if(err)throw Error(nic+': '+err);
      if(k==='mg')mg=ip;else fast=ip;
    }else if([true,'yes','on'].includes(it.dhcp4))notes.push(nic+' 未提供 DHCP 租约，请按交接配置改为静态地址。');
    if(it.routes&&!Array.isArray(it.routes))throw Error(nic+': routes 应为列表。');
    for(const route of [...(it.routes||[]),...(it.gateway4?[{to:'default',via:it.gateway4}]:[])]){
      if(!route||typeof route!=='object'||!route.to)throw Error(nic+': 路由缺少 to 字段。');
      if(['default','0.0.0.0/0'].includes(route.to)){
        if(k==='fast'||seenRoute)throw Error('请为 eno4 保留一条 IPv4 默认路由，计算网使用直连路由。');
        if(!validIPv4(route.via)||!route.via.startsWith('192.168.137.'))throw Error('eno4 网关须为管理网 IPv4 地址。');
        seenRoute=true;gw=route.via;
      }
    }
    if(it.nameservers){
      const arr=it.nameservers.addresses||[];
      if(!Array.isArray(arr)||arr.some(x=>!validIPv4(x)))throw Error(nic+': nameservers.addresses 应为 IPv4 列表。');
      if(arr.length&&!dns)dns=arr[0];
    }
  }
  if(!mg&&!fast)throw Error('没有静态 IPv4 地址，当前离线机架没有 DHCP 地址池。');
  if(!mg||!fast)notes.push('仅一张网卡有静态地址。双网测试需要分别配置管理口和光口。');
  if(gw!==gateway||!dns)notes.push('请检查默认路由与 DNS，当前设置可能无法访问软件源。');
  return {mg,fast,gw,dns,notes};
}
function setNetResult(n,net,mode='apply',timeout=120){
  const {mg,fast,gw,dns}=net;
  if(mode==='generate')return;
  if(mode==='try'){
    if(n.netTry)throw Error('有待确认的 Netplan 变更，请先确认或回滚。');
    n.netTry={until:Date.now()+timeout*1000,old:{mg:n.mg,fast:n.fast,gw:n.gw,dns:n.dns,conf:n.conf,flags:{...n.flags}}};
  }else delete n.netTry;
  if(n.mg!==mg||n.fast!==fast)n.flags.hosts=!!changedFile('/etc/hosts',n);
  if(n.mg&&n.mg!==mg)n.conf=false;
  Object.assign(n,{mg,fast,gw,dns});
  eventMsg(n,'netplan '+mode+' · '+(mg||'—')+' / '+(fast||'—'));
}
function resolveTry(n,accept){
  if(!n?.netTry)return;
  if(!accept)Object.assign(n,n.netTry.old);
  delete n.netTry;log(accept?'Netplan 试用已确认':'Netplan 已恢复原运行时地址，请复核磁盘文件',n);
  save();render();$('#cmdline')?.focus();
}
function netBanner(n){
  return n.netTry?`<div class="netTry"><span>确认新配置？<b data-try="${n.id}">${Math.max(0,Math.ceil((n.netTry.until-Date.now())/1000))}</b> 秒后回滚</span>${act('tryAccept:'+n.id,'确认 Enter','tiny primary')+act('tryUndo:'+n.id,'还原','tiny')}</div>`:'';
}
setInterval(()=>{
  for(let n of state.nodes){
    if(!n.netTry)continue;
    if(Date.now()>=n.netTry.until){resolveTry(n,false);toast(n.name+' 配置确认超时，已还原运行时地址。',false)}
    else for(const e of $$('[data-try="'+n.id+'"]'))e.textContent=Math.ceil((n.netTry.until-Date.now())/1000);
  }
},500);
function netEditor(n){
  const draft=ui.netDraft?.[state.session+'-'+n.id]??readDisk(n,planPath)??'';
  return `<div class="spread"><h3>${safe(n.name)} · Netplan</h3>${pill('离线文件系统','info')}</div>
    ${!linux(n)?note('开机进入 Linux 后才能保存。可以先查看示例或切换到真实 Ubuntu。','warn'):''}
    ${netBanner(n)}
    <div class="netPath"><span>${icon('file',16)}${planPath}</span><span>0600</span></div>
    <textarea id="netSource" aria-label="手动编辑 Netplan YAML 配置文件" class="configText" rows="16" spellcheck="false" autocapitalize="off" autocomplete="off">${safe(draft)}</textarea>
    <div class="spread textTools"><span id="netEditStatus">${draft!==readDisk(n,planPath)?'未写入磁盘':'已读取磁盘内容'}</span>
      <div class="row">${act('netExample','查看示例','tiny','file')+act('netInShell','在终端编辑','tiny','terminal','',!linux(n))}</div></div>
    <div class="row">${act('writeNet','保存文件','','file','仅写入文件，不应用',!linux(n))+act('netExec:generate','校验语法','','check','sudo netplan generate',!linux(n))+act('netExec:try','netplan try','','rotate','临时应用，超时回退',!linux(n))+act('netExec:apply','netplan apply','primary','play','应用已保存的配置',!linux(n))}</div>
    <div id="netResult" role="status"></div>
    <p class="small muted">按 Ctrl+S 写入文件。应用前先核对缩进、接口名和默认路由。真实 Ubuntu 请在串口中执行 sudo ls /etc/netplan/，再用 nano 或 vim 编辑实际文件。</p>
    ${ui.netAdvice?note(safe(ui.netAdvice)):''}`;
}
function checkNet(version,n){
  if(!linux(n))return fail('请先安装并启动 Linux。');
  const draft=$('#netSource')?.value,actual=readDisk(n,planPath)||'';
  let box=$('#netResult');
  if(draft!==actual){box.innerHTML=note('编辑器内容还未保存。请先按 Ctrl+S，避免把旧配置应用到网卡上。','warn','alert');return}
  try{
    const item=parseNetplan(n);
    if(version==='generate'){box.innerHTML=note('sudo netplan generate · 配置校验通过。'+item.notes.join(' '),'good','check');return}
    if(n.netTry&&version==='try')return fail('本次变更尚未确认。');
    commit('sudo netplan '+version+' · '+n.name,()=>{setNetResult(n,item,version);ui.netAdvice=item.notes.join(' ')});
    if(version==='apply'&&$('#netResult'))$('#netResult').innerHTML=note('运行时地址已更新。使用 ip -br addr、ip route 检查接口和路由。','good','check');
  }catch(e){box.innerHTML=note('<pre>'+safe(e.message)+'</pre>','warn','alert');box.scrollIntoView({block:'nearest'})}
}
function saveNetFile(n){
  if(!linux(n))return fail('请先安装并启动 Linux。');
  const value=$('#netSource').value;writeDisk(n,planPath,value,'600');delete ui.netDraft?.[state.session+'-'+n.id];save();
  log(n.name+' · 保存 '+planPath,n);$('#netEditStatus').textContent='已写入磁盘 · 尚未应用';
  $('#netResult').innerHTML='';
}
function netExample(n){
  const sample=netplan(n,plan(n,'mg'),plan(n,'fast'),gateway,gateway)+'\n';
  dialog('静态双网示例 · '+safe(n.name),codeBox(sample,planPath,true)+note('请按实际地址修改。终端内执行 sudo nano '+planPath+'，Ctrl+O、Enter 写入，Ctrl+X 退出。')+
    codeBox('sudo chmod 600 '+planPath+'\nsudo netplan generate\nsudo netplan try\nip -br a\nip route','建议操作顺序',true),
    act('close','返回')+act('useSample','放入编辑器','','file'));
}
function wanView(){
  const s=state.switches,wan=s.wan!==false,lan=s.laptop&&s.cisco;
  const part=(i,l,sub)=>`<div class="wanPart">${i}<b>${l}</b><small>${sub}</small></div>`;
  const wire=(key,up,msg)=>`<button class="wanCable ${up?'plugged':''}" data-act="toggleWire:${key}" title="${up?'拔下':'插入'}${msg}"><span>${msg}</span><i><b></b></i><small>${up?'拔下网线':'插入网线'}</small></button>`;
  return `<div class="wanCard"><div class="spread"><h3>外网接入</h3>${act('gateway','网关设置','tiny','sliders')}</div>
   <div class="wanRoute">${part(icon('cloud',37),'互联网','上联网口')+wire('wan',wan,'WAN · RJ45')+part(art('laptop'),'NAT 网关',s.ics?'192.168.137.1':'共享已关')+wire('laptop',s.laptop,'LAN · Cat 6')+part(art('cisco'),'Cisco P24',s.cisco?'管理交换机':'电源已关')}</div>
   <div class="wanNote">${pickStatus(wan&&s.ics&&lan,'上联已接通','上联断开')}<span>${realAvailable()?'真实 Ubuntu 经用户态 NAT 出站。交换机电源、端口和两根网线会影响虚拟机。':'离线页按接线模拟外网。在本地 Ubuntu 实验室中可通过同一网关真实出站。'}</span></div></div>`;
}
const netFileActions={
  writeNet:saveNetFile,netExec(n,key){checkNet(key,n)},netExample,
  netInShell(n){openShell(n,'sudo nano '+planPath,'net')},
  tryAccept(n,id){resolveTry(nodeBy(id),true)},tryUndo(n,id){resolveTry(nodeBy(id),false)},
  useSample(n){
    closeDialog();let e=$('#netSource');if(!e)return;
    e.value=netplan(n,plan(n,'mg'),plan(n,'fast'),gateway,gateway)+'\n';e.dispatchEvent(new Event('input',{bubbles:true}));e.focus();
  },
  toggleWire(n,key){
    if(!['wan','laptop'].includes(key))return;
    const s=state.switches;const attached=s[key]!==false;
    commit((attached?'已拔下':'已插入')+(key==='wan'?'外网上联网线':'Cisco P24 管理网线'),()=>{s[key]=!attached});
  }
};
document.addEventListener('input',e=>{
  if(e.target.id!=='netSource')return;
  ui.netDraft??={};ui.netDraft[state.session+'-'+current().id]=e.target.value;
  $('#netEditStatus').textContent='已修改 · Ctrl+S 保存';$('#netResult').innerHTML='';
});
document.addEventListener('keydown',e=>{
  if(e.target.id!=='netSource')return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveNetFile(current())}
  if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();e.target.setRangeText('  ',e.target.selectionStart,e.target.selectionEnd,'end');e.target.dispatchEvent(new Event('input',{bubbles:true}))}
});

