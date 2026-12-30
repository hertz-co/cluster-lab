'use strict';
// A tiny read-only FAT16 NoCloud disk. All files are generated locally. No host
// identity, credentials, command lines or arbitrary paths enter this template.
const fs=require('node:fs');
const path=require('node:path');
function fat16(files, serial=123){
  const sectors=16384, disk=Buffer.alloc(sectors*512), fats=64;
  const put=(s,o)=>disk.write(s,o,'ascii'), u16=(v,o)=>disk.writeUInt16LE(v,o),u32=(v,o)=>disk.writeUInt32LE(v,o);
  disk.set([235,60,144],0);put('MSDOS5.0',3);u16(512,11);disk[13]=1;u16(1,14);disk[16]=2;
  u16(512,17);u16(sectors,19);disk[21]=248;u16(fats,22);u16(32,24);u16(64,26);
  disk[36]=128;disk[38]=41;u32(serial,39);put('CIDATA     ',43);put('FAT16   ',54);u16(0xaa55,510);
  u16(0xfff8,512);u16(0xffff,514);let root=(1+2*fats)*512;const data=root+512*32;
  put('CIDATA     ',root);disk[root+11]=8;root+=32;
  let cluster=2,cnt=0;
  for(const [name,value]of Object.entries(files)){
    const bytes=Buffer.from(value,'utf8'),short='SEED'+String(++cnt).padStart(4,'0')+'   ';
    const check=[...short].reduce((p,c)=>(((p&1)<<7)+(p>>1)+c.charCodeAt(0))&255,0);
    const many=Math.ceil(name.length/13);
    for(let part=many;part>=1;part--){
      disk[root]=part+(part===many?64:0);disk[root+11]=15;disk[root+13]=check;
      const offsets=[1,3,5,7,9,14,16,18,20,22,24,28,30];
      offsets.forEach((o,i)=>{let v=(part-1)*13+i;u16(v<name.length?name.charCodeAt(v):v===name.length?0:65535,root+o)});
      root+=32;
    }
    put(short,root);disk[root+11]=32;u16(0x5c21,root+16);u16(0x5c21,root+24);
    u16(cluster,root+26);u32(bytes.length,root+28);root+=32;
    if(data+(cluster-2)*512+bytes.length>disk.length||root>data)throw Error('Image is full');
    bytes.copy(disk,data+(cluster-2)*512);
    const count=Math.ceil(bytes.length/512);
    for(let j=0;j<count;j++,cluster++)u16(j===count-1?65535:cluster+1,512+2*cluster);
  }
  disk.copy(disk,(1+fats)*512,512,(1+fats)*512);return disk;
}
const mac=(id,key)=>'52:54:00:4c:'+(key==='mg'?'89':'04')+':'+id.toString(16).padStart(2,'0');
const nameOf=id=>'node'+String(id).padStart(3,'0');
function net(id){
  return `version: 2
ethernets:
  eno4:
    match:
      macaddress: "${mac(id,'mg')}"
    set-name: eno4
    dhcp4: false
    optional: true
    addresses: [192.168.137.${10+id}/24]
    routes:
      - to: default
        via: 192.168.137.1
    nameservers:
      addresses: [192.168.137.2]
  enp17s0f0:
    match:
      macaddress: "${mac(id,'fast')}"
    set-name: enp17s0f0
    dhcp4: false
    optional: true
    addresses: [192.168.4.${10+id}/24]
`;
}
function userData(id){
  let hosts=Array.from({length:23},(_,i)=>'192.168.137.'+(11+i)+' '+nameOf(i+1)+'\n192.168.4.'+(11+i)+' '+nameOf(i+1)+'-fast').join('\n');
  const files={
    '/etc/systemd/system/serial-getty@ttyS0.service.d/console.conf':`[Service]
ExecStart=
ExecStart=-/sbin/agetty --autologin asc --noclear %I 115200 xterm-256color`,
    '/etc/systemd/system/getty@tty1.service.d/console.conf':`[Service]
ExecStart=
ExecStart=-/sbin/agetty --autologin asc --noclear %I linux`,
    '/etc/cloud/cloud.cfg.d/99-lab-network.cfg':'network: {config: disabled}',
    '/etc/hosts':'127.0.0.1 localhost\n::1 localhost ip6-localhost ip6-loopback\n'+hosts,
    '/etc/profile.d/cluster-lab.sh':`if [ "$(tty 2>/dev/null)" = /dev/ttyS0 ]; then
    export TERM=xterm-256color
    stty cols 82 rows 26
fi`,
    '/etc/motd':`ClusterLab | Ubuntu 24.04 LTS | ${nameOf(id)}
Local VM - serial console. sudo is limited to this guest.
Network: ip -br a ; ip route ; sudo ls /etc/netplan/
Quick start: cat /opt/cluster/README
`,
    '/opt/cluster/README':`This is an isolated Ubuntu Minimal VM. Your changes persist on its own disk.
WAN: connect the gateway and the Cisco management cable in the web UI.
ip -br addr
ip route
getent hosts archive.ubuntu.com
sudo apt update
sudo apt install nano vim iputils-ping openssh-server build-essential
sudo nano /etc/netplan/50-cloud-init.yaml
sudo netplan generate
sudo netplan try
sudo apt install munge slurm-wlm openmpi-bin libopenmpi-dev libopenblas-dev
slurmd -C
See the web terminal notebook for multi-node Slurm and benchmarks.
The virtual CPU, memory and link rates differ from the rack model.
Keep credentials and private information out of this training environment.
Use sudo poweroff before closing the launcher.`,
    '/etc/apt/apt.conf.d/81-cluster-network':'Acquire::Retries "1";\nAcquire::http::Timeout "15";\nAcquire::https::Timeout "15";\nAcquire::ForceIPv4 "true";'
  };
  const write_files=Object.entries(files).map(([p,s])=>({path:p,permissions:'0644',encoding:'b64',content:Buffer.from(s+'\n').toString('base64')}));
  const out={
    hostname:nameOf(id),manage_etc_hosts:false,ssh_pwauth:false,disable_root:true,
    users:[{name:'asc',groups:'adm,sudo',shell:'/bin/bash',lock_passwd:true,sudo:'ALL=(ALL) NOPASSWD:ALL'}],
    package_update:false,package_upgrade:false,write_files,
    runcmd:[['systemctl','daemon-reload'],['systemctl','restart','--no-block','serial-getty@ttyS0.service','getty@tty1.service']]
  };
  return '#cloud-config\n'+JSON.stringify(out,null,2)+'\n';
}
function createSeed(dir,id,key='v1',stem='seed'+id){
  if(!/^[A-Za-z0-9.-]+$/.test(stem))throw Error('Invalid seed name');
  if(!Number.isInteger(id)||id<1||id>23)throw Error('Invalid guest');
  const disk=fat16({'user-data':userData(id),'meta-data':'instance-id: clusterlab-'+key+'-'+id+'\nlocal-hostname: '+nameOf(id)+'\n','network-config':net(id)},0x4c414200+id);
  fs.writeFileSync(path.join(dir,stem+'.img'),disk);
}
module.exports={mac,createSeed,nameOf,fat16,net,userData};

