'use strict';
// Use a separate project root with tiny fixtures. Never launch QEMU or open a real disk.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {SerialHistory}=require('../runtime/serial.cjs');

function testHistory(){
  const history=new SerialHistory(11);
  assert.equal(history.read().bytes.length,0);
  let sent=Buffer.alloc(0);
  for(const chunk of ['ab','cdefghi','12345','0123456789abcdef','节点一\r\n']){
    const bytes=Buffer.from(chunk);
    history.append(bytes);sent=Buffer.concat([sent,bytes]);
    let pos=0,result=[];
    do{
      const page=history.read(pos,4);
      assert.equal(page.dropped,pos<history.offset);
      assert.ok(page.bytes.length<=4);
      result.push(page.bytes);pos=page.pos;
    }while(pos<sent.length);
    assert.deepEqual(Buffer.concat(result),sent.subarray(-11));
    assert.equal(history.read(pos).more,false);
    assert.equal(history.read(pos).bytes.length,0);
  }
}

async function check(root){
  const project=path.join(root,'lab'),runtime=path.join(project,'runtime'),data=path.join(root,'UbuntuLab-data');
  fs.mkdirSync(runtime,{recursive:true});
  fs.mkdirSync(path.join(project,'dist'));
  for(const file of ['setup','server','machine','serial','display','seed']){
    const src=file+'.cjs';
    fs.copyFileSync(path.join(__dirname,'../runtime',src),path.join(runtime,src));
  }
  fs.writeFileSync(path.join(project,'dist/index.html'),'<html><head></head></html>');
  const {inspect,steps,prepare}=require(path.join(runtime,'setup.cjs'));
  const {openLab}=require(path.join(runtime,'server.cjs'));
  const {base}=require(path.join(runtime,'machine.cjs'));
  const cli=(arg,input='')=>spawnSync(process.execPath,['runtime/setup.cjs',arg],{cwd:project,input,encoding:'utf8',timeout:4000,windowsHide:true});
  assert.equal(cli('--check').status,2);
  assert.equal(cli('--launch','0\n').status,1);
  assert.equal(fs.existsSync(data),false);
  const plan=steps(inspect(),true),commands=[];
  assert.deepEqual(plan.map(r=>r.slice(1)),[['runtime/fetch.py','qemu'],['runtime/fetch.py','ubuntu'],['runtime/installer.py']]);
  prepare(plan,(_bin,args)=>{commands.push(args);return {status:0}});
  assert.equal(commands.length,4);
  assert.ok(commands.slice(1).every(args=>args.includes('-B')));
  fs.mkdirSync(data);
  fs.writeFileSync(path.join(data,'node001.qcow2'),'fixture');
  assert.throws(()=>steps(inspect()),/基础镜像/);
  fs.writeFileSync(path.join(data,base),'bad');
  assert.throws(()=>inspect(),/无法识别/);
  fs.writeFileSync(path.join(data,base),Buffer.from([81,70,73,251]));
  const qemu=path.join(data,'qemu');
  for(const file of ['bin/qemu-system-x86_64.exe','bin/qemu-img.exe','share/qemu/bios-256k.bin','share/qemu/vgabios-stdvga.bin','share/qemu/edk2-x86_64-code.fd','share/qemu/edk2-i386-vars.fd']){
    const dest=path.join(qemu,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,'fixture');
  }
  const marker=path.join(qemu,'.preparing');
  fs.writeFileSync(marker,'');assert.equal(inspect().qemu,false);fs.unlinkSync(marker);
  assert.equal(steps(inspect()).length,0);
  assert.equal(steps(inspect(),true).length,1);
  assert.equal(cli('--launch').status,0);
  assert.equal(fs.readFileSync(path.join(data,'node001.qcow2'),'utf8'),'fixture');

  const {origin,rack,close}=await openLab({port:0,test:true});
  try{
    const html=await (await fetch(origin)).text();
    const token=html.match(/name="clusterlab-serial" content="([^"]+)"/)[1];
    const post=body=>fetch(origin+'/__lab',{method:'POST',headers:{origin,'X-Cluster-Lab':token,'Content-Type':'application/json'},body:JSON.stringify({id:1,...body})});
    const received=[],history=new SerialHistory();
    history.append(Buffer.alloc(70000,65));
    rack.nodes.set(1,{id:1,nonce:'new',state:'running',history,
      tty:{writable:true,write:b=>received.push(b.toString())},display:{input:x=>received.push(x)}});
    const first=await (await post({op:'poll',nonce:'old',pos:65536})).json();
    assert.equal(first.pos,65536);assert.equal(first.more,true);
    assert.equal(first.nodes[0].nonce,'new');
    const last=await (await post({op:'poll',nonce:first.nonce,pos:first.pos})).json();
    assert.equal(last.pos,70000);assert.equal(last.more,false);
    const events=[{k:'release'}];
    for(const payload of [{op:'input',data:'YWJj'},{op:'events',events}]){
      assert.equal((await post({...payload,nonce:'old'})).status,409);
      assert.equal((await post({...payload,nonce:'new'})).status,200);
    }
    assert.deepEqual(received,['abc',events]);
    for(const op of ['stop','eject'])assert.equal((await post({op,nonce:'old'})).status,409);
    const guest=rack.nodes.get(1);
    assert.equal(guest.state,'running');
    const sent=[],sock=new (require('node:events').EventEmitter)();
    Object.assign(sock,{writable:true,setEncoding(){},write:msg=>sent.push(JSON.parse(msg).execute)});
    guest.links={};guest.state='booting';
    rack.handleQmp(guest,sock);
    assert.equal((await post({op:'stop',nonce:'new'})).status,200);
    assert.equal(guest.state,'stopping');assert.deepEqual(sent,[]);
    sock.emit('data','{"QMP":{}}\n{"return":{}}\n');
    assert.equal(sent.at(-1),'system_powerdown');
  }finally{rack.nodes.clear();await close()}
}
async function main(){
  testHistory();
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'clusterlab-quick-'));
  try{await check(root)}
  finally{
    if(path.dirname(root)===path.resolve(os.tmpdir())&&path.basename(root).startsWith('clusterlab-quick-'))
      fs.rmSync(root,{recursive:true,force:true});
  }
  console.log('PASS  launcher, partial setup, disk protection, serial history and session boundaries');
}
main().catch(e=>{console.error(e);process.exitCode=1});
