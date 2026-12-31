'use strict';
// Browser-only regression checks. Each launch uses a temporary, clean profile.
const {browserMain}=require('./preview.cjs');
const assert=require('node:assert/strict');
const key='clusterlab.sandbox.v1.3';

async function motion(p){
  await p.waitForFunction(()=>{const c=document.querySelector('#model');return c?.pickMap?.width>c.clientWidth});
  const result=await p.evaluate(async()=>{
    const canvas=document.querySelector('#model'),rect=canvas.getBoundingClientRect(),old=canvas.pickMap;
    async function zoom(){
      document.querySelector('[data-act="zoom:in"]').click();
      await new Promise(requestAnimationFrame);
      return canvas.pickMap;
    }
    const current=await zoom();
    const part=(map,x,y)=>map.names[map.ids[Math.floor(y*map.height/rect.height)*map.width+Math.floor(x*map.width/rect.width)]];
    // Find an edge which moved beyond the previously drawn chassis.
    let hovered=false;
    for(let y=10;y<rect.height&&!hovered;y+=4)for(let x=10;x<rect.width;x+=4){
      const now=part(current,x,y),prev=part(old,x,y);
      if(!now||now==='case'||prev&&prev!=='case')continue;
      canvas.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',clientX:x+rect.left,clientY:y+rect.top}));
      const tip=document.querySelector('#hoverTip');
      if(tip.style.display==='block'&&tip.textContent){hovered=true;break}
    }
    const again=await zoom();
    return {quick:current.width<old.width,hovered,reused:again.ids===current.ids};
  });
  assert.deepEqual(result,{quick:true,hovered:true,reused:true});
}

async function guestControls(p){
  // Intercept the companion page and requests in this browser only.
  const html=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../dist/index.html'),'utf8')
    .replace('<head>','<head><meta name="clusterlab-serial" content="fixture">');
  const frame=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=64;c.height=48;return c.toDataURL().split(',')[1];
  });
  const node={id:1,state:'running',nonce:'active',mode:'base',links:{mg:true,fast:true}};
  let networks=0;
  await p.route('**/*',route=>{
    if(route.request().method()==='GET')return route.fulfill({contentType:'text/html',body:html});
    const {op}=route.request().postDataJSON();
    if(op==='network')networks++;
    const json=op==='poll'?{nodes:[node],nonce:node.nonce,pos:0,output:'',available:true}:
      op==='screen'?{ready:true,w:64,h:48,rev:1,data:frame}:{ok:true};
    return route.fulfill({json});
  });
  const wait=async op=>{
    const req=await p.waitForRequest(r=>r.method()==='POST'&&r.postDataJSON().op===op);
    return req.postDataJSON();
  };
  await p.goto('http://127.0.0.1:47821/?ubuntu');
  const tty=p.locator('#vmTerminal textarea');
  await tty.waitFor({state:'attached'});
  const input=wait('input');
  await tty.press('a');
  const serial=await input;
  assert.equal(serial.nonce,node.nonce);assert.equal(Buffer.from(serial.data,'base64').toString(),'a');
  await p.locator('[data-act="vmView:vga"]').click();
  const screen=p.locator('.videoReady #guestFrame');
  await screen.focus();
  const press=wait('events');await p.keyboard.down('Shift');
  const event=await press;assert.equal(event.nonce,node.nonce);
  assert.equal(event.events[0].down,true);
  const release=wait('events');await screen.blur();
  assert.equal((await release).events[0].k,'release');await p.keyboard.up('Shift');
  assert.ok(networks>0);
  const before=networks;
  await p.evaluate(k=>localStorage.setItem(k,'{bad'),key);await p.reload();
  await p.locator('#vmTerminal textarea').waitFor({state:'attached'});
  assert.equal(networks,before,'a damaged rack must not overwrite guest networking');
  console.log('PASS  serial keystrokes, VGA key release and network isolation with a mock guest');
}

browserMain(async({page:p,url})=>{
  await p.emulateMedia({reducedMotion:'reduce'});
  const action=a=>p.locator('[data-act="'+a+'"]:visible').first();
  const click=async(...acts)=>{for(const a of acts)await action(a).click()};
  const raw=(suffix='')=>p.evaluate(k=>localStorage.getItem(k),key+suffix);
  const put=(suffix,v)=>p.evaluate(([k,s])=>localStorage.setItem(k,s),[key+suffix,v]);
  const line=p.locator('#cmdline'),area=p.locator('#editArea');
  await p.goto(url);
  await motion(p);
  await click('vmMode:real');
  assert.match(await p.locator('.vmSteps a').first().getAttribute('href'),/cluster-lab\/archive\/refs\/heads\/main\.zip$/);
  await click('close','scenarios','loadScenario:ready','confirm');
  // Give the second node its own local keyboard and monitor.
  const ready=JSON.parse(await raw());
  Object.assign(ready.nodes[1],{display:true,keyboard:true,mouse:true});
  await put('',JSON.stringify(ready));await p.reload();
  await click('view:console');
  await line.fill('hostname');await line.press('Enter');
  await p.locator('#cmdline:enabled').waitFor();
  await line.fill('echo first');await line.press('ArrowUp');
  assert.equal(await line.inputValue(),'hostname');
  await line.press('ArrowDown');assert.equal(await line.inputValue(),'echo first');
  await line.evaluate(el=>el.setSelectionRange(2,5));
  await click('select:2');assert.equal(await line.inputValue(),'');
  await line.fill('echo second');await click('select:1');
  assert.equal(await line.inputValue(),'echo first');
  assert.deepEqual(await line.evaluate(el=>[el.selectionStart,el.selectionEnd]),[2,5]);
  await click('select:2');assert.equal(await line.inputValue(),'echo second');
  await click('select:1');
  await line.fill('vim /tmp/draft');await line.press('Enter');await area.waitFor();
  await area.press('i');await p.keyboard.insertText('hello world\nsecond line');
  await area.press('Escape');await area.press('g');await area.press('g');
  await area.press('w');assert.equal(await area.evaluate(el=>el.selectionStart),6);
  await area.press('j');assert.equal(await area.evaluate(el=>el.selectionStart),18);
  await area.press('n');assert.ok(await area.isVisible());
  assert.equal(await area.inputValue(),'hello world\nsecond line');
  await click('edKey:quit');
  await line.fill('vim /tmp/draft');await line.press('Enter');
  assert.equal(await area.inputValue(),'');
  await click('edKey:quit');
  console.log('PASS  zoom picking, drawing buffer reuse, per-node prompts, history and Vim navigation');

  await click('more','slots','writeSlot:1','close');
  const manual=await raw('.save1');assert.equal(JSON.parse(manual).state.selected,1);
  const other=JSON.parse(await raw());other.selected=3;
  await put('',JSON.stringify(other));await click('select:2');
  assert.equal(JSON.parse(await raw()).selected,3);
  assert.equal(await p.locator('.saveProblem').innerText(),'另页已更新');
  await click('slots','readAuto','confirm');
  assert.equal((await p.locator('.saveProblem').count()),0);
  assert.equal(JSON.parse(await raw()).selected,3);

  await put('','{bad');await put('.save2','{}');await p.reload();
  assert.equal(await p.locator('.saveProblem').innerText(),'存档异常');
  await click('select:2');assert.equal(await raw(),'{bad');
  await click('slots');assert.ok(await action('readSlot:2').isDisabled());
  await click('readSlot:1','confirm');assert.equal(await raw(),'{bad');
  await click('slots','retryAuto','confirm');
  assert.equal(JSON.parse(await raw()).selected,1);
  assert.equal(await raw('.save1'),manual);
  await click('eraseSlot:2','confirm');assert.equal(await raw('.save2'),null);
  await click('close');
  await p.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(){Storage.prototype.setItem=original;throw new DOMException('Full','QuotaExceededError')};
  });
  await click('select:2');
  assert.equal(await p.locator('.saveProblem').innerText(),'空间不足');
  await click('slots','retryAuto','close');
  assert.equal(JSON.parse(await raw()).selected,2);
  assert.equal(await p.locator('.saveProblem').count(),0);
  console.log('PASS  changed and damaged saves, checkpoint restore and quota recovery');
  await guestControls(p);
}).catch(e=>{console.error(e.stack);process.exitCode=1});
