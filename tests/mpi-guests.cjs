'use strict';
const {LabTest,sleep}=require('./guest-helper.cjs');
const lab=new LabTest('cluster'),ids=[1,2,3],rack=lab.rack;
const all=(c,t=240,v=true,opt=false)=>Promise.all(ids.map(id=>lab.cmd(id,c,t,v,opt)));
const host=(c,t=180,v=true,opt=false)=>lab.cmd(1,c,t,v,opt);
const src=String.raw`#include <stdio.h>
#include <mpi.h>
int main(int argc, char **argv) {
    int rank, size, len, total;
    char name[MPI_MAX_PROCESSOR_NAME];
    MPI_Init(&argc, &argv);
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &size);
    MPI_Get_processor_name(name, &len);
    MPI_Allreduce(&rank, &total, 1, MPI_INT, MPI_SUM, MPI_COMM_WORLD);
    printf("%s: rank=%d size=%d sum=%d\n", name, rank, size, total);
    MPI_Finalize();
    return total == size * (size - 1) / 2 ? 0 : 1;
}
`;
async function main(){
 lab.network(3,true);await Promise.all(ids.map(i=>lab.boot(i)));
 await all('sudo cloud-init status --wait; sudo systemctl disable --now slurmctld >/dev/null 2>&1 || true; command -v nano; command -v slurmd; ip -br a');
 await all('sudo DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a apt-get --no-install-recommends -y install openmpi-bin libopenmpi-dev libpmix-dev build-essential libopenblas-dev >/tmp/lab-mpi-install.log 2>&1; ret=$?; tail -7 /tmp/lab-mpi-install.log; test "$ret" -eq 0 && mpirun --version && mpicc --version | head -2',1900);
 await all('sudo sed -i "s/ CPUs=2 RealMemory/ CPUs=2 Sockets=1 CoresPerSocket=2 ThreadsPerCore=1 RealMemory/" /etc/slurm/slurm.conf; sudo systemctl restart munge; slurmd -C; srun --mpi=list; ls -l /usr/lib/x86_64-linux-gnu/libpmix.so*');
 await host('sudo systemctl enable --now slurmctld; scontrol ping');
 await all('sudo systemctl restart slurmd && sleep 3; sudo journalctl -u slurmd -n 6 --no-pager');
 await all('echo '+Buffer.from(src).toString('base64')+' | base64 -d > hello.c && mpicc hello.c -o mpi_hello',240,false);
 await host('sinfo -N -l; scontrol show node node001 | head -12');
 const out=await host('export OMPI_MCA_btl=self,tcp,vader; export OMPI_MCA_btl_tcp_if_include=enp17s0f0; timeout 130 srun --mpi=pmix -N3 -n3 ./mpi_hello',155);
 if(out.output.match(/size=3 sum=3/g)?.length!==3)throw Error('MPI ranks not returned as a group');
 await host('ls /usr/lib/x86_64-linux-gnu/openblas*; which wget; which curl; nproc; free -h; df -h /');
 lab.log('PASS MPI allreduce across three distinct Ubuntu VMs');
}
main().catch(async e=>{
 console.error(e.message);process.exitCode=1;
 for(let id of ids)if(rack.nodes.get(id)?.state==='running'&&lab.output(id).includes('asc@node')){
   try{await lab.cmd(id,'sudo journalctl -u slurmd -u slurmctld -n 6 --no-pager; tail -6 /tmp/lab-mpi-install.log',35,true,true)}catch{}
 }
}).finally(()=>lab.finish());

