'use strict';
const {browserMain}=require('./preview.cjs');
const {openLab}=require('../runtime/server.cjs');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(f=>setTimeout(f,ms));
browserMain(async({page,snap})=>{
 const {origin,close,rack}=await openLab({port:0,test:'display'});
 const log=(...args)=>console.log(Math.floor((Date.now()-since)/1000)+'s',...args),since=Date.now();
 const raw=()=>rack.nodes.get(1)?.serial.toString('utf8').replace(/\x1b\[[0-9;?]*[a-zA-Z~]/g,'').replace(/[\r]/g,'')||'';
 const waitFor=async(re,max=60)=>{
   const until=Date.now()+max*1000;
   while(Date.now()<until){
     if(re.test(raw()))return;
     if(rack.nodes.get(1)?.dead)throw Error('VM failed '+rack.nodes.get(1).error);
     await sleep(500);
   }throw Error('Timed out waiting for '+re+'...'+raw().slice(-380))
 };
 const click=k=>page.locator('[data-act="'+k+'"]').last().click();
 const cmd=async s=>{await page.keyboard.type(s,{delay:4});await page.keyboard.press('Enter')};
 try{
   let r=await fetch(origin+'/__lab',{method:'POST',body:'{}'});assert.equal(r.status,403);
   await page.goto(origin+'/?ubuntu');await page.waitForSelector('.vmIdle');await snap('ubuntu-start');
   await click('vmStart');await page.waitForSelector('#vmDiskType');
   assert.ok(await page.locator('#vmDiskType option[value="usb"]').count());await page.selectOption('#vmDiskType','usb');
   await snap('usb-choice');await page.selectOption('#vmDiskType','base');await click('vmConfirm:1');await page.waitForSelector('.xterm',{timeout:20000});
   assert.ok(rack.active().length===1);log('Page started guest');
   await waitFor(/Linux version|Booting Linux/,80);await sleep(1800);await snap('ubuntu-boot');
   await waitFor(/asc@node001:[^\n]*\$ /,420);log('Guest login ready');
   await sleep(1200);await page.locator('.xterm-screen').click();
   await cmd("printf 'BROWSER_%s\\n' ATTACHED; id -un; ls /etc/netplan; ip -br a");
   await waitFor(/BROWSER_ATTACHED/);log(raw().slice(-540));
   await cmd("getent ahostsv4 archive.ubuntu.com | head -1; command -v nano vi vim ping; echo TEST_'OK'");
   await waitFor(/TEST_OK/);log(raw().slice(-450));
   await sleep(800);await snap('ubuntu-shell');
   await click('vmPaste');
   const big='test-'+('A123b'.repeat(280));
   await page.fill('#vmClip',"printf %s '"+big+"' | wc -c");await click('vmSend');await sleep(1500);await page.keyboard.press('Enter');
   await waitFor(/\n1405\n/);log('Pasted 1405 bytes with no loss');
   await click('view:wire');await snap('wan-active');
   await click('toggleWire:wan');await sleep(800);assert.equal(rack.wan,false);
   await click('toggleWire:wan');await sleep(900);assert.equal(rack.wan,true);
   await click('view:console');await page.waitForSelector('.xterm');await page.locator('.xterm-screen').click();
   await cmd("sudo cat /etc/netplan/50-cloud-init.yaml; echo CONFIG_'SHOWN'");
   await waitFor(/CONFIG_SHOWN/);log(raw().slice(-900));await sleep(900);await snap('ubuntu-netplan');
   await click('wideTerm');await snap('ubuntu-wide');await click('wideTerm');
   await page.locator('.xterm-screen').click();
   await cmd('sudo nano -m /etc/netplan/50-cloud-init.yaml');
   await waitFor(/GNU nano/);await sleep(1200);
   await page.keyboard.type('# Browser input confirmed',{delay:23});await page.keyboard.press('Enter');await sleep(750);
   const bounds=await page.locator('.xterm-screen').boundingBox();
   await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*(1.5/26));
   await page.mouse.click(bounds.x+bounds.width*.5,bounds.y+bounds.height*(1.5/26));
   await sleep(750);await page.keyboard.type('-mouse',{delay:30});await sleep(700);
   await snap('guest-nano');
   await page.keyboard.press('Control+o');await sleep(650);await page.keyboard.press('Enter');await sleep(900);await page.keyboard.press('Control+x');await sleep(600);
   await cmd("sudo head -n1 /etc/netplan/50-cloud-init.yaml | grep -q 'Browser input confirmed-mouse' && sudo netplan generate && echo BROWSER_'NETPLAN_OK'");
   await waitFor(/BROWSER_NETPLAN_OK/,90);log('Netplan file saved by physical click and keystrokes in guest nano');
   const yamlPath='/etc/netplan/99-lab-browser.yaml';
   await cmd('sudo install -m 600 /dev/null '+yamlPath+' && sudo nano -m '+yamlPath);await sleep(3200);
   const layer=['network:','  version: 2','  ethernets:','    enp17s0f0:','      addresses: [192.168.4.111/24]'];
   for(let line of layer){await page.keyboard.type(line,{delay:22});await page.keyboard.press('Enter')}
   await sleep(920);await snap('guest-new-address');
   await page.keyboard.press('Control+o');await sleep(790);await page.keyboard.press('Enter');await sleep(970);await page.keyboard.press('Control+x');await sleep(920);
   await cmd("sudo netplan generate && sudo netplan apply && sleep 2 && ip -br a show enp17s0f0 | grep 192.168.4.111 && echo IP_CHANGE_'OK'");
   await waitFor(/IP_CHANGE_OK/,120);log('New address from manually typed Netplan YAML is active',raw().slice(-350));
   await sleep(520);await snap('guest-applied');
   await cmd("sudo mv "+yamlPath+" /tmp/99-lab-browser.saved && sudo netplan apply && echo CONFIG_RESTORED_'OK'");
   await waitFor(/CONFIG_RESTORED_OK/,120);
   await click('vmView:vga');await page.waitForSelector('.videoReady img');
   const frame=page.locator('#guestFrame');await frame.click();
   await cmd('echo web-vga-confirm');await sleep(2300);
   await snap('ubuntu-vga');await click('wideTerm');await page.waitForSelector('.videoReady img');await snap('ubuntu-vga-wide');await click('wideTerm');
   await click('vmView:serial');await page.waitForSelector('.xterm-screen');await sleep(500);
   await page.locator('.xterm-screen').click();await cmd('sudo poweroff');log('Shutdown requested');
   for(let i=0;i<90&&rack.active().length;i++)await sleep(500);
   assert.equal(rack.active().length,0);log('PASS guest browser session')
 }catch(e){log('Failure',raw().slice(-700));await snap('guest-fail');throw e}finally{
   await page.goto('about:blank');await close();
 }
},1512,940).catch(e=>{console.error(e.message);process.exitCode=1});

