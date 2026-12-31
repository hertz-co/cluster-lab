'use strict';
// Interactive first run, also usable as a read-only diagnostic without a VM.
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {createInterface}=require('node:readline/promises');
const {dir,base,hasISO,hasQemu}=require('./machine.cjs');
const root=path.resolve(__dirname,'..');
const GiB=1024**3;
const log=console.log;
function hasDisk(folder){
  const filename=path.join(folder,base);
  if(!fs.existsSync(filename))return false;
  const fd=fs.openSync(filename,'r');
  try{
    const header=Buffer.alloc(4);
    if(fs.readSync(fd,header,0,4,0)!==4||header.readUInt32BE()!==0x514649fb)
      throw Error('现有 Ubuntu 基础镜像无法识别。请从匹配的备份恢复，避免覆盖依赖它的节点磁盘。');
    return true;
  }finally{fs.closeSync(fd)}
}
function inspect(folder=dir){
  const disk=hasDisk(folder);
  const dependent=!disk&&fs.existsSync(folder)&&fs.readdirSync(folder).some(name=>name.toLowerCase().endsWith('.qcow2'));
  return {qemu:hasQemu(folder),disk,usb:hasISO(folder),dependent};
}
function steps(status,withUSB=false){
  if(status.dependent)throw Error('数据目录内已有虚拟盘，但缺少配套基础镜像。请恢复原来的 UbuntuLab-data，或将项目解压到新的独立目录。');
  const jobs=[];
  if(!status.qemu)jobs.push(['QEMU 和运行库','runtime/fetch.py','qemu']);
  if(!status.disk)jobs.push(['Ubuntu 24.04 基础盘','runtime/fetch.py','ubuntu']);
  if(withUSB&&!status.usb)jobs.push(['Ubuntu Server 22.04.5 安装盘','runtime/installer.py']);
  return jobs;
}
function python(run=spawnSync){
  const probe='import sys, compression.zstd; sys.exit(sys.version_info < (3,14))';
  for(const [bin,...args] of [['py','-3.14'],['python'],['py','-3']]){
    const result=run(bin,[...args,'-B','-c',probe],{cwd:root,windowsHide:true,stdio:'ignore',timeout:8000});
    if(result.status===0)return [bin,...args];
  }
  throw Error('下载需要支持 Zstandard 的 Python 3.14。请安装后重新打开启动器。https://www.python.org/downloads/');
}
function prepare(jobs,run=spawnSync){
  if(!jobs.length)return;
  const [bin,...args]=python(run);
  for(const [i,[name,...script]] of jobs.entries()){
    log('\n['+(i+1)+'/'+jobs.length+'] '+name);
    const result=run(bin,[...args,'-B',...script],{cwd:root,stdio:'inherit',windowsHide:true});
    if(result.error||result.status!==0)
      throw Error(name+' 准备失败。请检查网络、磁盘空间和上面的提示，重新运行可继续下载。');
  }
}
async function main(args){
  const status=inspect(),check=args.includes('--check'),launch=args.includes('--launch');
  if(!fs.existsSync(path.join(root,'dist','index.html')))throw Error('找不到 dist/index.html，请完整解压项目。');
  if(launch&&status.disk&&status.qemu&&!check)return 0;
  log('\nClusterLab  ·  Ubuntu 实验室\n数据目录  '+dir);
  for(const [key,label] of [['qemu','QEMU 与固件'],['disk','Ubuntu 24.04 基础盘'],['usb','U 盘安装镜像（选配）']])
    log((status[key]?'[已就绪]  ':'[未就绪]  ')+label);
  const basic=steps(status);
  if(check){
    if(basic.length)log('请双击「启动 Ubuntu 实验室.cmd」准备缺少的文件。');
    return basic.length?2:0;
  }
  if(!basic.length&&status.usb)return 0;
  const {bavail,bsize}=fs.statfsSync(fs.existsSync(dir)?dir:path.dirname(dir));
  log('\n可用空间  '+(bavail*bsize/GiB).toFixed(1)+' GiB。请为缓存、镜像和节点磁盘增长预留空间。');
  log('只补齐缺少的组件。已下载的文件会被复用，现有节点磁盘保持不变。\n');
  log('  1   '+(basic.length?'准备预装系统（Ubuntu 24.04）':'使用当前预装系统'));
  if(!status.usb)log('  2   同时准备 U 盘装机（额外下载约 2 GB）');
  log('  0   退出');
  const io=createInterface({input:process.stdin,output:process.stdout});
  let choice;
  try{choice=(await io.question('\n请选择，直接回车退出 > ')).trim()}finally{io.close()}
  if(choice!=='1'&&(choice!=='2'||status.usb)){log('已取消，未下载文件。');return 1}
  const withUSB=choice==='2';
  prepare(steps(status,withUSB));
  if(steps(inspect(),withUSB).length)throw Error('组件仍不完整，请运行 node runtime/setup.cjs --check 查看状态。');
  log('\n环境已就绪。'+(launch?'即将打开本机网页。':'请双击「启动 Ubuntu 实验室.cmd」。'));
  return 0;
}
module.exports={inspect,steps,prepare};
if(require.main===module){
  // EOF or a closed prompt must not fall through to launching the service.
  process.exitCode=1;
  main(process.argv.slice(2)).then(code=>{process.exitCode=code}).catch(e=>{
    console.error('\n'+e.message);process.exitCode=2;
  });
}
