// Agent: what a person does on the page, as tasks Newbound's kit-move suite
// (mraiser/newbound tools/kitmove) clicks through. Each task names the guide's
// features it proves (ledgers/agent.json). Tasks find things by role and
// visible name, so they run unchanged before and after the move onto the kit;
// where the move changes a control's role (the header's tabs and ? become the
// kit's buttons and link), a helper takes both.
//
// The sandboxes have no AI model, and must not reach one: the model's answers
// are faked in the page (agent.llm.chat_llm and agent.llm.ask_llm answered by
// the task), so the chat, its tool cells and the typed confirm run for real
// with known replies. A task that changes the device gets a group of its own
// (fresh sandboxes).
//
// Run from a Newbound checkout:
//   KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py run agent

import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const core = process.env.KITMOVE_CORE_APPS;
const { themeGroups, themeTasks } = await import(pathToFileURL(join(core, 'themes.mjs')).href);

const CORE = ['app', 'dev', 'security'];
const P = { apps: CORE, peer: true };
const { ownui, ...themeRules } = themeGroups;

export const groups = {
  main: { A: P },
  chat: { A: P },
  tools: { A: P },
  sessions: { A: P },
  groups: { A: P },
  savefail: { A: P },
  memory: { A: P },
  prompts: { A: P },
  mind: { A: P },
  plan: { A: P },
  phone: { A: P },
  fork: { A: P },
  forkmine: { A: P },
  forkwait: { A: P },
  pagechat: { A: P },
  pageturn: { A: P },
  pagesees: { A: P },
  pageattach: { A: P },
  pageopen: { A: P },
  pagehelp: { A: P },
  pagelooks: { A: P },
  ...themeRules,
};

const PAGE = '/agent/index.html';

// The page with the alerts ask put away (on the kit it's the header's banner,
// before the move the older floating card), once the chat's message box is in.
async function home(t, hash = '', opts = {}) {
  await t.open(PAGE + hash, { settle: 1500, ...opts });
  if (await t.has('button', 'Not now')) await t.click('button', 'Not now');
  // the page's first view: the message box; on a phone after the move, the session list
  await t.until(async () => (await t.has('textbox', 'Message the agent')) || (await t.has('textbox', 'Search sessions')), 'the page', 20000);
}
// On a phone after the move the list comes first: New session opens the chat.
async function toChat(t) {
  if (!(await t.has('textbox', 'Message the agent'))) await t.click('button', 'New session');
  await t.find('textbox', 'Message the agent');
}
// A header tab: a tab before the move, the kit header's button after it.
async function tab(t, name) {
  if (await t.has('tab', name)) await t.click('tab', name);
  else await t.click('button', name);
  await t.sleep(1200);
}
// ? : a button opening "About Agent" before, the kit header's Help link after.
async function openHelp(t) {
  if (await t.has('button', 'Help')) await t.click('button', 'Help');
  else await t.click('link', 'Help');
}
// The model's answers, faked: each chat_llm call takes the next answer of the
// list (the last one repeats); ask_llm (the session's name) answers `title`.
const text = (content) => ({ status: 'ok', data: { kind: 'text', content } });
const toolCall = (name, args, id = 'c1') => ({ status: 'ok', data: { kind: 'tool_calls',
  tool_calls: [{ id, name, arguments: JSON.stringify(args || {}) }],
  assistant_message: { role: 'assistant', content: '', tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } }] } } });
async function model(t, answers, title = 'Test session') {
  await t.intercept([
    { cmd: 'agent.chat_llm', action: 'fulfill', seq: answers },
    { cmd: 'agent.ask_llm', action: 'fulfill', body: { status: 'ok', data: title } },
  ]);
}
async function say(t, words) {
  await t.click('textbox', 'Message the agent');
  await t.page.type(words);
  await t.sleep(200);
  await t.press('Enter');
}
const threadHas = (t, words) => t.eval(`(document.querySelector('.ag-thread')||{innerText:''}).innerText.includes(${JSON.stringify(words)})`);
async function reply(t, words, timeout = 20000) {
  await t.until(() => threadHas(t, words), 'the reply “' + words + '” in the thread', timeout);
}
// A session's row in the list: its title first.
const row = (title) => new RegExp('^' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
// What the page shows: its message for an older Newbound, or its own first
// view (the chat's message box). The header alone doesn't count.
const pageState = (t) => async () => (await t.eval(`/needs a newer Newbound/.test(document.body.innerText)`)) ? 'message'
  : ((await t.has('textbox', 'Message the agent')) ? 'works' : null);
const onKit = (t) => t.eval(`!!document.querySelector('[data-control^="app:header"]')`);
// Fork from here, under the message holding these words: point at the message
// (its meta row's words show on pointing), then click it. A new feature, so it
// has no "before" to match and finds the message by its text.
const msgPoint = (words, sel) => `(()=>{const m=[...document.querySelectorAll('.ag-msg')].find(e=>e.querySelector('.ag-cell-body').innerText.includes(${JSON.stringify(words)})); if(!m) return null; return __km.point(m.querySelector(${JSON.stringify(sel)}));})()`;
async function forkFrom(t, words) {
  const at = await t.eval(msgPoint(words, '.ag-cell'));
  t.expect(at, 'no message with “' + words + '”');
  await t.page.hover(at.x, at.y);
  await t.sleep(300);
  const pt = await t.eval(msgPoint(words, '.ag-cell-fork'));
  t.expect(pt, 'no Fork from here under “' + words + '”');
  await t.page.mouse(pt.x, pt.y);
  await t.sleep(900);
}
// KITMOVE_FORK_THEME=half-light: the Fork tasks pick that theme first (for its pictures),
// the way the You menu does (app.ui's ui.theme)
async function forkTheme(t) {
  const id = process.env.KITMOVE_FORK_THEME;
  if (!id) return;
  await t.eval(`(document.body.ui||{}).theme.set(${JSON.stringify(id)})`);
  await t.until(() => t.eval(`document.documentElement.getAttribute('data-theme')===${JSON.stringify(id)}`), 'the theme ' + id);
  await t.sleep(600);
}
// what the faked model was last sent (its messages), as text
async function lastAsk(t) {
  const f = (await t.page.faked()).filter((x) => /chat_llm/.test(String(x.cmd)));
  return f.length ? JSON.stringify(f[f.length - 1].params) : '';
}
const focused = (t) => t.eval(`(()=>{const a=document.activeElement; return a ? (__km.name(a)||a.tagName) : ''})()`);

// ---- Agent in every screen: helpers
// The header's right side as drawn, left to right
const HDR_ORDER = `(() => {
  const r = document.querySelector('.nb-hdr .nb-hdr-right');
  const name = (e) => e.matches('.nb-hdr-gear') ? 'settings' : e.matches('.nb-hdr-help') ? 'help' : e.matches('.nb-hdr-addon') ? (e.dataset.addon === 'agent.chat' ? 'agent' : 'addon')
    : e.matches('.nb-hdr-bell') ? 'bell' : e.matches('.nb-you') ? 'you' : /(^|\\s|-)vsep(\\s|$)/.test(e.className) ? 'line' : null;
  return [...r.querySelectorAll('*')].filter((e) => name(e) && e.getClientRects().length > 0)
    .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map(name).join(' ');
})()`;
async function pageOpen(t, path) {
  await t.open(path, { settle: 1500 });
  await t.until(() => t.eval(`!!document.querySelector('.nb-hdr .nb-hdr-gear')`), 'the header', 15000);
  if (await t.has('button', 'Not now')) { await t.click('button', 'Not now'); await t.sleep(300); }
}
// a model is set up (Anthropic with a model name); the answers are faked by model()
async function setUp(t, answers, title = 'Test session') {
  await t.intercept([{ cmd: 'agent.get_settings', action: 'fulfill', body: { status: 'ok', data: { settings: [{ key: 'LLM', value: 'ANTHROPIC', default: 'VLLM' }, { key: 'ANTHROPIC_MODEL', value: 'kitmove-model', default: '' }] } } },
    ...(answers ? [{ cmd: 'agent.chat_llm', action: 'fulfill', seq: answers }, { cmd: 'agent.ask_llm', action: 'fulfill', body: { status: 'ok', data: title } }] : [])]);
}
async function openChat(t) {
  await t.click('button', 'Agent', { settle: 1200 });
  await t.find('dialog', 'Agent');
  await t.until(() => t.eval(`!!document.querySelector('.nb-drawer .pc')`), 'the page chat in the drawer', 15000);
  await t.sleep(400);
}
async function ask(t, words) {
  await t.click('textbox', 'Ask the agent');
  await t.page.type(words);
  await t.sleep(200);
  await t.press('Enter');
}

export const tasks = [
  // ---------------------------------------------------------------- one device, nothing changed
  {
    id: 'empty', group: 'main', features: ['AGENT-09', 'AGENT-20'],
    title: 'A first visit: no sessions yet, the message box, Send faded while the box is empty, the tabs, ⚙ and ?',
    run: async (t) => {
      await home(t);
      await t.see('No sessions yet');
      t.expect((await t.state('button', 'Send')).disabled === true, 'Send works with an empty box');
      for (const n of ['Chat', 'Memory', 'Prompts', 'Mind', 'Plan']) t.expect((await t.has('tab', n)) || (await t.has('button', n)), 'no tab ' + n);
      await t.find('button', 'New session');
      await t.find('button', 'Settings');
      await t.find('link', 'All apps');
      await t.find('button', 'Pad');
      await t.find('button', 'Attach files');
      await t.shot('empty', { full: true });
    },
  },
  {
    id: 'settings', group: 'main', features: ['AGENT-31'],
    title: '⚙ Agent settings: the archivist\'s queue, Sweep now, and the way to Mind',
    run: async (t) => {
      await home(t);
      await t.click('button', 'Settings');
      await t.see('Agent settings');
      await t.see('archivist');
      await t.until(async () => (await t.eval(`/Nothing queued|turns? queued|Queue unavailable/.test(document.body.innerText)`)), 'the queue line');
      await t.shot('settings');
      await t.click('button', 'Sweep now');
      await t.until(async () => (await t.eval(`/Swept \\d+|Sweep failed/.test(document.body.innerText)`)), 'the sweep result');
      t.ctx.note = await t.eval(`(document.body.innerText.match(/Swept[^\\n]*|Sweep failed[^\\n]*/)||[''])[0]`);
      await t.click('button', /^All settings are in Mind/);
      await t.find('heading', 'Mind');
    },
  },
  {
    id: 'help', group: 'main', features: [],
    title: '? tells what Agent is: the About Agent popover before the move, Agent help on the right after it (#help)',
    run: async (t) => {
      await home(t);
      await openHelp(t);
      await t.see('Chat with your agent.');
      await t.see('Agent is optional: Newbound works the same without it.');
      await t.shot('help');
      if (await t.has('link', 'Help')) {
        await t.press('Escape');
        await t.notSee('Agent is optional: Newbound works the same without it.');
        await home(t, '#help');
        await t.see('Chat with your agent.');
      }
    },
  },
  {
    id: 'pad', group: 'main', features: ['AGENT-26'],
    title: 'Pad shows and hides the scratchpad',
    run: async (t) => {
      await home(t);
      await t.click('button', 'Pad');
      await t.see('scratchpad — live controls the agent mounts and drives');
      await t.shot('pad');
      await t.click('button', /^(✕|Close scratchpad)$/);
      await t.notSee('scratchpad — live controls the agent mounts and drives');
    },
  },
  {
    id: 'attach', group: 'main', features: ['AGENT-16'],
    title: 'A file picked with 📎 shows as a chip above the message, with Remove attachment',
    run: async (t) => {
      await home(t);
      await t.eval(`(()=>{const i=document.querySelector('input[type=file]'); const dt=new DataTransfer(); dt.items.add(new File(['hello from kitmove'],'notes.txt',{type:'text/plain'})); i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await t.see('notes.txt');
      await t.find('button', 'Remove attachment');
      await t.shot('attach');
      await t.click('button', 'Remove attachment');
      await t.notSee('notes.txt');
    },
  },
  {
    id: 'keyboard', group: 'main', features: ['AGENT-23'],
    title: 'The keyboard reaches ⌂, the tabs, New session, ⚙, ? and the message box; / jumps to Search sessions; Enter on ⚙ opens Agent settings',
    run: async (t) => {
      await home(t);
      await t.eval(`document.activeElement && document.activeElement.blur()`);
      const seen = [];
      for (let i = 0; i < 24; i++) {
        await t.press('Tab');
        seen.push(await focused(t));
      }
      t.ctx.note = seen.join(' › ');
      for (const n of ['All apps', 'Chat', 'Memory', 'New session', 'Settings', 'Help', 'Message the agent']) {
        t.expect(seen.includes(n), n + ' is not in the Tab order: ' + seen.join(' › '));
      }
      await t.eval(`document.activeElement && document.activeElement.blur()`);
      await t.press('/');
      t.expect((await focused(t)) === 'Search sessions', '/ did not go to Search sessions but to ' + (await focused(t)));
      await t.press('Escape');
      await t.eval(`[...document.querySelectorAll('button')].find(b=>__km.name(b)==='Settings').focus()`);
      await t.shot('focus-settings', { keepFocus: true });
      await t.press('Enter');
      await t.see('Agent settings');
    },
  },
  {
    id: 'signed-out', group: 'main', features: [],
    title: 'Without a session: what the page does (the kit sends you to sign in)',
    run: async (t) => {
      await t.open(PAGE, { as: null, settle: 2500 });
      const login = await t.until(async () => (await t.eval(`/login/.test(location.pathname)`)) ? 'login' : null, 'redirect to the sign-in page', 10000).catch(() => null);
      t.ctx.note = login ? 'the sign-in page' : 'stays on ' + (await t.eval('location.pathname')) + ': ' + ((await t.eval(`document.body.innerText.trim().slice(0,160)`)) || 'an empty page');
      t.expect(login || !(await onKit(t)), 'the page is on the kit, yet a signed-out visitor is not sent to sign in');
      await t.shot('signed-out');
    },
  },
  {
    id: 'non-admin', group: 'main', features: [],
    title: 'A signed-in user who is not an admin (Agent\'s commands are admin-only): what the page does',
    run: async (t) => {
      await t.open(PAGE, { as: 'tester', settle: 2500 });
      await t.sleep(2000);
      const where = await t.eval('location.pathname');
      const txt = await t.eval(`document.body.innerText.slice(0,300)`);
      t.ctx.note = 'lands on ' + where + ': ' + txt.replace(/\s+/g, ' ').slice(0, 140);
      await t.shot('non-admin');
    },
  },

  // ---------------------------------------------------------------- an older Newbound
  // The moved page on a device whose Newbound is older than the kit it needs:
  // it must say so, never stay empty. Faked in the page: app.ui says version 4,
  // or never calls uiReady. Before the move the page doesn't use app.ui.
  {
    id: 'old-newbound', group: 'main', features: [],
    title: 'On an older Newbound (kit v4), Agent says it needs a newer one, with Peers and All apps',
    run: async (t) => {
      await t.beforeLoad(`(()=>{Object.defineProperty(HTMLBodyElement.prototype,'ui',{configurable:true,get(){return this.__kmui},set(v){Object.defineProperty(v,'version',{configurable:true,get(){return 4},set(){}});this.__kmui=v;}});})()`);
      await t.open(PAGE, { settle: 1500 });
      const old = await t.until(pageState(t), 'the page draws', 20000);
      t.ctx.note = old === 'message' ? 'says it needs a newer Newbound' : 'works (not on the kit)';
      t.expect(old === 'message' || !(await onKit(t)), 'the page is on the kit, yet it started on an older Newbound');
      if (old === 'message') {
        await t.find('link', 'Open Peers'); await t.find('link', 'All apps');
        t.expect(!(await t.has('textbox', 'Message the agent')), 'the page shows through the message');
      }
      await t.shot('old-newbound');
    },
  },
  {
    id: 'no-ui-ready', group: 'main', features: [],
    title: 'If app.ui never calls uiReady, Agent says it needs a newer Newbound within 10 seconds, never an empty page',
    run: async (t) => {
      await t.beforeLoad(`(()=>{Object.defineProperty(HTMLBodyElement.prototype,'ui',{configurable:true,get(){return this.__kmui},set(v){Object.defineProperty(v,'ready',{configurable:true,get(){return function(){}},set(){}});this.__kmui=v;}});})()`);
      await t.open(PAGE, { settle: 1500 });
      const st = await t.until(pageState(t), 'something on the page', 14000);
      t.ctx.note = st;
      t.expect(st === 'message' || !(await onKit(t)), 'the page is on the kit, yet it started without uiReady');
      await t.shot('no-ui-ready');
    },
  },

  // ---------------------------------------------------------------- the chat (the model faked)
  {
    id: 'chat', group: 'chat', features: ['AGENT-09', 'AGENT-20', 'AGENT-21', 'AGENT-50'],
    title: 'Enter sends; the reply shows; the session is named after the first reply and opens again after a reload; New session keeps it in the list',
    run: async (t) => {
      await home(t);
      await model(t, [text('Hello. I am the test model, answering from the kit-move suite.')], 'Greeting from the suite');
      await say(t, 'Hello agent');
      await reply(t, 'I am the test model');
      await t.find('button', row('Greeting from the suite'), { timeout: 20000 });
      await t.shot('chat', { full: true });
      // the most recent session opens when the page loads
      await home(t);
      await reply(t, 'I am the test model');
      await t.click('button', 'New session');
      await t.until(async () => !(await threadHas(t, 'I am the test model')), 'an empty thread');
      await t.find('button', row('Greeting from the suite'));
      await t.shot('new-session');
    },
  },
  {
    id: 'tools', group: 'tools', features: ['AGENT-10', 'AGENT-11', 'AGENT-12', 'AGENT-13', 'AGENT-14'],
    title: 'A read command runs at once as a cell; a command that can change data waits for its typed name; Escape refuses it and the agent goes on; once allowed, it asks only "again?"',
    run: async (t) => {
      await home(t);
      await model(t, [
        toolCall('dev-code-list_libraries', {}, 'r1'),
        toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'w1'),
        text('Read the list; the other command was declined.'),
      ]);
      await say(t, 'List the libraries, then touch a session');
      await t.find('textbox', 'Type the command name to allow it', { timeout: 20000 });
      await t.see('session_touch');
      await t.see('dev.code.list_libraries');
      await t.shot('confirm', { full: true });
      await t.click('textbox', 'Type the command name to allow it');
      await t.press('Escape');
      await reply(t, 'the other command was declined');
      await t.see('denied by the user');
      // typed name: allowed, then the same command asks only "again?"
      await model(t, [
        toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'w2'),
        toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'w3'),
        text('Touched it twice.'),
      ]);
      await say(t, 'Touch it twice');
      await t.find('textbox', 'Type the command name to allow it', { timeout: 20000 });
      await t.page.type('session_touch');
      await t.press('Enter');
      await t.find('button', 'run it', { timeout: 20000 });
      await t.see('run session_touch again?');
      await t.shot('confirm-again');
      await t.click('button', 'run it');
      await reply(t, 'Touched it twice.');
    },
  },
  {
    id: 'tools-always', group: 'tools', features: [],
    title: 'Don’t ask again in this chat: a ticked box lets that command run without asking for the rest of the chat; a new session asks again',
    run: async (t) => {
      await home(t);
      await model(t, [toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'a1'), text('Touched it once.')]);
      await say(t, 'Touch a session');
      await t.find('textbox', 'Type the command name to allow it', { timeout: 20000 });
      t.expect((await t.state('button', 'run it')).disabled === true, 'run it works before the name is typed');
      await t.click('textbox', 'Type the command name to allow it');
      await t.page.type('session_touch');
      await t.until(async () => !(await t.state('button', 'run it')).disabled, 'run it on once the name is typed', 5000);
      // typed first, then the box ticked with the mouse, then the button: no going back to the field
      await t.click('checkbox', 'Don’t ask again in this chat');
      t.expect((await t.state('checkbox', 'Don’t ask again in this chat')).checked === true, 'the box did not tick');
      await t.shot('always-ticked');
      await t.click('button', 'run it');
      await reply(t, 'Touched it once.');
      await model(t, [toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'a2'), text('Touched it without asking.')]);
      await say(t, 'Touch it again');
      await reply(t, 'Touched it without asking.');
      t.expect(await t.eval(`document.querySelector('.ag-confirm').hidden`) === true, 'it asked again in the same chat');
      await t.click('button', 'New session');
      await model(t, [toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'a3'), text('Asked again.')]);
      await say(t, 'Touch it in a new session');
      // asks again; the Agent app has always kept a typed name for the page, so it's the one-click card
      await t.find('button', 'run it', { timeout: 20000 });
      await t.see('run session_touch again?');
      t.expect(!(await t.state('checkbox', 'Don’t ask again in this chat')).checked, 'the box came ticked');
      await t.click('button', 'cancel');
      await reply(t, 'Asked again.');
    },
  },
  {
    id: 'attach-send', group: 'tools', features: ['AGENT-16', 'AGENT-17'],
    title: 'A text file attached with 📎 goes into the message the model gets',
    run: async (t) => {
      await home(t);
      await model(t, [text('Got the file.')], 'File session');
      await t.eval(`(()=>{const i=document.querySelector('input[type=file]'); const dt=new DataTransfer(); dt.items.add(new File(['hello from kitmove, inside a file'],'notes.txt',{type:'text/plain'})); i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await t.see('notes.txt');
      await say(t, 'Read the attached file');
      await reply(t, 'Got the file.');
      const sent = await t.eval(`JSON.stringify((window.__kmFaked||[]).filter(f=>f.cmd==='chat_llm').map(f=>f.params))`);
      t.expect(/hello from kitmove, inside a file/.test(sent), 'the file\'s text is not in the message the model got');
      await t.shot('attach-sent');
    },
  },
  {
    id: 'sessions', group: 'sessions', features: ['AGENT-22', 'AGENT-23', 'AGENT-24', 'AGENT-46'],
    title: 'A session\'s ⋯: Rename, Pin to top (under Pinned), Delete with Undo; Search sessions finds it by its words',
    run: async (t) => {
      await home(t);
      await model(t, [text('The answer is forty-two.')], 'Question about numbers');
      await say(t, 'What is the answer to everything?');
      await reply(t, 'forty-two');
      await t.find('button', row('Question about numbers'), { timeout: 20000 });
      // ⋯ → Rename
      await t.hover('button', row('Question about numbers'));
      await t.click('button', 'More');
      await t.find('menuitem', 'Rename');
      await t.shot('row-menu');
      await t.click('menuitem', 'Rename');
      await t.find('textbox', 'Session name');
      await t.eval(`(()=>{const i=[...document.querySelectorAll('input')].find(e=>__km.name(e)==='Session name'); i.select();})()`);
      await t.page.type('Numbers renamed');
      await t.press('Enter');
      await t.find('button', row('Numbers renamed'));
      // ⋯ → Pin to top
      await t.hover('button', row('Numbers renamed'));
      await t.click('button', 'More');
      await t.click('menuitem', 'Pin to top');
      await t.see('Pinned');
      await t.shot('pinned');
      // search by the message's words
      await t.fill('textbox', 'Search sessions', 'everything');
      await t.see('1 session match');
      await t.shot('search');
      await t.press('Escape');
      // ⋯ → Delete, Undo
      await t.hover('button', row('Numbers renamed'));
      await t.click('button', 'More');
      await t.click('menuitem', 'Delete');
      await t.see('Session deleted.');
      await t.gone('button', row('Numbers renamed'));
      await t.click('button', 'Undo');
      await t.find('button', row('Numbers renamed'));
    },
  },
  {
    id: 'groups', group: 'groups', features: ['AGENT-47', 'AGENT-48', 'AGENT-49'],
    title: 'A session\'s ⋯ → Move to group → New group…; the group folds and unfolds; its ⋯ → Ungroup puts the session back',
    run: async (t) => {
      await home(t);
      await model(t, [text('Grouped answer.')], 'Session to group');
      await say(t, 'Put me in a group');
      await reply(t, 'Grouped answer.');
      await t.find('button', row('Session to group'), { timeout: 20000 });
      await t.hover('button', row('Session to group'));
      await t.click('button', 'More');
      // the submenu opens on pointing, so a click toggles it shut: the keyboard way (→)
      await t.eval(`[...document.querySelectorAll('[role=menuitem]')].find(e=>/^Move to group/.test(e.textContent)).focus()`);
      await t.press('ArrowRight');
      await t.click('menuitem', 'New group…');
      await t.find('textbox', 'Group name');
      await t.page.type('Kit group');
      await t.press('Enter');
      await t.find('button', /^Kit group/, { timeout: 15000 });
      await t.shot('group', { full: true });
      // fold, unfold
      await t.click('button', /^Kit group/);
      await t.gone('button', row('Session to group'));
      await t.click('button', /^Kit group/);
      await t.find('button', row('Session to group'));
      // the group's ⋯ → Ungroup
      await t.hover('button', /^Kit group/);
      await t.click('button', 'Group menu');
      await t.click('menuitem', 'Ungroup');
      await t.gone('button', /^Kit group/);
      await t.find('button', row('Session to group'));
    },
  },
  {
    id: 'save-failed', group: 'savefail', features: ['AGENT-19'],
    title: 'A save that fails says "Not saved" with Retry',
    run: async (t) => {
      await home(t);
      await t.intercept([
        { cmd: 'agent.chat_llm', action: 'fulfill', body: text('A reply that will not be saved.') },
        { cmd: 'agent.ask_llm', action: 'fulfill', body: { status: 'ok', data: 'Unsaved' } },
        { cmd: 'app.write', action: 'fail', msg: 'Simulated failure (kitmove)' },
      ]);
      await say(t, 'Save this please');
      await reply(t, 'will not be saved');
      await t.see('Not saved', { timeout: 20000 });
      await t.find('button', 'Retry');
      await t.shot('not-saved', { full: true });
    },
  },

  // ---------------------------------------------------------------- the other tabs
  {
    id: 'memory', group: 'memory', features: ['AGENT-27', 'AGENT-29', 'AGENT-30'],
    title: 'Memory lists every control with a memory, by library, with its count; opening one shows its entries; remember adds one, unreviewed',
    run: async (t) => {
      await home(t);
      await tab(t, 'Memory');
      await t.find('button', /^chat \(\d+\)$/, { timeout: 30000 });
      await t.shot('memory', { full: true });
      await t.click('button', /^chat \(\d+\)$/);
      await t.see('agent.chat');
      await t.shot('memory-domain', { full: true });
      if (await t.has('button', 'Remember…')) await t.click('button', 'Remember…');
      await t.fill('textbox', 'Claim', 'The kit-move suite remembered this.');
      await t.click('button', /^remember$/i);
      await t.see('The kit-move suite remembered this.', { timeout: 20000 });
      await t.shot('memory-remembered');
      // ✕, then "really forget?": the entry goes (a journaled edit)
      const forget = `(()=>{const c=[...document.querySelectorAll('.ag-entry')].find(e=>e.innerText.includes('The kit-move suite remembered this.')); const b=c&&[...c.querySelectorAll('button')].find(b=>/^(✕|really forget\\?|Forget)$/.test(b.textContent.trim())); if(b) b.click(); return b?b.textContent.trim():'';})()`;
      t.ctx.note = 'forget: ' + (await t.eval(forget));
      await t.see('really forget?');
      await t.eval(forget);
      await t.until(async () => !(await t.eval(`[...document.querySelectorAll('.ag-entry')].some(e=>e.innerText.includes('The kit-move suite remembered this.'))`)), 'the entry forgotten', 20000);
    },
  },
  {
    id: 'prompts', group: 'prompts', features: ['AGENT-32'],
    title: 'Prompts edits the core, the addendum and the archivist\'s prompt; a save of the addendum is kept',
    run: async (t) => {
      await home(t);
      await tab(t, 'Prompts');
      await t.find('textbox', 'The platform-knowledge core', { timeout: 20000 });
      await t.find('textbox', 'The archivist extraction prompt');
      await t.until(() => t.eval(`[...document.querySelectorAll('textarea')].find(e=>__km.name(e)==='The platform-knowledge core').value.length > 100`), 'the core prompt loaded', 20000);
      await t.shot('prompts', { full: true });
      await t.fill('textbox', 'The owner addendum', 'Answer in plain words, from the kit-move suite.');
      await t.click('button', /^save addendum$/i);
      await t.until(async () => { const r = await t.http('A', '/app/read?lib=runtime&id=agentchataddendum'); return r && r.data && /kit-move suite/.test(JSON.stringify(r.data)); }, 'the addendum saved', 20000);
      await t.shot('prompts-saved');
    },
  },
  {
    id: 'mind', group: 'mind', features: ['AGENT-02', 'AGENT-05', 'AGENT-06', 'AGENT-51', 'AGENT-52'],
    title: 'Mind: the providers; a change waits in the draft, Review changes lists it, Discard drops it; an empty required field says so; Show details shows the settings\' names',
    run: async (t) => {
      await home(t);
      await tab(t, 'Mind');
      await t.find('heading', 'Conversation', { timeout: 20000 });
      await t.see('not tried yet');
      await t.see('before using this provider.');
      const opts = await t.eval(`[...document.querySelectorAll('select[data-key="LLM"] option')].map(o=>o.text).join('|')`);
      t.expect(opts === 'Claude Code (CLI)|Anthropic API|OpenAI (or compatible)|Gemini|vLLM server|Ollama|Trained local model|Another Newbound peer|Custom command', 'providers: ' + opts);
      await t.shot('mind', { full: true });
      await t.eval(`(()=>{const s=document.querySelector('select[data-key="LLM"]'); s.value='OLLAMA'; s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await t.see('1 unsaved change');
      await t.click('button', 'Review changes');
      await t.see('Chat provider');
      await t.find('button', /^Apply 1 change/);
      await t.shot('mind-review', { full: true });
      await t.click('button', 'Keep editing');
      await t.click('button', 'Discard');
      await t.notSee('1 unsaved change');
      // Show details: the name each setting has in botd.properties
      t.expect(!(await t.eval(`[...document.querySelectorAll('.k')].some(k=>k.offsetParent&&/VLLM_URL/.test(k.textContent))`)), 'the keys show with Show details off');
      await t.click('switch', 'Show details');
      await t.until(() => t.eval(`[...document.querySelectorAll('.k')].some(k=>k.offsetParent&&/VLLM_URL/.test(k.textContent))`), 'VLLM_URL shown');
      await t.shot('mind-details', { full: true });
      await t.click('switch', 'Show details');
      for (const s of ['Background activity', 'Local learning', 'Local personality', 'Insights', 'Advanced']) {
        await t.click('button', s);
        await t.sleep(500);
      }
      await t.shot('mind-advanced', { full: true });
    },
  },
  {
    id: 'plan', group: 'plan', features: ['AGENT-38'],
    title: 'Plan: the board, the autonomy switch, and + proposed adds an item (the plan lives in the kb library, made empty first as on a fresh install)',
    run: async (t) => {
      await home(t);
      const kb = await t.eval(`new Promise((res)=>invokeCommand('dev','code','add_library',{lib:'kb'},(r)=>res(JSON.stringify(r).slice(0,160))))`);
      t.ctx.note = 'kb: ' + kb;
      await home(t);
      await tab(t, 'Plan');
      await t.find('switch', 'Plan autonomy', { timeout: 20000 });
      await t.shot('plan', { full: true });
      if (await t.has('button', 'New item')) await t.click('button', 'New item');
      await t.fill('textbox', 'New plan item claim', 'A plan item from the kit-move suite');
      await t.click('button', '+ proposed');
      await t.see('A plan item from the kit-move suite', { timeout: 20000 });
      await t.shot('plan-added', { full: true });
    },
  },
  {
    id: 'phone', group: 'phone', features: ['AGENT-20'],
    title: 'At 390 px: the list and the chat, ⚙ opens; a session shows its thread',
    run: async (t) => {
      await t.viewport(390, 844, true);
      await home(t);
      await t.shot('phone-empty');
      await toChat(t);
      await model(t, [text('A short answer for the phone.')], 'Phone session');
      await say(t, 'Hi from a phone');
      await reply(t, 'A short answer for the phone.');
      await t.shot('phone-chat');
      // after the move: the header's path is the way back to the list (‹)
      if (await t.has('button', /^Back to/)) {
        await t.click('button', /^Back to/);
        await t.find('button', row('Phone session'));
        await t.shot('phone-list');
        await t.click('button', row('Phone session'));
        await reply(t, 'A short answer for the phone.');
      }
      await t.click('button', 'Settings');
      await t.see('Agent settings');
      await t.shot('phone-settings');
    },
  },


  // ---------------------------------------------------------------- Fork from here (new, not part of the move)
  {
    id: 'fork-reply', group: 'fork', features: [],
    title: 'Fork from here on a reply: a new session in the same group with everything up to that reply; the toast with Undo; the model goes on from there; it\'s named after its first reply; the original is unchanged',
    run: async (t) => {
      await home(t);
      await forkTheme(t);
      await toChat(t);
      await model(t, [text('Alpha answer.'), text('Beta answer.')], 'Fork source');
      await say(t, 'Alpha question');
      await reply(t, 'Alpha answer.');
      await say(t, 'Beta question');
      await reply(t, 'Beta answer.');
      await t.find('button', row('Fork source'), { timeout: 20000 });
      // into a group first, so the fork's group shows
      await t.hover('button', row('Fork source'));
      await t.click('button', 'More');
      await t.eval(`[...document.querySelectorAll('[role=menuitem]')].find(e=>/^Move to group/.test(e.textContent)).focus()`);
      await t.press('ArrowRight');
      await t.click('menuitem', 'New group…');
      await t.find('textbox', 'Group name');
      await t.page.type('Fork group');
      await t.press('Enter');
      await t.find('button', /^Fork group/, { timeout: 15000 });
      await t.shot('fork-before', { full: true });
      await forkFrom(t, 'Alpha answer.');
      await t.see('Forked into a new session.');
      await t.find('button', 'Undo');
      await t.see('Forked from Fork source');
      await t.find('button', 'Open the original');
      await t.see('Type your next message.');
      t.expect(await threadHas(t, 'Alpha answer.'), 'the fork lost the reply it was made at');
      t.expect(!(await threadHas(t, 'Beta question')), 'the fork still has the turn after its reply');
      await t.find('button', row('Fork of Fork source'), { timeout: 15000 });
      const inGroup = await t.eval(`(()=>{const r=[...document.querySelectorAll('.ag-srow')].find(e=>/^Fork of Fork source/.test(e.textContent)); let p=r&&r.previousElementSibling; while(p&&!p.classList.contains('ag-ghdr')) p=p.previousElementSibling; return p?p.textContent:'';})()`);
      t.expect(/^Fork group/.test(inGroup), 'the fork isn\'t in the original\'s group (under “' + inGroup + '”)');
      // where it sits (DESIGN.md §X.5): the fork line's words on the replies' text edge, its right
      // edge on the bubbles', one 32 px line
      const geo = await t.eval(`(()=>{const L=document.querySelector('.ag-forkline'), w=L.querySelector('span'), a=[...document.querySelectorAll('.ag-msg.them .ag-cell-body')][0], u=[...document.querySelectorAll('.ag-msg.me .ag-cell')][0], r=(e)=>e.getBoundingClientRect(), rg=document.createRange(); rg.selectNodeContents(a); const at=rg.getBoundingClientRect(); rg.selectNodeContents(w); const lt=rg.getBoundingClientRect(); return {lineText: Math.round(lt.left), replyText: Math.round(at.left), lineRight: Math.round(r(L).right), bubbleRight: Math.round(r(u).right), h: Math.round(r(L).height)};})()`);
      t.ctx.note = JSON.stringify(geo);
      t.expect(Math.abs(geo.lineText - geo.replyText) <= 1 && Math.abs(geo.lineRight - geo.bubbleRight) <= 1 && geo.h <= 33, 'the fork line is off the thread\'s edges: ' + JSON.stringify(geo));
      await t.shot('fork-reply', { full: true });
      // go on in the fork: the model gets everything up to the reply, and the new message
      await model(t, [text('Gamma answer.')], 'Forked name');
      await say(t, 'Gamma question');
      await reply(t, 'Gamma answer.');
      const sent = await lastAsk(t);
      t.expect(sent.includes('Alpha question') && sent.includes('Alpha answer.') && sent.includes('Gamma question'), 'the model didn\'t get the fork\'s history');
      t.expect(!sent.includes('Beta question') && !sent.includes('Beta answer.'), 'the model got the turn after the fork point');
      await t.find('button', row('Forked name'), { timeout: 20000 });
      await t.see('Forked from Fork source');
      // the original, unchanged
      await t.click('button', 'Open the original');
      await reply(t, 'Beta answer.');
      t.expect(!(await threadHas(t, 'Gamma')), 'the original changed');
      t.expect(!(await t.has('button', 'Open the original')), 'the original shows a fork line');
      // and the fork, reopened from the list, still knows where it came from
      await t.click('button', row('Forked name'));
      await reply(t, 'Gamma answer.');
      await t.see('Forked from Fork source');
    },
  },
  {
    id: 'fork-mine', group: 'forkmine', features: [],
    title: 'Fork from here on your own message: everything before it, and the message back in the box to change; Undo takes the fork away and opens the original',
    run: async (t) => {
      await home(t);
      await forkTheme(t);
      await toChat(t);
      await model(t, [text('First reply here.'), text('Second reply here.')], 'Mine source');
      await say(t, 'Ask one');
      await reply(t, 'First reply here.');
      await say(t, 'Ask two please');
      await reply(t, 'Second reply here.');
      await t.find('button', row('Mine source'), { timeout: 20000 });
      await forkFrom(t, 'Ask two please');
      await t.see('Forked into a new session.');
      const box = await t.eval(`(document.querySelector('.ag-comp textarea')||{}).value`);
      t.expect(box === 'Ask two please', 'the box holds “' + box + '”');
      t.expect(await threadHas(t, 'First reply here.'), 'the fork lost the turn before');
      t.expect(!(await threadHas(t, 'Second reply here.')) && !(await threadHas(t, 'Ask two please')), 'the fork kept the message it was made at');
      await t.see('Change the message in the box and send it.');
      await t.find('button', row('Fork of Mine source'), { timeout: 15000 });
      t.expect(!(await t.state('button', 'Send')).disabled, 'Send is off with the message in the box');
      await t.shot('fork-mine', { full: true });
      await t.click('button', 'Undo');
      await reply(t, 'Second reply here.');
      await t.gone('button', row('Fork of Mine source'), { timeout: 15000 });
      t.expect(!(await t.has('button', 'Open the original')), 'Undo left the fork open');
    },
  },
  {
    id: 'fork-wait', group: 'forkwait', features: [],
    title: 'While a reply is on its way, Fork from here waits ("Wait for the reply first") and does nothing; after it, it works; it can be reached with the keyboard',
    run: async (t) => {
      await home(t);
      await forkTheme(t);
      await toChat(t);
      await model(t, [text('Quick reply.')], 'Wait source');
      await say(t, 'Quick ask');
      await reply(t, 'Quick reply.');
      await t.intercept([
        { cmd: 'agent.chat_llm', action: 'fulfill', body: text('Slow reply.'), ms: 6000 },
        { cmd: 'agent.ask_llm', action: 'fulfill', body: { status: 'ok', data: 'Wait source' } },
      ]);
      await say(t, 'Slow ask');
      await t.sleep(600);
      const st = await t.eval(`[...document.querySelectorAll('.ag-cell-fork')].map(b=>b.getAttribute('aria-disabled')+'|'+b.title)`);
      t.expect(st.length >= 2 && st.every((x) => x === 'true|Wait for the reply first'), 'Fork from here doesn\'t wait: ' + JSON.stringify(st));
      await forkFrom(t, 'Quick reply.');
      t.expect(!(await t.eval(`/Forked into a new session/.test(document.body.innerText)`)), 'Fork worked while a reply was on its way');
      await t.shot('fork-wait');
      await reply(t, 'Slow reply.');
      await t.sleep(300);
      const st2 = await t.eval(`[...document.querySelectorAll('.ag-cell-fork')].map(b=>b.getAttribute('aria-disabled'))`);
      t.expect(st2.every((x) => x === null), 'Fork from here still waits after the reply');
      // the keyboard: from the message box, Shift+Tab back into the thread reaches the last reply's Fork from here
      await t.click('textbox', 'Message the agent');
      let name = '';
      for (let i = 0; i < 6 && name !== 'Fork from here'; i++) { await t.press('Tab', 8); name = await focused(t); }
      t.expect(name === 'Fork from here', 'Shift+Tab from the box doesn\'t reach Fork from here (got “' + name + '”)');
      const op = await t.eval(`getComputedStyle(document.activeElement).opacity`);
      t.expect(op === '1', 'Fork from here is focused but not shown (opacity ' + op + ')');
      const rh = await t.eval(`Math.round(document.activeElement.getBoundingClientRect().height)`);
      t.expect(rh <= 20, 'Fork from here is ' + rh + ' px tall: its ring is taller than its words');
      await t.shot('fork-keyboard', { keepFocus: true });
      await t.press('Enter');
      await t.see('Forked into a new session.');
      await t.see('Forked from Wait source');
    },
  },
  {
    id: 'fork-phone', group: 'forkmine', features: [], viewport: [390, 844, true],
    title: 'At 390 px: Fork from here shows under each message without pointing (touch), and forks',
    run: async (t) => {
      await home(t);
      await forkTheme(t);
      await toChat(t);
      await model(t, [text('Phone fork reply.')], 'Phone fork');
      await say(t, 'Phone fork ask');
      await reply(t, 'Phone fork reply.');
      const vis = await t.eval(`matchMedia('(hover: none)').matches ? [...document.querySelectorAll('.ag-cell-fork')].map(b=>getComputedStyle(b).opacity) : 'hover'`);
      t.ctx.note = 'hover:none ' + JSON.stringify(vis);
      if (vis !== 'hover') t.expect(vis.length && vis.every((o) => o === '1'), 'Fork from here is hidden on a touch screen: ' + JSON.stringify(vis));
      await t.shot('fork-phone');
      const pt = await t.eval(msgPoint('Phone fork reply.', '.ag-cell-fork'));
      await t.page.mouse(pt.x, pt.y);
      await t.sleep(900);
      await t.see('Forked into a new session.');
      await t.see('Forked from Phone fork');
      await t.shot('fork-phone-forked');
    },
  },

  // ---------------------------------------------------------------- Agent in every screen (new)
  // The header add-on (data/agent/_ASSETS/header.json): the Agent button in
  // another app's header opens agent.pagechat in the drawer beside the page.
  // Needs core's header add-ons (ui.version 8); the model is faked as above.
  {
    id: 'page-button', group: 'pagechat', features: [],
    title: 'Agent in every screen: an admin gets the Agent button after ?\'s line in other apps\' headers; someone who isn\'t an admin doesn\'t',
    run: async (t) => {
      const seen = [];
      for (const p of ['/security/index.html', '/app/index.html']) {
        await pageOpen(t, p);
        await t.until(() => t.has('button', 'Agent'), 'the Agent button in ' + p, 10000);
        seen.push(p + ': ' + await t.eval(HDR_ORDER));
      }
      t.ctx.note = seen.join(' | ');
      for (const x of seen) t.expect(/help line agent( bell)? you$/.test(x), 'the Agent button is not after ?\'s line: ' + x);
      const list = await t.eval(`document.querySelector('.nb-hdr').parentElement.api.addons().map((a) => a.id + ' ' + a.control)`);
      t.expect(JSON.stringify(list) === JSON.stringify(['agent.chat agent:pagechat']), 'addons(): ' + JSON.stringify(list));
      const r = await t.http('A', '/app/header_addons', 'tester');
      t.expect(r.status === 'ok' && !(r.data.list || []).some((a) => a.id === 'agent.chat'), 'a non-admin gets the Agent add-on: ' + JSON.stringify(r).slice(0, 200));
      await t.shot('button');
    },
  },
  {
    id: 'page-button-in-agent', group: 'pagechat', features: [],
    title: 'The Agent app has the Agent button too (to ask about its own tabs); it opens the page chat beside the Agent app',
    run: async (t) => {
      await home(t);
      await t.until(() => t.has('button', 'Agent'), 'the Agent button on Agent\'s own page', 10000);
      const order = await t.eval(HDR_ORDER);
      t.ctx.note = order;
      t.expect(/help line agent( bell)? you$/.test(order), 'the Agent button is not after ?\'s line: ' + order);
      await setUp(t, [text('The Mind tab holds the agent\'s settings.')]);
      await openChat(t);
      await ask(t, 'What is the Mind tab?');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('Mind tab holds')`), 'the reply', 15000);
      await t.shot('in-agent-drawer');
    },
  },
  {
    id: 'page-drawer', group: 'pagechat', features: [],
    title: 'The Agent button opens the page chat beside the page, mounted once; what was typed stays between opens; + New chat and Open in Agent in its head',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await setUp(t);
      await openChat(t);
      await t.find('button', 'New chat');
      await t.find('button', 'Open in Agent');
      await t.find('textbox', 'Ask the agent');
      t.expect(await t.eval(`document.documentElement.classList.contains('nb-beside')`), 'the drawer is not beside the page');
      await t.see('Ask about');
      await t.fill('textbox', 'Ask the agent', 'kept words');
      await t.shot('open');
      await t.click('button', 'Agent');
      await t.gone('dialog', 'Agent');
      await openChat(t);
      t.expect(await t.eval(`__km.one('textbox', 'Ask the agent').value`) === 'kept words', 'the words typed were lost');
      t.expect(await t.eval(`document.querySelectorAll('.pc').length`) === 1, 'the page chat mounted more than once');
      t.expect(await t.eval(`document.querySelectorAll('.nb-drawer .pc-open').length`) === 1, 'Open in Agent is in the head more than once');
    },
  },
  {
    id: 'page-not-set-up', group: 'pagechat', features: [],
    title: 'With no AI model set up the drawer says so, with Open Agent instead of the message box; Open Agent goes to Agent ▸ Mind',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await t.intercept([{ cmd: 'agent.get_settings', action: 'fulfill', body: { status: 'ok', data: { settings: [{ key: 'LLM', value: '', default: 'VLLM' }, { key: 'VLLM_URL', value: '', default: '' }, { key: 'VLLM_MODEL', value: '', default: '' }] } } }]);
      await openChat(t);
      await t.see('Agent isn’t set up yet');
      t.expect(!(await t.has('textbox', 'Ask the agent')), 'the message box shows while Agent isn\'t set up');
      await t.shot('not-set-up');
      await t.click('button', 'Open Agent', { settle: 2500 });
      await t.until(() => t.eval(`location.pathname.startsWith('/agent/') && /tab=mind/.test(location.hash)`), 'Agent ▸ Mind', 15000);
    },
  },
  {
    id: 'page-turn', group: 'pageturn', features: [],
    title: 'A turn from Security\'s page: thinking, the reply, the page\'s context in what the model got; saved as an Agent session with where it started, named after its first reply',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await setUp(t, [text('Security is where you manage **people** and devices.')], 'What Security is for');
      await openChat(t);
      await ask(t, 'What is this page for?');
      await t.until(() => t.eval(`(document.querySelector('.pc-log')||{innerText:''}).innerText.includes('Security is where you manage people')`), 'the reply', 20000);
      const sent = await lastAsk(t);
      t.expect(/\[CONTEXT\]/.test(sent) && /App: Security \(app id security\)/.test(sent), 'the page\'s context is not in what the model got: ' + sent.slice(0, 300));
      t.expect(/page chat/.test(sent), 'the page chat\'s system words are not in what the model got');
      await t.shot('answered');
      const id = await t.until(() => t.eval(`(document.querySelector('.pc').parentElement.api||{}).session ? document.querySelector('.pc').parentElement.api.session() : null`), 'a session id', 15000);
      const rec = await t.until(async () => { const r = await t.http('A', '/app/read?lib=runtime&id=' + encodeURIComponent(id)); return r.status === 'ok' && r.data && (r.data.transcript || []).some((c) => c.kind === 'agent') ? r.data : null; }, 'the saved reply', 15000);
      t.expect(rec.from && rec.from.app === 'security' && rec.from.name === 'Security', 'no "started in" on the record: ' + JSON.stringify(rec.from));
      t.expect((rec.transcript || []).some((c) => c.kind === 'user' && c.typed === 'What is this page for?'), 'the question is not saved');
      // named after its first reply, in the record and in Agent's list
      await t.until(async () => { const r = await t.http('A', '/app/read?lib=runtime&id=' + encodeURIComponent(id)); return r.status === 'ok' && r.data.title === 'What Security is for'; }, 'the session named', 15000);
      const ix = await t.eval(`new Promise((res) => invokeCommand('agent', 'chat', 'session_index', { op: 'list', id: '', arg: '' }, (r) => res(((r.data || {}).list || []).filter((x) => x.id === ${JSON.stringify(id)}).map((x) => x.title))))`);
      t.expect(JSON.stringify(ix) === JSON.stringify(['What Security is for']), 'Agent\'s list: ' + JSON.stringify(ix));
      t.ctx.note = 'session ' + id + ' from ' + JSON.stringify(rec.from);
    },
  },
  {
    id: 'page-cant-reach', group: 'pageturn', features: [],
    title: 'When the model can\'t be reached: the error with Try again, the question kept; Try again answers',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await setUp(t, [{ status: 'err', msg: 'connection refused (kitmove)' }, text('Second try worked.')]);
      await openChat(t);
      await ask(t, 'Are you there?');
      await t.see('Couldn’t get an answer');
      await t.see('connection refused');
      await t.see('Are you there?');
      await t.shot('cant-reach');
      await t.click('button', 'Try again');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('Second try worked.')`), 'the reply after Try again', 15000);
      const sent = await lastAsk(t);
      t.expect((sent.match(/Are you there\?/g) || []).length === 1, 'Try again sent the question twice: ' + sent.slice(0, 300));
      await t.notSee('Couldn’t get an answer');
    },
  },
  {
    id: 'page-tools', group: 'pageturn', features: [],
    title: 'A tool in the drawer: a read runs as a one-line note; a writing command waits for its typed name, Not now refuses',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await setUp(t, [toolCall('dev-code-list_libraries', {}), toolCall('dev-code-add_library', { lib: 'kmnew' }, 'c2'), text('Listed them; you didn\'t want a new one.')]);
      await openChat(t);
      await ask(t, 'List the libraries, then add one');
      await t.see('Ran dev.code.list_libraries');
      await t.find('textbox', 'Type add_library to allow it');
      t.expect((await t.state('button', 'Allow')).disabled === true, 'Allow works before the name is typed');
      await t.shot('confirm');
      await t.click('button', 'Not now');
      await t.see('Not allowed');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('you didn')`), 'the reply', 15000);
      await t.see('Didn’t run dev.code.add_library');
    },
  },
  {
    id: 'page-tools-always', group: 'pageturn', features: [],
    title: 'The drawer: Don’t ask again in this chat lets a command run without asking for the rest of the chat; + New chat asks again',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await setUp(t, [toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'b1'), text('First touch.'),
        toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'b2'), text('Second touch, no asking.'),
        toolCall('agent-chat-session_touch', { id: 'kitmove-none' }, 'b3'), text('New chat asked.')]);
      await openChat(t);
      await ask(t, 'Touch a session');
      await t.find('textbox', 'Type session_touch to allow it', { timeout: 20000 });
      await t.click('checkbox', 'Don’t ask again in this chat');
      await t.click('textbox', 'Type session_touch to allow it');
      await t.page.type('session_touch');
      await t.shot('always-ticked');
      await t.click('button', 'Allow');
      await t.see('Allowed for the rest of this chat');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('First touch.')`), 'the first reply', 15000);
      await ask(t, 'Again');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('Second touch, no asking.')`), 'the second reply', 15000);
      t.expect(await t.eval(`document.querySelectorAll('.pc-conf').length`) === 1, 'it asked again in the same chat');
      t.expect(await t.eval(`document.querySelector('.pc-log').innerText.split('Ran agent.chat.session_touch').length - 1`) >= 2, 'the second run is not in the chat');
      await t.shot('always-ran');
      await t.click('button', 'New chat');
      await ask(t, 'In a new chat');
      await t.find('textbox', 'Type session_touch to allow it', { timeout: 20000 });
      await t.click('button', 'Not now');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('New chat asked.')`), 'the reply', 15000);
    },
  },
  {
    id: 'page-sees', group: 'pagesees', features: [],
    title: 'It sees: folded to one line; open, the chips for the app, the address, how you got here and help; × leaves one out of the next question; Add back',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await t.eval(`location.hash = 'q=a'`); await t.sleep(300);
      await t.eval(`location.hash = 'q=b'`); await t.sleep(300);
      await setUp(t, [text('First answer.'), text('Second answer.')]);
      await openChat(t);
      const fold = await t.eval(`document.querySelector('.pc-fold').innerText`);
      t.expect(/It sees/i.test(fold) && /Security/.test(fold), 'the folded line: ' + fold);
      await t.click('button', /^It sees/);
      for (const n of ['Security', 'security#q=b', 'How you got here']) await t.find('button', n);
      await t.click('button', 'How you got here');
      await t.see('oldest first');
      await t.shot('sees-open');
      await t.click('button', 'Don’t send How you got here');
      await t.gone('button', 'How you got here');
      await t.find('button', 'Add back');
      await ask(t, 'One');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('First answer.')`), 'the reply', 15000);
      const sent = await lastAsk(t);
      t.expect(/App: Security/.test(sent) && !/How they got here/.test(sent), 'the left-out part was sent, or the rest wasn\'t: ' + sent.slice(0, 400));
      await t.click('button', 'Add back');
      await t.find('button', 'How you got here');
      await ask(t, 'Two');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('Second answer.')`), 'the reply', 15000);
      t.expect(/How they got here/.test(await lastAsk(t)), 'Add back didn\'t put it back');
    },
  },
  {
    id: 'page-attach', group: 'pageattach', features: [],
    title: 'Attach: a file from 📎 shows in the box and uploads with the question; a picture of the page and of a part of it are made in the browser',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await setUp(t, [text('Got the file and the pictures.')]);
      await openChat(t);
      await t.click('button', 'Attach');
      await t.find('menuitem', 'Picture of this page');
      await t.find('menuitem', 'File from this computer…');
      await t.shot('attach-menu');
      await t.press('Escape');
      t.expect(await t.has('dialog', 'Agent'), 'Escape on the menu closed the drawer');
      await t.eval(`(()=>{const i=document.querySelector('.pc-file'); const dt=new DataTransfer(); dt.items.add(new File(['hello from kitmove, inside a file'],'notes.txt',{type:'text/plain'})); i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await t.see('notes.txt');
      await t.find('button', 'Remove notes.txt');
      await t.click('button', 'Attach');
      await t.click('menuitem', 'Picture of this page');
      const pic = await t.until(() => t.eval(`(()=>{const i=[...document.querySelectorAll('.pc-tray img')].find(x=>/^Picture of/.test(x.alt)); return i && i.complete && i.naturalWidth ? {w:i.naturalWidth,h:i.naturalHeight,name:i.alt} : (document.querySelector('.pc-big:not([hidden])')||{}).textContent||null;})()`), 'the picture of the page', 30000);
      t.expect(typeof pic === 'object', 'no picture of the page: ' + pic);
      const varied = await t.eval(`(()=>{const i=[...document.querySelectorAll('.pc-tray img')].find(x=>/^Picture of/.test(x.alt)); const c=document.createElement('canvas'); c.width=200; c.height=120; const g=c.getContext('2d'); g.drawImage(i,0,0,200,120); const d=g.getImageData(0,0,200,120).data; const s=new Set(); for(let k=0;k<d.length;k+=16) s.add(d[k]+','+d[k+1]+','+d[k+2]); return s.size;})()`);
      t.expect(varied > 8, 'the picture of the page is blank (' + varied + ' colors)');
      // the picture itself, full size, for the report
      await t.eval(`(()=>{const i=[...document.querySelectorAll('.pc-tray img')].find(x=>/^Picture of/.test(x.alt)); const o=document.createElement('div'); o.id='km-pic'; o.style.cssText='position:fixed;inset:0;z-index:99999;background:#000;display:grid;place-items:center'; const im=new Image(); im.src=i.src; im.style.cssText='max-width:100%;max-height:100%;outline:2px solid red'; o.appendChild(im); document.body.appendChild(o);})()`);
      await t.shot('page-picture');
      await t.eval(`document.getElementById('km-pic').remove()`);
      await t.click('button', 'Attach');
      await t.click('menuitem', 'Picture of part of the page…');
      await t.see('Drag over the part to send');
      await t.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 100, y: 80 });
      await t.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 100, y: 80, button: 'left', clickCount: 1 });
      for (const [x, y] of [[200, 140], [300, 200], [420, 260]]) await t.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
      await t.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 420, y: 260, button: 'left', clickCount: 1 });
      const part = await t.until(() => t.eval(`(()=>{const i=[...document.querySelectorAll('.pc-tray img')].find(x=>/^Part of/.test(x.alt)); return i && i.complete && i.naturalWidth ? {w:i.naturalWidth,h:i.naturalHeight} : null;})()`), 'the picture of part of the page', 30000);
      t.expect(Math.abs(part.w / part.h - 320 / 180) < 0.1, 'the part\'s picture isn\'t the box dragged: ' + JSON.stringify(part));
      await t.shot('attached');
      await ask(t, 'Look at these');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('Got the file and the pictures.')`), 'the reply', 30000);
      const sent = await lastAsk(t);
      t.expect(/ATTACHED FILES/.test(sent) && /hello from kitmove, inside a file/.test(sent), 'the file did not go with the question');
      t.expect((sent.match(/\.png/g) || []).length >= 2 && /images/.test(sent), 'the pictures did not go with the question: ' + sent.slice(0, 300));
      t.ctx.note = 'page ' + JSON.stringify(pic) + ' part ' + JSON.stringify(part) + ' colors ' + varied;
    },
  },
  {
    id: 'page-open-in-agent', group: 'pageopen', features: [],
    title: 'Open in Agent: the chat opens in the Agent app as its session, with "Started in Security" and Back there; agent#session=<id> opens a session by itself',
    run: async (t) => {
      await pageOpen(t, '/security/index.html');
      await setUp(t, [text('An answer to carry over.')], 'Carried over');
      await openChat(t);
      await ask(t, 'Carry this over');
      await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('An answer to carry over.')`), 'the reply', 20000);
      const id = await t.eval(`document.querySelector('.pc').parentElement.api.session()`);
      await t.click('button', 'Open in Agent', { settle: 2500 });
      await t.until(() => t.eval(`location.pathname.startsWith('/agent/')`), 'the Agent app', 15000);
      await reply(t, 'An answer to carry over.');
      await t.see('Started in Security');
      t.expect(!/session=/.test(await t.eval('location.hash')), 'the address still says #session after opening it');
      await t.shot('in-agent');
      // a second session, then #session=<the first> opens the first again
      await t.click('button', 'New session');
      await t.notSee('An answer to carry over.');
      await t.eval(`location.hash = 'session=' + ${JSON.stringify(JSON.stringify(id))}.slice(1,-1)`);
      await reply(t, 'An answer to carry over.');
      await t.click('button', 'Back there', { settle: 2500 });
      await t.until(() => t.eval(`location.pathname.startsWith('/security/')`), 'back in Security', 15000);
      t.ctx.note = 'session ' + id;
    },
  },
  {
    id: 'page-help-swap', group: 'pagehelp', features: [],
    title: 'Help ↔ Agent: ? has Ask the agent; it swaps the drawer to the chat with ← Help, which goes back to the same help section',
    run: async (t) => {
      await pageOpen(t, '/app/index.html');
      await setUp(t);
      await t.click('link', 'Help', { settle: 1200 }).catch(async () => { await t.click('button', 'Help', { settle: 1200 }); });
      await t.find('dialog', /help$/i);
      const sec = await t.eval(`location.hash`);
      await t.find('button', 'Ask the agent');
      await t.shot('help-ask');
      await t.click('button', 'Ask the agent', { settle: 1200 });
      await t.find('dialog', 'Agent');
      await t.gone('dialog', /help$/i);
      await t.find('button', 'Back to help');
      await t.find('textbox', 'Ask the agent');
      t.expect(await t.eval(`document.activeElement === __km.one('textbox', 'Ask the agent')`), 'the message box does not have the keyboard');
      await t.shot('from-help');
      await t.click('button', 'Back to help', { settle: 1200 });
      await t.find('dialog', /help$/i);
      await t.gone('dialog', 'Agent');
      t.ctx.note = 'help at ' + sec + ', back at ' + await t.eval('location.hash');
      t.expect(await t.eval('location.hash') === sec, 'help came back at another section: ' + sec + ' → ' + await t.eval('location.hash'));
      await t.click('button', 'Agent', { settle: 1000 });
      t.expect(!(await t.has('button', 'Back to help')), '← Help shows when the chat was not opened from help');
    },
  },
  {
    id: 'page-looks', group: 'pagelooks', features: [], timeout: 300,
    title: 'Pictures: the page chat answered, in Graphite and Half-Light, at 1440 and 390 px',
    run: async (t) => {
      const out = [];
      for (const theme of ['graphite', 'half-light']) {
        for (const [w, h, phone] of [[1440, 900, false], [390, 844, true]]) {
          await t.viewport(w, h, phone);
          await pageOpen(t, '/security/index.html');
          await t.eval(`(document.body.ui||{}).theme.set(${JSON.stringify(theme)})`);
          await t.until(() => t.eval(`document.documentElement.getAttribute('data-theme')===${JSON.stringify(theme)}`), 'the theme ' + theme);
          await setUp(t, [text('Security is where you manage **people**, their groups and the devices that may connect.\n\n- People: who signs in\n- Groups: what each one opens')], 'Looks');
          await openChat(t);
          await t.shot(`${theme}-${w}-empty`);
          await t.click('button', /^It sees/);
          await ask(t, 'What is this page for?');
          await t.until(() => t.eval(`document.querySelector('.pc-log').innerText.includes('Groups: what each one opens')`), 'the reply', 20000);
          await t.shot(`${theme}-${w}-answered`);
          out.push(theme + ' ' + w);
        }
      }
      await t.viewport(1440, 900, false);
      t.ctx.note = out.join(', ');
    },
  },

  ...themeTasks(PAGE),
];
