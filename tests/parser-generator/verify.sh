#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$root"
compiler=${COIL_COMPILER:-coil}
case "$compiler" in
  /*) ;;
  */*) compiler="$root/$compiler" ;;
  *) compiler=$(command -v "$compiler") ;;
esac
export COIL_COMPILER="$compiler"
node tests/parser-generator/check-boundaries.mjs
node tests/parser-generator/check-simd-sharing.mjs
node tests/parser-generator/generate-identifier-grammar.mjs --check
mkdir -p "$root/target"
test_output=$(mktemp -d "$root/target/parser-generator-verification.XXXXXX")
node tests/parser-generator/run-tests.mjs "$compiler" "$test_output"
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 generator_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 recognizer_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 value_sequence_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 lookahead_fold_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 separated_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 repetition_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 span_commit_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 lexeme_capture_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 fold_until_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 name_scope_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 byte_class_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 byte_set_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 byte_simd_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../../../tests/parser-generator/simd_output_policy_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 inline_cost_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 reachability_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 reachable_lowering_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 lexer_specialization_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 choice_dispatch_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 prefix_guard_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 finite_program_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 utf8_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 tokenizer_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 token_cursor_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 scoping_test.coil --debug-checks --sanitize=address)
(cd src/experiments/react-hir-frontend && "$compiler" test --jobs 1 --meta-opt=0 -O0 primary_dispatch_rules_test.coil --debug-checks --sanitize=address)
(cd src/experiments/react-hir-frontend && "$compiler" test --jobs 1 --meta-opt=0 -O0 function_expression_rules_test.coil --debug-checks --sanitize=address)
(cd src/experiments/react-hir-frontend && "$compiler" test --jobs 1 --meta-opt=0 -O0 arrow_rules_test.coil --debug-checks --sanitize=address)
(cd src/experiments/react-hir-frontend && "$compiler" test --jobs 1 --meta-opt=0 -O0 arrow_head_rules_test.coil --debug-checks --sanitize=address)
node tests/parser-generator/check-invalid.mjs
node tests/parser-generator/check-value-sequence.mjs
node tests/parser-generator/check-tokenizer.mjs
node tests/parser-generator/tokenizer-differential.mjs
node tests/parser-generator/generated-grammars.mjs
node tests/parser-generator/utf8-differential.mjs
node tests/parser-generator/identifier-classes.mjs
node tests/parser-generator/identifier-names.mjs
node tests/parser-generator/identifier-names.mjs --escapes
node tests/parser-generator/identifier-names.mjs --token
node tests/parser-generator/identifier-names.mjs --word
node tests/parser-generator/string-prefix.mjs
node tests/parser-generator/template-prefix.mjs
node tests/parser-generator/large-grammar.mjs
mkdir -p target
"$compiler" build src/experiments/parser-generator/demo.coil -o target/parser-generator-demo
node tests/parser-generator/differential.mjs target/parser-generator-demo
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../../../tests/parser-generator/loop_hir_scope_test.coil --debug-checks --sanitize=address)

(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 bracket_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 interval_guard_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../../../tests/parser-generator/declaration_scope_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../../../tests/parser-generator/try_hir_scope_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../../../tests/parser-generator/for_hir_scope_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../../../tests/parser-generator/postfix_probe_test.coil --debug-checks --sanitize=address)

(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../../../tests/parser-generator/iterator_hir_scope_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 lexeme_probe_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 observed_fold_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../../../tests/parser-generator/logical_hir_scope_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../react-hir-frontend/tree_output_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 lexer_selection_guard_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../react-hir-frontend/statement_dispatch_rules_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../react-hir-frontend/ts_module_statement_rules_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../react-hir-frontend/module_attribute_rules_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../react-hir-frontend/text_value_test.coil --debug-checks --sanitize=address)
COIL_COMPILER="$compiler" node tests/parser-generator/text-value-differential.mjs
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../react-hir-frontend/pratt_output_test.coil --debug-checks --sanitize=address)
(cd src/experiments/parser-generator && "$compiler" test --jobs 1 --meta-opt=0 -O0 ../react-hir-frontend/pratt_rules_test.coil --debug-checks --sanitize=address)
