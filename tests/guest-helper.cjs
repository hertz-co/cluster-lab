'use strict';
const {Rack}=require('../runtime/machine.cjs');
const sleep=ms=>new Promise(f=>setTimeout(f,ms));
const plain=s=>s.replace(/\x1b\[[0-9;?]*[a-zA-Z~]/g,'').replace(/\x1b\][^\x07]*\x07/g,'').replace(/[\r\x00]/g,'');
class LabTest{
  constructor(test='cluster'){
    this.rack=new Rack(test);this.time=Date.now();this.tag=0;
  }
  log(...a){console.log('['+Math.round((Date.now()-this.time)/1000)+'s]',...a)}
  network(count,wan=true){
    this.rack.update(Array.from({length:count},(_,i)=>({id:i+1,mg:137,fast:4})),wan);
  }
  output(id){return plain(this.rack.nodes.get(id)?.serial.toString('utf8')||'')}
  async wait(id,re,max=420){
    const end=Date.now()+max*1000;let status=Date.now();
    while(Date.now()<end){
      let g=this.rack.nodes.get(id);
      if(g.dead)throw Error('node '+id+' stopped unexpectedly: '+g.error);
      const s=this.output(id),m=s.match(re);if(m)return m;
      if(Date.now()>status+65000){status=Date.now();this.log('#'+id,s.slice(-160))}
      await sleep(450);
    }
    throw Error('Timeout #'+id+' '+re+'...'+this.output(id).slice(-650))
  }
  async boot(id){
    this.log('Booting',id);await this.rack.start(id);
    await this.wait(id,/asc@node\d+:[^\n]*\$ /);
    this.log('Login ready',id);
    await this.cmd(id,'export HISTFILE=/dev/null DEBIAN_FRONTEND=noninteractive; stty cols 220 rows 40; set +o history',40,false);
  }
  async cmd(id,input,max=140,verbose=true,allowFail=false){
    const begin='__OK'+Date.now()+'X'+(++this.tag)+'__';
    let g=this.rack.nodes.get(id),s=this.output(id).length;
    if(!g||g.dead)throw Error('Offline VM #'+id);
    this.rack.input(id,Buffer.from(input+'; rc=$?; echo __'+"''"+begin.slice(2)+'$rc\r'));
    const m=await this.wait(id,new RegExp(begin+'(\\d+)\\n'),max);
    let result=this.output(id).slice(s).split(begin)[0].trim();
    if(verbose)this.log('#'+id+' rc='+m[1],result.slice(-900));
    if(+m[1]&&!allowFail)throw Error('Guest command failed #'+id+' '+result.slice(-900));
    return {output:result,code:+m[1]};
  }
  async finish(){
    for(const g of this.rack.active())if(this.output(g.id).includes('asc@node'))this.rack.input(g.id,Buffer.from('\x03sudo poweroff\r'));
    const end=Date.now()+45000;
    while(this.rack.active().length&&Date.now()<end)await sleep(500);
    await this.rack.shutdown();this.log('Shut down');
  }
}
module.exports={LabTest,sleep};

