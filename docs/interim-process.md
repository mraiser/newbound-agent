# The Interim Process — working on newbound until the agent takes over

**Status: reviewed — all §7 decisions made by the owner** (2026-08-09). This supersedes
the loop described in this repo's CLAUDE.md ("WHERE THE CODE LIVES",
2026-07-29). Facts marked **[verified]** were checked in source or on disk on
2026-08-09; everything else is proposal.

The goal it serves: the `agent` library eventually provides the LLM harness
*inside* newbound, enabling direct, complex edits from within the framework.
The interim process should converge on that — every session should leave the
in-newbound harness stronger, not run parallel to it.

---

## 0. What changed, in one paragraph

The old loop (hand-rolled Python JSON-RPC driver → canonical store → commit
`data/` → `export-bench.py` → second commit in a second repo for review →
disposable verify) was built around three constraints that no longer exist:

1. **MCP is a platform capability now.** `newbound mcp` dispatches to
   `flowlang::mcp` — the server ships in the flowlang crate (`flowmcp`),
   documented in its README, and the missing-param abort is fixed upstream as
   of flowlang 0.3.30 (wrappers validate declared params inside the panic
   guard). The Python glue and the local patch are both obsolete.
2. **The editing surface is on safe ground.** The write API is `dev.code`
   (43 commands), compiled **statically into `newbound_core`** — the
   "upserting onto the dylib the server is running from" hazard is gone for
   the editing commands themselves.
3. **The understanding-management layer is in-store.** `kb` (claims with
   provenance and source content hashes), the archivist
   (`log_turn`/`consolidate`/`queue_status`), and `dev.code.remember` exist.
   Knowledge no longer needs to accrete as markdown changelogs.

---

## 1. Repositories

### `newbound` (upstream, mraiser/newbound)
Canon for the platform: `newbound_core`, the static-rooted libraries
(`app`, `dev`, `peer`, `security`, `flow`), flowlang/ndata as crates.

**The push rule, as amended by the owner (2026-08-09):** on the owner's
own sessions and repos, work lands on a working branch, never directly on
master — and **nothing merges to master without his express permission**.
**Amended again (2026-12-29): that branch is the checkout's CURRENT branch.**
A session never creates a branch, a clone, or a worktree to hold a change;
the owner only sees what is on the current branch of the repos registered
in `dev.git`. At most the session warns him that the branch holds unrelated
changes. Disposable copies are for running mutating tests only — the commits
go on the current branch of the live checkout. (The old absolute
never-push-to-`mraiser/*` rule remains in force for Alex's sessions.)
A brand-new repo's *initial* push is the one exception: there is no
master to protect yet.

### `newbound-agent` (mraiser/newbound-agent — the durable home of the harness)
Contains everything that is the agent's, not the platform's:

- `data/agent/`, `data/kb/` — the store libraries (journals travel inside
  them automatically).
- `agent/`, `kb/` — the generated FFI crates, **tracked** so the Rust is
  reviewable as ordinary source (see §3).
- `tools/scratch-seed/` — the seed a fresh instance copies its own
  scratch library from; scratch itself is **instance-local, never in git**
  (below).
- `docs/` — the agent/process docs (this doc, agent design material).
  The platform-feature docs (scene-facet, flow3d, flowlang-format) are
  **offered upstream** into newbound's `docs/` via a mirror branch —
  split by subject (decided).
- `tools/` — the smoke battery, `scratch-instance.md`, the validator.
  The smokes stay here **for now**; revisit whether any move upstream
  once the new workflow has proven out (decided).

**The scratch pattern (owner's rule, 2026-11-10 - supersedes the tracked
skeleton):** scratch is instance-local. It is never linked into this repo,
nothing of it is tracked, and it is never pushed. `tools/overlay.sh`
copies `tools/scratch-seed` (meta.json, the controls index, the crate
scaffold) to the checkout's own `data/scratch` and `scratch/` when they
are absent, and replaces a legacy symlink into this repo with a real
local copy. Later mentions of a committed scratch skeleton or of
skip-worktree on it describe the retired arrangement.

---

## 2. The session loop

**Setup** (once per environment):

1. Check out newbound (upstream or mirror branch) + overlay `newbound-agent`.
2. `cargo build --release --features=serde_support` at the root; build the
   `agent`/`kb` dylibs (`cargo build --release` in each; add
   `python_runtime` where needed).
3. Register the store as a native MCP server — `.mcp.json` in the checkout:

   ```json
   {
     "mcpServers": {
       "newbound": {
         "command": "./target/release/newbound",
         "args": ["mcp"]
       }
     }
   }
   ```

   Every store command is then a first-class tool call — schemas from
   `tools/list`, permission-gated by the coding harness, no driver scripts.
   This is the load-bearing alignment: the outer harness (Claude Code
   today) and the in-newbound notebook agent use the **same tool surface**,
   so every improvement to `dev.code`'s commands, descs, and errors
   improves both at once.

   **Tool exposure (decided):** the agent works from a **starter subset**
   of commands — the read family plus the journaled workhorses — and
   discovers the rest on demand (`search_commands` and describe-style
   lookup). Every command stays reachable; none but the starters are
   preloaded. This mirrors the tool model the bench notebook already
   established (default set + discovery meta-tools), so the two harnesses
   converge here too.

**Authoring** — writes go through platform commands, never through the
store's files (unchanged rule). Where the edit lands decides the rhythm:

| Target | Mechanism | Restart? **[verified]** |
|---|---|---|
| Facets (js/html/css/scene/flow/data) in any library | `dev.code` patch/write commands | never — served from the store |
| Rust commands in `agent`, `kb`, `scratch` | `upsert_command` (compiles internally) | **no** — a successful compile hot-reloads the dylib synchronously: OK means the new code is executable now |
| Rust commands in `newbound_core`-rooted libs (`app`, `dev`, `peer`, `security`, `flow`), incl. `dev.code` itself | upsert → compile → host rebuild | **yes** — static rlib, restart the process |
| A **new** FFI crate (new root) | `newlib` → `add_control` → `activate_lib` | **no** — loaded live from store metadata; activate answers "OK: \<lib\> is live" |

The hot path is verified end to end: `initialize_all_commands` hands off
to `flowlang::hotswap::start`, which discovers FFI roots from the store's
meta.json files (`root` + `cargo.ffi`), loads each dylib from a fresh temp
copy, and rewrites `RUST_COMMANDS` — old generations are deliberately
never unloaded, so a reload under a running thread is safe (the thread
finishes on the old, still-mapped code). An FFI-rooted `compile` reloads
synchronously before answering; a std-only mtime poller (~2s tick,
`NEWBOUND_FFI_POLL_MS`, two-tick quiesce) backstops out-of-band cargo
builds and first appearances. flowlang's `tools/list` walks the store
fresh per request and `tools/call` does `Command::lookup` per call. New
libraries and new commands appear and new code runs inside one
long-running `newbound mcp` process; `docs/ffi-dynamic-loading.md` is the
full design and verification record.

Disciplines that ride along: fill `desc` at creation (`tools/list` omits
blank-desc commands — desc *is* discovery, and it is also the curation
lever for what the model sees); mutating work runs against disposable
instances only; no production code in scratch.

**Verification** — unchanged and proven: disposable instance from a tar
copy of the checkout, the smoke battery, the validator. Runs in-sandbox
without the owner's time; his hardware stays necessary only for live
promotion, real peers, and GPU measurements.

**Deliverable** — one commit per unit of work, carrying `data/` changes
**and** the regenerated crate src together (the compile step produces both;
committing them together is the drift guard). Commit messages name the
touched `lib.ctl` pairs. The owner pulls `newbound-agent` (agent-side work)
or the platform checkout (platform-side work) — in both cases on the
checkout's current branch (§1, the push rule), never on a branch made for
the change.

---

## 3. Review without export

The export mirror is dead. Review happens directly on the repo, because the
store was never opaque in *content*, only in *addressing*:

- **Rust** is generated in full under each crate's `src/`
  (`agent/src/agent/<ctl>/<cmd>.rs`) — ordinary reviewable source, tracked.
- **Facets** are plain sibling files with real extensions on disk
  (`<id>.js`, `<id>.html`, `<id>.css`, `<id>.flow`, `<id>.memory`,
  `_patches`) **[verified]** — `git diff data/` already shows full readable
  content.
- **Records** are single-line JSON — one `.gitattributes` textconv entry
  (pretty-print) makes those diffs readable.
- **id → name**: a shard path doesn't say "dev.shelf's js facet". A tiny
  lookup helper (or simply naming touched controls in the commit message)
  closes the last gap. If it ever deserves more, the `_patches` journals
  already record old/new for every write — a `changes_since` command
  rendering a digest from them is the platform-native version, per "never
  waste LLM cycles on something derivable procedurally".

---

## 4. Context and memory

- **Thin primer.** CLAUDE.md shrinks to a page: hard rules, this loop,
  pointers. The 60KB session chronicle it replaced is history, not primer;
  what in it still matters gets distilled into `kb` claims (with sources
  and hashes, so staleness is detectable) and monthly rollups
  (`kb.m2026-07` is already the shape).
- **Procedural brief.** A `kb` command assembles doctrine + workflow +
  staleness-checked claims into one markdown pack. The recall-layer work
  already injects a pack into `chat_llm`'s system message; the *same* pack
  is what a coding session reads at start. One brain, two mouths.
- **Sessions deposit back.** `remember` and `log_turn` are ordinary MCP
  tools now. Findings and doctrine-grade corrections land in `kb` *during*
  the session; turns worth keeping go through `log_turn` so the archivist
  consolidates them regardless of which harness drove. This is the step
  that makes the interim *accumulate toward* the in-newbound agent instead
  of running parallel to it: when the notebook agent takes over more work,
  it inherits the memory the interim built.

---

## 5. The ramp

Framed as capabilities, the seam is further along than the old docs
suggest:

| Capability | Where it lives |
|---|---|
| Tool surface (`dev.code`, MCP) | **in-platform** ✔ |
| Context assembly (kb / syspack) | **in-platform** ✔ |
| Memory formation (archivist, `remember`) | **in-platform** ✔ |
| Loop driver (planning, multi-step, judgment) | outer harness, for now |
| Execution environment (cargo, browsers, disposables) | outer harness, for now |
| Model quality | chat_llm → local model; frontier via the outer harness |

Interim division of labor: the outer harness drives complex multi-step work
*through* the platform's own tools and deposits into the platform's own
memory; the notebook agent handles in-app asks and grows one loop
capability at a time (the archivist's queue is a natural seed for
task-shaped work). When stronger models are wanted inside the notebook,
`chat_llm`'s provider boundary is the place — an OpenAI-compatible endpoint
or a thin bridge both fit behind it without changing the harness around it.

---

## 6. Retirements and syncs (housekeeping, not yet done)

- Retire: `export-bench.py`, `nbtransport.py`, the HTTP era of
  `install-bench.py`, `patches/flowlang-missing-param-abort.patch` (fixed
  upstream 0.3.30+), the bench CLAUDE.md chronicle (distill → kb).
- ~~Sync~~ **Done (2026-08-09)**: upstream master and the agent crates
  are all at flowlang 0.3.31 / ndata 0.3.17 (0.3.17 fixes the JSON
  parser rejecting negative numbers — flow diagrams with nodes at
  negative coordinates depend on it). The mirror is superseded rather
  than synced. It was **not cosmetic [verified]**: on the mirror's 0.3.28, a missing declared param
  on a static (newbound_core) command still panics uncaught and kills the
  `newbound mcp` process — the overlay probe demonstrated it live; the
  0.3.30+ builder's wrapper guard is the fix, which upstream's rebuild
  already carries.

**Executed and verified 2026-08-09** (this session): the agent repo was
carved (agent + kb + skeletal scratch + docs + tools, 178 files), the
mirror-side removal staged on `claude/newbound-workflow-review-eotm2p`
with `.mcp.json` added, and the symlink overlay proven end to end —
`tools/overlay.sh` linked six paths, host + all three dylibs built through
the links, and `tools/overlay-probe.py` passed 7/7 against `newbound mcp`:
libraries discovered through symlinks (129 tools incl. all 43 `dev-code-*`),
a static command executed a real store read, and the agent FFI dylib
dispatched through the overlay. (kb lists no tools by design — it is a
data-only library.)

---

## 7. Decisions (all made by the owner, 2026-08-09)

1. **Overlay: symlinks** — side-by-side agent repo checkout, symlinked
   into the newbound tree; enumeration verified symlink-safe (§1).
2. **Scratch skeleton**: meta.json + empty controls index + crate
   scaffold committed once, then `data/scratch/`, `scratch/`, and
   `runtime/scratch/` gitignored wholesale, with skip-worktree on the
   tracked files so even their runtime mutations go untracked (§1).
3. **Docs: split by subject** — platform-feature docs offered upstream
   via a mirror branch; agent/process docs live in the agent repo (§1).
4. **Smokes: stay in the agent repo for now** — revisit once the new
   workflow is established and proven (§1).
5. **MCP gating: status quo for the interim** — no server-side
   allowlist; curation is blank-desc omission plus the harness's
   per-call permissioning plus the disposable-instance rule. The agent
   works from a starter subset of commands with search/discovery of the
   rest (§2).
