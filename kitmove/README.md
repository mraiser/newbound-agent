# Agent in the kit-move suite

Agent moves onto Newbound's shared UI kit (`app:header`, `app.ui`, the
tokens, the two looks Graphite and Half-Light). Newbound's kit-move suite
(`tools/kitmove/` in mraiser/newbound) proves that the move loses nothing.
Newbound's repo never names this library, so the app's part of the suite
lives here:

- `kitmove.json`: the app's config: the root control (`agent.agent`) and the
  controls it mounts (`agent.chat`, `agent.plan`, `agent.stage`), the docs, the
  library and where its built dylib is, and the commands the contract step may
  call (they only read).
- `agent.mjs`: the browser tasks. They click through the real page in
  headless Chrome, on disposable sandboxes with no AI model: the model's
  answers are faked in the page (`agent.llm.chat_llm` and `agent.llm.ask_llm`
  answered by the task), so the chat, its tool cells and the typed confirm run
  for real with known replies, and nothing reaches a real model.
- `ledgers/`: what the page does, taken from `origin/master` e158cd4 (with
  Newbound's master 00b4175f) before any work on the move.
  - `agent.json`: features (from `docs/guide.md`), code review, contracts.
  - `agent.scan.json`: the code scan.
  - `agent.md`: the readable view.
  - `agent.baseline.json`: calls and screens.

## Run it

From a Newbound checkout with a release build:

1. Build the `agent` dylib with the same flowlang as the host. Its
   `agent/src/api.rs` is builder-written and ignored: make it with
   `newbound rebuild` in a checkout that has this library (`tools/setup.sh`
   does), or copy it from one.

   ```bash
   (cd <this repo>/agent && cargo build --release --features=serde_support)
   ```

2. Run the suite:

   ```bash
   KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py run agent
   KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py check agent --before origin/master --app-before origin/master
   ```

`check` compares the app's `origin/master` (before) with this checkout
(after). Use `--app-before` and `--app-after` to pick other refs or folders.
The Plan task makes an empty `kb` library first, as a fresh install has one
(`tools/setup.sh` step 3b); nothing of a real brain is used.
