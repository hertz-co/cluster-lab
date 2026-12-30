// Built-in runbook. Copying is intentional. Nothing in a notebook executes
// when opened. A fresh VM starts with Ubuntu Minimal and cached lab packages.
const realSlurmFile=(count=3)=>`ClusterName=asc
SlurmctldHost=node001
SlurmUser=slurm
AuthType=auth/munge
StateSaveLocation=/var/spool/slurmctld
SlurmdSpoolDir=/var/spool/slurmd
ReturnToService=2
SchedulerType=sched/backfill
SelectType=select/cons_tres
SelectTypeParameters=CR_CPU_Memory
ProctrackType=proctrack/linuxproc
TaskPlugin=task/none
NodeName=node[001-${pad(count,3)}] CPUs=2 Sockets=1 CoresPerSocket=2 ThreadsPerCore=1 RealMemory=850 State=UNKNOWN
PartitionName=compute Nodes=node[001-${pad(count,3)}] Default=YES MaxTime=INFINITE State=UP`;
const labMPIProgram=String.raw`#include <stdio.h>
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
const notebookTopics=[['base','常用命令'],['net','网络配置'],['ssh','SSH 与 MPI'],['slurm','Slurm 部署'],['jobs','作业调度'],['perf','HPL / HPCG']];
function shellNotebook(topic='base',real=!!ui.real){
  const n=current(),vm=real||topic==='real',key=topic==='real'?'base':topic;
  ui.noteVM=vm;ui.notePage=key;
  let lesson=notebookContent(n,key,vm);
  dialog('终端操作手册',`<div class="notebookHead">${tabs([['off','离线机架'],['on','真实 Ubuntu']],vm?'on':'off','bookOS')}
    <span>${safe(vm?vmLabel(n):n.name)} · ${vm?videoMode(n)?'VGA':'ttyS0':'Bash 模型'}</span></div>
    <div class="bookLinks">${notebookTopics.map(([k,t])=>act('bookPage:'+k,t,k===key?'active':'')).join('')}</div><div class="manualBody notebook">${lesson}</div>`,
    act('close','关闭')+act(vm?'vmMode:real':'toShell:'+key,'打开'+(vm?'真实终端':'离线终端'),'primary','terminal'),'large');
}
function notebookContent(n,key,vm){
  const sec=(title,desc='',commands='',caption='Bash')=>`<h3>${title}</h3>${desc?'<p>'+desc+'</p>':''}${commands?codeBox(commands,caption,true):''}`;
  const listCmd=(x,caption='Bash')=>codeBox(x,caption,true);
  const first=vm?'node001':head().name,peer=vm?'node002':state.nodes[1].name;
  const ready=state.nodes.filter(n=>linux(n)),group=ready.length?ready:state.nodes;
  const cfg=vm?realSlurmFile():slurmConf(group,'asc','compute');
  const file=vm?'/etc/netplan/50-cloud-init.yaml':planPath;
  const others=(vm?['node002','node003']:group.filter(x=>x!==head()).map(x=>x.name)).slice(0,22);
  if(key==='base')return (vm?note('通过本地启动器进入 Ubuntu 24.04。只在浏览器中的 Ubuntu 提示符后输入命令。首次启动可能短暂出现 login:，请等待 asc 自动登录。'):
     note('离线 Bash 支持脚本语法、管道、重定向及部分集群命令。文件系统为练习子集，由每个节点单独保存。需要完整 /etc、任意软件包或编译时请使用真实 Ubuntu。'))+
    sec('确认操作对象','先核实主机名、当前账户、硬件与工作目录。','hostnamectl\nid\npwd\ncat /etc/os-release\nlscpu\nfree -h\nlsblk\nls -la /etc/netplan')+
    sec('文件、管道和重定向','在各自的家目录创建测试记录。按 Tab 补全路径，用上下方向键查看命令历史。','mkdir -p ~/lab/logs\ncd ~/lab\nip -br a | tee logs/network.txt\ngrep -E "eno4|enp17s0f0" logs/network.txt\nfind . -type f\ncd ~')+
    sec('使用键盘和鼠标',vm?'单击终端获取焦点。Ctrl+C 中断程序，Ctrl+L 清屏。鼠标拖动选择文字，Ctrl+Shift+C 复制，Ctrl+V 粘贴。界面右下方「行列」可在 Bash 提示符处同步 stty。Nano 的 -m 开关启用鼠标，Vim 中使用 :set mouse=a。':'点击屏幕或在终端输入。Nano 中 Ctrl+O、Enter 写入，Ctrl+X 退出。Vim 里 i 插入，Esc 回普通模式，:wq 保存并退出，:q! 放弃修改。','nano '+(vm?'-m ':'')+'~/lab/notes.txt')+
    sec('安装工具与检查时间',vm?'首次启动已装好 Nano 和常用网络工具。缓存包含课程软件包，联网更新后如版本变化，APT 会下载缺少的包。':'接好外网线并开启共享，或在网关面板挂载离线源。','sudo apt update\nsudo apt install -y build-essential iperf3 ethtool numactl\nsudo timedatectl set-ntp true\ntimedatectl')+
    (vm?sec('保存并关机','每个节点独立关机，再关闭启动器。关闭浏览器标签不会停止虚拟机。','sudo poweroff'):`<details><summary>离线可识别的命令与 Bash 工具</summary><p>参数和交互行为按实验范围实现。工具清单不代表系统全量软件包。</p><pre class="cmdInventory">${safe(availableCommands())}</pre></details>`);
  if(key==='net')return note(vm?'以下路径用于预装 24.04 系统。手动安装后请先检查 /etc/netplan 下的实际文件名和网卡名称。保留已有的 MAC 匹配和 set-name 字段。网关 192.168.137.1，DNS 192.168.137.2。':'离线编辑器与终端使用同一份文件。管理口提供唯一默认路由，计算网使用直连路由。')+
    sec('确认链路与现有地址','先接通 RJ45 和 LC 双芯光纤。查看现有文件，避免多个 YAML 同时配置默认路由。','ip -br link\nip -br a\nip route\nsudo ls -l /etc/netplan\nsudo cat '+file)+
    sec('备份并手动编辑','备份放在家目录，避免被 Netplan 再次加载。使用空格缩进。','sudo cp '+file+' ~/netplan.before\nsudo nano '+file)+
    listCmd(vm?exampleGuestNet(n):netplan(n,plan(n,'mg'),plan(n,'fast'),gateway,gateway),'当前节点的参考文件')+
    sec('校验与试用','写入后执行以下命令。确认网络可用再按 Enter 接受，超时将恢复运行时配置。磁盘文件仍须核对。','sudo chmod 600 '+file+'\nsudo netplan generate\nsudo netplan try')+
    sec('检查与恢复','也可从本地控制台执行 sudo netplan apply。建议先排空作业。地址变化时同步更新 /etc/hosts 和 slurm.conf。','ip -br addr\nip route\nping -c 3 '+(vm?'192.168.4.'+(n.id===1?12:11):plan(n.id===1?state.nodes[1]:head(),'fast'))+'\ngetent hosts archive.ubuntu.com\ncurl -I https://ubuntu.com')+
    listCmd('sudo cp ~/netplan.before '+file+'\nsudo chmod 600 '+file+'\nsudo netplan apply','需要回退时执行')+
    note('WAN 断开时，同网段节点仍可通信。用户态 NAT 下公网 ICMP 可能不可用，用 DNS、HTTPS 和 apt update 验证外网。');
  if(key==='ssh')return sec('核对主机名与用户','所有节点采用一致的用户名和 UID。用管理网主机名登录，用 -fast 别名选计算网。','hostname\nid\ncat /etc/hosts\nsudo systemctl enable --now ssh')+
    listCmd((vm?[1,2,3].map(i=>({id:i,name:num(i)})):group).flatMap(x=>[(x.mg||plan(x,'mg'))+' '+x.name,(x.fast||plan(x,'fast'))+' '+x.name+'-fast']).join('\n'),'/etc/hosts · 保留原有 localhost 行')+
    sec('配置 SSH 公钥','在控制节点执行。已有可用密钥时请保留，避免覆盖。只复制 .pub 文件中的公钥。','ssh-keygen -t ed25519\ncat ~/.ssh/id_ed25519.pub')+
    (vm?sec('在每台计算节点上授权','预制系统的远程口令登录已关闭。逐台进入串口，把上一条命令输出的公钥整行加入 authorized_keys，保存后再从控制节点登录。','mkdir -p ~/.ssh\nchmod 700 ~/.ssh\nnano ~/.ssh/authorized_keys\nchmod 600 ~/.ssh/authorized_keys\nssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'):
      sec('分发离线公钥','仅用于模型内建立连接。已载入交接环境时可以跳过。',others.map(t=>'ssh-copy-id '+n.user+'@'+t).join('\n')))+
    sec('验证登录与链路','首次连接核对目标主机公钥指纹。iperf3 先在接收端启动服务，再到控制节点测速。','ssh '+(vm?'asc':n.user)+'@'+peer+' hostname\nping -c 3 '+peer+'-fast')+
    listCmd('iperf3 -s',peer+' · 接收端')+listCmd('iperf3 -c '+peer+'-fast -P 4 -t 10',first+' · 发送端')+
    sec('安装 OpenMPI','全部节点安装同一版本。多机 mpirun 需要授权、同路径程序与可达的计算网。','sudo apt install -y openmpi-bin libopenmpi-dev libopenblas-dev libpmix-dev\nmpirun --version')+
    listCmd('mpirun -np 2 -H '+first+'-fast,'+peer+'-fast --mca btl_tcp_if_include enp17s0f0 hostname','控制节点')+
    (vm?sec('验证 MPI 通信','在每台节点同一目录保存为 hello.c。此例同时核对进程编号、总进程数和归约结果。',labMPIProgram,'hello.c')+listCmd('mpicc hello.c -o mpi_hello','各节点')+listCmd('export OMPI_MCA_btl=self,tcp,vader\nexport OMPI_MCA_btl_tcp_if_include=enp17s0f0\nsrun --mpi=pmix -N3 -n3 ./mpi_hello','Slurm 启动后 · 控制节点'):'');
  if(key==='slurm')return note(vm?'这套命令用于 3 台 Ubuntu 虚拟机，node001 同时承担控制与计算。先启动三台机器，确认 SSH、时间、主机解析和网络。扩到 4 台时先在左侧添加节点并接线，在各节点把两行 node[001-003] 同步改为 node[001-004]，同步 MUNGE 密钥并检查 slurmd -C，重载控制器后再启动新节点的 slurmd。':'本页以当前开机的离线节点生成配置。先在每台机器上完成 Linux、静态 IP、主机名解析和 SSH 互信。未安装系统时可先载入双机交接场景。')+
    sec('1  准备软件与时钟','每台节点分别执行。系统安装包可能尝试在配置文件尚未创建时启动服务，配置完成后再检查服务状态。',
      'sudo apt update\nsudo apt install -y --no-install-recommends munge slurm-wlm openmpi-bin libopenmpi-dev libpmix-dev\nsudo timedatectl set-ntp true\nslurmd -C\nid\ntimedatectl')+
    sec('2  使用同一份 MUNGE 密钥','控制节点使用软件包新建的密钥。仅在这个隔离练习集群初次部署时同步，避免覆盖已运行集群的认证材料。请先完成 SSH 公钥登录。不要把密钥贴到聊天或实验报告里。',
      (vm?others.map(h=>"sudo cat /etc/munge/munge.key | ssh "+h+" 'sudo tee /etc/munge/munge.key >/dev/null'").join('\n'):others.map(h=>'scp /etc/munge/munge.key '+h+':~/munge.key').join('\n'))||'sudo ls -l /etc/munge/munge.key',first+' · 发送到其他节点')+
    (!vm&&others.length?listCmd('sudo cp ~/munge.key /etc/munge/munge.key\nrm ~/munge.key','仅离线计算节点 · 模拟凭据'): '')+
    listCmd('sudo chown munge:munge /etc/munge/munge.key\nsudo chmod 400 /etc/munge/munge.key\nsudo systemctl enable --now munge\nsudo systemctl restart munge\nmunge -n | unmunge','各节点 · 检查 STATUS')+
    sec('3  创建配置与状态目录','每台节点配置相同的 slurm.conf。下方示例只使用一个计算分区。宿主机架与 Ubuntu 实例的 CPU、内存不同，请分别使用对应值。',
      vm?'sudo install -d -m 755 /etc/slurm /var/spool/slurmd\nsudo install -d -o slurm -g slurm -m 755 /var/spool/slurmctld\nsudo nano /etc/slurm/slurm.conf':
      'sudo mkdir -p /etc/slurm /var/spool/slurmd /var/spool/slurmctld\nsudo chown slurm:slurm /var/spool/slurmctld\nsudo nano /etc/slurm/slurm.conf')+
    listCmd(cfg,slurmPath+' · 所有节点保持一致')+
    sec('4  启动控制器','只在 '+first+' 启动 slurmctld。只有计算角色的节点可禁用 slurmctld，避免启动时出现无关告警。',
      'sudo systemctl enable --now slurmctld\nsudo systemctl restart slurmctld\nscontrol ping',first)+
    sec('5  注册计算节点','所有列入 NodeName 的节点都要启动 slurmd，包括参与计算的控制节点。',
      'sudo systemctl enable --now slurmd\nsudo systemctl restart slurmd\nsystemctl status slurmd --no-pager\nsinfo -N -l')+
    sec('排查 DOWN 与认证错误','先比较系统时间和节点名，确认 MUNGE 已重新加载同一密钥，然后查看日志及控制器状态。修改配置文件后在相应节点重启服务。','journalctl -u slurmd -n 40 --no-pager\nsudo journalctl -u slurmctld -n 40 --no-pager\nscontrol show node\nscontrol show partition');
  if(key==='jobs'){
    const count=vm?3:Math.max(1,members().length||group.length);
    return sec('核对资源与同步运行','先验证每个节点能否启动一个进程。','scontrol ping\nsinfo -N -l\nsrun -N '+count+' -n '+count+' hostname')+
      sec('编写批处理脚本','用 nano ~/check.sh 新建文本文件。Ctrl+O 和 Enter 写入，Ctrl+X 退出。输出文件默认写入提交目录。',
      '#!/bin/bash\n#SBATCH --job-name=check\n#SBATCH --partition='+(vm?'compute':state.slurm.partition)+'\n#SBATCH --nodes='+count+'\n#SBATCH --ntasks='+count+'\n#SBATCH --output=slurm-%j.out\necho "nodes=$SLURM_JOB_NODELIST"\nsrun hostname','~/check.sh')+
      sec('提交、查看、读取输出','记录 sbatch 返回的编号。以下示例用 1001 表示作业号，请替换成自己的编号。','cd ~\nsbatch check.sh\nsqueue\nscontrol show job 1001\ncat slurm-1001.out')+
      sec('维护与恢复','先排空节点，等待作业结束，再调整网络或关机。scancel 会取消所选作业，只对自己的练习作业使用。','sudo scontrol update NodeName='+peer+' State=DRAIN Reason=maintenance\nsinfo -N -l\nsudo scontrol update NodeName='+peer+' State=RESUME')+
      note(vm?'真实系统没有预设 SlurmDBD 记账库，sacct 的可用性取决于配置。已结束的批作业优先查看输出文件。':'离线队列按整台节点分配并压缩运行时长。sacct 显示浏览器中的记录。断开运行任务所需链路时，作业可能失败。');
  }
  if(key==='perf'){
    if(vm)return note('以下为虚拟机上的单节点和三节点小规模验证。真实分数受软件模拟和宿主机负载影响，不能外推到机架。请勿在 1.25 GiB 内存的虚拟机使用离线模型默认的大矩阵。','warn','alert')+
      sec('准备编译环境','在 node001 执行。编译涉及多个源文件，软件模拟下需要耐心等待。','sudo apt install -y --no-install-recommends build-essential openmpi-bin libopenmpi-dev libopenblas-dev curl')+
      ['hpl','hpcg'].map(t=>{
        const s=tinyRun(t);return `<details><summary>${t==='hpl'?'HPL 2.3 · OpenBLAS':'HPCG 3.1 · MPI + OpenMP'}</summary>
          <p>在 node001 的普通用户家目录依次操作。下载文件以本实验核对的 SHA-256 固定版本，校验失败时先停止。仅在新建的练习目录下使用。</p>
          ${listCmd(s.download,'下载与校验')+listCmd(s.build,'编译')+listCmd(s.config,'写入小规模测试文件')+listCmd(s.run,'单进程验证')+listCmd(s.queued,'可选 · 已部署 Slurm 时在 node001 执行')}
          <p>${t==='hpl'?'先检查输出的残差项和 PASSED，逐步增大 N 和 NB。':'查看 bin 下的 HPCG 输出文件。编译步骤给 GCC 13 补充了 OpenMP 的 n 变量声明。16 × 16 × 16 与 1 秒只用于验证执行路径。检查 Final Summary 行，即使显示 VALID，短测也不符合正式时长要求。'}</p>
          <h3>三节点作业</h3>
          <p>前提是三台机器已配置同名用户和 compute 分区，均已安装 Open MPI、PMIx 与 OpenBLAS。先在 node001 完成上面的编译。保存下方脚本为 ~/${t}-three.sh。</p>
          ${listCmd(tinyBatch(t),'~/'+t+'-three.sh · 已验证的 Slurm 脚本')}
          ${listCmd('cd ~\nsbatch '+t+'-three.sh\nsqueue','node001 · 提交并查看排队状态')}
          <p>在 node001 查看 ${t}-作业号.out。脚本在三个节点的同一路径建立工作目录，用 sbcast 分发执行文件和输入。每个节点启动一个 MPI 进程。${t==='hpl'?'确认出现三台不同的主机名、576 64 1 3 和 PASSED。':'检查三个主机名和 Final Summary。完整报告在对应作业目录下的 HPCG-Benchmark*.txt 中。'}</p>
          </details>`;
      }).join('')+
      sec('多节点注意事项','每台运行节点必须可读同一工作路径下的程序、数据文件和库。使用共享文件系统或显式分发。2 vCPU 的虚拟机与双路服务器拓扑不同，先核对 lscpu、free -h 和 slurmd -C。')+
      sec('如何记录结果','在串口中选中 xhpl 数值行与残差行，或选中 HPCG 的完整结果，点「导入实测」。也可在性能调优页粘贴日志导出 CSV。作业输出中的程序评级不等于正式比赛成绩。');
    return note('本页只做数值模型估算。每个离线节点的家目录都包含可编辑的配置与示例脚本，不执行真实矩阵计算。')+
      sec('HPL · 稠密线性方程组','N 为全局矩阵阶数。NB 是分块大小。单组满载时 P × Q 应与 -n 一致。先从接近方形的网格起步，再比较 NB。','cd ~\ncat HPL.dat\nnano HPL.dat')+
      listCmd('cat hpl.sh\nsbatch hpl.sh\nsqueue','提交 HPL')+
      sec('HPCG · 稀疏线性系统','前三个数是每个 MPI 进程的局部网格，最后一行是目标秒数。比较每节点的进程数和线程数，保持问题规模接近。','cd ~\ncat hpcg.dat\nnano hpcg.dat')+
      listCmd('cat hpcg.sh\nsbatch hpcg.sh\nsqueue\nsacct','提交 HPCG')+
      sec('比较结果','在性能调优页检查参数、查看吞吐量与内存占用。每次提交都会保留当时的参数，后改的文件不会改写队列。用 cat slurm-作业号.out 查看模型输出。');
  }
  return '';
}
function exampleGuestNet(n){
  const id=n.id,last=id.toString(16).padStart(2,'0');
  return `network:
  version: 2
  ethernets:
    eno4:
      match:
        macaddress: "52:54:00:4c:89:${last}"
      set-name: eno4
      optional: true
      dhcp4: false
      addresses: [192.168.137.${10+id}/24]
      routes:
        - to: default
          via: 192.168.137.1
      nameservers:
        addresses: [192.168.137.2]
    enp17s0f0:
      match:
        macaddress: "52:54:00:4c:04:${last}"
      set-name: enp17s0f0
      optional: true
      dhcp4: false
      addresses: [192.168.4.${10+id}/24]`;
}
function cliDeploy(n){
  return card('',`<div class="spread"><h3>命令行部署</h3>${vmModeSwitch()}</div>
    <p>选择左侧节点，在终端安装服务、编辑配置、启动守护进程，再通过 srun 或 sbatch 验证分配。</p>
    <div class="row">${act('toShell:slurm','进入 '+safe(n.name)+' 终端','primary','terminal')+act('notebook:slurm','分步命令','','book')+act('notebook:jobs','提交脚本','','file')}</div>`,'cliDeploy')+
    card('检查节点',nodeGrid(false))+
    card('部署顺序',`<div class="cliSequence">${[
      ['ssh','检查互联、账户和时钟','ip -br a · id · timedatectl'],
      ['slurm','安装 Slurm 和 MUNGE','sudo apt install munge slurm-wlm'],
      ['slurm','统一认证材料与配置文件','sudo nano /etc/slurm/slurm.conf'],
      ['slurm','启动控制器与计算服务','systemctl · scontrol ping · sinfo'],
      ['jobs','运行与检查作业','srun · sbatch · squeue']
    ].map(([k,t,code],i)=>act('notebook:'+k,`<span>${i+1}</span><div><b>${t}</b><small>${code}</small></div>${icon('right',16)}`,'')).join('')}</div>`)+
    `<details class="oldSetup"><summary>可选 · 离线批量配置助手</summary>${schedulerSetup()}</details>`;
}
const bookActions={
  bookPage(n,page){shellNotebook(page,ui.noteVM)},
  bookOS(n,mode){shellNotebook(ui.notePage,mode==='on')},
  batchSetup(){ui.sched='quick';render()}
};

