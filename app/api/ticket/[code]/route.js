import { supabaseAdmin } from '@/lib/supabase-admin'
import { loadClinicSettingsFromDB } from '@/lib/clinic-settings-server'
import { formatTime12h } from '@/lib/time-format'
import { isFollowupVisitType } from '@/lib/followup-server'

export const runtime = 'nodejs'

export async function GET(_request, context) {
  try {
    const params = await context.params
    const rawCode = decodeURIComponent(String(params?.code || '')).trim()

    if (!rawCode) {
      return Response.json(
        { success: false, message: 'يرجى إدخال رقم أو كود الحجز.' },
        { status: 400 }
      )
    }

    // البحث بكود الحجز أولًا (غير حساس لحالة الأحرف)، ثم بـ id كخيار احتياطي
    let { data: appointment, error } = await supabaseAdmin
      .from('appointments')
      .select('*')
      .ilike('booking_code', rawCode)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!appointment && !error && /^[0-9a-f-]{8,}$/i.test(rawCode)) {
      const byId = await supabaseAdmin
        .from('appointments')
        .select('*')
        .eq('id', rawCode)
        .maybeSingle()
      appointment = byId.data
      error = byId.error
    }

    if (error) {
      console.error('Ticket lookup error:', error)
      return Response.json(
        { success: false, message: 'تعذر الاستعلام عن التذكرة حاليًا.' },
        { status: 500 }
      )
    }

    if (!appointment) {
      return Response.json(
        { success: false, message: 'لم يتم العثور على تذكرة حجز بهذا الكود.' },
        { status: 404 }
      )
    }

    const { settings } = await loadClinicSettingsFromDB()
    const dateStr = String(appointment.appointment_date || '').slice(0, 10)
    const queueNumber = Number(appointment.queue_number) || 1
    const bookingCode =
      appointment.booking_code ||
      `CL-${dateStr.replace(/-/g, '')}-${String(queueNumber).padStart(3, '0')}`

    // حساب عدد المنتظرين قبل هذه التذكرة في نفس اليوم (الحجوزات غير الملغاة وغير المكتملة)
    let waitingAhead = Math.max(0, queueNumber - 1)
    if (dateStr) {
      const { data: sameDayRows } = await supabaseAdmin
        .from('appointments')
        .select('id, status, queue_number')
        .eq('appointment_date', dateStr)
        .not('status', 'in', '("cancelled","completed")')

      if (Array.isArray(sameDayRows)) {
        waitingAhead = sameDayRows.filter(
          (r) => r.id !== appointment.id && Number(r.queue_number || 0) < queueNumber
        ).length
      }
    }

    const visitType = appointment.slot_type || 'كشف'
    const isFollowup = isFollowupVisitType(visitType, settings)
    const priceValue = isFollowup
      ? settings.booking_rules?.followup_price || 150
      : settings.booking_rules?.consultation_price || 360
    const priceLabel = `${priceValue} ${settings.booking_rules?.currency_ar || 'ج.م'}`

    const estimatedTime = String(appointment.appointment_time || '').slice(0, 5)
    const estimatedTimeArabic = formatTime12h(estimatedTime, 'ar')
    const estimatedTimeEn = formatTime12h(estimatedTime, 'en')

    return Response.json({
      success: true,
      ticket: {
        id: appointment.id,
        bookingCode,
        queueNumber,
        waitingAhead,
        date: dateStr,
        estimatedTime,
        estimatedTimeArabic,
        estimatedTimeEn,
        patientName: appointment.patient_name || 'مريضة',
        patientPhone: appointment.patient_phone || '',
        visitType,
        priceLabel,
        status: appointment.status || 'confirmed',
        doctorName: settings.doctor_profile?.name_ar || 'دكتورة عبير الدالي',
        clinicName:
          settings.clinic_contact?.clinic_name_ar ||
          settings.doctor_profile?.name_ar ||
          'عيادة دكتورة عبير الدالي',
        clinicAddress: settings.clinic_contact?.address_ar || '',
        clinicPhone: settings.clinic_contact?.phone || '',
      },
    })
  } catch (err) {
    console.error('Ticket API error:', err)
    return Response.json(
      { success: false, message: 'حدث خطأ أثناء تحميل تذكرة الحجز.' },
      { status: 500 }
    )
  }
}
