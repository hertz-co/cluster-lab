#!/bin/bash
set -euo pipefail
cd ~
curl -fL --retry 2 -o hpl-2.3.tar.gz https://netlib.org/benchmark/hpl/hpl-2.3.tar.gz
echo "32c5c17d22330e6f2337b681aded51637fb6008d3f0eb7c277b163fadd612830  hpl-2.3.tar.gz" | sha256sum -c - && tar -xzf hpl-2.3.tar.gz
cd ~/hpl-2.3
sed -E -e 's|^ARCH[ ]*=.*|ARCH = Lab|' -e 's|^TOPdir[ ]*=.*|TOPdir = $(HOME)/hpl-2.3|' -e 's|^MPinc[ ]*=.*|MPinc =|' -e 's|^MPlib[ ]*=.*|MPlib =|' -e 's|^LAlib[ ]*=.*|LAlib = -lopenblas -lm|' -e 's|^CC[ ]*=.*|CC = mpicc|' -e 's|^LINKER[ ]*=.*|LINKER = mpicc|' setup/Make.Linux_PII_CBLAS > Make.Lab
make arch=Lab
