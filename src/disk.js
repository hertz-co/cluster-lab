// Offline file system. A serialized delta per node overlays a clean reference
// tree. Nothing here is mounted into a real guest or the host.
const planPath='/etc/netplan/60-cluster.yaml',slurmPath='/etc/slurm/slurm.conf',keyPath='/etc/munge/munge.key';
const posix=(s,cwd='/')=>{
  const path=String(s||'.'),stack=[];
  for(const piece of ((path.startsWith('/')?'':cwd+'/')+path).split('/')){
    if(!piece||piece==='.')continue;
    if(piece==='..')stack.pop();else stack.push(piece);
  }
  return '/'+stack.join('/');
};
const dirname=p=>p.slice(0,p.lastIndexOf('/'))||'/';
const labHome=n=>'/home/'+n.user;
const shellQuote=s=>"'"+String(s).replace(/'/g,"'\\''")+"'";
function diskFor(n){
  return n.disk??={files:{},modes:{},dirs:[],gone:[],links:{},pkg:[],removed:[],services:{},enabled:{},env:{},cwd:labHome(n),root:false,accounts:[],aliases:{},keys:[],journal:[]};
}
const nodename=n=>num(n.id);
function osInfo(n){
  const is24=n.os?.includes('24.04'),v=is24?'24.04':'22.04',codename=is24?'noble':'jammy';
  return {is24,v,codename,release:is24?'6.8.0-60-generic':'5.15.0-130-generic'};
}
function packageList(n){
  const d=diskFor(n),base=['ubuntu-minimal','base-files','bash','coreutils','util-linux','grep','sed','tar','gzip','findutils','gawk','dpkg','apt','systemd','netplan.io','sudo','iproute2','iputils-ping','systemd-resolved','openssh-client','python3','nano','vim-tiny','procps','hostname','less','curl','wget','ca-certificates'];
  if(n.sshd)base.push('openssh-server');
  if(n.flags.time)base.push('chrony');
  if(n.flags.tools)base.push('build-essential','gcc','g++','make','libopenblas-dev','iperf3','ethtool','numactl','hwloc');
  if(n.flags.mpi)base.push('openmpi-bin','libopenmpi-dev');
  if(n.packages&&!d.customSlurm)base.push('munge','slurm-wlm','slurm-client','slurmd','slurmctld');
  return [...new Set([...base,...d.pkg])].filter(k=>!d.removed.includes(k)).sort();
}
function referenceFiles(n){
  const d=diskFor(n),home=labHome(n),{v,codename,release,is24}=osInfo(n);
  const user=n.user,id=n.uid,pkg=packageList(n);
  const f={
    '/etc/os-release':`PRETTY_NAME="Ubuntu ${v} LTS"
NAME="Ubuntu"
VERSION_ID="${v}"
VERSION="${v} LTS (${is24?'Noble Numbat':'Jammy Jellyfish'})"
ID=ubuntu
ID_LIKE=debian
HOME_URL="https://www.ubuntu.com/"
SUPPORT_URL="https://help.ubuntu.com/"
BUG_REPORT_URL="https://bugs.launchpad.net/ubuntu/"
VERSION_CODENAME=${codename}
UBUNTU_CODENAME=${codename}
`,
    '/etc/lsb-release':`DISTRIB_ID=Ubuntu
DISTRIB_RELEASE=${v}
DISTRIB_CODENAME=${codename}
DISTRIB_DESCRIPTION="Ubuntu ${v} LTS"
`,
    '/etc/issue':'Ubuntu '+v+' LTS \\n \\l\n\n',
    '/etc/debian_version':is24?'trixie/sid\n':'bookworm/sid\n',
    '/etc/hostname':n.name+'\n',
    '/etc/hosts':(n.flags.hosts?hostsFile():'127.0.0.1 localhost\n127.0.1.1 '+n.name)+'\n\n::1 localhost ip6-localhost ip6-loopback\nff02::1 ip6-allnodes\nff02::2 ip6-allrouters\n',
    '/etc/nsswitch.conf':'passwd:         files systemd\ngroup:          files systemd\nshadow:         files systemd\ngshadow:        files systemd\n\nhosts:          files dns\nnetworks:       files\nprotocols:      db files\nservices:       db files\nethers:         db files\nrpc:            db files\nnetgroup:       nis\n',
    '/etc/resolv.conf':'# Stub resolver managed by systemd-resolved\nnameserver 127.0.0.53\noptions edns0 trust-ad\nsearch .\n',
    '/run/systemd/resolve/resolv.conf':n.dns?'nameserver '+n.dns+'\n':'',
    '/etc/networks':'default 0.0.0.0\nloopback 127.0.0.0\nlink-local 169.254.0.0\n',
    '/etc/services':'ssh\t22/tcp\ndomain\t53/udp\nhttp\t80/tcp\nhttps\t443/tcp\nntp\t123/udp\nslurmctld\t6817/tcp\nslurmd\t6818/tcp\n',
    '/etc/systemd/networkd.conf':'[Network]\n#SpeedMeter=no\n\n[DHCPv4]\n#DUIDType=vendor\n',
    '/etc/systemd/resolved.conf':'[Resolve]\n#DNS=\n#FallbackDNS=\n#Domains=\n#DNSStubListener=yes\n',
    '/etc/systemd/timesyncd.conf':'[Time]\n#NTP=\n#FallbackNTP=ntp.ubuntu.com\n',
    '/etc/systemd/system.conf':'[Manager]\n#DefaultTimeoutStartSec=90s\n#DefaultTimeoutStopSec=90s\n',
    '/etc/ssh/ssh_config':'Include /etc/ssh/ssh_config.d/*.conf\n\nHost *\n    SendEnv LANG LC_*\n    HashKnownHosts yes\n    GSSAPIAuthentication yes\n',
    '/etc/fstab':'# <file system> <mount point> <type> <options> <dump> <pass>\n'+(n.layout==='lvm'?'/dev/mapper/vg-root':'/dev/sda2')+' / ext4 defaults 0 1\n/dev/sda1 /boot/efi vfat umask=0077 0 1\n/swap.img none swap sw 0 0\n',
    '/etc/default/grub':'GRUB_DEFAULT=0\nGRUB_TIMEOUT_STYLE=hidden\nGRUB_TIMEOUT=0\nGRUB_DISTRIBUTOR=Ubuntu\nGRUB_CMDLINE_LINUX_DEFAULT=""\nGRUB_CMDLINE_LINUX=""\n',
    '/etc/default/locale':'LANG=C.UTF-8\n','/etc/default/keyboard':'XKBMODEL="pc105"\nXKBLAYOUT="us"\nXKBVARIANT=""\nXKBOPTIONS=""\n',
    '/etc/timezone':(n.tz||'Asia/Shanghai')+'\n',
    '/etc/environment':'PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n',
    '/etc/profile':'if [ -d /etc/profile.d ]; then\n  for i in /etc/profile.d/*.sh; do\n    if [ -r "$i" ]; then . "$i"; fi\n  done\n  unset i\nfi\n',
    '/etc/bash.bashrc':'[ -z "$PS1" ] && return\nshopt -s checkwinsize\n',
    '/etc/shells':'/bin/sh\n/bin/bash\n/usr/bin/bash\n/bin/dash\n/usr/bin/dash\n',
    '/etc/passwd':`root:x:0:0:root:/root:/bin/bash
daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin
bin:x:2:2:bin:/bin:/usr/sbin/nologin
sys:x:3:3:sys:/dev:/usr/sbin/nologin
nobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin
${user}:x:${id}:${id}:${user}:/home/${user}:/bin/bash
`+d.accounts.map(x=>x.name+':x:'+x.uid+':'+x.uid+'::/home/'+x.name+':/bin/bash\n').join('')+(pkg.includes('munge')?'munge:x:115:115::/nonexistent:/usr/sbin/nologin\n':'')+(pkg.includes('slurm-client')?'slurm:x:116:116::/var/lib/slurm:/usr/sbin/nologin\n':''),
    '/etc/group':`root:x:0:
daemon:x:1:
adm:x:4:${user}
sudo:x:27:${user}
users:x:100:${user}
${user}:x:${id}:
`+d.accounts.map(x=>x.name+':x:'+x.uid+':\n').join(''),
    '/etc/shadow':'root:!:20000:0:99999:7:::\n'+user+':!:20000:0:99999:7:::\n',
    '/etc/sudoers':'Defaults env_reset\nDefaults mail_badpass\nroot ALL=(ALL:ALL) ALL\n%sudo ALL=(ALL:ALL) ALL\n@includedir /etc/sudoers.d\n',
    '/etc/crontab':'SHELL=/bin/sh\n17 * * * * root cd / && run-parts --report /etc/cron.hourly\n',
    '/etc/sysctl.conf':'# System configuration for sysctl\n#net.ipv4.ip_forward=1\n',
    '/etc/security/limits.conf':'# <domain> <type> <item> <value>\n',
    '/etc/modules':'# Kernel modules to load at boot time\n',
    '/etc/apt/sources.list':is24?'# Ubuntu sources have moved to /etc/apt/sources.list.d/ubuntu.sources\n':
      `deb http://archive.ubuntu.com/ubuntu/ jammy main restricted universe multiverse
deb http://archive.ubuntu.com/ubuntu/ jammy-updates main restricted universe multiverse
deb http://security.ubuntu.com/ubuntu/ jammy-security main restricted universe multiverse
`,
    '/etc/apt/apt.conf.d/10periodic':'APT::Periodic::Update-Package-Lists "1";\n',
    '/etc/apt/apt.conf.d/20auto-upgrades':'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n',
    '/proc/version':'Linux version '+release+' (Ubuntu x86_64, simulated)\n',
    '/proc/sys/kernel/hostname':n.name+'\n',
    '/proc/meminfo':'MemTotal:       '+(memory(n)*1048576)+' kB\nMemFree:        '+Math.max(0,memory(n)*1048576-3450212)+' kB\nSwapTotal:      4194304 kB\n',
    '/proc/cpuinfo':list(threads(n),i=>'processor\t: '+i+'\nvendor_id\t: GenuineIntel\nmodel name\t: Intel(R) Xeon(R) CPU (illustrative)\nphysical id\t: '+(Math.floor(i/6)%2)+'\ncpu cores\t: 6\nflags\t\t: fpu sse sse2 avx fma avx2\n').join('\n'),
    '/proc/loadavg':(runningOn(n)?'12.01 8.21 2.11':'0.01 0.03 0.01')+' 1/168 1247\n',
    '/var/log/syslog':n.events.slice().reverse().map(e=>e.t+' '+n.name+' kernel: '+e.msg).join('\n')+'\n',
    '/var/log/apt/history.log':d.journal.join('\n')+'\n','/var/log/boot.log':'Reached target Multi-User System.\n',
    '/var/lib/dpkg/status':pkg.map(p=>'Package: '+p+'\nStatus: install ok installed\nArchitecture: amd64\n').join('\n'),
    [home+'/.bashrc']:"alias ll='ls -alF'\nalias la='ls -A'\nalias l='ls -CF'\n",
    [home+'/.profile']:'if [ -f "$HOME/.bashrc" ]; then . "$HOME/.bashrc"; fi\n',
    [home+'/.bash_history']:n.shell.map(x=>x.cmd).join('\n')+'\n',
    [home+'/demo.sh']:batchScript('hostname',Math.max(1,members().length),Math.max(1,members().length))+'\n',
    [home+'/mpi.sh']:batchScript('mpi',Math.max(1,members().length),Math.max(1,members().length)*2)+'\n',
    [planPath]:n.mg?netplan(n)+'\n':'network:\n  version: 2\n  ethernets:\n    eno4:\n      dhcp4: true\n'
  };
  if(is24)f['/etc/apt/sources.list.d/ubuntu.sources']=`Types: deb
URIs: http://archive.ubuntu.com/ubuntu/
Suites: noble noble-updates noble-backports
Components: main restricted universe multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: http://security.ubuntu.com/ubuntu/
Suites: noble-security
Components: main restricted universe multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
`;
  if(pkg.includes('openssh-server'))f['/etc/ssh/sshd_config']='Include /etc/ssh/sshd_config.d/*.conf\n\n#Port 22\n#AddressFamily any\n#ListenAddress 0.0.0.0\n#PermitRootLogin prohibit-password\n#PubkeyAuthentication yes\n#PasswordAuthentication yes\nKbdInteractiveAuthentication no\nUsePAM yes\nX11Forwarding yes\nPrintMotd no\nAcceptEnv LANG LC_*\nSubsystem sftp /usr/lib/openssh/sftp-server\n';
  if(pkg.includes('chrony'))f['/etc/chrony/chrony.conf']='pool ntp.ubuntu.com iburst maxsources 4\ndriftfile /var/lib/chrony/chrony.drift\nmakestep 1 3\nrtcsync\n';
  if(n.flags.ssh)f[home+'/.ssh/authorized_keys']=state.nodes.filter(x=>x.flags.ssh).map(x=>'LAB-PUBLIC-KEY-'+x.id+' '+x.user+'@'+x.name).join('\n')+'\n';
  if(n.conf)f[slurmPath]=slurmConf()+'\n';
  if(n.munge)f[keyPath]='LAB-ONLY-MUNGE-'+state.session+'\n';
  if(n.packages){
    f['/etc/default/slurmd']='SLURMD_OPTIONS=""\n';f['/etc/default/slurmctld']='SLURMCTLD_OPTIONS=""\n';
  }
  for(const t of ['hpl','hpcg']){
    const a=initialRun(t);f[home+'/'+benchFile(t)]=benchData(a);f[home+'/'+t+'.sh']=runScript(a);
  }
  return f;
}
const referenceDirs=['/bin','/boot','/dev','/etc','/home','/lib','/lib64','/media','/mnt','/opt','/proc','/root','/run','/sbin','/srv','/sys','/tmp','/usr','/var','/usr/local/bin','/usr/local/sbin','/usr/include','/usr/share','/usr/lib/x86_64-linux-gnu','/usr/sbin','/var/tmp','/var/spool','/var/log','/etc/skel','/etc/network','/etc/netplan','/etc/apt/keyrings','/etc/apt/sources.list.d','/etc/profile.d','/etc/ssh/ssh_config.d','/etc/ssh/sshd_config.d','/etc/sudoers.d','/etc/cron.d','/etc/pam.d','/etc/sysctl.d','/etc/systemd/system','/etc/systemd/network','/etc/ufw','/etc/update-motd.d','/etc/default','/etc/init.d','/etc/ssl/certs','/etc/ssl/private','/etc/cloud/cloud.cfg.d','/etc/kernel','/etc/alternatives','/etc/modprobe.d','/etc/udev/rules.d','/etc/logrotate.d','/etc/security/limits.d','/etc/ld.so.conf.d'];
function defaultMode(p){return p===keyPath||p==='/etc/shadow'?'400':p.startsWith('/etc/netplan/')||p.endsWith('/authorized_keys')?'600':p==='/etc/sudoers'?'440':p.endsWith('.sh')?'755':'644'}
function baseDirs(n){
  let a=[...referenceDirs,labHome(n),labHome(n)+'/.ssh'];if(n.packages||diskFor(n).pkg.some(x=>x.startsWith('slurm')))a.push('/etc/slurm','/var/lib/slurm','/var/log/slurm');
  if(n.munge||diskFor(n).pkg.includes('munge'))a.push('/etc/munge','/run/munge');
  return a;
}
function diskFiles(n){
  const d=diskFor(n),files=Object.assign(Object.create(null),referenceFiles(n),d.files);
  for(let p of d.gone)delete files[p];
  return files;
}
function readDisk(n,p){
  p=posix(p,diskFor(n).cwd);const d=diskFor(n);
  if(d.gone.includes(p))return undefined;
  return Object.hasOwn(d.files,p)?d.files[p]:referenceFiles(n)[p];
}
function writeDisk(n,p,val,mode){
  const d=diskFor(n);p=posix(p,d.cwd);
  if(p.length>1024||String(val).length>256*1024)throw Error('离线单文件上限为 256 KiB，请在 Ubuntu 虚拟机中处理大型文件。');
  d.files[p]=String(val);d.gone=d.gone.filter(v=>v!==p);if(mode)d.modes[p]=mode;
  if(p==='/etc/hosts')n.flags.hosts=/^(?:192\.168\.|10\.)\S+\s+\S+/m.test(val);
}
// Each Bash evaluation gets the last saved tree. Changes are copied back as
// deltas, keeping snapshots small and avoiding shared mutable node state.
async function openTree(n){
  const d=diskFor(n),initial=diskFiles(n),tree=new LabModules.InMemoryFs();
  for(let p of [...baseDirs(n),...d.dirs].sort((a,b)=>a.length-b.length)){
    if(!d.gone.includes(p)&&!Object.hasOwn(initial,p))tree.mkdirSync(p,{recursive:true});
  }
  for(let [p,data]of Object.entries(initial)){
    tree.writeFileSync(p,data,undefined,{mode:parseInt(d.modes[p]||defaultMode(p),8)});
    if(p.startsWith('/etc/netplan/')||d.modes[p]||defaultMode(p)!=='644')await tree.chmod(p,parseInt(d.modes[p]||defaultMode(p),8));
  }
  for(let [p,target]of Object.entries(d.links)){try{await tree.symlink(target,p)}catch{}}
  for(let p of d.dirs)if(d.modes[p])try{await tree.chmod(p,parseInt(d.modes[p],8))}catch{}
  return {tree,initial,dirs:baseDirs(n)};
}
async function syncTree(n,sess){
  const d=diskFor(n),{tree,initial,baseline,dirs}=sess;
  const paths=tree.getAllPaths(),present=new Set(paths);
  if(paths.length>2600)throw Error('离线文件数量过多。请切换到 Ubuntu 实例操作。');
  const nextDirs=new Set(d.dirs),gone=new Set(d.gone),links={...d.links},modes={...d.modes},files={...d.files};
  for(let path of new Set([...Object.keys(initial),...d.dirs,...Object.keys(d.links),...dirs])){
    if(!present.has(path)){
      delete files[path];delete modes[path];delete links[path];nextDirs.delete(path);
      if(Object.hasOwn(initial,path)||dirs.includes(path))gone.add(path);
    }
  }
  let bytes=0;
  for(const p of paths){
    if(p==='/'||p.startsWith('/dev/')||p.startsWith('/sys/')||p.startsWith('/proc/'))continue;
    if(!Object.hasOwn(initial,p)&&baseline.has(p)&&!d.dirs.includes(p)&&!Object.hasOwn(d.links,p))continue;
    let info=await tree.lstat(p),m=(info.mode&511).toString(8);gone.delete(p);
    if(info.isDirectory){nextDirs.add(p);if(m!=='755')modes[p]=m;continue}
    if(info.isSymbolicLink){links[p]=await tree.readlink(p);delete files[p];continue}
    if(!info.isFile)continue;
    bytes+=info.size;
    if(info.size>262144||bytes>1024*1024)throw Error('离线环境限制为每文件 256 KiB、每节点 1 MiB。大文件请使用真实 Ubuntu。');
    let value=await tree.readFile(p,'utf8');
    if(value!==initial[p])files[p]=value;
    if(m!==defaultMode(p))modes[p]=m;else delete modes[p];
    delete links[p];
  }
  d.files=files;d.modes=modes;d.links=links;d.dirs=[...nextDirs];d.gone=[...gone];
  if(gone.has('/etc/hosts'))n.flags.hosts=false;
  else if(Object.hasOwn(files,'/etc/hosts'))n.flags.hosts=/^(?:192\.168\.|10\.)\S+\s+\S+/m.test(files['/etc/hosts']);
}
function changedFile(p,n){return Object.hasOwn(diskFor(n).files,p)||diskFor(n).gone.includes(p)}
function replaceLabFile(n,p,body,m){writeDisk(n,p,body,m);return true}

