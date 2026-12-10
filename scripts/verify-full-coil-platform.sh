#!/bin/sh
set -eu

project_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
coil_bin=${COIL_PLATFORM_COMPILER:-coil}
output_dir="$project_root/builds/full-coil-platform"
project_dir="$project_root/tests/platforms/full/app"
mkdir -p "$output_dir"
cd "$project_dir"

expect_rejection() {
  source_file=$1
  expected=$2
  diagnostic="$output_dir/$(basename -- "$source_file").diagnostic"
  if "$coil_bin" check "$source_file" >"$diagnostic" 2>&1; then
    echo "expected platform rejection, but check succeeded: $source_file" >&2
    exit 1
  fi
  if ! grep -q "$expected" "$diagnostic"; then
    echo "rejection did not contain the required diagnostic: $expected" >&2
    sed -n '1,80p' "$diagnostic" >&2
    exit 1
  fi
}

"$coil_bin" check ../tui_menu.coil
"$coil_bin" check ../allow_unused_effectful_import.coil

stdlib_profile=$(sed -n 's/^stdlib = "\(.*\)"$/\1/p' Coil.toml)

expect_rejection ../reject_direct_extern.coil "reaches the extern 'platform-demo.reject-direct-extern.puts'"
expect_rejection ../reject_transitive_extern.coil 'indirectly-escape -> platform-demo.bad-dependency.escape -> platform-demo.bad-dependency.puts reaches the extern'
expect_rejection ../reject_unsafe_primitive.coil "uses the unsafe primitive 'coil.primitive.llvm-ir'"
expect_rejection ../reject_macro_unsafe.coil "main uses the unsafe primitive 'coil.primitive.llvm-ir'"
expect_rejection ../reject_aliased_primitive.coil "main uses the unsafe primitive 'coil.primitive.llvm-ir'"
expect_rejection ../reject_heap_allocation.coil "uses the unsafe primitive 'coil.primitive.alloc-heap'"
expect_rejection ../reject_address_taken.coil 'main -> platform-demo.bad-dependency.escape -> platform-demo.bad-dependency.puts reaches the extern'
expect_rejection ../reject_trait_object_impl.coil "impl Shape area uses the unsafe primitive 'coil.primitive.llvm-ir'"
expect_rejection ../reject_platform_extern_direct.coil "'putchar' is private"
if [ "$stdlib_profile" = hermetic ]; then
  expect_rejection ../reject_unavailable_stdlib.coil "namespace 'coil.os' is unavailable under stdlib profile 'hermetic'"
else
  expect_rejection ../reject_unavailable_stdlib.coil "reaches the extern 'coil.libc.dlsym', outside the platform"
fi

binary="$output_dir/tui-menu"
"$coil_bin" build --release -o "$binary"

../tui_interactive.exp "$binary" >"$output_dir/interactive.stdout"
grep -a -q 'Exit selected' "$output_dir/interactive.stdout"
grep -a -q 'Tests selected' "$output_dir/interactive.stdout"
grep -a -q 'Goodbye' "$output_dir/interactive.stdout"

undefined="$output_dir/tui-menu.undefined"
nm -u "$binary" | sed '/^[[:space:]]*$/d' | LC_ALL=C sort >"$undefined"
printf '_atexit\n_cfmakeraw\n_getchar\n_putchar\n_tcgetattr\n_tcsetattr\n' \
  >"$output_dir/tui-menu.undefined.expected"
cmp "$output_dir/tui-menu.undefined.expected" "$undefined"

libraries="$output_dir/tui-menu.libraries"
otool -L "$binary" | tail -n +2 | awk '{print $1}' | LC_ALL=C sort >"$libraries"
printf '/usr/lib/libSystem.B.dylib\n' >"$output_dir/tui-menu.libraries.expected"
cmp "$output_dir/tui-menu.libraries.expected" "$libraries"

certificate="$output_dir/certificate.txt"
cd "$project_root"
compiler_path=$(command -v "$coil_bin")
{
  echo 'full-coil-platform-certificate-v3'
  echo 'language=ordinary-coil'
  echo "stdlib=$stdlib_profile"
  echo 'platform=tui'
  echo 'grants=[write-byte,read-key,clear-screen,move-cursor,terminal-mode]'
  echo "compiler-path=$compiler_path"
  echo "compiler=$($coil_bin --version | head -n 1)"
  echo "compiler-sha256=$(shasum -a 256 "$compiler_path" | awk '{print $1}')"
  echo "project-manifest=$(shasum -a 256 tests/platforms/full/app/Coil.toml | awk '{print $1}')"
  echo "checker-engine=$(shasum -a 256 src/experiments/platforms/confine.coil | awk '{print $1}')"
  echo "policy=$(shasum -a 256 src/experiments/platforms/full/policy.coil | awk '{print $1}')"
  echo "platform-api=$(shasum -a 256 src/experiments/platforms/full/tui.coil | awk '{print $1}')"
  echo "application=$(shasum -a 256 tests/platforms/full/tui_menu.coil | awk '{print $1}')"
  echo "dependency=$(shasum -a 256 tests/platforms/full/tui_text.coil | awk '{print $1}')"
  echo "binary=$(shasum -a 256 "$binary" | awk '{print $1}')"
  echo 'undefined=[_atexit,_cfmakeraw,_getchar,_putchar,_tcgetattr,_tcsetattr]'
  echo 'libraries=[/usr/lib/libSystem.B.dylib]'
  echo "interactive-transcript=$(shasum -a 256 "$output_dir/interactive.stdout" | awk '{print $1}')"
  echo 'positive-checks=[tui-menu,unused-effectful-import]'
  echo 'negative-checks=[direct-extern,transitive-extern,unsafe-primitive,macro-unsafe,aliased-primitive,heap-allocation,address-taken,trait-object-impl,platform-private-extern,unavailable-stdlib]'
} >"$certificate"

scripts/verify-full-coil-platform-certificate.sh "$certificate"

tampered="$output_dir/certificate.tampered.txt"
sed 's/^binary=.*/binary=invalid/' "$certificate" >"$tampered"
if scripts/verify-full-coil-platform-certificate.sh "$tampered" \
    >"$output_dir/tamper.diagnostic" 2>&1; then
  echo 'tampered certificate was accepted' >&2
  exit 1
fi

echo 'full Coil platform confinement: PASS'
echo "certificate: $certificate"
