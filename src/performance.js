const getTune=()=>ui.params??=initialRun('hpl');
function textDownload(filename,data,mime='text/plain'){
  const link=document.createElement('a'),href=URL.createObjectURL(new Blob([data],{type:mime+';charset=utf-8'}));
  link.href=href;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),3000);
}
function planSummary(a){return a.type==='hpl'?'N '+a.n.toLocaleString('en-US')+' · NB '+a.nb+' · '+a.p+' × '+a.q:[a.x,a.y,a.z].join(' × ')+' · '+a.seconds+' s'}
function prettyDuration(v){
  return v<60?v.toFixed(1)+' 秒':v<3600?(v/60).toFixed(1)+' 分':(v/3600).toFixed(2)+' 小时';
}
function sweep(a){
  const points=a.type==='hpl'?[64,96,128,160,192,224,256,320]:[1,2,3,4,6,12];
  return points.map(v=>{
    let row=a.type==='hpl'?{...a,nb:v}:{...a,ranks:v*a.count,threads:12/v};
    if(a.type==='hpcg')for(const k of ['x','y','z'])row[k]=Math.max(16,Math.round(a[k]*Math.cbrt(a.ranks/row.ranks)/8)*8);
    let r=estimate(row);return {v,row,r};
  });
}
function sweepView(a){
  const variants=sweep(a),best=Math.max(0,...variants.map(z=>z.r.errors.length?0:z.r.score));
  let title=a.type==='hpl'?'分块大小 NB':'每节点 MPI 进程数';
  return `<div class="spread"><h3>${title}对比</h3>${pill('模型预估 · GFLOP/s','info')}</div>
  <div class="barPlot" style="--points:${variants.length}">${variants.map(({v,r},i)=>{
    let val=r.errors.length?0:r.score,ratio=best?100*val/best:0;
    return `<button class="plotCol ${val===best&&best?'topBar':''} ${(a.type==='hpl'?a.nb:a.ranks/a.count)===v?'chosenBar':''}" data-act="loadSweep:${i}" ${!val?'disabled':''} title="${safe(!val?r.errors.join(' '):'载入 '+title+' '+v+' · '+gflop(val)+' GFLOP/s')}">
      <span class="plotArea"><span class="plotBar" style="height:${ratio}%"><b>${val?val.toFixed(val>=100?0:1):'—'}</b></span></span><span>${v}</span></button>`;
  }).join('')}</div>
  <div class="spread benchCaption"><span>${a.type==='hpl'?'固定 N、进程网格与线程数。':'固定物理核总数，等比例调整局部网格，近似保持总规模。'}点击柱形载入参数。</span>${act('sweepSave','记录扫描结果','tiny','plus','',!best)}</div>`;
}
function benchHeader(a,r){
  const h=a.type==='hpl',bad=r.errors.length>0;
  return `<div class="benchMetrics">
    <div><small>${icon('chart',17)}预计吞吐量</small><strong>${bad?'—':gflop(r.score)} <em>GFLOP/s</em></strong></div>
    <div><small>${icon('cpu',17)}总内存占用</small><strong>${r.m?r.m.toFixed(1):'—'} <em>${r.cap?'/ '+r.cap+' GiB':'GiB'}</em></strong><div class="memStrip ${r.frac>.8?'hot':''}"><i style="width:${Math.min(100,(r.frac||0)*100)}%"></i></div></div>
    <div><small>${icon('log',17)}${h?'预计用时':'目标时长'}</small><strong>${bad?'—':prettyDuration(r.elapsed)}</strong></div>
  </div>`;
}
function tuneForm(a){
  const h=a.type==='hpl';
  const inp=(title,key,step=1)=>field(title,'tune_'+key,a[key],`type="number" min="1" step="${step}" data-tune="${key}"`);
  const sel=(title,key,options)=>pick(title,'tune_'+key,options,a[key],`data-tune="${key}"`);
  return `<div class="spread"><h3>${h?'稠密矩阵求解':'稀疏共轭梯度'} · ${benchFile(a.type)}</h3><div class="row">${act('bestParams','推荐起点','subtle tiny','reset')+act('editDat','编辑文件','tiny','file')}</div></div>
    <div class="benchFields">
    ${sel('节点数','count',range(state.nodes.length).map(i=>[i,i+' 台']))+inp('MPI 进程总数','ranks')+inp('每进程线程数','threads')+sel('进程绑定','bind',[['core','物理核'],['socket','处理器'],['none','不绑定']])}
    ${h?inp('矩阵阶数 N','n')+inp('分块大小 NB','nb',8)+inp('进程行 P','p')+inp('进程列 Q','q'):inp('局部网格 nx','x',8)+inp('局部网格 ny','y',8)+inp('局部网格 nz','z',8)+inp('运行秒数','seconds')}
    ${sel('通信接口','fabric',[['fast','10G · 光口'],['mg','1G · 电口']])}
    ${h?sel('广播 BCAST','bcast',['1rg','1rM','2rg','2rM','Lng','LnM'].map((x,i)=>[i,i+' · '+x]))+sel('前瞻 DEPTH','depth',[0,1,2])+act('nearGrid','匹配 P × Q','tiny','grid'):'<small class="meshHint">网格以单个 MPI 进程为单位，三个方向均取 8 的倍数。</small>'}
    </div>
    <div id="tuneIssues"></div>
    <div class="tuneActions">${act('tuneRecord','记录估算','','plus')+act('exportRun','输入文件与脚本','','file')+act('tuneSubmit','提交到离线 Slurm','primary','play')}</div>`;
}
function tuneHistory(a){
  const rows=(state.scores||[]).filter(x=>x.a.type===a.type);
  if(!rows.length)return `<div class="benchZero">${icon('chart',24)}记录一组参数或完成 Slurm 测试后，可在这里对比结果。</div>`;
  const best=rows.reduce((s,x)=>s.score>x.score?s:x),ref=rows.at(-1);
  return `<div class="spread scoreMeta"><span>相对首条记录 · 共 ${rows.length} 组</span>${act('loadScore:'+best.id,'载入最高吞吐量','tiny','chart')}</div>
    <div class="tableWrap"><table><thead><tr><th>来源 / 参数</th><th>节点 · 进程 × 线程</th><th>GFLOP/s</th><th>变化</th><th></th></tr></thead>
    <tbody>${rows.map(x=>`<tr class="${x===best?'topScore':''}"><td>${safe(planSummary(x.a))}<small>${safe(x.origin)} · ${x.stamp}</small></td><td>${x.a.count} 台 · ${x.a.ranks} × ${x.a.threads}<small>${x.m.toFixed(1)} GiB · ${x.a.fabric==='mg'?'1G':'10G'}</small></td><td><b>${gflop(x.score)}</b></td><td>${x===ref?'基线':(x.score>ref.score?'+':'')+((x.score/ref.score-1)*100).toFixed(1)+'%'}</td><td>${act('loadScore:'+x.id,'载入','tiny')}</td></tr>`).join('')}</tbody></table></div>`;
}
function performanceView(){
  const a=getTune(),r=estimate(a);
  return `<div class="midScroll tuneView">${pTitle('性能调优','','<div class="row benchTools">'+act('measureIn','实测记录'+(state.measurements?.length?' ('+state.measurements.length+')':''),'','file')+tabs([['hpl','HPL'],['hpcg','HPCG']],a.type,'tuneType')+'</div>')}
    <div id="tuneMetrics">${benchHeader(a,r)}</div>
    ${card('',tuneForm(a),'tuneForm')+card('','<div id="sweepView">'+sweepView(a)+'</div>','sweepBox')}
    ${card('',`<div class="spread"><h3>${a.type.toUpperCase()} 实验记录</h3>${act('scoreCsv','导出 CSV','tiny','download','',!(state.scores||[]).some(x=>x.a.type===a.type))}</div>${tuneHistory(a)}`,'historyBox')}
    <div class="modelFoot">采用示意服务器的性能模型。估算与真实 Ubuntu 虚拟机分开，未执行官方数值校验。</div>
  </div>`;
}
function advice(a,r){
  const h=a.type==='hpl';
  return `<div class="spread"><h3>${a.type.toUpperCase()} · ${h?'计算密集':'内存密集'}</h3>${pill('参数模型','info')}</div>
    ${kv('预估节点',a.count+' 台')+kv('总线程数',a.threads*a.ranks)+kv('内存占比',r.frac?(r.frac*100).toFixed(1)+'%':'—')+kv('单节点上限估计',r.local?r.local.toFixed(1)+' GiB':'—')}
    ${h?kv('FP64 理论峰值',r.peak?gflop(r.peak)+' GFLOP/s':'—')+kv('预计峰值效率',r.eff?(r.eff*100).toFixed(1)+'%':'—'):kv('局部网格点数',(a.x*a.y*a.z).toLocaleString('en-US'))}
    <h3>调优建议</h3><div class="tipList">${(r.errors.length?r.errors:r.hints.length?r.hints:['目前未触发参数警告。每次只改变一个参数，比较不同配置的吞吐量。']).map(s=>note(s,r.errors.length?'warn':'',r.errors.length?'alert':'light')).join('')}</div>
    <h3>模型假设</h3><p>${h?'每颗 6 核，2.4 GHz，按每周期 16 次双精度运算估算。矩阵按 8N(N+1) 字节计算，并预留 4% 工作区。耗时由运算量和预估吞吐量推算。':'每节点按 68 GB/s 有效内存带宽、每网格点 512 字节估算。通信项随边界与体积之比变化。计时长度决定测试时长，不直接提高吞吐量。'}</p>
    <p>带宽、绑定与通信损耗为示例假设。队列使用加速时间，实测请在目标硬件上运行基准程序。</p>
    <div class="stack">${act('benchNotes','构建与运行指令','wide','terminal')+act('sched:queue','查看离线队列','wide','jobs')+act('manual:refs','技术资料','wide ghost','book')}</div>`;
}
function performancePane(){return paneTitle('参数分析','sliders')+`<div class="paneScroll panelBody" id="tuneAdvice">${advice(getTune(),estimate(getTune()))}</div>`}
function previewTune(){
  const a=getTune(),r=estimate(a);
  if(!$('#tuneIssues'))return;
  $('#tuneIssues').innerHTML=r.errors.map(x=>note(x,'warn','alert')).join('');
  for(const el of $$('.tuneActions .btn'))el.disabled=!!r.errors.length;
  $('#tuneMetrics').innerHTML=benchHeader(a,r);$('#tuneAdvice').innerHTML=advice(a,r);$('#sweepView').innerHTML=sweepView(a);
}
function updateTune(a){ui.params=a;render()}
document.addEventListener('input',ev=>{
  const key=ev.target.dataset?.tune;if(!key)return;
  const a=getTune(),v=ev.target.value;
  if(key==='count'){
    const per=a.ranks/a.count;
    a.count=+v;a.ranks=Math.max(a.count,Math.round(per*a.count));
    [a.p,a.q]=nearGrid(a.ranks);
    return updateTune(a);
  }
  a[key]=['bind','fabric'].includes(key)?v:Math.min(1e8,Math.max(0,+v||0));previewTune();
});
function prepareRun(a){
  const cfg=benchFile(a.type),script=a.type+'.sh',n=current();
  dialog('输入文件与作业脚本',note('以下参数面向示意服务器。真实小型虚拟机请先减小规模，并按实际 MPI 版本和硬件修改绑定选项。执行文件需自行编译。','warn','info')+
    codeBox(benchData(a),cfg,true)+codeBox(runScript(a),script,true)+codeBox('sbatch '+script+'\nsqueue\nscontrol show job <作业号>','在程序所在目录执行',true),
    act('saveCfg',cfg,'','download')+act('saveBatch',script,'','download')+act('toBenchShell','写入离线终端','primary','terminal','将配置和脚本放在 '+n.name+' 的用户目录',!linux(n)),'large');
}
function validScore(){
  const a=getTune(),r=estimate(a);
  if(r.errors.length){fail(r.errors[0]);return}
  return r;
}
const perfActions={
  tuneType(n,t){if(!isBench(t))return;ui.tuneCache??={};ui.tuneCache[getTune().type]=clone(getTune());updateTune(ui.tuneCache[t]||initialRun(t))},
  nearGrid(){let a=getTune();[a.p,a.q]=nearGrid(a.ranks);updateTune(a)},
  bestParams(){let a=getTune();updateTune(initialRun(a.type,a.count))},
  loadSweep(n,i){let item=sweep(getTune())[+i];if(item&&!item.r.errors.length)updateTune(item.row)},
  sweepSave(){const a=getTune();commit('已记录 '+a.type.toUpperCase()+' 参数扫描',()=>{for(let {row,r}of sweep(a))if(!r.errors.length)storeScore(row,r,'参数扫描')})},
  tuneRecord(){let a=getTune(),r=validScore();if(r)commit('已记录 '+a.type.toUpperCase()+' 估算结果',()=>storeScore(a,r))},
  loadScore(n,id){let row=state.scores.find(x=>x.id===id);if(row)updateTune(clone(row.a))},
  editDat(){
    const a=getTune();
    dialog('编辑 '+benchFile(a.type),`<textarea id="datEdit" class="configText" spellcheck="false" autocomplete="off" aria-label="基准程序输入文件" rows="${a.type==='hpl'?20:6}">${safe(benchData(a))}</textarea>`+note('读取一组输入数据。进程数、绑定和线程数由启动命令或作业脚本决定。'),
      act('close','取消')+act('readDat','载入参数','primary','check'),'large');
  },
  readDat(){
    try{const row=parseBenchData(getTune(),$('#datEdit').value);if(Object.values(row).some(x=>typeof x==='number'&&!Number.isFinite(x)))return fail('请检查输入文件各行的数字。');closeDialog();updateTune(row)}catch(e){fail(e.message)}
  },
  tuneSubmit(){
    const a=getTune();if(!validScore())return;
    if(!controllerLive())return dialog('需要运行中的离线 Slurm 集群',note('可以在系统控制台通过命令行安装 Slurm，或载入三节点练习环境。已编辑的参数会留在本页。'),
      act('scenarios','实验场景','', 'layers')+act('sched:setup','命令行部署','primary','terminal'));
    commit('已提交 '+a.type.toUpperCase()+' 离线作业',()=>{
      const e=enqueue(a.type,a.count,a.ranks,{params:clone(a),script:runScript(a),owner:head().id});if(e)return e;
      ui.sched='queue';ui.real=false;ui.view='slurm';
    });
  },
  exportRun(){if(validScore())prepareRun(getTune())},
  saveCfg(){let a=getTune();textDownload(benchFile(a.type),benchData(a))},
  saveBatch(){let a=getTune();textDownload(a.type+'.sh',runScript(a),'text/x-shellscript')},
  toBenchShell(n){
    const a=getTune(),path='/home/'+n.user+'/';
    confirmLab('写入离线环境',note('将更新 '+n.name+' 的 '+path+benchFile(a.type)+' 与 '+a.type+'.sh。已有同名文件会被替换。'),()=>{
      writeDisk(n,path+benchFile(a.type),benchData(a));writeDisk(n,path+a.type+'.sh',runScript(a),'755');save();
      openShell(n,'sbatch '+path+a.type+'.sh','perf');
    },'写入并打开终端');
  },
  benchNotes(){shellNotebook('perf')},
  scoreCsv(){
    const type=getTune().type,rows=state.scores.filter(r=>r.a.type===type),names=['type','count','ranks','threads','bind','fabric',...(type==='hpl'?['n','nb','p','q','bcast','depth']:['x','y','z','seconds'])];
    let data=[['mode','time',...names,'memoryGiB','totalGiB','secondsModel','GFLOPsModel','jobID'],...rows.map(r=>['estimated',r.stamp,...names.map(k=>r.a[k]),r.m.toFixed(4),r.cap,r.elapsed.toFixed(4),r.score.toFixed(5),r.jobId||''])];
    textDownload(type+'-estimates.csv','\uFEFF'+data.map(row=>row.join(',')).join('\r\n'),'text/csv');
  }
};

