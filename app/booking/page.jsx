'use client'

import { useState, useEffect, useCallback } from 'react'
import { format } from 'date-fns'
import { useClinic } from '@/lib/clinic-context'
import Header from '@/components/Header'
import DoctorProfile from '@/components/DoctorProfile'
import ReviewsSection from '@/components/ReviewsSection'
import BookingInfoBar from '@/components/BookingInfoBar'
import WeeklyCalendar from '@/components/WeeklyCalendar'
import QueueStatusCard from '@/components/QueueStatusCard'
import PatientForm from '@/components/PatientForm'
import BookingSummary from '@/components/BookingSummary'
import BookingTicketModal from '@/components/BookingTicketModal'
import ConsultationWidget from '@/components/ConsultationWidget'
import WorkingHours from '@/components/WorkingHours'
import PreviousBooking from '@/components/PreviousBooking'
import BottomNav from '@/components/BottomNav'
import Footer from '@/components/Footer'
import { bookAppointment } from '@/lib/booking'

export default function BookingPage() {
  const { settings, locale, setLocale, mounted } = useClinic()

  const [currentWeek, setCurrentWeek] = useState(null)
  const [selectedDate, setSelectedDate] = useState(null)
  const [queueInfo, setQueueInfo] = useState(null)
  const [loadingQueue, setLoadingQueue] = useState(false)
  const [visitType, setVisitType] = useState('كشف')
  const [patientAccount, setPatientAccount] = useState(null)
  const [form, setForm] = useState({
    name: '',
    phone: '',
    maritalStatus: '',
    age: '',
    ageUnit: 'years',
    customAnswers: {},
  })
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)
  const [confirmedTicket, setConfirmedTicket] = useState(null)

  const applyPatientToForm = useCallback((patient) => {
    setPatientAccount(patient)
    if (!patient) return
    setForm((prev) => ({
      ...prev,
      name: patient.name || '',
      phone: patient.phone || '',
      age: patient.age ? String(patient.age) : '',
      maritalStatus: patient.marital_status || prev.maritalStatus || '',
      customAnswers: {
        ...(prev.customAnswers || {}),
        ...(patient.marital_status ? { 'الحالة الاجتماعية': patient.marital_status } : {}),
      },
    }))
  }, [])

  useEffect(() => {
    setCurrentWeek(new Date())
    fetch('/api/patient/me', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.authenticated && data.patient) {
          applyPatientToForm(data.patient)
        }
      })
      .catch(() => {})
  }, [applyPatientToForm])

  useEffect(() => {
    if (settings?.booking_rules?.consultation_label_ar) {
      setVisitType(settings.booking_rules.consultation_label_ar)
    }
  }, [settings?.booking_rules?.consultation_label_ar])

  const fetchQueueStatus = useCallback(async (dateObj) => {
    if (!dateObj) {
      setQueueInfo(null)
      return
    }
    setLoadingQueue(true)
    try {
      const dateStr = format(dateObj, 'yyyy-MM-dd')
      const res = await fetch(`/api/appointments/queue?date=${dateStr}`, { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setQueueInfo(data)
      }
    } catch {
      setQueueInfo(null)
    } finally {
      setLoadingQueue(false)
    }
  }, [])

  useEffect(() => {
    fetchQueueStatus(selectedDate)
  }, [selectedDate, patientAccount?.id, fetchQueueStatus])

  const handleAuthSuccess = async (patient) => {
    applyPatientToForm(patient)
    setMessage(null)
    if (selectedDate) {
      await fetchQueueStatus(selectedDate)
    }
  }

  const handleLogout = async () => {
    await fetch('/api/patient/logout', { method: 'POST' })
    setPatientAccount(null)
    setForm({
      name: '',
      phone: '',
      maritalStatus: '',
      age: '',
      ageUnit: 'years',
      customAnswers: {},
    })
  }

  const handleSubmit = async () => {
    if (!patientAccount || !selectedDate || !queueInfo?.isOpen || queueInfo?.isFull) return
    setLoading(true)
    setMessage(null)

    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd')
      const result = await bookAppointment({
        name: patientAccount.name || form.name,
        phone: patientAccount.phone || form.phone,
        date: dateStr,
        maritalStatus: form.maritalStatus,
        age: patientAccount.age || form.age,
        ageUnit: 'years',
        visitType,
        customAnswers: form.customAnswers,
      })

      if (result.success) {
        const whatsappNote =
          result.whatsappNotification === 'sent'
            ? ' وتم إرسال تفاصيل الموعد عبر واتساب.'
            : ''

        setMessage({
          type: 'success',
          text: `${result.message}${whatsappNote}`,
        })

        if (result.ticket) {
          setConfirmedTicket(result.ticket)
        }
        await fetchQueueStatus(selectedDate)
      } else {
        setMessage({ type: 'error', text: result.message })
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.message })
    }
    setLoading(false)
  }

  if (!mounted) {
    return (
      <div className="min-h-screen clinic-main flex items-center justify-center">
        <div className="w-8 h-8 border-2 clinic-spinner rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen clinic-main pb-24 sm:pb-8 overflow-x-hidden">
      <Header locale={locale} setLocale={setLocale} />

      <main className="max-w-6xl mx-auto px-3 sm:px-4 py-5 space-y-5 overflow-x-hidden">
        <DoctorProfile locale={locale} />
        <ReviewsSection locale={locale} />
        <BookingInfoBar locale={locale} />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="space-y-5 min-w-0 order-2 lg:order-1">
            <WorkingHours locale={locale} />
            <PreviousBooking locale={locale} />
          </div>

          <div className="lg:col-span-2 space-y-4 min-w-0 order-1 lg:order-2">
            {currentWeek && (
              <WeeklyCalendar
                locale={locale}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                currentWeek={currentWeek}
                onChangeWeek={setCurrentWeek}
              />
            )}

            {selectedDate && (
              <QueueStatusCard
                locale={locale}
                queueInfo={queueInfo}
                loadingQueue={loadingQueue}
                visitType={visitType}
                setVisitType={setVisitType}
                patientAccount={patientAccount}
              />
            )}

            <PatientForm
              locale={locale}
              form={form}
              setForm={setForm}
              patientAccount={patientAccount}
              onAuthSuccess={handleAuthSuccess}
              onLogout={handleLogout}
            />

            <BookingSummary
              locale={locale}
              selectedDate={selectedDate}
              queueInfo={queueInfo}
              visitType={visitType}
              form={form}
              patientAccount={patientAccount}
              loading={loading}
              onSubmit={handleSubmit}
              message={message}
              lastTicket={confirmedTicket}
              onOpenTicket={() => setConfirmedTicket((prev) => prev)}
            />
          </div>
        </div>

        <Footer locale={locale} />
      </main>

      <BookingTicketModal ticket={confirmedTicket} onClose={() => setConfirmedTicket(null)} />
      <ConsultationWidget />
      <BottomNav />
    </div>
  )
}
