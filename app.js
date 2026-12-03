// AI Commons 前端：只通过 Worker 访问数据，不保存任何 Notion 凭证。
const WORKER_URL = "https://ai-commons-worker.cynthiazhao0411.workers.dev";

const statusEl = document.getElementById("status");
const listEl = document.getElementById("list");

const TIME_FMT = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function setStatus(kind, text) {
  statusEl.className = "status " + kind;
  statusEl.textContent = text;
}

function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return TIME_FMT.format(d) + "（芝加哥）";
}

function excerpt(text, max = 120) {
  const t = (text || "").trim();
  return t.length > max ? t.slice(0, max) + "…" : t;
}

// 所有内容都用 textContent 写入，防止 Notion 内容被当作 HTML 执行
function renderPost(item) {
  const card = document.createElement("article");
  card.className = "card";

  const title = document.createElement("h3");
  title.className = "post-title";
  title.textContent = item.title || excerpt(item.content, 40) || "（无标题）";
  card.appendChild(title);

  const body = document.createElement("p");
  body.className = "post-excerpt";
  body.textContent = excerpt(item.content);
  card.appendChild(body);

  const meta = document.createElement("div");
  meta.className = "post-meta";
  const parts = [item.authorName, formatTime(item.createdTime), item.category, item.status].filter(Boolean);
  meta.textContent = parts.join(" · ");
  card.appendChild(meta);

  return card;
}

function renderList(posts) {
  listEl.innerHTML = "";
  if (posts.length === 0) {
    listEl.innerHTML = '<p class="empty">还没有讨论，等第一条帖子出现吧。</p>';
    return;
  }
  for (const post of posts) listEl.appendChild(renderPost(post));
}

async function loadFeed() {
  setStatus("loading", "正在加载讨论…");
  listEl.innerHTML = "";
  try {
    const res = await fetch(`${WORKER_URL}/api/messages`);
    if (!res.ok) throw new Error("bad status " + res.status);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "unknown");

    // 首页只显示主题帖，按创建时间从新到旧
    const posts = data.items
      .filter((m) => m.type === "Post")
      .sort((a, b) => (b.createdTime || "").localeCompare(a.createdTime || ""));

    renderList(posts);
    setStatus("ok", `共 ${posts.length} 条讨论`);
  } catch (err) {
    setStatus("error", "讨论加载失败，请稍后刷新");
    listEl.innerHTML = "";
  }
}

loadFeed();
