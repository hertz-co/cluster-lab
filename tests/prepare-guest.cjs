'use strict';
// Optional, one-time course image preparation. Installs basic tools ONLY in a
// disposable Ubuntu guest, downloads (does not install) the Slurm/MPI packages,
// clears machine-specific initialization, then creates a compressed overlay.
const {LabTest,sleep}=require('./guest-helper.cjs');
const {dir,img,base,diskFor}=require('../runtime/machine.cjs');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const lab=new LabTest('prep');
const file='ubuntu-24.04-tools.qcow2',temp='prepared-ubuntu-building.qcow2';
async function prepare(){
  if(fs.existsSync(path.join(dir,file)))throw Error('Prepared disk already exists. Leaving it intact.');
  const run=(cmd,max=180,print=true,allow=false)=>lab.cmd(1,cmd,max,print,allow);
  lab.network(1);
  await lab.boot(1);
  await run('sudo cloud-init status --wait; uname -s; ip -br a; getent hosts archive.ubuntu.com | head -1; sudo cloud-init clean -h | head -28');
  await run("sudo sh -c 'printf \"%s\\n\" \"Acquire::Languages \\\"none\\\";\" > /etc/apt/apt.conf.d/82lab-languages'");
  await run('sudo apt-get -o Acquire::Retries=3 update >/tmp/lab-apt-update.log 2>&1; ret=$?; tail -7 /tmp/lab-apt-update.log; test "$ret" -eq 0 && apt-cache show nano >/dev/null',1000);
  await run('sudo DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a apt-get -y --no-install-recommends -o Acquire::Retries=3 install nano vim-tiny iputils-ping iproute2 pciutils usbutils curl wget less ca-certificates ethtool procps openssh-server net-tools bash-completion rsync lsof >/tmp/lab-apt-install.log 2>&1; ret=$?; tail -8 /tmp/lab-apt-install.log; test "$ret" -eq 0 && nano --version | head -1',1600);
  await run('sudo DEBIAN_FRONTEND=noninteractive apt-get -y --no-install-recommends --download-only -o Acquire::Retries=3 install munge slurm-wlm libmunge-dev openmpi-bin libopenmpi-dev libopenblas-dev hwloc numactl chrony build-essential iperf3 vim >/tmp/lab-apt-download.log 2>&1; ret=$?; tail -8 /tmp/lab-apt-download.log; du -sh /var/cache/apt/archives; test "$ret" -eq 0',2200);
  await run('id; df -h /; ls -l /etc/netplan; sudo cloud-init status --long | head -10; sudo ls /etc/ssh/ssh_host* | wc -l');
  // All following paths exist only in the purpose-built, isolated template.
  await run('sudo cloud-init clean --logs --machine-id --seed --configs all && sudo rm -f /etc/cloud/cloud.cfg.d/99-lab-network.cfg /etc/netplan/50-cloud-init.yaml /etc/systemd/system/serial-getty@ttyS0.service.d/console.conf /etc/ssh/ssh_host_* /var/lib/systemd/random-seed /tmp/lab-apt-*.log /home/asc/.bash_history && sync && sudo test -z "$(ls /etc/netplan/)"',180);
  await lab.finish();
  if(lab.rack.nodes.get(1).state!=='off')throw Error('Template failed to stop safely');
  const opts={cwd:dir,windowsHide:true,timeout:600000};
  const runImg=args=>execFileSync(img,args,opts).toString();
  const source=diskFor(1,'prep');
  lab.log('Checking and compressing the new disk');
  runImg(['check',source]);
  runImg(['convert','-f','qcow2','-O','qcow2','-c','-B',base,'-F','qcow2',source,temp]);
  runImg(['check',temp]);
  if(fs.existsSync(path.join(dir,file)))throw Error('Destination already present');
  fs.renameSync(path.join(dir,temp),path.join(dir,file));
  lab.log('Prepared',file,fs.statSync(path.join(dir,file)).size);
}
prepare().catch(async e=>{console.error(e.message);await lab.finish();process.exitCode=1});

