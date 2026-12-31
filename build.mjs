// Builds a fully self-contained page. No package install or CDN is needed.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildSync} from 'esbuild';
import {Script,runInNewContext} from 'node:vm';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read = p => readFileSync('src/'+p,'utf8');
const assets = ['icons','engine','geometry','machine','viewport','hardware','fixture','service','wiring','kvm','system','scheduler','disk','netfiles','live','video','perf-model','performance','measured','shell','operations','commands','slurm-cli','editor','notebook','real-bench','storage','manual','app'];
const source = assets.map(name=>'// '+name+'\n'+read(name+'.js')).join('\n\n');
const bundle=buildSync({metafile:true,entryPoints:['src/vendor.js'],write:false,bundle:true,alias:{'node:zlib':'./src/zlib.js'},inject:['src/buffer.js'],platform:'browser',format:'iife',target:['chrome110','firefox115','safari16.4'],minify:true,globalName:'LabModules',legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}}); 
const vendor=bundle.outputFiles[0].text;
const inputs=Object.keys(bundle.metafile.inputs);
const names=new Set(inputs.map(k=>k.replaceAll('\\','/').match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
const notices=[...names].sort().map(name=>{
  const dir='node_modules/'+name+'/',meta=JSON.parse(readFileSync(dir+'package.json','utf8'));
  const files=readdirSync(dir,{withFileTypes:true}).filter(d=>d.isFile()&&/^(license|licence|notice|copyright)([. -].*)?$/i.test(d.name));
  if(!files.length)console.warn('No stand-alone notice:',name,meta.license);
  return name+' '+meta.version+' · '+meta.license+'\n'+files.map(d=>readFileSync(dir+d.name,'utf8')).join('\n');
}).join('\n\n'+('-'.repeat(64))+'\n\n');
const licenseText=notices.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

const script = `"use strict";\n(()=>{\n${vendor}\n${source}\n})();`;
new Script(script,{filename:'ClusterLab.js'});
const css=readFileSync('node_modules/@xterm/xterm/css/xterm.css','utf8')+'\n'+['style','labs','console','admin','performance','live','video','editor','notebook','service'].map(name=>read(name+'.css')).join('\n');
const html=read('page.html').replace('<noscript>',()=>'<template id="ossNotices">'+licenseText+'</template>\n<noscript>').replace('/*CSS*/',()=>css).replace('/*APPLICATION*/',()=>script.replace(/<\/script/ig,'<\\/script'));
mkdirSync('dist',{recursive:true});
// Materialize the same code blocks as standalone, UTF-8, LF-terminated lab files.
const examples=runInNewContext(read('real-bench.js')+'\n'+read('notebook.js')+`
(() => {
  const files={'slurm.conf':realSlurmFile(3),'hello.c':labMPIProgram};
  for(let i=1;i<=3;i++)files['node'+pad(i,3)+'-netplan.yaml']=exampleGuestNet({id:i});
  for(const t of ['hpl','hpcg']){
    files[benchFile(t)]=tinyBench[t].input;
    files[t+'-three.sh']=tinyBatch(t);
    const cmds=tinyRun(t);
    files[t+'-build.sh']='#!/bin/bash\\nset -euo pipefail\\n'+cmds.download+'\\n'+cmds.build;
  }
  return files;
})();`,{pad:(v,n)=>String(v).padStart(n,'0'),benchFile:k=>k==='hpl'?'HPL.dat':'hpcg.dat',benchBin:k=>'x'+k});
if(!examples['hello.c'].includes('MPI_Allreduce')||!examples['slurm.conf'].includes('001-003')||!examples['hpl-three.sh'].includes('sbcast'))throw Error('Incomplete lab files');
mkdirSync('examples',{recursive:true});
for(const [name,content] of Object.entries(examples)){
  if(!content||/undefined/.test(content))throw Error('Invalid file '+name);
  writeFileSync('examples/'+name,content.trimEnd().replaceAll('\r\n','\n')+'\n');
}
writeFileSync('dist/index.html',html);
console.log('ClusterLab  ·  dist/index.html  ·  '+(Buffer.byteLength(html)/1024).toFixed(1)+' KiB');

