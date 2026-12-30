'use strict';
// End-to-end suite for the static page. No guest VM, host networking or
// backend service is needed. Requires Playwright and a local Chrome/Edge.
const {spawnSync}=require('node:child_process');
const path=require('node:path');
let failed=false;
for(const spec of [['flows','fresh'],['flows','advanced'],['flows','phone'],['terminal'],['cli-deploy'],['results']]){
  const [name,...args]=spec;
  let r=spawnSync(process.execPath,[path.join(__dirname,name+'.cjs'),...args],{windowsHide:true,encoding:'utf8',timeout:170000});
  if(r.error||r.status!==0){failed=true;console.error('FAIL',spec.join(' '),r.error||'',r.stdout.slice(-360),r.stderr.slice(-1250))}
  else console.log('PASS',spec.join(' '));
}
if(failed)process.exitCode=1;

