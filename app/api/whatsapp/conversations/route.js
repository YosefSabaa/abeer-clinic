import { supabaseAdmin } from '@/lib/supabase-admin'
import { requireAdmin } from '@/lib/whatsapp-auth'
import { FREE_MONTHLY_SERVICE_LIMIT } from '@/lib/whatsapp/pricing'

export const runtime = 'nodejs'

function normalizeWhatsAppPhone(raw) {
  let phone = String(raw || '').replace(/\D/g, '')
  if (phone.startsWith('0020')) phone = phone.slice(2)
  else if (phone.startsWith('0')) phone = '20' + phone.slice(1)
  else if (phone.startsWith('1') && phone.length === 10) phone = '20' + phone
  return phone
}

function toEgyptianLocalPhone(waPhone) {
  if (waPhone.startsWith('20') && waPhone.length === 12) {
    return '0' + waPhone.slice(2)
  }
  return waPhone
}

export async function GET(request) {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const conversationId = searchParams.get('conversation_id')

  if (conversationId) {
    const { data, error } = await supabaseAdmin
      .from('whatsapp_messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(250)

    if (error) {
      console.error('Load messages error:', error)
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({ messages: data || [] })
  }

  const startOfMonth = new Date()
  startOfMonth.setUTCDate(1)
  startOfMonth.setUTCHours(0, 0, 0, 0)

  const [convRes, serviceCountRes] = await Promise.all([
    supabaseAdmin
      .from('whatsapp_conversations')
      .select('*')
      .order('last_message_at', { ascending: false })
      .limit(150),
    supabaseAdmin
      .from('whatsapp_messages')
      .select('id', { count: 'exact', head: true })
      .eq('direction', 'outgoing')
      .eq('message_type', 'text')
      .gte('created_at', startOfMonth.toISOString()),
  ])

  if (convRes.error) {
    console.error('Load conversations error:', convRes.error)
    return Response.json({ error: convRes.error.message }, { status: 500 })
  }

  return Response.json({
    conversations: convRes.data || [],
    monthlyServiceCount: serviceCountRes.count || 0,
    monthlyFreeLimit: FREE_MONTHLY_SERVICE_LIMIT,
  })
}

// إنشاء أو فتح محادثة مع أي رقم (حتى لو لم يكن له رسائل سابقة)
export async function POST(request) {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const waPhone = normalizeWhatsAppPhone(body.phone)
    let patientName = String(body.patientName || '').trim() || null

    if (!waPhone || waPhone.length < 10 || waPhone.length > 15) {
      return Response.json({ error: 'رقم الهاتف غير صالح' }, { status: 400 })
    }

    if (!patientName) {
      const localPhone = toEgyptianLocalPhone(waPhone)
      const { data: patient } = await supabaseAdmin
        .from('patients')
        .select('name')
        .eq('phone', localPhone)
        .maybeSingle()
      if (patient?.name) patientName = patient.name
    }

    const { data: existing } = await supabaseAdmin
      .from('whatsapp_conversations')
      .select('*')
      .eq('phone', waPhone)
      .maybeSingle()

    if (existing) {
      if (patientName && !existing.patient_name) {
        const { data: updated } = await supabaseAdmin
          .from('whatsapp_conversations')
          .update({ patient_name: patientName, updated_at: new Date().toISOString() })
          .eq('id', existing.id)
          .select('*')
          .single()
        return Response.json({ conversation: updated || existing, created: false })
      }
      return Response.json({ conversation: existing, created: false })
    }

    const now = new Date().toISOString()
    const { data: created, error } = await supabaseAdmin
      .from('whatsapp_conversations')
      .insert({
        phone: waPhone,
        patient_name: patientName,
        last_message: '',
        last_message_at: now,
        unread_count: 0,
        updated_at: now,
      })
      .select('*')
      .single()

    if (error) throw error
    return Response.json({ conversation: created, created: true })
  } catch (error) {
    console.error('Open conversation error:', error)
    return Response.json({ error: error.message || 'تعذر فتح المحادثة' }, { status: 500 })
  }
}
