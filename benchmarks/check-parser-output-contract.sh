#!/bin/sh
set -eu

benchmark_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
project_dir=$(dirname -- "$benchmark_dir")
compiler=${COIL_COMPILER:-coil}
mkdir -p "$project_dir/target"
work=$(mktemp -d "$project_dir/target/parser-output-contract.XXXXXX")
trap 'rm -rf "$work"' EXIT HUP INT TERM

reject() {
  name=$1
  diagnostic=$2
  {
    printf '%s\n' '(module parser-output-contract)'
    printf '%s\n' '(import "experiments.react-hir-frontend.output" :use [specialize-output])'
    cat
  } >"$work/$name.coil"
  if "$compiler" check "$work/$name.coil" >"$work/$name.log" 2>&1; then
    printf 'invalid output contract compiled: %s\n' "$name" >&2
    exit 1
  fi
  if ! rg -Fq "$diagnostic" "$work/$name.log"; then
    cat "$work/$name.log" >&2
    printf 'missing diagnostic for %s: %s\n' "$name" "$diagnostic" >&2
    exit 1
  fi
}

reject malformed-actions 'output actions must be a vector' <<'COIL'
(specialize-output false [] (output value))
COIL
reject malformed-action 'output action expects' <<'COIL'
(specialize-output [(action)] [] (output value))
COIL
reject duplicate-action 'duplicate output action' <<'COIL'
(specialize-output [(action value [] 1) (action value [] 2)] [] (output value))
COIL
reject duplicate-parameter 'duplicate output parameter/local' <<'COIL'
(specialize-output [(action value [x x] 1)] [] (output value 1 2))
COIL
reject invalid-parameter 'output parameter/local must be a symbol' <<'COIL'
(specialize-output [(action value [1] 1)] [] (output value 1))
COIL
reject duplicate-local 'duplicate output parameter/local' <<'COIL'
(specialize-output [(action value [] [x x] 1)] [] (output value))
COIL
reject shadowed-parameter 'output local must not shadow an action parameter' <<'COIL'
(specialize-output [(action value [x] [x] x)] [] (output value 1))
COIL
reject malformed-role 'output role expects' <<'COIL'
(specialize-output [] [(emit)] 1)
COIL
reject duplicate-role 'duplicate output parser role' <<'COIL'
(specialize-output [] [(emit a) (emit b)] 1)
COIL
reject unknown-action 'output backend does not implement action: missing' <<'COIL'
(specialize-output [] [] (output missing))
COIL
reject action-arity 'output action argument count does not match' <<'COIL'
(specialize-output [(action value [x] (output-argument x))] [] (output value))
COIL
reject unknown-parameter 'unknown output parameter' <<'COIL'
(specialize-output [(action value [] (output-argument missing))] [] (output value))
COIL
reject unknown-role 'unknown output parser role' <<'COIL'
(specialize-output [(action value [] (output-role missing))] [] (output value))
COIL
reject unbound-placeholder 'output template placeholder outside an action' <<'COIL'
(specialize-output [] [] (output-argument missing))
COIL
reject invalid-compiler 'output action expects' <<'COIL'
(specialize-output [(action-compiler value [] 17)] [] (output value))
COIL
reject compiler-arity 'output action argument count does not match' <<'COIL'
(specialize-output [(action-compiler value [input] undefined-compiler)] [] (output value))
COIL
reject duplicate-compiler 'duplicate output action' <<'COIL'
(specialize-output [(action value [] 0) (action-compiler value [] undefined-compiler)] [] (output value))
COIL

reject recursive-action 'recursive output action expansion exceeds 64 levels' <<'COIL'
(specialize-output [(action recur [] (output recur))] [] (output recur))
COIL

"$compiler" expand "$project_dir/src/experiments/react-hir-frontend/direct_parser.coil" \
  >"$work/direct.expanded.coil"
if rg -q '\((output|output-argument|output-role)[[:space:]]' "$work/direct.expanded.coil"; then
  printf '%s\n' 'output-tier form survived compile-time specialization' >&2
  exit 1
fi
printf '%s\n' '18 invalid output contracts rejected; no output-tier forms survive expansion'
"$compiler" expand "$project_dir/src/experiments/react-hir-frontend/ast_parser.coil" \
  >"$work/ast.expanded.coil"
if rg -q '\((output|output-argument|output-role)[[:space:]]' "$work/ast.expanded.coil"; then
  printf 'output-tier form survived AST expansion\n' >&2
  exit 1
fi
printf 'native AST expansion also contains no output-tier forms\n'
