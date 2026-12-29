// Run the project's TypeScript directly in memory without adding a test dependency.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import ts from "typescript";
import { parseISO } from "date-fns";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const modules = new Map();
function load(file) {
  const filename = require.resolve(path.resolve(__dirname, "../src", file + ".ts"));
  if (modules.has(filename)) return modules.get(filename);
  const local = createRequire(filename);
  const result = {};
  modules.set(filename, result);
  const javascript = ts.transpileModule(fs.readFileSync(filename,"utf8"), {
    compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, esModuleInterop:true},
  }).outputText;
  const resolve = name => {
    if (name.startsWith("@/")) return load(name.slice(2));
    if (!name.startsWith(".") || name.endsWith(".json")) return local(name);
    return load(path.relative(path.resolve(__dirname,"../src"),path.resolve(path.dirname(filename),name)));
  };
  new Function("exports","require",javascript)(result,resolve);
  return result;
}
const { dayOf,dateOf,journalDayLabel } = load("lib/journal-date");
const { listDrafts,draftKey } = load("lib/draft-index");
const { journalDayOffset } = load("lib/birthdate");
const { journalRows } = load("lib/restore-journal");
const { dailyCounts } = load("lib/writing-count");
const { upcoming,celebrationNotes } = load("lib/celebrations");
const { momentOf,momentTags } = load("lib/moments");
const { trialBackup, trialProfile, trialEntries, newTrialEntry, updateTrialEntry } = load("lib/trial-journal");
const { previewTrialImport, confirmTrialImport } = load("lib/trial-import");
const { asSolar,asLunar } = load("lib/calendar/lunar");
class Store {
  setItem(key,value){ this[key] = String(value); }
  getItem(key){ return this[key] ?? null; }
  removeItem(key){ delete this[key]; }
}
const birth = "2000-02-29";

test("Birth is day 1, including leap years and changes of local UTC offset", () => {
  for (const d of [birth,"2000-03-01","2026-03-08","2026-11-01","2026-12-12"]) {
    assert.equal(dateOf(birth,dayOf(birth,parseISO(d))),d);
  }
  assert.equal(dayOf(birth,parseISO(birth)),1);
  assert.equal(journalDayLabel(0),"出生前 1 天");
  assert.equal(dateOf(birth,Number.MAX_SAFE_INTEGER),"");
});
test("A change of birthday preserves dated drafts, including tab conflicts and trial day zero",()=>{
  const local = new Store(), tab = new Store();
  const origin = "2026-01-02", off = journalDayOffset(birth,origin);
  const write = draftKey("demo",false)+":";
  local.setItem(write+"0",JSON.stringify({content:"first"}));
  tab.setItem(write+"0",JSON.stringify({content:"different"}));
  local.setItem(write+"3","broken");
  local.setItem(draftKey("demo",true)+":-1",JSON.stringify({messages:[{}]}));
  local.setItem(draftKey("other",false)+":1",JSON.stringify({content:"unrelated"}));
  assert.deepEqual(listDrafts("demo",birth,off,local,tab).map(d=>[d.date,d.guided]),[["2026-01-01",false],["2025-12-31",true]]);
});
test("Statistics count characters on the journal date, including backdated entries",()=>{
  const entries = [{content:"海 💙\n光",dayNumber:2,createdAt:"2026-12-13T04:00:00Z"}];
  assert.deepEqual(dailyCounts(entries,birth),{"2000-03-01":3});
});
test("Moments are exclusive and preserve other tags",()=>{
  const tags = momentTags("blue", momentTags("gold",["足球"]));
  assert.equal(momentOf(tags),"blue");
  assert.deepEqual(momentTags(undefined,tags),["足球"]);
});
test("Celebrations agree between dashboard and timeline on day 100 and leap anniversaries",()=>{
  const item={id:"1",start_date:birth,calendar:"solar",yearly:true,hundreds:true,title:"出发"};
  const hundred=dateOf(birth,100);
  assert.equal(upcoming(item,hundred).label,"第 100 天");
  assert.equal(celebrationNotes([item],hundred,hundred).get(hundred)[0].label,"出发 · 第 100 天");
  assert.equal(upcoming(item,"2001-02-28").label,"1 周年");
  for(const d of [birth,"2024-02-10","2026-12-13"]) assert.equal(asSolar(asLunar(d)),d);
});
test("Reject cross-account, out-of-range, and malformed imports",async ()=>{
  const owner={id:"demo",email:"writer@example.com",birthdate:birth};
  const entry={createdAt:"2025-01-01T12:00:00Z",content:"test"};
  await assert.rejects(journalRows({profile:{id:"other"},entries:[entry]},owner),/另一个账号/);
  await assert.rejects(journalRows({entries:[{...entry,dayNumber:1e12}]},owner),/天数/);
  await assert.rejects(journalRows({entries:[{...entry,tags:[42]}]},owner),/不完整/);
});
test("Trial save, edit, export, restore and duplicate prevention round trip",async ()=>{
  Object.defineProperty(globalThis,"localStorage",{value:new Store(),configurable:true});
  globalThis.window=new EventTarget();
  globalThis.localStorage.setItem("odyssey:trial:start","2026-02-01");
  const saved = newTrialEntry("第一行\n\n第三行",momentTags("blue"),7,birth,"想法",[{role:"user",content:"问题"}]);
  await updateTrialEntry(saved.id,entry=>({...entry,content:entry.content+"。"}));
  const rows=trialEntries(birth), backup=trialBackup(rows,birth);
  assert.equal(rows[0].dayNumber,7);
  assert.equal(backup.entries[0].date,"2000-03-06");
  assert.equal((await previewTrialImport(backup)).rows.length,0);
  Object.defineProperty(globalThis,"localStorage",{value:new Store(),configurable:true});
  trialProfile();
  const plan=await previewTrialImport(backup);
  assert.equal(await confirmTrialImport(plan),1);
  assert.equal(await confirmTrialImport(plan),0);
  assert.deepEqual(JSON.parse(JSON.stringify(trialEntries(birth))),rows);
  globalThis.localStorage.setItem("odyssey:trial:binding",JSON.stringify({phase:"done"}));
  assert.throws(()=>newTrialEntry("不能覆盖",[],7,birth,"",[]),/正在转入/);
});

const { journalInputEvents } = load("components/ui/journal-ime");

function simulate(handlers, type, timeStamp, options = {}) {
  let prevented = false;
  let stopped = false;
  const handled = handlers[type](null, {
    timeStamp, key: "Enter", code: "Enter", keyCode: 13,
    preventDefault() { prevented = true; },
    stopPropagation() { stopped = true; },
    ...options,
  });
  return {handled, prevented, stopped};
}

test("IME confirmation keeps the letters without splitting or saving the journal", () => {
  const h = journalInputEvents();
  simulate(h, "compositionstart", 10);
  assert.deepEqual(simulate(h, "keydown", 40, {isComposing:true, keyCode:229, metaKey:true}),
    {handled:true, prevented:false, stopped:true});
  simulate(h, "compositionend", 42, {data:"abc"});
  assert.equal(simulate(h, "beforeinput", 43, {inputType:"insertText"}).prevented, false);
  assert.equal(simulate(h, "beforeinput", 44, {inputType:"insertParagraph"}).prevented, true);
  simulate(h, "keyup", 47);
  assert.equal(simulate(h, "keydown", 50).handled, false);
});

test("An end-before-keydown IME consumes the confirming Return only", () => {
  const h = journalInputEvents();
  simulate(h, "compositionstart", 0);
  simulate(h, "compositionend", 20, {data:"abc"});
  assert.deepEqual(simulate(h, "keydown", 21), {handled:true, prevented:true, stopped:true});
  assert.equal(simulate(h, "keydown", 44).handled, false);
  assert.equal(simulate(h, "beforeinput", 45, {inputType:"insertParagraph"}).prevented, false);
  simulate(h, "compositionend", 50);
  simulate(h, "keyup", 53, {key:" ",code:"Space"});
  assert.equal(simulate(h, "keydown", 60).handled, false);
});

test("Normal Return, Shift+Return and save shortcuts survive IME use", () => {
  const h = journalInputEvents();
  simulate(h, "compositionend", 0);
  for (const keys of [{},{shiftKey:true},{ctrlKey:true},{metaKey:true}]) {
    assert.deepEqual(simulate(h, "keydown", 120, keys), {handled:false, prevented:false, stopped:false});
  }
  simulate(h, "compositionstart", 130);
  assert.equal(simulate(h, "beforeinput", 133, {inputType:"insertCompositionText"}).prevented, false);
  assert.equal(simulate(h, "beforeinput", 134, {inputType:"insertLineBreak"}).prevented, true);
  simulate(h, "blur", 135);
  assert.equal(simulate(h, "keydown", 136).handled, false);
  assert.equal(simulate(h, "keydown", 146, {key:"Process",code:"Enter",keyCode:229}).handled, true);
  assert.equal(simulate(journalInputEvents(), "keydown", 147).handled, false);
});

test("Notebook reads start alongside the profile and remain scoped to the verified user", async () => {
  const queries = [];
  let releaseProfile;
  const profile = new Promise(resolve => { releaseProfile = resolve; });
  const entry = { id: "note", user_id: "reader", content: "test", summary: "", day_number: 9,
    created_at: "2000-03-08T12:00:00Z", tags: null, ai_messages: [{ sequence: 1, role: "user", content: "hello" }] };
  const db = { from(table) {
    const q = { table, filters: {}, select(fields) { this.fields = fields; return this; },
      eq(k,v) { this.filters[k] = v; return this; }, order() { return this; },
      range() { return this; }, limit() { return this; }, single() { this.one = true; return this; },
      then(resolve) { queries.push(this); resolve({ data: this.one ? entry : [entry], error: null }); } };
    return q;
  }};
  const filename = path.resolve(__dirname, "../src/actions/journal.ts");
  const js = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const api = {};
  let user = { id: "reader" };
  const mocks = { "@/lib/db": { getReader: async () => ({ db, user }), getSupabaseServer: async () => db },
    "./profile": { getProfile: () => profile }, "next/cache": {} };
  new Function("exports", "require", js)(api, name => mocks[name] ?? (name.startsWith("@/") ? load(name.slice(2)) : require(name)));
  const pending = Promise.all([api.getEntries(5), api.getEntryWithMessages("note"), api.getAllEntries()]);
  await new Promise(resolve => setImmediate(resolve));
  const started = queries.length;
  releaseProfile({ id: user.id, birthdate: birth, journalOrigin: birth, atlasDisplay: "solar" });
  const [recent, detail, all] = await pending;
  assert.equal(started, 3);
  assert.equal(queries.length, 3);
  assert.ok(queries.every(q => q.table === "journal_entries" && q.filters.user_id === user.id));
  assert.ok(queries.some(q => q.filters.id === "note" && q.fields.includes("ai_messages")));
  assert.deepEqual(detail.messages, entry.ai_messages);
  assert.equal(recent[0].dayNumber, 9);
  assert.deepEqual(recent, all);
  user = null;
  await assert.rejects(api.getEntryWithMessages("note"));
  assert.equal(queries.length, 3);
});

test("Appearance respects the device, explicit overrides, and storage changes", () => {
  const { appearanceBoot, defaults } = load("lib/appearance");
  const root = { dataset: {}, style: { setProperty(name, value) { this[name] = value; } } };
  const listener = {};
  const events = { addEventListener(name, fn) { listener[name] = fn; } };
  const media = { ...events, matches: true };
  const meta = {};
  let value = "invalid";
  const store = { getItem() { return value; } };
  new Function("window", "document", "localStorage", "matchMedia", appearanceBoot)(
    events, { documentElement: root, querySelector: () => meta }, store, () => media,
  );
  assert.deepEqual(JSON.parse(root.dataset.appearance), defaults);
  assert.equal(root.dataset.theme, "dark");
  media.matches = false;
  listener.change();
  assert.equal(root.dataset.theme, "light");
  value = JSON.stringify({mode:"dark", size:160, transparency:31.6, bold:true});
  listener.storage({key:"odyssey:appearance:v1"});
  listener.change();
  assert.equal(root.dataset.theme, "dark");
  assert.equal(root.style["--type-scale"], 1.3);
  assert.equal(root.style["--clarity"], .316);
  assert.equal(root.dataset.bold, "true");
  value = null;
  listener.storage({key:null});
  assert.deepEqual(JSON.parse(root.dataset.appearance), defaults);
  assert.equal(root.dataset.theme, "light");
});

test("Atlas streams only aggregates and merges words and dates across pages, including split UTF-8", async () => {
  const { summarizeBook, readSummaries } = load("app/search/summary");
  const summary = summarizeBook("2024-02-28");
  const row = { dayNumber: 2, createdAt: "2026-06-01T12:00:00Z", content: "海风 秘密" };
  const first = summary([row], false);
  const final = summary([{...row, content:"海风"}], true);
  const encoded = new TextEncoder().encode([first,final].map(d => JSON.stringify(d)+"\n").join(""));
  const received = [];
  await readSummaries(new ReadableStream({start(c) {
    for (const byte of encoded) c.enqueue(Uint8Array.of(byte));
    c.close();
  }}), data => received.push(data));
  assert.deepEqual(received[0], {count:1, words:[], days:{"2024-02-29":4}, complete:false});
  assert.deepEqual(received[1], {count:2, words:[{text:"海风",count:2}], days:{"2024-02-29":6}, complete:true});
  assert.ok(!JSON.stringify(received).includes("秘密"));
  assert.deepEqual(summarizeBook("2000-01-01")([],true), {count:0,days:{},words:[],complete:true});
});

test("An interrupted atlas stays partial and a retry starts from zero", async () => {
  const { summarizeBook, readSummaries } = load("app/search/summary");
  const entries = [{content:"月亮 月亮",dayNumber:1, createdAt:"2020-01-01T10:00:00Z"}];
  const read = complete => new ReadableStream({start(c) {
    c.enqueue(new TextEncoder().encode(JSON.stringify(summarizeBook("2020-01-01")(entries, complete))+"\n"));
    c.close();
  }});
  const seen = [];
  await assert.rejects(readSummaries(read(false), s=>seen.push(s)), /Incomplete atlas/);
  await readSummaries(read(true), s=>seen.push(s));
  assert.deepEqual(seen.map(s=>[s.complete,s.days["2020-01-01"]]),[[false,4],[true,4]]);
});

test("Character statistics are still available if segmentation fails", () => {
  const { summarizeBook } = load("app/search/summary");
  const original = Intl.Segmenter;
  try {
    Intl.Segmenter = class {segment() {throw Error("unavailable")}};
    const data = summarizeBook("2000-01-01")([{content:"晚风 晚风",dayNumber:1}],true);
    assert.equal(data.words, null);
    assert.deepEqual(data.days, {"2000-01-01":4});
    Intl.Segmenter = undefined;
    assert.deepEqual(summarizeBook("2000-01-01")([{content:"晚风 晚风",dayNumber:1}],true).words,[{text:"晚风",count:2}]);
  } finally { Intl.Segmenter = original; }
});

test("Session-only sign-ins stay temporary on refresh, without affecting remembered sessions", () => {
  const { sessionOptions } = load("lib/auth/session");
  const flags = { path: "/", secure: true, sameSite: "lax", httpOnly: false };
  const options = Object.freeze({ ...flags, maxAge: 3600, expires: new Date(Date.now() + 3600000) });
  assert.deepEqual(sessionOptions(options, true), flags);
  assert.deepEqual(sessionOptions({ ...flags, maxAge: 7200 }, true), flags);
  assert.deepEqual(sessionOptions({ ...flags, expires: options.expires }, true), flags);
  assert.deepEqual(sessionOptions(options, false), options);
});

test("Logout and removal of old login chunks still expire session cookies", () => {
  const { sessionOptions } = load("lib/auth/session");
  for (const deletion of [{ maxAge: 0 }, { maxAge: -1 }, { expires: new Date(0) }]) {
    const options = { path: "/", ...deletion };
    assert.deepEqual(sessionOptions(options, true), options);
  }
});
