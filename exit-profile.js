export const IP_PROFILE_FIELDS =
  'status,message,query,country,countryCode,regionName,city,isp,org,as,mobile,proxy,hosting';

export function buildIpProfileUrl(ip) {
  return `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=${IP_PROFILE_FIELDS}`;
}

export function isIpProfileOk(profile) {
  return Boolean(profile && profile.status === 'success' && profile.query);
}

export function classifyExitType(profile) {
  if (!isIpProfileOk(profile)) return '未知';
  const labels = [];
  if (profile.hosting) labels.push('机房 IP');
  if (profile.proxy) labels.push('代理/VPN');
  if (profile.mobile) labels.push('移动网络');
  if (!labels.length) labels.push('普通/住宅网络');
  return labels.join(' / ');
}
