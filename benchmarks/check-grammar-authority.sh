#!/bin/sh
set -eu
benchmark_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$benchmark_dir/check-grammar-authority.mjs" "$@"
