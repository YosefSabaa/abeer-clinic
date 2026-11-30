import { supabaseAdmin } from '@/lib/supabase-admin'
import { cleanDigitsOnly, parseEgyptianNationalId } from '@/lib/egypt-national-id'
import {
  normalizeEgyptianPhone,
  isValidNumericPassword,
  verifyPassword,
  createPatientSession,
  sanitizePatient,
} from '@/lib/patient-auth'

export const runtime = 'nodejs'

export async function POST(request) {
  try {
    const body = await request.json()
    const phone = normalizeEgyptianPhone(body.phone)
    const password = cleanDigitsOnly(body.password)

    if (!/^01\d{9}$/.test(phone)) {
      return Response.json({ error: 'يرجى إدخال رقم هاتف مصري صحيح' }, { status: 400 })
    }

    if (!isValidNumericPassword(password)) {
      return Response.json({ error: 'كلمة المرور يجب أن تتكون من أرقام فقط' }, { status: 400 })
    }

    const { data: patient, error } = await supabaseAdmin
      .from('patients')
      .select('*')
      .eq('phone', phone)
      .maybeSingle()

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    if (!patient || !patient.password_hash) {
      return Response.json(
        { error: 'لا يوجد حساب مسجل بهذا الرقم بعد. يرجى إنشاء حساب جديد أولاً.' },
        { status: 401 }
      )
    }

    if (!verifyPassword(password, patient.password_hash)) {
      return Response.json({ error: 'رقم الهاتف أو كلمة المرور غير صحيحة' }, { status: 401 })
    }

    // تحديث العمر تلقائيًا من الرقم القومي إن وُجد
    let finalPatient = patient
    if (patient.national_id) {
      const parsed = parseEgyptianNationalId(patient.national_id)
      if (parsed.valid && parsed.age !== patient.age) {
        const { data: updated } = await supabaseAdmin
          .from('patients')
          .update({ age: parsed.age, birth_date: parsed.birthDate, age_unit: 'years' })
          .eq('id', patient.id)
          .select('*')
          .single()
        if (updated) finalPatient = updated
      }
    }

    await createPatientSession(finalPatient)

    return Response.json({
      success: true,
      patient: sanitizePatient(finalPatient),
    })
  } catch (error) {
    console.error('Patient login error:', error)
    return Response.json({ error: 'حدث خطأ أثناء تسجيل الدخول' }, { status: 500 })
  }
}
