const $=(s,root=document)=>root.querySelector(s);
const $$=(s,root=document)=>[...root.querySelectorAll(s)];
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const txt=(id,alt='')=>document.getElementById(id)?.value.trim()??alt;
const act=(action,text,cls='',sym='',title='',disabled=false)=>`<button type="button" class="btn ${cls}" data-act="${safe(action)}" ${title?'title="'+safe(title)+'" aria-label="'+safe(title)+'"':''} ${disabled?'disabled':''}>${sym?icon(sym):''}${text}</button>`;
const ib=(action,sym,title,cls='',disabled=false)=>act(action,'','iconBtn '+cls,sym,title,disabled);
const pill=(label,type='')=>`<span class="pill ${type}">${label}</span>`;
const field=(title,id,value='',attrs='')=>`<label class="field"><span>${title}</span><input id="${id}" value="${safe(value)}" autocomplete="off" spellcheck="false" ${attrs}></label>`;
const select=(id,opts,chosen='',attrs='')=>`<select id="${id}" ${attrs}>${opts.map(o=>{let [key,title]=Array.isArray(o)?o:[o,o];return `<option value="${safe(key)}" ${String(key)===String(chosen)?'selected':''}>${safe(title)}</option>`}).join('')}</select>`;
const pick=(title,id,opts,chosen='',attrs='')=>`<label class="field"><span>${title}</span>${select(id,opts,chosen,attrs)}</label>`;
const check=(id,title,value=false,disabled=false)=>`<label class="check"><input type="checkbox" id="${id}" ${value?'checked':''} ${disabled?'disabled':''}><span>${title}</span></label>`;
const note=(msg,type='',sym='info')=>`<div class="note ${type}">${icon(sym,17)}<div>${msg}</div></div>`;
const kv=(a,b)=>`<div class="kv"><span>${a}</span><strong>${b}</strong></div>`;
const card=(title,body,cls='')=>`<section class="card ${cls}">${title?'<h3>'+title+'</h3>':''}${body}</section>`;
const codeBox=(s,title='',copy=false)=>`<div class="codebox">${title?`<div>${title}${copy?ib('copy','copy','复制内容'):''}</div>`:''}<pre>${safe(s)}</pre></div>`;
const tabs=(items,choice,action,cls='')=>`<div class="segments ${cls}">${items.map(([k,t,ico])=>act(action+':'+k,t,k===choice?'active':'',ico||'')).join('')}</div>`;
const pTitle=(title,sub='',action='')=>`<div class="sectionTitle"><div><h2>${title}</h2>${sub?'<p>'+sub+'</p>':''}</div>${action}</div>`;
const paneTitle=(title,sym='',close='')=>`<div class="paneTitle"><h2>${sym?icon(sym,20):''}${title}</h2>${close?ib(close,'x','返回'):''}</div>`;
const section=(title,body)=>`<section class="subsection"><h3>${title}</h3>${body}</section>`;
const empty=(message,sym='info')=>`<div class="empty">${icon(sym,30)}<p>${message}</p></div>`;
const codePill=s=>`<code>${safe(s)}</code>`;
const views=[['hardware','硬件装配','cube'],['wire','网络布线','network'],['console','系统控制台','monitor'],['bmc','带外管理','bmc'],['slurm','Slurm 调度','jobs'],['tune','性能调优','chart']];
const ui={view:'hardware',camera:'inside',zoom:1,panX:0,panY:0,yaw:38,pitch:33,labels:true,exploded:false,part:'',step:-1,tray:'all',focus:false,drawer:'',folds:{},cable:'',source:null,target:null,net:'patch',switchTab:'dell',portPage:0,portShow:1,swport:1,wirePage:0,remote:false,shift:false,caps:false,kmenu:0,terminalIndex:0,termHistory:[],terminalDraft:'',bmcTab:'status',sched:'setup',more:false,installing:false,lesson:'guide',selectedJob:0};
let snapshots=[],future=[],stored=true,confirmAction=null,toastTimer=0,beforeDialog=null;
function save(){
  scheduleVM();
  try{localStorage.setItem(labKey,JSON.stringify(state));stored=true}catch{stored=false}
}
function loadState(){
  try{
    const raw=localStorage.getItem(labKey);
    if(raw){
      const obj=JSON.parse(raw);if(obj.version===3&&Array.isArray(obj.nodes)&&obj.nodes.length>=3&&obj.nodes.length<=23&&obj.nodes.every(n=>validName(n.name)&&n.parts&&n.wires)){
        state=obj;
        state.nodes.forEach(n=>{if(n.boot==='installing')n.boot='install'});
        tickJobs();
        return;
      }
    }
  }catch{stored=false}
  log('实验开始，三台服务器已放置在工作台。');save();
}
function toast(message,ok=true){
  if(!message)return;
  const el=$('#feedback');
  el.innerHTML=icon(ok?'circlecheck':'alert',19)+'<span>'+safe(message)+'</span>';el.className='shown'+(ok?'':' bad');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.className=''},ok?2700:4800);
}
function fail(message){
  let el=$('#modalError');
  if(el&&message){el.innerHTML=note(safe(message),'warn','alert');el.scrollIntoView({block:'nearest'})}
  else toast(message,false);
  return false;
}
function closeDialog(){
  $('#overlay .dialog')?.dispose?.();
  $('#overlay').innerHTML='';$('#lab').inert=false;
  if(beforeDialog&&beforeDialog.isConnected)beforeDialog.focus({preventScroll:true});
  confirmAction=null;beforeDialog=null;
}
function dialog(title,body,actions='',cls=''){
  $('#overlay .dialog')?.dispose?.();
  if(!$('#overlay').firstChild)beforeDialog=document.activeElement;
  $('#lab').inert=true;
  $('#overlay').innerHTML=`<div class="backdrop"><section role="dialog" aria-modal="true" aria-labelledby="modalTitle" class="dialog ${cls}"><div class="dialogTitle"><h2 id="modalTitle">${title}</h2>${ib('close','x','关闭')}</div><div class="dialogBody">${body}<div id="modalError" role="alert"></div></div>${actions?`<div class="dialogFoot">${actions}</div>`:''}</section></div>`;
  ($('#overlay [autofocus]')||$('#overlay button'))?.focus({preventScroll:true});
}
function confirmLab(title,body,action,btn='确定',danger=false){
  confirmAction=action;dialog(title,body,act('close','取消')+act('confirm',btn,danger?'danger':'primary'),'compact');
}
function commit(msg,mutate,options={}){
  let prev=clone(state),error;
  try{error=mutate?.()}catch(e){state=prev;throw e}
  if(typeof error==='string'&&error){state=prev;return fail(error)}
  if(options.history!==false){
    snapshots.push(prev);if(snapshots.length>45)snapshots.shift();future=[];
  }
  if(msg)log(msg,options.node||current());tickJobs();save();
  if(!options.keep)closeDialog();
  if(options.render!==false)render();
  if(!options.silent&&msg)toast(msg);
  return true;
}
function undo(direction){
  let a=direction==='undo'?snapshots:future,b=direction==='undo'?future:snapshots;
  if(!a.length)return;
  b.push(state);state=a.pop();
  resetUI();tickJobs();save();render();toast(direction==='undo'?'已撤销上一次操作':'已重做操作');
}
function resetUI(){
  Object.assign(ui,{wide:false,part:'',step:-1,source:null,target:null,cable:'',drawer:'',more:false,remote:false,kmenu:0,wirePage:Math.floor((current().id-1)/3),portPage:0,portShow:1,swport:1,focus:false,installing:false,terminalDraft:'',terminalIndex:0});
  setCamera('inside',false);closeDialog();
}
function go(view,extra={}){
  if(!views.some(x=>x[0]===view))return;
  const changed=ui.view!==view;
  Object.assign(ui,{view,wide:false,part:'',drawer:'',more:false,step:-1,focus:false,source:null,target:null,remote:false},extra);
  closeDialog();render(changed);
}
function chooseNode(id){
  if(!nodeBy(id))return;
  state.selected=+id;resetUI();save();render(true);
}
const mobileNav={hardware:'硬件',wire:'布线',console:'控制台',bmc:'带外',slurm:'Slurm',tune:'调优'};
function header(){
  return `<header id="top"><div class="brand">${ib('drawer:devices','panel','设备列表','mobileOnly')}${logo}<strong>Cluster<span>Lab</span></strong></div>
   <nav aria-label="工作区">${views.map(([key,t,i])=>act('view:'+key,'<span class="navLong">'+t+'</span><span class="navShort">'+mobileNav[key]+'</span>',ui.view===key?'active':'',i,t)).join('')}</nav>
   <div class="headTools">${act('log',stored?'已保存':'本次会话','saveStatus',stored?'cloud':'alert',stored?'进度已保存在当前浏览器，查看操作记录':'当前浏览器无法持久保存')}<i></i>${act('manual','实验手册','manualBtn','book')}${ib('more','dots','更多操作','moreBtn')}${ib('drawer:side','checklist','打开操作面板','mobileGuide')}</div></header>`;
}
function treeGroup(id,title,items){
  return `<section class="treeGroup">${act('fold:'+id,title+'<span class="count">'+items.length+'</span>','treeHead',ui.folds[id]?'right':'down')}${ui.folds[id]?'':items.join('')}</section>`;
}
function deviceRow(cmd,image,label,desc,status='',active=false){
  let labelStatus=status==='warn'?'需要排查':status==='on'?'在线':status==='off'?'已关机':'';
  return `<button type="button" class="device ${active?'chosen':''}" data-act="${cmd}" aria-label="${safe(label+' '+desc+' '+labelStatus)}">${art(image)}<span><b>${safe(label)}</b><small>${safe(desc)}</small></span>${status==='warn'?icon('alert',16,'amber'):status?'<i title="'+labelStatus+'" class="led '+status+'"></i>':''}</button>`;
}
function devices(){
  const nodes=state.nodes.map(n=>deviceRow('select:'+n.id,'rack',guestListView()?vmLabel(n):n.name,n.asset+' · '+role(n),guestListView()?(vmUp(n)?'on':'off'):n.fault?'warn':n.on?'on':'off',n.id===state.selected));
  return `<div class="sideheading"><h2>设备列表</h2>${ib('add','plus','添加服务器','smallAdd')}</div><div class="deviceScroll">${treeGroup('server','服务器',nodes)}
  ${act('add','添加服务器','addNode','plus')}
  ${treeGroup('switch','交换机',[deviceRow('switch:dell','dell','Dell 万兆交换机','计算网 · SFP+',state.switches.dell?'on':'off'),deviceRow('switch:cisco','cisco','Cisco 交换机','管理网 · RJ45',state.switches.cisco?'on':'off')])}
  ${treeGroup('local','辅助设备',[deviceRow('station','display','KVM 工作站','显示器 · 键盘 · 鼠标'),deviceRow('gateway','laptop','管理笔记本',state.switches.ics?'Windows · 网络共享':'Windows · 局域网')])}</div>
  <div class="deviceFoot">${act('vmMode:real',vmToken?'Ubuntu 实例':'真实 Ubuntu','sceneBtn vmEntry','terminal')+act('scenarios','实验场景','sceneBtn','layers')+act('log','操作记录','sceneBtn','log')}</div>`;
}
function rightSide(){
  if(ui.real&&['console','slurm'].includes(ui.view))return vmPane(current());
  switch(ui.view){
    case 'hardware':return ui.part?partPane(current(),ui.part):guide(current());
    case 'wire':return networkPane(current());
    case 'console':return consolePane(current());
    case 'bmc':return bmcPane(current());
    case 'slurm':return schedulerPane();
    case 'tune':return performancePane();
  }
}
function center(){
  if(ui.real&&['console','slurm'].includes(ui.view))return vmConsole(current(),ui.view==='slurm');
  switch(ui.view){
    case 'hardware':return hardware(current());
    case 'wire':return network(current());
    case 'console':return consoleView(current());
    case 'bmc':return bmcView(current());
    case 'slurm':return scheduler();
    case 'tune':return performanceView();
  }
}
function render(fresh=false){
  const lab=$('#lab'),scrolls={};
  if(!fresh)$$('.deviceScroll,.paneScroll,.midScroll,.trayItems,.panelContent,.termOut,.switchPortList').forEach(e=>{scrolls[e.classList[0]]=[e.scrollTop,e.scrollLeft]});
  const prior=$('#cmdline');if(prior)ui.terminalDraft=prior.value;
  let focusCmd=prior&&document.activeElement===prior;
  lab.className='mode-'+ui.view+(ui.wide?' wideTerm':'')+(ui.focus?' focus':'')+(ui.drawer?' show-'+ui.drawer:'');
  lab.innerHTML=header()+`<div class="layout"><aside id="devices">${devices()}</aside><main id="main">${center()}</main><aside id="inspector">${rightSide()}</aside></div>${ui.drawer?'<button aria-label="收起面板" data-act="drawer" class="dismiss"></button>':''}`;
  for(let [k,[y,x]] of Object.entries(scrolls)){let e=$('.'+k);if(e){e.scrollTop=y;e.scrollLeft=x}}
  if(ui.view==='hardware')mountModel();
  else {modelWatcher?.disconnect();clearTimeout(settleTimer);cancelAnimationFrame(drawFrame)}
  if(ui.view==='wire')mountWires();else cableWatcher?.disconnect();
  if(ui.view==='console'){
    if($('#cmdline')){$('#cmdline').value=ui.terminalDraft;if(focusCmd)$('#cmdline').focus({preventScroll:true})}
    let out=$('.termOut');if(out)out.scrollTop=out.scrollHeight;
    if(!ui.real){mountMouse();mountEditor();if(!$('#overlay').firstChild&&!ui.drawer&&$('#cmdline:not(:disabled)')&&!window.getSelection()?.toString())$('#cmdline').focus({preventScroll:true})}
  }
  if(ui.view==='slurm')updateJobBars();
  if(ui.view==='tune')previewTune();
  mountVM();
  if(fresh&&$('.device.chosen')){let active=$('.device.chosen'),parent=$('.deviceScroll');if(active.offsetTop+active.offsetHeight>parent.clientHeight)parent.scrollTop=Math.max(0,active.offsetTop-120)}
}
function addNode(){
  if(state.nodes.length>=23)return fail('本练习的 Cisco 管理网和带外网已各用满 23 个端口。');
  let id=state.nodes.length+1,proposed=num(id);
  while(state.nodes.some(n=>n.name===proposed))proposed+='x';
  dialog('添加服务器',`<div class="product">${art('rack')}<div><h3>System x3650 M5 · 2U</h3><p>双路 6 核 · 24 线程 · 10 GbE</p></div></div>
  <div class="formGrid">${field('主机名','newName',proposed,'maxlength="24" autofocus')+field('资产编号','newAsset','ESX'+pad(7+id),'maxlength="20"')+pick('内存配置','newRAM',[[4,'64 GB · 4 条'],[8,'128 GB · 8 条'],[16,'256 GB · 16 条'],[24,'384 GB · 24 条']],8)+pick('SAS 硬盘','newDisk',[[2,'2 × 600 GB'],[4,'4 × 600 GB'],[8,'8 × 600 GB']],4)}</div>${check('newFault','加入 RAID 磁盘识别故障')}${note('新增机器处于断电状态。建议管理网 '+plan({id},'mg')+'，计算网 '+plan({id},'fast')+'。') }`,act('close','取消')+act('addNow','添加到实验室','primary','plus'));
}
function addNow(){
  const id=state.nodes.length+1,name=txt('newName'),asset=txt('newAsset');
  if(id>23)return fail('端口已用满。');
  let error=nameError({id},name);if(error)return fail(error);
  if(!/^[a-zA-Z0-9_-]{1,20}$/.test(asset)||state.nodes.some(x=>x.asset.toLowerCase()===asset.toLowerCase()))return fail('资产编号需唯一，请使用字母、数字、连字符或下划线。');
  let n=makeNode(id,{asset,name,fault:$('#newFault').checked});
  let order=[1,12,13,24,4,9,16,21,2,11,14,23,5,8,17,20,3,6,7,10,15,18,19,22];
  for(let i of range(24))n.parts['ram'+i]=order.indexOf(i)<+txt('newRAM');
  for(let i of range(8))n.parts['disk'+i]=i<=+txt('newDisk');
  commit('已添加 '+name,()=>{state.nodes.push(n);state.selected=id;resetUI();ui.view='hardware';ui.folds.server=false});
  if($('.device.chosen'))$('.device.chosen').scrollIntoView({block:'nearest'});
}
function eventAction(raw,el){
  let [key,a,b,c]=raw.split(':'),n=current();
  switch(key){
    case 'view':return go(a,a==='bmc'?{bmcTab:ui.real&&vmToken?'guests':'status'}:{});
    case 'select':return chooseNode(a);
    case 'undo':case 'redo':return undo(key);
    case 'close':return closeDialog();
    case 'confirm':{let yes=confirmAction;closeDialog();return yes?.()}
    case 'drawer':ui.drawer=ui.drawer===a?'':(a||'');return render();
    case 'fold':ui.folds[a]=!ui.folds[a];return render();
    case 'add':return addNode();
    case 'addNow':return addNow();
    case 'copy':return copyText(el.closest('.codebox').querySelector('pre').textContent);
    default:
      for(const actions of [measurementActions,videoActions,vmActions,netFileActions,shellActions,bookActions,hardwareActions,wireActions,kvmActions,systemActions,slurmActions,perfActions,manualActions]){
        if(Object.hasOwn(actions,key))return actions[key](n,a,b,c,el);
      }
      console.warn('Unhandled action',raw);return fail('该操作暂不可用。');
  }
}
async function copyText(content){
  try{await navigator.clipboard.writeText(content);toast('已复制到剪贴板')}catch{
    let area=document.createElement('textarea');area.value=content;($('#overlay .dialog')||document.body).appendChild(area);area.select();
    const done=document.execCommand('copy');area.remove();toast(done?'已复制':'请手动选中内容复制。',done);
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]');
  if(button&&!button.disabled){eventAction(button.dataset.act,button);return}
  if(e.target.classList.contains('backdrop'))closeDialog();
});
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.target.closest?.('.xterm'))return;
  const modal=$('#overlay .dialog');
  if(modal){
    if(e.key==='Escape'){closeDialog();e.preventDefault()}
    if(e.key==='Tab'){
      let controls=$$('button:not([disabled]),input:not([disabled]),select,textarea,a[href]',modal).filter(el=>el.offsetParent!==null);
      if(!controls.length)return;
      if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1).focus()}
      else if(!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0].focus()}
    }
    if(e.key==='Enter'&&e.target.tagName==='INPUT'&&!['checkbox','range'].includes(e.target.type)&&!e.target.dataset.enter){
      let btn=$('.dialogFoot .primary');if(btn){e.preventDefault();btn.click()}
    }
    return;
  }
  if(e.key==='Escape'){
    if(ui.wide){ui.wide=false;render()}
    else if(ui.view==='console'&&!ui.real&&!linux(current())&&canSee(current())&&hasKeyboard(current())&&current().on){sendKey(current(),'Escape')}
    else if(ui.drawer){ui.drawer='';render()}
    else if(ui.focus){ui.focus=false;render()}
    else if(ui.part){ui.part='';render()}
    else if(ui.view==='wire'){ui.source=null;ui.target=null;ui.cable='';render()}
    return;
  }
  if(e.target.matches('input,textarea,select'))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo(e.shiftKey?'redo':'undo');return}
  if(ui.view==='console'&&!ui.real&&!e.ctrlKey&&!e.metaKey&&!e.altKey)physicalKey(e);
});
loadState();
if(vmToken&&location.search==='?ubuntu'){ui.real=true;ui.view='console'}
render(true);
setInterval(()=>{
  if(!state.slurm.jobs.some(j=>['PENDING','RUNNING'].includes(j.status)))return;
  const changed=tickJobs();
  if(changed){
    save();
    if(!$('#overlay').firstChild&&!$('input:focus,textarea:focus,select:focus')&&['slurm','bmc','hardware','tune'].includes(ui.view))render();
  }
  if(ui.view==='slurm')updateJobBars();
},480);
