import { createHmac, timingSafeEqual } from 'node:crypto'
import { supabaseAdmin } from '@/lib/supabase-admin'
import {
  META_EGYPT_RATES_USD,
  normalizePricingCategory,
  shouldUpdateStatus,
} from '@/lib/whatsapp/pricing'

export const runtime = 'nodejs'

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''))
  const y = Buffer.from(String(b || ''))
  if (x.length !== y.length) return false
  return timingSafeEqual(x, y)
}

async function logWebhookEvent(eventType, httpStatus, messagesCount = 0, statusesCount = 0, details = null) {
  try {
    await supabaseAdmin.from('whatsapp_webhook_logs').insert({
      event_type: eventType,
      http_status: httpStatus,
      messages_count: messagesCount,
      statuses_count: statusesCount,
      details: details ? String(details).slice(0, 500) : null,
    })
  } catch {
    // ignore if table not created yet
  }
}

function getMediaId(message) {
  switch (message.type) {
    case 'audio':
      return message.audio?.id || null
    case 'sticker':
      return message.sticker?.id || null
    case 'image':
      return message.image?.id || null
    case 'video':
      return message.video?.id || null
    case 'document':
      return message.document?.id || null
    default:
      return null
  }
}

function getMessageContent(message) {
  switch (message.type) {
    case 'text':
      return message.text?.body || ''
    case 'image':
      return message.image?.caption ? `[صورة] ${message.image.caption}` : '[صورة]'
    case 'audio':
      return '[رسالة صوتية]'
    case 'video':
      return message.video?.caption ? `[فيديو] ${message.video.caption}` : '[فيديو]'
    case 'document':
      return `[ملف] ${message.document?.filename || ''}`.trim()
    case 'location':
      return '[موقع جغرافي]'
    case 'sticker':
      return '[ملصق]'
    case 'interactive':
      return (
        message.interactive?.button_reply?.title ||
        message.interactive?.list_reply?.title ||
        '[رسالة تفاعلية]'
      )
    case 'button':
      return message.button?.text || '[زر]'
    default:
      return '[رسالة غير نصية]'
  }
}

// التحقق من Webhook عند ربطه مع Meta
export async function GET(request) {
  const url = new URL(request.url)

  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge')

  const expected = process.env.WHATSAPP_VERIFY_TOKEN

  if (
    mode === 'subscribe' &&
    expected &&
    token &&
    challenge !== null &&
    safeEqual(token, expected)
  ) {
    await logWebhookEvent('verify_ok', 200, 0, 0, 'Meta webhook verified')
    return new Response(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    })
  }

  await logWebhookEvent('verify_failed', 403, 0, 0, `Token mismatch or missing WHATSAPP_VERIFY_TOKEN`)
  return new Response('Verification failed', { status: 403 })
}

export async function POST(request) {
  try {
    const appSecret = process.env.WHATSAPP_APP_SECRET

    if (!appSecret) {
      await logWebhookEvent('missing_app_secret', 500, 0, 0, 'WHATSAPP_APP_SECRET is not set on server')
      return Response.json({ error: 'Webhook is not configured (missing WHATSAPP_APP_SECRET)' }, { status: 500 })
    }

    const rawBody = await request.text()
    const signature = request.headers.get('x-hub-signature-256')

    if (!signature?.startsWith('sha256=')) {
      await logWebhookEvent('invalid_signature_header', 401, 0, 0, 'Missing x-hub-signature-256 header')
      return Response.json({ error: 'Invalid signature' }, { status: 401 })
    }

    const expectedSignature =
      'sha256=' + createHmac('sha256', appSecret).update(rawBody).digest('hex')

    if (!safeEqual(signature, expectedSignature)) {
      await logWebhookEvent(
        'signature_mismatch',
        401,
        0,
        0,
        'WHATSAPP_APP_SECRET on server does not match Meta App Secret'
      )
      return Response.json({ error: 'Signature verification failed' }, { status: 401 })
    }

    const payload = JSON.parse(rawBody)
    let totalMessages = 0
    let totalStatuses = 0

    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        if (change.field !== 'messages') continue

        const value = change.value || {}

        // 1. تحديث حالات الرسائل الصادرة + بيانات التسعير الفعلية من Meta
        for (const status of value.statuses || []) {
          totalStatuses += 1
          if (!status?.id || !status?.status) continue

          const firstError = status.errors?.[0] || null
          const statusAt = status.timestamp
            ? new Date(Number(status.timestamp) * 1000).toISOString()
            : new Date().toISOString()

          const { data: existingMsg } = await supabaseAdmin
            .from('whatsapp_messages')
            .select('id, status, pricing_category')
            .eq('wa_message_id', status.id)
            .maybeSingle()

          if (existingMsg && !shouldUpdateStatus(existingMsg.status, status.status)) {
            continue
          }

          const updateData = {
            status: status.status,
            status_at: statusAt,
            error_code: firstError?.code ? String(firstError.code) : null,
            error_title: firstError?.title || null,
            error_message: firstError?.message || null,
            error_details: firstError?.error_data?.details || null,
            raw_status: status,
          }

          if (status.pricing) {
            const cat = normalizePricingCategory(
              status.pricing.category || existingMsg?.pricing_category,
              status.pricing.category !== 'service'
            )
            const billable = Boolean(status.pricing.billable)
            updateData.pricing_category = cat
            updateData.billable = billable
            updateData.pricing_model = status.pricing.pricing_model || null
            updateData.is_free = status.status === 'failed' ? true : !billable
            if (status.status === 'failed' || !billable) {
              updateData.estimated_cost_usd = 0
            } else if (META_EGYPT_RATES_USD[cat] !== undefined) {
              updateData.estimated_cost_usd = META_EGYPT_RATES_USD[cat]
            }
          } else if (status.status === 'failed') {
            updateData.is_free = true
            updateData.estimated_cost_usd = 0
          }

          let { error } = await supabaseAdmin
            .from('whatsapp_messages')
            .update(updateData)
            .eq('wa_message_id', status.id)

          if (error) {
            const fallback = await supabaseAdmin
              .from('whatsapp_messages')
              .update({
                status: status.status,
                status_at: statusAt,
              })
              .eq('wa_message_id', status.id)
            if (fallback.error) {
              console.error('WhatsApp fallback status update error:', {
                messageId: status.id,
                error: fallback.error,
              })
            }
          }
        }

        // 2. استقبال الرسائل الجديدة الواردة من المرضى
        for (const message of value.messages || []) {
          totalMessages += 1
          const phone = message.from
          if (!phone) continue

          const content = getMessageContent(message)
          const contact = (value.contacts || []).find((item) => item.wa_id === phone)
          const patientName = contact?.profile?.name || null
          const now = new Date().toISOString()

          const { data: existingConv } = await supabaseAdmin
            .from('whatsapp_conversations')
            .select('id, patient_name')
            .eq('phone', phone)
            .maybeSingle()

          const { data: conversation, error: conversationError } = await supabaseAdmin
            .from('whatsapp_conversations')
            .upsert(
              {
                phone,
                patient_name: existingConv?.patient_name || patientName,
                last_message: content,
                last_message_at: now,
                last_inbound_at: now,
                updated_at: now,
              },
              { onConflict: 'phone' }
            )
            .select('id')
            .single()

          if (conversationError || !conversation) {
            console.error('Conversation save error:', conversationError)
            continue
          }

          const mediaId = getMediaId(message)
          const mediaUrl = mediaId ? `/api/whatsapp/media/${mediaId}` : null

          const { error: messageError } = await supabaseAdmin.from('whatsapp_messages').insert({
            conversation_id: conversation.id,
            wa_message_id: message.id,
            direction: 'incoming',
            message_type: message.type || 'unknown',
            content,
            media_url: mediaUrl,
            status: 'received',
            status_at: now,
            pricing_category: 'service',
            is_free: true,
            estimated_cost_usd: 0,
          })

          if (messageError?.code === '23505') {
            continue
          }

          if (messageError) {
            console.error('Message save error:', messageError)
            continue
          }

          await supabaseAdmin.rpc('increment_whatsapp_unread', {
            p_conversation_id: conversation.id,
          })
        }
      }
    }

    await logWebhookEvent(
      'webhook_processed',
      200,
      totalMessages,
      totalStatuses,
      `Processed ${totalMessages} inbound, ${totalStatuses} status updates`
    )
    return Response.json({ received: true })
  } catch (error) {
    console.error('WhatsApp webhook error:', error)
    await logWebhookEvent('webhook_exception', 500, 0, 0, error.message)
    return Response.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
