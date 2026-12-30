// Short mouse-only hardware check. No VM or network is involved.
const {browserMain}=require('./preview.cjs');
const assert=require('node:assert/strict');
browserMain(async({page:p,url,snap})=>{
  const $=s=>p.locator(s).first(),click=s=>$(s).click();
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('clusterlab.sandbox.v1.3')).nodes[0].parts);
  const hot=name=>click('[data-touch="'+name+'"]');
  const tag=async name=>{
    await $('[data-touch="'+name+'"]').waitFor({state:'visible'});
    const circle=p.locator('#fitArrows circle').first();
    const r=await circle.boundingBox();
    return [r.x+r.width/2,r.y+r.height/2];
  };
  const drag=async(x,y,dx,dy)=>{
    await p.mouse.move(x,y);await p.mouse.down();
    await p.mouse.move(x+dx,y+dy,{steps:6});await p.mouse.up();
  };
  const track=async(f,t)=>{
    const b=await $('#fitRange').boundingBox(),width=b.width-20;
    await drag(b.x+10+width*f,b.y+b.height/2,(t-f)*width,0);
  };
  await p.goto(url);
  await p.emulateMedia({reducedMotion:'reduce'});
  await click('.fitStart');
  assert.equal(await $('.fitSlot.chosen').getAttribute('data-slot'),'disk5');
  assert.ok(await $('#fitRange').isDisabled());
  await click('#fitNext');
  await snap('drive-ready');
  const release=await tag('release');await p.mouse.click(...release);
  await tag('stroke');await track(0,.48);
  assert.ok(Math.abs(+(await $('#fitRange').inputValue())-48)<=2);
  assert.equal((await saved()).disk5,false);
  await snap('drive-insertion');
  await track(.48,1);await hot('lock');
  await $('.fitDone').waitFor();assert.equal((await saved()).disk5,true);
  await click('[data-kind=ram]');
  await hot('right');assert.ok(await $('#fitRange').isDisabled());await hot('left');
  await snap('dimm-align');
  await hot('align');await tag('stroke');
  const b=await $('#fitCanvas').boundingBox();
  await drag(b.x+b.width*.49,b.y+b.height*.23,0,b.height*.65);
  await hot('lock');await $('.fitDone').waitFor();
  assert.equal((await saved()).ram2,true);
  await click('#fitNext');await hot('left');await hot('right');await tag('stroke');await track(1,0);
  await $('.fitDone').waitFor();assert.equal((await saved()).ram2,false);
  await click('[data-kind=fan]');await hot('left');await hot('right');await tag('stroke');
  await click('[data-kind=psu]');await hot('release');await tag('stroke');
  await click('[data-kind=disk]');await hot('release');await tag('stroke');
  const handle=await $('[data-touch=stroke]').boundingBox();
  await drag(handle.x+handle.width/2,handle.y+handle.height/2,85,-12);
  const t=+(await $('#fitRange').inputValue());assert.ok(t>10&&t<90);
  await p.keyboard.press('Escape');assert.equal((await saved()).disk6,false);
  await p.setViewportSize({width:390,height:844});
  await click('.fitStart');await click('[data-kind=ram]');
  await snap('dimm-mobile');
  assert.ok(await $('.fitWorkshop .dialogBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  console.log('OK  •  Mouse clicks, slider, DIMM drag, latch interlock, remove, fan / PSU release, partial cancel');
},1440,900).catch(e=>{console.error(e.stack);process.exitCode=1});

