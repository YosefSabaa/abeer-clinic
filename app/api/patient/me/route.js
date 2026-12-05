import { supabaseAdmin } from '@/lib/supabase-admin'
import { loadClinicSettingsFromDB } from '@/lib/clinic-settings-server'
import {
  getPatientSession,
  createPatientSession,
  sanitizePatient,
  isValidNumericPassword,
  hashPassword,
} from '@/lib/patient-auth'
import { cleanDigitsOnly, parseEgyptianNationalId } from '@/lib/egypt-national-id'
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

export async function PATCH(request) {
  try {
    const session = await getPatientSession()
    if (!session?.authenticated) {
      return Response.json({ error: 'يجب تسجيل الدخول أولًا' }, { status: 401 })
    }

    const { data: currentPatient, error: findErr } = await supabaseAdmin
      .from('patients')
      .select('*')
      .eq('phone', session.phone)
      .maybeSingle()

    if (findErr || !currentPatient) {
      return Response.json({ error: 'تعذر العثور على الحساب' }, { status: 404 })
    }

    const body = await request.json()
    const name = String(body.name ?? currentPatient.name ?? '').trim()
    if (name.length < 2) {
      return Response.json({ error: 'يرجى إدخال الاسم بالكامل (حرفين على الأقل)' }, { status: 400 })
    }

    const maritalStatus =
      body.marital_status === 'married' || body.marital_status === 'single'
        ? body.marital_status
        : body.marital_status === ''
          ? null
          : currentPatient.marital_status

    const chronicNotes =
      body.chronic_notes !== undefined
        ? String(body.chronic_notes || '').trim() || null
        : currentPatient.chronic_notes

    const updatePayload = {
      name,
      marital_status: maritalStatus,
      chronic_notes: chronicNotes,
      updated_at: new Date().toISOString(),
    }

    // تحديث الرقم القومي إذا تم إدخاله أو تعديله
    const rawNid = cleanDigitsOnly(body.national_id)
    if (rawNid) {
      const parsedId = parseEgyptianNationalId(rawNid)
      if (!parsedId.valid) {
        return Response.json({ error: parsedId.error }, { status: 400 })
      }

      if (parsedId.nationalId !== currentPatient.national_id) {
        const { data: conflict } = await supabaseAdmin
          .from('patients')
          .select('id, phone')
          .eq('national_id', parsedId.nationalId)
          .maybeSingle()

        if (conflict && conflict.phone !== currentPatient.phone) {
          return Response.json(
            { error: 'هذا الرقم القومي مسجل بالفعل لحساب آخر.' },
            { status: 409 }
          )
        }
      }

      updatePayload.national_id = parsedId.nationalId
      updatePayload.birth_date = parsedId.birthDate
      updatePayload.age = parsedId.age
      updatePayload.age_unit = 'years'
    }

    // تغيير كلمة المرور اختياريًا
    const newPassword = cleanDigitsOnly(body.new_password)
    if (newPassword) {
      if (!isValidNumericPassword(newPassword)) {
        return Response.json(
          { error: 'كلمة المرور الجديدة يجب أن تتكون من 4 إلى 12 رقمًا فقط' },
          { status: 400 }
        )
      }
      updatePayload.password_hash = hashPassword(newPassword)
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('patients')
      .update(updatePayload)
      .eq('id', currentPatient.id)
      .select('*')
      .single()

    if (updateErr) {
      return Response.json({ error: updateErr.message || 'تعذر تحديث البيانات' }, { status: 500 })
    }

    await createPatientSession(updated)

    return Response.json({
      success: true,
      message: 'تم تحديث بيانات ملفك بنجاح ✓',
      patient: sanitizePatient(updated),
    })
  } catch (error) {
    console.error('Patient PATCH error:', error)
    return Response.json({ error: 'حدث خطأ أثناء تحديث الملف' }, { status: 500 })
  }
}