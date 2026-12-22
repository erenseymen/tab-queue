import fs from "fs"; import vm from "vm";
const SRC = new URL("../", import.meta.url).pathname;
export function makeEnv({ failUrls = [], failOnce = false } = {}) {
  const store = {}; let nextId = 1; const tabs = new Map(); const L = { removed: [], startup: [], msg: [], updated: [], replaced: [] };
  let badge = ""; const tick = () => new Promise(r => setTimeout(r, 1));
  const chrome = {
    storage: { local: {
      async get(def) { await tick(); const o = {}; for (const k in def) o[k] = k in store ? structuredClone(store[k]) : def[k]; return o; },
      async set(o) { await tick(); Object.assign(store, structuredClone(o)); } } },
    tabs: {
      async query() { await tick(); return [...tabs.values()]; },
      async create({ url }) { await tick(); if (env.noWindows || failUrls.includes(url)) { if (failOnce) failUrls = failUrls.filter(u => u !== url); throw new Error("fail"); } const t = { id: nextId++, url }; tabs.set(t.id, t); return t; },
      onRemoved: { addListener: f => L.removed.push(f) }, onUpdated: { addListener: f => L.updated.push(f) }, onReplaced: { addListener: f => L.replaced.push(f) } },
    runtime: { onStartup: { addListener: f => L.startup.push(f) }, onMessage: { addListener: f => L.msg.push(f) },
      sendMessage(m) { return new Promise(res => { let async = false; for (const f of L.msg) if (f(m, {}, res) === true) async = true; if (!async) res(); }); } },
    windows: { async getAll() { await tick(); return env.noWindows ? [] : [{ id: 1 }]; } },
    action: { setBadgeText({ text }) { badge = text; } },
  };
  const ctx = vm.createContext({ chrome, console, setTimeout, Promise, Set, structuredClone });
  vm.runInContext(fs.readFileSync(SRC + "background.js", "utf8"), ctx);
  const env = {
    noWindows: false, chrome, store, tabs, get badge() { return badge; }, ctx,
    userOpen(url = "user") { const t = { id: nextId++, url }; tabs.set(t.id, t); return t.id; },
    close(id) { tabs.delete(id); L.removed.forEach(f => f(id)); },
    msg(m) { L.msg.forEach(f => f(m)); },
    startup() { L.startup.forEach(f => f()); },
    // tarayıcı yeniden başlatma: sekmeler geri yüklenir ama ID'leri değişir
    restart() { L.updated.length; const urls = [...tabs.values()].map(t => t.url); tabs.clear(); urls.forEach(u => this.userOpen(u)); },
    idle: () => new Promise(r => setTimeout(r, 200)),
    popup() {
      const els = {}; for (const id of ["urls","max","start","stop","retry","status","failed","failedCount"]) els[id] = { value: "", textContent: "", hidden: false }; const document = { getElementById: id => (els[id] ??= { value: "", textContent: "", hidden: false }) };
      vm.runInContext(fs.readFileSync(SRC + "popup.js", "utf8"), vm.createContext({ chrome, document, console, parseInt, Number, Math }));
      return els;
    },
    async popupStart(text, max) { const el = this.popup(); await this.idle(); el.urls.value = text; el.max.value = String(max); await el.start.onclick(); return el; },
    async popupStop() { const el = this.popup(); await el.stop.onclick(); return el; },
    async popupRetry() { const el = this.popup(); await el.retry.onclick(); return el; },
    navigate(id, url) { this.tabs.get(id).url = url; L.updated.forEach(f => f(id, { url })); },
    replace(oldId) { const t = this.tabs.get(oldId); this.tabs.delete(oldId); const n = nextId++; this.tabs.set(n, { ...t, id: n }); L.replaced.forEach(f => f(n, oldId)); },
  };
  return env;
}
