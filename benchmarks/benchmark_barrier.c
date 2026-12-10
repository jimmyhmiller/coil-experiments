#include <stddef.h>

// Built as a separate object so Coil's whole-program optimizer must treat the
// pointed-to bytes as observable, without adding a traversal to the benchmark.
__attribute__((noinline)) void coil_benchmark_consume(const void *data,
                                                       size_t bytes) {
  __asm__ volatile("" : : "r"(data), "r"(bytes) : "memory");
}

#include <stdint.h>
#include <stdlib.h>
#include <time.h>

int64_t coil_benchmark_monotonic_nanos(void) {
  struct timespec now;
  if (clock_gettime(CLOCK_MONOTONIC, &now) != 0) abort();
  return (int64_t)now.tv_sec * INT64_C(1000000000) + now.tv_nsec;
}
