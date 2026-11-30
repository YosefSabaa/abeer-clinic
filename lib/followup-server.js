import { supabaseAdmin } from '@/lib/supabase-admin'

function addDaysToIsoDate(isoDate, days) {
  const [y, m, d] = String(isoDate).split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  const yy = dt.getUTCFullYear()
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

function diffIsoDays(fromIso, toIso) {
  const [y1, m1, d1] = String(fromIso).split('-').map(Number)
  const [y2, m2, d2] = String(toIso).split('-').map(Number)
  const utc1 = Date.UTC(y1, m1 - 1, d1)
  const utc2 = Date.UTC(y2, m2 - 1, d2)
  return Math.floor((utc2 - utc1) / (24 * 60 * 60 * 1000))
}

export function isFollowupVisitType(visitType, settings) {
  const normalized = String(visitType || '').trim()
  const followupAr = String(settings?.booking_rules?.followup_label_ar || 'متابعة كشف').trim()
  const followupEn = String(settings?.booking_rules?.followup_label_en || 'Follow-up Visit').trim()
  return (
    normalized === followupAr ||
    normalized === followupEn ||
    normalized === 'متابعة كشف' ||
    normalized === 'استشارة'
  )
}

/**
 * التحقق من أحقية المريضة في حجز "متابعة كشف" (بحد أقصى 14 يومًا من آخر كشف)
 */
export async function checkFollowupEligibility({ patientPhone, targetDate, settings }) {
  const maxDays = Math.max(1, Number(settings?.booking_rules?.followup_max_days) || 14)

  if (!patientPhone || !targetDate) {
    return {
      eligible: false,
      maxDays,
      lastExamDate: null,
      eligibleUntil: null,
      reason: `متابعة الكشف متاحة فقط خلال ${maxDays} يومًا (أسبوعين) من آخر كشف.`,
    }
  }

  const [aptRes, recRes] = await Promise.all([
    supabaseAdmin
      .from('appointments')
      .select('appointment_date, slot_type, status')
      .eq('patient_phone', patientPhone)
      .neq('status', 'cancelled')
      .lte('appointment_date', targetDate)
      .order('appointment_date', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('medical_records')
      .select('visit_date')
      .eq('patient_phone', patientPhone)
      .lte('visit_date', targetDate)
      .order('visit_date', { ascending: false })
      .limit(10),
  ])

  const candidateDates = []

  for (const row of aptRes.data || []) {
    if (!row.appointment_date) continue
    // نعتمد آخر "كشف" حقيقي (وليس متابعة سابقة) كمرجع لحساب الأسبوعين
    if (!isFollowupVisitType(row.slot_type, settings)) {
      candidateDates.push(String(row.appointment_date).slice(0, 10))
    }
  }

  for (const row of recRes.data || []) {
    if (row.visit_date) {
      candidateDates.push(String(row.visit_date).slice(0, 10))
    }
  }

  if (candidateDates.length === 0) {
    return {
      eligible: false,
      maxDays,
      lastExamDate: null,
      eligibleUntil: null,
      reason: `عذرًا، «متابعة كشف» متاحة فقط للمريضات اللاتي لديهن كشف سابق خلال آخر ${maxDays} يومًا (أسبوعين). يرجى اختيار «كشف».`,
    }
  }

  candidateDates.sort((a, b) => b.localeCompare(a))
  const lastExamDate = candidateDates[0]
  const diffDays = diffIsoDays(lastExamDate, targetDate)
  const eligibleUntil = addDaysToIsoDate(lastExamDate, maxDays)

  if (diffDays >= 0 && diffDays <= maxDays) {
    return {
      eligible: true,
      maxDays,
      lastExamDate,
      diffDays,
      eligibleUntil,
      reason: null,
    }
  }

  return {
    eligible: false,
    maxDays,
    lastExamDate,
    diffDays,
    eligibleUntil,
    reason: `عذرًا، انتهت مدة «متابعة كشف» (بحد أقصى ${maxDays} يومًا من آخر كشف بتاريخ ${lastExamDate} — كانت متاحة حتى ${eligibleUntil}). يرجى حجز «كشف» جديد.`,
  }
}
