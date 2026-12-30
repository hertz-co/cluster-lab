'use strict';
// Verify SSH, file transport and Open MPI only between isolated test guests.
// All files, including the throwaway signing key, are confined to test disks.
const {LabTest}=require('./guest-helper.cjs');
const assert=require('node:assert/strict');
const lab=new LabTest('cluster');
const both=(command,t=240,verbose=true)=>Promise.all([1,2].map(id=>lab.cmd(id,command,t,verbose)));
const run=(i,command,t=240,verbose=true)=>lab.cmd(i,command,t,verbose);
async function pub(i,cmd){
 const result=await run(i,cmd,80,false);
 const data=result.output.match(/ssh-ed25519 [a-zA-Z0-9+/=]{56,115}/);
 if(!data)throw Error('Public key not found on test VM '+i);
 return data[0];
}
async function main(){
  lab.network(2,false);await Promise.all([lab.boot(1),lab.boot(2)]);
  await both('sudo cloud-init status --wait; sudo systemctl enable --now ssh; sudo sshd -t && command -v ssh scp mpirun; id -un; getent ahostsv4 node002-fast | head -1');
  await both('d=$(mktemp -d "$HOME/ssh-verify.XXXXXXXX"); chmod 700 "$d"; echo $d');
  const key=await pub(1,'ssh-keygen -q -t ed25519 -f "$d/lab" -N "" && cat "$d/lab.pub"');
  const peer=await pub(2,'cat /etc/ssh/ssh_host_ed25519_key.pub');
  const local=await pub(1,'cat /etc/ssh/ssh_host_ed25519_key.pub');
  assert.notEqual(peer,local,'Each VM should have a distinct server identity');
  const opts=`Host node001 node002 node001-fast node002-fast 192.168.137.11 192.168.137.12 192.168.4.11 192.168.4.12
  User asc
  BatchMode yes
  IdentitiesOnly yes
  IdentityFile $d/lab
  ConnectTimeout 30
  UserKnownHostsFile $d/hosts
  StrictHostKeyChecking yes
  HostKeyAlgorithms ssh-ed25519`;
  await both("mkdir -p ~/.ssh; chmod 700 ~/.ssh; echo '"+key+" test-only' >> ~/.ssh/authorized_keys; chmod 600 ~/.ssh/authorized_keys",60,false);
  await run(1,"echo 'node001,node001-fast,192.168.137.11,192.168.4.11 "+local+"' > \"$d/hosts\"; echo 'node002,node002-fast,192.168.137.12,192.168.4.12 "+peer+"' >> \"$d/hosts\"; printf '%s\\n' \""+opts.split('\n').join('" "')+"\" > \"$d/cfg\"; chmod 600 \"$d/cfg\"",60,false);
  const logged=await run(1,'ssh -F "$d/cfg" node002 hostname && ssh -F "$d/cfg" node002-fast hostname');
  assert.equal(logged.output.match(/\nnode002\b/g)?.length,2);
  await run(1,'echo "ClusterLab SSH file" > "$d/note"; scp -q -F "$d/cfg" "$d/note" node002-fast:~/verified-scp.txt');
  await run(2,'grep -q "ClusterLab SSH file" ~/verified-scp.txt && echo TRANSFER_OK');
  const ranks=await run(1,'timeout 180 mpirun -np 2 -H node001-fast,node002-fast --mca plm_rsh_agent "ssh -F $d/cfg" --mca btl self,tcp,vader --mca btl_tcp_if_include enp17s0f0 ./mpi_hello',210);
  assert.equal(ranks.output.match(/size=2 sum=1/g)?.length,2);
  lab.log('PASS verified host identities, dual-network SSH, SCP, MPI over SSH');
}
main().catch(e=>{console.error(e.message.replace(/ssh-ed25519 [^\s]+/g,'[test public key]'));process.exitCode=1}).finally(()=>lab.finish());

