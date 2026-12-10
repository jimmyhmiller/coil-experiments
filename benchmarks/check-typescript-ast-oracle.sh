#!/bin/sh
set -eu
benchmark_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
project_dir=$(dirname -- "$benchmark_dir")
cd "$project_dir"
"$benchmark_dir/build-react-ast-check.sh"
(cd "$benchmark_dir/typescript-ast-oracle" && npm ci --ignore-scripts --no-audit --no-fund)
node "$benchmark_dir/typescript-ast-oracle/compare.mjs" "$project_dir/target/react-ast-check" --fixtures
rejected=0
for fixture in "$benchmark_dir"/react-hir-invalid-syntax-fixtures/*.ts "$benchmark_dir"/react-hir-invalid-syntax-fixtures/*.tsx; do
  [ -f "$fixture" ] || continue
  set +e
  "$project_dir/target/react-ast-check" "$fixture" >/dev/null 2>&1
  status=$?
  set -e
  [ "$status" -eq 1 ] || { printf 'invalid AST fixture failed with status %s: %s\n' "$status" "$fixture" >&2; exit 1; }
  rejected=$((rejected + 1))
done
printf 'all %d invalid AST fixtures rejected safely\n' "$rejected"
