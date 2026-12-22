const $ = (id) => document.getElementById(id);

async function refresh() {
  const st = await chrome.storage.local.get({ queue: [], active: [], failed: [], max: 10, running: false });
  $("max").value = st.max;
  $("status").textContent =
    `${st.running ? "Çalışıyor" : "Durdu"} — kuyrukta ${st.queue.length} link, ${st.active.length} sekme açık`;
  $("failed").hidden = st.failed.length === 0;
  $("failedCount").textContent = st.failed.length;
}

async function send(msg) {
  await chrome.runtime.sendMessage(msg);
  await refresh();
}

function readMax() {
  const n = parseInt($("max").value, 10);
  return Number.isNaN(n) ? 10 : Math.max(1, n);
}

$("start").onclick = async () => {
  const urls = $("urls").value
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
  $("urls").value = "";
  await send({ type: "add", urls, max: readMax() });
};

$("stop").onclick = () => send({ type: "stop" });
$("retry").onclick = () => send({ type: "retry" });

refresh();
