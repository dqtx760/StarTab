/**
 * StarTab — 个人配置文件
 *
 * 这个文件是可选的，用于自定义背景和标签页分组规则。
 * 如果不需要自定义，可以删除此文件。
 */

// ============================================================
// 背景设置
// ============================================================
// 自定义背景图片（填写图片URL，留空使用默认）
const LOCAL_BACKGROUND_IMAGE = ''; // 例如: 'https://images.unsplash.com/photo-1534796636912-3b95b3ab5986?w=1920&q=80'

// ============================================================
// 标签页分组设置
// ============================================================
// 自定义主页标签页模式
const LOCAL_LANDING_PAGE_PATTERNS = [
  // 示例：将特定的 YouTube 页面设为主页
  // { hostname: 'www.youtube.com', pathPrefix: '/feed/' },
];

// 自定义分组规则
const LOCAL_CUSTOM_GROUPS = [
  // 示例：合并所有 github.com 的子域名
  // {
  //   hostnameEndsWith: '.github.com',
  //   groupKey: 'github-all',
  //   groupLabel: 'GitHub (全部)'
  // },
];

// ============================================================
// 常用网址超链接（第二排快捷链接，可选自定义）
// ============================================================
// const LOCAL_QUICK_LINKS = [
//   { name: 'Muse', url: 'https://muse.ai/' },
//   { name: 'ChatGPT', url: 'https://chatgpt.com/' },
//   { name: 'Gemini', url: 'https://gemini.google.com/' },
//   { name: 'Kimi', url: 'https://kimi.moonshot.cn/' }
// ];
