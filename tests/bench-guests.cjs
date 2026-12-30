'use strict';
const {LabTest,sleep}=require('./guest-helper.cjs');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const code=fs.readFileSync(path.resolve(__dirname,'../src/real-bench.js'),'utf8');
const steps=vm.runInNewContext(code+'; ({hpl:tinyRun("hpl"),hpcg:tinyRun("hpcg")})',{benchFile:t=>t==='hpl'?'HPL.dat':'hpcg.dat',benchBin:t=>'x'+t});
const lab=new LabTest('cluster'),rack=lab.rack;
const run=(cmd,t=180,v=true,ok=false)=>lab.cmd(1,cmd,t,v,ok);
async function main(){
 lab.network(1,true);
 await lab.boot(1);await run('command -v gcc mpirun mpicc mpicxx; sudo cloud-init status --wait; sudo ldconfig -p | grep openblas | head -3');
 const runBlock=async(tag,script,t)=>{
   const cmd="echo "+Buffer.from('set -eu\n'+script+'\n').toString('base64')+" | base64 -d > /tmp/"+tag+".sh; bash /tmp/"+tag+".sh > /tmp/"+tag+".log 2>&1; ret=$?; tail -14 /tmp/"+tag+".log; test \"$ret\" -eq 0";
   const out=await run(cmd,t,false,true);lab.log(tag,out.code,out.output.split('\n').slice(1).join('\n'));
   return out;
 };
 for(const type of ['hpl','hpcg']){
  if(process.argv.includes('hpcg')&&type!=='hpcg')continue;
  const s=steps[type];
  if(!process.argv.includes('resume')){
   const down=process.argv.includes('local')?{code:0}:await runBlock(type+'-fetch',s.download,200);
   if(down.code){process.exitCode=1;continue}
   const compile=await runBlock(type+'-build',s.build,2200);
   if(compile.code){process.exitCode=1;continue}
  }
  const results=await runBlock(type+'-run',s.config+'\n'+s.run,600);
  if(results.code)process.exitCode=1;
  if(type==='hpcg')await run('cd ~/hpcg-3.1/build/bin; ls -1; grep -iE "(valid|gflop|result)" HPCG*.txt | tail -9',100);
 }
 lab.log('Benchmark smoke tests ended',process.exitCode||0);
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>lab.finish());

