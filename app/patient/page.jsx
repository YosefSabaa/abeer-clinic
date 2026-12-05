'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { useClinic } from '@/lib/clinic-context'
import Header from '@/components/Header'
import BottomNav from '@/components/BottomNav'
import Footer from '@/components/Footer'
import BookingTicketModal from '@/components/BookingTicketModal'
import PatientAuthCard from '@/components/PatientAuthCard'
import { formatTime12h, formatDateTime12h } from '@/lib/time-format'
import { cleanDigitsOnly, parseEgyptianNationalId } from '@/lib/egypt-national-id'

export default function PatientPortalPage() {
  const { settings, locale, setLocale, mounted } = useClinic()
  const [loading, setLoading] = useState(true)
  const [sessionData, setSessionData] = useState(null)
  const [activeTab, setActiveTab] = useState('records')
  const [consultationsList, setConsultationsList] = useState([])
  const [activeTicket, setActiveTicket] = useState(null)
  const [printingRec, setPrintingRec] = useState(null)

  const [editOpen, setEditOpen] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [editError, setEditError] = useState('')
  const [editSuccess, setEditSuccess] = useState('')
  const [editForm, setEditForm] = useState({
    name: '',
    marital_status: '',
    national_id: '',
    chronic_notes: '',
    new_password: '',
  })

  const doc = settings.doctor_profile || {}
  const contact = settings.clinic_contact || {}
  const rules = settings.booking_rules || {}

  const doctorName =
    locale === 'ar'
      ? doc.name_ar || 'دكتورة عبير الدالي'
      : doc.name_en || 'Dr. Abeer El-Dali'

  const loadSession = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/patient/me', { cache: 'no-store' })
      const data = await res.json()
      if (data?.authenticated && data.patient) {
        setSessionData({
          patient: data.patient,
          appointments: data.appointments || [],
          medicalRecords: data.medicalRecords || [],
          followupEligibility: data.followupEligibility || null,
        })
        setConsultationsList(data.consultations || [])
        setEditForm({
          name: data.patient.name || '',
          marital_status: data.patient.marital_status || '',
          national_id: data.patient.national_id || '',
          chronic_notes: data.patient.chronic_notes || '',
          new_password: '',
        })
      } else {
        setSessionData(null)
        setConsultationsList([])
      }
    } catch {
      setSessionData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSession()
  }, [loadSession])

  const handleLogout = async () => {
    await fetch('/api/patient/logout', { method: 'POST' })
    setSessionData(null)
    setConsultationsList([])
  }

  const parsedEditNid = useMemo(() => {
    if (!editForm.national_id || editForm.national_id.length !== 14) return null
    return parseEgyptianNationalId(editForm.national_id)
  }, [editForm.national_id])

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setSavingProfile(true)
    setEditError('')
    setEditSuccess('')
    try {
      const res = await fetch('/api/patient/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'تعذر حفظ التعديلات')

      setSessionData((prev) => (prev ? { ...prev, patient: result.patient } : prev))
      setEditSuccess(result.message || 'تم تحديث بيانات ملفك بنجاح ✓')
      setEditForm((prev) => ({ ...prev, new_password: '' }))
      setTimeout(() => {
        setEditOpen(false)
        setEditSuccess('')
      }, 1000)
    } catch (err) {
      setEditError(err.message)
    } finally {
      setSavingProfile(false)
    }
  }

  const upcomingAppointment = useMemo(() => {
    if (!sessionData?.appointments) return null
    const today = new Date().toISOString().slice(0, 10)
    return (
      sessionData.appointments.find(
        (a) => a.status === 'confirmed' && a.appointment_date >= today
      ) || null
    )
  }, [sessionData])

  const completedVisitsCount = useMemo(() => {
    if (!sessionData?.appointments) return 0
    return sessionData.appointments.filter((a) => a.status === 'completed').length
  }, [sessionData])

  const openTicketForApt = (apt) => {
    const followupLabel = rules.followup_label_ar || 'متابعة كشف'
    const isFollowup =
      apt.slot_type === followupLabel || apt.slot_type === 'متابعة كشف' || apt.slot_type === 'استشارة'
    const price = isFollowup ? rules.followup_price || 150 : rules.consultation_price || 360
    const time12h = formatTime12h(apt.appointment_time, locale)

    setActiveTicket({
      id: apt.id,
      bookingCode:
        apt.booking_code ||
        `CL-${String(apt.appointment_date).replace(/-/g, '')}-${String(apt.queue_number || 1).padStart(3, '0')}`,
      queueNumber: apt.queue_number || 1,
      waitingAhead: Math.max(0, (apt.queue_number || 1) - 1),
      date: apt.appointment_date,
      estimatedTime: String(apt.appointment_time || '').slice(0, 5),
      estimatedTimeArabic: time12h,
      patientName: apt.patient_name || sessionData?.patient?.name,
      patientPhone: apt.patient_phone || sessionData?.patient?.phone,
      visitType: apt.slot_type === 'استشارة' ? 'متابعة كشف' : apt.slot_type || 'كشف',
      priceLabel: `${price} ${rules.currency_ar || 'ج.م'}`,
      doctorName,
      clinicName: contact.clinic_name_ar || doctorName,
      clinicAddress: contact.address_ar || '',
      clinicPhone: contact.phone || '',
    })
  }

  const getStatusBadge = (status) => {
    switch (status) {
      case 'completed':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            ✓ تم الكشف
          </span>
        )
      case 'cancelled':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-500/15 text-red-400 border border-red-500/30">
            ✕ ملغي
          </span>
        )
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold clinic-accent-soft border">
            ● مؤكد في الدور
          </span>
        )
    }
  }

  if (!mounted || loading) {
    return (
      <div className="min-h-screen clinic-main flex items-center justify-center">
        <div className="w-8 h-8 border-2 clinic-spinner rounded-full animate-spin" />
      </div>
    )
  }

  const p = sessionData?.patient

  return (
    <div className="min-h-screen clinic-main pb-24 sm:pb-12 overflow-x-hidden">
      <Header locale={locale} setLocale={setLocale} />

      <main className="max-w-4xl mx-auto px-3 sm:px-5 py-5 sm:py-7 space-y-5">
        {/* Printable Prescription Sheet */}
        {printingRec && (
          <div className="bg-white text-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-alexandria font-bold text-slate-900">{doctorName}</h2>
                <p className="text-xs text-slate-600">{doc.title_ar}</p>
                <p className="text-[11px] text-slate-500 mt-1">{contact.address_ar}</p>
              </div>
              <div className="text-end text-xs">
                <p className="font-bold">التاريخ: {printingRec.visit_date}</p>
                <button
                  type="button"
                  onClick={() => setPrintingRec(null)}
                  className="no-print text-red-600 underline text-[11px] mt-1"
                >
                  إغلاق المعاينة ✕
                </button>
              </div>
            </div>
            <div className="text-xs space-y-1">
              <p><strong>المريضة:</strong> {p?.name}</p>
              <p><strong>التشخيص:</strong> {printingRec.diagnosis}</p>
            </div>
            <div className="border border-slate-200 rounded-2xl p-4 space-y-2">
              <p className="text-sm font-bold clinic-accent-text">℞ العلاج الموصوف:</p>
              <p className="whitespace-pre-line text-sm leading-7 text-slate-800">
                {printingRec.prescription || '—'}
              </p>
            </div>
            {printingRec.notes && (
              <p className="text-xs text-slate-700"><strong>تعليمات:</strong> {printingRec.notes}</p>
            )}
          </div>
        )}

        {!sessionData ? (
          <PatientAuthCard doctorName={doctorName} onAuthSuccess={() => loadSession()} />
        ) : (
          <div className="space-y-5 animate-fade-in no-print">
            {/* 1. Digital Health ID Card */}
            <section className="relative clinic-card rounded-3xl border clinic-border shadow-card overflow-hidden">
              <div
                className="pointer-events-none absolute -top-20 -end-16 w-56 h-56 rounded-full opacity-20 blur-3xl"
                style={{ background: 'var(--accent-primary)' }}
              />
              <div className="h-1.5 w-full clinic-accent-bg" />

              <div className="relative p-4 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl clinic-accent-bg text-white flex items-center justify-center font-alexandria font-bold text-xl sm:text-2xl shrink-0 shadow-glow">
                      {p?.name?.charAt(0) || 'م'}
                    </div>
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-bold clinic-accent-text mb-0.5">
                        بطاقة الملف الطبي
                      </span>
                      <h1 className="text-base sm:text-xl font-alexandria font-bold clinic-text truncate">
                        {p?.name}
                      </h1>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[11px] clinic-text-muted">
                        <span className="font-mono clinic-accent-text font-semibold" dir="ltr">
                          {p?.phone}
                        </span>
                        {p?.created_at && (
                          <span className="hidden sm:inline">
                            • عضوة منذ {formatDateTime12h(p.created_at, locale)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Top Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditError('')
                        setEditSuccess('')
                        setEditOpen(true)
                      }}
                      className="clinic-surface border clinic-border clinic-accent-hover px-3 py-2 rounded-xl text-[11px] font-bold transition"
                      title="تعديل الملف"
                    >
                      ✏️ <span className="hidden sm:inline">تعديل ملفي</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="bg-red-500/10 border border-red-500/25 hover:bg-red-500/20 text-red-400 px-3 py-2 rounded-xl text-[11px] font-bold transition"
                    >
                      خروج
                    </button>
                  </div>
                </div>

                {/* Vital Details Pills */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="clinic-main border clinic-border rounded-2xl px-3 py-2.5">
                    <span className="block text-[10px] clinic-text-muted">العمر</span>
                    <span className="block text-xs sm:text-sm font-bold clinic-text mt-0.5">
                      {p?.age !== null && p?.age !== undefined ? `${p.age} سنة` : '—'}
                    </span>
                  </div>
                  <div className="clinic-main border clinic-border rounded-2xl px-3 py-2.5">
                    <span className="block text-[10px] clinic-text-muted">تاريخ الميلاد</span>
                    <span className="block text-xs sm:text-sm font-bold clinic-text mt-0.5 font-mono" dir="ltr">
                      {p?.birth_date || '—'}
                    </span>
                  </div>
                  <div className="clinic-main border clinic-border rounded-2xl px-3 py-2.5">
                    <span className="block text-[10px] clinic-text-muted">الحالة الاجتماعية</span>
                    <span className="block text-xs sm:text-sm font-bold clinic-text mt-0.5">
                      {p?.marital_status === 'married'
                        ? 'متزوجة'
                        : p?.marital_status === 'single'
                          ? 'آنسة'
                          : '—'}
                    </span>
                  </div>
                  <div className="clinic-main border clinic-border rounded-2xl px-3 py-2.5">
                    <span className="block text-[10px] clinic-text-muted">الرقم القومي</span>
                    <span className="block text-xs font-bold clinic-text mt-0.5 font-mono" dir="ltr">
                      {p?.national_id
                        ? `${p.national_id.slice(0, 4)}••••${p.national_id.slice(-4)}`
                        : 'غير مسجل'}
                    </span>
                  </div>
                </div>

                {/* Medical Notes + Followup Status + Book CTA */}
                <div className="space-y-2.5">
                  {p?.chronic_notes ? (
                    <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300 flex items-start justify-between gap-2">
                      <span>
                        <strong>⚠️ ملاحظات طبية وحساسية: </strong>
                        {p.chronic_notes}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditOpen(true)}
                        className="text-[11px] underline shrink-0 font-bold"
                      >
                        تعديل
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      className="w-full p-2.5 rounded-2xl border border-dashed clinic-border clinic-accent-hover text-[11px] clinic-text-muted flex items-center justify-center gap-1.5 transition"
                    >
                      <span>+</span>
                      <span>إضافة أمراض مزمنة أو حساسية أدوية لملفك</span>
                    </button>
                  )}

                  {sessionData.followupEligibility?.eligible && (
                    <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-400 font-medium">
                      ✓ مؤهلة لحجز <strong>متابعة كشف</strong> حتى{' '}
                      <strong dir="ltr">{sessionData.followupEligibility.eligibleUntil}</strong>
                    </div>
                  )}
                </div>

                {/* 4-Card Summary Strip + Primary CTA */}
                <div className="grid grid-cols-4 gap-2 pt-1">
                  <div className="clinic-surface border clinic-border rounded-2xl p-2.5 text-center">
                    <span className="block text-[10px] clinic-text-muted">الروشتات</span>
                    <span className="block text-base sm:text-lg font-alexandria font-bold clinic-accent-text">
                      {sessionData.medicalRecords.length}
                    </span>
                  </div>
                  <div className="clinic-surface border clinic-border rounded-2xl p-2.5 text-center">
                    <span className="block text-[10px] clinic-text-muted">الحجوزات</span>
                    <span className="block text-base sm:text-lg font-alexandria font-bold clinic-text">
                      {sessionData.appointments.length}
                    </span>
                  </div>
                  <div className="clinic-surface border clinic-border rounded-2xl p-2.5 text-center">
                    <span className="block text-[10px] clinic-text-muted">المكتملة</span>
                    <span className="block text-base sm:text-lg font-alexandria font-bold text-emerald-400">
                      {completedVisitsCount}
                    </span>
                  </div>
                  <div className="clinic-surface border clinic-border rounded-2xl p-2.5 text-center">
                    <span className="block text-[10px] clinic-text-muted">استشارات</span>
                    <span className="block text-base sm:text-lg font-alexandria font-bold clinic-text">
                      {consultationsList.length}
                    </span>
                  </div>
                </div>

                <Link
                  href="/booking"
                  className="w-full clinic-accent-bg text-white py-3 rounded-2xl text-xs sm:text-sm font-bold hover:opacity-95 transition shadow-glow flex items-center justify-center gap-2"
                >
                  <span>📅</span>
                  <span>حجز موعد جديد</span>
                </Link>
              </div>
            </section>

            {/* 2. Upcoming Ticket Pass */}
            {upcomingAppointment && (
              <section className="clinic-card border clinic-accent-border-soft rounded-3xl overflow-hidden shadow-card">
                <div className="clinic-accent-bg text-white px-4 py-2.5 flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <span>🎟️</span>
                    <span>موعدك القادم المؤكد</span>
                  </span>
                  {upcomingAppointment.booking_code && (
                    <span className="font-mono text-[11px] bg-white/20 px-2 py-0.5 rounded-lg" dir="ltr">
                      {upcomingAppointment.booking_code}
                    </span>
                  )}
                </div>

                <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-2xl clinic-surface border clinic-border flex flex-col items-center justify-center shrink-0">
                      <span className="text-[9px] clinic-text-muted">الدور</span>
                      <span className="text-lg font-alexandria font-bold clinic-accent-text">
                        #{upcomingAppointment.queue_number || 1}
                      </span>
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold clinic-text" dir="ltr">
                        {upcomingAppointment.appointment_date}
                      </p>
                      <p className="text-xs clinic-accent-text font-semibold" dir="ltr">
                        {formatTime12h(upcomingAppointment.appointment_time, locale)}
                      </p>
                      <p className="text-[11px] clinic-text-muted truncate">
                        {upcomingAppointment.slot_type === 'استشارة'
                          ? 'متابعة كشف'
                          : upcomingAppointment.slot_type || 'كشف'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openTicketForApt(upcomingAppointment)}
                    className="clinic-surface border clinic-accent-border-soft clinic-accent-text hover:clinic-accent-bg hover:text-white px-3.5 py-2.5 rounded-2xl text-xs font-bold transition shrink-0"
                  >
                    عرض QR
                  </button>
                </div>
              </section>
            )}

            {/* 3. Segmented Navigation Pills */}
            <div className="grid grid-cols-3 gap-1.5 clinic-card p-1.5 rounded-2xl border clinic-border">
              <button
                type="button"
                onClick={() => setActiveTab('records')}
                className={`py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition ${
                  activeTab === 'records'
                    ? 'clinic-accent-bg text-white shadow-glow'
                    : 'clinic-text-muted hover:clinic-text'
                }`}
              >
                ℞ الروشتات ({sessionData.medicalRecords.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('appointments')}
                className={`py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition ${
                  activeTab === 'appointments'
                    ? 'clinic-accent-bg text-white shadow-glow'
                    : 'clinic-text-muted hover:clinic-text'
                }`}
              >
                📅 الحجوزات ({sessionData.appointments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('consultations')}
                className={`py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition ${
                  activeTab === 'consultations'
                    ? 'clinic-accent-bg text-white shadow-glow'
                    : 'clinic-text-muted hover:clinic-text'
                }`}
              >
                💬 استشاراتي ({consultationsList.length})
              </button>
            </div>

            {/* 4. Tab Contents */}
            {activeTab === 'records' && (
              <div className="space-y-3.5">
                {sessionData.medicalRecords.length === 0 ? (
                  <div className="clinic-card rounded-3xl p-10 border clinic-border text-center space-y-2">
                    <p className="text-sm clinic-text font-bold">لا توجد روشتات مسجلة بعد</p>
                    <p className="text-xs clinic-text-muted">
                      ستظهر هنا التشخيصات والروشتات فور تسجيلها من قِبل {doctorName}.
                    </p>
                  </div>
                ) : (
                  sessionData.medicalRecords.map((rec) => (
                    <article
                      key={rec.id}
                      className="clinic-card rounded-3xl border clinic-border shadow-card overflow-hidden"
                    >
                      <div className="clinic-surface border-b clinic-border px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-xl clinic-accent-bg text-white flex items-center justify-center font-serif font-bold text-sm">
                            ℞
                          </span>
                          <div>
                            <span className="block text-xs font-bold clinic-text" dir="ltr">
                              {rec.visit_date}
                            </span>
                            {rec.next_visit && (
                              <span className="block text-[10px] text-purple-300 font-semibold">
                                متابعة قادمة: {rec.next_visit}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setPrintingRec(rec)
                            setTimeout(() => window.print(), 150)
                          }}
                          className="clinic-card border clinic-border clinic-accent-hover px-3 py-1.5 rounded-xl text-[11px] font-bold transition"
                        >
                          🖨 طباعة
                        </button>
                      </div>

                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="clinic-main p-3 rounded-2xl border clinic-border">
                            <span className="clinic-text-muted block text-[10px] mb-0.5">التشخيص</span>
                            <p className="clinic-text font-bold text-sm">{rec.diagnosis}</p>
                          </div>

                          {rec.symptoms && (
                            <div className="clinic-main p-3 rounded-2xl border clinic-border">
                              <span className="clinic-text-muted block text-[10px] mb-0.5">الأعراض</span>
                              <p className="clinic-text-secondary">{rec.symptoms}</p>
                            </div>
                          )}
                        </div>

                        {rec.prescription && (
                          <div className="space-y-1.5">
                            <span className="clinic-accent-text font-bold text-[11px] block">
                              العلاج الموصوف:
                            </span>
                            <ul className="space-y-1.5 text-xs sm:text-sm clinic-text">
                              {rec.prescription
                                .split('\n')
                                .filter(Boolean)
                                .map((line, i) => (
                                  <li
                                    key={i}
                                    className="clinic-main border clinic-border rounded-xl px-3.5 py-2 leading-relaxed"
                                  >
                                    {line}
                                  </li>
                                ))}
                            </ul>
                          </div>
                        )}

                        {rec.notes && (
                          <div className="clinic-surface border clinic-border rounded-xl p-3 text-xs clinic-text-secondary">
                            <strong className="clinic-text">تعليمات وتحاليل: </strong>
                            {rec.notes}
                          </div>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            )}

            {activeTab === 'appointments' && (
              <div className="space-y-3">
                {sessionData.appointments.length === 0 ? (
                  <div className="clinic-card rounded-3xl p-10 border clinic-border text-center space-y-3">
                    <p className="text-sm clinic-text font-bold">لا توجد حجوزات مسجلة</p>
                    <Link
                      href="/booking"
                      className="inline-block clinic-accent-bg text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-glow"
                    >
                      احجزي دورك الآن
                    </Link>
                  </div>
                ) : (
                  sessionData.appointments.map((apt) => {
                    const answers =
                      apt.custom_answers && typeof apt.custom_answers === 'object'
                        ? Object.entries(apt.custom_answers).filter(([, v]) => Boolean(v))
                        : []

                    return (
                      <div
                        key={apt.id}
                        className="clinic-card rounded-2xl p-4 border clinic-border space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-2xl clinic-surface border clinic-border flex flex-col items-center justify-center shrink-0">
                              <span className="text-[9px] clinic-text-muted">دور</span>
                              <span className="text-sm font-alexandria font-bold clinic-accent-text">
                                #{apt.queue_number || 1}
                              </span>
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm clinic-text" dir="ltr">
                                  {apt.appointment_date}
                                </span>
                                <span className="text-xs clinic-accent-text font-semibold" dir="ltr">
                                  {formatTime12h(apt.appointment_time, locale)}
                                </span>
                              </div>
                              <p className="text-[11px] clinic-text-muted truncate">
                                {apt.slot_type === 'استشارة' ? 'متابعة كشف' : apt.slot_type || 'كشف'}
                                {apt.booking_code ? ` · ${apt.booking_code}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0">{getStatusBadge(apt.status)}</div>
                        </div>

                        {(apt.status === 'confirmed' || (apt.status === 'completed' && apt.booking_code)) && (
                          <div className="flex flex-wrap gap-2">
                            {apt.status === 'confirmed' && (
                              <button
                                type="button"
                                onClick={() => openTicketForApt(apt)}
                                className="flex-1 clinic-surface border clinic-border clinic-accent-hover py-2 px-3 rounded-xl text-[11px] font-bold transition"
                              >
                                🎟️ عرض تذكرة QR
                              </button>
                            )}
                            {apt.status === 'completed' && apt.booking_code && (
                              <Link
                                href={`/feedback/${encodeURIComponent(apt.booking_code)}`}
                                className="flex-1 text-center bg-amber-500/12 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 py-2 px-3 rounded-xl text-[11px] font-bold transition"
                              >
                                ★ تقييم الزيارة
                              </Link>
                            )}
                          </div>
                        )}

                        {answers.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-2 border-t clinic-border">
                            {answers.map(([k, v]) => (
                              <span
                                key={k}
                                className="text-[10px] px-2.5 py-1 rounded-lg clinic-main border clinic-border clinic-text-muted"
                              >
                                {k}:{' '}
                                <strong className="clinic-text">
                                  {v === 'married' ? 'متزوجة' : v === 'single' ? 'آنسة' : String(v)}
                                </strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            )}

            {activeTab === 'consultations' && (
              <div className="space-y-3">
                {consultationsList.length === 0 ? (
                  <div className="clinic-card rounded-3xl p-10 border clinic-border text-center space-y-2">
                    <p className="text-sm clinic-text font-bold">لا توجد استشارات مرسلة بعد</p>
                    <p className="text-xs clinic-text-muted">
                      يمكنك إرسال استفسار من أيقونة «اطلب استشارة» في صفحة الحجز وسيظهر رد الدكتورة هنا.
                    </p>
                  </div>
                ) : (
                  consultationsList.map((c) => (
                    <div key={c.id} className="clinic-card rounded-3xl p-4 sm:p-5 border clinic-border shadow-card space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b clinic-border pb-2.5">
                        <div>
                          <span className="font-bold text-xs clinic-text block">{c.subject || 'استشارة طبية'}</span>
                          <span className="text-[10px] clinic-text-muted">
                            {formatDateTime12h(c.created_at, locale)}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                            c.status === 'replied'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {c.status === 'replied' ? '✓ تم الرد' : '◷ بانتظار الرد'}
                        </span>
                      </div>
                      <div className="clinic-main border clinic-border rounded-2xl p-3 text-xs clinic-text-secondary">
                        <span className="block text-[10px] clinic-text-muted mb-1">سؤالك:</span>
                        <p className="whitespace-pre-line leading-relaxed">{c.question}</p>
                      </div>
                      {c.doctor_reply && (
                        <div className="clinic-surface border clinic-accent-border-soft rounded-2xl p-3.5 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold clinic-accent-text">رد {doctorName}:</span>
                            {c.replied_at && (
                              <span className="text-[10px] clinic-text-muted">
                                {formatDateTime12h(c.replied_at, locale)}
                              </span>
                            )}
                          </div>
                          <p className="clinic-text whitespace-pre-line leading-relaxed">{c.doctor_reply}</p>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <Footer locale={locale} />
      </main>

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="clinic-card border clinic-border rounded-t-3xl sm:rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl animate-slide-up">
            <div className="clinic-accent-bg text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-alexandria font-bold text-sm sm:text-base">تعديل بيانات الملف الطبي</h2>
                <p className="text-[11px] opacity-85">رقم الهاتف ثابت لتأمين حسابك</p>
              </div>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center font-bold text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
              <div>
                <label className="block text-[11px] clinic-text-muted mb-1">الاسم بالكامل *</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full clinic-surface border clinic-border rounded-xl p-3 text-xs clinic-text outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] clinic-text-muted mb-1">الحالة الاجتماعية</label>
                  <select
                    value={editForm.marital_status}
                    onChange={(e) => setEditForm({ ...editForm, marital_status: e.target.value })}
                    className="w-full clinic-surface border clinic-border rounded-xl p-3 text-xs clinic-text outline-none"
                  >
                    <option value="">غير محددة</option>
                    <option value="single">آنسة</option>
                    <option value="married">متزوجة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] clinic-text-muted mb-1">
                    الرقم القومي (14 رقمًا)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    dir="ltr"
                    value={editForm.national_id}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        national_id: cleanDigitsOnly(e.target.value).slice(0, 14),
                      })
                    }
                    placeholder="29901011234567"
                    className="w-full clinic-surface border clinic-border rounded-xl p-3 text-xs clinic-text outline-none text-left font-mono"
                  />
                </div>
              </div>

              {parsedEditNid?.valid && (
                <p className="text-[11px] text-emerald-400 font-bold">
                  ✓ العمر المستخرج: {parsedEditNid.age} سنة · الميلاد: {parsedEditNid.birthDate}
                </p>
              )}
              {parsedEditNid && !parsedEditNid.valid && (
                <p className="text-[11px] text-red-400 font-bold">{parsedEditNid.error}</p>
              )}

              <div>
                <label className="block text-[11px] clinic-text-muted mb-1">
                  أمراض مزمنة / حساسية أدوية / ملاحظات طبية
                </label>
                <textarea
                  rows={2}
                  value={editForm.chronic_notes}
                  onChange={(e) => setEditForm({ ...editForm, chronic_notes: e.target.value })}
                  placeholder="مثال: حساسية من البنسلين، ضغط، سكر، أو عمليات سابقة..."
                  className="w-full clinic-surface border clinic-border rounded-xl p-3 text-xs clinic-text outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] clinic-text-muted mb-1">
                  تغيير كلمة المرور (أرقام فقط · اختياري)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={12}
                  dir="ltr"
                  value={editForm.new_password}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      new_password: cleanDigitsOnly(e.target.value).slice(0, 12),
                    })
                  }
                  placeholder="اتركيه فارغًا للإبقاء على الحالية"
                  className="w-full clinic-surface border clinic-border rounded-xl p-3 text-xs clinic-text outline-none text-left"
                />
              </div>

              {editError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs">
                  {editError}
                </div>
              )}
              {editSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
                  {editSuccess}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="clinic-surface border clinic-border px-4 py-3 rounded-xl text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="flex-1 clinic-accent-bg text-white py-3 rounded-xl text-xs font-bold shadow-glow disabled:opacity-50"
                >
                  {savingProfile ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BookingTicketModal ticket={activeTicket} onClose={() => setActiveTicket(null)} />
      <BottomNav />
    </div>
  )
}