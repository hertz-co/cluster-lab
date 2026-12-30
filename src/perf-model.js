// Benchmarks are deterministic estimates for the illustrated 2-socket machines.
// No measured scores are inferred from the speed of the browser or the VM.
const isBench=t=>t==='hpl'||t==='hpcg';
const benchFile=t=>t==='hpl'?'HPL.dat':'hpcg.dat';
const benchBin=t=>t==='hpl'?'xhpl':'xhpcg';
const gib=2**30;
const gflop=x=>Number(x).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
function nearGrid(ranks){
  if(!Number.isSafeInteger(ranks)||ranks<1||ranks>23*24)return [1,1];
  let p=Math.max(1,Math.floor(Math.sqrt(ranks)));
  while(p>1&&ranks%p)p--;
  return [p,ranks/p];
}
function tuneHosts(cnt){
  const group=members();
  return [...group,...state.nodes.filter(n=>!group.includes(n))].slice(0,cnt);
}
function initialRun(type='hpl',count=Math.min(3,members().length||state.nodes.length),ranks=type==='hpl'?count*12:count*2){
  const [p,q]=nearGrid(ranks);
  let m=Math.min(...tuneHosts(count).map(memory))*count;
  const nb=192,n=Math.max(1,Math.floor(Math.sqrt(.72*m*gib/8)/(q*nb)))*q*nb,
    l=Math.max(16,Math.floor(Math.cbrt(.32*m*gib/(512*ranks))/8)*8);
  return {type,count,ranks,threads:Math.max(1,Math.floor(12*count/ranks)),bind:'core',fabric:'fast',n,nb,p,q,bcast:1,depth:1,x:l,y:l,z:l,seconds:60};
}
function benchData(a){
  if(a.type==='hpcg')return `HPCG benchmark input
ClusterLab / local grid per rank
${a.x} ${a.y} ${a.z}
${a.seconds}
`;
  return `HPL benchmark input
ClusterLab / double precision
HPL.out     output file
6           output to stdout
1           number of problem sizes
${a.n}           Ns
1           number of blocks
${a.nb}           NBs
0           row-major process mapping
1           number of grids
${a.p}           Ps
${a.q}           Qs
16.0        residual threshold
1           number of panel algorithms
2           PFACT
1           number of recursive stopping criteria
4           NBMIN
1           number of recursion subdivisions
2           NDIV
1           number of recursive algorithms
1           RFACT
1           number of broadcast algorithms
${a.bcast}           BCAST
1           number of lookahead settings
${a.depth}           DEPTH
2           SWAP
64          swapping threshold
0           L1 transposed
0           U transposed
1           no equilibration
8           memory alignment in doubles
`;
}
function parseBenchData(a,s){
  const l=String(s).replace(/\r/g,'').trimEnd().split('\n'),number=i=>Number(l[i]?.trim().split(/\s+/)[0]);
  const out={...a};
  if(a.type==='hpl'){
    if(l.length<31)throw Error('HPL.dat 需要 31 行，检查缺少的控制参数。');
    if([4,6,9,13,15,17,19,21,23].some(i=>number(i)!==1))throw Error('离线模型每次读取一组 HPL 参数。多组对比请分开提交或使用参数扫描。');
    Object.assign(out,{n:number(5),nb:number(7),p:number(10),q:number(11),bcast:number(22),depth:number(24)});
  }else{
    if(l.length<4)throw Error('hpcg.dat 需要两行标题、局部网格和计时秒数。');
    let [x,y,z]=l[2].trim().split(/\s+/).map(Number);Object.assign(out,{x,y,z,seconds:number(3)});
  }
  return out;
}
function runScript(a){
  const type=a.type,vars=type==='hpl'?'export OPENBLAS_NUM_THREADS=$SLURM_CPUS_PER_TASK\n':'';
  const map=a.bind==='none'?'--bind-to none':'--map-by slot:PE='+a.threads+' --bind-to '+(a.bind==='socket'?'package':'core');
  return `#!/bin/bash
#SBATCH --job-name=${type}
#SBATCH --partition=${state.slurm.partition}
#SBATCH --nodes=${a.count}
#SBATCH --ntasks=${a.ranks}
#SBATCH --cpus-per-task=${a.threads}
#SBATCH --output=slurm-%j.out
#SBATCH --exclusive
set -eu
export OMP_NUM_THREADS=$SLURM_CPUS_PER_TASK
${vars}mpirun -np "$SLURM_NTASKS" ${map} --mca btl self,tcp,vader --mca btl_tcp_if_include ${a.fabric==='mg'?'eno4':'enp17s0f0'} ./${benchBin(type)}
`;
}
function estimate(a,nodes=tuneHosts(a.count)){
  const h=a.type==='hpl',errors=[],hints=[];
  let numeric=['count','ranks','threads',...(h?['n','nb','p','q']:['x','y','z','seconds'])];
  if(numeric.some(k=>!Number.isSafeInteger(a[k])||a[k]<=0))errors.push('参数必须是正整数。');
  if(a.count>state.nodes.length||nodes.length!==a.count||!nodes.length)errors.push('可选节点不足，请减少节点数或添加服务器。');
  if(a.ranks<a.count||a.ranks>24*a.count)errors.push('每台至少分配一个进程，最多 24 个。');
  const per=Math.ceil(a.ranks/a.count);
  const short=nodes.find(n=>per*a.threads>threads(n));
  if(short)errors.push(short.name+' 可用 '+threads(short)+' 个逻辑 CPU，当前分配最多需要 '+(per*a.threads)+' 个。请减少进程或线程。');
  if(h){
    if(a.p*a.q!==a.ranks)errors.push('单组满载测试要求 P × Q 等于 MPI 进程数。');
    if(a.nb>a.n||a.nb>8192||a.n>2e6)errors.push('检查矩阵阶数 N 与分块 NB，NB 应小于等于 N。');
    if(![0,1,2,3,4,5].includes(a.bcast)||![0,1,2].includes(a.depth))errors.push('模型支持 BCAST 0–5 和 DEPTH 0–2。');
  }else{
    let dims=[a.x,a.y,a.z];
    if(dims.some(v=>v<16||v%8!==0))errors.push('局部网格各边至少为 16，且能被 8 整除，便于多重网格逐级粗化。');
    if(Math.min(...dims)/Math.max(...dims)<.125)errors.push('局部网格过于狭长，请缩小最长边与最短边的比例。');
    if(a.seconds>86400)errors.push('模拟计时上限为 86400 秒。');
  }
  if(errors.length)return {errors,hints};
  const cores=nodes.reduce((s,n)=>s+cpus(n)*6,0),cap=nodes.reduce((s,n)=>s+memory(n),0);
  const m=h?a.n*(a.n+1)*8*1.04/gib:a.x*a.y*a.z*a.ranks*512/gib,frac=m/cap;
  const local=h?Math.ceil(a.n/a.nb/a.p)*Math.ceil(a.n/a.nb/a.q)*a.nb*a.nb*8*1.04*per/gib:m*per/a.ranks;
  const low=nodes.find(n=>memory(n)*.94<local);
  if(!cap||!cores||low){
    errors.push('最大单节点用量约 '+local.toFixed(1)+' GiB，超过'+(low?low.name+' 的':'')+'内存预算。减小问题规模或增加资源。');
    return {errors,hints,cap,m,local,frac:Number.isFinite(frac)?frac:0,cores};
  }
  if(a.ranks%a.count)hints.push('进程无法平均分配，检查节点间的负载差异。');
  const use=a.ranks*a.threads/cores;
  if(use>1)hints.push('已使用超线程，双精度运算不会按逻辑 CPU 数等比例加速。');
  if(use<.9)hints.push('物理核使用不足，可以增加进程或每进程线程数。');
  if(a.bind==='none')hints.push('关闭绑定后，线程迁移可能增加跨 NUMA 访问。');
  if(a.fabric==='mg'&&a.count>1)hints.push('当前选择千兆管理网。可改用 enp17s0f0 比较通信开销。');
  const active=Math.min(1,use)*(use>1?1-.11*(use-1):1),balance=a.ranks/(a.count*per);
  const bind=a.bind==='none'?.84:a.bind==='socket'?.96:1;
  let peak,score,elapsed,eff;
  if(h){
    peak=cores*2.4*16;
    const ratio=Math.max(a.p,a.q)/Math.min(a.p,a.q);
    let tile=(.77+.23*Math.exp(-Math.pow(Math.log2(a.nb/192),2)*1.25))*(a.nb%8?.87:1);
    let grid=(1-.10*Math.log2(ratio)/(1+.13*Math.log2(ratio)))*(a.p<=a.q?1:.965);
    let fill=1-(1-Math.min(1,a.n/(20000*Math.sqrt(a.count))))*.28;
    const comm=1/(1+Math.log2(a.count)*(a.fabric==='mg'?.35:.052)*Math.sqrt(96000/Math.max(a.n,2000)));
    const factor=[.983,1,.973,.987,.966,.982][a.bcast]*[.942,1,.987][a.depth];
    const threading=1-.011*Math.max(0,a.threads-2);
    eff=.822*tile*grid*fill*comm*factor*bind*balance*active*threading*(a.n%a.nb?.987:1);
    score=peak*eff;elapsed=((2/3)*a.n**3+2*a.n**2)/(score*1e9);
    if(frac<.5)hints.push('矩阵占用较低。确认单节点余量后，逐步增大 N。');
    if(frac>.81)hints.push('内存余量偏小，需为工作区、MPI 与内核留出空间。');
    if(a.p>a.q||ratio>2)hints.push('可尝试较接近正方形的 P × Q，并使 P ≤ Q。');
    if(a.n%a.nb)hints.push('N 不能被 NB 整除，尾部分块会增加负载差异。');
  }else{
    const memBW=nodes.reduce((s,n)=>s+68*Math.min(1,dimms(n)/8),0);
    const edge=(1/a.x+1/a.y+1/a.z)/3;
    const comm=1/(1+130*edge*(a.count===1?0:(a.fabric==='mg'?1.14:.15))*Math.log2(a.count));
    const numa=.79+.21*Math.exp(-Math.pow(Math.log2(per/2),2)*.4);
    const mesh=1/(1+edge*11),saturation=Math.min(1,Math.sqrt(active*1.22));
    peak=memBW*.22;score=peak*.83*mesh*comm*numa*bind*balance*saturation*(use>1?.94:1);
    elapsed=a.seconds;eff=score/peak;
    if(frac<.25)hints.push('问题规模未覆盖总内存的 25%，适合快速试跑。');
    if(a.seconds<1800)hints.push('计时小于 1800 秒，适合调优。正式结果还需满足完整规则与实测校验。');
    if(per!==2)hints.push('可对比每个 NUMA 域分配一个 MPI 进程时的带宽利用率。');
    if(Math.max(a.x,a.y,a.z)>1.5*Math.min(a.x,a.y,a.z))hints.push('局部网格接近立方体时，边界通信相对更少。');
  }
  return {errors,hints,score,peak,eff,elapsed,cap,m,local,frac,cores};
}
function scoreText(a,r){
  const h=a.type==='hpl';
  if(r.errors.length)return r.errors.join('\n');
  return `ClusterLab / ${a.type.toUpperCase()} · 参数模型估算 · 非实测
Nodes = ${a.count}   MPI ranks = ${a.ranks}   Threads = ${a.threads}
Affinity = ${a.bind}   Interface = ${a.fabric==='fast'?'enp17s0f0':'eno4'}
${h?'N = '+a.n+'   NB = '+a.nb+'   P = '+a.p+'   Q = '+a.q+'   BCAST = '+a.bcast+'   DEPTH = '+a.depth:'Local dimensions = '+[a.x,a.y,a.z].join(' × ')+'   Time target = '+a.seconds+' s'}
Memory estimate = ${r.m.toFixed(2)} GiB / ${r.cap} GiB
${h?'Predicted time':'Requested time'} = ${r.elapsed.toFixed(2)} s
Estimated throughput = ${r.score.toFixed(3)} GFLOP/s
未执行数值残差或正式有效性校验。${r.hints.length?'\n'+r.hints.join('\n'):''}`;
}
function storeScore(a,r,origin='参数试算',jobId=0){
  state.scores??=[];
  state.scores.unshift({a:clone(a),score:r.score,elapsed:r.elapsed,m:r.m,cap:r.cap,origin,jobId,stamp:atTime(),id:nowToken()});
  state.scores.length=Math.min(state.scores.length,160);
}
function benchComplete(j,hosts){
  j.params??=initialRun(j.type,j.count,j.tasks);
  let r=estimate(j.params,hosts);
  if(r.errors.length)j.status='FAILED';
  else storeScore(j.params,r,'Slurm #'+j.id,j.id);
  return scoreText(j.params,r);
}

