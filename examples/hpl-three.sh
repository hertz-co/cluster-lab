#!/bin/bash
#SBATCH --job-name=hpl-three
#SBATCH --partition=compute
#SBATCH --nodes=3
#SBATCH --ntasks-per-node=1
#SBATCH --cpus-per-task=1
#SBATCH --time=00:10:00
#SBATCH --output=hpl-%j.out
set -euo pipefail
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
export OMPI_MCA_btl=self,tcp,vader
export OMPI_MCA_btl_tcp_if_include=enp17s0f0
work="$HOME/hpl-$SLURM_JOB_ID"
srun --mpi=none mkdir -p "$work"
cd "$work"
cat > input.txt <<'EOF'
HPL input
Lab / smoke test
HPL.out
6
1
576
1
64
0
1
1
3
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
EOF
sbcast -f "$HOME/hpl-2.3/bin/Lab/xhpl" "$work/xhpl"
sbcast -f "$work/input.txt" "$work/HPL.dat"
srun --mpi=none chmod u+x ./xhpl
srun --mpi=none hostname
srun --mpi=pmix ./xhpl
