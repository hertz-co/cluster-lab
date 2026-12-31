let meshCache,renderCache,modelWatcher,drawFrame=0,settleTimer=0,panGesture=null;
function setCamera(mode,refresh=true){
  const preset=({inside:[38,33],top:[0,89.95],front:[0,0],rear:[180,0]})[mode]||[38,33];
  Object.assign(ui,{camera:mode,yaw:preset[0],pitch:preset[1],zoom:1,panX:0,panY:0});
  if(mode==='front'||mode==='rear')ui.exploded=false;
  if(refresh)render();
}
function modelToolbar(){
  return `<div class="cameraBar">
  ${ib('zoom:out','minus','缩小','',ui.zoom<=.65)}<button class="zoomRead" data-act="zoom:one" title="恢复原始缩放">${Math.round(ui.zoom*100)}%</button>${ib('zoom:in','plus','放大','',ui.zoom>=3.2)}
  <i></i>${ib('home','reset','重置视角')}${ib('labels','tag',ui.labels?'隐藏标注':'显示标注',ui.labels?'pressed':'')}
  ${ib('explode','layers',ui.exploded?'合并零件':'爆炸视图',ui.exploded?'pressed':'')}
  <i></i>${ib('focus',ui.focus?'exit':'focus',ui.focus?'退出全屏工作台':'全屏工作台')}</div>`;
}
function viewportMarkup(n){
  let face=['front','rear'].includes(ui.camera);
  return `<div id="workbench" class="gridbg ${face?'flat':''}"><div class="viewTitle"><div><div class="mainLabel"><h1>${safe(n.name)}</h1>${pill('<i class="led '+(n.on?'on':n.fault?'amber':'off')+'"></i>'+statusText(n),n.on?'success':n.fault?'warn':'')}</div><p>Lenovo System x3650 M5 <span>·</span> 2U</p></div>
  <div class="viewSwitch">${act('service:'+(serviceKind(ui.part)?ui.part:'disk'),'<span>手动装拆</span>','raised fitStart','hand','手动装拆')}${tabs([['inside','内部'],['front','正面'],['rear','背面']],[ 'top','free'].includes(ui.camera)?'inside':ui.camera,'camera','raised')}${ib('camera:top','grid','垂直俯视','raised topView '+(ui.camera==='top'?'pressed':''))}</div></div>
  <div id="stage" aria-label="可旋转服务器模型。拖动旋转，按住 Shift 拖动平移，滚轮缩放。" tabindex="0">
    <canvas id="shadow"></canvas><canvas id="model" aria-label="2U 服务器，点选零件查看和拆装"></canvas><div id="callouts"></div><div id="hoverTip"></div>
  </div>
  ${face?faceShortcuts(n):''}
  <div class="modelBottom"><div id="axis"></div>${modelToolbar()}<div class="partListBtn">${act('allparts',face?'接口清单':'部件清单','subtle','list')}</div></div>
  <div class="modelHint">${icon('mouse',14)}拖动旋转<span>·</span>滚轮缩放<span>·</span>点选部件</div>
  </div>`;
}
function axisMarkup(b){
  const vec=[['X','#e06553',0],['Y','#12a178',1],['Z','#467eef',2]].sort((q,r)=>b.z[q[2]]-b.z[r[2]]);
  return `<svg width="78" height="74" viewBox="0 0 78 74" aria-hidden="true">${vec.map(([t,c,i])=>{
    let x=b.x[i],y=b.y[i];if(Math.hypot(x,y)<.2)return '';
    return `<path d="M38 38 l${x*23} ${y*23}" stroke-width="1.7" stroke="${c}"/><circle cx="${38+x*23}" cy="${38+y*23}" r="2.6" fill="${c}"/><text x="${38+x*34}" y="${42+y*34}" fill="${c}" text-anchor="middle" font-size="11.5" font-weight="600">${t}</text>`;
  }).join('')}<circle cx="38" cy="38" r="3.5" fill="#fff" stroke="#7b8aa3" stroke-width="1.5"/></svg>`;
}
function labelsFor(n,cam,w,h,model){
  if(!ui.labels||ui.zoom>1.5||w<310||h<160)return '';
  let labels=[],caption=[];
  let flat=ui.camera==='rear'||ui.camera==='front';
  if(ui.camera==='rear'){
    labels=[['ac2','交流电源',.11,.12],['fiber','SFP+ 光口',.51,.12],['eno4','eno4',.55,.88],['mouse','USB',.74,.88],['vga','VGA',.79,.12],['imm','IMM2',.92,.88]];
  }else if(ui.camera==='front'){
    labels=[['disk1','SAS 01',.1,.12],['disk4','SAS 04',.3,.88],['power','电源键',.88,.12],['usb','USB',.9,.88],['vgaF','VGA',.69,.88]];
  }else if(n.cover&&!ui.xray){
    labels=[['cover','机箱上盖',.23,.21],['power','电源按钮',.77,.8],['disk1','硬盘托架',.16,.84]];
  }else if(ui.camera==='top'){
    labels=[['raid','RAID 卡',.13,.2],['psu1','电源模块',.88,.15],['fan1','风扇组',.13,.67],['sink2','CPU 2',.88,.44],['disk2','SAS 硬盘',.13,.90],['ram24','内存槽',.86,.67]];
  }else{
    labels=[['raid','RAID 控制器',.22,.155],['fan2','散热风扇',.105,.376],['disk2','SAS 硬盘',.17,.835],['psu2','冗余电源',.822,.135],['ram21','内存插槽',.89,.65],['sink2','CPU 散热器',.765,.844]];
    if(ui.exploded)labels=[['raid','RAID 卡',.19,.22],['cpu1','CPU 1',.115,.41],['disk2','SAS 硬盘',.135,.88],['psu2','电源模块',.83,.18],['sink2','散热器',.86,.48],['fan6','风扇模组',.80,.83]];
    if(ui.camera==='free'){
      const targets=labels.map(([key,t])=>({key,t,pt:model.anchors[key]?cam.p(...model.anchors[key]):null})).filter(a=>a.pt).sort((a,b)=>a.pt[0]-b.pt[0]);
      const assign=(v,x)=>v.sort((a,b)=>a.pt[1]-b.pt[1]).map((r,i)=>[r.key,r.t,x,[.14,.48,.85][i]]);
      labels=[...assign(targets.slice(0,3),.105),...assign(targets.slice(3),.895)];
    }
  }
  const selectedType=serviceKind(ui.part);
  if(selectedType&&model.anchors[ui.part]&&(!flat||ui.camera==='front'&&selectedType==='disk')){
    let index=labels.findIndex(([key])=>key===ui.part);
    if(index<0)index=labels.findIndex(([key])=>serviceKind(key)===selectedType);
    if(index>=0){
      const [, ,x,y]=labels[index],title=partInfo(n,ui.part).title;
      labels[index]=[ui.part,title,x,y];
    }
  }
  let paths='';
  const compact=w<535||h<290;
  for(const [key,text,fx,fy] of labels){
    if(!model.anchors[key])continue;
    if(compact&&key!==ui.part&&(!flat&&['fan2','ram21','fan6','cpu1'].includes(key)||flat&&['mouse','vga','disk4','vgaF'].includes(key)))continue;
    const [x,y]=cam.p(...model.anchors[key]);
    if(x<1||y<1||x>w||y>h)continue;
    let lx=bound(w*fx,compact?48:59,w-(compact?48:59)),ly=bound(h*fy,17,h-17);
    let corner=lx<x?lx+Math.min(60,(x-lx)*.48):lx-Math.min(60,(lx-x)*.48);
    if(flat)corner=lx;
    const selected=ui.part===key;
    const ink=selected?'#1559fa':'#6383bc';
    paths+=`<path d="M${lx} ${ly} H${corner} L${x} ${y}" stroke="white" stroke-opacity=".77" stroke-width="2.4" fill="none"/><path d="M${lx} ${ly} H${corner} L${x} ${y}" stroke="${ink}" stroke-width="1.1" fill="none"/>
    <circle cx="${x}" cy="${y}" r="6.5" fill="#216eff" opacity=".18"/><circle cx="${x}" cy="${y}" r="3.9" fill="#246eff" stroke="white" stroke-width="1.55"/>`;
    caption.push(`<button class="callout ${selected?'selected':''}" style="left:${lx}px;top:${ly}px" data-act="part:${key}">${text}</button>`);
  }
  return `<svg width="100%" height="100%">${paths}</svg>`+caption.join('');
}
function paintModel(quick=false){
  let stage=$('#stage');if(!stage||!meshCache)return;
  const n=current(),model=meshCache.model,canvas=$('#model'),shadow=$('#shadow'),w=stage.clientWidth,h=stage.clientHeight;
  if(w<10||h<10)return;
  const viewKey=[meshCache.key,w,h,ui.yaw,ui.pitch,ui.zoom,ui.panX,ui.panY,ui.part,ui.exploded].join('|');
  if(quick==='mount')quick=renderCache?.key!==viewKey;
  const sharp=quick?Math.min(1,720/w):Math.min(2.4,Math.max(1.05,Math.sqrt(2350000/(w*h))));
  const flat=ui.camera==='front'||ui.camera==='rear';
  const cam=projection(w,h,ui.yaw,ui.pitch,ui.zoom,ui.panX,ui.panY,flat,ui.exploded);
  const key=viewKey;
  const WW=Math.round(w*sharp),HH=Math.round(h*sharp);
  if(canvas.width!==WW||canvas.height!==HH){canvas.width=WW;canvas.height=HH}
  const surface=canvas.getContext('2d');
  if(renderCache?.key===key&&!quick){
    surface.clearRect(0,0,WW,HH);surface.drawImage(renderCache.cache,0,0);
    canvas.pickMap=renderCache;
  }else{
    const fullCam=projection(WW,HH,ui.yaw,ui.pitch,ui.zoom,ui.panX*sharp,ui.panY*sharp,flat,ui.exploded);
    const hit=drawAssembly(surface,model,fullCam,WW,HH,quick,model.map.get(ui.part)??-1);
    canvas.pickMap=hit;
    if(!quick){
      let cache=document.createElement('canvas');cache.width=WW;cache.height=HH;cache.getContext('2d').drawImage(canvas,0,0);
      renderCache={key,cache,...hit};
    }
  }
  if(shadow.width!==w||shadow.height!==h){shadow.width=w;shadow.height=h}
  const ctx=shadow.getContext('2d');ctx.clearRect(0,0,w,h);
  const poly=[[0,-8],[450,-8],[450,649],[0,649]].map(([x,y])=>cam.p(x,y,0));
  if(flat){
    ctx.fillStyle='#20365533';ctx.filter='blur(8px)';ctx.fillRect(w*.5+ui.panX-221*cam.k,Math.min(h-12,h*.5+ui.panY+42*cam.k),442*cam.k,12);
  }else{
    for(const [blur,offset,color] of [[16,12,'#26354d3b'],[5,5,'#0e1e363b']]){
      ctx.filter=quick?'none':'blur('+blur+'px)';ctx.beginPath();ctx.fillStyle=color;
      for(let [x,y] of poly)ctx.lineTo(x+offset*.45,y+offset);
      ctx.closePath();ctx.fill();
    }
  }
  $('#axis').innerHTML=axisMarkup(cam.a);
  $('#callouts').innerHTML=quick&&panGesture?'':labelsFor(n,cam,w,h,model);
  $('.zoomRead').textContent=Math.round(ui.zoom*100)+'%';
  $('[data-act="zoom:out"]').disabled=ui.zoom<=.65;$('[data-act="zoom:in"]').disabled=ui.zoom>=3.2;
}
function queueModel(quick=true){
  cancelAnimationFrame(drawFrame);clearTimeout(settleTimer);
  drawFrame=requestAnimationFrame(()=>paintModel(quick));
  if(quick)settleTimer=setTimeout(()=>paintModel(false),160);
}
function hitAt(e){
  const el=$('#model');if(!el?.pickMap)return '';
  const rc=el.getBoundingClientRect(),{width,height,ids,names}=el.pickMap;
  if(!rc.width||!rc.height||e.clientX<rc.left||e.clientY<rc.top||e.clientX>=rc.right||e.clientY>=rc.bottom)return '';
  const x=Math.floor((e.clientX-rc.left)*width/rc.width),y=Math.floor((e.clientY-rc.top)*height/rc.height);
  return names[ids[y*width+x]]||'';
}
function changeZoom(amount,anchor){
  let zoom=amount===0?1:bound(Math.round((ui.zoom+amount)*100)/100,.65,3.2);
  if(!amount){ui.panX=ui.panY=0}
  else if(anchor){let r=zoom/ui.zoom;ui.panX=anchor[0]*(1-r)+ui.panX*r;ui.panY=anchor[1]*(1-r)+ui.panY*r}
  ui.zoom=zoom;queueModel(true);
}
function mountModel(){
  const stage=$('#stage'),n=current();
  if(!stage)return;
  clearTimeout(settleTimer);cancelAnimationFrame(drawFrame);
  let cover=n.cover&&!ui.xray,exp=ui.exploded&&!cover;
  let key=JSON.stringify([n.id,n.parts,cover,n.fault,n.on,n.locate,n.ac,n.wires,n.sfp,n.display,n.mouse,n.keyboard,n.usb,n.serial,exp]);
  if(key!==meshCache?.key)meshCache={key,model:makeMachine({...n,cover},exp)};
  modelWatcher?.disconnect();panGesture=null;
  paintModel('mount');
  modelWatcher=new ResizeObserver(()=>queueModel(false));modelWatcher.observe(stage);
  stage.addEventListener('pointerdown',e=>{
    if(panGesture||!e.isPrimary||e.target.closest('button')||e.button===2)return;
    e.preventDefault();stage.setPointerCapture(e.pointerId);
    panGesture={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:ui.yaw,pitch:ui.pitch,px:ui.panX,py:ui.panY,key:hitAt(e),pan:e.button===1||e.shiftKey,moved:false};
    $('#hoverTip').style.display='none';
  });
  stage.addEventListener('pointermove',e=>{
    const p=panGesture;
    if(p&&p.id===e.pointerId){
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      if(Math.hypot(dx,dy)<4&&!p.moved)return;
      p.moved=true;stage.classList.add('moving');
      if(p.pan){
        ui.panX=bound(p.px+dx,-stage.clientWidth*ui.zoom*.55,stage.clientWidth*ui.zoom*.55);
        ui.panY=bound(p.py+dy,-stage.clientHeight*ui.zoom*.55,stage.clientHeight*ui.zoom*.55);
      }else{
        ui.yaw=p.yaw-dx*.38;ui.pitch=bound(p.pitch+dy*.34,0,89.95);ui.camera='free';
      }
      queueModel(true);return;
    }
    if(e.pointerType==='touch')return;
    const id=hitAt(e),tip=$('#hoverTip');
    const rc=stage.getBoundingClientRect();
    tip.style.display=id&&id!=='case'&&!e.target.closest('button')?'block':'none';
    if(id){
      tip.textContent=partInfo(n,id).title;
      tip.style.left=bound(e.clientX-rc.left+14,5,Math.max(5,rc.width-tip.offsetWidth-8))+'px';
      tip.style.top=bound(e.clientY-rc.top-37,3,rc.height-37)+'px';
    }
  });
  stage.addEventListener('pointerleave',()=>{if($('#hoverTip'))$('#hoverTip').style.display='none'});
  stage.addEventListener('pointerup',e=>{
    let p=panGesture;if(!p||p.id!==e.pointerId)return;panGesture=null;stage.classList.remove('moving');
    if(!p.moved){if(p.key)showPart(p.key);else if(ui.part){ui.part='';render()}}
    else if($('#workbench').classList.contains('flat')&&ui.camera==='free')render();
    else queueModel(false);
  });
  const abortDrag=e=>{
    if(panGesture?.id!==e.pointerId)return;
    panGesture=null;stage.classList.remove('moving');queueModel(false);
  };
  stage.addEventListener('pointercancel',abortDrag);
  stage.addEventListener('lostpointercapture',abortDrag);
  stage.addEventListener('wheel',e=>{
    e.preventDefault();let rc=stage.getBoundingClientRect();
    changeZoom(e.deltaY>0?-.13:.13,[e.clientX-rc.left-rc.width/2,e.clientY-rc.top-rc.height/2]);
  },{passive:false});
  stage.addEventListener('keydown',e=>{
    if(e.target!==stage)return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      ui.camera='free';ui.yaw+=e.key==='ArrowLeft'?-10:e.key==='ArrowRight'?10:0;
      ui.pitch=bound(ui.pitch+(e.key==='ArrowUp'?7:e.key==='ArrowDown'?-7:0),0,89.95);e.preventDefault();queueModel();
    }
    if(e.key==='+'||e.key==='-')changeZoom(e.key==='+'?.15:-.15);
    if(e.key==='Home')setCamera('inside');
  });
}
