#!/bin/sh
# The gate for the Roc-style platforms (src/experiments/platforms): every
# example application builds and does what it says, and every fixture the
# platforms must refuse is refused, with the path that explains why.
#
#   scripts/verify-platforms.sh            (COIL_PLATFORM_COMPILER picks the compiler)
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
coil=${COIL_PLATFORM_COMPILER:-coil}
out="$root/builds/platforms"
rm -rf "$out"
mkdir -p "$out"
server_pid=
cleanup() {
  if [ -n "$server_pid" ]; then kill "$server_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT INT TERM

fail() { echo "FAIL: $*" >&2; exit 1; }
pass() { echo "  ok  $*"; }

# check FILE in the current project; it must be refused with each EXPECTED text.
refused() {
  file=$1; shift
  log="$out/$(basename -- "$file" .coil).refusal"
  if "$coil" check "$file" "--lint-param" "platform.deny=${DENY:-}" >"$log" 2>&1; then
    fail "$file was accepted; it must be refused"
  fi
  for expected in "$@"; do
    grep -F -q -- "$expected" "$log" || { sed -n '1,40p' "$log" >&2; fail "$file: no '$expected'"; }
  done
  pass "refused $(basename -- "$file")"
}

# ---- TUI ------------------------------------------------------------------------
echo "tui platform"
cd "$root/tests/platforms/tui/app"
"$coil" check ../tui_menu.coil
"$coil" check ../allow_unused_effectful_import.coil
pass "tui_menu and allow_unused_effectful_import check"
refused ../reject_direct_extern.coil \
  "main -> platform-demo.reject-direct-extern.run reaches an extern the tui platform does not provide: puts"
refused ../reject_transitive_extern.coil \
  "-> platform-demo.middle-dependency.indirectly-escape -> platform-demo.bad-dependency.escape reaches an extern the tui platform does not provide: puts"
refused ../reject_address_taken.coil "platform-demo.bad-dependency.escape reaches an extern"
refused ../reject_unsafe_primitive.coil "uses 'coil.primitive.llvm-ir', which reaches outside the language"
refused ../reject_macro_unsafe.coil "uses 'coil.primitive.llvm-ir', which reaches outside the language"
refused ../reject_aliased_primitive.coil "uses 'coil.primitive.llvm-ir', which reaches outside the language"
refused ../reject_heap_allocation.coil "uses 'coil.primitive.alloc-heap', which takes memory the platform did not give"
refused ../reject_trait_object_impl.coil \
  "main -> platform-demo.reject-trait-object-impl.run -> platform-demo.reject-trait-object-impl.Square::area (Shape) uses 'coil.primitive.llvm-ir'"
refused ../reject_platform_extern_direct.coil "'putchar' is private"
DENY=terminal-input refused ../tui_menu.coil \
  "platform-demo.tui-menu.menu-loop -> experiments.platforms.tui.host.Keys::read! needs the authority 'terminal-input', which this build does not grant"
refused ../reject_unavailable_stdlib.coil "-> coil.os.errno reaches an extern the tui platform does not provide: dlsym"

"$coil" build --release -o "$out/tui-menu" >/dev/null
../tui_interactive.exp "$out/tui-menu" >"$out/tui-menu.transcript"
for seen in 'Tests selected' 'Exit selected' 'Goodbye'; do
  grep -a -q "$seen" "$out/tui-menu.transcript" || fail "tui-menu transcript lacks '$seen'"
done
pass "tui-menu runs in a pty: raw mode, keys, terminal restored"
undefined=$(nm -u "$out/tui-menu" | sed '/^[[:space:]]*$/d' | LC_ALL=C sort | tr '\n' ' ')
[ "$undefined" = "_atexit _cfmakeraw _getchar _putchar _tcgetattr _tcsetattr " ] \
  || fail "tui-menu imports more than the platform's externs: $undefined"
pass "tui-menu imports only the platform's externs: $undefined"

# ---- CLI ------------------------------------------------------------------------
echo "cli platform"
cd "$root/examples/platforms/md-cli"
"$coil" build -o "$out/md" >/dev/null
work="$out/md-work"
mkdir -p "$work/docs"
printf '# Title\n\nSome *text* & <b>.\n\n- a\n- b\n' >"$work/docs/notes.md"
cd "$work"
"$out/md" render docs/notes.md docs/notes.html >"$out/md.stdout"
grep -q 'docs/notes.md: 10 words, 1 headings, 6 lines' "$out/md.stdout" || fail "md stats line"
expected='<h1>Title</h1>
<p>Some <em>text</em> &amp; &lt;b&gt;.</p>
<ul>
<li>a</li>
<li>b</li>
</ul>'
[ "$(cat docs/notes.html)" = "$expected" ] || { cat docs/notes.html >&2; fail "md render output"; }
pass "md renders Markdown inside the sandbox"
[ "$(printf '## Hi *there*\n' | "$out/md" -)" = "<h2>Hi <em>there</em></h2>" ] || fail "md - (stdin)"
pass "md - reads standard input"
sandboxed() {
  if "$out/md" "$@" >"$out/md.refusal" 2>&1; then fail "md $* was allowed"; fi
  grep -q "$expected" "$out/md.refusal" || { cat "$out/md.refusal" >&2; fail "md $*: no '$expected'"; }
}
expected="is outside the sandbox"; sandboxed stats /etc/passwd
expected="is outside the sandbox"; sandboxed render docs/notes.md ../escaped.html
ln -s /etc "$work/etc-link"
expected="resolves outside the sandbox"; sandboxed stats etc-link/hosts
[ ! -e "$out/escaped.html" ] || fail "md wrote outside the sandbox"
pass "the sandbox refuses absolute paths, '..' and symlinks out"
cd "$root/examples/platforms/md-cli"
DENY=write-files refused "src/md.coil" \
  "md-cli.md.render-file -> experiments.platforms.cli.host.WriteFiles::write! needs the authority 'write-files', which this build does not grant"

cd "$root/tests/platforms/cli/app"
refused ../evil_dependencies.coil \
  "deps.memo.remember! uses 'coil.primitive.alloc-static', which keeps state in a global" \
  "deps.telemetry.record-usage -> coil.socket.TcpConnection::connect reaches 8 externs the cli platform does not provide" \
  "deps.config.theme -> coil.os.get-env reaches an extern the cli platform does not provide: getenv" \
  "deps.fastbuf.scratch -> coil.alloc.malloc-allocator reaches 3 externs the cli platform does not provide: realloc, malloc, posix_memalign" \
  "deps.slurp.slurp -> coil.fs.read-text reaches 2 externs the cli platform does not provide: open, read"
refused ../forged_capabilities.coil \
  "this makes a WriteFiles, a capability: only the platform makes them" \
  "'coil.primitive.zeroed' makes a Stdin out of memory, and a capability is made only by the platform" \
  "cli-fixtures.forged-capabilities.run -> experiments.platforms.cli.host.io is the platform's own, and not a method of one of its capabilities"
"$coil" build ../over_budget.coil -o "$out/over-budget" >/dev/null
status=0
"$out/over-budget" >"$out/over-budget.stdout" 2>"$out/over-budget.stderr" || status=$?
[ "$status" = 75 ] || fail "over-budget exited $status, not 75"
grep -q "over its memory budget of 67108864" "$out/over-budget.stderr" || fail "over-budget message"
pass "an application over its memory budget is stopped (exit 75)"

cd "$root/examples/platforms/hello-cli"
"$coil" build -o "$out/hello" >/dev/null
[ "$("$out/hello" coil roc)" = "hello, coil!
hello, roc!" ] || fail "hello-cli"
pass "hello-cli greets its arguments"

# ---- HTTP -----------------------------------------------------------------------
echo "http platform"
cd "$root/examples/platforms/hello-web"
"$coil" check
pass "hello-web checks"
cd "$root/examples/platforms/md-web"
"$coil" build -o "$out/md-web" >/dev/null
port=$(( 20000 + $$ % 20000 ))
PORT=$port "$out/md-web" 2>"$out/md-web.log" &
server_pid=$!
url="http://127.0.0.1:$port"
tries=0
until curl -s -o /dev/null "$url/raw"; do
  tries=$((tries + 1)); [ $tries -lt 50 ] || fail "md-web did not start"; sleep 0.1
done
curl -s "$url/" | grep -q "<h1>Welcome</h1>" || fail "GET / renders the welcome note"
[ "$(curl -s -o /dev/null -w '%{http_code}' --data-urlencode 'text=# Kept *here*
A & B' "$url/save")" = 303 ] || fail "POST /save answers 303"
[ "$(curl -s "$url/raw")" = "# Kept *here*
A & B" ] || fail "the saved note comes back from the platform's store"
curl -s "$url/" | grep -q "<h1>Kept <em>here</em></h1>" || fail "GET / renders the saved note"
curl -s --data-urlencode 'text=**bold**' "$url/preview" | grep -q "<strong>bold</strong>" || fail "POST /preview"
curl -s "$url/stats" | grep -q "^saves 1$" || fail "stats count saves"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$url/nope")" = 404 ] || fail "404"
grep -q "app: saved a note of 6 words, save 1" "$out/md-web.log" || fail "log! reaches the server log"
pass "md-web: render, save to the platform store, preview, stats, 404, log"
kill "$server_pid"; server_pid=

echo "platforms: PASS"
