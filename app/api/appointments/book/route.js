import { supabaseAdmin } from '@/lib/supabase-admin'
import { loadClinicSettingsFromDB } from '@/lib/clinic-settings-server'
import { sendAppointmentTemplate } from '@/lib/whatsapp/send-template'
import { getPatientSession, normalizeEgyptianPhone } from '@/lib/patient-auth'
import { parseEgyptianNationalId } from '@/lib/egypt-national-id'
import { formatTime12h } from '@/lib/time-format'
import { checkFollowupEligibility, isFollowupVisitType } from '@/lib/followup-server'

export const runtime = 'nodejs'

function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm || '19:00').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function minutesToHHMM(totalMinutes) {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440
  const h = Math.floor(normalized / 60)
  const m = normalized % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export async function POST(request) {
  try {
    const session = await getPatientSession()
    if (!session?.authenticated) {
      return Response.json(
        {
          success: false,
          code: 'AUTH_REQUIRED',
          message: 'يرجى تسجيل الدخول أو إنشاء حساب أولاً قبل تأكيد الحجز.',
        },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { data: accountPatient } = await supabaseAdmin
      .from('patients')
      .select('*')
      .eq('phone', session.phone)
      .maybeSingle()

    if (!accountPatient) {
      return Response.json(
        { success: false, code: 'AUTH_REQUIRED', message: 'يرجى إعادة تسجيل الدخول.' },
        { status: 401 }
      )
    }

    const name = String(body.name || accountPatient.name || '').trim()
    const phone = normalizeEgyptianPhone(accountPatient.phone)
    const date = String(body.date || '')
    const maritalStatus = body.maritalStatus || accountPatient.marital_status || null
    const visitType = String(body.visitType || 'كشف')
    const customAnswers =
      body.customAnswers && typeof body.customAnswers === 'object' ? body.customAnswers : {}

    let age = accountPatient.age ? parseInt(accountPatient.age, 10) : null
    let birthDate = accountPatient.birth_date || null
    if (accountPatient.national_id) {
      const parsedId = parseEgyptianNationalId(accountPatient.national_id)
      if (parsedId.valid) {
        age = parsedId.age
        birthDate = parsedId.birthDate
      }
    }

    if (!name || !/^01\d{9}$/.test(phone) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return Response.json(
        { success: false, message: 'يرجى مراجعة البيانات وتاريخ الحجز' },
        { status: 400 }
      )
    }

    const { settings } = await loadClinicSettingsFromDB()

    if (settings.doctor_profile?.available_for_booking === false) {
      return Response.json(
        { success: false, message: 'الحجز الأونلاين متوقف مؤقتًا من قِبل العيادة.' },
        { status: 400 }
      )
    }

    const holiday = (settings.holidays || []).find((h) => h.date === date)
    if (holiday) {
      return Response.json(
        { success: false, message: 'هذا اليوم إجازة رسمية للعيادة، يرجى اختيار يوم آخر.' },
        { status: 400 }
      )
    }

    const [y, m, d] = date.split('-').map(Number)
    const dayOfWeek = new Date(y, m - 1, d).getDay()
    const dayRule = (settings.working_hours || []).find((w) => w.dayIndex === dayOfWeek)
    if (!dayRule || dayRule.closed) {
      return Response.json(
        { success: false, message: 'العيادة مغلقة في هذا اليوم، يرجى اختيار يوم عمل آخر.' },
        { status: 400 }
      )
    }

    const isFollowup = isFollowupVisitType(visitType, settings)
    if (isFollowup) {
      const eligibility = await checkFollowupEligibility({
        patientPhone: phone,
        targetDate: date,
        settings,
      })
      if (!eligibility.eligible) {
        return Response.json(
          { success: false, message: eligibility.reason },
          { status: 400 }
        )
      }
    }

    const maxDailyBookings = Math.max(1, Number(settings.booking_rules?.max_daily_bookings) || 20)
    const avgMinutes = Math.max(5, Number(settings.booking_rules?.avg_minutes_per_patient) || 15)

    const { data: existingRows, error: countErr } = await supabaseAdmin
      .from('appointments')
      .select('id, status, queue_number, patient_phone')
      .eq('appointment_date', date)
      .neq('status', 'cancelled')

    if (countErr) {
      return Response.json({ success: false, message: countErr.message }, { status: 500 })
    }

    const activeRows = existingRows || []

    if (activeRows.some((r) => normalizeEgyptianPhone(r.patient_phone) === phone)) {
      return Response.json(
        { success: false, message: 'لديك حجز مسجل بالفعل في هذا اليوم. يمكنك متابعته من «ملفي الطبي».' },
        { status: 400 }
      )
    }

    if (activeRows.length >= maxDailyBookings) {
      return Response.json(
        {
          success: false,
          message: `عذرًا، اكتمل الحد الأقصى لحجوزات هذا اليوم (${maxDailyBookings} حجز). يرجى اختيار يوم آخر.`,
        },
        { status: 400 }
      )
    }

    const maxQueueNum = activeRows.reduce(
      (max, r, idx) => Math.max(max, Number(r.queue_number) || idx + 1),
      0
    )
    const queueNumber = Math.max(activeRows.length, maxQueueNum) + 1
    const waitingAhead = activeRows.filter((r) => r.status !== 'completed').length

    const startMinutes = timeToMinutes(dayRule.start || '19:00')
    const estimatedTime = minutesToHHMM(startMinutes + activeRows.length * avgMinutes)
    const estimatedTimeArabic = formatTime12h(estimatedTime, 'ar')
    const estimatedTimeEn = formatTime12h(estimatedTime, 'en')

    const dateCompact = date.replace(/-/g, '')
    const bookingCode = `CL-${dateCompact}-${String(queueNumber).padStart(3, '0')}`

    const { data: patient, error: patientErr } = await supabaseAdmin
      .from('patients')
      .update({
        name,
        age,
        birth_date: birthDate,
        age_unit: 'years',
        marital_status: maritalStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', accountPatient.id)
      .select('id')
      .single()

    if (patientErr) {
      console.error('Patient update error:', patientErr)
      return Response.json({ success: false, message: patientErr.message }, { status: 500 })
    }

    const resolvedVisitType = isFollowup
      ? settings.booking_rules?.followup_label_ar || 'متابعة كشف'
      : settings.booking_rules?.consultation_label_ar || 'كشف'

    const { data: appointment, error: aptErr } = await supabaseAdmin
      .from('appointments')
      .insert({
        patient_id: patient?.id || accountPatient.id,
        patient_name: name,
        patient_phone: phone,
        appointment_date: date,
        appointment_time: estimatedTime,
        status: 'confirmed',
        slot_type: resolvedVisitType,
        queue_number: queueNumber,
        booking_code: bookingCode,
        custom_answers: customAnswers,
      })
      .select('*')
      .single()

    if (aptErr) {
      console.error('Appointment insert error:', aptErr)
      return Response.json({ success: false, message: aptErr.message }, { status: 500 })
    }

    const priceValue = isFollowup
      ? settings.booking_rules?.followup_price || 150
      : settings.booking_rules?.consultation_price || 360
    const priceLabel = `${priceValue} ${settings.booking_rules?.currency_ar || 'ج.م'}`

    const originHeader =
      process.env.NEXT_PUBLIC_SITE_URL ||
      request.headers.get('origin') ||
      (request.headers.get('x-forwarded-host')
        ? `${request.headers.get('x-forwarded-proto') || 'https'}://${request.headers.get('x-forwarded-host')}`
        : request.nextUrl?.origin || 'http://localhost:3000')
    const baseUrl = String(originHeader).replace(/\/+$/, '')
    const ticketUrl = `${baseUrl}/ticket/${encodeURIComponent(bookingCode)}`

    let notificationSent = false
    let whatsappError = null
    if (settings.whatsapp_settings?.auto_confirmation_enabled !== false) {
      try {
        await sendAppointmentTemplate({
          phone,
          name,
          date,
          time: estimatedTime,
          visitType: `${resolvedVisitType} (دور #${queueNumber})`,
          consultationPrice: priceLabel,
          doctorName: settings.doctor_profile?.name_ar,
          clinicAddress: settings.clinic_contact?.address_ar,
          queueNumber,
          bookingCode,
          ticketUrl,
          templateName: settings.whatsapp_settings?.template_name,
          whatsappSettings: settings.whatsapp_settings,
        })
        notificationSent = true
      } catch (err) {
        whatsappError = err.message
        console.error('WhatsApp notification failed:', err.message)
      }
    }

    return Response.json({
      success: true,
      message: `تم تأكيد حجزك بنجاح! رقم دورك هو #${queueNumber} والوقت التقريبي للدخول ${estimatedTimeArabic}.`,
      whatsappNotification: notificationSent ? 'sent' : 'not_sent',
      whatsappError,
      ticket: {
        id: appointment.id,
        bookingCode,
        ticketUrl,
        queueNumber,
        waitingAhead,
        date,
        estimatedTime,
        estimatedTimeArabic,
        estimatedTimeEn,
        patientName: name,
        patientPhone: phone,
        visitType: resolvedVisitType,
        priceLabel,
        doctorName: settings.doctor_profile?.name_ar || 'دكتورة عبير الدالي',
        clinicName: settings.clinic_contact?.clinic_name_ar || settings.doctor_profile?.name_ar || '',
        clinicAddress: settings.clinic_contact?.address_ar || '',
        clinicPhone: settings.clinic_contact?.phone || '',
      },
    })
  } catch (error) {
    console.error('Booking API error:', error)
    return Response.json({ success: false, message: 'حدث خطأ أثناء الحجز' }, { status: 500 })
  }
}
