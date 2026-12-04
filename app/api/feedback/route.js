import { supabaseAdmin } from '@/lib/supabase-admin'
import { requireAdmin } from '@/lib/whatsapp-auth'

export const runtime = 'nodejs'

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url)

    // جلب جميع التقييمات للوحة الإدارة
    if (searchParams.get('all') === '1') {
      if (!(await requireAdmin())) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
      }
      const { data, error } = await supabaseAdmin
        .from('patient_feedback')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)

      if (error) {
        return Response.json({ feedbackList: [], error: error.message })
      }
      return Response.json({ feedbackList: data || [] })
    }

    const code = String(searchParams.get('code') || '').trim()

    if (!code) {
      return Response.json({ error: 'كود الحجز مطلوب' }, { status: 400 })
    }

    const { data: appointment, error } = await supabaseAdmin
      .from('appointments')
      .select('id, booking_code, patient_name, patient_phone, appointment_date, slot_type, status')
      .eq('booking_code', code)
      .maybeSingle()

    if (error || !appointment) {
      return Response.json({ error: 'لم يتم العثور على هذا الحجز' }, { status: 404 })
    }

    const { data: existingFeedback, error: fbErr } = await supabaseAdmin
      .from('patient_feedback')
      .select('*')
      .eq('booking_code', code)
      .maybeSingle()

    if (fbErr) {
      return Response.json(
        { error: `خطأ في جدول patient_feedback: ${fbErr.message}` },
        { status: 500 }
      )
    }

    return Response.json({
      appointment,
      alreadySubmitted: Boolean(existingFeedback),
      feedback: existingFeedback || null,
    })
  } catch (error) {
    console.error('Feedback GET error:', error)
    return Response.json({ error: 'تعذر تحميل نموذج التقييم' }, { status: 500 })
  }
}

export async function POST(request) {
  try {
    const body = await request.json()
    const bookingCode = String(body.bookingCode || '').trim()
    const rating = Number(body.rating)
    const doctorCareRating = body.doctorCareRating ? Number(body.doctorCareRating) : rating
    const waitingTimeRating = body.waitingTimeRating ? Number(body.waitingTimeRating) : rating
    const cleanlinessRating = body.cleanlinessRating ? Number(body.cleanlinessRating) : rating
    const comment = String(body.comment || '').trim()

    if (!bookingCode || !(rating >= 1 && rating <= 5)) {
      return Response.json({ error: 'يرجى اختيار التقييم من 1 إلى 5 نجوم' }, { status: 400 })
    }

    const { data: appointment } = await supabaseAdmin
      .from('appointments')
      .select('id, patient_name, patient_phone')
      .eq('booking_code', bookingCode)
      .maybeSingle()

    if (!appointment) {
      return Response.json({ error: 'الحجز غير موجود' }, { status: 404 })
    }

    const payload = {
      appointment_id: appointment.id ? String(appointment.id) : null,
      booking_code: bookingCode,
      patient_name: appointment.patient_name,
      patient_phone: appointment.patient_phone,
      rating,
      doctor_care_rating: doctorCareRating,
      waiting_time_rating: waitingTimeRating,
      cleanliness_rating: cleanlinessRating,
      comment: comment || null,
    }

    let { data, error } = await supabaseAdmin
      .from('patient_feedback')
      .upsert(payload, { onConflict: 'booking_code' })
      .select('*')
      .single()

    if (error && /appointment_id|uuid|bigint/i.test(error.message || '')) {
      const retry = await supabaseAdmin
        .from('patient_feedback')
        .upsert({ ...payload, appointment_id: null }, { onConflict: 'booking_code' })
        .select('*')
        .single()
      data = retry.data
      error = retry.error
    }

    if (error) {
      console.error('Feedback insert error:', error)
      return Response.json(
        { error: `تعذر حفظ التقييم: ${error.message}` },
        { status: 500 }
      )
    }

    return Response.json({
      success: true,
      message: 'شكرًا لكِ! تم استلام تقييمك بنجاح.',
      feedback: data,
    })
  } catch (error) {
    console.error('Feedback POST error:', error)
    return Response.json({ error: `حدث خطأ أثناء حفظ التقييم: ${error.message}` }, { status: 500 })
  }
}
