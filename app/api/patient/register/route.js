import { supabaseAdmin } from '@/lib/supabase-admin'
import { parseEgyptianNationalId, cleanDigitsOnly } from '@/lib/egypt-national-id'
import {
  normalizeEgyptianPhone,
  isValidNumericPassword,
  hashPassword,
  createPatientSession,
  sanitizePatient,
} from '@/lib/patient-auth'

export const runtime = 'nodejs'

export async function POST(request) {
  try {
    const body = await request.json()
    const name = String(body.name || '').trim()
    const phone = normalizeEgyptianPhone(body.phone)
    const password = cleanDigitsOnly(body.password)
    const confirmPassword = cleanDigitsOnly(body.confirmPassword ?? body.password)
    const maritalStatus = body.maritalStatus || null

    if (name.length < 2) {
      return Response.json({ error: 'يرجى إدخال الاسم بالكامل' }, { status: 400 })
    }

    if (!/^01\d{9}$/.test(phone)) {
      return Response.json({ error: 'يرجى إدخال رقم هاتف مصري صحيح (11 رقمًا يبدأ بـ 01)' }, { status: 400 })
    }

    const parsedId = parseEgyptianNationalId(body.nationalId)
    if (!parsedId.valid) {
      return Response.json({ error: parsedId.error }, { status: 400 })
    }

    if (!isValidNumericPassword(password)) {
      return Response.json(
        { error: 'كلمة المرور يجب أن تتكون من أرقام فقط (من 4 إلى 12 رقمًا)' },
        { status: 400 }
      )
    }

    if (password !== confirmPassword) {
      return Response.json({ error: 'كلمتا المرور غير متطابقتين' }, { status: 400 })
    }

    // التحقق من عدم تكرار الرقم القومي لحساب آخر
    const { data: existingByNid } = await supabaseAdmin
      .from('patients')
      .select('id, phone')
      .eq('national_id', parsedId.nationalId)
      .maybeSingle()

    if (existingByNid && existingByNid.phone !== phone) {
      return Response.json(
        { error: 'هذا الرقم القومي مسجل بالفعل لحساب آخر.' },
        { status: 409 }
      )
    }

    // التحقق مما إذا كان رقم الهاتف لديه حساب مفعّل بالفعل
    const { data: existingByPhone } = await supabaseAdmin
      .from('patients')
      .select('id, password_hash')
      .eq('phone', phone)
      .maybeSingle()

    if (existingByPhone?.password_hash) {
      return Response.json(
        { error: 'يوجد حساب مسجل بالفعل بهذا الرقم. يرجى تسجيل الدخول أو إعادة تعيين كلمة المرور.' },
        { status: 409 }
      )
    }

    const passwordHash = hashPassword(password)
    const payload = {
      phone,
      name,
      national_id: parsedId.nationalId,
      birth_date: parsedId.birthDate,
      age: parsedId.age,
      age_unit: 'years',
      marital_status: maritalStatus,
      password_hash: passwordHash,
      updated_at: new Date().toISOString(),
    }

    const { data: patient, error } = await supabaseAdmin
      .from('patients')
      .upsert(payload, { onConflict: 'phone' })
      .select('*')
      .single()

    if (error) {
      console.error('Patient register error:', error)
      return Response.json({ error: error.message || 'تعذر إنشاء الحساب' }, { status: 500 })
    }

    await createPatientSession(patient)

    return Response.json({
      success: true,
      message: 'تم إنشاء حسابك بنجاح!',
      patient: sanitizePatient(patient),
    })
  } catch (error) {
    console.error('Patient register API error:', error)
    return Response.json({ error: 'حدث خطأ أثناء إنشاء الحساب' }, { status: 500 })
  }
}
