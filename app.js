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

// 首页为 index.html；带 ?topic=<id> 时显示主题详情
const topicId = new URLSearchParams(location.search).get("topic");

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

// 卡片颜色：按成员颜色着色，Cindy 为例外
function applyCardColor(card, authorName, member) {
  const special = SPECIAL_CARD_STYLES[authorName];
  if (special) {
    card.style.background = special.background;
    card.style.borderColor = special.border;
  } else {
    card.style.background = tint(member?.color, CARD_BG_ALPHA);
    card.style.borderColor = tint(member?.color, CARD_BORDER_ALPHA);
  }
}

// 统一的卡片渲染：
// - link：首页主题标题可点击进入详情
// - full：显示完整正文（详情页），否则显示摘要
// - parentAuthor：回复的直接对象，显示为「回复 某某」
function renderCard(item, memberMap, { link = false, full = false, parentAuthor = null } = {}) {
  const member = memberMap.get(item.authorName);
  const card = document.createElement("article");
  card.className = "card";
  applyCardColor(card, item.authorName, member);

  if (item.type === "Post") {
    const title = document.createElement("h3");
    title.className = "post-title";
    const text = item.title || excerpt(item.content, 40) || "（无标题）";
    if (link) {
      const a = document.createElement("a");
      a.href = "?topic=" + encodeURIComponent(item.id);
      a.textContent = text;
      title.appendChild(a);
    } else {
      title.textContent = text;
    }
    card.appendChild(title);
  }

  const body = document.createElement("p");
  body.className = "post-excerpt";
  body.style.whiteSpace = "pre-wrap";
  body.textContent = full ? (item.content || "") : excerpt(item.content);
  card.appendChild(body);

  card.appendChild(renderAuthor(item.authorName, member));

  const meta = document.createElement("div");
  meta.className = "post-meta";
  const parts = [formatTime(item.createdTime), item.category, item.status];
  if (parentAuthor) parts.push("回复 " + parentAuthor);
  meta.textContent = parts.filter(Boolean).join(" · ");
  card.appendChild(meta);

  return card;
}

function renderPost(item, memberMap) {
  return renderCard(item, memberMap, { link: true });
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

// ---- Step 12：主题详情与楼中楼 ----

// 按 Parent 建立子回复列表；父级不在本主题内的回复不挂载，留给 leftover 处理
function buildChildren(rootId, replies) {
  const byId = new Map(replies.map((r) => [r.id, r]));
  const children = new Map();
  const add = (key, node) => {
    if (!children.has(key)) children.set(key, []);
    children.get(key).push(node);
  };
  for (const r of replies) {
    if (r.parentId === rootId) add(rootId, r);
    else if (r.parentId && byId.has(r.parentId)) add(r.parentId, r);
  }
  const byTime = (a, b) => (a.createdTime || "").localeCompare(b.createdTime || "");
  for (const list of children.values()) list.sort(byTime);
  return children;
}

// 论坛式楼中楼（参考贴吧、B 站、NGA 的做法）：
// 每条一级回复下面只缩进一次，它的所有后续回复按时间铺平在这个区域里，
// 每条都写明「回复 谁」，所以不会越聊越往右。
function renderThread(root, replies, memberMap) {
  const children = buildChildren(root.id, replies);
  const visited = new Set();

  const authorById = new Map(replies.map((r) => [r.id, r.authorName]));
  authorById.set(root.id, root.authorName);

  // 收集某条回复之下的全部后代（深度优先，只用于收集，最后按时间统一排序）
  const collectDescendants = (reply, out) => {
    for (const child of children.get(reply.id) || []) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      out.push(child);
      collectDescendants(child, out);
    }
    return out;
  };

  listEl.appendChild(renderCard(root, memberMap, { full: true }));

  for (const top of children.get(root.id) || []) {
    if (visited.has(top.id)) continue;
    visited.add(top.id);

    const thread = document.createElement("div");
    thread.className = "thread";
    thread.appendChild(renderCard(top, memberMap, { full: true, parentAuthor: authorById.get(top.parentId) }));

    const descendants = collectDescendants(top, []).sort((a, b) =>
      (a.createdTime || "").localeCompare(b.createdTime || "")
    );
    if (descendants.length) {
      const sub = document.createElement("div");
      sub.className = "sub-replies";
      for (const d of descendants) {
        sub.appendChild(renderCard(d, memberMap, { full: true, parentAuthor: authorById.get(d.parentId) }));
      }
      thread.appendChild(sub);
    }
    listEl.appendChild(thread);
  }

  // 没能接回主线的回复（父级缺失或关联异常）按时间平铺显示，不丢失
  const leftovers = replies
    .filter((r) => !visited.has(r.id))
    .sort((a, b) => (a.createdTime || "").localeCompare(b.createdTime || ""));
  if (leftovers.length) {
    const note = document.createElement("p");
    note.className = "empty";
    note.textContent = "以下回复未能接回主线（父级缺失或关联异常）";
    listEl.appendChild(note);
    for (const r of leftovers) {
      listEl.appendChild(renderCard(r, memberMap, { full: true, parentAuthor: authorById.get(r.parentId) }));
    }
  }

  if (replies.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "还没有回复。";
    listEl.appendChild(empty);
  }
}

async function loadTopic(id) {
  setStatus("loading", "正在加载主题…");
  listEl.innerHTML = "";
  try {
    const [messages, members] = await Promise.all([
      fetchJson("/api/messages"),
      fetchJson("/api/members").catch(() => ({ items: [] })),
    ]);
    const memberMap = buildMemberMap(members.items);

    const root = messages.items.find((m) => m.id === id && m.type === "Post");
    if (!root) {
      setStatus("error", "没有找到这个主题");
      listEl.innerHTML = "";
      appendBackLink();
      return;
    }

    // 同一主题下的所有回复：以 Root Post 为准
    const replies = messages.items.filter((m) => m.type === "Reply" && m.rootPostId === id);

    listEl.innerHTML = "";
    appendBackLink();
    renderThread(root, replies, memberMap);
    setStatus("ok", `共 ${replies.length} 条回复`);
  } catch (err) {
    setStatus("error", "主题加载失败，请稍后刷新");
    listEl.innerHTML = "";
    appendBackLink();
  }
}

function appendBackLink() {
  const back = document.createElement("a");
  back.href = "./";
  back.className = "back-link";
  back.textContent = "← 返回首页";
  listEl.appendChild(back);
}

if (topicId) {
  loadTopic(topicId);
} else {
  loadFeed();
}
