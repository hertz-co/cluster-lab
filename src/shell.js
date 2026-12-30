// Browser terminal. Core utilities, pipes, substitutions, redirects and loops
// come from just-bash. Hardware and service calls act on the selected node.
const osCmdNames=('sudo su hostname hostnamectl id whoami groups users w uptime uname arch getconf nproc lsblk lscpu lspci lsusb lshw dmidecode numactl free df mount findmnt swapon blkid fdisk parted lsmod dmesg ps top htop vmstat sensors ipmitool poweroff halt shutdown reboot ip ifconfig route ss netstat ethtool ping ping6 tracepath traceroute resolvectl nslookup dig getent curl wget netplan networkctl timedatectl chronyc systemctl service journalctl apt apt-get apt-cache dpkg dpkg-query dpkg-reconfigure adduser useradd usermod groupadd chown chgrp passwd sshd ssh scp rsync ssh-keygen ssh-copy-id ssh-add ssh-agent screen iperf3 mpirun mpiexec mpicc mpicxx gcc g++ cc make cmake ldconfig python3 python nano pico vi vim vim.tiny edit less more man info whichis whereis ll la l history help clear slurmctld slurmd sinfo squeue scontrol srun sbatch scancel salloc sacct sstat sprio sdiag munge unmunge mungekey create-munge-key taskset perf lsb_release locale timedate exit logout sysctl ufw pgrep kill pkill killall watch readelf ldd hwloc-ls lstopo lstopo-no-graphics xhpl xhpcg').split(' ');
const commonCmds=[...new Set([...LabModules.getCommandNames(),...osCmdNames,'cd','export','unset','source','alias','type','test','set','read'])].sort();
const shOk=(s='')=>({stdout:s&&String(s).length?String(s).replace(/\n?$/,'\n'):'',stderr:'',exitCode:0});
const shErr=(s,code=1)=>({stdout:'',stderr:String(s).replace(/\n?$/,'\n'),exitCode:code});
const quoteArgs=arr=>arr.map(shellQuote).join(' ');
const omitFlags=a=>a.filter(x=>!x.startsWith('-'));
const labError=e=>String(e?.message||e).replace(/^Error: /,'').slice(0,1800);
const pkgInstalled=(n,p)=>packageList(n).includes(p);
const availableCommands=()=>commonCmds.join('  ');
const adminOnly=()=>shErr('Permission denied. Try running this command with sudo.');
const getTextFile=async(tree,p)=>{try{return await tree.readFile(p,'utf8')}catch{return undefined}};
const absoluteArg=(p,ctx)=>posix(p,ctx.cwd);
const cliFlags=(args,short,long,fallback)=>{
  let result=fallback;
  for(let i=0;i<args.length;i++){
    let k=String(args[i]);
    if(k===short||k===long)result=args[i+1]??result;
    else if(long&&k.startsWith(long+'='))result=k.slice(long.length+1);
    else if(short&&k.startsWith(short)&&k.length>short.length&&/^[0-9]/.test(k.charAt(short.length)))result=k.slice(short.length);
  }
  return result;
};
function getPrompt(n){
  const d=diskFor(n),home=d.root?'/root':labHome(n);
  let cwd=d.cwd===home?'~':d.cwd.startsWith(home+'/')?'~'+d.cwd.slice(home.length):d.cwd;
  return (d.root?'root':n.user)+'@'+n.name+':'+cwd+(d.root?'#':'$');
}
function openShell(n,cmd='',topic='base'){
  if(!linux(n))return dialog('启动 Linux 后再进入终端',note(n.name+' 尚未启动已安装的系统。可以从 U 盘装机，或在实验场景中载入交接环境。','warn'),act('scenarios','实验场景','','layers')+act('startKVM','查看装机控制台','primary','monitor'));
  state.selected=n.id;ui.terminalDraft=cmd;ui.shellTopic=topic;ui.terminalIndex=0;
  if(!kvm(n))attachPeripherals(n);save();
  if($('#cmdline'))$('#cmdline').value=cmd;
  go('console',{real:false,remote:false});
  $('#cmdline')?.focus({preventScroll:true});
}
function systemPath(n,s,cwd=diskFor(n).cwd){
  return posix(String(s||'.').replace(/^~(?=\/|$)/,labHome(n)),cwd);
}
function unwrapHost(n,who){
  if(['127.0.0.1','localhost',n.name].includes(who))return {target:n,ok:true,k:'mg'};
  let addr=who;
  if(!validIPv4(who)){
    const rows=(readDisk(n,'/etc/hosts')||'').split('\n').map(l=>l.split('#')[0].trim().split(/\s+/));
    addr=rows.find(x=>x.slice(1).includes(who)&&validIPv4(x[0]))?.[0];
    if(!addr)return {target:null,k:'mg',ok:false};
  }
  const t=state.nodes.find(x=>x.mg===addr||x.fast===addr),k=t?.fast===addr?'fast':'mg';
  return {target:t,k,ok:!!(t&&ipOnline(n,k)&&ipOnline(t,k))};
}
function knownShellCommand(cmd){
  return commonCmds.includes(cmd)||['.','[','[[','for','while','if','command','echo','true','false'].includes(cmd);
}
function cleanEnvironment(n,env){
  const d=diskFor(n),o={};
  for(const [k,v] of Object.entries(env||{})){
    if(!/^[A-Za-z_][A-Za-z_0-9]{0,60}$/.test(k)||['__proto__','constructor','prototype','USER','HOME','LOGNAME','SHELL','HOSTNAME','PWD','SHLVL','LAB_SUDO','SHELLOPTS','BASHOPTS','IFS','OPTIND','MACHTYPE','HOSTTYPE','OSTYPE','BASH_VERSION','RANDOM','_'].includes(k)||typeof v!=='string'||v.length>4096)continue;
    o[k]=v;
  }
  d.env=o;
}
async function executeLab(local,n,text,depth=0,remote=false){
  if(depth>3)return shErr('Too many nested SSH sessions.');
  const d=diskFor(n),s=await openTree(n),cwd=d.cwd||labHome(n),root=d.root;
  const vars={LANG:'C.UTF-8',TERM:'xterm-256color',PATH:'/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',...d.env,USER:root?'root':n.user,LOGNAME:root?'root':n.user,HOME:root?'/root':labHome(n),SHELL:'/bin/bash',HOSTNAME:n.name};
  let result;
  const commands=osCmdNames.map(cmd=>LabModules.defineCommand(cmd,async(args,ctx)=>{
    let admin=root||ctx.env.get('LAB_SUDO')==='1'||ctx.env.get('USER')==='root';
    const box={cmd,args,n,d,ctx,fs:ctx.fs,admin,local,depth,remote};
    try{return await linuxCmd(box)}catch(e){return shErr(cmd+': '+labError(e))}
  }));
  const sh=new LabModules.Bash({fs:s.tree,cwd,env:vars,customCommands:commands,executionLimits:{maxCommandCount:1800,maxLoopIterations:2500,maxOutputSize:300000,maxStringLength:1048576,maxCallDepth:30}});
  s.baseline=new Set(s.tree.getAllPaths());
  let src=text.trim();
  if(/^\.\/(xhpl|xhpcg)(?:\s|$)/.test(src))src=src.slice(2);
  if(/^\.\/[^ |]+\.sh(?:\s|$)/.test(src))src='bash '+src;
  const aliases=Object.entries(d.aliases||{}).filter(([key])=>/^[\w-]+$/.test(key)).map(([name,val])=>'alias '+name+'='+shellQuote(val)).join('\n');
  if(aliases)src=aliases+'\n'+src;
  try{
    if(!await s.tree.exists(cwd))d.cwd=labHome(n);
    result=await sh.exec(src,{cwd:d.cwd,env:vars,rawScript:true});
    if(!remote&&d.root===root&&result.env?.PWD)d.cwd=posix(result.env.PWD);
    if(!remote)cleanEnvironment(n,result.env);
    if(/^alias\s+([\w-]+)=(.*)$/.test(text)){
      let [,name,v]=text.match(/^alias\s+([\w-]+)=(.*)$/);d.aliases[name]=v.replace(/^(['"])(.*)\1$/,'$2');
    }
    if(/^unalias\s+[\w-]+$/.test(text))delete d.aliases[text.split(/\s+/)[1]];
    await syncTree(n,s);
  }catch(e){return shErr(labError(e))}
  return result;
}
async function submitCommand(n,input){
  if(!linux(n)||!hasKeyboard(n)||ui.executing)return;
  let src=shellHost(n),prompt=getPrompt(src);
  if(src.netTry&&!input.trim()){resolveTry(src,true);return}
  let cmd=input.trim().slice(0,32000);
  if(!cmd){return}
  if(cmd==='!!')cmd=n.shell.at(-1)?.cmd||'';
  if(cmd==='clear'){n.shell=[];ui.terminalDraft='';if($('#cmdline'))$('#cmdline').value='';save();render();$('#cmdline')?.focus();return}
  let entry={prompt,cmd,output:''};
  n.shell.push(entry);if(n.shell.length>90)n.shell.shift();
  if($('#cmdline')){$('#cmdline').value='';$('#cmdline').disabled=true}
  ui.terminalDraft='';ui.terminalIndex=0;ui.executing=true;
  try{
    let r;
    if(n.remoteId&&!['mg','fast'].some(k=>ipOnline(n,k)&&ipOnline(src,k))&&cmd!=='exit'){
      r=shErr('Connection to '+src.name+' closed.');n.remoteId=null;
    }else if(/^exit(?: \d+)?$|^logout$/.test(cmd)){
      const d=diskFor(src);
      if(d.root){d.root=false;d.cwd=labHome(src);r=shOk('logout')}
      else if(n.remoteId){n.remoteId=null;r=shOk('Connection to '+src.name+' closed.')}
      else r=shOk('logout\n'+src.name+' login: '+src.user+' (local console)');
    }else if(/^(?:sudo\s+)?(?:-i|-s|su\s*-?|su\s+root)$/.test(cmd)){let d=diskFor(src);d.root=true;d.cwd='/root';r=shOk()}
    else r=await executeLab(n,src,cmd);
    entry.output=(String(r.stdout||'')+String(r.stderr||'')).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g,'').replace(/\n$/,'').slice(0,26000);
    entry.code=r.exitCode||0;
    if(entry.code===127)entry.output+='\n此程序可在真实 Ubuntu 模式下安装或运行。';
  }catch(e){entry.output=labError(e);entry.code=1}
  finally{
    ui.executing=false;let size=0;
    for(let i=n.shell.length-1;i>=0;i--){size+=n.shell[i].cmd.length+n.shell[i].output.length;if(size>155000){n.shell=n.shell.slice(i+1);break}}
    tickJobs();save();
    if(current()===n&&!ui.real){render();if(!$('#overlay').firstChild)$('#cmdline')?.focus({preventScroll:true})}
  }
}
function shellComplete(el){
  const value=el.value.slice(0,el.selectionStart),part=value.match(/[^ |><;]*$/)?.[0]||'';
  const n=shellHost(current()),d=diskFor(n);
  let matches=[];
  if(!value.includes(' ')&&!part.includes('/'))matches=commonCmds.filter(c=>c.startsWith(part));
  else{
    let last=part.lastIndexOf('/'),dir=last<0?'':part.slice(0,last+1),prefix=part.slice(last+1),abs=systemPath(n,dir||'.');
    let paths=[...Object.keys(diskFiles(n)),...baseDirs(n),...d.dirs];
    let pre=abs==='/'?'/':abs+'/';
    let paths2=paths.filter(p=>p.startsWith(pre)).map(p=>p.slice(pre.length).split('/')[0]);
    matches=[...new Set(paths2)].filter(s=>s.startsWith(prefix)).sort().map(x=>dir+x+(paths.some(k=>k.startsWith(pre+x+'/'))?'/':''));
    if(!matches.length)matches=state.nodes.map(x=>x.name).filter(x=>x.startsWith(part));
  }
  if(!matches.length)return;
  let shared=matches[0];
  for(let x of matches)while(!x.startsWith(shared))shared=shared.slice(0,-1);
  if(matches.length===1||shared.length>part.length){el.setRangeText(shared,el.selectionStart-part.length,el.selectionStart,'end');ui.terminalDraft=el.value}
  else toast(matches.slice(0,12).join('  ')+(matches.length>12?' …':''));
}
document.addEventListener('paste',e=>{
  if(e.target.id!=='cmdline')return;
  let text=e.clipboardData?.getData('text/plain')||'';
  if(!text.trim().includes('\n'))return;
  e.preventDefault();ui.pasteDraft=text;
  dialog('多行命令 · '+safe(shellHost(current()).name),`<textarea id="multiInput" class="configText" rows="13" spellcheck="false" maxlength="32000" aria-label="粘贴多行 Bash 命令">${safe(text)}</textarea>`+note('请先检查内容。此处仅影响离线节点。交互式编辑器命令请单独执行。'),act('close','取消')+act('evalPaste','执行命令','primary','terminal'),'large');
});
document.addEventListener('keydown',e=>{
  if(e.target.id!=='cmdline')return;
  const el=e.target,n=current(),src=shellHost(n);
  if(e.ctrlKey||e.metaKey){
    if(e.key==='c'&&!window.getSelection()?.toString()&&el.selectionStart===el.selectionEnd){
      e.preventDefault();if(src.netTry)return resolveTry(src,false);n.shell.push({prompt:getPrompt(src),cmd:el.value+'^C',output:''});el.value='';ui.terminalDraft='';render();$('#cmdline')?.focus();
    }
    if(e.key==='l'){e.preventDefault();submitCommand(n,'clear')}
    if(e.key==='u'){e.preventDefault();el.setRangeText('',0,el.selectionStart,'end')}
    if(e.key==='d'&&!el.value){e.preventDefault();submitCommand(n,'exit')}
    if(e.key==='a'&&!e.shiftKey&&el.selectionStart===el.selectionEnd&&el.value){/* leave Ctrl+A available to select all */}
  }
});

