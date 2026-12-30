#!/bin/bash
set -euo pipefail
cd ~
curl -fL --retry 2 -o hpcg-3.1.tar.gz https://www.hpcg-benchmark.org/downloads/hpcg-3.1.tar.gz
echo "33a434e716b79e59e745f77ff72639c32623e7f928eeb7977655ffcaade0f4a4  hpcg-3.1.tar.gz" | sha256sum -c - && tar -xzf hpcg-3.1.tar.gz
cd ~/hpcg-3.1
# GCC 13 在 default(none) 下要求显式列出循环上限
sed -i 's/shared(local_residual, v1v, v2v)/shared(local_residual, v1v, v2v, n)/' src/ComputeResidual.cpp
mkdir -p build
cd build
../configure MPI_GCC_OMP
make -j2
