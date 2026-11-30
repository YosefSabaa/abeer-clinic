'use client'

import { split24hTo12h, combine12hTo24h } from '@/lib/time-format'

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
const MINUTES = ['00', '15', '30', '45']

/**
 * محدد وقت بنظام 12 ساعة (ساعة + دقيقة + ص/م)
 * يقبل ويعيد القيمة داخليًا بصيغة HH:MM لسهولة الحسابات مع عرض 12 ساعة دائمًا
 */
export default function TimePicker12h({ value = '19:00', onChange, locale = 'ar' }) {
  const { hour12, minute, period } = split24hTo12h(value)
  const minuteOptions = MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort()

  const handleChange = (nextHour, nextMinute, nextPeriod) => {
    onChange?.(combine12hTo24h(nextHour, nextMinute, nextPeriod))
  }

  return (
    <div className="inline-flex items-center gap-1" dir="ltr">
      <select
        value={hour12}
        onChange={(e) => handleChange(Number(e.target.value), minute, period)}
        className="clinic-surface border clinic-border rounded-lg px-2 py-1.5 text-xs clinic-text outline-none"
        aria-label="الساعة"
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, '0')}
          </option>
        ))}
      </select>

      <span className="text-xs clinic-text-muted font-bold">:</span>

      <select
        value={minute}
        onChange={(e) => handleChange(hour12, e.target.value, period)}
        className="clinic-surface border clinic-border rounded-lg px-2 py-1.5 text-xs clinic-text outline-none"
        aria-label="الدقيقة"
      >
        {minuteOptions.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>

      <select
        value={period}
        onChange={(e) => handleChange(hour12, minute, e.target.value)}
        className="clinic-surface border clinic-border rounded-lg px-2 py-1.5 text-xs font-bold clinic-accent-text outline-none"
        aria-label="صباحًا أو مساءً"
      >
        <option value="AM">{locale === 'en' ? 'AM' : 'ص'}</option>
        <option value="PM">{locale === 'en' ? 'PM' : 'م'}</option>
      </select>
    </div>
  )
}
