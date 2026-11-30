'use client'

import { useEffect } from 'react'
import { useClinic } from '@/lib/clinic-context'

export default function QueueStatusCard({
  locale: propLocale,
  queueInfo,
  loadingQueue,
  visitType,
  setVisitType,
  patientAccount,
}) {
  const { settings, locale: ctxLocale } = useClinic()
  const locale = propLocale || ctxLocale
  const rules = settings.booking_rules || {}

  const consultLabelAr = rules.consultation_label_ar || 'كشف'
  const followupLabelAr = rules.followup_label_ar || 'متابعة كشف'
  const maxFollowupDays = Number(rules.followup_max_days) || 14

  const consultLabel =
    locale === 'ar' ? consultLabelAr : rules.consultation_label_en || 'Consultation'
  const followupLabel =
    locale === 'ar' ? followupLabelAr : rules.followup_label_en || 'Follow-up Visit'
  const currency = locale === 'ar' ? rules.currency_ar || 'ج.م' : rules.currency_en || 'EGP'

  const eligibility = queueInfo?.followupEligibility || null
  const followupBlocked = Boolean(patientAccount && eligibility && !eligibility.eligible)

  // إذا لم تكن المريضة مؤهلة لمتابعة الكشف، نعيد الاختيار تلقائيًا إلى "كشف"
  useEffect(() => {
    if (followupBlocked && visitType === followupLabelAr) {
      setVisitType(consultLabelAr)
    }
  }, [followupBlocked, visitType, followupLabelAr, consultLabelAr, setVisitType])

  const percent =
    queueInfo?.maxDailyBookings > 0
      ? Math.min(100, Math.round((queueInfo.bookedCount / queueInfo.maxDailyBookings) * 100))
      : 0

  const estimatedTimeDisplay =
    locale === 'en'
      ? queueInfo?.estimatedTimeEn || queueInfo?.estimatedTimeArabic
      : queueInfo?.estimatedTimeArabic

  return (
    <div className="clinic-card rounded-2xl p-4 border clinic-border shadow-card animate-slide-up space-y-4 overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-sm clinic-text-secondary">
          <span className="w-6 h-6 rounded-full clinic-accent-bg text-white flex items-center justify-center text-xs font-bold shrink-0">
            2
          </span>
          <span className="font-bold">
            {locale === 'ar' ? 'نظام الدور والوقت التقريبي' : 'Queue & Estimated Time'}
          </span>
        </div>

        {queueInfo?.isOpen && !queueInfo.isFull && (
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            {locale === 'ar'
              ? `متبقي ${queueInfo.remainingSpots} من ${queueInfo.maxDailyBookings}`
              : `${queueInfo.remainingSpots} / ${queueInfo.maxDailyBookings} left`}
          </span>
        )}
      </div>

      {loadingQueue ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs clinic-text-muted">
          <div className="w-4 h-4 border-2 clinic-spinner rounded-full animate-spin" />
          <span>جاري حساب الدور والوقت التقريبي...</span>
        </div>
      ) : !queueInfo || !queueInfo.isOpen ? (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-center text-xs text-red-400">
          {queueInfo?.isHoliday
            ? `العيادة في إجازة في هذا اليوم${queueInfo.holidayReason ? ` (${queueInfo.holidayReason})` : ''}`
            : 'العيادة مغلقة في هذا اليوم، يرجى اختيار يوم آخر.'}
        </div>
      ) : queueInfo.isFull ? (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-center space-y-1">
          <p className="text-xs font-bold text-amber-400">
            اكتمل العدد المسموح به لهذا اليوم ({queueInfo.maxDailyBookings} حجز)
          </p>
          <p className="text-[11px] clinic-text-muted">يرجى اختيار يوم آخر من التقويم بالأعلى.</p>
        </div>
      ) : (
        <>
          {/* Live Queue Metrics */}
          <div className="grid grid-cols-3 gap-2">
            <div className="clinic-surface border clinic-border rounded-xl p-3 text-center min-w-0">
              <span className="block text-[10px] clinic-text-muted truncate">دورك المتوقع</span>
              <span className="block text-xl font-alexandria font-bold clinic-accent-text mt-0.5">
                #{queueInfo.nextQueueNumber}
              </span>
            </div>

            <div className="clinic-surface border clinic-border rounded-xl p-3 text-center min-w-0">
              <span className="block text-[10px] clinic-text-muted truncate">الوقت التقريبي</span>
              <span className="block text-sm sm:text-base font-alexandria font-bold clinic-text mt-1" dir="ltr">
                {estimatedTimeDisplay}
              </span>
            </div>

            <div className="clinic-surface border clinic-border rounded-xl p-3 text-center min-w-0">
              <span className="block text-[10px] clinic-text-muted truncate">المنتظرين قبلك</span>
              <span className="block text-xl font-alexandria font-bold clinic-text mt-0.5">
                {queueInfo.waitingAhead}
              </span>
            </div>
          </div>

          {/* Capacity Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] clinic-text-muted">
              <span>إشغال اليوم: {queueInfo.bookedCount} / {queueInfo.maxDailyBookings}</span>
              <span>متوسط المدة: {queueInfo.avgMinutesPerPatient} دقيقة لكل حالة</span>
            </div>
            <div className="w-full h-2 rounded-full clinic-main overflow-hidden border clinic-border">
              <div
                className="h-full clinic-accent-bg transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>

          {/* Visit Type Toggle */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[11px] clinic-text-muted">اختر نوع الزيارة</span>
              <span className="text-[10px] clinic-text-muted">
                متابعة الكشف بحد أقصى {maxFollowupDays} يومًا (أسبوعين) من آخر كشف
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVisitType(consultLabelAr)}
                className={`p-3 rounded-xl border text-xs font-bold transition flex items-center justify-between gap-2 ${
                  visitType === consultLabelAr
                    ? 'clinic-accent-bg border-transparent text-white shadow-glow'
                    : 'clinic-surface clinic-border clinic-text-secondary clinic-accent-hover'
                }`}
              >
                <span>{consultLabel}</span>
                <span className="opacity-90">
                  {rules.consultation_price || 360} {currency}
                </span>
              </button>

              <button
                type="button"
                disabled={followupBlocked}
                onClick={() => !followupBlocked && setVisitType(followupLabelAr)}
                className={`p-3 rounded-xl border text-xs font-bold transition flex items-center justify-between gap-2 ${
                  followupBlocked
                    ? 'clinic-main clinic-border opacity-45 cursor-not-allowed clinic-text-muted'
                    : visitType === followupLabelAr
                      ? 'clinic-accent-bg border-transparent text-white shadow-glow'
                      : 'clinic-surface clinic-border clinic-text-secondary clinic-accent-hover'
                }`}
              >
                <span>{followupLabel}</span>
                <span className="opacity-90">
                  {rules.followup_price || 150} {currency}
                </span>
              </button>
            </div>

            {patientAccount && eligibility && (
              <div
                className={`rounded-xl px-3 py-2 text-[11px] border ${
                  eligibility.eligible
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}
              >
                {eligibility.eligible
                  ? `✓ مؤهلة لحجز «${followupLabel}» (آخر كشف بتاريخ ${eligibility.lastExamDate} — متاحة حتى ${eligibility.eligibleUntil}).`
                  : eligibility.reason}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
