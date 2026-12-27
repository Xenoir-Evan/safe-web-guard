export const TRACKERS = {
  'google-analytics.com': 'Google Analytics',
  'googletagmanager.com': 'Google Tag Manager',
  'googletagservices.com': 'Google Ads',
  'googleadservices.com': 'Google Ads',
  'adservice.google.com': 'Google Ads',
  'doubleclick.net': 'Google DoubleClick',
  'googlesyndication.com': 'Google Ads',
  'connect.facebook.net': 'Meta Pixel',
  'facebook.com': 'Meta',
  'hm.baidu.com': '百度统计',
  'tongji.baidu.com': '百度统计',
  'cnzz.com': 'CNZZ 统计',
  'umami.is': 'Umami Analytics',
  'hotjar.com': 'Hotjar',
  'clarity.ms': 'Microsoft Clarity',
  'segment.com': 'Segment',
  'mixpanel.com': 'Mixpanel',
  'amplitude.com': 'Amplitude',
  'sentry.io': 'Sentry',
  'analytics.tiktok.com': 'TikTok Pixel',
  'ads-twitter.com': 'X Ads',
  'bat.bing.com': 'Bing Ads',
  'scorecardresearch.com': 'Comscore',
  'quantserve.com': 'Quantcast',
  'cloudflareinsights.com': 'Cloudflare Insights',
  'mc.yandex.ru': 'Yandex Metrica',
  'criteo.com': 'Criteo',
  'criteo.net': 'Criteo',
  'taboola.com': 'Taboola',
  'outbrain.com': 'Outbrain'
};

export const TRACKER_CATEGORIES = {
  'Google Analytics': '分析统计',
  'Google Tag Manager': '标签管理',
  'Google Ads': '广告',
  'Google DoubleClick': '广告',
  'Meta Pixel': '广告',
  'Meta': '社交追踪',
  '百度统计': '分析统计',
  'CNZZ 统计': '分析统计',
  'Umami Analytics': '分析统计',
  'Hotjar': '行为分析',
  'Microsoft Clarity': '行为分析',
  'Segment': '数据平台',
  'Mixpanel': '行为分析',
  'Amplitude': '行为分析',
  'Sentry': '错误监控',
  'TikTok Pixel': '广告',
  'X Ads': '广告',
  'Bing Ads': '广告',
  'Comscore': '分析统计',
  'Quantcast': '分析统计',
  'Cloudflare Insights': '分析统计',
  'Yandex Metrica': '分析统计',
  'Criteo': '广告',
  'Taboola': '广告',
  'Outbrain': '广告'
};

export const THIRD_PARTY_LOGIN_RULES = [
  { name: 'Google', pattern: /google|谷歌/i },
  { name: 'Apple', pattern: /apple|苹果/i },
  { name: 'Microsoft', pattern: /microsoft|微软/i },
  { name: 'GitHub', pattern: /github/i },
  { name: '微信', pattern: /微信|wechat/i },
  { name: 'QQ', pattern: /qq\s*(登录|账号|互联)?|腾讯/i },
  { name: '微博', pattern: /微博|weibo/i },
  { name: 'Facebook', pattern: /facebook|脸书/i },
  { name: 'X (Twitter)', pattern: /twitter|\bx\b/i },
  { name: 'Telegram', pattern: /telegram|电报/i }
];

export const LEVELS = {
  low: { key: 'low', label: '低风险', color: 'green', hex: '#2ea44f', advice: '保持常规防护即可' },
  medium: { key: 'medium', label: '中风险', color: 'yellow', hex: '#d4a72c', advice: '注意表单信息，谨慎填写' },
  high: { key: 'high', label: '高风险', color: 'red', hex: '#e5534b', advice: '建议减少信息提交或更换渠道' },
  critical: { key: 'critical', label: '严重', color: 'purple', hex: '#a371f7', advice: '立即停止提交敏感信息并处理' }
};

export function matchTracker(host) {
  if (!host) return null;
  const h = String(host).toLowerCase();
  for (const [domain, name] of Object.entries(TRACKERS)) {
    if (h === domain || h.endsWith('.' + domain)) return name;
  }
  return null;
}
