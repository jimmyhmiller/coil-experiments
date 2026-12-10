#!/bin/sh
set -eu
benchmark_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
project_dir=$(dirname -- "$benchmark_dir")
output=${1:-$project_dir/target/react-ast-check}
mkdir -p "$(dirname -- "$output")"
"${COIL_COMPILER:-coil}" build "$benchmark_dir/react-ast-check.coil" --release -o "$output"
