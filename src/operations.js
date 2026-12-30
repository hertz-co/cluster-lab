function aptCmd(n,args,admin,program){
  const d=diskFor(n),verb=omitFlags(args)[0]||'',installed=packageList(n),pset=new Set(installed);
  const support=['slurm-wlm','slurmctld','slurmd','slurm-client','slurm-wlm-basic-plugins','slurmdbd','munge','libmunge-dev','openmpi-bin','libopenmpi-dev','openmpi-common','openmpi-doc','mpich','libmpich-dev','libopenblas-dev','libopenblas0','libblas-dev','liblapack-dev','libscalapack-openmpi-dev','gfortran','g++','gcc','make','cmake','build-essential','pkg-config','autoconf','automake','git','hwloc','libhwloc-dev','libpmix-dev','libevent-dev','libssl-dev','libnuma-dev','numactl','tasksel','screen','tmux','nano','vim','vim-common','vim-tiny','vim-nox','emacs','rsync','chrony','ntp','ntpdate','openssh-server','openssh-client','openssh-sftp-server','nfs-common','nfs-kernel-server','ipmitool','freeipmi-tools','iperf3','ethtool','net-tools','traceroute','dnsutils','bind9-dnsutils','iputils-ping','curl','wget','python3-pip','python3-dev','python3-venv','tar','unzip','zip','htop','tree','jq','pciutils','usbutils','lshw','lsof','tcpdump','smartmontools','mdadm','lvm2','fio','stress-ng','linux-tools-common','linux-tools-generic','bash-completion','ufw','htop','mysql-server','mariadb-server','ubuntu-standard','ubuntu-server','ca-certificates','man-db'];
  const all=[...new Set([...installed,...support])];
  if(['-l','--list','-W','-s','--status'].some(v=>args.includes(v))||program==='dpkg-query'||['list','search','show','policy','depends'].includes(verb)){
    const pat=(omitFlags(args).filter(k=>k!==verb||program.startsWith('dpkg'))[0]||'').replaceAll('*','');
    let list=program.startsWith('dpkg')||args.includes('--installed')?installed:all;
    const msg=list.filter(k=>k.includes(pat)).map(p=>program.startsWith('dpkg')?'ii  '+p.padEnd(32)+' amd64':p+'/'+osInfo(n).codename+' amd64'+(pset.has(p)?' [installed]':'')).join('\n');
    return msg?shOk(msg):shErr('No packages found matching '+pat);
  }
  if(args.includes('--version'))return shOk(program+' · Ubuntu '+osInfo(n).v);
  if(!admin)return adminOnly();
  if(!['install','remove','purge','autoremove','update','upgrade','full-upgrade','clean','autoclean','reinstall'].includes(verb))return shErr('Usage: apt update | install <package> | remove <package> | list --installed');
  if(['install','update','reinstall','upgrade','full-upgrade'].includes(verb)&&!packagesAvailable(n))return shErr('E: Failed to fetch package index. Check eno4, default route, DNS and WAN cable.',100);
  if(verb==='update'){
    d.updated=atTime();return shOk('Hit:1 '+(state.offline?'file:/media/ubuntu':('http://archive.ubuntu.com/ubuntu '+osInfo(n).codename))+' InRelease\nReading package lists... Done\nBuilding dependency tree... Done\n模拟源索引已更新。');
  }
  if(['clean','autoclean','upgrade','full-upgrade','autoremove'].includes(verb))return shOk('0 upgraded, 0 newly installed, 0 to remove.');
  const names=omitFlags(args.slice(args.indexOf(verb)+1)).map(k=>k.replace(/(:amd64|=.*)$/,''));
  const invalid=names.find(k=>!all.includes(k));
  if(invalid)return shErr('E: Unable to locate package '+invalid+' in the offline index. Use the Ubuntu VM for the full repositories.',100);
  const remove=verb==='remove'||verb==='purge';
  const dep={ 'slurm-wlm':['slurmctld','slurmd','slurm-client','munge','slurm-wlm-basic-plugins'],slurmctld:['slurm-client','munge'],slurmd:['slurm-client','munge'],'build-essential':['gcc','g++','make'],'libopenmpi-dev':['openmpi-bin'],'openssh-server':['openssh-client'] };
  const group=[...new Set(names.flatMap(p=>[p,...(dep[p]||[])]))];
  for(const p of group){
    if(remove){d.removed.push(p);d.pkg=d.pkg.filter(a=>a!==p)}else{d.removed=d.removed.filter(a=>a!==p);if(!d.pkg.includes(p))d.pkg.push(p)}
    if(p==='munge'){
      if(!remove&&!readDisk(n,keyPath))writeDisk(n,keyPath,'LAB-MUNGE-'+nowToken()+'\n','400');
      if(remove)n.munge=false;
    }
    if(p==='openssh-server')n.sshd=!remove;
    if(p==='chrony')n.flags.time=!remove;
    if(p==='openmpi-bin')n.flags.mpi=!remove;
    if(['build-essential','gcc','g++','make','iperf3','ethtool','libopenblas-dev'].includes(p))n.flags.tools=!remove;
    if(['slurm-wlm','slurmd','slurmctld','slurm-client'].includes(p)){
      if(!n.packages)d.customSlurm=true;
      n.packages=!remove||d.pkg.some(x=>['slurm-wlm','slurmctld','slurmd'].includes(x));
      if(remove&&p==='slurmd')n.daemon=false;
      if(remove&&p==='slurmctld'&&n===head())state.slurm.ctld=false;
    }
  }
  d.journal.push(atTime()+' '+verb+' '+group.join(' '));d.journal=d.journal.slice(-80);
  eventMsg(n,'apt '+verb+' '+names.join(' '));
  return shOk(['Reading package lists... Done',...group.map(p=>(remove?'Removing ':'Setting up ')+p+' ...'),remove?group.length+' removed.':group.length+' packages processed.'].join('\n'));
}
async function serviceCmd(box){
  let {n,d,cmd,args,admin,fs}=box;
  if(cmd==='service'){args=[args[1],args[0]]}
  const verbs=omitFlags(args),verb=verbs.shift()||'list-units',units=verbs.map(k=>k.replace(/\.service$/,'').replace(/^sshd$/,'ssh'));
  if(verb==='daemon-reload')return admin?shOk():adminOnly();
  const states={ssh:n.sshd,chrony:n.flags.time,'systemd-timesyncd':n.flags.time&&!pkgInstalled(n,'chrony'),'systemd-networkd':true,'systemd-resolved':true,'systemd-journald':true,cron:true,munge:n.munge,slurmd:n.daemon,slurmctld:n===head()&&state.slurm.ctld,'nfs-server':false,slurmdbd:false};
  const requires={ssh:'openssh-server',chrony:'chrony',munge:'munge',slurmd:'slurmd',slurmctld:'slurmctld',slurmdbd:'slurmdbd','nfs-server':'nfs-kernel-server'};
  const exists=u=>Object.hasOwn(states,u)&&(!requires[u]||pkgInstalled(n,requires[u]));
  if(['list-units','list-unit-files','--failed'].includes(verb))return shOk(Object.keys(states).filter(exists).map(u=>u+'.service\tloaded '+((d.services[u]??states[u])?'active running':'inactive dead')).join('\n'));
  if(!units.length)return shErr('Too few arguments.');
  let messages=[];
  for(let unit of units){
    if(!exists(unit))return shErr('Unit '+unit+'.service could not be found.',4);
    let active=d.services[unit]??states[unit];
    if(verb==='status'||verb==='is-active'||verb==='is-enabled'||verb==='show'){
      const running=verb==='is-enabled'?(d.enabled[unit]??active):active;
      const info=verb==='is-enabled'?(running?'enabled':'disabled'):verb==='is-active'?(active?'active':'inactive'):
        '● '+unit+'.service\n   Loaded: loaded (/usr/lib/systemd/system/'+unit+'.service; '+(d.enabled[unit]??active?'enabled':'disabled')+')\n   Active: '+(active?'active (running)':'inactive (dead)');
      messages.push(info);if(!running)return {...shOk(messages.join('\n')),exitCode:3};continue;
    }
    if(!admin)return adminOnly();
    if(!['enable','disable','start','stop','restart','reload','try-restart','mask','unmask'].includes(verb))return shErr('Unknown command verb '+verb);
    if(['enable','disable','mask','unmask'].includes(verb)){
      d.enabled[unit]=['enable','unmask'].includes(verb);
      messages.push(unit+'.service '+(d.enabled[unit]?'enabled':'disabled'));
      if(!args.includes('--now'))continue;
    }
    const start=!['stop','disable','mask'].includes(verb);
    if(unit==='munge'){
      if(start){
        const val=(await getTextFile(fs,keyPath))??readDisk(n,keyPath);
        if(!val?.trim())return shErr('munge.service: missing or empty '+keyPath);
        n.loadedKey=val.trim();
      }
      n.munge=start;
    }else if(['slurmd','slurmctld'].includes(unit)){
      if(start){
        if(!n.munge)return shErr('Authentication error: start munge.service first.');
        const content=await getTextFile(fs,slurmPath)??readDisk(n,slurmPath);
        let err=loadSlurm(n,unit,content);
        if(err){eventMsg(n,unit+': '+err);return shErr('Job for '+unit+'.service failed.\n'+err)}
      }
      if(unit==='slurmctld'){if(n!==head())return shErr('This host is not the configured controller');state.slurm.ctld=start}
      else n.daemon=start;
    }else if(unit==='ssh')n.sshd=start;
    else if(['chrony','systemd-timesyncd'].includes(unit))n.flags.time=start;
    else d.services[unit]=start;
    eventMsg(n,verb+' '+unit+'.service');
  }
  return shOk(messages.join('\n'));
}
async function netCmd(box){
  const {cmd,args,ctx,n,admin,fs,local}=box,arg=args.at(-1),c=[cmd,...args].join(' '),parts=omitFlags(args);
  if(cmd==='netplan'){
    const verb=parts[0],files=Object.create(null);
    if(!verb||args.includes('--help'))return shOk('netplan {get,generate,try,apply,status}');
    if(verb==='status')return shOk(runSimCmd(local,n,'ip -br a')+'\n'+runSimCmd(local,n,'ip route'));
    if(!admin&&!['get','status'].includes(verb))return adminOnly();
    for(let p of fs.getAllPaths())if(p.startsWith('/etc/netplan/')&&p.endsWith('.yaml'))files[p]=await fs.readFile(p,'utf8');
    if(verb==='get')return shOk(Object.values(files).join('\n'));
    if(!['apply','try','generate'].includes(verb))return shErr('Unknown netplan subcommand '+verb);
    const value=parseNetplan(n,files),timeout=bound(parseInt(cliFlags(args,'','--timeout',120))||120,1,300);
    setNetResult(n,value,verb,timeout);
    const notes=[...value.notes];for(const p of Object.keys(files)){
      const s=await fs.stat(p);if(s.mode&63)notes.push('WARNING: permissions for '+p+' are too open. Run sudo chmod 600 '+p);
    }
    if(verb==='try')notes.push('Do you want to keep these settings? Press ENTER to accept, Ctrl+C to revert.');
    return shOk(notes.join('\n'));
  }
  if(cmd==='ip'&&['addr','a','address','link','route','r'].includes(parts[0])&&['add','del','replace','flush','set'].includes(parts[1])){
    if(!admin)return shErr('RTNETLINK answers: Operation not permitted');
    const op=parts[1],iface=parts[parts.indexOf('dev')+1]||'eno4',k=iface==='enp17s0f0'?'fast':'mg';
    if(['route','r'].includes(parts[0])){
      const via=parts[parts.indexOf('via')+1];
      if(!parts.includes('default')||op!=='del'&&!validIPv4(via))return shErr('Usage: ip route replace default via 192.168.137.1 dev eno4');
      n.gw=op==='del'?'':via;return shOk();
    }
    if(parts[0]==='link'){
      const nic=parts.includes('dev')?iface:parts[2];if(!['eno4','enp17s0f0'].includes(nic))return shErr('Cannot find device '+nic);
      dLink(n,nic,parts.includes('down'));return shOk();
    }
    if(!['eno4','enp17s0f0'].includes(iface))return shErr('Cannot find device '+iface);
    if(op==='flush'||op==='del'){n[k]='';return shOk()}
    let ip=parts[2]?.split('/')[0],err=addressError(n,k,ip);if(err)return shErr(err);
    n[k]=ip;return shOk();
  }
  if(['ip','ifconfig','networkctl'].includes(cmd)){
    const route=['route','r'].includes(parts[0]);
    return shOk(runSimCmd(local,n,route?'ip route':'ip -br addr'));
  }
  if(cmd==='ss'||cmd==='netstat')return shOk(runSimCmd(local,n,'ss -lntp'));
  if(cmd==='route')return shOk(runSimCmd(local,n,'ip r'));
  if(cmd==='resolvectl'&&!args.includes('query'))return shOk('Link 5 (eno4)\n      Current Scopes: DNS\n  Current DNS Server: '+(n.dns||'—'));
  const host=parts.at(-1)||'';
  if(['ping','ping6','tracepath','traceroute','nslookup','getent','dig','resolvectl'].includes(cmd)){
    if(cmd==='getent'&&['passwd','group'].includes(parts[0]))return shOk((readDisk(n,'/etc/'+parts[0])||'').split('\n').filter(l=>!parts[1]||l.startsWith(parts[1]+':')).join('\n'));
    let {target,k,ok}=unwrapHost(n,host),ip=target?.[k]||host;
    if(host===gateway)ok=ipOnline(n,'mg')&&state.switches.laptop;
    const outside=['ubuntu.com','archive.ubuntu.com','security.ubuntu.com','baidu.com','www.baidu.com','example.com','www.example.com','www.ubuntu.com','github.com','www.netlib.org','netlib.org','1.1.1.1','8.8.8.8'].includes(host);
    if(outside){ok=internet(n);ip=validIPv4(host)?host:'203.0.113.32'}
    if(!ok)return shErr(cmd+': '+(target||validIPv4(host)?'Destination Host Unreachable':'Temporary failure in name resolution')+' · 检查 /etc/hosts、VLAN、网关和 WAN。');
    if(['ping','ping6'].includes(cmd)){
      let count=bound(parseInt(cliFlags(args,'-c','--count',4))||4,1,15),rtt=outside?'19.81':k==='fast'?'0.094':'0.314';
      return shOk('PING '+host+' ('+ip+') 56(84) bytes of data.\n'+range(count).map(i=>'64 bytes from '+ip+': icmp_seq='+i+' ttl=64 time='+rtt+' ms').join('\n')+'\n--- '+host+' ping statistics ---\n'+count+' packets transmitted, '+count+' received, 0% packet loss · sim');
    }
    return shOk(ip+'    '+host+(outside?'  [离线示例地址]':''));
  }
  if(['wget','curl'].includes(cmd)){
    if(!internet(n))return shErr('Network unreachable. Check default route, DNS and WAN.');
    if(!args.some(a=>/^-.*I|^--head/.test(a)))return shErr('离线页未发送互联网请求。浏览和下载真实文件请使用本地 Ubuntu 终端。');
    return shOk('HTTP/1.1 200 OK\nX-ClusterLab: offline example; no request was sent');
  }
  return shOk(runSimCmd(local,n,c));
}
function dLink(n,nic,down){n.adminDown??={};n.adminDown[nic==='eno4'?'mg':'fast']=down}

