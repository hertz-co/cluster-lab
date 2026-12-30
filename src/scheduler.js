// A small, deterministic partition scheduler for training. Jobs hold complete
// nodes until completion. All rates and task outputs are illustrative.
const jobTypes={hostname:'主机名验证',mpi:'MPI Hello World',hpl:'HPL 估算',hpcg:'HPCG 估算'};
const stateNames={RUNNING:'运行中',PENDING:'排队中',COMPLETED:'已完成',FAILED:'失败',CANCELLED:'已取消'};
const members=()=>state.slurm.ids.map(nodeBy).filter(Boolean);
const hasLiveJobs=()=>state.slurm.jobs.some(j=>['RUNNING','PENDING'].includes(j.status));
function slurmConf(nodes=members(),name=state.slurm.name,partition=state.slurm.partition){
  return `# ClusterLab · 单分区练习配置
ClusterName=${name}
SlurmctldHost=${head().name}
SlurmUser=slurm
AuthType=auth/munge
SlurmctldPort=6817
SlurmdPort=6818
StateSaveLocation=/var/spool/slurmctld
SlurmdSpoolDir=/var/spool/slurmd
SchedulerType=sched/backfill
SelectType=select/cons_tres
SelectTypeParameters=CR_Core_Memory
ReturnToService=1
${nodes.map(n=>`NodeName=${n.name} NodeAddr=${n.mg||plan(n,'mg')} CPUs=${threads(n)} Sockets=2 CoresPerSocket=6 ThreadsPerCore=2 RealMemory=${memory(n)*1024-2048} State=UNKNOWN`).join('\n')}
PartitionName=${partition} Nodes=${nodes.map(n=>n.name).join(',')} Default=YES MaxTime=INFINITE State=UP`;
}
function slurmCheck(nodes,phase){
  if(!nodes.length||!nodes.includes(head()))return '需要将控制节点加入本次练习。';
  if(hasLiveJobs())return '请先等待活动作业结束或取消作业，再变更调度配置。';
  for(let n of nodes){
    if(!online(n))return n.name+' 双网未就绪，请配置 IP 并检查物理连接。';
    if(!uniform(n))return n.name+' 的用户或 UID 与控制节点不一致。';
    if(!initialized(n))return n.name+' 尚未完成环境初始化。';
    if(phase===0&&!packagesAvailable(n))return n.name+' 的软件源不可达，可选择离线源。';
    if(phase>=1&&!n.packages)return n.name+' 需要安装软件包。';
    if(phase>=2&&!n.munge)return n.name+' 需要同步 MUNGE 并启动守护进程。';
    if(phase>=3&&!n.conf)return n.name+' 的配置已变化，请重新分发 slurm.conf。';
  }
  if(phase===4&&!controllerLive())return '请先启动控制器 slurmctld。';
  return '';
}
const slurmSteps=[
  ['安装 Slurm 和 MUNGE','安装软件包','控制节点兼作计算节点，安装 slurmctld、slurmd、客户端和 MUNGE。其余节点安装 slurmd、客户端和 MUNGE。'],
  ['同步认证与时钟','同步并验证','核对用户与组编号、主机解析和 chrony。向所选节点分发同一份训练密钥，检查所有者与只读权限，然后启动 munged。'],
  ['生成并分发 slurm.conf','确认配置','根据 slurmd -C 模拟输出写入节点资源，预留 2 GiB 系统内存。创建状态目录并检查服务账号权限。'],
  ['启动控制服务','启动 slurmctld','在控制节点启动守护进程并验证 scontrol ping。'],
  ['注册计算节点','启动 slurmd','在分区所有主机启动 slurmd。使用 sinfo 查看节点状态。']
];
function configProgress(){
  let s=state.slurm,m=members(),all=f=>m.length>0&&m.every(f);
  return [all(n=>n.packages),all(n=>n.munge),s.configured&&all(n=>n.conf),!!controllerLive(),all(nodeRegistered)];
}
function chooseMembers(){
  let sl=state.slurm;
  const rows=state.nodes.map(n=>{
    let yes=n.id===1||sl.ids.includes(n.id)||!sl.ids.length&&online(n);
    return `<label class="member"><input type="checkbox" class="memberCheck" value="${n.id}" ${n.id===1?'disabled':''} ${yes?'checked':''}><span><b>${safe(n.name)} · ${role(n)}</b><small>${n.mg||'无管理地址'} · ${threads(n)} 线程 · ${memory(n)} GB</small></span>${pickStatus(online(n)&&initialized(n)&&uniform(n),'就绪','待初始化')}</label>`;
  }).join('');
  dialog('选择集群成员',`<div class="formGrid">${field('ClusterName','clusterName',sl.name,'maxlength="24"')+field('PartitionName','partName',sl.partition,'maxlength="24"')}</div>
    <div class="members">${rows}</div>${note('本练习将 '+head().name+' 设为控制器并同时参与计算。可先使用单节点测试，再扩到多节点。变更成员后需重新检查认证、配置并启动调度服务。')}`,act('close','取消')+act('doDeploy:0','安装软件包','primary','download'),'large');
}
function deployDialog(step){
  if(step===0)return chooseMembers();
  const m=members(),sl=state.slurm;
  const err=slurmCheck(m,step);
  if(err)return dialog('部署前检查',note(safe(err),'warn','alert'),act('close','返回')+act('deploy:0','检查成员','primary','list'));
  let preview=[
    '',codeBox('chronyc tracking\nid '+head().user+'\n# 核对所有节点的 /etc/munge/munge.key 一致\n# 所有者 munge:munge，权限 0400\nsudo systemctl enable --now munge\nmunge -n | unmunge','所有节点 · 认证测试'),
    codeBox(slurmConf(),'/etc/slurm/slurm.conf',true),
    codeBox('sudo systemctl enable --now slurmctld\nscontrol ping',head().name+' · 主控制器'),
    codeBox('sudo systemctl enable --now slurmd\nsinfo -N -l',m.map(n=>n.name).join(', ')+' · 分区 '+sl.partition)
  ][step];
  let [title,btn,explain]=slurmSteps[step];
  dialog(title,`<p>${explain}</p>${preview}${note(step===2?'生成的是简化示例。实机应按版本检查插件、端口、防火墙、路径及 slurmd -C 报告的资源。':'所有服务只在网页中改变状态。')}`,act('close','返回')+act('doDeploy:'+step,btn,'primary','check'),step===2?'large':'');
}
function doDeploy(step){
  let sl=state.slurm,group=step===0?$$('.memberCheck:checked').map(el=>nodeBy(el.value)):members();
  const error=slurmCheck(group,step);if(error)return fail(error);
  let name=txt('clusterName',sl.name),part=txt('partName',sl.partition);
  if(!/^[a-z][a-z0-9_-]{0,23}$/.test(name)||!/^[a-z][a-z0-9_-]{0,23}$/.test(part))return fail('集群和分区名以小写字母开头，可使用数字、连字符与下划线。');
  const labels=['已安装 Slurm 与 MUNGE 软件包','MUNGE 认证通过','已分发一致的 slurm.conf','slurmctld 已启动','计算节点已注册'];
  commit(labels[step],()=>{
    if(step===0){
      Object.assign(sl,{name,partition:part,ids:group.map(n=>n.id),ctld:false,configured:false});
      for(let n of state.nodes){n.conf=false;n.daemon=false;n.drain=false;n.munge=false}
      for(let n of group)n.packages=true;
    }
    if(step===1){for(let n of group)n.munge=true}
    if(step===2){sl.configured=true;sl.ctld=false;for(let n of group){n.conf=true;n.daemon=false}}
    if(step===3)sl.ctld=true;
    if(step===4){for(let n of group)n.daemon=true;ui.sched='nodes'}
    ui.drawer='';
  },{node:head()});
}
function schedulerSetup(){
  const sl=state.slurm,progress=configProgress(),next=progress.indexOf(false);
  return card('',`<div class="spread"><h3>配置单分区集群</h3>${pill(progress.filter(Boolean).length+' / 5','info')}</div>
    <div class="deployList">${slurmSteps.map(([t,b,desc],i)=>`<div class="deployRow ${i===next?'active':''}"><span class="deployNo ${progress[i]?'ready':''}">${progress[i]?icon('check',17):i+1}</span>
      <div><h3>${t}</h3><p>${desc}</p></div>${act('deploy:'+i,progress[i]?(i===0?'变更成员':i===2?'重新分发':'再次执行'):b,(i===next?'primary ':'')+'tiny','','',!progress[i]&&next!==i)}</div>`).join('')}</div>
    ${next===-1?'<div class="row end">'+act('queue','提交验证作业','primary','play')+'</div>':''}`)+
    card('部署前检查',nodeGrid(false)+`<div class="row">${act('initialize','初始化所选节点','','terminal')+act('benchmark','双机通信测试','','network')+act('scenarios','切换实验场景','','layers')}</div>`)+
    (sl.ids.length?codeBox(slurmConf(),'slurm.conf · 当前成员',true):'');
}
function statusPill(st){return pill(st,st==='IDLE'||st==='COMPLETED'?'success':['RUNNING','ALLOCATED'].includes(st)?'info':['DRAIN','PENDING','DRAINING'].includes(st)?'warn':['DOWN','FAILED'].includes(st)?'err':'')}
function nodeGrid(manage){
  const list=manage?members():state.nodes;
  if(!list.length)return empty('尚未选择分区成员。请先进入部署向导。','server');
  return `<div class="tableWrap"><table><thead><tr><th>节点</th><th>管理 IP</th><th>${manage?'资源':'双网'}</th><th>${manage?'状态':'初始化'}</th><th>${manage?'维护':'用户'}</th></tr></thead><tbody>${list.map(n=>{
   let st=schedStatus(n);
   return `<tr><td>${act('select:'+n.id,n.name,'tiny ghost')}</td><td class="mono">${n.mg||'—'}</td>${manage?`<td>${threads(n)}T · ${memory(n)}G</td><td>${statusPill(st)}</td><td>${act('drain:'+n.id,n.drain?'恢复':'排空','tiny','','',!controllerLive())}</td>`:`<td>${pickStatus(online(n),'通过','离线')}</td><td>${pickStatus(initialized(n)&&uniform(n),'通过','待设置')}</td><td>${n.os?safe(n.user)+' · '+n.uid:'—'}</td>`}</tr>`;
  }).join('')}</tbody></table></div>`;
}
function schedulerNodes(){
  return card('节点与分区 · '+safe(state.slurm.partition),nodeGrid(true)+note('排空会阻止新作业进入，已有作业可继续完成。恢复后节点需通过管理网、认证和服务检查才能重新接收任务。')+`<div class="networkBottom">${act('deploy:0','变更成员','','server')+act('queue','提交作业','primary','play')}</div>`)+
    card('调度服务',kv('控制器 · '+head().name,pickStatus(controllerLive(),'UP','DOWN'))+kv('slurmctld',act('toggleCtld',state.slurm.ctld?'停止控制服务':'启动控制服务','tiny','','',!state.slurm.configured))+
    members().map(n=>kv(n.name+' · slurmd',act('toggleDaemon:'+n.id,n.daemon?'停止服务':'启动服务','tiny','','',!n.conf))).join(''))+
    codeBox(slurmConf(),'/etc/slurm/slurm.conf',true);
}
function batchScript(type='hostname',count=1,tasks=1){
  const cmd={hostname:'srun hostname',mpi:'mpirun ./mpi_hello',hpl:'mpirun ./xhpl',hpcg:'mpirun ./xhpcg'}[type];
  return `#!/bin/bash
#SBATCH --job-name=${type}
#SBATCH --partition=${state.slurm.partition}
#SBATCH --nodes=${count}
#SBATCH --ntasks=${tasks}
#SBATCH --exclusive
#SBATCH --output=slurm-%j.out
${cmd}`;
}
function jobDialog(){
  const size=members().length,count=Math.min(size,3);
  if(!controllerLive()||!size)return dialog('调度器尚未就绪',note('需要运行中的控制器和已注册的分区。请先部署 Slurm。','warn','alert'),act('close','返回')+act('sched:setup','部署向导','primary'));
  dialog('提交批处理作业',pick('练习脚本','jobType',Object.entries(jobTypes),'hostname')+
    `<div class="formGrid">${pick('请求节点数','nodeCount',range(size).map(k=>[k,k+' 台']),count)+field('MPI 进程 / 总任务数','taskCount',count,'type="number" min="1" max="552"')}</div>
    <div id="batchScript">${codeBox(batchScript('hostname',count,count),'demo.sh',true)}</div>
    ${note('按整节点独占调度。主机名任务验证分配，MPI、HPL 与 HPCG 示例假定已编译程序可用，结果用于流程练习。')}`,
    act('close','取消')+act('sendJob','sbatch 提交','primary','play'));
}
function updateBatch(){
  const count=+txt('nodeCount'),tasks=+txt('taskCount');
  $('#batchScript pre').textContent=batchScript(txt('jobType'),count,tasks);
}
document.addEventListener('input',e=>{if(e.target.matches('#nodeCount,#taskCount,#jobType')){
  if(e.target.id==='nodeCount')$('#taskCount').value=txt('nodeCount');
  updateBatch();
}});
function runningProgress(j){return bound(Math.floor(100*(Date.now()-j.start)/j.duration),0,100)}
function queueMarkup(){
  const s=state.slurm;
  return card('',`<div class="spread"><h3>作业队列</h3>${act('newJob','提交作业','primary','plus')}</div>
  ${!s.jobs.length?empty('还没有作业。先提交 hostname 验证节点分配。','jobs'):''}
  <div class="jobList">${s.jobs.map(j=>{
    let active=['PENDING','RUNNING'].includes(j.status);
    return `<div class="job"><div class="spread"><h3>#${j.id} · ${jobTypes[j.type]}</h3>${statusPill(j.status)}</div>
    <div class="jobInfo">${j.count} 台 · ${j.tasks} 个任务 · ${j.status==='PENDING'?jobReason(j):j.nodes.map(id=>nodeBy(id)?.name).join(', ')||'未分配'}</div>
    ${j.status==='RUNNING'?`<div class="progress"><i data-job="${j.id}" style="width:${runningProgress(j)}%"></i></div>`:''}
    <div class="row">${act('result:'+j.id,active?'脚本与分配':'查看输出','tiny','terminal')+(active?act('cancelJob:'+j.id,'取消作业','tiny dangerSoft','stop'):'')}</div></div>`;
  }).join('')}</div>`)+card('分区资源',nodeGrid(true));
}
function updateJobBars(){
  for(let el of $$('[data-job]')){
    const j=state.slurm.jobs.find(x=>x.id===+el.dataset.job);
    if(j)el.style.width=(j.status==='COMPLETED'?100:runningProgress(j))+'%';
  }
}
function jobResult(id){
  const j=state.slurm.jobs.find(x=>x.id===+id);if(!j)return;
  dialog('作业 #'+j.id+' · '+jobTypes[j.type],kv('状态',statusPill(j.status))+kv('节点',j.nodes.map(id=>nodeBy(id).name).join(', ')||'尚未分配')+kv('任务数',j.tasks)+
    codeBox(j.script||(j.params?runScript(j.params):batchScript(j.type,j.count,j.tasks)),j.type+'.sh',true)+codeBox(j.result||(j.status==='PENDING'?jobReason(j):'作业正在运行。'),safe(j.outputPath||'slurm-'+j.id+'.out')+' · 模拟输出',true),
    act('close','关闭')+act('result:'+id,'刷新','','rotate'));
}
function scheduler(){
  let sl=state.slurm,avail=members().filter(n=>schedStatus(n)==='IDLE').length;
  return `<div class="midScroll schedView">${pTitle('Slurm 调度','',tabs([['setup','部署'],['nodes','节点'],['queue','作业']],ui.sched,'sched'))}
    <div class="metrics">${metric('空闲节点',avail,'/ '+sl.ids.length,'server')+metric('运行作业',sl.jobs.filter(j=>j.status==='RUNNING').length,'个','play')+metric('等待作业',sl.jobs.filter(j=>j.status==='PENDING').length,'个','log')}</div>
    ${ui.sched==='setup'?cliDeploy(current()):ui.sched==='nodes'?schedulerNodes():queueMarkup()}</div>`;
}
function schedulerPane(){
  let sl=state.slurm,ready=controllerLive();
  return paneTitle('集群状态','chart')+`<div class="paneScroll panelBody">
    <div class="spread"><h2>${safe(sl.name)}</h2>${pickStatus(ready,'控制器在线','控制器离线')}</div>
    ${kv('控制节点',head().name)+kv('默认分区',safe(sl.partition))+kv('已注册',members().filter(nodeRegistered).length+' / '+sl.ids.length)+kv('逻辑 CPU',members().filter(nodeRegistered).reduce((a,n)=>a+threads(n),0))+kv('服务器估算功耗',state.nodes.reduce((s,x)=>s+watts(x),0)+' W')}
    <div class="stack">${act('toShell:jobs','进入命令行','primary wide','terminal')+act('notebook:jobs','作业命令与示例','wide','book')+act('newJob','提交示例作业','wide','play','',!ready)+act('view:tune','HPL / HPCG 调优','wide','chart')+act('report','导出实验报告','wide','download')}</div>
    <h3>调度命令</h3>${codeBox('scontrol ping\nsinfo -N -l\nsbatch demo.sh\nsqueue\nsacct','离线 Bash',true)}
    ${note('本实验以节点为单位调度，使用队列模拟和本地作业历史。未部署真实 slurmdbd。')}
    <div class="stack">${act('view:hardware','返回装机向导','ghost wide','checklist')}</div></div>`;
}
function cancelJob(job){
  if(!job||!['PENDING','RUNNING'].includes(job.status))return '该作业已结束或不存在。';
  job.status='CANCELLED';job.result='作业由操作员取消。';job.end=Date.now();tickJobs();return '';
}
const slurmActions={
  queue(){go('slurm',{real:false,sched:'queue'})},sched(n,tab){go('slurm',{real:false,sched:tab});$('.midScroll').scrollTop=0},
  deploy(n,step){deployDialog(+step)},doDeploy(n,step){doDeploy(+step)},
  newJob(){jobDialog()},
  sendJob(){
    let type=txt('jobType'),count=+txt('nodeCount'),tasks=+txt('taskCount');
    let ok=commit('已提交作业 #'+state.slurm.seq,()=>{
      let err=enqueue(type,count,tasks);if(err)return err;
      ui.view='slurm';ui.sched='queue';ui.drawer='';
    },{node:head()});if(ok)$('.midScroll').scrollTop=0;
  },
  result(n,id){jobResult(id)},
  cancelJob(n,id){commit('作业 #'+id+' 已取消',()=>cancelJob(state.slurm.jobs.find(x=>x.id===+id)),{node:head()})},
  drain(n,id){const x=nodeBy(id);commit(x.name+(x.drain?' 恢复调度':' 进入排空状态'),()=>{x.drain=!x.drain},{node:x})},
  toggleCtld(){
    let s=state.slurm;if(!s.configured)return fail('尚未生成 slurm.conf。');
    const run=()=>commit('控制服务已'+(s.ctld?'停止':'启动'),()=>{s.ctld=!s.ctld},{node:head()});
    if(s.ctld&&hasLiveJobs())return confirmLab('停止控制器','<p>本模型会将运行中的作业标记为失败，未运行的作业等待控制器恢复。</p>',run,'停止',true);run();
  },
  toggleDaemon(n,id){
    let x=nodeBy(id);
    if(!linux(x)||!x.munge||!x.conf)return fail('请先修复该节点系统、认证与配置。');
    const run=()=>commit(x.name+' 计算服务已'+(x.daemon?'停止':'启动'),()=>{x.daemon=!x.daemon},{node:x});
    if(runningOn(x)&&x.daemon)return confirmLab('停止计算服务','<p>运行中的作业将中止，维护前可先排空节点。</p>',run,'停止',true);run();
  }
};
function slurmCmd(n,c){
  const s=state.slurm,w=c.split(' ');
  if(!n.packages)return '此节点尚未安装 Slurm。请使用“Slurm 调度”部署。';
  if(c==='slurmd -C')return 'NodeName='+n.name+' CPUs='+threads(n)+' Sockets=2 CoresPerSocket=6 ThreadsPerCore=2 RealMemory='+(memory(n)*1024-1024);
  if(c==='cat /etc/slurm/slurm.conf')return n.conf?slurmConf():'尚未分发 slurm.conf';
  if(c==='scontrol ping')return 'Slurmctld(primary) at '+head().name+' is '+(controllerLive()?'UP':'DOWN');
  if(!n.conf||!n.munge||!controllerLive()||!ipOnline(n,'mg'))return 'slurm: cannot contact controller · 检查认证和控制服务。';
  if(w[0]==='sinfo')return 'NODELIST       PARTITION     CPUS  STATE\n'+members().map(x=>x.name.padEnd(15)+s.partition.padEnd(14)+String(threads(x)).padEnd(6)+schedStatus(x)).join('\n');
  if(w[0]==='squeue'||w[0]==='sacct')return 'JOBID  NAME       STATE       NODES\n'+s.jobs.filter(j=>w[0]==='sacct'||['RUNNING','PENDING'].includes(j.status)).map(j=>String(j.id).padEnd(7)+j.type.padEnd(11)+j.status.padEnd(12)+(j.nodes.map(id=>nodeBy(id).name).join(',')||jobReason(j))).join('\n');
  if(w[0]==='scancel')return cancelJob(s.jobs.find(j=>j.id===+w[1]))||'已取消作业 '+w[1];
  if(w[0]==='srun'||w[0]==='sbatch'){
    let interactive=w[0]==='srun';
    if(interactive&&w.at(-1)!=='hostname')return '练习用法 · srun -N 2 -n 2 hostname';
    if(!interactive&&!['demo.sh','hostname.sh','mpi.sh','hpl.sh','hpcg.sh'].includes(w.at(-1)))return '可用练习脚本 · demo.sh / mpi.sh / hpl.sh / hpcg.sh';
    const count=+(c.match(/(?:-N\s*|--nodes=)(\d+)/)?.[1]||Math.min(s.ids.length,2));
    const tasks=+(c.match(/(?:-n\s*|--ntasks=)(\d+)/)?.[1]||count);
    const type=interactive||w.at(-1)==='demo.sh'?'hostname':w.at(-1).split('.')[0];
    const msg=enqueue(type,count,tasks);if(msg)return msg;
    const job=s.jobs[0];log('终端提交作业 #'+job.id,n);
    return (interactive?'srun: job ':'Submitted batch job ')+job.id+' · '+job.status+'\n在调度页查看节点分配与输出。';
  }
  return '输入 help 查看调度练习指令。';
}
