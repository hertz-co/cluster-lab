function remoteParts(s,n){
  let match=String(s||'').match(/^(?:([\w.-]+)@)?([\w.-]+)(?::(.*))?$/);
  return match?{user:match[1]||n.user,name:match[2],file:match[3]}:{};
}
function canSSH(from,to){
  if(!to||!to.sshd)return false;
  const key=readDisk(to,labHome(to)+'/.ssh/authorized_keys')||'';
  return !!(key.includes('LAB-PUBLIC-KEY-'+from.id+' ')||diskFor(to).keys.includes(from.id)||(!changedFile(labHome(to)+'/.ssh/authorized_keys',to)&&from.flags.ssh&&to.flags.ssh));
}
async function remoteCmd(box){
  const {cmd,n,args,d,fs,ctx,local,depth}=box;
  const idFile=labHome(n)+'/.ssh/id_ed25519',pub='LAB-PUBLIC-KEY-'+n.id+' '+n.user+'@'+n.name+'\n';
  if(cmd==='ssh-keygen'){
    let p=cliFlags(args,'-f','',idFile);
    if(!args.includes('-f')&&args.includes('rsa'))p=p.replace('ed25519','rsa');
    if(await fs.exists(p))return shErr(p+' already exists. Choose another name with -f.');
    await fs.mkdir(dirname(p),{recursive:true});await fs.writeFile(p,'LOCAL-TRAINING-MARKER-'+n.id+'\n');await fs.chmod(p,384);await fs.writeFile(p+'.pub',pub);
    return shOk('Your public key has been saved in '+p+'.pub\n离线标记，仅用于本实验。');
  }
  if(cmd==='ssh-agent'||cmd==='ssh-add')return shOk('Local training identity: '+n.user+'@'+n.name);
  const raw=[...args];
  while(raw[0]?.startsWith('-')){let flag=raw.shift();if(['-p','-P','-o','-i','-l','-F','-J'].includes(flag))raw.shift()}
  if(['scp','rsync'].includes(cmd)){
    const from=raw.at(-2),to=raw.at(-1);
    if(!from||!to)return shErr('Usage: scp source [user@]host:/path');
    const pulling=from.includes(':'),who=remoteParts(pulling?from:to,n),dest=unwrapHost(n,who.name);
    if(!dest.ok||!dest.target)return shErr('No route to host');
    const target=dest.target;
    if(who.user!==target.user||!canSSH(n,target))return shErr('Permission denied (publickey). Check username and ssh-copy-id.');
    let srcFile=pulling?systemPath(target,who.file,labHome(target)):absoluteArg(from,ctx);
    let value=pulling?readDisk(target,srcFile):await getTextFile(fs,srcFile);
    if(value===undefined)return shErr('scp: '+srcFile+': No such file');
    let endPath=pulling?to:who.file||'~/',destFile=systemPath(pulling?n:target,endPath,pulling?ctx.cwd:labHome(target));
    if(/\/$/.test(endPath)||[labHome(pulling?n:target),'/tmp','/etc/slurm','/etc/munge'].includes(destFile))destFile=posix(srcFile.split('/').at(-1),destFile);
    if(!pulling&&destFile.startsWith('/etc/'))return shErr('scp: '+destFile+': Permission denied. Copy to /tmp or ~/ and use sudo install on the target.');
    if(pulling)await fs.writeFile(destFile,value);else writeDisk(target,destFile,value);
    return shOk(srcFile.split('/').at(-1)+'    100%    '+value.length+' bytes');
  }
  const who=remoteParts(raw.shift(),n),{target,ok}=unwrapHost(n,who.name);
  if(!who.name)return shErr('Usage: ssh [user@]hostname [command]');
  if(!ok)return shErr('ssh: Could not resolve or reach '+who.name+'. Check /etc/hosts and cables.');
  if(!target.sshd)return shErr('ssh: connect to host '+who.name+' port 22: Connection refused');
  if(who.user!==target.user)return shErr('Permission denied: verify username. Local default user is '+n.user+'.');
  if(cmd==='ssh-copy-id'){
    if(!await fs.exists(idFile+'.pub')&&!await fs.exists(idFile.replace('ed25519','rsa')+'.pub')&&!n.flags.ssh)return shErr('No identities found. Run ssh-keygen -t ed25519 first.');
    let f=labHome(target)+'/.ssh/authorized_keys',val=readDisk(target,f)||'';
    if(!val.includes(pub))writeDisk(target,f,val+pub,'600');
    if(!diskFor(target).keys.includes(n.id))diskFor(target).keys.push(n.id);
    n.flags.ssh=true;target.flags.ssh=true;
    return shOk('Number of keys added: '+(val.includes(pub)?0:1)+' (local simulation)');
  }
  if(!canSSH(n,target))return shErr('Permission denied (publickey). Run ssh-copy-id '+target.user+'@'+target.name+'.');
  if(raw.length)return executeLab(local,target,raw.length===1?raw[0]:quoteArgs(raw),depth+1,true);
  if(depth>0)return shErr('Nested interactive shells require the Ubuntu VM.');
  local.remoteId=target.id;return shOk('Connected to '+target.name+'. Type exit to return.');
}
async function mpiRun(box){
  const {n,cmd,args,ctx,fs}=box;
  if(!n.flags.mpi)return shErr('mpirun: command not found. Install openmpi-bin.',127);
  if(args.includes('--version'))return shOk('mpirun (Open MPI) 4.1.x · offline model');
  let type=inferType([cmd,...args].join(' ')),hostList=cliFlags(args,'-H','--host',''),hf=cliFlags(args,'','--hostfile','');
  if(hf){
    const body=await getTextFile(fs,posix(hf,ctx.cwd));if(!body)return shErr('Cannot read hostfile: '+hf);
    hostList=body.split(/\r?\n/).filter(x=>x.trim()&&!x.trim().startsWith('#')).map(l=>l.trim().split(/\s+/)[0]).join(',');
  }
  const group=hostList?hostList.split(',').map(t=>unwrapHost(n,t.split(':')[0]).target):[n];
  if(group.includes(undefined)||group.includes(null))return shErr('Open MPI could not resolve a host.');
  const nodes=[...new Set(group)],net=args.includes('eno4')?'mg':'fast';
  if(nodes.length>1){
    const err=mpiError(nodes);if(err&&net==='fast')return shErr(err);
    if(nodes.some(v=>!ipOnline(v,net)||!v.flags.mpi))return shErr('Required interface or MPI runtime unavailable.');
  }
  const total=Number(cliFlags(args,'-np','--np',cliFlags(args,'-n','--n',nodes.length)));
  if(!Number.isInteger(total)||total<1||total>nodes.length*24)return shErr('There are not enough slots available.');
  if(isBench(type)){
    const info={count:nodes.length,ranks:total,type,threads:+(ctx.env.get(type==='hpl'?'OPENBLAS_NUM_THREADS':'OMP_NUM_THREADS')||ctx.env.get('OMP_NUM_THREADS')||1),text:args.join(' ')};
    const a=await submittedParams(info,box,ctx.cwd),r=estimate(a,nodes);
    if(r.errors.length)return shErr(r.errors.join('\n'));
    storeScore(a,r,'mpirun');return shOk(scoreText(a,r));
  }
  if(!['hostname','/bin/hostname','/usr/bin/hostname','./mpi_hello','./hello_mpi','whoami','pwd'].includes(args.at(-1)))return shErr('离线 MPI 支持 hostname、whoami、pwd、./mpi_hello、./xhpl、./xhpcg。其他可执行程序请使用真实 Ubuntu。');
  return shOk(list(total,i=>{
    let t=nodes[i%nodes.length];
    return args.at(-1)==='whoami'?t.user:args.at(-1)==='pwd'?ctx.cwd:type==='mpi'?'rank '+i+'/'+total+' @ '+t.name:t.name;
  }).join('\n'));
}
async function linuxCmd(box){
  const {n,local,cmd,args,ctx,d,admin,fs}=box;
  const c=[cmd,...args].join(' '),parts=omitFlags(args),arg=parts.at(-1)||'',usr=d.root||admin?'root':n.user,info=osInfo(n);
  if(cmd==='sudo'){
    let sub=[...args];while(['-H','-E','-n','--'].includes(sub[0]))sub.shift();
    if(['-i','-s'].includes(sub[0])&&sub.length===1){d.root=true;d.cwd='/root';return shOk()}
    if(sub[0]==='-u')sub.splice(0,2);
    if(!sub.length)return shErr('Usage: sudo command [argument ...]');
    const stdout=await ctx.exec(quoteArgs(sub),{cwd:ctx.cwd,env:{...Object.fromEntries(ctx.env),LAB_SUDO:'1',USER:'root',HOME:'/root'},stdin:ctx.stdin});
    return stdout;
  }
  if(cmd==='su'){d.root=['root','-',''].includes(args[0]||'');d.cwd=d.root?'/root':labHome(n);return shOk()}
  if(['nano','pico','vi','vim','vim.tiny','edit'].includes(cmd)){
    if(box.remote)return shErr('Open an interactive SSH session before editing a file.');
    const p=absoluteArg(arg||'untitled',ctx);
    if(p.startsWith('/etc/')&&!admin)return shErr('Permission denied: try sudo '+cmd+' '+p);
    if(!await fs.exists(dirname(p)))return shErr(dirname(p)+': No such directory. Use mkdir -p first.');
    if((await fs.exists(p))&&(await fs.stat(p)).isDirectory)return shErr(p+': Is a directory');
    startEdit(local,n,p,cmd,(await getTextFile(fs,p))??'');return shOk();
  }
  if(['apt','apt-get','apt-cache','dpkg','dpkg-query'].includes(cmd))return aptCmd(n,args,admin,cmd);
  if(cmd==='systemctl'||cmd==='service')return serviceCmd(box);
  if(['ip','netplan','ifconfig','netstat','ss','route','getent','networkctl','resolvectl','traceroute','tracepath','dig','nslookup','ping','ping6','curl','wget','ethtool','iperf3'].includes(cmd))return netCmd(box);
  if(['ssh','scp','rsync','ssh-keygen','ssh-copy-id','ssh-agent','ssh-add'].includes(cmd))return remoteCmd(box);
  if(['mpirun','mpiexec','xhpl','xhpcg'].includes(cmd))return mpiRun(box);
  if(['sinfo','squeue','scontrol','slurmctld','slurmd','sacct','sstat','sdiag','sprio','srun','sbatch','salloc','scancel'].includes(cmd))return schedulerCmd(box);
  if(cmd==='hostname')return shOk(args.includes('-I')?[n.mg,n.fast].filter(Boolean).join(' '):n.name);
  if(cmd==='hostnamectl'){
    if(['set-hostname','hostname'].includes(args[0])&&args[1]){
      if(!admin)return adminOnly();let e=nameError(n,args[1]);if(e)return shErr(e);
      n.name=args[1];await fs.writeFile('/etc/hostname',n.name+'\n');return shOk();
    }
    return shOk(' Static hostname: '+n.name+'\n Operating System: Ubuntu '+info.v+' LTS\n Kernel: Linux '+info.release+'\n Architecture: x86-64\n Hardware Model: System x3650 M5 (lab)');
  }
  if(cmd==='id'){
    let user=arg||usr,item=d.accounts.find(x=>x.name===user),uid=user==='root'?0:user===n.user?n.uid:item?.uid;
    if(uid==null)return shErr('id: no such user: '+user);
    return shOk(args.includes('-u')||args.includes('-g')?String(uid):args.includes('-un')?user:'uid='+uid+'('+user+') gid='+uid+'('+user+') groups='+uid+'('+user+')'+(uid?' 27(sudo)':''));
  }
  if(cmd==='whoami'||cmd==='users')return shOk(usr);
  if(cmd==='groups')return shOk(usr+(usr==='root'?'':' adm sudo'));
  if(['adduser','useradd','usermod','groupadd'].includes(cmd)){
    if(!admin)return adminOnly();
    if(!validUser(arg))return shErr('Invalid user or group name');
    const uid=+cliFlags(args,'-u','--uid',1001+d.accounts.length);
    if(cmd==='groupadd'){await fs.appendFile('/etc/group',arg+':x:'+uid+':\n');return shOk()}
    if(cmd==='usermod'){
      if(arg===n.user&&args.includes('-u'))n.uid=uid;
      if(args.includes('-G'))await fs.appendFile('/etc/group',args[args.indexOf('-G')+1]+':x:1100:'+arg+'\n');
      return shOk();
    }
    if(arg===n.user||d.accounts.some(x=>x.name===arg))return shErr('User '+arg+' already exists');
    d.accounts.push({name:arg,uid});await fs.mkdir('/home/'+arg,{recursive:true});return shOk('Created user '+arg+' (uid '+uid+')');
  }
  if(cmd==='passwd')return shErr('离线环境不接收密码。请在本地 Ubuntu 的交互式终端内设置独立实验口令。');
  if(cmd==='chown'||cmd==='chgrp'){
    if(!admin)return adminOnly();
    let target=absoluteArg(arg,ctx);
    if(!await fs.exists(target)&&!readDisk(n,target))return shErr('No such file or directory: '+target);
    d.owners??={};d.owners[target]=parts[0];return shOk();
  }
  if(cmd==='timedatectl'){
    if(args[0]==='set-ntp'){if(!admin)return adminOnly();n.flags.time=['true','1','yes','on'].includes(arg);return shOk()}
    if(args[0]==='set-timezone'){if(!admin)return adminOnly();n.tz=arg;return shOk()}
    return shOk(runSimCmd(local,n,'timedatectl'));
  }
  if(cmd==='chronyc')return shOk(runSimCmd(local,n,'chronyc tracking'));
  if(cmd==='journalctl'){
    let u=cliFlags(args,'-u','--unit','').replace('.service',''),cnt=bound(+cliFlags(args,'-n','--lines',30)||30,1,100);
    return shOk(n.events.filter(e=>!u||e.msg.includes(u)).slice(0,cnt).reverse().map(e=>e.t+' '+n.name+' systemd[1]: '+e.msg).join('\n')||'-- No entries --');
  }
  if(cmd==='mungekey'||cmd==='create-munge-key'){
    if(!admin)return adminOnly();
    if(!pkgInstalled(n,'munge'))return shErr('Install munge first.');
    if(await fs.exists(keyPath)&&!args.includes('-f'))return shErr('Key already exists. Keep one shared key for the cluster.');
    await fs.mkdir('/etc/munge',{recursive:true});await fs.writeFile(keyPath,'LAB-MUNGE-'+nowToken()+'\n');await fs.chmod(keyPath,256);return shOk();
  }
  if(cmd==='munge'||cmd==='unmunge'){
    if(!n.munge)return shErr('Failed to access munge socket. Start munge.service first.');
    return shOk(cmd==='munge'?'MUNGE:LOCAL-TRAINING-CREDENTIAL:':'STATUS:          Success (0)\nENCODE_HOST:     '+n.name+'\nUID:             '+n.user+' ('+n.uid+')');
  }
  if(['poweroff','shutdown','reboot','halt'].includes(cmd)){
    if(!admin)return adminOnly();if(n!==local)local.remoteId=null;
    switchHost(n,cmd==='reboot'||args.includes('-r'));return shOk('System is '+(n.on?'rebooting':'powering off')+'.');
  }
  if(cmd==='help')return shOk('ClusterLab · 浏览器内运行的 Bash 与集群模型\n'+availableCommands()+'\n\n真实软件包、完整命令参数与内核行为请使用 Ubuntu 实例。');
  if(cmd==='man'||cmd==='info'){
    const topics={netplan:'sudo nano '+planPath+'\nsudo netplan generate\nsudo netplan try\nsudo netplan apply',sbatch:'sbatch [options] script.sh\nsbatch -N 2 -n 4 --wrap="srun hostname"',srun:'srun -N 2 -n 2 hostname',systemctl:'sudo systemctl enable --now <unit>\nsystemctl status <unit>',ssh:'ssh [user@]hostname [command]',nano:'Ctrl+O Write Out · Enter Confirm · Ctrl+X Exit'};
    return topics[arg]?shOk(topics[arg]):ctx.exec('help '+shellQuote(arg),{cwd:ctx.cwd});
  }
  if(['ll','la','l'].includes(cmd))return ctx.exec('ls '+({ll:'-alF',la:'-A',l:'-CF'})[cmd]+' '+quoteArgs(args),{cwd:ctx.cwd});
  if(cmd==='whereis'||cmd==='whichis')return shOk(arg+': '+(knownShellCommand(arg)?'/usr/bin/'+arg:''));
  if(cmd==='history')return shOk(local.shell.map((x,i)=>String(i+1).padStart(5)+'  '+x.cmd).join('\n'));
  if(cmd==='clear'){local.shell=[];return shOk()}
  if(['less','more'].includes(cmd))return ctx.exec('cat '+quoteArgs(args),{cwd:ctx.cwd,stdin:ctx.stdin});
  if(cmd==='uname')return shOk(args.includes('-a')?'Linux '+n.name+' '+info.release+' #1 SMP x86_64 GNU/Linux':args.includes('-r')?info.release:args.includes('-m')?'x86_64':'Linux');
  if(cmd==='lsb_release')return shOk('Distributor ID:\tUbuntu\nDescription:\tUbuntu '+info.v+' LTS\nRelease:\t'+info.v+'\nCodename:\t'+info.codename);
  if(cmd==='arch')return shOk('x86_64');
  if(cmd==='nproc'||cmd==='getconf')return shOk(String(threads(n)));
  if(cmd==='uptime'||cmd==='w')return shOk(atTime()+' up 0 days,  1 user,  load average: '+(runningOn(n)?'12.01, 8.02, 4.84':'0.01, 0.02, 0.00'));
  if(cmd==='free')return shOk('               total        used        free      shared  buff/cache   available\nMem:          '+memory(n)+'Gi       3.2Gi        '+Math.max(0,memory(n)-4)+'Gi       1Mi       810Mi       '+Math.max(0,memory(n)-3)+'Gi\nSwap:          4.0Gi         0B        4.0Gi');
  if(cmd==='df')return shOk('Filesystem       Size  Used Avail Use% Mounted on\n/dev/sda2        '+(driveSize(n)-1)+'G   12G  '+(driveSize(n)-13)+'G   2% /\n/dev/sda1         1G    7M 1017M   1% /boot/efi\ntmpfs             '+memory(n)/2+'G     0 '+memory(n)/2+'G   0% /dev/shm');
  if(['mount','findmnt','blkid','fdisk','parted','swapon'].includes(cmd))return shOk((await fs.readFile('/etc/fstab','utf8')).split('\n').slice(1).join('\n'));
  if(cmd==='lsusb')return shOk([n.keyboard?'USB Keyboard':'',n.mouse?'USB Optical Mouse':'',n.usb?'USB Flash Disk 16 GB':'',n.serial?'USB Serial /dev/ttyUSB0':''].filter(Boolean).map((x,i)=>'Bus 001 Device 00'+(i+1)+': '+x).join('\n'));
  if(['lshw','dmidecode','lstopo','hwloc-ls','lstopo-no-graphics'].includes(cmd))return shOk('System x3650 M5 · model\n'+runSimCmd(local,n,'lscpu')+'\nMemory: '+memory(n)+' GiB\n'+runSimCmd(local,n,'lspci'));
  if(cmd==='lsmod')return shOk('Module                  Size  Used by\nmegaraid_sas          180224  3\nixgbe                 401408  0\nigb                   278528  0');
  if(cmd==='sensors')return shOk(runSimCmd(local,n,'ipmitool sensor'));
  if(['ps','top','htop','pgrep'].includes(cmd)){
    const procs=['systemd','systemd-networkd','bash',n.sshd&&'sshd',n.flags.time&&'chronyd',n.flags.iperf&&'iperf3',n.munge&&'munged',n.daemon&&'slurmd',n===head()&&state.slurm.ctld&&'slurmctld',runningOn(n)?.type].filter(Boolean);
    if(cmd==='pgrep')return shOk(procs.map((v,i)=>v.includes(arg)?i+1:'').filter(Boolean).join('\n'));
    return shOk('  PID TTY          TIME CMD\n'+procs.map((p,i)=>String(i+1).padStart(5)+' ?        00:00:01 '+p).join('\n'));
  }
  if(['pkill','killall','kill'].includes(cmd)&&arg==='iperf3'){n.flags.iperf=false;return shOk()}
  if(cmd==='watch')return ctx.exec(quoteArgs(args[0]==='-n'?args.slice(2):args),{cwd:ctx.cwd});
  if(cmd==='sysctl'){if(args.includes('-p'))return shOk(await getTextFile(fs,'/etc/sysctl.conf'));return shOk('net.ipv4.ip_forward = 0\nvm.swappiness = 60\nkernel.hostname = '+n.name)}
  if(cmd==='locale')return shOk('LANG=C.UTF-8\nLC_CTYPE="C.UTF-8"\nLC_ALL=');
  if(cmd==='ufw'&&arg==='status')return shOk('Status: inactive (offline model)');
  if(cmd==='taskset'&&args.includes('-p'))return shOk('pid '+arg+"'s current affinity mask: ffffff");
  if(['mpicc','mpicxx','gcc','g++','cc','make','cmake','python','python3','ldd'].includes(cmd)){
    if(args.includes('--version')||args.includes('-V'))return shOk(cmd+' · '+(cmd.startsWith('python')?info.is24?'Python 3.12':'Python 3.10':'Ubuntu '+info.v)+' (model)');
    return shErr('编译或执行任意源码请打开真实 Ubuntu。离线终端可通过 mpirun、sbatch 运行配套负载模型。');
  }
  if(['lscpu','lsblk','lspci','dmesg','screen','ipmitool','numactl'].includes(cmd))return shOk(runSimCmd(local,n,cmd==='numactl'?'numactl -H':c));
  return shErr(cmd+': not available in the offline model. Use the Ubuntu VM.',127);
}

