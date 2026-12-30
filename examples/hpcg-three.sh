#!/bin/bash
#SBATCH --job-name=hpcg-three
#SBATCH --partition=compute
#SBATCH --nodes=3
#SBATCH --ntasks-per-node=1
#SBATCH --cpus-per-task=1
#SBATCH --time=00:10:00
#SBATCH --output=hpcg-%j.out
set -euo pipefail
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
export OMPI_MCA_btl=self,tcp,vader
export OMPI_MCA_btl_tcp_if_include=enp17s0f0
work="$HOME/hpcg-$SLURM_JOB_ID"
srun --mpi=none mkdir -p "$work"
cd "$work"
cat > input.txt <<'EOF'
HPCG input
Lab / smoke test
16 16 16
1
EOF
sbcast -f "$HOME/hpcg-3.1/build/bin/xhpcg" "$work/xhpcg"
sbcast -f "$work/input.txt" "$work/hpcg.dat"
srun --mpi=none chmod u+x ./xhpcg
srun --mpi=none hostname
srun --mpi=pmix ./xhpcg
grep -i "Final Summary" HPCG-Benchmark*.txt
