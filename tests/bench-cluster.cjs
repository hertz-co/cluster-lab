'use strict';
const {LabTest}=require('./guest-helper.cjs'),vm=require('node:vm'),path=require('node:path'),fs=require('node:fs');
const code=fs.readFileSync(path.resolve(__dirname,'../src/real-bench.js'),'utf8');
const steps=vm.runInNewContext(code+'; ({hpl:tinyBatch("hpl"),hpcg:tinyBatch("hpcg")})',{benchFile:t=>t==='hpl'?'HPL.dat':'hpcg.dat',benchBin:t=>'x'+t});
const assert=require('node:assert/strict');
const lab=new LabTest('cluster'),ids=[1,2,3],rack=lab.rack;
const all=(c,t=240,v=true,opt=false)=>Promise.all(ids.map(id=>lab.cmd(id,c,t,v,opt)));
const host=(c,t=180,v=true,opt=false)=>lab.cmd(1,c,t,v,opt);
async function main(){
  assert.match(steps.hpl,/\n1\n576\n1\n64\n0\n1\n1\n3\n16\.0/);
  lab.network(3,false);await Promise.all(ids.map(id=>lab.boot(id)));
  await all('sudo cloud-init status --wait; sudo systemctl restart munge; command -v sbcast');
  await host('sudo systemctl restart slurmctld && scontrol ping');
  await all('sudo systemctl restart slurmd && sleep 4');
  await host('sinfo -N -l; ls -la ~/hpl-2.3/bin/Lab/xhpl ~/hpcg-3.1/build/bin/xhpcg; srun -N3 -n3 --mpi=none hostname',225);
  for(const t of ['hpl','hpcg']){
    await host("cd ~; echo "+Buffer.from(steps[t]+'\n').toString('base64')+' | base64 -d > '+t+'-three.sh; bash -n '+t+'-three.sh',100,false);
    const out=await host('cd ~; job=$(timeout 490 sbatch --wait --parsable '+t+'-three.sh); rc=$?; echo job_id=$job status=$rc; f="'+t+'-$job.out"; head -n 5 "$f"; tail -n 22 "$f"; test $rc -eq 0',540,true,true);
    const passed=out.code===0&&ids.every(id=>out.output.includes('node00'+id))&&(t==='hpl'?out.output.includes('PASSED'):/result is VALID/.test(out.output));
    if(!passed){
      process.exitCode=1;
      lab.log(t,'FAILED',out.output.slice(-1660));
      await host('squeue; sinfo -N -l; sudo journalctl -u slurmctld -n 5 --no-pager',90,true,true);
    }else lab.log('PASS',t,'three MPI ranks on three real Ubuntu guests');
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>lab.finish());

