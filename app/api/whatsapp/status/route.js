import { supabaseAdmin } from '@/lib/supabase-admin'
import { requireAdmin } from '@/lib/whatsapp-auth'
import { FREE_MONTHLY_SERVICE_LIMIT, USD_TO_EGP_APPROX } from '@/lib/whatsapp/pricing'

export const runtime = 'nodejs'

export async function GET() {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const version = process.env.WHATSAPP_API_VERSION || 'v26.0'
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const hasVerifyToken = Boolean(process.env.WHATSAPP_VERIFY_TOKEN)
  const hasAppSecret = Boolean(process.env.WHATSAPP_APP_SECRET)

  let metaPhone = null
  let metaError = null
  let wabaSubscribed = null
  let subscribedApps = []

  if (token && phoneNumberId) {
    try {
      const res = await fetch(
        `https://graph.facebook.com/${version}/${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,messaging_limit_tier,status`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }
      )
      const data = await res.json()
      if (res.ok) {
        metaPhone = data
      } else {
        metaError = data?.error?.message || 'تعذر الاتصال برقم WhatsApp في Meta'
      }
    } catch (err) {
      metaError = err.message
    }
  } else {
    metaError = 'متغيرات WHATSAPP_ACCESS_TOKEN أو WHATSAPP_PHONE_NUMBER_ID غير مضبوطة'
  }

  if (token && wabaId) {
    try {
      const subRes = await fetch(
        `https://graph.facebook.com/${version}/${wabaId}/subscribed_apps`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }
      )
      const subData = await subRes.json()
      if (subRes.ok && Array.isArray(subData?.data)) {
        subscribedApps = subData.data
        wabaSubscribed = subData.data.length > 0
      }
    } catch {
      // ignore
    }
  }

  const startOfMonth = new Date()
  startOfMonth.setUTCDate(1)
  startOfMonth.setUTCHours(0, 0, 0, 0)

  const [{ data: monthMessages }, { data: webhookLogs }] = await Promise.all([
    supabaseAdmin
      .from('whatsapp_messages')
      .select('message_type, status, is_free, estimated_cost_usd, pricing_category')
      .eq('direction', 'outgoing')
      .gte('created_at', startOfMonth.toISOString()),
    supabaseAdmin
      .from('whatsapp_webhook_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(8),
  ])

  const list = monthMessages || []
  const serviceReplies = list.filter((m) => m.message_type === 'text').length
  const totalEstimatedUsd = list.reduce((sum, m) => {
    if (m.status === 'failed' || m.is_free) return sum
    return sum + (Number(m.estimated_cost_usd) || 0)
  }, 0)

  return Response.json({
    connected: Boolean(metaPhone),
    apiVersion: version,
    wabaId: wabaId || null,
    phoneNumberId: phoneNumberId || null,
    hasVerifyToken,
    hasAppSecret,
    webhookConfigured: hasVerifyToken && hasAppSecret,
    wabaSubscribed,
    subscribedApps,
    recentWebhookLogs: webhookLogs || [],
    metaPhone,
    metaError,
    monthlyStats: {
      totalOutgoing: list.length,
      serviceReplies,
      freeServiceRemaining: Math.max(0, FREE_MONTHLY_SERVICE_LIMIT - serviceReplies),
      freeServiceLimit: FREE_MONTHLY_SERVICE_LIMIT,
      estimatedCostUsd: Number(totalEstimatedUsd.toFixed(4)),
      estimatedCostEgp: Number((totalEstimatedUsd * USD_TO_EGP_APPROX).toFixed(2)),
    },
  })
}

// تفعيل اشتراك التطبيق في WABA لاستقبال الويب هوك (الرسائل الواردة وحالات التسليم)
export async function POST() {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const version = process.env.WHATSAPP_API_VERSION || 'v26.0'
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
  const token = process.env.WHATSAPP_ACCESS_TOKEN

  if (!token || !wabaId) {
    return Response.json(
      { error: 'متغيرات WHATSAPP_ACCESS_TOKEN أو WHATSAPP_BUSINESS_ACCOUNT_ID غير مكتملة' },
      { status: 500 }
    )
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${version}/${wabaId}/subscribed_apps`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    )
    const data = await res.json()
    if (!res.ok) {
      return Response.json(
        { error: data?.error?.message || 'تعذر تفعيل اشتراك التطبيق في WABA' },
        { status: 400 }
      )
    }
    return Response.json({
      success: true,
      message: 'تم تفعيل اشتراك التطبيق في حساب واتساب بنجاح! ستصل حالات الرسائل والردود الواردة الآن.',
      data,
    })
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 })
  }
}
