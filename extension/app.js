/* ================================================================
   StarTab — 太空主题 Chrome 新标签页
   基于 tab-out 改造，添加：
   1. 中文时间格式
   2. 用户名配置
   3. 快捷方式栏功能
   ================================================================ */

'use strict';

/* ----------------------------------------------------------------
   配置
   ---------------------------------------------------------------- */
const CONFIG = {
  userName: 'Derek Zhao',  // 修改这里设置你的名字
  backgroundImage: '',  // 自定义背景图片URL，留空使用默认
  defaultShortcuts: [
    { name: 'derek', url: 'https://blog.dqtx.cc/', icon: 'icons/derek.png' },
    { name: 'twitter', url: 'https://x.com' },
    { name: 'youtube', url: 'https://www.youtube.com/' },
    { name: 'github', url: 'https://github.com/dqtx760' },
    { name: 'notion', url: 'https://www.notion.so/LifeOS-1a5351994e4080e79edcda09672ef592' },
    { name: 'feishu', url: 'https://xodnytdcaw.feishu.cn/wiki/', icon: 'icons/feishu.png' },
    { name: 'v2ex', url: 'https://www.v2ex.com/' },
    { name: 'nodeseek', url: 'https://www.nodeseek.com/' },
    { name: 'linuxdo', url: 'https://linux.do/latest' },
    { name: 'deepflood', url: 'https://www.deepflood.com/' }
  ],
  defaultQuickLinks: [
    { name: 'Muse', url: 'https://muse.ai/' },
    { name: 'ChatGPT', url: 'https://chatgpt.com/' },
    { name: 'Claude', url: 'https://claude.ai/' },
    { name: 'Gemini', url: 'https://gemini.google.com/' },
    { name: 'Kimi', url: 'https://kimi.moonshot.cn/' },
    { name: '谷歌Studio', url: 'https://aistudio.google.com/prompts/new_chat' },
    { name: 'Grok', url: 'https://x.com/i/grok', icon: 'https://www.google.com/s2/favicons?domain=grok.com&sz=32' },
    { name: '秘塔搜索', url: 'https://metaso.cn/' },
    { name: '腾讯元宝', url: 'https://yuanbao.tencent.com/' },
    { name: 'DeepSeek', url: 'https://chat.deepseek.com/' }
  ]
};

/* ----------------------------------------------------------------
   CHROME TABS — 直接 API 访问
   ---------------------------------------------------------------- */
let openTabs = [];

async function fetchOpenTabs() {
  try {
    const extensionId = chrome.runtime.id;
    const newtabUrl = `chrome-extension://${extensionId}/index.html`;

    const tabs = await chrome.tabs.query({});
    openTabs = tabs.map(t => ({
      id:       t.id,
      url:      t.url,
      title:    t.title,
      windowId: t.windowId,
      active:   t.active,
      isTabOut: t.url === newtabUrl || t.url === 'chrome://newtab/',
    }));
  } catch {
    openTabs = [];
  }
}

async function closeTabsByUrls(urls) {
  if (!urls || urls.length === 0) return;

  const targetHostnames = [];
  const exactUrls = new Set();

  for (const u of urls) {
    if (u.startsWith('file://')) {
      exactUrls.add(u);
    } else {
      try { targetHostnames.push(new URL(u).hostname); }
      catch { /* skip unparseable */ }
    }
  }

  const allTabs = await chrome.tabs.query({});
  const toClose = allTabs
    .filter(tab => {
      const tabUrl = tab.url || '';
      if (tabUrl.startsWith('file://') && exactUrls.has(tabUrl)) return true;
      try {
        const tabHostname = new URL(tabUrl).hostname;
        return tabHostname && targetHostnames.includes(tabHostname);
      } catch { return false; }
    })
    .map(tab => tab.id);

  if (toClose.length > 0) await chrome.tabs.remove(toClose);
  await fetchOpenTabs();
}

async function closeTabsExact(urls) {
  if (!urls || urls.length === 0) return;
  const urlSet = new Set(urls);
  const allTabs = await chrome.tabs.query({});
  const toClose = allTabs.filter(t => urlSet.has(t.url)).map(t => t.id);
  if (toClose.length > 0) await chrome.tabs.remove(toClose);
  await fetchOpenTabs();
}

async function focusTab(url) {
  if (!url) return;
  const allTabs = await chrome.tabs.query({});
  const currentWindow = await chrome.windows.getCurrent();

  let matches = allTabs.filter(t => t.url === url);

  if (matches.length === 0) {
    try {
      const targetHost = new URL(url).hostname;
      matches = allTabs.filter(t => {
        try { return new URL(t.url).hostname === targetHost; }
        catch { return false; }
      });
    } catch {}
  }

  if (matches.length === 0) return;

  const match = matches.find(t => t.windowId !== currentWindow.id) || matches[0];
  await chrome.tabs.update(match.id, { active: true });
  await chrome.windows.update(match.windowId, { focused: true });
}

async function closeDuplicateTabs(urls, keepOne = true) {
  const allTabs = await chrome.tabs.query({});
  const toClose = [];

  for (const url of urls) {
    const matching = allTabs.filter(t => t.url === url);
    if (keepOne) {
      const keep = matching.find(t => t.active) || matching[0];
      for (const tab of matching) {
        if (tab.id !== keep.id) toClose.push(tab.id);
      }
    } else {
      for (const tab of matching) toClose.push(tab.id);
    }
  }

  if (toClose.length > 0) await chrome.tabs.remove(toClose);
  await fetchOpenTabs();
}

async function closeTabOutDupes() {
  const extensionId = chrome.runtime.id;
  const newtabUrl = `chrome-extension://${extensionId}/index.html`;

  const allTabs = await chrome.tabs.query({});
  const currentWindow = await chrome.windows.getCurrent();
  const tabOutTabs = allTabs.filter(t =>
    t.url === newtabUrl || t.url === 'chrome://newtab/'
  );

  if (tabOutTabs.length <= 1) return;

  const keep =
    tabOutTabs.find(t => t.active && t.windowId === currentWindow.id) ||
    tabOutTabs.find(t => t.active) ||
    tabOutTabs[0];
  const toClose = tabOutTabs.filter(t => t.id !== keep.id).map(t => t.id);
  if (toClose.length > 0) await chrome.tabs.remove(toClose);
  await fetchOpenTabs();
}

/* ----------------------------------------------------------------
   SAVED FOR LATER — chrome.storage.local
   ---------------------------------------------------------------- */
async function saveTabForLater(tab) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  deferred.push({
    id:        Date.now().toString(),
    url:       tab.url,
    title:     tab.title,
    savedAt:   new Date().toISOString(),
    completed: false,
    dismissed: false,
  });
  await chrome.storage.local.set({ deferred });
}

async function getSavedTabs() {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const visible = deferred.filter(t => !t.dismissed);
  return {
    active:   visible.filter(t => !t.completed),
    archived: visible.filter(t => t.completed),
  };
}

const DEFAULT_CATEGORIES = [
  { id: 'plugins', name: '浏览器插件', icon: '🧩' },
  { id: 'web', name: '在线网站', icon: '🌐' },
  { id: 'software', name: '优质软件', icon: '💻' },
  { id: 'opensource', name: '开源项目', icon: '⚡' },
  { id: 'docs', name: '文档', icon: '📄' },
  { id: 'social', name: '社媒', icon: '📱' }
];

let currentCategory = 'all';        // 'all' (待整理池) | categoryId
let searchQuery = '';
let draggedItemId = null;
let activePopover = null;
let activeModal = null;
let activeContextMenu = null;

async function getCategories() {
  const { archiveCategories } = await chrome.storage.local.get('archiveCategories');
  if (!archiveCategories || !Array.isArray(archiveCategories) || archiveCategories.length === 0) {
    await chrome.storage.local.set({ archiveCategories: DEFAULT_CATEGORIES });
    return DEFAULT_CATEGORIES;
  }
  const filtered = archiveCategories.filter(c => c.id !== 'uncategorized');
  if (filtered.length !== archiveCategories.length) {
    await chrome.storage.local.set({ archiveCategories: filtered });
  }
  return filtered;
}

async function addCategory(name, icon = '📁') {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const categories = await getCategories();
  const id = 'cat_' + Date.now();
  const newCat = { id, name: trimmed, icon };
  categories.push(newCat);
  await chrome.storage.local.set({ archiveCategories: categories });
  return newCat;
}

async function renameCategory(id, newName) {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const categories = await getCategories();
  const cat = categories.find(c => c.id === id);
  if (cat && !cat.system) {
    cat.name = trimmed;
    await chrome.storage.local.set({ archiveCategories: categories });
  }
}

async function deleteCategory(id) {
  const categories = await getCategories();
  const index = categories.findIndex(c => c.id === id);
  if (index !== -1 && !categories[index].system) {
    categories.splice(index, 1);
    await chrome.storage.local.set({ archiveCategories: categories });
    const { deferred = [] } = await chrome.storage.local.get('deferred');
    let changed = false;
    deferred.forEach(t => {
      if (t.category === id) {
        t.category = 'uncategorized';
        changed = true;
      }
    });
    if (changed) {
      await chrome.storage.local.set({ deferred });
    }
  }
}

async function checkOffSavedTab(id) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.completed = true;
    tab.completedAt = new Date().toISOString();
    if (!tab.category) {
      tab.category = 'uncategorized';
    }
    await chrome.storage.local.set({ deferred });
  }
}

async function archiveSavedTab(id, categoryId = 'uncategorized') {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.completed = true;
    tab.completedAt = new Date().toISOString();
    tab.category = categoryId;
    await chrome.storage.local.set({ deferred });
  }
}

async function unarchiveSavedTab(id) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.completed = false;
    delete tab.completedAt;
    await chrome.storage.local.set({ deferred });
  }
}

async function moveArchiveTabCategory(id, targetCategoryId) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.category = targetCategoryId;
    await chrome.storage.local.set({ deferred });
  }
}

async function dismissSavedTab(id) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.dismissed = true;
    await chrome.storage.local.set({ deferred });
  }
}

async function deleteArchiveTab(id) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const index = deferred.findIndex(t => t.id === id);
  if (index !== -1) {
    deferred.splice(index, 1);
    await chrome.storage.local.set({ deferred });
  }
}

/* ----------------------------------------------------------------
   图片加载失败处理（事件委托，避免 CSP 问题）
   ---------------------------------------------------------------- */
document.addEventListener('error', (e) => {
  if (e.target.tagName === 'IMG' && e.target.classList.contains('favicon-img')) {
    e.target.style.display = 'none';
  }
  if (e.target.tagName === 'IMG' && e.target.closest('.shortcut-icon')) {
    e.target.style.display = 'none';
    e.target.closest('.shortcut-icon').innerHTML = '🌐';
  }
}, true);

/* ----------------------------------------------------------------
   UI HELPERS
   ---------------------------------------------------------------- */
function playCloseSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    const duration = 0.25;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      const pos = i / data.length;
      const env = pos < 0.1 ? pos / 0.1 : Math.pow(1 - (pos - 0.1) / 0.9, 1.5);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(4000, t);
    filter.frequency.exponentialRampToValueAtTime(400, t + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t);

    setTimeout(() => ctx.close(), 500);
  } catch {
    // Audio not supported — fail silently
  }
}

function shootConfetti(x, y) {
  const colors = [
    '#f97316', '#fb923c', '#10b981', '#34d399',
    '#64748b', '#94a3b8', '#cbd5e1', '#ef4444',
  ];

  const particleCount = 17;

  for (let i = 0; i < particleCount; i++) {
    const el = document.createElement('div');
    const isCircle = Math.random() > 0.5;
    const size = 5 + Math.random() * 6;
    const color = colors[Math.floor(Math.random() * colors.length)];

    el.style.cssText = `
      position: fixed;
      left: ${x}px;
      top: ${y}px;
      width: ${size}px;
      height: ${size}px;
      background: ${color};
      border-radius: ${isCircle ? '50%' : '2px'};
      pointer-events: none;
      z-index: 9999;
      transform: translate(-50%, -50%);
      opacity: 1;
    `;
    document.body.appendChild(el);

    const angle   = Math.random() * Math.PI * 2;
    const speed   = 60 + Math.random() * 120;
    const vx      = Math.cos(angle) * speed;
    const vy      = Math.sin(angle) * speed - 80;
    const gravity = 200;

    const startTime = performance.now();
    const duration  = 700 + Math.random() * 200;

    function frame(now) {
      const elapsed  = (now - startTime) / 1000;
      const progress = elapsed / (duration / 1000);

      if (progress >= 1) { el.remove(); return; }

      const px = vx * elapsed;
      const py = vy * elapsed + 0.5 * gravity * elapsed * elapsed;
      const opacity = progress < 0.5 ? 1 : 1 - (progress - 0.5) * 2;
      const rotate  = elapsed * 200 * (isCircle ? 0 : 1);

      el.style.transform = `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) rotate(${rotate}deg)`;
      el.style.opacity = opacity;

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }
}

function animateCardOut(card) {
  if (!card) return;

  const rect = card.getBoundingClientRect();
  shootConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);

  card.classList.add('closing');
  setTimeout(() => {
    card.remove();
    checkAndShowEmptyState();
  }, 300);
}

function showToast(message) {
  const toast = document.getElementById('toast');
  document.getElementById('toastText').textContent = message;
  toast.classList.add('visible');
  setTimeout(() => toast.classList.remove('visible'), 2500);
}

function checkAndShowEmptyState() {
  const missionsEl = document.getElementById('openTabsMissions');
  if (!missionsEl) return;

  const remaining = missionsEl.querySelectorAll('.mission-card:not(.closing)').length;
  if (remaining > 0) return;

  missionsEl.innerHTML = `
    <div class="missions-empty-state">
      <div class="empty-checkmark">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
        </svg>
      </div>
      <div class="empty-title">Inbox zero, but for tabs.</div>
      <div class="empty-subtitle">You're free.</div>
    </div>
  `;

  const countEl = document.getElementById('openTabsSectionCount');
  if (countEl) countEl.textContent = '0 domains';
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const then = new Date(dateStr);
  const now  = new Date();
  const diffMins  = Math.floor((now - then) / 60000);
  const diffHours = Math.floor((now - then) / 3600000);
  const diffDays  = Math.floor((now - then) / 86400000);

  if (diffMins < 1)   return 'just now';
  if (diffMins < 60)  return diffMins + ' min ago';
  if (diffHours < 24) return diffHours + ' hr' + (diffHours !== 1 ? 's' : '') + ' ago';
  if (diffDays === 1) return 'yesterday';
  return diffDays + ' days ago';
}

// 英文问候语
function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return `Good morning!  ${CONFIG.userName}`;
  if (hour >= 12 && hour < 14) return `Good noon!  ${CONFIG.userName}`;
  if (hour >= 14 && hour < 18) return `Good afternoon!  ${CONFIG.userName}`;
  return `Good evening!  ${CONFIG.userName}`;
}

// 日期格式：2026/04/15 Wed
function getDateDisplay() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const weekday = weekdays[now.getDay()];

  return `${year}/${month}/${day} ${weekday}`;
}

/* ----------------------------------------------------------------
   域名 & 标题清理
   ---------------------------------------------------------------- */
const FRIENDLY_DOMAINS = {
  'github.com':           'GitHub',
  'www.github.com':       'GitHub',
  'youtube.com':          'YouTube',
  'www.youtube.com':      'YouTube',
  'x.com':                'X',
  'www.x.com':            'X',
  'twitter.com':          'X',
  'www.twitter.com':      'X',
  'google.com':           'Google',
  'www.google.com':       'Google',
  'mail.google.com':      'Gmail',
  'adsense.google.com':   'AdSense',
  'studio.youtube.com':   'YouTube Studio',
  'flow.microsoft.com':   'Microsoft Flow',
};

function friendlyDomain(hostname) {
  if (!hostname) return '';
  if (FRIENDLY_DOMAINS[hostname]) return FRIENDLY_DOMAINS[hostname];

  let clean = hostname
    .replace(/^www\./, '')
    .replace(/\.(com|org|net|io|co|ai|dev|app|so|me|xyz|info|us|uk|co\.uk|co\.jp)$/, '');

  return clean.split('.').map(part => capitalize(part)).join(' ');
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function stripTitleNoise(title) {
  if (!title) return '';
  title = title.replace(/^\(\d+\+?\)\s*/, '');
  title = title.replace(/\s*\([\d,]+\+?\)\s*/g, ' ');
  title = title.replace(/\s*[\-\u2010-\u2015]\s*[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g, '');
  title = title.replace(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g, '');
  title = title.replace(/\s+on X:\s*/, ': ');
  title = title.replace(/\s*\/\s*X\s*$/, '');
  return title.trim();
}

function cleanTitle(title, hostname) {
  if (!title || !hostname) return title || '';

  const friendly = friendlyDomain(hostname);
  const domain   = hostname.replace(/^www\./, '');
  const seps     = [' - ', ' | ', ' — ', ' · ', ' – '];

  for (const sep of seps) {
    const idx = title.lastIndexOf(sep);
    if (idx === -1) continue;
    const suffix     = title.slice(idx + sep.length).trim();
    const suffixLow  = suffix.toLowerCase();
    if (
      suffixLow === domain.toLowerCase() ||
      suffixLow === friendly.toLowerCase() ||
      suffixLow === domain.replace(/\.\w+$/, '').toLowerCase() ||
      domain.toLowerCase().includes(suffixLow) ||
      friendly.toLowerCase().includes(suffixLow)
    ) {
      const cleaned = title.slice(0, idx).trim();
      if (cleaned.length >= 5) return cleaned;
    }
  }
  return title;
}

function smartTitle(title, url) {
  if (!url) return title || '';
  let pathname = '', hostname = '';
  try { const u = new URL(url); pathname = u.pathname; hostname = u.hostname; }
  catch { return title || ''; }

  const titleIsUrl = !title || title === url || title.startsWith(hostname) || title.startsWith('http');

  if ((hostname === 'x.com' || hostname === 'twitter.com' || hostname === 'www.x.com') && pathname.includes('/status/')) {
    const username = pathname.split('/')[1];
    if (username) return titleIsUrl ? `@${username} 的帖子` : title;
  }

  if (hostname === 'github.com' || hostname === 'www.github.com') {
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const [owner, repo, ...rest] = parts;
      if (rest[0] === 'issues' && rest[1]) return `${owner}/${repo} Issue #${rest[1]}`;
      if (rest[0] === 'pull'   && rest[1]) return `${owner}/${repo} PR #${rest[1]}`;
      if (titleIsUrl) return `${owner}/${repo}`;
    }
  }

  if ((hostname === 'www.youtube.com' || hostname === 'youtube.com') && pathname === '/watch') {
    if (titleIsUrl) return 'YouTube 视频';
  }

  return title || url;
}

/* ----------------------------------------------------------------
   SVG ICONS
   ---------------------------------------------------------------- */
const ICONS = {
  tabs:    `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3 8.25V18a2.25 2.25 0 0 0 2.25 2.25h13.5A2.25 2.25 0 0 0 21 18V8.25m-18 0V6a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 6v2.25m-18 0h18" /></svg>`,
  close:   `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>`,
  archive: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m6 4.125l2.25 2.25m0 0l2.25 2.25M12 13.875l2.25-2.25M12 13.875l-2.25 2.25M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" /></svg>`,
  focus:   `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="m4.5 19.5 15-15m0 0H8.25m11.25 0v11.25" /></svg>`,
  bookmark: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z" /></svg>`,
};

/* ----------------------------------------------------------------
   内存中的域名分组
   ---------------------------------------------------------------- */
let domainGroups = [];

/* ----------------------------------------------------------------
   快捷方式功能
   ---------------------------------------------------------------- */
async function loadShortcuts() {
  try {
    const result = await chrome.storage.sync.get('shortcuts');
    return result.shortcuts || CONFIG.defaultShortcuts;
  } catch {
    return CONFIG.defaultShortcuts;
  }
}

async function saveShortcuts(shortcuts) {
  try {
    await chrome.storage.sync.set({ shortcuts });
  } catch (err) {
    console.error('保存快捷方式失败:', err);
  }
}

// 自定义图标映射
const CUSTOM_ICONS = {
  'youtube': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#FF0000"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>',
  'twitter': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#ffffff"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  'github': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#ffffff"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>',
  'notion': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#ffffff"><path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.98-.7-2.055-.607L3.01 2.295c-.466.08-.56.28-.374.466l1.823 1.447zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.84-.046.933-.56.933-1.167V6.354c0-.606-.233-.933-.746-.887l-15.177.887c-.56.046-.747.326-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952l1.448.327s0 .84-1.168.84l-3.22.186c-.094-.186 0-.653.327-.746l.84-.233V9.854L7.83 9.76c-.094-.42.14-1.026.793-1.073l3.454-.233 4.764 7.28v-6.44l-1.215-.14c-.093-.514.28-.887.747-.933l3.22-.187zm-12.29-2.892l12.842-.793c1.542-.14 1.915-.046 2.849.7l3.08 2.295c.7.56.933.7.933 1.353v15.68c0 1.306-.467 2.053-2.054 2.146l-15.41.887c-1.214.093-1.822.047-2.516-.607L2.14 18.9c-.746-.84-.933-1.4-.933-2.608V5.233c0-1.12.466-1.96 1.634-2.053l3.613-.14z"/></svg>',
};

function renderShortcuts(shortcuts) {
  const grid = document.getElementById('shortcutsGrid');
  const section = document.getElementById('shortcutsSection');

  if (!shortcuts || shortcuts.length === 0) {
    if (grid) grid.style.display = 'none';
    return;
  }

  if (section) section.style.display = 'block';
  if (grid) {
    grid.style.display = 'flex';
  grid.innerHTML = shortcuts.map(shortcut => {
    const customIcon = CUSTOM_ICONS[shortcut.name];
    let domain = '';
    let faviconUrl = '';
    
    if (!customIcon) {
      if (shortcut.icon) {
        faviconUrl = shortcut.icon;
      } else if (shortcut.name === 'derek') {
        faviconUrl = 'icons/derek.png';
      } else if (shortcut.name === 'feishu') {
        faviconUrl = 'icons/feishu.png';
      } else {
        try { domain = new URL(shortcut.url).hostname; } catch {}
        faviconUrl = domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=32` : '';
      }
    }

    const extraStyle = [
      shortcut.name === 'derek' ? 'border-radius:50%' : ''
    ].filter(Boolean).join(';');

    return `
      <a href="${shortcut.url}" class="shortcut-item" target="_blank" title="${shortcut.name}">
        <div class="shortcut-icon">
          ${customIcon || (faviconUrl
            ? `<img src="${faviconUrl}" alt="${shortcut.name}" ${extraStyle ? `style="${extraStyle}"` : ''}>`
            : '🌐')}
        </div>
      </a>
    `;
  }).join('');

  grid.querySelectorAll('img').forEach(img => {
    img.addEventListener('error', () => {
      if (img.alt === 'derek' && !img.src.includes('avatar.jpg')) {
        img.src = 'https://blog.dqtx.cc/avatar.jpg';
      } else {
        img.parentElement.textContent = '🌐';
      }
    });
  });
  }
}

/* ----------------------------------------------------------------
   常用网址超链接功能（第二排超链接）
   ---------------------------------------------------------------- */
async function loadQuickLinks() {
  if (typeof LOCAL_QUICK_LINKS !== 'undefined' && Array.isArray(LOCAL_QUICK_LINKS)) {
    return LOCAL_QUICK_LINKS;
  }
  try {
    const result = await chrome.storage.sync.get('quickLinks');
    return result.quickLinks || CONFIG.defaultQuickLinks;
  } catch {
    return CONFIG.defaultQuickLinks;
  }
}

function renderQuickLinks(quickLinks) {
  const row = document.getElementById('quickLinksRow');
  const section = document.getElementById('shortcutsSection');

  if (!quickLinks || quickLinks.length === 0) {
    if (row) row.style.display = 'none';
    return;
  }

  if (section) section.style.display = 'block';
  if (row) {
    row.style.display = 'flex';
    row.innerHTML = quickLinks.map(link => {
      let domain = '';
      try { domain = new URL(link.url).hostname; } catch {}
      const faviconUrl = link.icon || (domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=32` : '');

      return `
        <a href="${link.url}" class="quicklink-item" target="_blank" title="${link.name}">
          <span class="quicklink-icon">
            ${faviconUrl ? `<img src="${faviconUrl}" alt="${link.name}">` : '🔗'}
          </span>
          <span class="quicklink-name">${link.name}</span>
        </a>
      `;
    }).join('');

    row.querySelectorAll('img').forEach(img => {
      img.addEventListener('error', () => {
        img.parentElement.textContent = '🔗';
      });
    });
  }
}

/* ----------------------------------------------------------------
   辅助函数：过滤浏览器内部页面
   ---------------------------------------------------------------- */
function getRealTabs() {
  return openTabs.filter(t => {
    const url = t.url || '';
    return (
      !url.startsWith('chrome://') &&
      !url.startsWith('chrome-extension://') &&
      !url.startsWith('about:') &&
      !url.startsWith('edge://') &&
      !url.startsWith('brave://')
    );
  });
}

function checkTabOutDupes() {
  const tabOutTabs = openTabs.filter(t => t.isTabOut);
  const banner  = document.getElementById('tabOutDupeBanner');
  const countEl = document.getElementById('tabOutDupeCount');
  if (!banner) return;

  if (tabOutTabs.length > 1) {
    countEl.textContent = tabOutTabs.length;
    banner.style.display = 'flex';
  } else {
    banner.style.display = 'none';
  }
}

/* ----------------------------------------------------------------
   溢出芯片（"+N more" 展开按钮）
   ---------------------------------------------------------------- */
function buildOverflowChips(hiddenTabs, urlCounts = {}) {
  const hiddenChips = hiddenTabs.map(tab => {
    const label    = cleanTitle(smartTitle(stripTitleNoise(tab.title || ''), tab.url), '');
    const count    = urlCounts[tab.url] || 1;
    const dupeTag  = count > 1 ? ` <span class="chip-dupe-badge">(${count}x)</span>` : '';
    const chipClass = count > 1 ? ' chip-has-dupes' : '';
    const safeUrl   = (tab.url || '').replace(/"/g, '&quot;');
    const safeTitle = label.replace(/"/g, '&quot;');
    let domain = '';
    try { domain = new URL(tab.url).hostname; } catch {}
    const faviconUrl = domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=16` : '';
    return `<div class="page-chip clickable${chipClass}" data-action="focus-tab" data-tab-url="${safeUrl}" title="${safeTitle}">
      ${faviconUrl ? `<img class="chip-favicon favicon-img" src="${faviconUrl}" alt="">` : ''}
      <span class="chip-text">${label}</span>${dupeTag}
      <div class="chip-actions">
        <button class="chip-action chip-save" data-action="defer-single-tab" data-tab-url="${safeUrl}" data-tab-title="${safeTitle}" title="保存以备后用">
          ${ICONS.bookmark}
        </button>
        <button class="chip-action chip-close" data-action="close-single-tab" data-tab-url="${safeUrl}" title="关闭此标签页">
          ${ICONS.close}
        </button>
      </div>
    </div>`;
  }).join('');

  return `
    <div class="page-chips-overflow" style="display:none">${hiddenChips}</div>
    <div class="page-chip page-chip-overflow clickable" data-action="expand-chips">
      <span class="chip-text">还有 ${hiddenTabs.length} 个</span>
    </div>`;
}

/* ----------------------------------------------------------------
   域名卡片渲染
   ---------------------------------------------------------------- */
function renderDomainCard(group) {
  const tabs      = group.tabs || [];
  const tabCount  = tabs.length;
  const isLanding = group.domain === '__landing-pages__';
  const stableId  = 'domain-' + group.domain.replace(/[^a-z0-9]/g, '-');

  const urlCounts = {};
  for (const tab of tabs) urlCounts[tab.url] = (urlCounts[tab.url] || 0) + 1;
  const dupeUrls   = Object.entries(urlCounts).filter(([, c]) => c > 1);
  const hasDupes   = dupeUrls.length > 0;
  const totalExtras = dupeUrls.reduce((s, [, c]) => s + c - 1, 0);

  const tabBadge = `<span class="open-tabs-badge">
    ${ICONS.tabs}
    ${tabCount} tab${tabCount !== 1 ? 's' : ''}
  </span>`;

  const dupeBadge = hasDupes
    ? `<span class="open-tabs-badge" style="color:var(--accent-amber);background:rgba(249,115,22,0.12);">
        ${totalExtras} duplicate${totalExtras !== 1 ? 's' : ''}
      </span>`
    : '';

  const seen = new Set();
  const uniqueTabs = [];
  for (const tab of tabs) {
    if (!seen.has(tab.url)) { seen.add(tab.url); uniqueTabs.push(tab); }
  }

  const visibleTabs = uniqueTabs.slice(0, 8);
  const extraCount  = uniqueTabs.length - visibleTabs.length;

  const pageChips = visibleTabs.map(tab => {
    let label = cleanTitle(smartTitle(stripTitleNoise(tab.title || ''), tab.url), group.domain);
    try {
      const parsed = new URL(tab.url);
      if (parsed.hostname === 'localhost' && parsed.port) label = `${parsed.port} ${label}`;
    } catch {}
    const count    = urlCounts[tab.url];
    const dupeTag  = count > 1 ? ` <span class="chip-dupe-badge">(${count}x)</span>` : '';
    const chipClass = count > 1 ? ' chip-has-dupes' : '';
    const safeUrl   = (tab.url || '').replace(/"/g, '&quot;');
    const safeTitle = label.replace(/"/g, '&quot;');
    let domain = '';
    try { domain = new URL(tab.url).hostname; } catch {}
    const faviconUrl = domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=16` : '';
    return `<div class="page-chip clickable${chipClass}" data-action="focus-tab" data-tab-url="${safeUrl}" title="${safeTitle}">
      ${faviconUrl ? `<img class="chip-favicon favicon-img" src="${faviconUrl}" alt="">` : ''}
      <span class="chip-text">${label}</span>${dupeTag}
      <div class="chip-actions">
        <button class="chip-action chip-save" data-action="defer-single-tab" data-tab-url="${safeUrl}" data-tab-title="${safeTitle}" title="保存以备后用">
          ${ICONS.bookmark}
        </button>
        <button class="chip-action chip-close" data-action="close-single-tab" data-tab-url="${safeUrl}" title="关闭此标签页">
          ${ICONS.close}
        </button>
      </div>
    </div>`;
  }).join('') + (extraCount > 0 ? buildOverflowChips(uniqueTabs.slice(8), urlCounts) : '');

  let actionsHtml = `
    <button class="action-btn close-tabs" data-action="close-domain-tabs" data-domain-id="${stableId}">
      ${ICONS.close}
      Close ${tabCount} tab${tabCount !== 1 ? 's' : ''}
    </button>`;

  if (hasDupes) {
    const dupeUrlsEncoded = dupeUrls.map(([url]) => encodeURIComponent(url)).join(',');
    actionsHtml += `
      <button class="action-btn" data-action="dedup-keep-one" data-dupe-urls="${dupeUrlsEncoded}">
        Close ${totalExtras} duplicate${totalExtras !== 1 ? 's' : ''}
      </button>`;
  }

  const displayName = isLanding ? 'Home' : (group.label || friendlyDomain(group.domain));

  return `
    <div class="mission-card domain-card ${hasDupes ? 'has-amber-bar' : 'has-neutral-bar'}" data-domain-id="${stableId}">
      <div class="status-bar"></div>
      <div class="mission-content">
        <div class="mission-top">
          <span class="mission-name">
            ${displayName}
          </span>
          ${tabBadge}
          ${dupeBadge}
        </div>
        <div class="mission-pages">${pageChips}</div>
        <div class="actions">${actionsHtml}</div>
      </div>
      <div class="mission-meta">
        <div class="mission-page-count">${tabCount}</div>
        <div class="mission-page-label">tabs</div>
      </div>
    </div>`;
}

/* ----------------------------------------------------------------
   SAVED FOR LATER — 渲染右栏
   ---------------------------------------------------------------- */
function openCategoryPopover(buttonEl, mode, itemId) {
  activePopover = { mode, id: itemId };
  const popover = document.getElementById('categoryPopover');
  const listEl = document.getElementById('categoryPopoverList');
  if (!popover || !listEl) return;

  getCategories().then(categories => {
    const unfiledOption = `
      <button class="category-popover-item" data-category-id="uncategorized">
        <span>📥</span>
        <span>全部 (待整理)</span>
      </button>
    `;
    const folderOptions = categories.map(cat => `
      <button class="category-popover-item" data-category-id="${cat.id}">
        <span>${cat.icon || '📁'}</span>
        <span>${cat.name}</span>
      </button>
    `).join('');
    listEl.innerHTML = unfiledOption + folderOptions;
    popover.style.display = 'block';
    const rect = buttonEl.getBoundingClientRect();
    const popoverWidth = 180;
    let left = rect.left + window.scrollX;
    let top = rect.bottom + window.scrollY + 6;

    if (left + popoverWidth > window.innerWidth - 12) {
      left = window.innerWidth - popoverWidth - 12;
    }
    if (top + 220 > window.innerHeight + window.scrollY) {
      top = rect.top + window.scrollY - 200;
    }

    popover.style.left = `${Math.max(10, left)}px`;
    popover.style.top = `${Math.max(10, top)}px`;
  });
}

function closeCategoryPopover() {
  const popover = document.getElementById('categoryPopover');
  if (popover) popover.style.display = 'none';
  activePopover = null;
}

function openCategoryModal(options) {
  activeModal = options;
  const modal = document.getElementById('categoryModal');
  const title = document.getElementById('categoryModalTitle');
  const input = document.getElementById('categoryModalInput');
  if (!modal || !title || !input) return;

  if (options.type === 'create') {
    title.textContent = '新建分类文件夹';
    input.placeholder = '分类名称，如：AI工具...';
    input.value = '';
  } else if (options.type === 'rename') {
    title.textContent = '重命名分类';
    input.placeholder = '请输入分类名称...';
    input.value = options.currentName || '';
  } else if (options.type === 'rename-item') {
    title.textContent = '自定义网页名称';
    input.placeholder = '请输入网页名称...';
    input.value = options.currentTitle || '';
  }

  modal.style.display = 'flex';
  setTimeout(() => {
    input.focus();
    input.select();
  }, 50);
}

function closeCategoryModal() {
  const modal = document.getElementById('categoryModal');
  if (modal) modal.style.display = 'none';
  activeModal = null;
}

/* ----------------------------------------------------------------
   SAVED FOR LATER — 渲染左栏
   ---------------------------------------------------------------- */
/* ----------------------------------------------------------------
   SAVED & ARCHIVE — 渲染左栏（单行/换行分类 + 待整理池逻辑 + 拖拽）
   ---------------------------------------------------------------- */
async function renderDeferredColumn() {
  const column = document.getElementById('deferredColumn');
  const pillsEl = document.getElementById('categoryPills');
  const itemsListEl = document.getElementById('deferredItemsList');
  const emptyEl = document.getElementById('deferredEmpty');

  if (!column) return;

  try {
    const { deferred = [] } = await chrome.storage.local.get('deferred');
    const visible = deferred.filter(t => !t.dismissed);
    const categories = await getCategories();

    if (visible.length === 0 && categories.length === 0) {
      column.style.display = 'none';
      return;
    }

    column.style.display = 'block';

    // 1. 统计数量：
    // "全部" 是待整理池，只统计尚未分配到任何具体文件夹的内容
    const unfiledItems = visible.filter(t => !t.category || t.category === 'uncategorized');
    const catCounts = { all: unfiledItems.length };
    categories.forEach(c => {
      catCounts[c.id] = visible.filter(t => t.category === c.id).length;
    });

    // 2. 渲染分类胶囊栏
    const allPill = `<button class="category-pill ${currentCategory === 'all' ? 'active' : ''}" data-category-id="all" title="拖到这里可移回全部 (待整理)"><span>全部</span><span class="pill-badge">${catCounts.all}</span></button>`;

    const catPills = categories.map(cat => {
      const count = catCounts[cat.id] || 0;
      const isActive = currentCategory === cat.id;
      return `<button class="category-pill ${isActive ? 'active' : ''}" data-category-id="${cat.id}" data-category-name="${cat.name}" data-system="${!!cat.system}"><span>${cat.name}</span><span class="pill-badge">${count}</span></button>`;
    }).join('');

    const addBtn = `<button class="category-pill add-pill" id="addCategoryPillBtn" title="新建分类">+</button>`;

    if (pillsEl) pillsEl.innerHTML = allPill + catPills + addBtn;

    // 3. 筛选当前展示的内容
    let filtered;
    if (searchQuery) {
      // 搜索模式下跨文件夹全局检索
      filtered = visible.filter(t => {
        const title = (t.title || '').toLowerCase();
        const url = (t.url || '').toLowerCase();
        return title.includes(searchQuery) || url.includes(searchQuery);
      });
    } else if (currentCategory === 'all') {
      // "全部" 视图只展示待整理内容（已归入具体文件夹的不在此处显示）
      filtered = unfiledItems;
    } else {
      // 具体文件夹展示归属于该文件夹的内容
      filtered = visible.filter(t => t.category === currentCategory);
    }

    // 4. 渲染条目列表
    if (filtered.length === 0) {
      if (itemsListEl) itemsListEl.innerHTML = '';
      if (emptyEl) {
        emptyEl.style.display = 'block';
        emptyEl.textContent = currentCategory === 'all' ? '全部内容已整理完成 🎉' : '暂无内容';
      }
    } else {
      if (emptyEl) emptyEl.style.display = 'none';
      if (itemsListEl) {
        itemsListEl.innerHTML = filtered.map(item => renderDeferredItemRow(item, categories)).join('');
      }
    }

    // 5. 挂载拖拽事件监听
    setupDragAndDrop();

  } catch (err) {
    console.warn('[tab-out] Could not load saved tabs:', err);
    column.style.display = 'none';
  }
}

function renderDeferredItemRow(item, categories) {
  let domain = '';
  try { domain = new URL(item.url).hostname.replace(/^www\./, ''); } catch {}
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=16`;
  const cat = categories.find(c => c.id === item.category);
  const catName = cat ? cat.name : '全部 (待整理)';

  return `
    <div class="deferred-item" draggable="true" data-deferred-id="${item.id}" data-category-id="${item.category || 'uncategorized'}">
      <input type="checkbox" class="deferred-checkbox" data-action="toggle-complete-tab" data-deferred-id="${item.id}" ${item.completed ? 'checked' : ''} title="${item.completed ? '标记为未读' : '标记为已读'}">
      <div class="deferred-info">
        <a href="${item.url}" target="_blank" rel="noopener" class="deferred-title" title="${(item.title || '').replace(/"/g, '&quot;')}">
          <img class="favicon-img" src="${faviconUrl}" alt="" style="width:13px;height:13px;vertical-align:-2px;margin-right:4px">${item.title || item.url}
        </a>
        <div class="deferred-meta">
          <span>${domain}</span>
          ${searchQuery && item.category && item.category !== 'uncategorized' ? `<span class="deferred-cat-badge">${catName}</span>` : ''}
        </div>
      </div>
      <div class="deferred-actions">
        <button class="deferred-btn" data-action="rename-saved-item" data-deferred-id="${item.id}" title="重命名网页">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" style="width:12px;height:12px"><path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" /></svg>
        </button>
        <button class="deferred-btn delete-btn" data-action="delete-saved-item" data-deferred-id="${item.id}" title="删除">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" style="width:13px;height:13px"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
        </button>
      </div>
    </div>`;
}

function setupDragAndDrop() {
  const items = document.querySelectorAll('.deferred-item');
  const pills = document.querySelectorAll('.category-pill');

  items.forEach(item => {
    item.addEventListener('dragstart', (e) => {
      draggedItemId = item.dataset.deferredId;
      e.dataTransfer.setData('text/plain', draggedItemId);
      e.dataTransfer.effectAllowed = 'move';
      item.classList.add('is-dragging');
    });

    item.addEventListener('dragend', () => {
      item.classList.remove('is-dragging');
      draggedItemId = null;
      pills.forEach(p => p.classList.remove('drag-over'));
    });
  });

  pills.forEach(pill => {
    if (pill.id === 'addCategoryPillBtn') return;

    pill.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      pill.classList.add('drag-over');
    });

    pill.addEventListener('dragleave', () => {
      pill.classList.remove('drag-over');
    });

    pill.addEventListener('drop', async (e) => {
      e.preventDefault();
      pill.classList.remove('drag-over');
      const targetCatId = pill.dataset.categoryId;
      const itemId = e.dataTransfer.getData('text/plain') || draggedItemId;

      if (!itemId) return;

      if (targetCatId === 'all') {
        await moveArchiveTabCategory(itemId, 'uncategorized');
        showToast('已移回全部 (待整理)');
      } else {
        const categories = await getCategories();
        const cat = categories.find(c => c.id === targetCatId);
        const catName = cat ? cat.name : '对应分类';
        await moveArchiveTabCategory(itemId, targetCatId);
        showToast(`已移动到「${catName}」`);
      }

      await renderDeferredColumn();
    });
  });
}
/* ----------------------------------------------------------------
   Main Dashboard Renderer
   ---------------------------------------------------------------- */
async function renderStaticDashboard() {
  // --- Background Image ---
  const bgEl = document.querySelector('.space-bg');
  const bgImage = typeof LOCAL_BACKGROUND_IMAGE !== 'undefined' ? LOCAL_BACKGROUND_IMAGE : CONFIG.backgroundImage;
  if (bgEl && bgImage) {
    bgEl.style.backgroundImage = `url('${bgImage}'), radial-gradient(ellipse at bottom, rgba(30, 58, 95, 0.4) 0%, transparent 70%)`;
  }

  // --- Header ---
  const greetingEl = document.getElementById('greeting');
  const dateEl     = document.getElementById('dateDisplay');
  if (greetingEl) greetingEl.innerHTML = getGreeting() + ' 🪐';
  if (dateEl)     dateEl.textContent     = getDateDisplay();

  // --- Load shortcuts & quick links ---
  const shortcuts = await loadShortcuts();
  renderShortcuts(shortcuts);
  const quickLinks = await loadQuickLinks();
  renderQuickLinks(quickLinks);

  // --- Fetch tabs ---
  await fetchOpenTabs();
  const realTabs = getRealTabs();

  // --- Group tabs by domain ---
  const LANDING_PAGE_PATTERNS = [
    { hostname: 'mail.google.com', test: (p, h) =>
        !h.includes('#inbox/') && !h.includes('#sent/') && !h.includes('#search/') },
    { hostname: 'x.com',               pathExact: ['/home'] },
    { hostname: 'www.linkedin.com',    pathExact: ['/'] },
    { hostname: 'github.com',          pathExact: ['/'] },
    { hostname: 'www.youtube.com',     pathExact: ['/'] },
    ...(typeof LOCAL_LANDING_PAGE_PATTERNS !== 'undefined' ? LOCAL_LANDING_PAGE_PATTERNS : []),
  ];

  function isLandingPage(url) {
    try {
      const parsed = new URL(url);
      return LANDING_PAGE_PATTERNS.some(p => {
        const hostnameMatch = p.hostname
          ? parsed.hostname === p.hostname
          : p.hostnameEndsWith
            ? parsed.hostname.endsWith(p.hostnameEndsWith)
            : false;
        if (!hostnameMatch) return false;
        if (p.test)       return p.test(parsed.pathname, url);
        if (p.pathPrefix) return parsed.pathname.startsWith(p.pathPrefix);
        if (p.pathExact)  return p.pathExact.includes(parsed.pathname);
        return parsed.pathname === '/';
      });
    } catch { return false; }
  }

  domainGroups = [];
  const groupMap    = {};
  const landingTabs = [];

  const customGroups = typeof LOCAL_CUSTOM_GROUPS !== 'undefined' ? LOCAL_CUSTOM_GROUPS : [];

  function matchCustomGroup(url) {
    try {
      const parsed = new URL(url);
      return customGroups.find(r => {
        const hostMatch = r.hostname
          ? parsed.hostname === r.hostname
          : r.hostnameEndsWith
            ? parsed.hostname.endsWith(r.hostnameEndsWith)
            : false;
        if (!hostMatch) return false;
        if (r.pathPrefix) return parsed.pathname.startsWith(r.pathPrefix);
        return true;
      }) || null;
    } catch { return null; }
  }

  for (const tab of realTabs) {
    try {
      if (isLandingPage(tab.url)) {
        landingTabs.push(tab);
        continue;
      }

      const customRule = matchCustomGroup(tab.url);
      if (customRule) {
        const key = customRule.groupKey;
        if (!groupMap[key]) groupMap[key] = { domain: key, label: customRule.groupLabel, tabs: [] };
        groupMap[key].tabs.push(tab);
        continue;
      }

      let hostname;
      if (tab.url && tab.url.startsWith('file://')) {
        hostname = 'local-files';
      } else {
        hostname = new URL(tab.url).hostname;
      }
      if (!hostname) continue;

      if (!groupMap[hostname]) groupMap[hostname] = { domain: hostname, tabs: [] };
      groupMap[hostname].tabs.push(tab);
    } catch {
      // Skip malformed URLs
    }
  }

  if (landingTabs.length > 0) {
    groupMap['__landing-pages__'] = { domain: '__landing-pages__', tabs: landingTabs };
  }

  const landingHostnames = new Set(LANDING_PAGE_PATTERNS.map(p => p.hostname).filter(Boolean));
  const landingSuffixes = LANDING_PAGE_PATTERNS.map(p => p.hostnameEndsWith).filter(Boolean);
  function isLandingDomain(domain) {
    if (landingHostnames.has(domain)) return true;
    return landingSuffixes.some(s => domain.endsWith(s));
  }
  domainGroups = Object.values(groupMap).sort((a, b) => {
    const aIsLanding = a.domain === '__landing-pages__';
    const bIsLanding = b.domain === '__landing-pages__';
    if (aIsLanding !== bIsLanding) return aIsLanding ? -1 : 1;

    const aIsPriority = isLandingDomain(a.domain);
    const bIsPriority = isLandingDomain(b.domain);
    if (aIsPriority !== bIsPriority) return aIsPriority ? -1 : 1;

    return b.tabs.length - a.tabs.length;
  });

  // --- Render domain cards ---
  const openTabsSection      = document.getElementById('openTabsSection');
  const openTabsMissionsEl   = document.getElementById('openTabsMissions');
  const openTabsSectionCount = document.getElementById('openTabsSectionCount');
  const openTabsSectionTitle = document.getElementById('openTabsSectionTitle');

  if (domainGroups.length > 0 && openTabsSection) {
    if (openTabsSectionTitle) openTabsSectionTitle.textContent = 'Open tabs';
    openTabsSectionCount.innerHTML = `${domainGroups.length} domain${domainGroups.length !== 1 ? 's' : ''} &nbsp;&middot;&nbsp; <button class="action-btn close-tabs" data-action="close-all-open-tabs" style="font-size:11px;padding:3px 10px;">${ICONS.close} Close all ${realTabs.length} tabs</button>`;
    openTabsMissionsEl.innerHTML = domainGroups.map(g => renderDomainCard(g)).join('');
    openTabsSection.style.display = 'block';
  } else if (openTabsSection) {
    openTabsSection.style.display = 'none';
  }

  // --- Footer stats ---
  const statTabs = document.getElementById('statTabs');
  if (statTabs) statTabs.textContent = openTabs.length;

  // --- Check for duplicate Tab Out tabs ---
  checkTabOutDupes();

  // --- Render "Saved for Later" column ---
  await renderDeferredColumn();
}

async function renderDashboard() {
  await renderStaticDashboard();
}

/* ----------------------------------------------------------------
   Event Handlers
   ---------------------------------------------------------------- */
document.addEventListener('click', async (e) => {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  if (action === 'close-tabout-dupes') {
    await closeTabOutDupes();
    playCloseSound();
    const banner = document.getElementById('tabOutDupeBanner');
    if (banner) {
      banner.style.transition = 'opacity 0.4s';
      banner.style.opacity = '0';
      setTimeout(() => { banner.style.display = 'none'; banner.style.opacity = '1'; }, 400);
    }
    showToast('Closed extra Tab Out tabs');
    return;
  }

  const card = actionEl.closest('.mission-card');

  if (action === 'expand-chips') {
    const overflowContainer = actionEl.parentElement.querySelector('.page-chips-overflow');
    if (overflowContainer) {
      overflowContainer.style.display = 'contents';
      actionEl.remove();
    }
    return;
  }

  if (action === 'focus-tab') {
    const tabUrl = actionEl.dataset.tabUrl;
    if (tabUrl) await focusTab(tabUrl);
    return;
  }

  if (action === 'close-single-tab') {
    e.stopPropagation();
    const tabUrl = actionEl.dataset.tabUrl;
    if (!tabUrl) return;

    const allTabs = await chrome.tabs.query({});
    const match   = allTabs.find(t => t.url === tabUrl);
    if (match) await chrome.tabs.remove(match.id);
    await fetchOpenTabs();

    playCloseSound();

    const chip = actionEl.closest('.page-chip');
    if (chip) {
      const rect = chip.getBoundingClientRect();
      shootConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);
      chip.style.transition = 'opacity 0.2s, transform 0.2s';
      chip.style.opacity    = '0';
      chip.style.transform  = 'scale(0.8)';
      setTimeout(() => {
        chip.remove();
        const parentCard = document.querySelector('.mission-card:has(.mission-pages:empty)');
        if (parentCard) animateCardOut(parentCard);
        document.querySelectorAll('.mission-card').forEach(c => {
          if (c.querySelectorAll('.page-chip[data-action="focus-tab"]').length === 0) {
            animateCardOut(c);
          }
        });
      }, 200);
    }

    const statTabs = document.getElementById('statTabs');
    if (statTabs) statTabs.textContent = openTabs.length;

    showToast('Tab closed');
    return;
  }

  if (action === 'defer-single-tab') {
    e.stopPropagation();
    const tabUrl   = actionEl.dataset.tabUrl;
    const tabTitle = actionEl.dataset.tabTitle || tabUrl;
    if (!tabUrl) return;

    try {
      await saveTabForLater({ url: tabUrl, title: tabTitle });
    } catch (err) {
      console.error('[tab-out] 保存标签页失败:', err);
      showToast('保存标签页失败');
      return;
    }

    const allTabs = await chrome.tabs.query({});
    const match   = allTabs.find(t => t.url === tabUrl);
    if (match) await chrome.tabs.remove(match.id);
    await fetchOpenTabs();

    const chip = actionEl.closest('.page-chip');
    if (chip) {
      chip.style.transition = 'opacity 0.2s, transform 0.2s';
      chip.style.opacity    = '0';
      chip.style.transform  = 'scale(0.8)';
      setTimeout(() => chip.remove(), 200);
    }

    showToast('Saved for later');
    await renderDeferredColumn();
    return;
  }

  if (action === 'rename-saved-item') {
    e.stopPropagation();
    const id = actionEl.dataset.deferredId;
    if (!id) return;
    const { deferred = [] } = await chrome.storage.local.get('deferred');
    const tab = deferred.find(t => t.id === id);
    if (tab) {
      openCategoryModal({ type: 'rename-item', itemId: id, currentTitle: tab.title || '' });
    }
    return;
  }

  if (action === 'open-popover-menu') {
    e.stopPropagation();
    const id = actionEl.dataset.deferredId;
    if (!id) return;
    openCategoryPopover(actionEl, 'move', id);
    return;
  }

  if (action === 'delete-saved-item') {
    e.stopPropagation();
    const id = actionEl.dataset.deferredId;
    if (!id) return;
    await deleteArchiveTab(id);
    const item = actionEl.closest('.deferred-item');
    if (item) {
      item.classList.add('removing');
      setTimeout(() => renderDeferredColumn(), 250);
    } else {
      await renderDeferredColumn();
    }
    return;
  }
  if (action === 'close-domain-tabs') {
    const domainId = actionEl.dataset.domainId;
    const group    = domainGroups.find(g => {
      return 'domain-' + g.domain.replace(/[^a-z0-9]/g, '-') === domainId;
    });
    if (!group) return;

    const urls      = group.tabs.map(t => t.url);
    const useExact  = group.domain === '__landing-pages__' || !!group.label;

    if (useExact) {
      await closeTabsExact(urls);
    } else {
      await closeTabsByUrls(urls);
    }

    if (card) {
      playCloseSound();
      animateCardOut(card);
    }

    const idx = domainGroups.indexOf(group);
    if (idx !== -1) domainGroups.splice(idx, 1);

    const groupLabel = group.domain === '__landing-pages__' ? 'Homepages' : (group.label || friendlyDomain(group.domain));
    showToast(`Closed ${urls.length} tab${urls.length !== 1 ? 's' : ''} from ${groupLabel}`);

    const statTabs = document.getElementById('statTabs');
    if (statTabs) statTabs.textContent = openTabs.length;
    return;
  }

  if (action === 'dedup-keep-one') {
    const urlsEncoded = actionEl.dataset.dupeUrls || '';
    const urls = urlsEncoded.split(',').map(u => decodeURIComponent(u)).filter(Boolean);
    if (urls.length === 0) return;

    await closeDuplicateTabs(urls, true);
    playCloseSound();

    actionEl.style.transition = 'opacity 0.2s';
    actionEl.style.opacity    = '0';
    setTimeout(() => actionEl.remove(), 200);

    if (card) {
      const badges = card.querySelectorAll('.open-tabs-badge');
      badges.forEach(b => {
        if (b.textContent.includes('duplicate') || b.textContent.includes('重复')) {
          b.style.transition = 'opacity 0.2s';
          b.style.opacity    = '0';
          setTimeout(() => b.remove(), 200);
        }
      });
      card.classList.remove('has-amber-bar');
    }

    showToast(`Closed ${totalExtras} duplicate${totalExtras !== 1 ? 's' : ''}`);
    return;
  }

  if (action === 'close-all-open-tabs') {
    const urls = getRealTabs().map(t => t.url);
    if (urls.length === 0) return;

    await closeTabsExact(urls);
    playCloseSound();
    showToast(`Closed all ${urls.length} tabs`);

    setTimeout(() => renderDashboard(), 300);
    return;
  }
});

// Category search input
document.addEventListener('input', (e) => {
  const searchInput = e.target.closest('#deferredSearchInput');
  if (!searchInput) return;
  searchQuery = searchInput.value.trim().toLowerCase();
  renderDeferredColumn();
});

// Category pill right-click context menu
document.addEventListener('contextmenu', async (e) => {
  const pill = e.target.closest('.category-pill');
  if (!pill || pill.id === 'addCategoryPillBtn') return;

  const catId = pill.dataset.categoryId;
  const isSystem = pill.dataset.system === 'true' || catId === 'all' || catId === 'uncategorized';
  if (isSystem) return;

  e.preventDefault();
  activeContextMenu = { categoryId: catId, name: pill.dataset.categoryName };

  const menu = document.getElementById('categoryContextMenu');
  if (!menu) return;
  menu.style.display = 'block';
  menu.style.left = `${Math.min(window.innerWidth - 150, e.clientX)}px`;
  menu.style.top = `${Math.min(window.innerHeight - 80, e.clientY)}px`;
});

// Category Popover, Modal & Pill Click Events
document.addEventListener('click', async (e) => {
  // Category pill click to filter
  const pill = e.target.closest('.category-pill');
  if (pill && pill.id !== 'addCategoryPillBtn') {
    currentCategory = pill.dataset.categoryId;
    await renderDeferredColumn();
    return;
  }

  // Add category pill button
  if (e.target.closest('#addCategoryPillBtn')) {
    openCategoryModal({ type: 'create' });
    return;
  }

  // Context menu actions
  if (e.target.closest('#contextRenameCat') && activeContextMenu) {
    const { categoryId, name } = activeContextMenu;
    closeCategoryContextMenu();
    openCategoryModal({ type: 'rename', categoryId, currentName: name });
    return;
  }

  if (e.target.closest('#contextDeleteCat') && activeContextMenu) {
    const { categoryId, name } = activeContextMenu;
    closeCategoryContextMenu();
    if (confirm(`确定要删除分类“${name}”吗？其内部条目将移至“等待整理”。`)) {
      await deleteCategory(categoryId);
      showToast(`已删除分类 ${name}`);
      if (currentCategory === categoryId) currentCategory = 'all';
      await renderDeferredColumn();
    }
    return;
  }

  // Close context menu when clicking outside
  const contextMenu = document.getElementById('categoryContextMenu');
  if (contextMenu && contextMenu.style.display !== 'none' && !e.target.closest('#categoryContextMenu')) {
    closeCategoryContextMenu();
  }

  // Category item click in popover
  const catItem = e.target.closest('.category-popover-item');
  if (catItem && activePopover) {
    const categoryId = catItem.dataset.categoryId;
    const { id } = activePopover;
    const categories = await getCategories();
    const cat = categories.find(c => c.id === categoryId);
    const catName = cat ? cat.name : '等待整理';

    await moveArchiveTabCategory(id, categoryId);
    showToast(`已移动到「${catName}」`);
    closeCategoryPopover();
    await renderDeferredColumn();
    return;
  }

  // New Category in popover
  const newCatInPopover = e.target.closest('#categoryPopoverNewBtn');
  if (newCatInPopover && activePopover) {
    const targetItemId = activePopover.id;
    closeCategoryPopover();
    openCategoryModal({ type: 'create', targetItemId });
    return;
  }

  // Close popover when clicking outside
  const popover = document.getElementById('categoryPopover');
  if (popover && popover.style.display !== 'none') {
    if (!e.target.closest('#categoryPopover') && !e.target.closest('[data-action="open-popover-menu"]')) {
      closeCategoryPopover();
    }
  }

  // Modal Cancel & Backdrop
  if (e.target.closest('#categoryModalCancel') || e.target.id === 'categoryModal') {
    closeCategoryModal();
    return;
  }

  // Modal Confirm
  if (e.target.closest('#categoryModalConfirm')) {
    const input = document.getElementById('categoryModalInput');
    const val = input ? input.value.trim() : '';
    if (!val) {
      if (input) input.focus();
      return;
    }

    if (activeModal && activeModal.type === 'create') {
      const newCat = await addCategory(val);
      if (activeModal.targetItemId) {
        await moveArchiveTabCategory(activeModal.targetItemId, newCat.id);
        showToast(`已移动到「${newCat.name}」`);
      } else {
        showToast(`已创建分类「${newCat.name}」`);
      }
      currentCategory = newCat.id;
    } else if (activeModal && activeModal.type === 'rename') {
      await renameCategory(activeModal.categoryId, val);
      showToast(`分类已重命名为「${val}」`);
    } else if (activeModal && activeModal.type === 'rename-item') {
      const { deferred = [] } = await chrome.storage.local.get('deferred');
      const tab = deferred.find(t => t.id === activeModal.itemId);
      if (tab) {
        tab.title = val;
        await chrome.storage.local.set({ deferred });
        showToast('已更新网页名称');
      }
    }
    closeCategoryModal();
    await renderDeferredColumn();
    return;
  }
});

function closeCategoryContextMenu() {
  const menu = document.getElementById('categoryContextMenu');
  if (menu) menu.style.display = 'none';
  activeContextMenu = null;
}

// Keyboard support for Modal and Popover
document.addEventListener('keydown', async (e) => {
  const modal = document.getElementById('categoryModal');
  if (modal && modal.style.display !== 'none') {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('categoryModalConfirm')?.click();
    } else if (e.key === 'Escape') {
      closeCategoryModal();
    }
    return;
  }

  if (e.key === 'Escape') {
    closeCategoryPopover();
    closeCategoryContextMenu();
  }
});

/* ----------------------------------------------------------------
   Initialization
   ---------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', async () => {
  await renderDashboard();

  // 定期刷新
  setInterval(async () => {
    await renderDashboard();
  }, 30000);
});
