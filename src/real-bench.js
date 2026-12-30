// Exact commands used in the guest smoke test. Each code box is a separate step.
const tinyBench={
 hpl:{dir:'hpl-2.3',bin:'bin/Lab',src:'https://netlib.org/benchmark/hpl/hpl-2.3.tar.gz',sha:'32c5c17d22330e6f2337b681aded51637fb6008d3f0eb7c277b163fadd612830',
   build:`cd ~/hpl-2.3
sed -E -e 's|^ARCH[ ]*=.*|ARCH = Lab|' -e 's|^TOPdir[ ]*=.*|TOPdir = $(HOME)/hpl-2.3|' -e 's|^MPinc[ ]*=.*|MPinc =|' -e 's|^MPlib[ ]*=.*|MPlib =|' -e 's|^LAlib[ ]*=.*|LAlib = -lopenblas -lm|' -e 's|^CC[ ]*=.*|CC = mpicc|' -e 's|^LINKER[ ]*=.*|LINKER = mpicc|' setup/Make.Linux_PII_CBLAS > Make.Lab
make arch=Lab`,
   input:`HPL input
Lab / smoke test
HPL.out
6
1
512
1
64
0
1
1
1
16.0
1
2
1
4
1
2
1
1
1
1
1
1
2
64
0
0
1
8
`},
 hpcg:{dir:'hpcg-3.1',bin:'build/bin',src:'https://www.hpcg-benchmark.org/downloads/hpcg-3.1.tar.gz',sha:'33a434e716b79e59e745f77ff72639c32623e7f928eeb7977655ffcaade0f4a4',
   build:`cd ~/hpcg-3.1
# GCC 13 在 default(none) 下要求显式列出循环上限
sed -i 's/shared(local_residual, v1v, v2v)/shared(local_residual, v1v, v2v, n)/' src/ComputeResidual.cpp
mkdir -p build
cd build
../configure MPI_GCC_OMP
make -j2`,
   input:'HPCG input\nLab / smoke test\n16 16 16\n1\n'}
};
function tinyRun(type){
  const x=tinyBench[type],name=x.dir+'.tar.gz';
  return {download:`cd ~
curl -fL --retry 2 -o ${name} ${x.src}
echo "${x.sha}  ${name}" | sha256sum -c - && tar -xzf ${name}`,
  build:x.build,config:`cd ~/${x.dir}/${x.bin}
cat > ${benchFile(type)} <<'EOF'
${x.input}EOF`,
  run:`cd ~/${x.dir}/${x.bin}
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
mpirun -np 1 ./${benchBin(type)}`,
  queued:`cd ~/${x.dir}/${x.bin}
sbatch -p compute -N1 -n1 -w node001 --wrap='OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 ./${benchBin(type)}'
squeue`};
}

// Three real Ubuntu guests with local disks. sbcast distributes the
// executables inside the allocation, so a shared home is unnecessary.
function tinyBatch(type){
  const b=tinyBench[type],file=benchFile(type),bin=benchBin(type);
  const input=b.input.split('\n');if(type==='hpl'){input[5]='576';input[11]='3'}
  return `#!/bin/bash
#SBATCH --job-name=${type}-three
#SBATCH --partition=compute
#SBATCH --nodes=3
#SBATCH --ntasks-per-node=1
#SBATCH --cpus-per-task=1
#SBATCH --time=00:10:00
#SBATCH --output=${type}-%j.out
set -euo pipefail
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
export OMPI_MCA_btl=self,tcp,vader
export OMPI_MCA_btl_tcp_if_include=enp17s0f0
work="$HOME/${type}-$SLURM_JOB_ID"
srun --mpi=none mkdir -p "$work"
cd "$work"
cat > input.txt <<'EOF'
${input.join('\n')}EOF
sbcast -f "$HOME/${b.dir}/${b.bin}/${bin}" "$work/${bin}"
sbcast -f "$work/input.txt" "$work/${file}"
srun --mpi=none chmod u+x ./${bin}
srun --mpi=none hostname
srun --mpi=pmix ./${bin}${type==='hpcg'?'\ngrep -i "Final Summary" HPCG-Benchmark*.txt':''}`;
}

