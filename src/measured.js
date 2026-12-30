// Keep measured reports separate from the performance model. Import fields
// by name; never store the pasted command history or the source log.
const measurementOrigins={vm:'QEMU 虚拟机',metal:'物理服务器',other:'其他环境'};
function parseBenchmarkLog(raw){
  if(!raw||raw.length>2*1024*1024)return [];
  const text=raw.replace(/\x1b\[[0-9;?]*[a-zA-Z~]/g,'').replace(/\r/g,'');
  const lines=text.split('\n'),out=[];
  const good=(n,min=0)=>Number.isFinite(n)&&n>=min&&n<1e15;
  const integer=n=>Number.isSafeInteger(n)&&n>0&&n<=2147483647;
  const number=s=>Number(String(s).replace(/[dD]/,'E'));
  let hpl=null,cg=null,context={};
  for(const line of lines){
    const s=line.trim();if(!s||s.length>8192)continue;
    const fields=s.split(/\s+/);
    if(fields.length>=7&&/^[WT][0-9A-Za-z_-]{2,15}$/.test(fields[0])){
      const [n,nb,p,q,seconds,score]=fields.slice(1,7).map(number);
      if([n,nb,p,q].every(integer)&&integer(p*q)&&good(seconds)&&good(score)&&score>0){
        hpl={kind:'HPL',n,nb,p,q,seconds,score,ranks:p*q,check:'未知'};
        out.push(hpl);cg=null;context={};if(out.length>=200)break;continue;
      }
    }
    if(hpl&&/\b(?:PASSED|FAILED|SKIPPED)\s*$/i.test(s)){
      hpl.check=s.match(/\b(PASSED|FAILED|SKIPPED)\s*$/i)[1].toUpperCase();hpl=null;continue;
    }
    if(/^(?:HPCG-Benchmark|HPCG Benchmark)/i.test(s)){context={};cg=null}
    const pair=s.match(/^([^=]{1,180})=\s*([-+0-9.eEdD]+)\s*$/);
    if(!pair)continue;
    const k=pair[1].trim(),v=number(pair[2]);if(!good(v))continue;
    if(/Distributed Processes$/i.test(k)&&integer(v)){context={ranks:v};cg=null}
    if(/Threads per process(es)?$/i.test(k)&&integer(v))context.threads=v;
    const axis=k.match(/Local (?:Domain|Problem) Dimensions::(?:Local )?n?([xyz])$/i);
    if(axis&&integer(v))context[axis[1].toLowerCase()]=v;
    if(/Benchmark Time Summary::Total$/i.test(k))context.seconds=v;
    const result=k.match(/(?:^|::)HPCG result is (VALID|INVALID) with a GFLOP\/s rating of$/i);
    if(result&&v>0){
      cg={kind:'HPCG',...context,score:v,check:result[1].toUpperCase()};
      out.push(cg);hpl=null;context={};if(out.length>=200)break;continue;
    }
    if(cg&&/execution time \(sec\) is$/i.test(k))cg.seconds=v;
  }
  return out;
}
function realDimensions(r){
  return r.kind==='HPL'?'N '+r.n+' · NB '+r.nb+' · '+r.p+'×'+r.q:
    (r.x&&r.y&&r.z?[r.x,r.y,r.z].join('×'):'局部网格未知')+(r.ranks?' · '+r.ranks+' 进程':'')+(r.threads?' × '+r.threads+' 线程':'');
}
function measuredTable(rows,history=false){
  if(!rows.length)return '<p class="small muted">尚无实测记录。导入完整输出可保留更多参数。</p>';
  return `<div class="tableWrap logTable"><table><thead><tr><th>测试 / 输入</th>${history?'<th>环境</th>':''}<th>秒</th><th>GFLOP/s</th><th>程序校验</th></tr></thead>
  <tbody>${rows.map(r=>`<tr><td><b>${safe(r.kind)}</b><small>${safe(realDimensions(r))}</small></td>${history?'<td>'+safe(measurementOrigins[r.origin]||'未注明')+'<small>'+safe(r.stamp)+'</small></td>':''}
    <td>${r.seconds==null?'—':Number(r.seconds).toLocaleString('en-US',{maximumFractionDigits:4})}</td><td><b>${Number(r.score).toPrecision(6).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'')}</b></td>
    <td>${pill(safe(r.check),['PASSED','VALID'].includes(r.check)?'success':'warn')}${r.kind==='HPCG'&&r.seconds!=null&&r.seconds<1800?'<small>短测</small>':''}</td></tr>`).join('')}</tbody></table></div>`;
}
function measurementDialog(){
  const records=state.measurements||[],sel=ui.real&&$('#vmTerminal')?vmState.sessions.get(current().id)?.term.getSelection()||'':'';
  dialog('实测记录 · HPL / HPCG',`<div class="realReport">
    ${note('从 xhpl 标准输出或 HPCG-Benchmark*.txt 读取数据。结果由用户导入，仅记录识别出的数值和程序校验状态。不会上传或保存原文。')}
    <div class="row reportInput">${pick('测量环境','measureOrigin',Object.entries(measurementOrigins),ui.real?'vm':'other')}
      <label class="field"><span>本地文本文件 · 最大 2 MiB</span><input id="measureFile" type="file" accept=".txt,.log,.out,text/plain"></label></div>
    <textarea id="measureLog" spellcheck="false" class="configText" rows="6" maxlength="2097152" aria-label="HPL 或 HPCG 原始输出" placeholder="粘贴包含 W 开头的 HPL 数值行和 PASSED / FAILED 行，或包含 Final Summary 的 HPCG 输出。">${safe(sel)}</textarea>
    <div id="logPreview"></div>
    <div class="spread row"><h3>已保存的实测记录</h3>${act('measuredCsv','导出实测 CSV','tiny','download','',!records.length)}</div>
    ${measuredTable(records,true)}
    <p class="small muted">保存最近 160 条记录，随当前离线实验存档。HPCG 不足 1800 秒标为短测。程序的 VALID 或 PASSED 只表示相应数值校验，不表示满足正式提交规则。</p></div>`,
    act('close','关闭')+act('saveMeasured','保存识别结果','primary','circlecheck','',true),'large');
  previewMeasurement();
}
function previewMeasurement(error=''){
  const area=$('#measureLog');if(!area)return;
  const rows=parseBenchmarkLog(area.value);
  const b=$('[data-act=saveMeasured]');b.disabled=!rows.length;
  $('#logPreview').innerHTML=error?note(error,'warn','alert'):rows.length?
    '<h3>识别到 '+rows.length+' 组结果</h3>'+measuredTable(rows.slice(0,6))+(rows.length>6?'<p>预览前 6 组，保存时最多保留 160 组。</p>':''):
    area.value.trim()?note('未找到支持的结果行。请保留列间的空格，检查是否包含完整的 HPL 数据行或 HPCG 总结行。','warn','alert'):'';
}
document.addEventListener('input',e=>{if(e.target.id==='measureLog')previewMeasurement()});
document.addEventListener('change',async e=>{
  if(e.target.id!=='measureFile')return;
  const f=e.target.files[0],area=$('#measureLog');if(!f||!area)return;
  if(f.size>2097152){area.value='';return previewMeasurement('文件超过 2 MiB。请只粘贴结果段落。')}
  try{const raw=await f.text();if(area.isConnected){area.value=raw;previewMeasurement()}}
  catch{area.value='';previewMeasurement('无法读取该文件。请尝试粘贴文本。')}
});
const measurementActions={
  measureIn(){measurementDialog()},
  saveMeasured(){
    const rows=parseBenchmarkLog($('#measureLog').value),origin=txt('measureOrigin'),stamp=new Date().toLocaleString('sv-SE');
    if(!rows.length||!Object.hasOwn(measurementOrigins,origin))return fail('请先载入有效结果。');
    commit('已导入 '+Math.min(160,rows.length)+' 条实测记录',()=>{
      state.measurements=[...rows.reverse().map(r=>({...r,stamp,origin})),...(state.measurements||[])].slice(0,160);
    });
  },
  measuredCsv(){
    const fields=['origin','stamp','kind','n','nb','p','q','x','y','z','ranks','threads','seconds','score','check'];
    const table=[['source',...fields],...(state.measurements||[]).map(r=>['imported',...fields.map(f=>r[f]??'')])];
    textDownload('benchmark-import.csv','\uFEFF'+table.map(row=>row.join(',')).join('\r\n'),'text/csv');
  }
};
function measuredMarkdown(){
  const rows=state.measurements||[];
  return rows.length?'## 手动导入的实测记录\n\n来自用户选择的程序输出。程序校验状态与正式提交资格分开判断。未保存日志原文。\n\n| 环境 | 程序 | 输入 | 秒 | GFLOP/s | 校验 |\n|---|---|---|---:|---:|---|\n'+rows.map(r=>'| '+[measurementOrigins[r.origin],r.kind,realDimensions(r),r.seconds??'—',r.score,r.check].join(' | ')+' |').join('\n')+'\n\n':'';
}
