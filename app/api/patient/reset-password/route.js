import { supabaseAdmin } from '@/lib/supabase-admin'
import { cleanDigitsOnly, parseEgyptianNationalId } from '@/lib/egypt-national-id'
import {
  normalizeEgyptianPhone,
  isValidNumericPassword,
  hashPassword,
} from '@/lib/patient-auth'

export const runtime = 'nodejs'

export async function POST(request) {
  try {
    const body = await request.json()
    const phone = normalizeEgyptianPhone(body.phone)
    const parsedId = parseEgyptianNationalId(body.nationalId)
    const newPassword = cleanDigitsOnly(body.newPassword)
    const confirmPassword = cleanDigitsOnly(body.confirmPassword ?? body.newPassword)

    if (!/^01\d{9}$/.test(phone)) {
      return Response.json({ error: 'يرجى إدخال رقم هاتف مصري صحيح' }, { status: 400 })
    }

    if (!parsedId.valid) {
      return Response.json({ error: parsedId.error }, { status: 400 })
    }

    if (!isValidNumericPassword(newPassword)) {
      return Response.json(
        { error: 'كلمة المرور الجديدة يجب أن تتكون من أرقام فقط (من 4 إلى 12 رقمًا)' },
        { status: 400 }
      )
    }

    if (newPassword !== confirmPassword) {
      return Response.json({ error: 'كلمتا المرور غير متطابقتين' }, { status: 400 })
    }

    const { data: patient, error } = await supabaseAdmin
      .from('patients')
      .select('id, phone, national_id')
      .eq('phone', phone)
      .eq('national_id', parsedId.nationalId)
      .maybeSingle()

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    if (!patient) {
      return Response.json(
        { error: 'رقم الهاتف والرقم القومي غير متطابقين مع أي حساب مسجل.' },
        { status: 400 }
      )
    }

    const { error: updateErr } = await supabaseAdmin
      .from('patients')
      .update({
        password_hash: hashPassword(newPassword),
        age: parsedId.age,
        birth_date: parsedId.birthDate,
        updated_at: new Date().toISOString(),
      })
      .eq('id', patient.id)

    if (updateErr) {
      return Response.json({ error: updateErr.message }, { status: 500 })
    }

    return Response.json({
      success: true,
      message: 'تم إعادة تعيين كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
    })
  } catch (error) {
    console.error('Patient reset-password error:', error)
    return Response.json({ error: 'حدث خطأ أثناء إعادة تعيين كلمة المرور' }, { status: 500 })
  }
}
