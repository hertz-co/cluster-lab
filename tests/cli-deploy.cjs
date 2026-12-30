const {browserMain}=require('./preview.cjs');
const assert=require('node:assert/strict');
browserMain(async({page:p,snap,url})=>{
 const click=async(...acts)=>{for(let a of acts)await p.locator('[data-act="'+a+'"]:visible').first().click()};
 const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('clusterlab.sandbox.v1.3')));
 const current=async()=>{const s=await state();return s.nodes[s.selected-1]};
 const cmd=async(t,expected='',allow=false)=>{
   await p.fill('#cmdline',t);await p.keyboard.press('Enter');await p.waitForFunction(()=>!document.querySelector('#cmdline')?.disabled);
   let entry=(await current()).shell.at(-1);console.log('>',t.slice(0,70),entry?.code,entry?.output.slice(-94));
   if(!allow)assert.equal(entry.code,0,entry.output);
   if(expected)assert.ok(entry.output.includes(expected),entry.output+' does not contain '+expected);
 };
 try{
   await p.goto(url);
   await click('scenarios','loadScenario:handover','confirm','view:slurm');
   await snap('cli-deploy');await click('notebook:slurm');await snap('notebook');
   const cfg=await p.locator('.notebook .codebox').filter({hasText:'ClusterName=asc'}).first().locator('pre').textContent();
   assert.ok(cfg.includes('node002'));assert.ok(!cfg.includes('node003'));
   await click('close','toShell:slurm');
   await cmd('sudo apt install -y --no-install-recommends munge slurm-wlm openmpi-bin libopenmpi-dev libpmix-dev');
   await cmd('sudo systemctl enable --now munge');await cmd('sudo systemctl start slurmctld','slurm.conf',true);
   await cmd('sudo mkdir -p /etc/slurm /var/spool/slurmd /var/spool/slurmctld');
   await cmd('sudo nano /etc/slurm/slurm.conf');await p.fill('#editArea',cfg);
   await p.keyboard.press('Control+o');await p.keyboard.press('Enter');await p.keyboard.press('Control+x');
   await cmd('sudo systemctl enable --now slurmctld');await cmd('scontrol ping','UP');
   await cmd('sudo systemctl enable --now slurmd');await cmd('ssh asc@node002');
   await cmd('sudo apt update && sudo apt install -y slurm-wlm munge');
   await cmd('sudo systemctl enable --now munge');
   await cmd('exit');
   await cmd('scp /etc/slurm/slurm.conf node002:~/slurm.conf');
   await cmd('ssh node002');
   await cmd('sudo cp ~/slurm.conf /etc/slurm/slurm.conf');
   await cmd('sudo systemctl enable --now slurmd');
   await cmd('exit');
   await cmd('sinfo -N -l','DOWN');
   await cmd('scp /etc/munge/munge.key node002:~/munge.key');
   await cmd('ssh node002');
   await cmd('sudo cp ~/munge.key /etc/munge/munge.key && sudo chown munge:munge /etc/munge/munge.key && sudo chmod 400 /etc/munge/munge.key');
   await cmd('sudo systemctl restart munge && sudo systemctl restart slurmd');await cmd('exit');
   await cmd('sinfo -N -l','IDLE');await cmd('srun -N2 -n2 hostname','node002');
   await cmd('sudo scontrol update NodeName=node002 State=DRAIN Reason=maintenance');await cmd('sinfo','DRAIN');
   await cmd('sudo scontrol update NodeName=node002 State=RESUME');await cmd('sinfo','IDLE');
   await cmd('sbatch hpl.sh','Submitted');await cmd('sbatch hpcg.sh','Submitted');
   await snap('deployed-terminal');
   await click('view:slurm','sched:queue');await snap('deployed-queue');
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem('clusterlab.sandbox.v1.3')).scores?.length>=2,null,{timeout:50000});
   let result=await state();assert.ok(result.slurm.jobs.every(j=>j.status==='COMPLETED'));
   await click('view:console');await cmd('cat slurm-1002.out','Estimated throughput');
   await cmd('cat slurm-1003.out','HPCG');
   await cmd('sbatch --wrap="srun hostname" -N2 -n2','Submitted');
   await cmd('sudo ip link set dev eno4 down');
   result=await state();assert.equal(result.slurm.jobs[0].status,'FAILED');
   await cmd('sudo ip link set dev eno4 up');await cmd('sinfo','IDLE');
   console.log('PASS CLI setup, key mismatch, drain, queue, both benchmarks, link failure');
 }catch(e){await snap('offcli-fail');throw e}
},1512,940).catch(e=>{console.error(e.stack);process.exitCode=1})

