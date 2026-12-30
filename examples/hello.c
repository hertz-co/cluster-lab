#include <stdio.h>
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
