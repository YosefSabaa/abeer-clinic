import { supabaseAdmin } from '@/lib/supabase-admin'
import { loadClinicSettingsFromDB } from '@/lib/clinic-settings-server'
import { getPatientSession, sanitizePatient } from '@/lib/patient-auth'
import { parseEgyptianNationalId } from '@/lib/egypt-national-id'
import { checkFollowupEligibility } from '@/lib/followup-server'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const session = await getPatientSession()
    if (!session?.authenticated) {
      return Response.json({ authenticated: false })
    }

    const { data: patient, error } = await supabaseAdmin
      .from('patients')
      .select('*')
      .eq('phone', session.phone)
      .maybeSingle()

    if (error || !patient) {
      return Response.json({ authenticated: false })
    }

    // تحديث العمر المحسوب من الرقم القومي تلقائيًا
    let currentPatient = patient
    if (patient.national_id) {
      const parsed = parseEgyptianNationalId(patient.national_id)
      if (parsed.valid) {
        currentPatient = {
          ...patient,
          age: parsed.age,
          birth_date: patient.birth_date || parsed.birthDate,
        }
      }
    }

    const todayStr = new Date().toISOString().slice(0, 10)
    const [{ settings }, aptRes, recRes, consRes] = await Promise.all([
      loadClinicSettingsFromDB(),
      supabaseAdmin
        .from('appointments')
        .select('*')
        .eq('patient_phone', session.phone)
        .order('appointment_date', { ascending: false })
        .order('appointment_time', { ascending: false }),
      supabaseAdmin
        .from('medical_records')
        .select('*')
        .eq('patient_phone', session.phone)
        .order('visit_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('consultations')
        .select('*')
        .eq('patient_phone', session.phone)
        .order('created_at', { ascending: false }),
    ])

    const followupEligibility = await checkFollowupEligibility({
      patientPhone: session.phone,
      targetDate: todayStr,
      settings,
    })

    return Response.json({
      authenticated: true,
      patient: sanitizePatient(currentPatient),
      appointments: aptRes.data || [],
      medicalRecords: recRes.data || [],
      consultations: consRes.error ? [] : consRes.data || [],
      followupEligibility,
    })
  } catch (error) {
    console.error('Patient me API error:', error)
    return Response.json({ authenticated: false, error: 'تعذر تحميل بيانات الحساب' }, { status: 500 })
  }
}
