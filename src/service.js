// Main assembly and section view share the same node and undo history. During
// a stroke only this local pose changes. A completed stroke + lock commits once.
const serviceTypes={
  disk:{name:'SAS 硬盘',icon:'drive',count:8,place:'前置盘位',part:'硬盘托架'},
  ram:{name:'内存条',icon:'cpu',count:24,place:'内存插槽',part:'内存条'},
  fan:{name:'风扇模组',icon:'air',count:6,place:'风扇位置',part:'风扇模组'},
  psu:{name:'电源模块',icon:'power',count:2,place:'电源仓位',part:'电源模块'}
};
function serviceKind(key){
  const k=String(key||'').replace(/\d+$/,'');
  return Object.hasOwn(serviceTypes,k)?k:'';
}
function serviceTarget(n,key){
  const type=serviceKind(key)||'disk';
  if(partKeys.includes(key)&&serviceKind(key))return key;
  return n.removed.findLast(k=>k.startsWith(type)&&!n.parts[k])||
    range(serviceTypes[type].count).map(i=>type+i).find(k=>!n.parts[k])||type+'1';
}
function serviceSteps(kind,remove){
  const items={
    disk:[
      ['release','打开拉手','点击橙色释放钮，拉手会向外弹开。','按下释放钮'],
      ['stroke',remove?'拉出硬盘托架':'推入硬盘托架',remove?'握住拉手，沿导轨向左抽出，直到托架完全脱离。':'拖动托架向右推进，接近背板时停在导轨末端。',remove?'向外抽出':'推至止点'],
      ['lock','合上拉手','点击拉手末端，让托架再向里移动一小段，扣紧前端。','压合拉手']
    ],
    ram:[
      ['clips','打开两端卡扣',remove?'依次点开左右卡扣。两端都松开后，内存条会向上抬起。':'点击插槽两端的蓝色卡扣，将它们向外打开。','打开卡扣'],
      ['align','对准防呆缺口','向右拖动内存条，使金手指缺口对准插槽内的定位键。','对准缺口'],
      ['stroke',remove?'向上取出内存':'垂直落入插槽',remove?'握住内存条两端，沿插槽向上提起。':'拖动内存条向下，保持两端水平，让金手指进入导向槽。',remove?'向上取出':'沿槽下移'],
      ['lock','两端同时压紧','点击内存条上缘，模拟双手均匀下压。两侧卡扣应同时弹回。','压紧两端']
    ],
    fan:[
      ['clips','按住两侧卡扣','点击两个橙色卡扣向内收紧。模型会帮你保持按压。','按住卡扣'],
      ['align','对准底部插头','将模组移到导向柱之间，确认插头对准底座接口。','对准底座'],
      ['stroke',remove?'向上提起风扇':'压入风扇模组',remove?'从提手向上拖动，将风扇模组从底座提出。':'向下拖动模组，插头进入底座后，两侧卡扣自动复位。',remove?'向上提起':'沿槽压入']
    ],
    psu:[
      ['release','按下锁扣','点击电源输入口旁的橙色锁扣，解除固定。','按下锁扣'],
      ['align','对准导轨','将电源模块对准仓位，上下两边要同时进入导轨。','对准导轨'],
      ['stroke',remove?'抽出电源模块':'推入电源模块',remove?'拖住金属提手向左，沿导轨水平抽出。':'向右拖动电源模块，背部接头到位后锁扣自动复位。',remove?'向外抽出':'推至锁定']
    ]
  }[kind];
  if(remove)return items.filter(([s])=>s!=='align'&&s!=='lock');
  if(kind==='psu'||kind==='fan')return items.filter(([s])=>s!=='clips'&&s!=='release');
  return items;
}
function openService(n,choice){
  const key=serviceTarget(n,choice),kind=serviceKind(key),number=+key.slice(kind.length);
  const type=serviceTypes[kind],old=!!n.parts[key],info=partInfo(n,key),vertical=kind==='ram'||kind==='fan';
  const steps=serviceSteps(kind,old),fixture=serviceFixture(kind,number,n.parts.backplane);
  const origin={t:+old,l:0,r:0,a:+(old||kind==='disk')},pose={...origin};
  let done=false,busy=false,view=0,drag=null,picture=null,anim=0,frame=0,timer=0,signalTimer=0,dead=false,active='',renderKey='';
  const ready=()=>!n.on&&!n.ac.some(Boolean)&&!n.cover&&n.esd;
  const missing=()=>!old&&kind==='disk'&&!n.parts.backplane;
  const operation=old?'拆下':'安装';
  const total=()=>({disk:disks(n)+' / 8 块硬盘',ram:dimms(n)+' 条内存 · '+memory(n)+' GB',fan:fans(n)+' / 6 组风扇',psu:(+n.parts.psu1+ +n.parts.psu2)+' / 2 个电源'})[kind];
  const stages=()=>steps.findIndex(([id])=>{
    if(id==='clips')return pose.l<1||pose.r<1;
    if(id==='align')return pose.a<1;
    if(id==='release')return pose.l<1;
    if(id==='stroke')return old?pose.t>0:pose.t<1;
    return true;
  });
  // The current operation remains reversible while the thumb is down.
  const step=()=>done?'done':missing()?'missing':!ready()?'prep':steps[stages()]?.[0]||'stroke';
  const canSlide=()=>!done&&ready()&&!missing()&&pose.a===1&&
    (kind==='disk'?pose.l===1:kind==='ram'||kind==='fan'&&old?pose.l===1&&pose.r===1:!old||pose.l===1);
  const slotButton=i=>{
    const k=kind+i,occupied=n.parts[k],name=partInfo(n,k).title;
    return `<button type="button" class="fitSlot ${occupied?'filled':''} ${number===i?'chosen':''}" data-slot="${k}" aria-pressed="${number===i}" aria-label="${name} · ${occupied?'已安装':'空槽'}" title="${name} · ${occupied?'已安装':'空槽'}"><i></i>${pad(i)}</button>`;
  };
  const placeMap=()=>kind==='ram'?[0,1].map(cpu=>`<div class="fitBank"><small>CPU ${cpu+1}</small><div>${range(12,cpu*12+1).map(slotButton).join('')}</div></div>`).join(''):range(type.count).map(slotButton).join('');
  const tabs=Object.entries(serviceTypes).map(([k,t])=>`<button type="button" data-kind="${k}" aria-pressed="${k===kind}" class="btn ${k===kind?'active':''}">${icon(t.icon,17)}${t.name}</button>`).join('');
  const title=`<span class="fitTitle">${icon('hand',21)}手动装拆<span>${safe(n.name)}</span></span>`;
  const body=`<div class="fitTop"><div class="segments fitTabs">${tabs}</div><div id="fitSafety"></div></div>
    <div class="fitLayout"><div class="fitView">
      <div class="fitGraphic gridbg">
        <div class="fitCaption"><div><h3>${info.title}</h3><span>${info.spec}</span></div>
          <button class="btn" id="fitView" type="button">${icon('rotate',16)}<span>${vertical?'正视':'侧视'}</span></button>
        </div>
        <div class="fitScene">
          <canvas id="fitCanvas" role="img" aria-label="${info.title}装拆特写。可拖动部件或使用下方行程滑块。"></canvas>
          <svg id="fitArrows" width="100%" height="100%" aria-hidden="true"></svg>
          <div id="fitTags"></div>
        </div>
        <div class="fitSub"><span id="fitPointer"></span><span>${vertical?'插槽':'导轨'}剖视</span></div>
      </div>
      <div class="fitTravel">
        <label for="fitRange">${icon('sliders',17)}插入行程</label>
        <div class="fitSlide"><input type="range" min="0" max="100" step="1" id="fitRange" value="${old?100:0}" aria-label="插入行程" aria-describedby="fitHint">
          <div><span>完全取出</span><span>${kind==='disk'?'推至止点':kind==='ram'?'落入插槽':'完全插入'}</span></div>
        </div>
        <output for="fitRange" id="fitPct"></output>
      </div>
    </div><aside class="fitActions">
      <div class="fitSlots"><div class="fitSlotHead"><h3>${type.place}</h3><div class="fitLegend"><span><i></i>已装</span><span><i></i>空槽</span></div></div>
        <div id="fitMap" class="fitMap ${kind}">${placeMap()}</div>
      </div>
      <div id="fitPlan"></div>
      <div class="fitActionTail">
        <div id="fitHint" role="status" aria-live="polite"></div>
        <button type="button" class="btn primary wide" id="fitNext" aria-describedby="fitHint"></button>
      </div>
    </aside></div>`;
  const foot=`<div id="fitResult"></div><button type="button" class="btn" id="fitReset">${icon('reset',16)}复位</button>${act('close','退出装拆','fitClose')}`;
  dialog(title,body,foot,'fitWorkshop');
  const root=$('.fitWorkshop'),find=s=>$(s,root),scene=find('.fitScene'),canvas=find('#fitCanvas'),rangeEl=find('#fitRange'),next=find('#fitNext');
  const pressed=()=>kind==='fan'?'按住':'打开';
  const clipName=()=>pressed()+(pose.l===1?'右':'左')+'卡扣';
  const directions=()=>vertical?(old?'向上提起':'向下压入'):(old?'向左抽出':'向右推入');
  const danger=()=>old&&kind==='disk'&&n.raidMode&&number<=(n.raidMode==='10'?4:2);
  const baseHelp=()=>danger()?'这是阵列成员，拆下后需装回原盘位。':'仅影响离线机架，未完成的动作不会保存。';
  function explain(phase){
    if(phase==='prep'){
      const power=n.on||n.ac.some(Boolean);
      return [power?'请先断电、开盖并佩戴腕带。维护会中止模拟主机上的运行任务。':n.cover?'请先打开机箱上盖并佩戴接地腕带。':'机箱已断电并开盖。接触部件前，先佩戴接地腕带。',power?'进入断电维护':n.cover?'开盖并佩戴腕带':'佩戴接地腕带','wrench'];
    }
    if(phase==='missing')return ['当前机器缺少硬盘背板，安装背板后再插入托架。','查看硬盘背板','alert'];
    if(phase==='done')return [(old?'已完全取出。':'已安装并锁定。')+(kind==='ram'?'内存容量已更新，请核对 Slurm 配置。':danger()?'阵列缺盘，请装回原盘位后再启动。':'可继续选择其他位置，或返回机箱检查。'),old?'装回原位':'拆下此部件','rotate'];
    const [,,hint,verb]=steps.find(s=>s[0]===phase)||steps.at(-1);
    return [hint,phase==='clips'?clipName():verb,phase==='stroke'?'hand':'cursor'];
  }
  function refresh(){
    if(dead)return;
    const phase=busy&&active?active:step(),pct=Math.round(pose.t*100),enabled=canSlide()&&!busy;
    rangeEl.value=String(pct);rangeEl.style.setProperty('--fill',pct+'%');
    rangeEl.disabled=!enabled;
    rangeEl.setAttribute('aria-valuetext','插入行程 '+pct+'%');
    find('#fitPct').value=pct+'%';
    find('.fitTravel').classList.toggle('available',enabled);
    find('#fitReset').disabled=busy||done||!!drag;
    next.disabled=busy||!!drag;
    find('#fitView').disabled=busy||!!drag;
    const sig=[phase,pose.l===1,pose.r===1,busy,!!drag,view].join(':');
    if(sig===renderKey)return;
    renderKey=sig;active=phase;
    root.classList.toggle('fitDone',done);
    const idx=done?steps.length:steps.findIndex(s=>s[0]===phase),start=phase==='prep'||phase==='missing';
    find('#fitSafety').innerHTML=ready()?icon('circlecheck',16)+'断电维护 · 腕带已接地':icon('alert',16)+(n.on||n.ac.some(Boolean)?'尚未断开电源':n.cover?'机箱尚未打开':'请先佩戴腕带');
    find('#fitSafety').className=ready()?'green':'amber';
    find('#fitView span').textContent=view?'斜视':vertical?'正视':'侧视';
    const row=(id,text,ok,on)=>`<li class="${ok?'ok':on?'now':''}"><i>${ok?icon('check',13):id}</i><span>${text}</span>${on&&phase==='clips'?'<small>'+Number(pose.l===1||pose.r===1)+' / 2</small>':''}</li>`;
    find('#fitPlan').innerHTML=`<div class="fitSlotHead"><h3>${operation}步骤</h3>${pill(done?'已完成':old?'已安装':'空槽',done?'success':'')}</div><ol>${steps.map(([id,t],i)=>row(i+1,t,i<idx&&!start,i===idx&&!start)).join('')}</ol>`;
    const [hint,verb,ico]=explain(phase);
    find('#fitHint').textContent=hint;
    next.innerHTML=icon(ico,17)+verb;
    next.classList.toggle('primary',!done);
    find('.fitClose').classList.toggle('primary',done);
    find('.fitClose').textContent=done?'完成':'退出装拆';
    find('#fitResult').innerHTML=`<b>${total()}</b><span>${done?safe(n.name)+' · '+info.title+' 已'+operation:baseHelp()}</span>`;
    find('#fitPointer').innerHTML=icon(done?'circlecheck':'mouse',15)+(done?info.title+' 已'+operation:busy?'部件移动中…':phase==='stroke'?'拖动'+type.part+directions()+'，或移动下方滑块':phase==='align'?'横向拖动部件对齐，或点击定位标记':start?'点选槽位查看装拆步骤':'点击蓝色标记或对应部件');
    find('#fitMap').innerHTML=placeMap();
    scene.classList.toggle('moving',!!drag);
    scene.classList.toggle('ready',!start&&!done&&!busy);
  }
  function flash(message){
    if(dead||busy)return;
    clearTimeout(signalTimer);
    const line=find('#fitHint');
    line.textContent=message||explain(step())[0];line.classList.add('warning');
    signalTimer=setTimeout(()=>{if(!dead){line.classList.remove('warning');line.textContent=explain(step())[0]}},2300);
  }
  function annotations(w,h){
    const {marks:m,lines}=picture,phase=active;
    const small=w<495,arrows=find('#fitArrows'),tags=find('#fitTags');
    let paths='',pins=[];
    const segment=(a,b,color='#3477e5',dashed=true,weight=1.4)=>{
      const d=`M${a[0]} ${a[1]} L${b[0]} ${b[1]}`;
      paths+=`<path d="${d}" stroke="white" opacity=".75" stroke-width="${weight+1.9}"/><path d="${d}" stroke="${color}" stroke-width="${weight}" ${dashed?'stroke-dasharray="5 4"':''}/>`;
    };
    const label=(point,title,action,side=1,up=false)=>{
      if(!point)return;
      const px=point[0],py=point[1],x=bound(px+(small?34:64)*side,small?39:55,w-(small?39:55)),y=bound(py+(up?-1:1)*(small?32:46),17,h-17);
      const color=action?'#2564ef':'#7386a2';
      segment([px,py],[x,y],color,false,1.2);
      paths+=`<circle cx="${px}" cy="${py}" r="${action?8:4}" fill="${color}" opacity=".2"/><circle cx="${px}" cy="${py}" r="${action?4:2.8}" stroke="white" stroke-width="1.5" fill="${color}"/>`;
      pins.push({x,y,title,action});
    };
    const arrow=(start,end)=>{
      let dx=end[0]-start[0],dy=end[1]-start[1],d=Math.hypot(dx,dy);if(d<18)return;
      const x=dx/d,y=dy/d;
      segment(start,end,'#2873f4',true,2.1);
      for(let s of [-1,1])segment(end,[end[0]-x*9+y*s*5,end[1]-y*9-x*s*5],'#2873f4',false,2.3);
    };
    if(!busy){
      if(done)label(old?m.grab:m.target,old?'已取出':'已就位','',1,false);
      else if(phase==='prep'||phase==='missing'){
        if(kind==='ram'){
          label(m.tip,'防呆缺口','',-1,false);label(m.right,'固定卡扣','',1,true);
        }else{
          label(m.release||m.left,kind==='disk'?'释放钮':'固定卡扣','',-1,kind==='fan');
          if(!small||!old)label(m.mate,missing()?'背板缺失':kind==='disk'?'SAS 背板':kind==='psu'?'供电接口':'底座接口','',1,false);
        }
      }else if(phase==='clips'){
        for(let id of ['left','right']){
          const left=id==='left',on=(left?pose.l:pose.r)===1;
          label(m[id],on?(kind==='ram'?'已打开':'已按住'):left?'左卡扣':'右卡扣',on?'':id,left?-1:1,kind==='fan'||old&&kind==='ram');
        }
      }else if(phase==='release'){
        label(m.release,kind==='disk'?'释放钮':'解锁','release',-1,false);
        if(!small)label(m.mate,kind==='disk'?'SAS 背板':'供电接口','',1,true);
      }else if(phase==='align'){
        const target=vadd(m.tip,vmul(picture.across,1-pose.a));
        segment(target,m.target,'#7790b0');
        arrow(m.tip,target);label(m.tip,kind==='ram'?'对准缺口':'对准接口','align',-1,kind==='fan');
        if(!small||kind==='ram')label(m.target,kind==='ram'?'定位键':'目标位置','',1,false);
      }else if(phase==='stroke'){
        const axis=picture.along,sign=old?-1:1;
        if(vertical){
          const gap=kind==='ram'?Math.abs(m.right[0]-m.left[0])*.36:Math.min(w*.22,h*.36);
          for(let d of [-1,1]){
            let x=m.grab[0]+d*gap,y=m.grab[1],length=bound(Math.abs(axis[1])*.65,28,h*.3);
            let start=[x,old?y+4:y-6],end=[x,bound(y+sign*length,9,h-10)];
            arrow(start,end);
          }
        }else{
          const a=lines[0][0],b=lines[0][1],offset=small?16:25;
          let p1=[a[0],bound(a[1]+offset,10,h-10)],p2=[b[0],bound(b[1]+offset,10,h-10)];
          arrow(old?p2:p1,old?p1:p2);
          if(!small)label(m.mate,kind==='disk'?'SAS 背板':'供电接口','',1,true);
        }
        if(!drag)label(m.handle||m.press||m.grab,directions(),'stroke',-1,true);
      }else if(phase==='lock'){
        if(kind==='ram'){
          for(let p of [m.left,m.right]){
            const x=p[0]+Math.sign(m.press[0]-p[0])*w*.104;
            arrow([x,Math.max(9,m.press[1]-55)],[x,m.press[1]-5]);
          }
          label(m.press,'压紧两端','lock',1,true);
        }else label(m.handle,'合上拉手','lock',-1,false);
      }
    }
    arrows.innerHTML=paths;
    const signature=pins.map(p=>p.action+'|'+p.title).join(',');
    if(tags.dataset.signature!==signature){
      tags.dataset.signature=signature;
      tags.innerHTML=pins.map(p=>p.action?`<button type="button" class="fitTag hot" data-touch="${p.action}">${p.title}</button>`:`<span class="fitTag">${p.title}</span>`).join('');
    }
    for(let i=0;i<pins.length;i++){tags.children[i].style.left=pins[i].x+'px';tags.children[i].style.top=pins[i].y+'px'}
  }
  function paint(quick=false){
    if(dead||!root.isConnected)return;
    const w=scene.clientWidth,h=scene.clientHeight;
    if(w<10||h<10)return;
    picture=fixture.paint(canvas,view,pose,w,h,quick);
    annotations(w,h);
  }
  function queue(quick=false){
    if(dead)return;
    refresh();clearTimeout(timer);cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>paint(quick));
    if(quick&&!busy)timer=setTimeout(()=>paint(false),145);
  }
  function animate(target,ms,after){
    if(dead||busy||drag)return;
    busy=true;const start={...pose},time=performance.now();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)ms=1;
    clearTimeout(signalTimer);find('#fitHint').classList.remove('warning');
    refresh();
    const advance=now=>{
      if(dead||!root.isConnected)return;
      const u=bound((now-time)/ms,0,1),f=u*u*(3-2*u);
      for(let [key,value] of Object.entries(target))pose[key]=start[key]+(value-start[key])*f;
      if(u<1){refresh();paint(true);anim=requestAnimationFrame(advance);return}
      Object.assign(pose,target);busy=false;
      after?.();
      if(!dead&&!busy)queue();
    };
    anim=requestAnimationFrame(advance);
  }
  function complete(){
    if(dead||done||busy||drag||!root.isConnected)return;
    if(n!==current()||!!n.parts[key]!==old||!ready()||missing())return fail('设备状态已变化，请重新选择该部件。');
    if(pose.t!==(old?0:1)||!old&&(pose.l!==0||pose.r!==0||!pose.a))return;
    // Reuse the original safety interlocks, logs, POST and Slurm invalidation.
    if(ui.view==='hardware'){
      ui.part=key;
      if(ui.camera==='rear'&&kind!=='psu'||ui.camera==='front'&&kind!=='disk')setCamera('inside',false);
    }
    if(!togglePart(n,key,{keep:true,silent:true}))return;
    done=true;queue();
  }
  function settle(){
    if(dead||done||busy||drag||!canSlide())return;
    if(old&&pose.t===0||!old&&pose.t===1&&(kind==='psu'||kind==='fan')){
      if((kind==='psu'||kind==='fan')&&(pose.l||pose.r))return animate({l:0,r:0},140,complete);
      complete();
    }
    queue();
  }
  function moveTo(value){
    if(!canSlide())return;
    const t=bound(value,0,1);
    pose.t=t;
    // Spring catches are compressed only at the mouth of the socket.
    if(!old&&(kind==='psu'||kind==='fan')){
      pose.l=bound((t-.83)/.125,0,1);pose.r=kind==='fan'?pose.l:0;
    }
    queue(true);
  }
  function perform(intent){
    if(dead||busy||drag)return;
    const phase=step();
    clearTimeout(signalTimer);find('#fitHint').classList.remove('warning');
    if(intent==='next'){
      if(phase==='prep'){
        if(n.on||n.ac.some(Boolean)||n.cover)return maintenance(n,()=>openService(n,key));
        commit('已佩戴接地腕带',()=>{n.esd=true},{keep:true,silent:true});queue();return;
      }
      if(phase==='missing'){ui.view='hardware';return showPart('backplane')}
      if(phase==='done')return openService(n,key);
      intent=phase==='clips'?(pose.l===1?'right':'left'):phase;
    }
    if(phase==='done')return;
    if(phase==='clips'&&['left','right'].includes(intent)){
      const key=intent==='left'?'l':'r';
      if(pose[key]===1)return flash('这一端已打开，请操作另一端的卡扣。');
      return animate({[key]:1},235);
    }
    if(intent!==phase)return flash();
    if(phase==='release')return animate({l:1},kind==='disk'?370:190);
    if(phase==='align')return animate({a:1},280);
    if(phase==='stroke'){
      const end=old?0:1,duration=200+Math.abs(end-pose.t)*480;
      if(!old&&(kind==='psu'||kind==='fan')&&pose.t<.82){
        return animate({t:.82},duration*.72,()=>animate({t:1,l:1,r:+(kind==='fan')},200,settle));
      }
      return animate({t:end},duration,settle);
    }
    if(phase==='lock')return animate({l:0,r:0},kind==='ram'?240:440,complete);
  }
  function touchId(e){
    if(!picture)return '';
    const rect=scene.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    const phase=step(),zones=phase==='clips'?['left','right']:phase==='release'?['release']:phase==='lock'?[kind==='ram'?'press':'handle']:phase==='align'?['tip','target']:[];
    for(let id of zones){
      const p=picture.marks[id];
      if(p&&Math.hypot(p[0]-x,p[1]-y)<(e.pointerType==='touch'?25:14))return phase==='clips'?id:phase;
    }
    const hit=picture.hit(x,y);
    if(hit==='left'||hit==='right')return phase==='stroke'?'stroke':hit;
    if(hit==='lever'||hit==='tab')return phase==='lock'?'lock':phase==='stroke'?'stroke':'release';
    if(hit==='module')return phase==='lock'&&kind==='ram'?'lock':phase==='align'?'align':'stroke';
    if(hit==='socket'&&phase==='align')return 'align';
    return '';
  }
  scene.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||busy||done||drag||!picture)return;
    const tag=e.target.closest('[data-touch]')?.dataset.touch;
    if(tag&&tag!=='stroke'&&tag!=='align')return;
    const action=tag||touchId(e);if(!action)return;
    if(step()==='prep'||step()==='missing'){flash();return}
    e.preventDefault();canvas.setPointerCapture(e.pointerId);
    const axis=action==='align'?picture.across:picture.along;
    drag={id:e.pointerId,action,tag,x:e.clientX,y:e.clientY,t:pose.t,a:pose.a,axis,moved:false};
    refresh();
  });
  function motion(e){
    if(!drag||drag.id!==e.pointerId||dead)return;
    const d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.moved&&Math.hypot(dx,dy)<3)return;
    d.moved=true;
    const [ax,ay]=d.axis;
    const amount=(dx*ax+dy*ay)/Math.max(1,ax*ax+ay*ay);
    if(d.action==='align'){
      pose.a=bound(d.a+amount,0,1);queue(true);
    }else if(d.action==='stroke'&&canSlide()){
      moveTo(d.t+amount);
    }
  }
  scene.addEventListener('pointermove',e=>{
    if(!drag){
      const id=touchId(e);
      canvas.style.cursor=busy||done||!id?'default':(id==='stroke'&&canSlide()||id==='align')?'grab':'pointer';
      return;
    }
    motion(e);
  });
  function drop(e,cancel=false){
    if(!drag||drag.id!==e.pointerId)return;
    if(!cancel)motion(e);
    const d=drag;drag=null;
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    if(cancel){pose.a=d.a;if(d.action==='stroke')moveTo(d.t);queue();return}
    if(!d.moved){
      queue();
      if(!d.tag&&d.action==='stroke'&&canSlide())return flash('按住部件'+directions()+'，也可拖动下方滑块。');
      return perform(d.action);
    }
    if(d.action==='align'){
      if(pose.a>=.76)return animate({a:1},115);
      return animate({a:0},175,()=>flash('尚未对齐。请向右拖动到定位标记。'));
    }
    if(d.action==='stroke'&&canSlide()){
      if(pose.t>.97&&pose.t<1)moveTo(1);
      if(pose.t<.03&&pose.t>0)moveTo(0);
      settle();
    }else flash();
    queue();
  }
  scene.addEventListener('pointerup',e=>drop(e));
  for(const id of ['pointercancel','lostpointercapture'])scene.addEventListener(id,e=>drop(e,true));
  rangeEl.addEventListener('input',()=>{if(!busy&&!drag)moveTo(+rangeEl.value/100)});
  rangeEl.addEventListener('change',settle);
  rangeEl.addEventListener('pointerup',settle);
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b||b.disabled||drag)return;
    if(b.dataset.kind&&b.dataset.kind!==kind)return openService(n,b.dataset.kind);
    if(b.dataset.slot&&b.dataset.slot!==key)return openService(n,b.dataset.slot);
    if(b.id==='fitReset')return animate(origin,260);
    if(b.id==='fitView'){view=1-view;queue();return}
    if(b.id==='fitNext')return perform('next');
    if(b.dataset.touch)return perform(b.dataset.touch);
  });
  const observer=new ResizeObserver(()=>queue(false));
  root.dispose=()=>{
    dead=true;observer.disconnect();clearTimeout(timer);clearTimeout(signalTimer);
    cancelAnimationFrame(anim);cancelAnimationFrame(frame);picture=null;drag=null;
  };
  observer.observe(scene);queue();
}
