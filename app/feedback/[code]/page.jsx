'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'

function StarRow({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3 clinic-main border clinic-border rounded-2xl p-3.5">
      <span className="text-xs font-bold clinic-text">{label}</span>
      <div className="flex items-center gap-1" dir="ltr">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            className={`text-2xl transition transform hover:scale-110 ${
              star <= value ? 'text-amber-400' : 'opacity-25 clinic-text-muted'
            }`}
            aria-label={`${star} نجوم`}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  )
}

export default function PatientFeedbackPage() {
  const params = useParams()
  const code = decodeURIComponent(String(params?.code || ''))

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [appointment, setAppointment] = useState(null)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  const [rating, setRating] = useState(5)
  const [doctorCareRating, setDoctorCareRating] = useState(5)
  const [waitingTimeRating, setWaitingTimeRating] = useState(5)
  const [cleanlinessRating, setCleanlinessRating] = useState(5)
  const [comment, setComment] = useState('')

  useEffect(() => {
    if (!code) return
    fetch(`/api/feedback?code=${encodeURIComponent(code)}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setError(data.error)
          return
        }
        setAppointment(data.appointment)
        if (data.alreadySubmitted && data.feedback) {
          setSubmitted(true)
          setRating(data.feedback.rating)
          setComment(data.feedback.comment || '')
        }
      })
      .catch(() => setError('تعذر تحميل نموذج الاستطلاع'))
      .finally(() => setLoading(false))
  }, [code])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingCode: code,
          rating,
          doctorCareRating,
          waitingTimeRating,
          cleanlinessRating,
          comment,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'تعذر حفظ التقييم')
      setSubmitted(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <main dir="rtl" className="min-h-screen clinic-main grid place-items-center p-4">
        <div className="w-8 h-8 border-2 clinic-spinner rounded-full animate-spin" />
      </main>
    )
  }

  return (
    <main dir="rtl" className="min-h-screen clinic-main flex items-center justify-center p-4">
      <div className="max-w-lg w-full clinic-card border clinic-border rounded-3xl p-6 sm:p-8 shadow-card space-y-5">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl clinic-accent-bg text-white flex items-center justify-center text-2xl shadow-glow">
            ⭐
          </div>
          <h1 className="text-xl font-alexandria font-bold clinic-text">
            استطلاع رأي بعد الزيارة
          </h1>
          <p className="text-xs clinic-text-muted leading-relaxed">
            نقدّر وقتكِ جدًا! شاركينا رأيكِ في تجربتكِ اليوم بعيادة دكتورة عبير الدالي لنرتقي بخدمتنا دائمًا.
          </p>
        </div>

        {error && !appointment ? (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-center text-xs text-red-300 space-y-3">
            <p>{error}</p>
            <Link href="/booking" className="inline-block clinic-accent-bg text-white px-4 py-2 rounded-xl font-bold">
              العودة لصفحة الحجز
            </Link>
          </div>
        ) : submitted ? (
          <div className="text-center space-y-4 py-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center text-3xl mx-auto">
              ✓
            </div>
            <h2 className="text-lg font-bold clinic-text">شكرًا لكِ {appointment?.patient_name}!</h2>
            <p className="text-xs clinic-text-muted">
              تم تسجيل تقييمكِ ({'★'.repeat(rating)}) بنجاح. نتمنى لكِ دوام الصحة والعافية.
            </p>
            <div className="flex gap-2 pt-2">
              <Link
                href="/patient"
                className="flex-1 clinic-accent-bg text-white py-3 rounded-xl text-xs font-bold text-center"
              >
                ملفي الطبي
              </Link>
              <Link
                href="/booking"
                className="flex-1 clinic-surface border clinic-border py-3 rounded-xl text-xs font-bold text-center"
              >
                صفحة الحجز
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {appointment && (
              <div className="clinic-surface border clinic-border rounded-2xl p-3.5 text-xs flex items-center justify-between">
                <div>
                  <span className="clinic-text-muted block text-[10px]">المريضة</span>
                  <strong className="clinic-text">{appointment.patient_name}</strong>
                </div>
                <div className="text-end">
                  <span className="clinic-text-muted block text-[10px]">تاريخ الزيارة</span>
                  <strong className="clinic-text" dir="ltr">{appointment.appointment_date}</strong>
                </div>
              </div>
            )}

            <StarRow label="التقييم العام للزيارة" value={rating} onChange={setRating} />
            <StarRow label="الاهتمام والشرح الطبي من الدكتورة" value={doctorCareRating} onChange={setDoctorCareRating} />
            <StarRow label="تنظيم الدور ووقت الانتظار" value={waitingTimeRating} onChange={setWaitingTimeRating} />
            <StarRow label="النظافة والاستقبال بالعيادة" value={cleanlinessRating} onChange={setCleanlinessRating} />

            <div>
              <label className="block text-xs clinic-text-muted mb-1.5">
                ملاحظات أو مقترحات إضافية (اختياري)
              </label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="اكتبي رأيكِ بكل صراحة..."
                className="w-full clinic-surface border clinic-border rounded-2xl p-3 text-xs clinic-text outline-none leading-relaxed"
              />
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl p-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full clinic-accent-bg text-white py-3.5 rounded-xl text-sm font-bold hover:opacity-90 transition disabled:opacity-50 shadow-glow"
            >
              {saving ? 'جاري الإرسال...' : 'إرسال التقييم'}
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
