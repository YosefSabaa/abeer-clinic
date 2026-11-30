// دوال تحويل وتنسيق الوقت بنظام 12 ساعة في كامل التطبيق

/**
 * تحويل وقت بصيغة 24 ساعة (مثل "19:00" أو "09:30:00") إلى نظام 12 ساعة
 */
export function formatTime12h(timeStr, locale = 'ar') {
  if (!timeStr) return '—'
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return String(timeStr)

  const h24 = Number(match[1])
  const minutes = match[2]
  if (Number.isNaN(h24) || h24 < 0 || h24 > 23) return String(timeStr)

  const isPM = h24 >= 12
  const h12 = h24 % 12 || 12
  const period = locale === 'en' ? (isPM ? 'PM' : 'AM') : isPM ? 'م' : 'ص'

  return `${String(h12).padStart(2, '0')}:${minutes} ${period}`
}

/**
 * تحويل فترة زمنية (من - إلى) إلى نظام 12 ساعة
 */
export function formatTimeRange12h(start, end, locale = 'ar') {
  if (!start && !end) return '—'
  const s = formatTime12h(start, locale)
  const e = formatTime12h(end, locale)
  return locale === 'en' ? `${s} - ${e}` : `من ${s} إلى ${e}`
}

/**
 * تنسيق التاريخ والوقت (ISO Timestamp) بنظام 12 ساعة
 */
export function formatDateTime12h(isoStr, locale = 'ar') {
  if (!isoStr) return '—'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return String(isoStr)
  return d.toLocaleString(locale === 'en' ? 'en-US' : 'ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

/**
 * تفكيك وقت 24 ساعة ("19:30") إلى { hour12: 7, minute: "30", period: "PM" }
 */
export function split24hTo12h(hhmm = '19:00') {
  const match = String(hhmm || '19:00').match(/^(\d{1,2}):(\d{2})/)
  const h24 = match ? Number(match[1]) : 19
  const minute = match ? match[2] : '00'
  const period = h24 >= 12 ? 'PM' : 'AM'
  const hour12 = h24 % 12 || 12
  return { hour12, minute, period }
}

/**
 * تحويل { hour12, minute, period } إلى صيغة 24 ساعة ("HH:MM") للتخزين والحسابات
 */
export function combine12hTo24h(hour12, minute, period) {
  let h = Number(hour12) || 12
  if (h < 1) h = 1
  if (h > 12) h = 12
  let h24 = h % 12
  if (period === 'PM') h24 += 12
  const m = String(Number(minute) || 0).padStart(2, '0')
  return `${String(h24).padStart(2, '0')}:${m}`
}
