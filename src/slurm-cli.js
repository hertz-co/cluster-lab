// Slurm: read the files actually written on each simulated machine. Keep
// daemon state separate from on-disk configuration until restart/reconfigure.
function hostPattern(pattern){
  const parts=(pattern||'').match(/(?:[^,[\]]|\[[^\]]*\])+/g)||[],list=[];
  for(let term of parts){
    const m=term.match(/^([\w-]*)\[([\d,-]+)\]$/);
    if(!m){list.push(term);continue}
    for(let piece of m[2].split(',')){
      let [from,to=from]=piece.split('-');
      if(!/^\d+$/.test(from)||!/^\d+$/.test(to)||+to<+from||+to-+from>100||+to>9999)throw Error('Invalid hostlist');
      for(let i=+from;i<=+to;i++)list.push(m[1]+pad(i,from.length));
    }
  }
  if(list.length>120)throw Error('Hostlist too large');
  return [...new Set(list)];
}
function confLines(s){
  return String(s||'').replace(/\\\s*\n/g,' ').split('\n').map(x=>x.split('#')[0].trim()).filter(Boolean).map(line=>{
    let row=Object.create(null);
    for(const [,k,v]of line.matchAll(/([A-Za-z_][\w]*)\s*=\s*("[^"]*"|\S+)/g))row[k.toLowerCase()]=v.replace(/^"|"$/g,'');
    if(!Object.keys(row).length)throw Error('Unable to parse line: '+line.slice(0,120));
    return row;
  });
}
function loadSlurm(n,unit,s){
  if(!s?.trim())return 'Unable to open /etc/slurm/slurm.conf. Create the file on each node.';
  let rows;
  try{rows=confLines(s)}catch(e){return labError(e)}
  const val=k=>rows.find(x=>x[k])?.[k];
  const main=(val('slurmctldhost')||val('controlmachine')||'').split('(')[0],name=val('clustername'),partition=rows.find(x=>x.partitionname&&x.partitionname!=='DEFAULT');
  if(!name||!/^[a-z0-9][a-z0-9_-]{0,31}$/i.test(name))return 'Invalid ClusterName.';
  if(!partition||!partition.nodes||!/^[a-zA-Z0-9_-]+$/.test(partition.partitionname))return 'PartitionName and Nodes are required.';
  if(main!==head().name)return 'SlurmctldHost should be '+head().name+' in this rack.';
  if(unit==='slurmctld'&&n!==head())return 'This machine is not the configured SlurmctldHost.';
  if(!n.flags.time)return '时钟未同步，运行 sudo timedatectl set-ntp true 或启动 chrony。';
  const nodes=new Map(),defaults=rows.find(x=>x.nodename==='DEFAULT')||{};
  for(const row of rows.filter(x=>x.nodename&&x.nodename!=='DEFAULT')){
    let hosts=hostPattern(row.nodename);
    for(const name of hosts){
      let item=state.nodes.find(x=>x.name===name);if(!item)return 'Invalid NodeName: '+name;
      let cpu=Number(row.cpus||defaults.cpus||1),mem=Number(row.realmemory||defaults.realmemory||1);
      if(!Number.isInteger(cpu)||cpu<1||cpu>threads(item)||!Number.isInteger(mem)||mem<1||mem>memory(item)*1024)return 'Invalid CPU or RealMemory for '+item.name+'. Check slurmd -C.';
      if(row.nodeaddr&&hosts.length===1&&validIPv4(row.nodeaddr)&&item.mg&&row.nodeaddr!==item.mg)return 'NodeAddr does not match '+item.name+' management interface.';
      nodes.set(item.name,{item,cpu,mem});
    }
  }
  const subset=partition.nodes==='ALL'?[...nodes.keys()]:hostPattern(partition.nodes);
  if(!subset.length||subset.some(name=>!nodes.has(name)))return 'Invalid node list in PartitionName.';
  if(unit==='slurmd'&&!nodes.has(n.name))return 'Unable to determine this slurmd NodeName.';
  const sig=JSON.stringify({main,name,nodes:[...nodes].map(([k,{cpu,mem}])=>[k,cpu,mem]),partition:partition.partitionname,subset});
  if(unit==='slurmctld'){
    Object.assign(state.slurm,{configured:true,ids:subset.map(k=>nodes.get(k).item.id),name,partition:partition.partitionname,loadedConf:sig,declared:Object.fromEntries([...nodes].map(([k,info])=>[k,info.cpu]))});
  }
  n.loadedConf=sig;n.conf=true;
  return '';
}
function clientCompatible(n){
  return (!n.loadedKey||!head().loadedKey||n.loadedKey===head().loadedKey)&&(!state.slurm.loadedConf||n.loadedConf===state.slurm.loadedConf);
}
function inferType(s){return /\bxhpcg\b/i.test(s)?'hpcg':/\bxhpl\b/i.test(s)?'hpl':/\bmpi_hello\b|\bhello_mpi\b/.test(s)?'mpi':'hostname'}
function parseScript(body,extra=[]){
  const opts=body.split('\n').filter(l=>/^\s*#SBATCH\s/.test(l)).flatMap(l=>l.replace(/^\s*#SBATCH\s+/,'').trim().split(/\s+/));
  const args=[...opts,...extra],parts=body.split('\n').map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')),text=parts.join('\n');
  const count=+cliFlags(args,'-N','--nodes',1),per=+cliFlags(args,'','--ntasks-per-node',1);
  const ranks=+cliFlags(args,'-n','--ntasks',text.match(/(?:^|\s)(?:-np|-n)\s*(\d+)/m)?.[1]||per*count);
  const nth=+cliFlags(args,'-c','--cpus-per-task',1);
  const threads=+(text.match(/(?:OPENBLAS_NUM_THREADS|OMP_NUM_THREADS)\s*=\s*["']?(\d+)/)?.[1]||nth);
  const type=inferType(text),name=String(cliFlags(args,'-J','--job-name',type));
  const output=String(cliFlags(args,'-o','--output','slurm-%j.out')).replace(/["']/g,'');
  return {count,ranks,threads,type,text,name,output,partition:cliFlags(args,'-p','--partition',state.slurm.partition)};
}
async function submittedParams(info,box,path){
  const {fs,ctx}=box,{count,ranks,threads,type,text}=info;
  let body=await getTextFile(fs,posix(benchFile(type),path));
  if(!body)throw Error('Cannot open '+posix(benchFile(type),path)+' in the job working directory.');
  let a=initialRun(type,count,ranks);
  a.threads=threads;a.fabric=/\beno4\b/.test(text)?'mg':'fast';
  a.bind=/--bind-to[= ]+none/.test(text)?'none':/--bind-to[= ]+(socket|package)/.test(text)?'socket':'core';
  const parsed=parseBenchData(a,body);
  const r=estimate(parsed);if(r.errors.length)throw Error(r.errors.join(' '));
  return parsed;
}
function substituteScript(text,j,r,host){
  const data={SLURM_PROCID:r,SLURM_LOCALID:Math.floor(r/j.count),SLURM_NTASKS:j.tasks,SLURM_JOB_NUM_NODES:j.count,SLURM_NNODES:j.count,SLURM_JOB_ID:j.id,SLURM_JOBID:j.id,SLURM_JOB_NAME:j.name,SLURM_CPUS_PER_TASK:j.cpus||1,SLURM_NODELIST:j.nodes.map(x=>nodeBy(x).name).join(','),SLURM_JOB_NODELIST:j.nodes.map(x=>nodeBy(x).name).join(','),HOSTNAME:host.name,USER:host.user,HOME:labHome(host)};
  return text.replace(/\$\{?([A-Za-z_]\w*)\}?/g,(x,name)=>Object.hasOwn(data,name)?data[name]:x).replace(/\$\(hostname\)/g,host.name);
}
function shellJobOutput(j,hosts){
  const text=j.payload;if(!text)return list(j.tasks,i=>hosts[i%hosts.length].name).join('\n');
  let lines=[];
  for(let line of text.split('\n')){
    if(!line||/^(?:set|export|cd|module|sleep)\b/.test(line))continue;
    const parallel=/^(srun|mpirun|mpiexec)\b/.test(line),steps=parallel?j.tasks:1;
    if(parallel)line=line.replace(/^(srun|mpirun|mpiexec)\s+(?:(?:--?\S+)(?:\s+\d+)?\s+)*/, '');
    line=line.replace(/^\/(?:usr\/)?bin\//,'');
    for(let i=0;i<steps;i++){
      let n=hosts[i%hosts.length],v=substituteScript(line,j,i,n);
      if(/^hostname\b/.test(v))lines.push(n.name);
      else if(/^echo\b/.test(v))lines.push(v.slice(4).trim().replace(/^(['"])(.*)\1$/,'$2'));
      else if(/^whoami\b/.test(v))lines.push(n.user);
      else if(/^pwd\b/.test(v))lines.push(labHome(n));
      else if(/^date\b/.test(v))lines.push(new Date().toString());
      else if(/^nproc\b/.test(v))lines.push(String(threads(n)));
      else if(/^uname\b/.test(v))lines.push('Linux '+n.name+' '+osInfo(n).release+' x86_64');
      else if(/^ip\s+/.test(v))lines.push(runSimCmd(n,n,v));
      else{j.status='FAILED';return 'slurmstepd: '+line.slice(0,90)+' · 离线队列不支持此负载。真实 Ubuntu 终端可运行常规脚本。'}
    }
  }
  return lines.join('\n');
}
async function jobSubmit(box){
  const {n,cmd,args,ctx,fs}=box,interactive=cmd==='srun';
  let body='',wrap=cliFlags(args,'','--wrap',''),path=ctx.cwd;
  if(interactive)body='srun '+args.join(' ');
  else if(wrap)body='#!/bin/bash\n'+wrap;
  else if(ctx.stdin&&(!args.length||args.at(-1)==='-'))body=String(ctx.stdin);
  else{
    let file=args.at(-1);if(!file)return shErr('Usage: sbatch [options] script.sh');
    body=await getTextFile(fs,absoluteArg(file,ctx));
    if(body==null)return shErr('sbatch: error: Unable to open file '+file);
    if(!body.startsWith('#!'))return shErr('sbatch: error: This does not look like a batch script. The first line must start with #!');
  }
  const info=parseScript(body,args);
  if(info.partition!==state.slurm.partition)return shErr(cmd+': error: invalid partition specified: '+info.partition);
  if(!Number.isInteger(info.count)||info.count<1||info.count>members().length||!Number.isInteger(info.ranks)||info.ranks<1||info.ranks>members().length*24||!Number.isInteger(info.threads)||info.threads<1)return shErr('Requested node configuration is not available.');
  if(!/^[\w.-]{1,60}$/.test(info.name))return shErr('Invalid job name');
  path=systemPath(n,cliFlags(args,'-D','--chdir',path),path);
  if(!await fs.exists(path))return shErr('Invalid working directory '+path);
  const params=isBench(info.type)?await submittedParams(info,box,path):null;
  const id=state.slurm.seq,outputPath=systemPath(n,info.output.replace(/%j/g,id).replace(/%x/g,info.name),path);
  const msg=enqueue(info.type,info.count,info.ranks,{script:body,params,cpus:info.threads,payload:info.text,name:info.name,owner:n.id,outputPath:interactive?'':outputPath,interactive});
  if(msg)return shErr(cmd+': '+msg);
  const j=state.slurm.jobs[0];log('终端提交作业 #'+j.id,n);
  if(interactive&&j.status==='RUNNING'){
    j.duration=1;tickJobs(j.start+2);
    return j.status==='COMPLETED'?shOk(j.result):shErr(j.result);
  }
  return shOk(interactive?'srun: job '+j.id+' queued and waiting for resources':args.includes('--parsable')?String(j.id):'Submitted batch job '+j.id);
}
async function schedulerCmd(box){
  let {n,cmd,args,admin,fs}=box,s=state.slurm,c=[cmd,...args].join(' ');
  if(!n.packages)return shErr(cmd+': command not found. Install slurm-wlm or the appropriate Slurm component.',127);
  if(args.includes('--version')||args.includes('-V'))return shOk('slurm '+(osInfo(n).is24?'23.11':'21.08')+' (model)');
  if(cmd==='slurmd'&&args.includes('-C'))return shOk(slurmCmd(n,'slurmd -C'));
  if(cmd==='slurmctld'&&args.includes('-t')){let ns=clone(n),prev=clone(s);let err=loadSlurm(ns,'slurmd',await getTextFile(fs,slurmPath));state.slurm=prev;return err?shErr(err):shOk('Configuration syntax check passed (model).')}
  if(cmd==='slurmctld'||cmd==='slurmd')return serviceCmd({...box,cmd:'systemctl',args:['start',cmd]});
  if(cmd==='scontrol'&&args[0]==='ping')return shOk(slurmCmd(n,'scontrol ping'));
  if(!controllerLive()||!ipOnline(n,'mg'))return shErr('slurm: Unable to contact slurm controller. Check slurmctld, time and management network.');
  if(!n.munge||!clientCompatible(n))return shErr('slurm: Invalid credential or mismatched slurm.conf. Synchronize the Munge key and restart services.');
  if(!n.conf&&!(await getTextFile(fs,slurmPath)))return shErr('Unable to open '+slurmPath);
  tickJobs();
  if(cmd==='scontrol'){
    let verb=args[0]?.toLowerCase(),topic=args[1]?.toLowerCase();
    if(verb==='reconfigure'){if(!admin)return adminOnly();let e=loadSlurm(head(),'slurmctld',readDisk(head(),slurmPath));return e?shErr(e):shOk()}
    if(verb==='show'){
      if(topic?.startsWith('node'))return shOk(members().filter(x=>!args[2]||x.name===args[2]).map(x=>'NodeName='+x.name+' Arch=x86_64 NodeAddr='+x.mg+'\n   State='+schedStatus(x)+' CPUTot='+threads(x)+' RealMemory='+memory(x)*1024+' Partitions='+s.partition+(x.drain?'\n   Reason='+(x.reason||'maintenance'):'')).join('\n'));
      if(topic?.startsWith('part'))return shOk('PartitionName='+s.partition+' Nodes='+members().map(x=>x.name).join(',')+' Default=YES State=UP');
      if(topic==='config')return shOk(readDisk(n,slurmPath));
      if(topic?.startsWith('job'))return shOk(s.jobs.filter(j=>!args[2]||j.id===+args[2]).map(j=>'JobId='+j.id+' JobName='+(j.name||j.type)+' JobState='+j.status+' NumNodes='+j.count+' NumTasks='+j.tasks+'\n   NodeList='+j.nodes.map(id=>nodeBy(id).name).join(',')+' StdOut='+(j.outputPath||'—')).join('\n'));
      if(topic==='hostnames')return shOk(hostPattern(args[2]||'').join('\n'));
    }
    if(verb==='update'){
      if(!admin)return adminOnly();
      const who=c.match(/\bNodeName=(\S+)/i)?.[1],mode=c.match(/\bState=(\w+)/i)?.[1]?.toUpperCase();
      let hosts=members().filter(x=>who==='ALL'||hostPattern(who).includes(x.name));
      if(!hosts.length||!['RESUME','DRAIN','UNDRAIN','IDLE'].includes(mode))return shErr('Usage: sudo scontrol update NodeName=node002 State=DRAIN Reason=maintenance');
      for(let x of hosts){x.drain=mode==='DRAIN';x.reason=c.match(/\bReason=(.+)/i)?.[1]||'maintenance'}
      return shOk();
    }
    return shErr('Supported: scontrol ping | show node | show partition | show job | update | reconfigure');
  }
  if(cmd==='srun'||cmd==='sbatch')return jobSubmit(box);
  if(cmd==='scancel'){
    let j=s.jobs.find(j=>j.id===+args.at(-1));const e=cancelJob(j);return e?shErr(e):shOk();
  }
  if(cmd==='salloc')return shErr('交互式资源分配请在真实 Ubuntu 中使用 salloc。离线可用 srun。');
  if(cmd==='sstat'||cmd==='sprio')return shOk(slurmCmd(n,'squeue'));
  if(cmd==='sdiag')return shOk('Jobs submitted: '+s.jobs.length+'\nJobs completed: '+s.jobs.filter(j=>j.status==='COMPLETED').length);
  return shOk(slurmCmd(n,c));
}

