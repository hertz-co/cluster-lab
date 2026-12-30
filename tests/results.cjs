'use strict';
const {browserMain}=require('./preview.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const hpl=`T/V                N    NB     P     Q               Time                 Gflops
--------------------------------------------------------------------------------
WR11C2R4         512    64     1     1               3.22             2.7780e-02
||Ax-b||_oo/(eps*(||A||_oo*||x||_oo+||b||_oo)*N)=    0.00158 ...... PASSED
WR11C2R4         576    64     1     3               1.50             7.2000e-02
  residual = 25.890 ... FAILED
`;
const cg=`HPCG-Benchmark
Machine Summary::Distributed Processes=3
Machine Summary::Threads per processes=1
Local Domain Dimensions::nx=16
Local Domain Dimensions::ny=16
Local Domain Dimensions::nz=16
Final Summary::HPCG result is VALID with a GFLOP/s rating of=0.0945826
Final Summary::Results are valid but execution time (sec) is=1.4046
Final Summary::Official results execution time (sec) must be at least=1800
`;
browserMain(async({page:p,snap,url})=>{
 const click=async(...keys)=>{for(const k of keys)await p.locator((await p.locator('#overlay .dialog').count()?'#overlay ':'')+'[data-act="'+k+'"]:visible').first().click()};
 const storage=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('clusterlab.sandbox.v1.3')));
 const download=async name=>{
   const [f]=await Promise.all([p.waitForEvent('download'),click(name)]);
   return fs.readFileSync(await f.path(),'utf8');
 };
 try{
   await p.goto(url);await click('view:tune','measureIn');
   await p.fill('#measureLog','This should not be read <b>GH</b>');
   assert.equal(await p.locator('[data-act=saveMeasured]').isDisabled(),true);
   await p.fill('#measureLog',hpl+'never-serialize-this-log');
   await click('saveMeasured');
   let s=await storage();assert.equal(s.measurements.length,2);
   assert.ok(!JSON.stringify(s).includes('never-serialize'));
   assert.equal(s.measurements[0].check,'FAILED');assert.equal(s.measurements[1].check,'PASSED');
   assert.equal(s.measurements[0].ranks,3);
   await click('measureIn');
   await p.setInputFiles('#measureFile',{name:'HPCG-Benchmark-3.1.txt',mimeType:'text/plain',buffer:Buffer.from(cg)});
   await p.locator('#logPreview .logTable').waitFor();
   assert.match(await p.locator('#logPreview').innerText(),/短测/);
   await snap('measured');
   await click('saveMeasured');await p.reload();await click('view:tune','measureIn');
   s=await storage();assert.equal(s.measurements.length,3);assert.equal(s.measurements[0].score,.0945826);
   assert.equal(s.measurements[0].x,16);assert.equal(s.measurements[0].seconds,1.4046);assert.equal(s.scores?.length||0,0);
   const csv=await download('measuredCsv');assert.match(csv,/HPCG/);assert.match(csv,/0.0945826/);
   await click('close','more');const md=await download('report');assert.match(md,/手动导入的实测记录/);assert.match(md,/0.0945826/);
   await click('close','manual','manual:refs','oss');assert.match(await p.locator('.cmdInventory').innerText(),/just-bash/);
   await click('manual:refs','close','vmMode:real','notebook:real','bookPage:ssh');
   assert.match(await p.locator('.notebook').innerText(),/MPI_Allreduce/);
   await click('bookPage:perf');assert.match(await p.locator('.notebook').textContent(),/ComputeResidual\.cpp/);
   assert.ok(!(await p.locator('.notebook').textContent()).includes('undefined'));
   console.log('PASS log parsing, calibration states, storage isolation, CSV, Markdown and runbook integrity');
 }catch(e){await snap('measured-failure');throw e}
},1472,940).catch(e=>{console.error(e.stack);process.exitCode=1});

