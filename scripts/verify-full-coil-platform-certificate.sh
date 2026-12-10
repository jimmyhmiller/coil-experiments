#!/bin/sh
set -eu

project_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
certificate=${1:-"$project_root/builds/full-coil-platform/certificate.txt"}
artifact_dir=$(CDPATH= cd -- "$(dirname -- "$certificate")" && pwd)

field() {
  key=$1
  value=$(sed -n "s/^${key}=//p" "$certificate")
  if [ -z "$value" ]; then
    echo "certificate is missing field: $key" >&2
    exit 1
  fi
  printf '%s\n' "$value"
}

require_equal() {
  label=$1
  expected=$2
  actual=$3
  if [ "$expected" != "$actual" ]; then
    echo "certificate mismatch for $label" >&2
    echo "expected: $expected" >&2
    echo "actual:   $actual" >&2
    exit 1
  fi
}

require_equal format full-coil-platform-certificate-v3 "$(sed -n '1p' "$certificate")"
require_equal language ordinary-coil "$(field language)"
require_equal stdlib "$(field stdlib)" \
  "$(sed -n 's/^stdlib = "\(.*\)"$/\1/p' "$project_root/tests/platforms/full/app/Coil.toml")"
require_equal platform tui "$(field platform)"
require_equal grants '[write-byte,read-key,clear-screen,move-cursor,terminal-mode]' "$(field grants)"
compiler_path=$(field compiler-path)
if [ ! -x "$compiler_path" ]; then
  echo "certificate compiler is not executable: $compiler_path" >&2
  exit 1
fi
require_equal compiler-sha256 "$(field compiler-sha256)" \
  "$(shasum -a 256 "$compiler_path" | awk '{print $1}')"

cd "$project_root"
require_equal project-manifest "$(field project-manifest)" \
  "$(shasum -a 256 tests/platforms/full/app/Coil.toml | awk '{print $1}')"
require_equal checker-engine "$(field checker-engine)" \
  "$(shasum -a 256 src/experiments/platforms/confine.coil | awk '{print $1}')"
require_equal policy "$(field policy)" \
  "$(shasum -a 256 src/experiments/platforms/full/policy.coil | awk '{print $1}')"
require_equal platform-api "$(field platform-api)" \
  "$(shasum -a 256 src/experiments/platforms/full/tui.coil | awk '{print $1}')"
require_equal application "$(field application)" \
  "$(shasum -a 256 tests/platforms/full/tui_menu.coil | awk '{print $1}')"
require_equal dependency "$(field dependency)" \
  "$(shasum -a 256 tests/platforms/full/tui_text.coil | awk '{print $1}')"
require_equal binary "$(field binary)" \
  "$(shasum -a 256 "$artifact_dir/tui-menu" | awk '{print $1}')"
require_equal interactive-transcript "$(field interactive-transcript)" \
  "$(shasum -a 256 "$artifact_dir/interactive.stdout" | awk '{print $1}')"

actual_undefined=$(nm -u "$artifact_dir/tui-menu" | sed '/^[[:space:]]*$/d' | LC_ALL=C sort)
actual_libraries=$(otool -L "$artifact_dir/tui-menu" | tail -n +2 | awk '{print $1}' | LC_ALL=C sort)
require_equal undefined '[_atexit,_cfmakeraw,_getchar,_putchar,_tcgetattr,_tcsetattr]' "$(field undefined)"
require_equal artifact-undefined '_atexit
_cfmakeraw
_getchar
_putchar
_tcgetattr
_tcsetattr' "$actual_undefined"
require_equal libraries '[/usr/lib/libSystem.B.dylib]' "$(field libraries)"
require_equal artifact-libraries '/usr/lib/libSystem.B.dylib' "$actual_libraries"
require_equal positive-checks '[tui-menu,unused-effectful-import]' "$(field positive-checks)"
require_equal negative-checks \
  '[direct-extern,transitive-extern,unsafe-primitive,macro-unsafe,aliased-primitive,heap-allocation,address-taken,trait-object-impl,platform-private-extern,unavailable-stdlib]' \
  "$(field negative-checks)"

echo 'full Coil platform certificate: VALID'
