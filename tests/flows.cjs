const {browserMain}=require('./preview.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const test=process.argv[2]||'fresh';
browserMain(async({page:p,url,snap,out,errors})=>{
  const a=act=>p.locator('[data-act="'+act+'"]:visible').first();
  const l=s=>p.locator(s).first();
  const click=async(...acts)=>{for(let t of acts){console.log('•',t);await a(t).click({timeout:4000})}};
  const modal=async act=>l('#overlay [data-act="'+act+'"]').click();
  const isOpen=()=>l('.dialog').isVisible();
  const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('clusterlab.sandbox.v1.3')));
  const current=async()=>{let s=await state();return s.nodes.find(n=>n.id===s.selected)};
  const assertText=async (sel,text)=>assert((await l(sel).textContent()).includes(text),sel+' does not contain '+text);
  const preset=async key=>{await click('scenarios','loadScenario:'+key);await modal('confirm')};
  const cmd=async t=>{await l('#cmdline').fill(t);await p.keyboard.press('Enter');console.log('>',t,await l('.termOut pre:last-child').textContent().then(x=>x.slice(0,60)))};
  async function install(n){
    await click('kbd:F1','makeRaid','kbd:F12');
    await snap('bootMenu');
    await click('boot:usb');
    await l('#glass [data-act="osSettings"]').click();
    await snap('installForm');
    await click('installOS');
    await assertText('#modalError','覆盖');
    await l('#eraseOK').check();
    await click('installOS');
    await p.waitForTimeout(700);await snap('installing');
    await l('#glass [data-act="firstBoot"]').waitFor({timeout:8500});
    await l('#glass [data-act="firstBoot"]').click();
    assert.equal((await current()).boot,'linux');
  }
  try{
    await p.goto(url);
    await p.waitForTimeout(820);
    console.log('Initial state',await p.title(),await l('#model').getAttribute('width'));
    if(test==='fresh'){
      await snap('main');
      assert.equal((await state()).nodes.length,3);
      await click('part:sink2','part:cpu2');await snap('cpu');await click('partBack','explode');await snap('explode');
      await click('home','camera:rear');await snap('rear');
      await click('camera:front');await snap('front');await click('camera:inside','scanHW');
      await modal('psuSetup');await snap('power');await click('savePower','usbSetup');
      await click('checkISO','writeUSB','attachUSB','startKVM','saveKvm:go');
      await snap('consoleOff');await click('startPower');await snap('post');
      await install();
      await cmd('lscpu');await snap('linux');await click('view:wire');await snap('wireBlank');
      await click('jack:1:eno4','port:dell:1');await assertText('#feedback','类型不匹配');
      await click('port:cisco:1','jack:1:fiber','port:dell:1','insertBoth','jack:1:imm','port:cisco:25');
      let n=await current();assert.equal(n.wires.imm.port,25);assert.equal(n.wires.fiber.port,1);
      await snap('patchOne');await click('netTab:ip');await snap('ip');
      await click('netExample','useSample');const text=await l('#netSource').inputValue();await l('#netSource').fill(text.replace('137.11','137.1'));await click('writeNet','netExec:generate');await assertText('#netResult','可用地址');
      await l('#netSource').fill(text);await click('writeNet','netExec:generate','netExec:apply','testLinks');await modal('initialize');await snap('init');
      await click('applyEnv');await modal('view:bmc');await snap('bmcSetup');
      await l('#bmcChanged').check();await click('bmcApply');assert.equal((await current()).bmc,true);
      await snap('bmc');await click('remotePower');await modal('confirm');assert.equal((await current()).on,false);
      await click('remotePower');assert.equal((await current()).boot,'linux');
      await click('remoteView');await cmd('ip -br addr');await snap('remote');
      await click('more','batch','batchApply');await modal('close');assert.equal((await state()).nodes[1].boot,'linux');
      await click('view:hardware','select:3','faultHelp','fixStart','partChange:raid','partChange:raid','partBack');
      assert.equal((await current()).fault,false);
      await click('scanHW');await modal('close');await click('more','batch','batchApply');await modal('close');
      assert.equal((await current()).boot,'linux');
      await click('more','benchmark','runBench');await assertText('#benchResult','双机通信通过');await snap('bench');await modal('close');
      await click('view:slurm');await snap('schedSetup');
      for(let i=0;i<5;i++){if(!await a('deploy:'+i).isVisible())await l('details.oldSetup summary').click();await click('deploy:'+i);await modal('doDeploy:'+i)}
      assert((await state()).nodes.every(n=>n.daemon));await snap('slurmNodes');
      await click('sched:queue','newJob','sendJob','newJob','sendJob');
      assert.deepEqual((await state()).slurm.jobs.map(j=>j.status),['PENDING','RUNNING']);
      await snap('queue');await click('cancelJob:1002');
      await p.waitForTimeout(7300);
      await click('result:1001');await assertText('.dialogBody','node003');await snap('jobOutput');await modal('close');
      assert.equal((await state()).slurm.jobs[1].status,'COMPLETED');
      const dl=p.waitForEvent('download');await click('report');const data=await dl;
      const report=fs.readFileSync(await data.path(),'utf8');assert(report.includes('node003'));assert(report.includes('COMPLETED'));
      await p.reload();assert.equal((await current()).os,'Ubuntu Server 22.04 LTS');
    }
    if(test==='advanced'){
      await preset('handover');await click('view:wire');await snap('handover');
      await click('netTab:switches');await snap('switch');await click('openSerial','serialCmd:show vlan');await assertText('#serialOut','VLAN 4');await modal('close');
      await click('swSelect:3');await l('#swVlan').fill('1');await click('setVlan','more','benchmark','runBench');await assertText('#benchResult','VLAN 1');await modal('close');
      await l('#swVlan').fill('4');await click('setVlan','view:console');
      await cmd('ssh asc@192.168.137.12');assert.equal((await current()).remoteId,2);
      await cmd('iperf3 -s');await cmd('exit');await cmd('iperf3 -c 192.168.4.12 -P 4');await assertText('.termOut','9.19');
      await cmd('mpirun -np 2 -H node001,node002 hostname');await snap('shellBench');
      await click('view:hardware','add');await l('#newDisk').selectOption('8');await l('#newRAM').selectOption('16');await click('addNow');
      assert.equal((await current()).id,4);await snap('added');
      await click('more','slots','writeSlot:1');await modal('close');await preset('ready');
      await click('newJob');await l('#jobType').selectOption('mpi');await click('sendJob','sched:nodes','drain:2');
      assert.equal((await state()).nodes[1].drain,true);
      await click('select:2','more','chaos');await l('#faultType').selectOption('mg');await click('injectFault');
      assert.equal((await state()).slurm.jobs[0].status,'FAILED');await snap('failure');
      await click('more','undo');assert((await current()).wires.eno4);
      await click('more','slots','readSlot:1');await modal('confirm');
      assert.equal((await state()).nodes.length,4);await click('view:wire','autoWire');await l('#allWire').check();await click('wirePlanned');
      await click('wirePg:-1');await snap('wired');
    }
    if(test==='phone'){
      for(let [view,key] of [['hardware','home'],['wire','wire'],['console','console'],['bmc','bmc'],['slurm','sched'],['tune','tune']]){
        await click('view:'+view);await snap('phone-'+key);
        console.log('overflow',view,await p.locator('#main, .midScroll, .card').evaluateAll(els=>els.map(el=>[el.className,el.clientWidth,el.scrollWidth])));
      }
      await click('view:hardware','drawer:side','scanHW');await modal('psuSetup');await click('savePower');
      await snap('phone-panel');
    }
    assert.equal(errors.length,0);console.log('PASS',test);
  }catch(e){
    console.error('failed near',await p.locator('body').innerText().then(t=>t.slice(-700)));await snap('FAIL-'+test);throw e;
  }
},test==='phone'?390:1440,test==='phone'?844:900).catch(e=>{console.error(e);process.exitCode=1});
