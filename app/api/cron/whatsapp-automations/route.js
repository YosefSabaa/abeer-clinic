import { supabaseAdmin } from '@/lib/supabase-admin'
import { loadClinicSettingsFromDB } from '@/lib/clinic-settings-server'
import { requireAdmin } from '@/lib/whatsapp-auth'
import {
  formatArabicDate,
  formatArabicTime,
  sendCustomWhatsAppTemplate,
} from '@/lib/whatsapp/send-template'

export const runtime = 'nodejs'

function getCairoNowParts() {
  const now = new Date()
  // تنسيق بتوقيت القاهرة Africa/Cairo
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const parts = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, p.value]))
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`
  const hour = Number(parts.hour) === 24 ? 0 : Number(parts.hour)
  const minute = Number(parts.minute)
  return {
    nowMs: now.getTime(),
    dateStr,
    minutesOfDay: hour * 60 + minute,
  }
}

function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm || '19:00').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

async function runAutomations() {
  const { settings } = await loadClinicSettingsFromDB()
  const doctorName = settings?.doctor_profile?.name_ar || 'دكتورة عبير الدالي'
  const clinicAddress = settings?.clinic_contact?.address_ar || ''
  const reminderTemplate =
    settings?.whatsapp_settings?.reminder_1h_template_name || 'appointment_reminder_1h_ar'
  const surveyTemplate =
    settings?.whatsapp_settings?.survey_2h_template_name || 'post_visit_survey_ar'

  const { nowMs, dateStr, minutesOfDay } = getCairoNowParts()

  const summary = {
    cairoDate: dateStr,
    reminders: { checked: 0, sent: 0, errors: [] },
    surveys: { checked: 0, sent: 0, errors: [] },
  }

  // 1. تذكير المريضات قبل الموعد بـ 1 ساعة (نافذة 15 إلى 75 دقيقة قبل الموعد)
  const { data: todayApts } = await supabaseAdmin
    .from('appointments')
    .select('*')
    .eq('appointment_date', dateStr)
    .eq('status', 'confirmed')
    .is('reminder_1h_sent_at', null)

  for (const apt of todayApts || []) {
    summary.reminders.checked += 1
    const aptMins = timeToMinutes(apt.appointment_time)
    const diffMins = aptMins - minutesOfDay

    if (diffMins >= 15 && diffMins <= 75) {
      const bookingCode =
        apt.booking_code ||
        `CL-${dateStr.replace(/-/g, '')}-${String(apt.queue_number || 1).padStart(3, '0')}`

      try {
        await sendCustomWhatsAppTemplate({
          phone: apt.patient_phone,
          patientName: apt.patient_name,
          templateName: reminderTemplate,
          languageCode: 'ar_EG',
          parameterMode: 'positional',
          parameters: [
            { name: '1', value: apt.patient_name || 'مريضتنا الكريمة' },
            { name: '2', value: doctorName },
            { name: '3', value: formatArabicDate(apt.appointment_date) },
            { name: '4', value: formatArabicTime(apt.appointment_time) },
            { name: '5', value: `#${apt.queue_number || 1}` },
            { name: '6', value: clinicAddress || 'العيادة' },
          ],
          buttonParams: [{ index: 0, subType: 'url', value: bookingCode }],
          renderedPreview: `مرحبًا ${apt.patient_name}، نذكركِ بموعدك اليوم لدى ${doctorName} الساعة ${formatArabicTime(apt.appointment_time)} (دور #${apt.queue_number || 1}).`,
          templateCategory: 'UTILITY',
        })

        await supabaseAdmin
          .from('appointments')
          .update({ reminder_1h_sent_at: new Date().toISOString() })
          .eq('id', apt.id)

        summary.reminders.sent += 1
      } catch (err) {
        summary.reminders.errors.push({ id: apt.id, phone: apt.patient_phone, error: err.message })
      }
    }
  }

  // 2. إرسال استطلاع رأي بعد مرور 2 ساعة من إنهاء الكشف
  const twoHoursAgoIso = new Date(nowMs - 2 * 60 * 60 * 1000).toISOString()
  const fortyEightHoursAgoIso = new Date(nowMs - 48 * 60 * 60 * 1000).toISOString()

  const { data: completedApts } = await supabaseAdmin
    .from('appointments')
    .select('*')
    .eq('status', 'completed')
    .not('completed_at', 'is', null)
    .lte('completed_at', twoHoursAgoIso)
    .gte('completed_at', fortyEightHoursAgoIso)
    .is('survey_2h_sent_at', null)

  for (const apt of completedApts || []) {
    summary.surveys.checked += 1
    const bookingCode =
      apt.booking_code ||
      `CL-${String(apt.appointment_date).replace(/-/g, '')}-${String(apt.queue_number || 1).padStart(3, '0')}`

    try {
      await sendCustomWhatsAppTemplate({
        phone: apt.patient_phone,
        patientName: apt.patient_name,
        templateName: surveyTemplate,
        languageCode: 'ar_EG',
        parameterMode: 'positional',
        parameters: [
          { name: '1', value: apt.patient_name || 'مريضتنا الكريمة' },
          { name: '2', value: doctorName },
        ],
        buttonParams: [{ index: 0, subType: 'url', value: bookingCode }],
        renderedPreview: `مرحبًا ${apt.patient_name}، شكرًا لزيارتك اليوم لدى ${doctorName}. يسعدنا تقييمك للزيارة عبر نموذج استطلاع الرأي.`,
        templateCategory: 'UTILITY',
      })

      await supabaseAdmin
        .from('appointments')
        .update({ survey_2h_sent_at: new Date().toISOString() })
        .eq('id', apt.id)

      summary.surveys.sent += 1
    } catch (err) {
      summary.surveys.errors.push({ id: apt.id, phone: apt.patient_phone, error: err.message })
    }
  }

  return summary
}

async function authorizeCron(request) {
  const authHeader = request.headers.get('authorization') || ''
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) return true
  if (request.headers.get('x-vercel-cron')) return true
  return await requireAdmin('manageWhatsapp')
}

export async function GET(request) {
  if (!(await authorizeCron(request))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const summary = await runAutomations()
  return Response.json({ success: true, summary })
}

export async function POST(request) {
  if (!(await authorizeCron(request))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const summary = await runAutomations()
  return Response.json({ success: true, summary })
}
