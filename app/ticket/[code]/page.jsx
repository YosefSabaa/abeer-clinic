'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import QRCodeSVG from '@/components/QRCodeSVG'

const STATUS_BADGE = {
  confirmed: {
    label: '✓ تم تأكيد الحجز بنجاح',
    className: 'bg-white/20 text-white',
  },
  pending: {
    label: '⏳ الحجز قيد التأكيد',
    className: 'bg-amber-400/25 text-white',
  },
  completed: {
    label: '✓ تم إتمام الكشف',
    className: 'bg-emerald-500/30 text-white',
  },
  cancelled: {
    label: '✕ تم إلغاء هذا الحجز',
    className: 'bg-rose-500/40 text-white',
  },
}

export default function BookingTicketPage() {
  const params = useParams()
  const code = params?.code ? decodeURIComponent(String(params.code)) : ''

  const [ticket, setTicket] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [shareUrl, setShareUrl] = useState('')

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setShareUrl(window.location.href)
    }
  }, [code])

  useEffect(() => {
    if (!code) {
      setLoading(false)
      setError('كود التذكرة غير موجود في الرابط.')
      return
    }

    let cancelled = false
    setLoading(true)
    setError('')

    fetch(`/api/ticket/${encodeURIComponent(code)}`, { cache: 'no-store' })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return
        if (!ok || !data?.success || !data?.ticket) {
          setError(data?.message || 'لم يتم العثور على تذكرة حجز بهذا الكود.')
          setTicket(null)
        } else {
          setTicket(data.ticket)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('تعذر الاتصال بالخادم لتحميل التذكرة.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [code])

  const handleCopyLink = async () => {
    const urlToCopy =
      shareUrl ||
      (typeof window !== 'undefined' ? window.location.href : '')
    if (!urlToCopy) return
    try {
      await navigator.clipboard.writeText(urlToCopy)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      const input = document.createElement('input')
      input.value = urlToCopy
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    }
  }

  if (loading) {
    return (
      <main
        dir="rtl"
        className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4"
      >
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-md w-full text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-white/20 border-t-white animate-spin" />
          <p className="text-sm text-slate-300 font-medium">جاري تحميل تذكرة الحجز...</p>
        </div>
      </main>
    )
  }

  if (error || !ticket) {
    return (
      <main
        dir="rtl"
        className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4"
      >
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center text-2xl font-bold">
            !
          </div>
          <h1 className="text-lg font-alexandria font-bold">تعذر العثور على التذكرة</h1>
          <p className="text-sm text-slate-400">{error}</p>
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Link
              href="/ticket"
              className="flex-1 clinic-accent-bg text-white py-2.5 rounded-xl text-xs font-bold hover:opacity-90 transition"
            >
              البحث بكود آخر
            </Link>
            <Link
              href="/booking"
              className="flex-1 bg-slate-800 text-white py-2.5 rounded-xl text-xs font-bold hover:bg-slate-700 transition"
            >
              حجز موعد جديد
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const badge = STATUS_BADGE[ticket.status] || STATUS_BADGE.confirmed
  const qrPayload = shareUrl
    ? `${shareUrl}\nCODE:${ticket.bookingCode}\nQUEUE:#${ticket.queueNumber}`
    : [
        `CODE:${ticket.bookingCode}`,
        `QUEUE:#${ticket.queueNumber}`,
        `DATE:${ticket.date}`,
        `EST:${ticket.estimatedTime}`,
        `NAME:${ticket.patientName}`,
      ].join('\n')

  const whatsappShareText = encodeURIComponent(
    `تذكرة حجز ${ticket.doctorName}\nرقم الحجز: ${ticket.bookingCode}\nرقم الدور: #${ticket.queueNumber}\nالتاريخ: ${ticket.date}\nالوقت التقريبي: ${ticket.estimatedTimeArabic}\nرابط التذكرة: ${shareUrl}`
  )

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-950 py-8 px-4 flex flex-col items-center justify-center"
    >
      <div className="bg-white text-slate-900 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
        {/* Ticket Header */}
        <div className="clinic-accent-bg text-white p-5 text-center space-y-1">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold ${badge.className}`}
          >
            <span>{badge.label}</span>
          </div>
          <h1 className="text-lg font-alexandria font-bold pt-1">{ticket.doctorName}</h1>
          {ticket.clinicAddress && (
            <p className="text-xs opacity-90">{ticket.clinicAddress}</p>
          )}
        </div>

        {/* Queue Number & Estimated Time */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
              <span className="block text-[11px] text-slate-500">رقم الدور</span>
              <span className="block text-3xl font-alexandria font-bold clinic-accent-text mt-0.5">
                #{ticket.queueNumber}
              </span>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
              <span className="block text-[11px] text-slate-500">الوقت التقريبي للدخول</span>
              <span
                className="block text-lg font-alexandria font-bold text-slate-900 mt-1.5"
                dir="ltr"
              >
                {ticket.estimatedTimeArabic}
              </span>
            </div>
          </div>

          {/* QR Code Box */}
          <div className="flex flex-col items-center justify-center bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-4 space-y-2">
            <QRCodeSVG
              value={qrPayload}
              size={164}
              className="shadow-sm border border-slate-200"
            />
            <div className="text-center">
              <span className="block text-[10px] text-slate-500">رقم الحجز</span>
              <span
                className="font-mono text-sm font-bold text-slate-900 tracking-wider"
                dir="ltr"
              >
                {ticket.bookingCode}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 text-center">
              أظهر هذا الرمز للاستقبال عند حضورك للعيادة
            </p>
          </div>

          {/* Details List */}
          <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs">
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-slate-500">اسم المريضة</span>
              <span className="font-bold text-slate-900">{ticket.patientName}</span>
            </div>
            {ticket.patientPhone && (
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-slate-500">رقم الهاتف</span>
                <span className="font-bold text-slate-900" dir="ltr">
                  {ticket.patientPhone}
                </span>
              </div>
            )}
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-slate-500">التاريخ</span>
              <span className="font-bold text-slate-900" dir="ltr">
                {ticket.date}
              </span>
            </div>
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-slate-500">نوع الزيارة / السعر</span>
              <span className="font-bold text-slate-900">
                {ticket.visitType} — {ticket.priceLabel}
              </span>
            </div>
            {ticket.status === 'confirmed' && (
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-slate-500">عدد المنتظرين قبلك حاليًا</span>
                <span className="font-bold text-slate-900">{ticket.waitingAhead} أشخاص</span>
              </div>
            )}
            {ticket.clinicPhone && (
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-slate-500">هاتف العيادة</span>
                <a
                  href={`tel:${ticket.clinicPhone}`}
                  className="font-bold clinic-accent-text hover:underline"
                  dir="ltr"
                >
                  {ticket.clinicPhone}
                </a>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2 pt-1 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 clinic-accent-bg text-white py-2.5 rounded-xl text-xs font-bold hover:opacity-90 transition"
            >
              طباعة التذكرة
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex-1 bg-slate-900 text-white py-2.5 rounded-xl text-xs font-bold hover:bg-slate-800 transition"
            >
              {copied ? '✓ تم نسخ الرابط' : 'نسخ رابط التذكرة'}
            </button>
            <a
              href={`https://wa.me/?text=${whatsappShareText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full bg-emerald-600 text-white py-2.5 rounded-xl text-xs font-bold text-center hover:bg-emerald-700 transition"
            >
              مشاركة التذكرة عبر واتساب
            </a>
            <div className="w-full flex gap-2">
              <Link
                href="/patient"
                className="flex-1 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 text-center transition"
              >
                ملفي الطبي
              </Link>
              <Link
                href="/"
                className="flex-1 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 text-center transition"
              >
                الصفحة الرئيسية
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
