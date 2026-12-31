// Autosave and three local checkpoints. A damaged or externally updated
// record stays untouched until the user chooses what to keep.
let saveIssue='',lastAuto=null;
const saveNotes={
  damaged:['存档异常','自动存档损坏或版本不兼容，原内容已保留。请先读取可用的手动存档，或继续当前练习。确认替换后才会恢复自动保存。'],
  changed:['另页已更新','另一页面已更新或清除了自动存档，当前页面已暂停写入。可先保存到空的手动存档，再读取最新进度。'],
  quota:['空间不足','浏览器存储空间不足。可删除不用的手动存档，再重试自动保存。关闭页面前请确认保存状态。'],
  blocked:['未保存','浏览器未允许本地存储。当前改动只在本次会话中有效。请检查浏览器设置后重试。']
};
const savePaused=()=>saveIssue==='damaged'||saveIssue==='changed';
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function checkProgress(obj){
  const error=()=>{throw Error('存档结构损坏或版本不兼容。')};
  if(obj?.version!==3||!Array.isArray(obj.nodes)||obj.nodes.length<3||obj.nodes.length>23||
    !obj.nodes.some(n=>n?.id===obj.selected)||!isRecord(obj.usb)||!isRecord(obj.switches)||
    !Array.isArray(obj.switches.vlans)||!Array.isArray(obj.switches.sr)||!Array.isArray(obj.journal)||
    !Array.isArray(obj.slurm?.ids)||!Array.isArray(obj.slurm?.jobs))error();
  obj.nodes.forEach((n,i)=>{
    if(n?.id!==i+1||typeof n.name!=='string'||!validName(n.name)||typeof n.asset!=='string'||
      !isRecord(n.parts)||!isRecord(n.flags)||!isRecord(n.wires)||
      ![n.ac,n.sfp,n.events,n.removed,n.shell].every(Array.isArray)||
      Object.entries(n.wires).some(([jack,w])=>!allJacks.includes(jack)||!isRecord(w)||!['cisco','dell'].includes(w.sw)||!Number.isInteger(w.port))||
      n.shell.some(line=>!isRecord(line)||typeof line.cmd!=='string'||typeof line.output!=='string'))error();
    if(n.boot==='installing')n.boot='install';
  });
  if(obj.slurm.jobs.some(j=>!isRecord(j)||!Array.isArray(j.nodes)||!Number.isInteger(j.tasks)||
    j.tasks<1||j.tasks>24*obj.nodes.length))error();
  return obj;
}
function saveBadge(){
  if(saveIssue)return act('slots',saveNotes[saveIssue][0],'saveStatus saveProblem','alert',saveNotes[saveIssue][1]);
  return act('log','已保存','saveStatus','cloud','进度已保存在当前浏览器，查看操作记录');
}
function reportSave(issue){
  if(saveIssue!==issue){
    saveIssue=issue;
    const badge=$('.headTools .saveStatus');
    if(badge){
      badge.outerHTML=saveBadge();
      if(issue)toast(saveNotes[issue][0]+'，请打开「本地存档」查看。',false);
    }
  }
  return !issue;
}
function storageErrorType(e){
  return e?.name==='QuotaExceededError'?'quota':'blocked';
}
function persistProgress(expected=lastAuto){
  try{
    if(localStorage.getItem(labKey)!==expected)return reportSave('changed');
    const raw=JSON.stringify(state);
    localStorage.setItem(labKey,raw);lastAuto=raw;
    return reportSave('');
  }catch(e){return reportSave(storageErrorType(e))}
}
function save(){
  scheduleVM();
  if(savePaused())return false;
  return persistProgress();
}
function loadState(){
  try{lastAuto=localStorage.getItem(labKey)}
  catch{reportSave('blocked');return}
  if(lastAuto!==null){
    try{state=checkProgress(JSON.parse(lastAuto));tickJobs()}
    catch{state=makeState();reportSave('damaged')}
    return;
  }
  log('实验开始，三台服务器已放置在工作台。');save();
}
window.addEventListener('storage',e=>{
  if(e.key!==labKey&&e.key!==null)return;
  // Earlier events may still be queued after a deliberate restore.
  try{if(e.storageArea===localStorage&&localStorage.getItem(labKey)!==lastAuto)reportSave('changed')}
  catch{reportSave('blocked')}
});
function checkpoint(i){
  const key=labKey+'.save'+i;
  let raw;
  try{raw=localStorage.getItem(key)}catch{return {key,blocked:true}}
  if(raw===null)return {key,raw};
  try{
    const item=JSON.parse(raw);
    return {key,raw,time:item.time,state:checkProgress(item.state)};
  }catch{return {key,raw,damaged:true}}
}
function slots(){
  let body='';
  if(saveIssue){
    body=note(saveNotes[saveIssue][1],'warn','alert')+'<div class="row saveOptions">'+
      (saveIssue==='changed'?act('readAuto','读取最新进度','tiny','rotate'):'')+
      act('retryAuto',savePaused()?'替换自动存档':'重试自动保存','tiny','drive')+'</div>';
  }
  body+=range(3).map(i=>{
    const slot=checkpoint(i),has=!!slot.state||slot.damaged;
    const desc=slot.blocked?'浏览器存储不可用':slot.damaged?'无法读取 · 原内容已保留':slot.state?
      safe(slot.time)+' · '+slot.state.nodes.length+' 台服务器':'空存档';
    const tools=act('writeSlot:'+i,has?'覆盖':'保存','tiny','drive','',slot.blocked)+
      act('readSlot:'+i,'读取','tiny','','',!slot.state)+(has?ib('eraseSlot:'+i,'trash','删除存档 '+i,'tiny'):'');
    return `<div class="saveRow"><div><h3>存档 ${i}</h3><small>${desc}</small></div><div class="row">${tools}</div></div>`;
  }).join('');
  dialog('本地实验存档',body+note('自动保存与三个手动存档独立。存档只保留在当前浏览器和访问地址，不包含真实 Ubuntu 虚拟磁盘。'),act('close','返回'));
}
function restoreProgress(next,label,raw){
  confirmLab(label,'<p>会替换离线进度和接线，可撤销。运行中的虚拟机网络可能中断。不会替换真实虚拟磁盘。</p>',()=>{
    if(raw!==undefined){
      try{if(localStorage.getItem(labKey)!==raw)return fail('自动存档又有更新，请重新读取。')}
      catch{return fail('无法读取浏览器存储。')}
      lastAuto=raw;reportSave('');
    }
    commit('已'+label,()=>{state=next;state.session=nowToken();resetUI();ui.view='hardware';ui.xray=false});
  },'读取');
}
const storageActions={
  slots(){slots()},
  retryAuto(){
    let raw;
    try{raw=localStorage.getItem(labKey)}catch{return fail(saveNotes.blocked[1])}
    const write=()=>{
      if(persistProgress(raw)){scheduleVM();slots();toast('当前进度已保存，自动保存已恢复。')}
      else{slots();fail(saveNotes[saveIssue][1])}
    };
    if(raw!==null&&(raw!==lastAuto||saveIssue==='damaged'||saveIssue==='changed'))
      return confirmLab('替换自动存档','<p>使用本页当前进度替换浏览器中的自动存档？原自动存档无法撤销，三个手动存档不受影响。</p>',write,'确认替换',true);
    write();
  },
  readAuto(){
    try{
      const raw=localStorage.getItem(labKey);
      if(raw===null)return fail('最新自动存档已被清除。可选择手动存档，或保存本页进度。');
      restoreProgress(checkProgress(JSON.parse(raw)),'读取最新进度',raw);
    }catch{fail('最新自动存档无法读取，请选择手动存档。')}
  },
  writeSlot(n,i){
    if(state.nodes.some(x=>x.boot==='installing'))return fail('请等安装完成后再存档。');
    const slot=checkpoint(i);
    if(slot.blocked)return fail(saveNotes.blocked[1]);
    function write(){
      try{
        if(localStorage.getItem(slot.key)!==slot.raw)return fail('存档已变更，请重新选择。');
        localStorage.setItem(slot.key,JSON.stringify({time:new Date().toLocaleString('zh-CN'),state}));
        slots();toast('已写入存档 '+i);
      }catch(e){fail(saveNotes[storageErrorType(e)][1])}
    }
    if(slot.raw!==null)return confirmLab('覆盖存档 '+i,'<p>仅替换这个手动存档。</p>',write,'覆盖',true);
    write();
  },
  readSlot(n,i){
    const slot=checkpoint(i);
    if(!slot.state)return fail('存档无法读取。');
    restoreProgress(slot.state,'读取存档 '+i);
  },
  eraseSlot(n,i){
    const slot=checkpoint(i);
    if(slot.raw==null)return fail('此存档已不可用。');
    confirmLab('删除存档 '+i,'<p>只删除这个手动存档，操作无法撤销。当前实验进度和虚拟磁盘不受影响。</p>',()=>{
      try{
        if(localStorage.getItem(slot.key)!==slot.raw)return fail('存档已变更，请重新选择。');
        localStorage.removeItem(slot.key);
        if(saveIssue==='quota')save();
        slots();toast('已删除存档 '+i);
      }catch{fail('无法删除此存档。')}
    },'删除',true);
  }
};
