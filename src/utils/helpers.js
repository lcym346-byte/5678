export function formatDate(dateLike) {
  if (!dateLike) return '—';
  const date = typeof dateLike?.toDate === 'function' ? dateLike.toDate() : new Date(dateLike);
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

export function currency(value) {
  return Number(value || 0).toLocaleString('zh-TW');
}

export function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function slugify(value = '') {
  return String(value).trim().toLowerCase().replace(/\s+/g, '-');
}
