const S = chrome.storage.local;
const DEFAULTS = { queue: [], active: [], failed: [], max: 10, running: false };
let lock = Promise.resolve();

// Storage'a dokunan her işlem bu sıradan geçer; böylece eşzamanlı olaylar
// birbirinin yazdığını ezmez ve çift açılış olmaz.
function serial(fn) {
  const p = lock.then(fn);
  lock = p.catch(console.error);
  return p;
}

// active: kuyruktan açılan sekmeler, [{ id, url }]. URL, tarayıcı yeniden
// başlayınca (sekme kimlikleri değişir) sekmeleri yeniden eşleştirmek için tutulur.
async function prune(st) {
  const tabs = new Map((await chrome.tabs.query({})).map((t) => [t.id, t]));
  return st.active
    .map((a) => (typeof a === "number" ? { id: a, url: tabs.get(a)?.url ?? "" } : a)) // v1.0 kaydı: düz id
    .filter((a) => tabs.has(a.id));
}

async function doFill() {
  const st = await S.get(DEFAULTS);
  const active = await prune(st);
  const { queue, failed } = st;
  let running = st.running;

  if (running) {
    while (active.length < st.max && queue.length) {
      const url = queue.shift();
      try {
        const tab = await chrome.tabs.create({ url, active: false });
        active.push({ id: tab.id, url });
      } catch (e) {
        console.warn("Açılamadı:", url, e);
        if ((await chrome.windows.getAll()).length === 0) {
          queue.unshift(url); // açık pencere yok: link bozuk değil, sonra tekrar dene
          break;
        }
        failed.push(url);
      }
    }
    running = queue.length > 0;
  }

  await S.set({ queue, active, failed, running });
  setBadge(queue.length, running);
}

// Tarayıcı yeniden açıldığında geri yüklenen sekmeleri URL'ye göre eski kayıtlarla eşleştir.
async function remap() {
  const st = await S.get(DEFAULTS);
  const tabs = await chrome.tabs.query({});
  const used = new Set();
  const active = [];
  for (const a of st.active) {
    const t = tabs.find((t) => !used.has(t.id) && (t.url === a.url || t.pendingUrl === a.url));
    if (t) {
      used.add(t.id);
      active.push({ id: t.id, url: a.url });
    }
  }
  await S.set({ active });
}

function setBadge(n, running) {
  chrome.action.setBadgeText({ text: running || n ? String(n) : "" });
}

const fill = () => serial(doFill);

chrome.tabs.onRemoved.addListener(fill);

chrome.tabs.onUpdated.addListener((id, info) => {
  if (!info.url) return;
  serial(async () => {
    const { active } = await S.get(DEFAULTS);
    const a = active.find((a) => a.id === id);
    if (a && a.url !== info.url) {
      a.url = info.url;
      await S.set({ active });
    }
  });
});

chrome.tabs.onReplaced.addListener((added, removed) => {
  serial(async () => {
    const { active } = await S.get(DEFAULTS);
    const a = active.find((a) => a.id === removed);
    if (a) {
      a.id = added;
      await S.set({ active });
    }
  });
});

chrome.runtime.onStartup.addListener(() => {
  serial(remap);
  fill();
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const ops = {
    add: async () => {
      const st = await S.get(DEFAULTS);
      await S.set({ queue: st.queue.concat(msg.urls), max: msg.max, running: true });
    },
    stop: () => S.set({ running: false }),
    retry: async () => {
      const st = await S.get(DEFAULTS);
      await S.set({ queue: st.failed.concat(st.queue), failed: [] });
    },
  };
  const op = ops[msg.type];
  if (!op) return;
  serial(op)
    .then(fill)
    .then(() => reply({ ok: true }), (e) => reply({ ok: false, error: String(e) }));
  return true; // yanıt asenkron
});
