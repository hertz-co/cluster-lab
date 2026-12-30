'use strict';
const {browserMain}=require('./preview.cjs');
const {openLab}=require('../runtime/server.cjs');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(f=>setTimeout(f,ms));
browserMain(async({page:p,snap})=>{
 const {origin,close,rack}=await openLab({port:0,test:true});
 const click=async(...acts)=>{for(const a of acts)await p.locator('[data-act="'+a+'"]:visible').first().click()};
 const state=id=>rack.nodes.get(id);
 p.setDefaultTimeout(16000);
 const problems=[];
 p.on('response',async res=>{
   if(res.status()>=400&&res.url().endsWith('/__lab')){
     const b=res.request().postDataJSON();
     problems.push([b.op,b.events?.[0]?.k,res.status()]);
   }
 });
 try{
   await p.goto(origin+'/?ubuntu');
   await click('scenarios','loadScenario:ready','confirm','vmMode:real','select:3','view:bmc');
   await p.waitForSelector('#vmBmc');assert.ok(!(await p.locator('body').innerText()).includes('undefined'));await snap('real-bmc');
   await click('oobVM:start');
   await p.selectOption('#vmDiskType','usb');
   const ack=p.locator('#allowInstall');
   if(await ack.count()){
     await click('vmConfirm:3');
     assert.match(await p.locator('#modalError').innerText(),/核对/);
     await ack.check();
   }
   await click('vmConfirm:3');await p.waitForSelector('.videoReady #guestFrame',{timeout:42000});
   assert.equal(state(3).mode,'usb');assert.equal(state(3).media,true);
   const img=p.locator('#guestFrame');
   const menuLine=y=>{
     const d=state(3).display;
     if(d.w!==1280||d.h!==800||!d.buffer)return false;
     const index=y*(3*d.w+1)+1+700*3;
     return d.buffer[index]>90&&d.buffer[index]<210;
   };
   for(let i=0;i<180&&!menuLine(83);i++)await sleep(350);
   await snap('usb-grub-start');
   assert.ok(menuLine(83),'GRUB menu was not detected');await img.click();
   await p.keyboard.press('ArrowDown');await sleep(1450);await snap('usb-grub');
   assert.ok(menuLine(99)&&!menuLine(83),'The selected GRUB entry should move down');
   await p.keyboard.press('ArrowUp');await sleep(1200);assert.ok(menuLine(83));
   assert.ok(state(3).display.w>=640);
   const {x,y,width,height}=await img.boundingBox();
   await p.mouse.move(x+width*.22,y+height*.78);await p.mouse.click(x+width*.23,y+height*.77);await sleep(550);
   assert.ok(Math.abs(state(3).display.lastX/state(3).display.w-.23)<.02);
   assert.ok(Math.abs(state(3).display.lastY/state(3).display.h-.77)<.02);
   await click('view:wire','netTab:ip');await snap('real-ip');
   assert.equal(await p.locator('#netSource').count(),0);
   await click('view:bmc','oobVM:vga');await p.waitForSelector('.videoReady #guestFrame');
   await click('vmEject','confirm');
   for(let i=0;i<60&&state(3).media;i++)await sleep(250);
   assert.equal(state(3).media,false);
   // The isolated test system is still in firmware; no disk writes or existing OS.
   await click('vmKill','confirm');await p.waitForSelector('.vmIdle',{timeout:16000});assert.equal(rack.active().length,0);
   await click('vmStart');await p.selectOption('#vmDiskType','usb');
   assert.equal(await p.locator('#allowInstall').count(),1);
   await click('vmConfirm:3');
   assert.match(await p.locator('#modalError').innerText(),/核对/);
   await p.selectOption('#vmDiskType','installed');assert.equal(await p.locator('#allowInstall').count(),0);
   await click('close');
   assert.deepEqual(problems,[]);
   console.log('PASS real BMC dispatch, USB, VGA keys and absolute tablet, link mode, hot unplug, disk guard');
 }catch(e){await snap('usb-failed');console.error(state(3)?.error);throw e}
 finally{await p.goto('about:blank');await close()}
},1512,940).catch(e=>{console.error(e.stack);process.exitCode=1});

