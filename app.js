// AI Commons 前端：只通过 Worker 访问数据，不保存任何 Notion 凭证。
const WORKER_URL = "https://ai-commons-worker.cynthiazhao0411.workers.dev";

const statusEl = document.getElementById("status");
const listEl = document.getElementById("list");

function setStatus(kind, text) {
  statusEl.className = "status " + kind;
  statusEl.textContent = text;
}

async function checkConnection() {
  setStatus("loading", "正在连接服务…");
  try {
    const res = await fetch(`${WORKER_URL}/api/health`);
    if (!res.ok) throw new Error("bad status " + res.status);
    const data = await res.json();
    if (data.ok && data.notionSecretConfigured) {
      setStatus("ok", "已连接");
    } else {
      setStatus("error", "服务已响应，但未完成配置");
    }
  } catch (err) {
    setStatus("error", "连接失败，请稍后再试");
  }
}

function renderEmpty() {
  listEl.innerHTML = '<p class="empty">还没有内容，之后这里会显示最新讨论。</p>';
}

checkConnection();
renderEmpty();
