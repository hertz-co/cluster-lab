// Small visual terminal editor for offline practice. The real terminal uses
// Ubuntu's unmodified editors, including their own key and mouse handling.
const editSession=n=>ui.edits?.[state.session+'-'+n.id];
function startEdit(local,n,path,cmd,initial){
  ui.edits??={};const vi=/^vi/.test(cmd);
  ui.edits[state.session+'-'+local.id]={target:n.id,path,vi,buf:initial,original:initial,mode:vi?'normal':'insert',msg:'',start:0,end:0,scroll:0,cut:'',prior:''};
}
function currentEdit(){return editSession(current())}
function editorMarkup(local){
  const ed=editSession(local),vi=ed.vi;
  return `<div class="termEdit" data-mode="${ed.mode}">
    <div class="edTop"><b>${vi?'Vim':'GNU nano'} <small>· 离线</small></b><span id="edPath">${safe(ed.path)}</span>${ib('wideTerm',ui.wide?'exit':'focus','缩放终端')}</div>
    <div class="edSurface"><pre id="edLines"></pre><textarea id="editArea" aria-label="编辑 ${safe(ed.path)}" autocapitalize="off" autocomplete="off" spellcheck="false" wrap="off">${safe(ed.buf)}</textarea></div>
    <div id="edStatus" aria-live="polite"></div>
    <div id="edFooter" class="edFooter">${vi?act('edKey:i','i 插入')+act('edKey:Escape','Esc 普通')+act('edKey:w','<b>:w</b> 写入')+act('edKey:wq','<b>:wq</b> 保存退出')+act('edKey:quit','<b>:q!</b> 放弃'):act('edKey:save','<b>^O</b> 写入')+act('edKey:exit','<b>^X</b> 退出')+act('edKey:cut','<b>^K</b> 剪切行')+act('edKey:uncut','<b>^U</b> 还原行')+act('edKey:find','查找')}</div>
    </div>`;
}
function syncEditor(){
  const ed=currentEdit(),el=$('#editArea');
  if(!ed||!el)return;
  ed.buf=el.value;ed.start=el.selectionStart;ed.end=el.selectionEnd;ed.scroll=el.scrollTop;
}
function edStatus(){
  const ed=currentEdit(),el=$('#editArea'),status=$('#edStatus');if(!ed||!el||!status)return;
  const dirty=ed.buf!==ed.original;
  $('#edPath').textContent=ed.path+(dirty?' *':'');
  $('.termEdit').dataset.mode=ed.mode;
  el.readOnly=ed.mode!=='insert';
  if(['writeName','cmd','find'].includes(ed.mode)){
    const prefix=ed.mode==='writeName'?'File Name to Write: ':ed.mode==='find'?'Search: ':':';
    if(!$('#edAnswer')||status.dataset.prompt!==ed.mode){
      status.dataset.prompt=ed.mode;
      status.innerHTML='<label>'+prefix+'<input id="edAnswer" spellcheck="false" autocomplete="off" aria-label="编辑器命令"></label>'+act('edKey:confirm','Enter','tiny')+act('edKey:cancel','^C','tiny');
      const inp=$('#edAnswer');inp.value=ed.mode==='writeName'?ed.path:'';inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);
    }
  }else if(ed.mode==='ask'){
    status.dataset.prompt='ask';
    status.innerHTML='保存修改？ '+act('edKey:y','Y 保存','tiny')+act('edKey:n','N 放弃','tiny')+act('edKey:cancel','^C 取消','tiny');
    el.focus({preventScroll:true});
  }else{
    status.dataset.prompt='';
    let line=el.value.slice(0,el.selectionStart).split('\n');
    status.innerHTML='<span>'+safe(ed.msg||(ed.vi?(ed.mode==='insert'?'-- INSERT --':'-- NORMAL --'):'^O 保存 · ^X 退出'))+'</span><small>Ln '+line.length+', Col '+(line.at(-1).length+1)+'</small>';
  }
}
function drawLines(){
  const el=$('#editArea');if(!el)return;
  const lines=$('#edLines'),count=Math.min(10000,el.value.split('\n').length);
  if(lines.dataset.rows!==String(count)){lines.dataset.rows=count;lines.textContent=range(count).join('\n')}
  lines.scrollTop=el.scrollTop;
}
function mountEditor(){
  let ed=currentEdit(),el=$('#editArea');if(!el||!ed)return;
  el.value=ed.buf;el.setSelectionRange(ed.start,ed.end);el.scrollTop=ed.scroll;drawLines();edStatus();
  if(!$('#edAnswer')&&!$('#overlay').firstChild)el.focus({preventScroll:true});
  el.oninput=()=>{ed.msg='';syncEditor();drawLines();edStatus()};
  el.onscroll=()=>{syncEditor();drawLines()};
  el.onkeyup=el.onpointerup=()=>{syncEditor();edStatus()};
}
function exitEditor(){
  const n=current();if(!editSession(n))return;
  delete ui.edits[state.session+'-'+n.id];save();render();$('#cmdline')?.focus({preventScroll:true});
}
function edMessage(value){
  const ed=currentEdit();ed.msg=value;ed.mode=ed.vi?'normal':'insert';edStatus();$('#editArea')?.focus({preventScroll:true});
}
function writeEdit(exit=false,path=''){
  const ed=currentEdit(),n=nodeBy(ed.target);syncEditor();
  const p=path?systemPath(n,path):ed.path;
  try{
    let body=ed.buf;
    if(body&&!body.endsWith('\n'))body+='\n';
    writeDisk(n,p,body,diskFor(n).modes[p]||defaultMode(p));
    ed.path=p;ed.original=ed.buf;
    log('写入 '+p,n);save();
    if(p===planPath)delete ui.netDraft?.[state.session+'-'+n.id];
    if(exit)return exitEditor();
    edMessage('Wrote '+body.split('\n').length+' lines · '+p);
  }catch(e){edMessage(labError(e))}
}
function edCommand(key){
  const ed=currentEdit(),el=$('#editArea');if(!ed||!el)return;
  syncEditor();ed.msg='';
  if(key==='cancel'||key==='Escape')return edMessage('');
  if(key==='confirm'){
    let val=$('#edAnswer')?.value.trim()||'';
    if(ed.mode==='writeName')return writeEdit(ed.exitAfterWrite,val);
    if(ed.mode==='find'){
      let pos=ed.buf.indexOf(val,el.selectionEnd);if(pos<0)pos=ed.buf.indexOf(val);
      if(pos<0)return edMessage('未找到 '+val);
      el.setSelectionRange(pos,pos+val.length);syncEditor();return edMessage('找到 '+val);
    }
    if(ed.mode==='cmd'){
      if(['wq','wq!','x','x!'].includes(val))return writeEdit(true);
      if(/^w!?( |$)/.test(val))return writeEdit(false,val.split(/\s+/)[1]);
      if(val==='q!'||val==='q'&&ed.buf===ed.original)return exitEditor();
      if(val==='q')return edMessage('E37: No write since last change (add ! to override)');
      if(val==='%d'){el.value='';syncEditor();drawLines();return edMessage('All lines deleted')}
      if(val==='set nu'||val==='set number')return edMessage('number');
      return edMessage('E492: Not an editor command: '+val);
    }
  }
  if(key==='y'||key==='save'){
    ed.exitAfterWrite=key==='y';ed.mode='writeName';edStatus();return;
  }
  if(key==='exit'){
    if(ed.original===ed.buf)return exitEditor();
    ed.mode='ask';edStatus();return;
  }
  if(key==='n'||key==='quit')return exitEditor();
  if(key==='w'||key==='wq')return writeEdit(key==='wq');
  if(key===':'||key==='find'){ed.mode=key===':'?'cmd':'find';edStatus();return}
  let pos=el.selectionStart,end=el.value.indexOf('\n',pos);if(end<0)end=el.value.length;
  let start=el.value.lastIndexOf('\n',pos-1)+1;
  const move=(a)=>{el.setSelectionRange(Math.max(0,a),Math.max(0,a))};
  if(['i','a','o','I','A','O'].includes(key)){
    ed.mode='insert';el.readOnly=false;
    if(key==='a')move(pos+1);if(key==='A')move(end);if(key==='I')move(start);
    if(key==='o')el.setRangeText('\n',end,end,'end');
    if(key==='O')el.setRangeText('\n',start,start,'start');
  }else if(key==='cut'||key==='dd'||key==='yy'){
    ed.cut=el.value.slice(start,Math.min(el.value.length,end+1));
    if(key!=='yy')el.setRangeText('',start,start+ed.cut.length,'start');
  }else if(key==='uncut'||key==='p')el.setRangeText(ed.cut||'',pos,pos,'end');
  else if(key==='x')el.setRangeText('',pos,Math.min(pos+1,el.value.length),'start');
  else if(key==='h')move(pos-1);else if(key==='l')move(pos+1);else if(key==='0')move(start);else if(key==='$')move(end);
  else if(key==='j')move(end+1);else if(key==='k')move(Math.max(start-1,0));else if(key==='G')move(el.value.length);else if(key==='gg')move(0);
  syncEditor();drawLines();edStatus();el.focus({preventScroll:true});
}
function edInput(e){
  if(!['editArea','edAnswer'].includes(e.target.id))return;
  const ed=currentEdit();if(!ed)return;
  const key=e.key,ctrl=e.ctrlKey||e.metaKey;
  if(e.isComposing)return;
  let action=null;
  if(key==='Escape'||ctrl&&key.toLowerCase()==='c')action='cancel';
  else if(e.target.id==='edAnswer'){if(key==='Enter')action='confirm'}
  else if(ed.mode==='ask'){if(['y','n'].includes(key.toLowerCase()))action=key.toLowerCase();else if(key==='Enter')action='y'}
  else if(ctrl)action=({s:'w',o:'save',x:'exit',k:'cut',u:'uncut',f:'find'})[key.toLowerCase()];
  else if(ed.vi&&ed.mode==='normal'&&key.length===1){
    e.preventDefault();e.stopImmediatePropagation();
    if(['d','g','y'].includes(key)&&key!==ed.prior){ed.prior=key;return}
    action=ed.prior===key?key+key:key;ed.prior='';
  }else if(key==='Tab'){
    e.preventDefault();e.stopImmediatePropagation();
    const el=e.target;el.setRangeText('  ',el.selectionStart,el.selectionEnd,'end');el.dispatchEvent(new Event('input'));return;
  }
  if(action){e.preventDefault();e.stopImmediatePropagation();edCommand(action)}
}
document.addEventListener('keydown',edInput,true);
function virtualEditKey(k){
  const ed=currentEdit(),el=$('#edAnswer')||$('#editArea');if(!ed||!el)return;
  if(k==='Escape'||k==='CtrlC')return edCommand('cancel');
  if(k==='Enter'&&el.id==='edAnswer')return edCommand('confirm');
  if(k==='Shift'||k==='CapsLock'){const prop=k==='Shift'?'shift':'caps';ui[prop]=!ui[prop];return}
  if(k==='Enter')k='\n';if(k==='Space')k=' ';if(k==='Tab')k='  ';
  if(k.startsWith('Arrow')){let p=el.selectionStart+(k==='ArrowLeft'?-1:1);el.setSelectionRange(p,p);el.focus();return}
  if(ui.shift&&shifted[k])k=shifted[k];else if(ui.shift!==ui.caps&&k.length===1)k=k.toUpperCase();
  ui.shift=false;
  if(ed.mode==='normal')return edCommand(k);
  if(k==='Backspace'){if(el.selectionStart>0)el.setRangeText('',el.selectionStart-1,el.selectionEnd,'end')}
  else el.setRangeText(k,el.selectionStart,el.selectionEnd,'end');
  el.focus();el.dispatchEvent(new Event('input'));
}
const shellActions={
  edKey(n,k){edCommand(k)},
  evalPaste(n){const text=$('#multiInput').value;closeDialog();return submitCommand(n,text)},
  toShell(n,topic){openShell(n,'',topic||'base')},
  shellBook(n,key){shellNotebook(key||ui.shellTopic||'base',false)},
  notebook(n,key){shellNotebook(key||'base')},
  intoPrompt(n){const text=$('#overlay .codebox pre')?.textContent||'';closeDialog();openShell(n,text)},
  sessionFocus(n){if(!window.getSelection()?.toString())$('#cmdline')?.focus()}
};

