'use client'

import {
  format,
  addWeeks,
  subWeeks,
  startOfWeek,
  addDays,
  isSameDay,
  isBefore,
  isAfter,
  startOfDay,
  getDay,
} from 'date-fns'
import { ar, enUS } from 'date-fns/locale'
import { useClinic } from '@/lib/clinic-context'
import { formatTimeRange12h } from '@/lib/time-format'

export default function WeeklyCalendar({
  locale: propLocale,
  selectedDate,
  onSelectDate,
  currentWeek,
  onChangeWeek,
}) {
  const { settings, locale: ctxLocale } = useClinic()
  const locale = propLocale || ctxLocale

  if (!currentWeek) return null

  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 6 })
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const dateLocale = locale === 'ar' ? ar : enUS

  const workingHours = settings.working_hours || []
  const holidays = settings.holidays || []
  const maxAdvanceDays = Number(settings.booking_rules?.max_advance_days) || 30
  const todayStart = startOfDay(new Date())
  const maxDate = addDays(todayStart, maxAdvanceDays)

  const getDayInfo = (date) => {
    const dateStr = format(date, 'yyyy-MM-dd')
    const holiday = holidays.find((h) => h.date === dateStr)
    const rule = workingHours.find((w) => w.dayIndex === getDay(date))
    const isPast = isBefore(date, todayStart)
    const isTooFar = isAfter(date, maxDate)
    const isClosed = !rule || rule.closed
    const available = !isPast && !isTooFar && !isClosed && !holiday
    const isToday = isSameDay(date, todayStart)
    return { available, rule, holiday, isToday }
  }

  const selectedInfo = selectedDate ? getDayInfo(selectedDate) : null

  return (
    <div className="clinic-card rounded-3xl p-4 sm:p-5 border clinic-border shadow-card animate-fade-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-xl clinic-accent-bg text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-glow">
            1
          </span>
          <div>
            <h2 className="text-sm font-bold clinic-text">
              {locale === 'ar' ? 'اختاري يوم الكشف' : 'Choose Appointment Day'}
            </h2>
            <p className="text-[11px] clinic-text-muted">
              {format(weekStart, 'MMMM yyyy', { locale: dateLocale })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 clinic-main border clinic-border rounded-xl p-1">
          <button
            type="button"
            onClick={() => onChangeWeek(subWeeks(currentWeek, 1))}
            className="w-8 h-8 rounded-lg clinic-surface hover:clinic-accent-bg hover:text-white active:scale-90 flex items-center justify-center transition text-xs font-bold"
            aria-label="السابق"
          >
            ›
          </button>
          <span className="font-bold clinic-accent-text text-[11px] px-2 text-center whitespace-nowrap">
            {format(weekStart, 'd MMM', { locale: dateLocale })} -{' '}
            {format(addDays(weekStart, 6), 'd MMM', { locale: dateLocale })}
          </span>
          <button
            type="button"
            onClick={() => onChangeWeek(addWeeks(currentWeek, 1))}
            className="w-8 h-8 rounded-lg clinic-surface hover:clinic-accent-bg hover:text-white active:scale-90 flex items-center justify-center transition text-xs font-bold"
            aria-label="التالي"
          >
            ‹
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((day) => {
          const { available, holiday, isToday } = getDayInfo(day)
          const isSelected = selectedDate && isSameDay(day, selectedDate)
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => available && onSelectDate(day)}
              disabled={!available}
              title={holiday ? `إجازة: ${holiday.reason || ''}` : undefined}
              className={`relative min-w-0 flex flex-col items-center justify-center py-2.5 sm:py-3 px-1 rounded-2xl border text-center transition-all duration-200 ${
                isSelected
                  ? 'clinic-accent-bg border-transparent text-white shadow-glow -translate-y-0.5'
                  : available
                    ? 'clinic-surface clinic-border clinic-text clinic-accent-hover hover:-translate-y-0.5'
                    : 'clinic-main clinic-border opacity-35 cursor-not-allowed'
              }`}
            >
              {isToday && (
                <span
                  className={`absolute -top-2 px-1.5 py-0.2 rounded-full text-[8px] font-bold ${
                    isSelected
                      ? 'bg-white text-slate-900'
                      : 'clinic-accent-solid'
                  }`}
                >
                  {locale === 'ar' ? 'اليوم' : 'Today'}
                </span>
              )}
              <span className="text-[9px] sm:text-[10px] mb-1 opacity-80 truncate w-full">
                {format(day, 'EEE', { locale: dateLocale })}
              </span>
              <span className="text-sm sm:text-lg font-alexandria font-bold">{format(day, 'd')}</span>
            </button>
          )
        })}
      </div>

      {selectedDate && selectedInfo?.rule && (
        <div className="p-3 clinic-surface rounded-2xl border clinic-accent-border-soft flex items-center justify-between gap-2 text-xs animate-slide-up">
          <div className="flex items-center gap-2 clinic-text-secondary">
            <span className="clinic-accent-text">🕒</span>
            <span>
              {locale === 'ar' ? 'مواعيد العيادة يوم ' : 'Clinic hours on '}
              <strong className="clinic-text">
                {format(selectedDate, 'EEEE، d MMMM', { locale: dateLocale })}
              </strong>
            </span>
          </div>
          <strong className="clinic-accent-text whitespace-nowrap" dir="ltr">
            {formatTimeRange12h(selectedInfo.rule.start, selectedInfo.rule.end, locale)}
          </strong>
        </div>
      )}
    </div>
  )
}