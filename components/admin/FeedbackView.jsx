'use client'

import { useMemo, useState } from 'react'
import { formatDateTime12h } from '@/lib/time-format'

export default function FeedbackView({
  feedbackList = [],
  existingReviews = [],
  locale = 'ar',
  onPublishToBooking,
  onRefresh,
  loading,
}) {
  const [search, setSearch] = useState('')
  const [publishingId, setPublishingId] = useState(null)

  const stats = useMemo(() => {
    if (feedbackList.length === 0) {
      return { count: 0, avgOverall: 0, avgDoctor: 0, avgWait: 0, avgClean: 0 }
    }
    const avg = (key) =>
      (
        feedbackList.reduce((sum, item) => sum + (Number(item[key]) || Number(item.rating) || 5), 0) /
        feedbackList.length
      ).toFixed(1)

    return {
      count: feedbackList.length,
      avgOverall: avg('rating'),
      avgDoctor: avg('doctor_care_rating'),
      avgWait: avg('waiting_time_rating'),
      avgClean: avg('cleanliness_rating'),
    }
  }, [feedbackList])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return feedbackList
    return feedbackList.filter(
      (f) =>
        f.patient_name?.toLowerCase().includes(q) ||
        f.patient_phone?.includes(q) ||
        f.booking_code?.toLowerCase().includes(q) ||
        f.comment?.toLowerCase().includes(q)
    )
  }, [feedbackList, search])

  const isPublished = (fb) =>
    existingReviews.some(
      (r) => r.id === `fb-${fb.id}` || (fb.comment && r.text === fb.comment && r.name === fb.patient_name)
    )

  const handlePublish = async (fb) => {
    if (!onPublishToBooking) return
    setPublishingId(fb.id)
    try {
      await onPublishToBooking(fb)
    } finally {
      setPublishingId(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-alexandria font-bold clinic-text">
            {locale === 'ar' ? 'آراء وتقييمات المرضى' : 'Patient Feedback & Reviews'}
          </h1>
          <p className="text-xs clinic-text-muted mt-0.5">
            تقييمات استطلاع الرأي بعد الكشف — يمكنكِ نشر أي تقييم مباشر لصفحة الحجز بضغطة زر.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحثي بالاسم أو الهاتف أو التعليق..."
            className="flex-1 sm:w-64 clinic-card border clinic-border rounded-xl px-3.5 py-2.5 text-xs clinic-text outline-none"
          />
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="clinic-card border clinic-border hover:clinic-surface px-3.5 py-2.5 rounded-xl text-xs font-bold shrink-0"
          >
            {loading ? '...' : 'تحديث'}
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="clinic-card border clinic-border rounded-2xl p-4">
          <span className="text-[11px] clinic-text-muted">إجمالي التقييمات</span>
          <p className="text-2xl font-alexandria font-bold clinic-text mt-1">{stats.count}</p>
        </div>
        <div className="clinic-card border clinic-border rounded-2xl p-4">
          <span className="text-[11px] clinic-text-muted">التقييم العام</span>
          <p className="text-2xl font-alexandria font-bold text-amber-400 mt-1">
            ★ {stats.avgOverall}
          </p>
        </div>
        <div className="clinic-card border clinic-border rounded-2xl p-4">
          <span className="text-[11px] clinic-text-muted">اهتمام الطبيبة</span>
          <p className="text-2xl font-alexandria font-bold clinic-accent-text mt-1">
            ★ {stats.avgDoctor}
          </p>
        </div>
        <div className="clinic-card border clinic-border rounded-2xl p-4">
          <span className="text-[11px] clinic-text-muted">تنظيم الدور</span>
          <p className="text-2xl font-alexandria font-bold clinic-text mt-1">
            ★ {stats.avgWait}
          </p>
        </div>
        <div className="clinic-card border clinic-border rounded-2xl p-4">
          <span className="text-[11px] clinic-text-muted">النظافة والاستقبال</span>
          <p className="text-2xl font-alexandria font-bold text-emerald-400 mt-1">
            ★ {stats.avgClean}
          </p>
        </div>
      </div>

      {/* Reviews List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="clinic-card border clinic-border rounded-2xl p-10 text-center space-y-1.5">
            <p className="text-sm font-bold clinic-text">لا توجد تقييمات مسجلة بعد</p>
            <p className="text-xs clinic-text-muted">
              ستظهر هنا تلقائيًا جميع التقييمات التي ترسلها المريضات عبر رابط استطلاع الرأي.
            </p>
          </div>
        ) : (
          filtered.map((fb) => {
            const published = isPublished(fb)
            return (
              <div
                key={fb.id}
                className="clinic-card border clinic-border rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b clinic-border pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm clinic-text">
                        {fb.patient_name || 'مريضة'}
                      </span>
                      {fb.patient_phone && (
                        <span className="text-xs clinic-accent-text" dir="ltr">
                          {fb.patient_phone}
                        </span>
                      )}
                      <span className="text-[10px] font-mono clinic-surface border clinic-border px-2 py-0.5 rounded-lg clinic-text-muted" dir="ltr">
                        {fb.booking_code}
                      </span>
                    </div>
                    <p className="text-[11px] clinic-text-muted">
                      {formatDateTime12h(fb.created_at, locale)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-amber-400 text-sm font-bold">
                      {'★'.repeat(fb.rating || 5)}
                    </span>
                    {onPublishToBooking && (
                      published ? (
                        <span className="px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-400 text-[11px] font-bold">
                          ✓ منشور بصفحة الحجز
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={publishingId === fb.id}
                          onClick={() => handlePublish(fb)}
                          className="clinic-accent-bg text-white px-3 py-1.5 rounded-xl text-[11px] font-bold hover:opacity-90 transition disabled:opacity-50"
                        >
                          {publishingId === fb.id ? '...' : '+ نشر في صفحة الحجز'}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="clinic-surface border clinic-border px-2.5 py-1 rounded-lg clinic-text-secondary">
                    اهتمام الطبيبة: <strong>{fb.doctor_care_rating || fb.rating}/5</strong>
                  </span>
                  <span className="clinic-surface border clinic-border px-2.5 py-1 rounded-lg clinic-text-secondary">
                    وقت الانتظار: <strong>{fb.waiting_time_rating || fb.rating}/5</strong>
                  </span>
                  <span className="clinic-surface border clinic-border px-2.5 py-1 rounded-lg clinic-text-secondary">
                    النظافة والاستقبال: <strong>{fb.cleanliness_rating || fb.rating}/5</strong>
                  </span>
                </div>

                {fb.comment && (
                  <p className="clinic-main border clinic-border rounded-xl p-3 text-xs sm:text-sm clinic-text leading-relaxed">
                    {fb.comment}
                  </p>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
