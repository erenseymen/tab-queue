import { makeEnv } from "./harness.mjs";
const urls = n => Array.from({ length: n }, (_, i) => `https://e.com/${i}`).join("\n");
let pass = 0, fail = 0;
async function t(name, fn) { try { const r = await fn(); console.log(r === true ? "PASS" : "FAIL", name, r === true ? "" : "→ " + r); r === true ? pass++ : fail++; } catch (e) { console.log("ERR ", name, e); fail++; } }
const ids = e => [...e.tabs.keys()];

await t("temel: 25 link, max 10 → 10 sekme, 15 kuyrukta", async () => {
  const e = makeEnv(); await e.popupStart(urls(25), 10); await e.idle();
  return e.tabs.size === 10 && e.store.queue.length === 15 && e.badge === "15" || `tabs=${e.tabs.size} q=${e.store.queue.length} badge=${e.badge}`;
});
await t("kapatınca sıradaki açılır, sıra korunur", async () => {
  const e = makeEnv(); await e.popupStart(urls(12), 3); await e.idle();
  e.close(ids(e)[0]); await e.idle();
  const u = [...e.tabs.values()].map(t => t.url.split("/").pop()).join(",");
  return u === "1,2,3" || u;
});
await t("aynı anda 5 sekme kapat (pencere kapatma) → çift açılış yok", async () => {
  const e = makeEnv(); await e.popupStart(urls(30), 10); await e.idle();
  ids(e).slice(0, 5).forEach(id => e.close(id)); await e.idle();
  return e.tabs.size === 10 && e.store.queue.length === 15 || `tabs=${e.tabs.size} q=${e.store.queue.length}`;
});
await t("kullanıcının kendi sekmesini kapatması kuyruktan açtırmaz", async () => {
  const e = makeEnv(); const u = e.userOpen(); await e.popupStart(urls(15), 5); await e.idle();
  e.close(u); await e.idle();
  return e.tabs.size === 5 && e.store.queue.length === 10 || `tabs=${e.tabs.size} q=${e.store.queue.length}`;
});
await t("Durdur → kapatınca yeni açılmaz", async () => {
  const e = makeEnv(); await e.popupStart(urls(15), 5); await e.idle();
  await e.popupStop(); e.close(ids(e)[0]); await e.idle();
  return e.tabs.size === 4 || `tabs=${e.tabs.size}`;
});
await t("geçersiz satırlar elenir", async () => {
  const e = makeEnv(); await e.popupStart("foo\nftp://x\nhttps://a.com  http://b.com\n\n", 10); await e.idle();
  return e.tabs.size === 2 || `tabs=${e.tabs.size}`;
});
await t("max=0/boş → 1/10'a düşer", async () => {
  const e = makeEnv(); await e.popupStart(urls(5), "0"); await e.idle(); const a = e.tabs.size;
  const f = makeEnv(); await f.popupStart(urls(15), ""); await f.idle();
  return a === 1 && f.tabs.size === 10 || `max0→${a} boş→${f.tabs.size}`;
});
await t("çalışırken yeni link ekle → sona eklenir", async () => {
  const e = makeEnv(); await e.popupStart(urls(8), 3); await e.idle();
  await e.popupStart("https://new.com", 3); await e.idle();
  return e.store.queue.length === 6 && e.store.queue.at(-1) === "https://new.com" || JSON.stringify(e.store.queue);
});
await t("YARIŞ: popup Başlat ile sekme kapatma aynı anda → link kaybı yok", async () => {
  const e = makeEnv(); await e.popupStart(urls(8), 3); await e.idle();
  const p = e.popupStart("https://new1.com\nhttps://new2.com", 3); e.close(ids(e)[0]); await p; await e.idle();
  const all = [...e.store.queue, ...[...e.tabs.values()].map(t => t.url)];
  return all.includes("https://new1.com") && all.includes("https://new2.com") || `yeni linkler kayboldu; kuyruk=${e.store.queue.length}`;
});
await t("açılamayan link sessizce kaybolmaz", async () => {
  const e = makeEnv({ failUrls: ["https://e.com/1"], failOnce: true }); await e.popupStart(urls(3), 10); await e.idle();
  if (e.tabs.size !== 2) return `hatalı linkten sonrakiler açılmadı: tabs=${e.tabs.size}`;
  if (!e.store.failed.includes("https://e.com/1")) return `e.com/1 ne açık ne kuyrukta (atıldı)`;
  const el = e.popup(); await e.idle(); if (el.failed.hidden || el.failedCount.textContent !== 1) return "popup başarısız linki göstermiyor";
  await e.popupRetry(); await e.idle();
  return e.store.failed.length === 0 && (e.store.queue.includes("https://e.com/1") || [...e.tabs.values()].some(t => t.url === "https://e.com/1")) || "geri ekleme çalışmadı";
});
await t("kuyruk bitince 'N sekme açık' sayısı güncel kalır", async () => {
  const e = makeEnv(); await e.popupStart(urls(3), 10); await e.idle();
  ids(e).forEach(id => e.close(id)); await e.idle();
  return e.store.active.length === 0 || `hepsi kapalı ama active=${e.store.active.length} (popup "${e.store.active.length} sekme açık" der)`;
});
await t("tarayıcı yeniden başlatma → limit aşılmaz", async () => {
  const e = makeEnv(); await e.popupStart(urls(30), 10); await e.idle();
  e.restart(); e.startup(); await e.idle();
  return e.tabs.size <= 10 || `restart sonrası ${e.tabs.size} sekme (geri yüklenen 10 + yeni ${e.tabs.size - 10})`;
});
await t("service worker uykudan uyanınca (lock sıfırlanır) çalışmaya devam", async () => {
  const e = makeEnv(); await e.popupStart(urls(10), 3); await e.idle();
  e.ctx.lock = Promise.resolve(); e.close(ids(e)[0]); await e.idle();
  return e.tabs.size === 3 || `tabs=${e.tabs.size}`;
});
await t("yeniden başlatma sonrası kapatma → sıradaki açılır", async () => {
  const e = makeEnv(); await e.popupStart(urls(30), 10); await e.idle();
  e.restart(); e.startup(); await e.idle(); e.close(ids(e)[0]); await e.idle();
  return e.tabs.size === 10 && e.store.queue.length === 19 || `tabs=${e.tabs.size} q=${e.store.queue.length}`;
});
await t("sekmede başka sayfaya gidip yeniden başlatma → yine eşleşir", async () => {
  const e = makeEnv(); await e.popupStart(urls(30), 10); await e.idle();
  e.navigate(ids(e)[0], "https://baska.com/x"); await e.idle(); e.restart(); e.startup(); await e.idle();
  return e.tabs.size === 10 || `tabs=${e.tabs.size}`;
});
await t("onReplaced → sekme sayılmaya devam eder", async () => {
  const e = makeEnv(); await e.popupStart(urls(10), 3); await e.idle();
  e.replace(ids(e)[0]); await e.idle(); e.close(ids(e).at(-1)); await e.idle();
  return e.tabs.size === 3 && e.store.queue.length === 6 || `tabs=${e.tabs.size} q=${e.store.queue.length}`;
});
await t("Durdur → rozet ve popup durumu", async () => {
  const e = makeEnv(); await e.popupStart(urls(15), 5); await e.idle();
  const el = await e.popupStop();
  return el.status.textContent === "Durdu — kuyrukta 10 link, 5 sekme açık" || el.status.textContent;
});
await t("popup Başlat'tan sonra durum metni güncel", async () => {
  const e = makeEnv(); const el = await e.popupStart(urls(15), 5);
  return el.status.textContent === "Çalışıyor — kuyrukta 10 link, 5 sekme açık" || el.status.textContent;
});
await t("pencere yokken linkler atılmaz, pencere gelince açılır", async () => {
  const e = makeEnv(); await e.popupStart(urls(3), 2); await e.idle(); ids(e).forEach(id => e.tabs.delete(id));
  e.noWindows = true; e.startup(); await e.idle();
  if (e.store.queue.length !== 1 || e.store.failed.length) return `q=${e.store.queue.length} failed=${e.store.failed.length}`;
  e.noWindows = false; e.startup(); await e.idle();
  return e.tabs.size === 1 && e.store.queue.length === 0 || `tabs=${e.tabs.size}`;
});
await t("v1.0 kaydından (düz id listesi) geçiş → fazladan sekme yok", async () => {
  const e = makeEnv(); const a = [1,2,3].map(() => e.userOpen("https://old.com"));
  await e.chrome.storage.local.set({ queue: ["https://e.com/x"], active: a, max: 3, running: true });
  e.close(e.userOpen()); await e.idle();
  return e.tabs.size === 3 && e.store.active[0].id === a[0] || `tabs=${e.tabs.size}`;
});
console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exitCode = fail ? 1 : 0;
