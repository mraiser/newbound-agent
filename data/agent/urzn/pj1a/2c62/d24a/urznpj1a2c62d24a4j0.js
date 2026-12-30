// agent.pagechat: the Agent's chat in any app's header drawer (the header
// add-on in data/agent/_ASSETS/header.json; app:header mounts it on the
// first open and keeps it, with the chat, between opens).
// A turn is agentloop's chatTurn with the Agent app's tools and gates, plus
// a [CONTEXT] message from ui.context() (and the page's .nb-viewctx when it
// has one), only the parts "It sees" still lists. The chat is saved as an
// Agent session (app.write to runtime + session_touch, like the chat's
// doPersist) with data.from = where it started; Open in Agent goes on with
// it there (agent#session=<id>).
var me = this;
var ME = document.getElementById(me.UUID);

me.ready = function () {
  const ui = document.body.ui;
  const loop = ME.querySelector('[data-control="agent:agentloop"]').api;
  const root = ME.querySelector(".pc");
  const seesEl = root.querySelector(".pc-sees");
  const logEl = root.querySelector(".pc-log");
  const setupEl = root.querySelector(".pc-setup");
  const compEl = root.querySelector(".pc-comp");
  const input = root.querySelector(".pc-input");
  const sendBtn = root.querySelector(".pc-send");
  const clipBtn = root.querySelector(".pc-clip");
  const menuEl = root.querySelector(".pc-menu");
  const trayEl = root.querySelector(".pc-tray");
  const bigEl = root.querySelector(".pc-big");
  const savedEl = root.querySelector(".pc-saved");
  const fileInput = root.querySelector(".pc-file");

  const jsonP = (c, v) => new Promise((res) => json(c, v, res));
  const invokeP = (l, c, m, a) => new Promise((res) => invokeCommand(l, c, m, a, res));

  // ── small helpers ──────────────────────────────────────────────────────
  const SVG = {
    agent: '<path d="M9 18.5H6.5L3 21V6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5V16a2.5 2.5 0 0 1-2.5 2.5H14"/><path d="m12 7.2 1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8L8 11.2l2.8-1.2Z"/>',
    app: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    page: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
    item: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/>',
    trail: '<circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="5.5" r="2"/><path d="M7.5 18.5H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6.5"/>',
    help: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5Z"/><path d="M5 20.5A2.5 2.5 0 0 1 7.5 18H19v3H7.5"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    chevu: '<path d="m6 15 6-6 6 6"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/>',
    retry: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  };
  const icon = (n) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + SVG[n] + "</svg>";
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(cls, words, onClick, ic) {
    const b = el("button", cls);
    b.type = "button";
    if (ic) b.insertAdjacentHTML("beforeend", icon(ic));
    if (words) b.append(words);
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }
  const fmtSize = (n) => n < 1024 ? `${n} B`
    : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;
  const hhmm = (t) => { const d = new Date(t); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); };
  const words = (slug) => { const s = String(slug || "").replace(/[-_]+/g, " ").trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ""; };
  const userP = async () => {
    const r = await jsonP("../security/current_user", null);
    return r && r.status === "ok" ? (r.data ?? null) : null;
  };
  const userName = (u) => (u && (u.username || u.id || u.displayname)) || "anonymous";
  const signedIn = (u) => !!(u && Array.isArray(u.groups) && u.groups.length);

  // ── what it sees: ui.context(), in chips ───────────────────────────────
  // Each chip is one part of the [CONTEXT] message. × leaves a part out for
  // this page (its address) until "Add back"; nothing is sent until Send.
  const removed = new Set();   // "<app>#<address>|<chip>"
  let seesOpen = false, more = null;
  function readCtx() {
    let c = null;
    try { c = ui && ui.context ? ui.context() : null; } catch (e) { c = null; }
    if (!c) c = { app: (location.pathname.split("/")[1] || ""), title: document.title, address: "", params: {}, item: [], trail: [], help: null, page: {} };
    let snap = [];
    try {
      const vc = document.querySelector(".nb-viewctx");
      if (vc && vc.api && vc.api.snapshot) snap = vc.api.snapshot() || [];
    } catch (e) { snap = []; }
    c.viewctx = snap;
    return c;
  }
  const pageKey = (c) => c.app + "#" + (c.address || "");
  const appName = (c) => c.title || words(c.app) || "this app";
  const itemWords = (c) => (c.item || []).map((x) => x.label).filter(Boolean).join(" ▸ ");
  const shortName = (c) => { const it = c.item || []; return (it.length && it[it.length - 1].label) || appName(c); };
  function chipsOf(c) {
    const list = [];
    const addr = c.app + (c.address ? "#" + c.address : "");
    list.push({ k: "app", i: "app", l: appName(c),
      more: () => { const d = el("div"); d.append(el("b", null, appName(c)), ", app id "); d.append(el("span", "pc-mono", c.app)); d.append("."); return d; } });
    list.push({ k: "page", i: "page", l: c.address ? addr : "Page address",
      more: () => { const d = el("div"); d.append("Where you are: "); d.append(el("span", "pc-mono", addr)); return d; } });
    if ((c.item || []).length) list.push({ k: "item", i: "item", l: itemWords(c),
      more: () => { const d = el("div"); d.append("Open now: ", el("b", null, [appName(c), itemWords(c)].join(" ▸ "))); return d; } });
    if ((c.trail || []).length > 1) list.push({ k: "trail", i: "trail", l: "How you got here",
      more: () => { const d = el("div", null, "The pages you opened in this tab, oldest first:"); const ol = el("ol");
        c.trail.slice(-6).forEach((s) => { const li = el("li"); li.append(el("span", "pc-mono", s.app + (s.address ? "#" + s.address : "")), " " + (s.t ? hhmm(s.t) : "")); ol.appendChild(li); });
        d.appendChild(ol); return d; } });
    if (c.help) list.push({ k: "help", i: "help", l: "Help: " + words(c.help),
      more: () => { const d = el("div"); d.append("The help section for this page: ", el("b", null, words(c.help)), ". The same place ? opens."); return d; } });
    const facts = Object.keys(c.page || {});
    if (facts.length || c.viewctx.length) list.push({ k: "screen", i: "screen", l: "What’s on screen",
      more: () => { const d = el("div", null, "What this page tells the agent about itself: ");
        d.append(el("span", "pc-mono", facts.concat(c.viewctx.map((p) => p.label || p.key)).join(", "))); return d; } });
    return list;
  }
  function included(c) { const k = pageKey(c); return chipsOf(c).filter((x) => !removed.has(k + "|" + x.k)); }
  function drawSees() {
    const c = readCtx(), all = chipsOf(c), list = included(c);
    seesEl.replaceChildren();
    seesEl.classList.toggle("open", seesOpen);
    if (!seesOpen) {
      const names = list.map((x) => x.l);
      const sum = !names.length ? "Nothing from this page"
        : names.length <= 2 ? names.join(", ") : names.slice(0, 2).join(", ") + " and " + (names.length - 2) + " more";
      const f = btn("pc-fold", null, () => { seesOpen = true; drawSees(); seesEl.querySelector(".pc-fold").focus(); });
      f.setAttribute("aria-expanded", "false");
      f.append(el("span", "nb-mlabel", "It sees"), el("span", "pc-sm", sum));
      f.insertAdjacentHTML("beforeend", icon("chev"));
      seesEl.appendChild(f);
      return;
    }
    const lb = el("div", "pc-lb");
    const f = btn("pc-fold", null, () => { seesOpen = false; more = null; drawSees(); seesEl.querySelector(".pc-fold").focus(); });
    f.setAttribute("aria-expanded", "true");
    f.append(el("span", "nb-mlabel", "It sees"));
    f.insertAdjacentHTML("beforeend", icon("chevu"));
    lb.append(f, el("span", "pc-tip", "Sent only with your question"));
    seesEl.appendChild(lb);
    if (!list.length) seesEl.appendChild(el("p", "pc-none", "Nothing from this page. Add what it should see."));
    const chips = el("div", "pc-chips");
    for (const x of list) {
      const ch = el("span", "pc-chip" + (more === x.k ? " on" : ""));
      ch.dataset.chip = x.k;
      const lb = btn("pc-cl", null, () => { more = more === x.k ? null : x.k; drawSees(); const n = seesEl.querySelector('[data-chip="' + x.k + '"] .pc-cl'); if (n) n.focus(); }, x.i);
      lb.appendChild(el("span", "pc-lt", x.l));
      lb.title = x.l;
      lb.setAttribute("aria-expanded", String(more === x.k));
      const rm = btn("pc-x", null, () => { removed.add(pageKey(c) + "|" + x.k); if (more === x.k) more = null; drawSees(); const f = seesEl.querySelector(".pc-cl, .pc-add"); if (f) f.focus(); }, "close");
      rm.setAttribute("aria-label", "Don’t send " + x.l);
      rm.title = "Don’t send this";
      ch.append(lb, rm);
      chips.appendChild(ch);
    }
    if (all.length > list.length) {
      chips.appendChild(btn("pc-chip pc-add", list.length ? "Add back" : "Add", () => {
        const k = pageKey(c); all.forEach((x) => removed.delete(k + "|" + x.k)); drawSees();
      }, "add"));
    }
    seesEl.appendChild(chips);
    const open = list.find((x) => x.k === more);
    if (open) { const m = el("div", "pc-more"); m.appendChild(open.more()); seesEl.appendChild(m); }
  }
  // the [CONTEXT] message: only the chips still listed
  function contextText(c) {
    const on = new Set(included(c).map((x) => x.k));
    const out = ["The user has this chat open in a drawer beside a Newbound page. What they chose to send about it:"];
    if (on.has("app")) out.push(`- App: ${appName(c)} (app id ${c.app})`);
    if (on.has("page")) {
      out.push(`- Page address: ${c.app}${c.address ? "#" + c.address : ""}`);
      if (c.params && Object.keys(c.params).length) out.push(`- Address params: ${JSON.stringify(c.params)}`);
    }
    if (on.has("item")) out.push(`- Open now: ${itemWords(c)}`);
    if (on.has("trail")) out.push("- How they got here, oldest first: " + c.trail.map((s) => s.app + (s.address ? "#" + s.address : "")).join(" → "));
    if (on.has("help")) out.push(`- The help section for this page: ${c.help}`);
    let txt = out.length > 1 ? out.join("\n") : "";
    if (on.has("screen")) {
      if (Object.keys(c.page || {}).length) txt += (txt ? "\n\n" : "") + "What the page says about itself:\n" + loop.clamp(JSON.stringify(c.page, null, 1), 4000);
      if (c.viewctx.length) { const b = loop.contextBlock(c.viewctx); if (b) txt += (txt ? "\n\n" : "") + b; }
    }
    return txt;
  }

  // ── the conversation ──────────────────────────────────────────────────
  // messages: what the model gets (system, [CONTEXT], turns, tool calls);
  // transcript: the Agent app's cells ({kind: user | agent | tool, text, …}),
  // so the session opens there as it does here.
  let messages = [], transcript = [], sessId = null, storedTitle = null, fromInfo = null;
  let turnBusy = false, saveChain = Promise.resolve(), saveErr = "";
  const attachments = [];   // {file, url (a picture's preview)}
  const PAGE_SHELL = `Right now you are speaking through the Agent's page chat: a drawer beside another Newbound app's page, opened from the header every app shares. The [CONTEXT] message says which app and page the user is on, what is open there and how they got there: only the parts they chose to send. Answer about that page, in plain words, short and concrete; when unsure, say so rather than inventing how the app behaves.
Your tool calls show as one-line notes in the drawer, and mutating commands stop for the user's typed OK. Attached pictures of the page are what the user sees. The whole chat is saved as a session in the Agent app, where the user can go on with it.`;
  const TITLE_SYS = "You name chat sessions. Reply with the name only: 2 to 6 words, sentence case, no quotes, no full stop.";
  let addendumP = null;
  const ownerAddendum = () => addendumP || (addendumP = invokeP("app", "app", "read", { lib: "runtime", id: "agentchataddendum", nn_sessionid: null })
    .then((r) => (r && r.status === "ok" && r.data && typeof r.data.addendum === "string") ? r.data.addendum.trim() : "")
    .catch(() => { addendumP = null; return ""; }));
  let mcpTools = null;
  async function ensureCatalog() {
    if (mcpTools !== null) return mcpTools;
    const r = await loop.listTools();
    mcpTools = r && r.status === "ok" ? (r.tools ?? []) : [];
    return mcpTools;
  }
  const stripThink = (t) => String(t ?? "").replace(/<think>[\s\S]*?<\/think>\n?/g, "").trim();
  function sessTitle() {
    const first = transcript.find((c) => c.kind === "user");
    let t = String((first && (first.typed || first.text)) || "").split("[ATTACHED FILES")[0].replace(/\s+/g, " ").trim();
    if (!t) return first ? "Attached files" : "Untitled session";
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (t.length <= 48) return t;
    const cut = t.slice(0, 48), w = cut.replace(/\s+\S*$/, "");
    return w.length >= 24 ? w : cut;
  }
  function scrollEnd() { logEl.scrollTop = logEl.scrollHeight; }
  function drawEmpty() {
    logEl.replaceChildren();
    const c = readCtx();
    const box = el("div", "pc-empty");
    box.append(el("div", "pc-et", "Ask about " + shortName(c)),
      el("div", "pc-es", "It sees this page and how you got here, as listed above. It asks before it changes anything."));
    ["What is this page for?", "What can I do here?"].forEach((q) => {
      box.appendChild(btn("nb-btn secondary pc-sug", q, () => { input.value = q; send(); }));
    });
    logEl.appendChild(box);
  }
  function thumb(a) {
    if (a.url) { const i = el("img", "pc-thumb"); i.src = a.url; i.alt = a.file.name; i.title = a.file.name; return i; }
    const f = el("span", "pc-filechip");
    f.insertAdjacentHTML("beforeend", icon("file"));
    f.append(el("span", "pc-fn", a.file.name), el("small", null, fmtSize(a.file.size)));
    f.title = a.file.name;
    return f;
  }
  function drawMine(text, atts) {
    logEl.querySelector(".pc-empty")?.remove();
    const m = el("div", "pc-me");
    if (atts && atts.length) { const r = el("div", "pc-matt"); atts.forEach((a) => r.appendChild(thumb(a))); m.appendChild(r); }
    if (text) m.appendChild(el("div", "pc-bubble", text));
    logEl.appendChild(m);
    scrollEnd();
  }
  function aiHead(box) {
    const w = el("div", "pc-who");
    w.insertAdjacentHTML("beforeend", icon("agent"));
    w.appendChild(el("span", "nb-mlabel", "Agent"));
    box.appendChild(w);
  }
  function drawReply(text) {
    const box = el("div", "pc-ai");
    aiHead(box);
    const body = el("div", "pc-md");
    const t = stripThink(text);
    if (ui && ui.md) {
      body.appendChild(ui.md(t, { link: (href, label) => {
        if (!/^(https?:|\.\.?\/|#)/i.test(href)) return null;
        const a = el("a", null, label); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; } }));
    } else body.appendChild(el("p", null, t));
    box.appendChild(body);
    logEl.appendChild(box);
    scrollEnd();
    return box;
  }
  function drawThinking() {
    const box = el("div", "pc-ai pc-dim pc-thinking");
    aiHead(box);
    const line = el("span", "pc-tw", "Reading " + shortName(readCtx()));
    const dots = el("span", "pc-busy");
    dots.innerHTML = "<i></i><i></i><i></i>";
    box.append(line, dots);
    logEl.appendChild(box);
    scrollEnd();
    return { el: box, say: (w) => { line.textContent = w; } };
  }
  function drawError(text, retry) {
    const box = el("div", "pc-err");
    box.setAttribute("role", "alert");
    box.appendChild(el("p", null, text));
    const acts = el("div", "pc-acts");
    if (retry) acts.appendChild(btn("nb-btn secondary", "Try again", () => { box.remove(); retry(); }, "retry"));
    acts.appendChild(btn("nb-btn quiet", "Agent settings", () => openAgent("#tab=mind")));
    box.appendChild(acts);
    logEl.appendChild(box);
    scrollEnd();
    return box;
  }
  // ── tools: the Agent app's, with its gates; a typed OK in the drawer ────
  function toolNote(title, args, out) {
    const raw = String(out.output ?? "");
    transcript.push({ kind: "tool", error: !!out.error, title, args: JSON.stringify(args ?? {}),
      text: raw.length > 20000 ? loop.clamp(raw, 20000) : raw, time: Date.now() });
    const n = el("div", "pc-tool" + (out.error ? " err" : ""), (out.error ? "Didn’t run " : "Ran ") + title);
    n.title = title + " " + JSON.stringify(args ?? {});
    const busy = logEl.querySelector(".pc-thinking");
    logEl.insertBefore(n, busy || null);
    scrollEnd();
    persist();
  }
  function askOK(cmd, callText, args, again) {
    return new Promise((done) => {
      const box = el("div", "pc-conf");
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "The agent wants to run " + cmd);
      box.appendChild(el("div", "pc-ct", again ? `Run ${cmd} again?` : `The agent wants to run ${cmd}`));
      if (!again) box.appendChild(el("div", "pc-cs", `It may change something on this device. Type ${cmd} to allow it.`));
      box.appendChild(el("div", "pc-cm", callText + " " + loop.clamp(JSON.stringify(args ?? {}), 300)));
      let field = null;
      if (!again) {
        field = el("input", "nb-input");
        field.setAttribute("aria-label", "Type " + cmd + " to allow it");
        field.autocomplete = "off";
        field.spellcheck = false;
        box.appendChild(field);
      }
      // a ticked box lets this command run without asking for the rest of this chat (New chat asks again)
      const always = el("label", "nb-check-l pc-always");
      const tick = el("input", "nb-check");
      tick.type = "checkbox";
      always.append(tick, el("span", "", "Don’t ask again in this chat"));
      box.appendChild(always);
      const acts = el("div", "pc-acts");
      const finish = (ok) => {
        const keep = !!ok && tick.checked;
        always.remove();
        acts.replaceWith(el("div", "pc-done", !ok ? "Not allowed" : keep ? "Allowed for the rest of this chat" : "Allowed"));
        if (field) field.disabled = true;
        done(!ok ? false : keep ? "always" : true);
      };
      const yes = btn("nb-btn main", "Allow", () => finish(true));
      const no = btn("nb-btn quiet", "Not now", () => finish(false));
      if (field) {
        yes.disabled = true;
        field.addEventListener("input", () => { yes.disabled = field.value.trim() !== cmd; });
        field.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && field.value.trim() === cmd) { e.preventDefault(); finish(true); }
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
        });
      }
      acts.append(yes, no);
      box.appendChild(acts);
      const busy = logEl.querySelector(".pc-thinking");
      logEl.insertBefore(box, busy || null);
      scrollEnd();
      (field || yes).focus();
    });
  }
  let askConfirmed = new Set(), alwaysOK = new Set();
  async function execTool(call) {
    let args = {};
    try { args = call.arguments ? JSON.parse(call.arguments) : {}; } catch (e) { /* the raw string stays in the note */ }
    if (call.name === "find_tools") {
      const hits = loop.searchCatalog(await ensureCatalog(), args.query ?? "");
      toolNote("✳ find_tools", args, { output: hits.length ? hits.map((h) => `${h.name} [${h.gate}] — ${h.summary}`).join("\n") : "no matches" });
      return hits.length ? JSON.stringify(hits) : "No commands matched. Try different keywords, or list_commands on a likely control.";
    }
    if (call.name === "describe_tool") {
      const entry = (await ensureCatalog()).find((t) => t.name === args.name);
      toolNote("✳ describe_tool", args, { output: entry ? `${entry.name} [${loop.gateFor(entry.name, entry)}]` : "unknown tool", error: !entry });
      return entry ? JSON.stringify({ ...entry, gate: loop.gateFor(entry.name, entry) }) : `Unknown tool "${args.name}" — use find_tools to search the catalog.`;
    }
    let name = call.name;
    if (call.name === "call_command") {
      name = args.name;
      args = (args.args && typeof args.args === "object") ? args.args : {};
      const entry = (await ensureCatalog()).find((t) => t.name === name);
      if (!entry) { toolNote("✳ call_command", { name }, { error: true, output: "unknown tool" }); return `Unknown tool "${name}" — use find_tools to search the catalog.`; }
      const bad = loop.schemaComplaints(entry.inputSchema, args);
      if (bad) { toolNote("✳ call_command", { name, args }, { error: true, output: `arguments rejected: ${bad}` }); return `ARGUMENTS REJECTED for ${name}: ${bad}. Fix and call again.`; }
    }
    const target = loop.parseToolName(String(name || ""));
    if (!target) return `ERROR: tool name "${name}" is not lib-ctl-cmd shaped`;
    const callText = `${target.lib}.${target.ctl}.${target.cmd}`;
    const entry = (await ensureCatalog()).find((t) => t.name === name);
    if (loop.gateFor(name, entry) !== "auto" && !alwaysOK.has(target.cmd)) {
      const ok = await askOK(target.cmd, callText, args, askConfirmed.has(target.cmd));
      if (!ok) { toolNote(callText, args, { error: true, output: "denied by the user" }); return "DENIED: the user declined this action. Continue without it."; }
      askConfirmed.add(target.cmd);
      if (ok === "always") alwaysOK.add(target.cmd);
    }
    const env = await invokeP(target.lib, target.ctl, target.cmd, args);
    if (!env) { toolNote(callText, args, { error: true, output: "no answer" }); return "ERROR: no answer"; }
    const payload = env.status === "ok" ? (env.data ?? env.msg ?? env) : env.msg;
    const text = typeof payload === "string" ? payload : JSON.stringify(payload, null, 1);
    toolNote(callText, args, { error: env.status !== "ok", output: text });
    return env.status === "ok" ? loop.clamp(text, 4000) : `ERROR: ${env.msg}`;
  }

  // ── saving: an Agent session, like the chat's doPersist ────────────────
  async function doPersist() {
    if (!transcript.length) return;
    const u = (await userP()) ?? {};
    if (!sessId) {
      const r = await jsonP("../app/unique_session_id", null);
      const id = r && r.status === "ok" ? (r.data ?? r.msg) : null;
      if (id) sessId = String(id);
    }
    if (!sessId) { showSaved("Not saved: no session id"); return; }
    const data = { username: userName(u), title: storedTitle || sessTitle(), time: Date.now(),
      ...(fromInfo ? { from: fromInfo } : {}), messages, transcript };
    const rec = { lib: "runtime", id: sessId, readers: [], writers: [], data };
    let w = null;
    if (window.SOCK) w = await invokeP("app", "app", "write", { ...rec, nn_sessionid: null });
    if (!w || w.status !== "ok") {
      try {
        const res = await fetch("../app/write", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rec) });
        const h = await res.json();
        if (!w || (h && h.status === "ok")) w = h;
      } catch (e) { if (!w) w = { status: "err", msg: String((e && e.message) || e) }; }
    }
    if (w && w.status === "ok") {
      if (w.id) sessId = String(w.id);
      await invokeP("agent", "chat", "session_touch", { id: sessId });
      showSaved("");
    } else showSaved("Not saved: " + ((w && w.msg) || "the save failed"));
  }
  function showSaved(err) {
    saveErr = err;
    savedEl.textContent = err || "Saved in the Agent app";
    savedEl.title = err || "";
  }
  const persist = () => (saveChain = saveChain.then(doPersist, doPersist));
  async function nameSession(ask, reply) {
    const mine = transcript;
    await saveChain;
    const id = sessId;
    if (!id || transcript !== mine) return;
    let r = null;
    try {
      r = await invokeP("agent", "llm", "ask_llm", { system_prompt: TITLE_SYS,
        prompt: "Name this chat.\n\nFirst message:\n" + String(ask).slice(0, 700) + "\n\nFirst reply:\n" + String(reply).slice(0, 500) });
    } catch (e) { return; }
    if (!r || r.status !== "ok") return;
    let t = String((typeof r.data === "string" ? r.data : r.msg) || "").trim();
    if (!t || /^ERROR\b/.test(t)) return;
    t = (t.split("\n").find((l) => l.trim()) || "").trim().replace(/^(?:title|name)\s*:\s*/i, "")
      .replace(/^["'`*_\s]+|["'`*_\s]+$/g, "").replace(/[.!]+$/, "").replace(/\s+/g, " ").trim();
    if (t.length > 60) t = t.slice(0, 60).replace(/\s+\S*$/, "");
    if (!t) return;
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (transcript === mine && sessId === id) { storedTitle = t; persist(); }
    await invokeP("agent", "chat", "session_index", { op: "retitle", id, arg: t });
  }

  // ── attachments: 📎, drop, paste, pictures of the page ─────────────────
  const MAX = 20 * 1048576;
  function addFiles(list) {
    bigEl.hidden = true;
    for (const f of Array.from(list || [])) {
      if (!f || !f.size) continue;
      if (f.size > MAX) { bigEl.textContent = `${f.name} is ${fmtSize(f.size)}. The limit is 20 MB.`; bigEl.hidden = false; continue; }
      attachments.push({ file: f, url: /^image\//.test(f.type) ? URL.createObjectURL(f) : null });
    }
    drawTray();
  }
  function drawTray() {
    trayEl.replaceChildren();
    trayEl.hidden = !attachments.length;
    attachments.forEach((a, i) => {
      const w = el("span", "pc-att");
      w.appendChild(thumb(a));
      const rm = btn("pc-rm", null, () => { attachments.splice(i, 1); drawTray(); input.focus(); }, "close");
      rm.setAttribute("aria-label", "Remove " + a.file.name);
      w.appendChild(rm);
      trayEl.appendChild(w);
    });
    updateSend();
  }
  let uploadCmdId = null;
  async function uploadOne(file) {
    const b64 = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(",")[1] || "");
      r.onerror = () => rej(new Error(`cannot read ${file.name}`));
      r.readAsDataURL(file);
    });
    if (!uploadCmdId) {
      const ctlId = await new Promise((res) => lookupID("agent", "chat", res));
      const rec = await jsonP("../app/read", "lib=agent&id=" + encodeURIComponent(ctlId));
      const entry = (((rec || {}).data || {}).cmd || []).find((c) => c.name === "upload");
      if (!entry) throw new Error("the upload command is missing on agent.chat");
      uploadCmdId = entry.id;
    }
    const sid = window.sessionid || (typeof getSessionId === "function" ? getSessionId() : "");
    const res = await fetch("../app/exec?sessionid=" + encodeURIComponent(sid || ""), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lib: "agent", id: uploadCmdId, args: { filename: file.name, data_b64: b64 } }) });
    if (!res.ok) throw new Error(`upload of ${file.name}: HTTP ${res.status}`);
    const env = await res.json();
    const flat = env && env.data && typeof env.data === "object" ? env.data : env;
    if (!flat || flat.status !== "ok") throw new Error((flat && flat.msg) || `upload of ${file.name} failed`);
    return flat;
  }
  const texty = (f) => (f.type || "").startsWith("text/") || f.type === "application/json" ||
    /\.(txt|md|json|js|ts|css|html?|rs|py|toml|ya?ml|csv|log|sh|xml|svg|properties)$/i.test(f.name);
  async function uploadBatch(files) {
    const lines = ["[ATTACHED FILES — saved on this instance; open them with your tools]"], inlined = [], images = [];
    for (const f of files) {
      const r = await uploadOne(f);
      lines.push(`- ${r.path} (${f.type || "unknown type"}, ${fmtSize(f.size)})`);
      if (/\.(png|jpe?g|gif|webp)$/i.test(r.path)) images.push(r.path);
      if (f.size <= 32768 && texty(f)) { try { inlined.push(`--- ${f.name} (inlined) ---\n` + await f.text()); } catch (e) { /* path only */ } }
    }
    return { block: lines.join("\n") + (inlined.length ? "\n\n" + inlined.join("\n\n") : ""), images };
  }

  // A picture of the page, made here in the browser: the page's elements
  // copied with their computed styles into an SVG foreignObject, drawn on a
  // canvas. Nothing leaves this device for it. Only this Newbound's own
  // files (fonts, icons, pictures) are drawn; anything from elsewhere, a
  // video or a frame stays blank, and passwords are never copied.
  const urlCache = new Map();
  function dataUrl(u, base) {
    let abs;
    try { abs = new URL(u, base || location.href); } catch (e) { return Promise.resolve(null); }
    if (abs.protocol === "data:") return Promise.resolve(abs.href);
    if (abs.origin !== location.origin) return Promise.resolve(null);
    if (!urlCache.has(abs.href)) {
      urlCache.set(abs.href, fetch(abs.href, { credentials: "same-origin" })
        .then((r) => (r.ok ? r.blob() : null))
        .then((b) => (b && b.size < 4 * 1048576) ? new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(b); }) : null)
        .catch(() => null));
    }
    return urlCache.get(abs.href);
  }
  async function inlineUrls(text, base) {
    const re = /url\((?:&quot;|["'])?(.*?)(?:&quot;|["'])?\)/g, found = new Set();
    let m;
    while ((m = re.exec(text))) if (m[1] && !/^data:/.test(m[1])) found.add(m[1]);
    const got = {};
    for (const u of found) got[u] = await dataUrl(u.replace(/&amp;/g, "&"), base);
    return text.replace(re, (all, u) => (!u || /^data:/.test(u)) ? all : (got[u] ? "url(" + got[u] + ")" : "none"));
  }
  let fontsP = null;
  function fontCss() {
    if (fontsP) return fontsP;
    fontsP = (async () => {
      let out = "";
      for (const sh of Array.from(document.styleSheets)) {
        let rules;
        try { rules = sh.cssRules; } catch (e) { continue; }
        for (const r of Array.from(rules || [])) {
          if (r.type === 5 && out.length < 6 * 1048576) out += await inlineUrls(r.cssText, sh.href || location.href) + "\n";
        }
      }
      return out;
    })();
    return fontsP;
  }
  const SKIP = "script, style, link, noscript, template, iframe, video, audio, .nb-drawer, .nb-pop-scrim, .pc-area";
  async function pagePicture(box) {
    const W = document.documentElement.clientWidth, H = window.innerHeight;
    let css = "", n = 0;
    const styleOf = (cs) => { let s = ""; for (let i = 0; i < cs.length; i++) { const p = cs[i]; s += p + ":" + cs.getPropertyValue(p) + ";"; } return s; };
    const imgs = [];
    function copy(src) {
      if (src.nodeType === 3) return document.createTextNode(src.nodeValue);
      if (src.nodeType !== 1 || src.matches(SKIP)) return null;
      const cs = getComputedStyle(src);
      if (cs.display === "none") return null;
      let dst;
      if (src instanceof HTMLCanvasElement) {
        dst = document.createElement("img");
        try { dst.setAttribute("src", src.toDataURL()); } catch (e) { /* a canvas that can't be read stays blank */ }
      } else {
        dst = src.cloneNode(false);
        dst.removeAttribute("id");
        if (src instanceof HTMLImageElement && src.currentSrc) imgs.push([dst, src.currentSrc]);
        if (src instanceof HTMLInputElement) {
          if (src.type === "password") dst.setAttribute("value", "");
          else if (src.type === "checkbox" || src.type === "radio") { if (src.checked) dst.setAttribute("checked", ""); else dst.removeAttribute("checked"); }
          else dst.setAttribute("value", src.value);
        }
      }
      let st = styleOf(cs) + "animation:none;transition:none;";
      for (const pe of ["::before", "::after"]) {
        const ps = getComputedStyle(src, pe), c = ps.getPropertyValue("content");
        if (c && c !== "none" && c !== "normal") { const k = "pcq" + (n++); dst.classList.add(k); css += "." + k + pe + "{" + styleOf(ps) + "}\n"; }
      }
      dst.setAttribute("style", st);
      if (src instanceof HTMLTextAreaElement) { dst.textContent = src.value; return dst; }
      if (src instanceof HTMLCanvasElement || src instanceof HTMLImageElement || src instanceof HTMLInputElement) return dst;
      const sx = src.scrollLeft, sy = src.scrollTop;
      for (const ch of Array.from(src.childNodes)) {
        const c2 = copy(ch);
        if (!c2) continue;
        if ((sx || sy) && c2.nodeType === 1) c2.setAttribute("style", c2.getAttribute("style") + "translate:" + (-sx) + "px " + (-sy) + "px;");
        dst.appendChild(c2);
      }
      return dst;
    }
    const html = copy(document.documentElement);
    for (const [d, u] of imgs) { const v = await dataUrl(u); if (v) d.setAttribute("src", v); else d.removeAttribute("src"); d.removeAttribute("srcset"); }
    const st = document.createElement("style");
    st.textContent = (await fontCss()) + css;
    html.insertBefore(st, html.firstChild);
    html.setAttribute("style", html.getAttribute("style") + "width:" + W + "px;height:" + H + "px;overflow:hidden;");
    let xml = new XMLSerializer().serializeToString(html);
    xml = await inlineUrls(xml);
    const sc = Math.min(2, window.devicePixelRatio || 1);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (W * sc) + '" height="' + (H * sc) + '" viewBox="0 0 ' + W + " " + H + '">'  // design-ok: the page picture's own size, not an icon
      + '<foreignObject x="0" y="0" width="' + W + '" height="' + H + '">' + xml + "</foreignObject></svg>";
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await img.decode();
    const cv = document.createElement("canvas");
    cv.width = Math.round(box.w * sc);
    cv.height = Math.round(box.h * sc);
    const g = cv.getContext("2d");
    g.fillStyle = getComputedStyle(document.body).backgroundColor || "black";
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(img, box.x * sc, box.y * sc, box.w * sc, box.h * sc, 0, 0, cv.width, cv.height);
    return await new Promise((res, rej) => { try { cv.toBlob((b) => (b ? res(b) : rej(new Error("no picture"))), "image/png"); } catch (e) { rej(e); } });
  }
  // the page's part of the window: left of the drawer when it sits beside it
  function pageBox() {
    const W = document.documentElement.clientWidth, H = window.innerHeight;
    const d = ME.closest(".nb-drawer");
    const left = d && !d.classList.contains("nb-sheet") ? Math.round(d.getBoundingClientRect().left) : W;
    return { x: 0, y: 0, w: Math.max(1, Math.min(W, left)), h: H };
  }
  async function takePicture(box, name) {
    bigEl.hidden = false;
    bigEl.textContent = "Making the picture…";
    try {
      const blob = await pagePicture(box);
      bigEl.hidden = true;
      addFiles([new File([blob], name.replace(/[\\/:*?"<>|]+/g, " ").trim() + ".png", { type: "image/png" })]);
    } catch (e) {
      bigEl.hidden = false;
      bigEl.textContent = "This browser couldn’t make a picture of the page. Take a screenshot and paste it here (Ctrl V).";
    }
    input.focus();
  }
  function pickArea() {
    const pb = pageBox();
    const ov = el("div", "pc-area");
    ov.style.width = pb.w + "px";
    ov.appendChild(el("div", "pc-hint", "Drag over the part to send. Esc cancels."));
    document.body.appendChild(ov);
    let a = null, sel = null;
    const end = () => { ov.remove(); document.removeEventListener("keydown", onKey, true); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); end(); input.focus(); } };
    document.addEventListener("keydown", onKey, true);
    ov.addEventListener("pointerdown", (e) => {
      a = { x: e.clientX, y: e.clientY };
      sel = el("div", "pc-sel");
      ov.appendChild(sel);
      ov.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    ov.addEventListener("pointermove", (e) => {
      if (!a) return;
      const x = Math.max(0, Math.min(a.x, e.clientX)), y = Math.max(0, Math.min(a.y, e.clientY));
      const w = Math.min(pb.w - x, Math.abs(e.clientX - a.x)), h = Math.abs(e.clientY - a.y);
      a.r = { x, y, w, h };
      sel.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    });
    ov.addEventListener("pointerup", () => {
      const r = a && a.r;
      end();
      if (r && r.w > 12 && r.h > 12) takePicture(r, "Part of " + shortName(readCtx()));
      else input.focus();
    });
  }
  function menu(open) {
    menuEl.hidden = !open;
    clipBtn.setAttribute("aria-expanded", String(open));
    if (open) menuEl.querySelector("button").focus();
  }
  clipBtn.addEventListener("click", () => menu(menuEl.hidden));
  menuEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-att]");
    if (!b) return;
    menu(false);
    if (b.dataset.att === "file") fileInput.click();
    else if (b.dataset.att === "page") takePicture(pageBox(), "Picture of " + shortName(readCtx()));
    else pickArea();
  });
  // Escape closes the 📎 menu first, wherever the keyboard is (the drawer stays)
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menuEl.hidden) { e.preventDefault(); e.stopImmediatePropagation(); menu(false); clipBtn.focus(); }
  }, true);
  document.addEventListener("pointerdown", (e) => { if (!menuEl.hidden && !menuEl.contains(e.target) && !clipBtn.contains(e.target)) menu(false); }, true);
  fileInput.addEventListener("change", () => { addFiles(fileInput.files); fileInput.value = ""; input.focus(); });
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  root.addEventListener("dragover", (e) => { if (!hasFiles(e)) return; e.preventDefault(); root.classList.add("drag"); });
  root.addEventListener("dragleave", (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove("drag"); });
  root.addEventListener("drop", (e) => { if (!hasFiles(e)) return; e.preventDefault(); root.classList.remove("drag"); addFiles(e.dataTransfer.files); });
  input.addEventListener("paste", (e) => {
    const fs = Array.from((e.clipboardData && e.clipboardData.items) || []).filter((i) => i.kind === "file").map((i) => i.getAsFile()).filter(Boolean);
    if (fs.length) { e.preventDefault(); addFiles(fs); }
  });

  // ── a turn ────────────────────────────────────────────────────────────
  function updateSend() { sendBtn.disabled = turnBusy || (!input.value.trim() && !attachments.length); }
  function fit() { input.style.height = "auto"; input.style.height = Math.min(140, input.scrollHeight) + "px"; }
  input.addEventListener("input", () => { fit(); updateSend(); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
  input.addEventListener("focus", () => { if (!seesOpen) drawSees(); });
  sendBtn.addEventListener("click", () => send());
  compEl.querySelector(".pc-box").addEventListener("mousedown", (e) => { if (e.target.closest("button, textarea, input")) return; e.preventDefault(); input.focus(); });

  async function send() {
    let message = input.value.trim();
    const typed = message;
    if ((!message && !attachments.length) || turnBusy || !setupEl.hidden) return;
    turnBusy = true;
    updateSend();
    const u = await userP();
    if (!signedIn(u)) { drawError("You’re signed out, so nothing was sent. Sign in again; your words are still in the box."); turnBusy = false; updateSend(); return; }
    const c = readCtx();
    if (!fromInfo) fromInfo = { app: c.app, name: appName(c), address: c.address || "", item: itemWords(c), t: Date.now() };
    const batch = attachments.splice(0);
    let images = [];
    if (batch.length) {
      drawTray();
      try {
        const up = await uploadBatch(batch.map((a) => a.file));
        message = message ? message + "\n\n" + up.block : up.block;
        images = up.images;
      } catch (e) {
        attachments.unshift(...batch);
        drawTray();
        drawError("The attachment didn’t upload: " + (e.message || e) + ". Nothing was sent.");
        turnBusy = false; updateSend();
        return;
      }
    }
    input.value = ""; fit();
    drawMine(typed, batch);
    transcript.push({ kind: "user", text: message, typed, time: Date.now() });
    await runTurn(message, images, typed, contextText(c));
  }
  async function runTurn(message, images, typed, ctxText) {
    turnBusy = true;
    updateSend();
    const before = messages.length;
    const think = drawThinking();
    try {
      const core = await loop.corePrompt();
      const catalog = await ensureCatalog();
      const attached = loop.DEFAULT_TOOLS.filter((n) => catalog.some((t) => t.name === n));
      const tools = [...loop.META_TOOL_DEFS, ...loop.toolDefs(catalog, attached)];
      const addendum = (await ownerAddendum()).trim();
      if (!messages.length || messages[0].role !== "system") messages.unshift({ role: "system", content: "" });
      messages[0].content = core + "\n\n" + PAGE_SHELL + loop.TOOLS_PROMPT + (addendum ? "\n\nOWNER ADDENDUM\n" + addendum : "");
      if (ctxText) messages.push({ role: "user", content: "[CONTEXT]\n\n" + ctxText });
      const um = { role: "user", content: message };
      if (images.length) um.images = images;
      messages.push(um);
      persist();
      askConfirmed = new Set();
      const u = (await userP()) ?? {};
      const text = await loop.chatTurn({ messages, tools, execTool, venue: "chat", entity: userName(u),
        onRound: () => think.say("Using tools") });
      think.el.remove();
      messages.push({ role: "assistant", content: text });
      transcript.push({ kind: "agent", text, time: Date.now() });
      drawReply(text);
      persist();
      if (!storedTitle && transcript.filter((x) => x.kind === "user").length === 1) nameSession(typed || message, text);
      invokeP("agent", "archivist", "log_turn", { venue: "agent-app", ask: message.slice(0, 4000),
        reply: String(text ?? "").slice(0, 4000), tools: "", author: "agent-app" }).catch(() => {});
    } catch (e) {
      think.el.remove();
      const msg = String((e && e.message) || e || "the request failed");
      // this turn's messages go, so Try again sends it once; the question stays in the chat
      messages.splice(before + (before === 0 ? 1 : 0));
      if (/Key '(agent|VLLM_URL|VLLM_MODEL)' not found/.test(msg)) { notSetUp(true); }
      else drawError("Couldn’t get an answer: " + loop.clamp(msg, 300) + ". Your question is kept.", () => runTurn(message, images, typed, ctxText));
    }
    turnBusy = false;
    updateSend();
    if (setupEl.hidden) input.focus();
  }

  // ── not set up: the provider's required settings are empty ─────────────
  const REQ = { VLLM: ["VLLM_URL", "VLLM_MODEL"], OPENAI: ["OPENAI_MODEL"], ANTHROPIC: ["ANTHROPIC_MODEL"], GEMINI: ["GEMINI_MODEL"],
    OLLAMA: ["OLLAMA_MODEL"], REMOTE: ["LLM_REMOTE"], CUSTOM: ["LLM_CTL"], CLAUDECODE: [], LOCAL: [] };
  function notSetUp(on) {
    setupEl.hidden = !on;
    compEl.hidden = on;
  }
  async function checkSetup() {
    const r = await invokeP("agent", "model", "get_settings", {});
    if (!r || r.status !== "ok" || !r.data || !Array.isArray(r.data.settings)) return;   // can't tell: a turn will say
    const v = {};
    for (const s of r.data.settings) v[s.key] = String(s.value ?? "").trim() || String(s.default ?? "").trim();
    const arm = (v.LLM || "VLLM").toUpperCase();
    const need = REQ[arm] || [];
    notSetUp(need.some((k) => !v[k]));
  }
  function openAgent(hash) { if (ui && ui.go) ui.go("agent" + (hash || "")); else location.href = "../agent/index.html" + (hash || ""); }
  setupEl.querySelector(".pc-openagent").addEventListener("click", () => openAgent("#tab=mind"));

  // ── the drawer's head: + New chat and Open in Agent, before ✕ ───────────
  function newChat() {
    if (turnBusy) return;
    messages = []; transcript = []; sessId = null; storedTitle = null; fromInfo = null;
    alwaysOK = new Set();
    saveChain = Promise.resolve();
    attachments.splice(0); drawTray();
    input.value = ""; fit();
    bigEl.hidden = true;
    showSaved("");
    drawEmpty();
    input.focus();
  }
  async function openInAgent() {
    if (!transcript.length) { openAgent(""); return; }
    persist();
    await saveChain;
    if (sessId && !saveErr) openAgent("#session=" + encodeURIComponent(sessId));
  }
  function decorateHead() {
    const d = ME.closest(".nb-drawer");
    const h = d && d.querySelector(".nb-drawer-h");
    if (!h || h.querySelector(".pc-open")) return;
    const close = h.querySelector(":scope > .nb-ib:last-child");
    const nb = btn("nb-ib pc-hbtn pc-new", null, newChat, "add");
    nb.setAttribute("aria-label", "New chat");
    nb.title = "New chat";
    const ob = btn("nb-btn quiet pc-hbtn pc-open", null, openInAgent, "ext");
    ob.appendChild(el("span", "pc-ol", "Open in Agent"));
    ob.setAttribute("aria-label", "Open in Agent");
    ob.title = "Go on with this chat in the Agent app";
    h.insertBefore(nb, close);
    h.insertBefore(ob, close);
  }
  function opened() {
    decorateHead();
    drawSees();
    checkSetup().then(() => { if (setupEl.hidden && ME.closest(".nb-drawer")) input.focus(); else if (!setupEl.hidden) setupEl.querySelector(".pc-openagent").focus(); });
  }
  document.addEventListener("nb-header-addon", (e) => {
    if (e.detail && e.detail.id === "agent.chat" && e.detail.open) setTimeout(opened, 0);
  });
  window.addEventListener("hashchange", () => { if (ME.isConnected && ME.closest(".nb-drawer")) { drawSees(); if (!transcript.length) drawEmpty(); } });

  drawEmpty();
  showSaved("");
  updateSend();
  opened();
  me.api = { newChat, send: (t) => { input.value = t; fit(); return send(); }, session: () => sessId, context: () => contextText(readCtx()) };
  ME.api = me.api;
};
