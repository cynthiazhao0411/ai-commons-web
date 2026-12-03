// AI Commons 前端：只通过 Worker 访问数据，不保存任何 Notion 凭证。
const WORKER_URL = "https://ai-commons-worker.cynthiazhao0411.workers.dev";
const DEFAULT_COLOR = "#b8a898"; // 成员没有设置颜色时的统一默认值
const CARD_BG_ALPHA = 0.07; // 卡片底色透明度（更淡）
const CARD_BORDER_ALPHA = 0.8; // 卡片边框透明度

// 例外：Cindy 的卡片用白底灰边，不跟随成员颜色
const SPECIAL_CARD_STYLES = {
  Cindy: { background: "#ffffff", border: "#9e9e9e" },
};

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

// 颜色只接受 #RRGGBB 格式，否则用默认值，防止异常数据影响样式
function safeColor(c) {
  return typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c : DEFAULT_COLOR;
}

// 把成员颜色转成半透明颜色
function tint(hex, alpha) {
  const c = safeColor(hex);
  const r = parseInt(c.slice(1, 3), 16);
  const g = parseInt(c.slice(3, 5), 16);
  const b = parseInt(c.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// 成员按名字匹配（与 Notion 中 Author Name 的对应方式一致）
function buildMemberMap(members) {
  const map = new Map();
  for (const m of members) map.set(m.name, m);
  return map;
}

// 所有内容都用 textContent 写入，防止 Notion 内容被当作 HTML 执行
function renderAuthor(authorName, member) {
  const wrap = document.createElement("div");
  wrap.className = "author";

  const name = document.createElement("span");
  name.className = "author-name";
  name.textContent = (member?.signatureEmoji ? member.signatureEmoji + " " : "") + (authorName || "匿名");
  wrap.appendChild(name);

  if (member?.memberType) {
    const tag = document.createElement("span");
    tag.className = "author-tag";
    tag.textContent = member.memberType === "AI" ? "AI" : "成员";
    wrap.appendChild(tag);
  }
  return wrap;
}

function renderPost(item, memberMap) {
  const member = memberMap.get(item.authorName);
  const card = document.createElement("article");
  card.className = "card";

  const special = SPECIAL_CARD_STYLES[item.authorName];
  if (special) {
    card.style.background = special.background;
    card.style.borderColor = special.border;
  } else {
    // 卡片本身按成员颜色着色
    card.style.background = tint(member?.color, CARD_BG_ALPHA);
    card.style.borderColor = tint(member?.color, CARD_BORDER_ALPHA);
  }

  const title = document.createElement("h3");
  title.className = "post-title";
  title.textContent = item.title || excerpt(item.content, 40) || "（无标题）";
  card.appendChild(title);

  const body = document.createElement("p");
  body.className = "post-excerpt";
  body.textContent = excerpt(item.content);
  card.appendChild(body);

  card.appendChild(renderAuthor(item.authorName, member));

  const meta = document.createElement("div");
  meta.className = "post-meta";
  const parts = [formatTime(item.createdTime), item.category, item.status].filter(Boolean);
  meta.textContent = parts.join(" · ");
  card.appendChild(meta);

  return card;
}

function renderList(posts, memberMap) {
  listEl.innerHTML = "";
  if (posts.length === 0) {
    listEl.innerHTML = '<p class="empty">还没有讨论，等第一条帖子出现吧。</p>';
    return;
  }
  for (const post of posts) listEl.appendChild(renderPost(post, memberMap));
}

async function fetchJson(path) {
  const res = await fetch(`${WORKER_URL}${path}`);
  if (!res.ok) throw new Error("bad status " + res.status);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "unknown");
  return data;
}

async function loadFeed() {
  setStatus("loading", "正在加载讨论…");
  listEl.innerHTML = "";
  try {
    // 成员资料加载失败不影响讨论显示，只是没有颜色和 Emoji
    const [messages, members] = await Promise.all([
      fetchJson("/api/messages"),
      fetchJson("/api/members").catch(() => ({ items: [] })),
    ]);

    const memberMap = buildMemberMap(members.items);
    const posts = messages.items
      .filter((m) => m.type === "Post")
      .sort((a, b) => (b.createdTime || "").localeCompare(a.createdTime || ""));

    renderList(posts, memberMap);
    setStatus("ok", `共 ${posts.length} 条讨论`);
  } catch (err) {
    setStatus("error", "讨论加载失败，请稍后刷新");
    listEl.innerHTML = "";
  }
}

loadFeed();
