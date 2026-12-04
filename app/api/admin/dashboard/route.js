import { supabaseAdmin } from '@/lib/supabase-admin'
import { loadClinicSettingsFromDB } from '@/lib/clinic-settings-server'
import { requireAdmin } from '@/lib/whatsapp-auth'
import { parseEgyptianNationalId } from '@/lib/egypt-national-id'
import { normalizeEgyptianPhone, sanitizePatient } from '@/lib/patient-auth'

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

export async function GET() {
  if (!(await requireAdmin())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const [patientsRes, appointmentsRes, recordsRes] = await Promise.all([
      supabaseAdmin.from('patients').select('*').order('created_at', { ascending: false }),
      supabaseAdmin
        .from('appointments')
        .select('*')
        .order('appointment_date', { ascending: false })
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('medical_records')
        .select('*')
        .order('visit_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ])

    if (patientsRes.error) throw patientsRes.error
    if (appointmentsRes.error) throw appointmentsRes.error
    if (recordsRes.error) throw recordsRes.error

    const safePatients = (patientsRes.data || []).map((p) => {
      const clean = sanitizePatient(p)
      clean.phone = normalizeEgyptianPhone(clean.phone)
      if (clean.national_id) {
        const parsed = parseEgyptianNationalId(clean.national_id)
        if (parsed.valid) {
          clean.age = parsed.age
          clean.birth_date = clean.birth_date || parsed.birthDate
        }
      }
      return clean
    })

    const normalizedAppointments = (appointmentsRes.data || [])
      .map((a) => ({
        ...a,
        appointment_date: String(a.appointment_date || '').slice(0, 10),
        patient_phone: normalizeEgyptianPhone(a.patient_phone),
      }))
      .sort((a, b) => {
        const d = b.appointment_date.localeCompare(a.appointment_date)
        if (d !== 0) return d
        return (Number(a.queue_number) || 999) - (Number(b.queue_number) || 999)
      })

    const normalizedRecords = (recordsRes.data || []).map((r) => ({
      ...r,
      visit_date: String(r.visit_date || '').slice(0, 10),
      patient_phone: normalizeEgyptianPhone(r.patient_phone),
    }))

    return Response.json({
      patients: safePatients,
      appointments: normalizedAppointments,
      medicalRecords: normalizedRecords,
    })
  } catch (error) {
    console.error('Admin dashboard GET error:', error)
    return Response.json({ error: error.message || 'فشل تحميل البيانات' }, { status: 500 })
  }
}

export async function POST(request) {
  if (!(await requireAdmin())) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const action = body.action

    if (action === 'upsert_patient') {
      if (!(await requireAdmin('managePatients'))) {
        return Response.json({ error: 'ليس لديك صلاحية إدارة المرضى' }, { status: 403 })
      }
      const p = body.payload || {}
      const cleanPhone = normalizeEgyptianPhone(p.phone)
      if (!cleanPhone || !p.name?.trim()) {
        return Response.json({ error: 'الاسم ورقم الهاتف مطلوبان' }, { status: 400 })
      }

      let resolvedAge = p.age ? parseInt(p.age, 10) : null
      let resolvedBirthDate = p.birth_date || null
      let resolvedNationalId = p.national_id ? String(p.national_id).trim() : null

      if (resolvedNationalId) {
        const parsed = parseEgyptianNationalId(resolvedNationalId)
        if (!parsed.valid) {
          return Response.json({ error: parsed.error }, { status: 400 })
        }
        resolvedNationalId = parsed.nationalId
        resolvedAge = parsed.age
        resolvedBirthDate = parsed.birthDate
      }

      const upsertPayload = {
        phone: cleanPhone,
        name: p.name.trim(),
        age: resolvedAge,
        age_unit: 'years',
        marital_status: p.marital_status || null,
        chronic_notes: p.chronic_notes || null,
        updated_at: new Date().toISOString(),
      }
      if (resolvedNationalId) {
        upsertPayload.national_id = resolvedNationalId
        upsertPayload.birth_date = resolvedBirthDate
      }

      const { data, error } = await supabaseAdmin
        .from('patients')
        .upsert(upsertPayload, { onConflict: 'phone' })
        .select('*')
        .single()

      if (error) throw error
      return Response.json({ success: true, data: sanitizePatient(data) })
    }

    if (action === 'update_appointment_status') {
      if (!(await requireAdmin('manageCalendar')) && !(await requireAdmin('viewToday'))) {
        return Response.json({ error: 'ليس لديك صلاحية تعديل الحجوزات' }, { status: 403 })
      }
      const { id, status } = body.payload || {}
      if (!id || !status) {
        return Response.json({ error: 'بيانات غير مكتملة' }, { status: 400 })
      }

      const updateFields = { status }
      if (status === 'completed') {
        updateFields.completed_at = new Date().toISOString()
      }

      let { error } = await supabaseAdmin
        .from('appointments')
        .update(updateFields)
        .eq('id', id)

      // في حال عدم تشغيل الترحيل بعد وعدم وجود عمود completed_at
      if (error && /completed_at/i.test(error.message || '')) {
        const retry = await supabaseAdmin
          .from('appointments')
          .update({ status })
          .eq('id', id)
        error = retry.error
      }

      if (error) throw error
      return Response.json({ success: true })
    }

    if (action === 'create_manual_appointment') {
      if (!(await requireAdmin('manageCalendar')) && !(await requireAdmin('viewToday'))) {
        return Response.json({ error: 'ليس لديك صلاحية إضافة حجز' }, { status: 403 })
      }
      const p = body.payload || {}
      const cleanPhone = normalizeEgyptianPhone(p.phone)
      if (!p.name?.trim() || !cleanPhone || !p.date) {
        return Response.json({ error: 'يرجى استكمال الاسم والهاتف والتاريخ' }, { status: 400 })
      }

      const { settings } = await loadClinicSettingsFromDB()
      const maxDaily = Math.max(1, Number(settings.booking_rules?.max_daily_bookings) || 20)
      const avgMinutes = Math.max(5, Number(settings.booking_rules?.avg_minutes_per_patient) || 15)

      const { data: existingRows } = await supabaseAdmin
        .from('appointments')
        .select('id, queue_number')
        .eq('appointment_date', p.date)
        .neq('status', 'cancelled')

      const activeRows = existingRows || []
      if (activeRows.length >= maxDaily) {
        return Response.json(
          { error: `اكتمل الحد الأقصى لحجوزات هذا اليوم (${maxDaily} حجز).` },
          { status: 400 }
        )
      }

      const maxQ = activeRows.reduce((m, r, i) => Math.max(m, Number(r.queue_number) || i + 1), 0)
      const queueNumber = Math.max(activeRows.length, maxQ) + 1
      const [y, mo, d] = p.date.split('-').map(Number)
      const dayRule = (settings.working_hours || []).find(
        (w) => w.dayIndex === new Date(y, mo - 1, d).getDay()
      )
      const estTime =
        p.time || minutesToHHMM(timeToMinutes(dayRule?.start || '19:00') + activeRows.length * avgMinutes)
      const bookingCode = `CL-${p.date.replace(/-/g, '')}-${String(queueNumber).padStart(3, '0')}`

      const { data: patient } = await supabaseAdmin
        .from('patients')
        .upsert(
          {
            phone: cleanPhone,
            name: p.name.trim(),
            age: p.age ? parseInt(p.age, 10) : null,
            marital_status: p.marital_status || null,
          },
          { onConflict: 'phone' }
        )
        .select('id')
        .single()

      const { data, error } = await supabaseAdmin
        .from('appointments')
        .insert({
          patient_id: patient?.id || null,
          patient_name: p.name.trim(),
          patient_phone: cleanPhone,
          appointment_date: p.date,
          appointment_time: estTime,
          status: p.status || 'confirmed',
          slot_type: p.visitType || 'كشف',
          queue_number: queueNumber,
          booking_code: bookingCode,
          custom_answers: p.customAnswers || {},
        })
        .select()
        .single()

      if (error) throw error
      return Response.json({ success: true, data })
    }

    if (action === 'add_medical_record') {
      if (!(await requireAdmin('viewMedicalRecords'))) {
        return Response.json({ error: 'ليس لديك صلاحية إضافة سجل طبي' }, { status: 403 })
      }
      const r = body.payload || {}
      const cleanPhone = normalizeEgyptianPhone(r.patient_phone)
      if (!cleanPhone || !r.diagnosis?.trim()) {
        return Response.json({ error: 'رقم الهاتف والتشخيص مطلوبان' }, { status: 400 })
      }

      const { data: existingPatient } = await supabaseAdmin
        .from('patients')
        .select('id, name')
        .eq('phone', cleanPhone)
        .maybeSingle()

      let patientId = existingPatient?.id || null
      const resolvedName = (r.patient_name || existingPatient?.name || '').trim() || null

      if (!patientId && resolvedName) {
        const { data: createdPatient } = await supabaseAdmin
          .from('patients')
          .upsert({ phone: cleanPhone, name: resolvedName }, { onConflict: 'phone' })
          .select('id')
          .single()
        patientId = createdPatient?.id || null
      }

      const recordPayload = {
        patient_id: patientId,
        patient_phone: cleanPhone,
        patient_name: resolvedName,
        visit_date: String(r.visit_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        symptoms: r.symptoms?.trim() || null,
        diagnosis: r.diagnosis.trim(),
        prescription: r.prescription?.trim() || null,
        notes: r.notes?.trim() || null,
        next_visit: r.next_visit || null,
      }

      let { data, error } = await supabaseAdmin
        .from('medical_records')
        .insert(recordPayload)
        .select('*')
        .single()

      if (error && /patient_id/i.test(error.message || '')) {
        const { patient_id: _omit, ...fallbackPayload } = recordPayload
        const retry = await supabaseAdmin
          .from('medical_records')
          .insert(fallbackPayload)
          .select('*')
          .single()
        data = retry.data
        error = retry.error
      }

      if (error) {
        console.error('Insert medical_record error:', error)
        return Response.json(
          {
            error: `تعذر حفظ الكشف في قاعدة البيانات: ${error.message}.`,
          },
          { status: 500 }
        )
      }

      return Response.json({
        success: true,
        data: {
          ...data,
          visit_date: String(data.visit_date || '').slice(0, 10),
          patient_phone: normalizeEgyptianPhone(data.patient_phone),
        },
      })
    }

    if (action === 'delete_medical_record') {
      if (!(await requireAdmin('viewMedicalRecords'))) {
        return Response.json({ error: 'ليس لديك صلاحية حذف سجل طبي' }, { status: 403 })
      }
      const { id } = body.payload || {}
      if (!id) return Response.json({ error: 'المعرف مطلوب' }, { status: 400 })
      const { error } = await supabaseAdmin.from('medical_records').delete().eq('id', id)
      if (error) throw error
      return Response.json({ success: true })
    }

    return Response.json({ error: 'إجراء غير معروف' }, { status: 400 })
  } catch (error) {
    console.error('Admin dashboard POST error:', error)
    return Response.json({ error: error.message || 'حدث خطأ أثناء تنفيذ العملية' }, { status: 500 })
  }
}
