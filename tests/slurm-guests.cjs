'use strict';
// Exercise the documented commands on three private, expendable guest disks.
const {LabTest,sleep}=require('./guest-helper.cjs');
const {randomBytes}=require('node:crypto');
const lab=new LabTest('cluster'),ids=[1,2,3],rack=lab.rack;
const all=(command,timeout=240,show=true,optional=false)=>Promise.all(ids.map(id=>lab.cmd(id,typeof command==='function'?command(id):command,timeout,show,optional)));
const host=(command,timeout=180,show=true,optional=false)=>lab.cmd(1,command,timeout,show,optional);
const cfg=`ClusterName=asc
SlurmctldHost=node001
SlurmUser=slurm
AuthType=auth/munge
StateSaveLocation=/var/spool/slurmctld
SlurmdSpoolDir=/var/spool/slurmd
ReturnToService=2
SchedulerType=sched/backfill
SelectType=select/cons_tres
SelectTypeParameters=CR_CPU_Memory
ProctrackType=proctrack/linuxproc
TaskPlugin=task/none
NodeName=node[001-003] CPUs=2 RealMemory=850 State=UNKNOWN
PartitionName=compute Nodes=node[001-003] Default=YES MaxTime=INFINITE State=UP
`;
async function main(){
  lab.network(3,true);
  await Promise.all(ids.map(id=>lab.boot(id)));
  await all('sudo cloud-init status --wait; hostname; id; ip -br a; command -v nano; sudo ls /etc/netplan; du -sh /var/cache/apt/archives 2>/dev/null; nproc; free -m; sudo netplan generate',300);
  await host('ping -W 4 -c 2 node002-fast && ping -W 4 -c 2 node003');
  await all('sudo DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a apt-get -y --no-install-recommends install munge slurm-wlm > /tmp/slurm-install.log 2>&1; ret=$?; tail -10 /tmp/slurm-install.log; test "$ret" -eq 0 && slurmd -C',1300);
  const secret=randomBytes(128).toString('base64');
  try{await all("echo "+secret+" | base64 -d | sudo tee /etc/munge/munge.key >/dev/null && sudo chown munge:munge /etc/munge/munge.key && sudo chmod 400 /etc/munge/munge.key && sudo systemctl enable --now munge && sudo systemctl restart munge",180,false)}catch{throw Error('Could not synchronize disposable authentication material.')}
  await all('munge -n | unmunge | head -2; date -u; sudo install -d -m 755 /etc/slurm /var/spool/slurmd; sudo install -d -o slurm -g slurm -m 755 /var/spool/slurmctld');
  await all("echo "+Buffer.from(cfg).toString('base64')+" | base64 -d | sudo tee /etc/slurm/slurm.conf >/dev/null");
  await host('sudo systemctl enable --now slurmctld; sudo systemctl restart slurmctld; systemctl is-active slurmctld; scontrol ping',210);
  await all('sudo systemctl enable --now slurmd; sudo systemctl restart slurmd; systemctl is-active slurmd; sudo journalctl -u slurmd -n 4 --no-pager',240);
  await sleep(9000);
  await host('sinfo -N -l; scontrol show node node001 | head -14; sudo journalctl -u slurmctld -n 6 --no-pager');
  const res=await host('timeout 120 srun -p compute -N 3 -n 3 /bin/hostname',170);
  if(!ids.every(i=>res.output.includes('node00'+i)))throw Error('Expected three hostnames');
  await host("job=$(sbatch --parsable --job-name=check -N 3 -n 3 --wrap='srun hostname'); echo ID=$job; squeue; sleep 12; cat slurm-$job.out",160);
  lab.log('PASS real cluster command path');
}
main().catch(async e=>{
  console.error(e.message);process.exitCode=1;
  for(let id of ids)if(rack.nodes.get(id)?.state==='running'&&lab.output(id).includes('asc@node')){
    try{await lab.cmd(id,'sudo journalctl -u slurmd -u slurmctld -u munge -n 9 --no-pager; sudo tail -5 /tmp/slurm-install.log',30,true,true)}catch{}
  }
}).finally(()=>lab.finish());

