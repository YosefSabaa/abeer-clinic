import { supabaseAdmin } from '@/lib/supabase-admin'
import { requireAdmin } from '@/lib/whatsapp-auth'
import { estimateMessagePricing } from '@/lib/whatsapp/pricing'
import { sendCustomWhatsAppTemplate } from '@/lib/whatsapp/send-template'

export const runtime = 'nodejs'

async function getMonthlyServiceMessageCount() {
  const startOfMonth = new Date()
  startOfMonth.setUTCDate(1)
  startOfMonth.setUTCHours(0, 0, 0, 0)

  const { count } = await supabaseAdmin
    .from('whatsapp_messages')
    .select('id', { count: 'exact', head: true })
    .eq('direction', 'outgoing')
    .eq('message_type', 'text')
    .gte('created_at', startOfMonth.toISOString())

  return count || 0
}

export async function POST(request) {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const conversationId = String(body.conversationId || '').trim()
    const mode = String(body.mode || (body.templateName ? 'template' : 'text')).trim()

    if (!conversationId) {
      return Response.json({ error: 'معرف المحادثة مطلوب' }, { status: 400 })
    }

    const { data: conversation, error: conversationError } = await supabaseAdmin
      .from('whatsapp_conversations')
      .select('*')
      .eq('id', conversationId)
      .single()

    if (conversationError || !conversation) {
      return Response.json({ error: 'المحادثة غير موجودة' }, { status: 404 })
    }

    const lastInbound = conversation.last_inbound_at
      ? new Date(conversation.last_inbound_at).getTime()
      : 0
    const within24Hours = lastInbound > 0 && Date.now() - lastInbound < 24 * 60 * 60 * 1000

    // الحالة 1: إرسال قالب معتمد (يعمل في جميع الأوقات: داخل وخارج الـ 24 ساعة أو لرقم جديد)
    if (mode === 'template') {
      const templateName = String(body.templateName || '').trim()
      if (!templateName) {
        return Response.json({ error: 'يرجى اختيار القالب المراد إرساله' }, { status: 400 })
      }

      const sent = await sendCustomWhatsAppTemplate({
        phone: conversation.phone,
        patientName: conversation.patient_name || conversation.phone,
        templateName,
        languageCode: String(body.languageCode || 'ar_EG'),
        parameterMode: body.parameterMode || 'named',
        parameters: Array.isArray(body.parameters) ? body.parameters : [],
        headerFormat: body.headerFormat || null,
        headerValue: String(body.headerValue || ''),
        buttonParams: Array.isArray(body.buttonParams) ? body.buttonParams : [],
        renderedPreview: String(body.renderedPreview || ''),
        templateCategory: String(body.templateCategory || 'UTILITY'),
      })

      return Response.json({
        success: true,
        messageId: sent.messageId,
        status: 'accepted',
        pricing: sent.pricing,
        message: 'تم إرسال القالب إلى WhatsApp بنجاح — بانتظار تأكيد التسليم.',
      })
    }

    // الحالة 2 و 3: إرسال رسالة نصية حرة أو وسائط (يتطلب نافذة 24 ساعة مفتوحة حسب قواعد Meta)
    if (!within24Hours) {
      return Response.json(
        {
          error:
            'انتهت نافذة الرد الحر (24 ساعة) أو لم يراسلنا المريض بعد. يمكنك الإرسال فورًا باختيار قالب معتمد من تبويب «قالب Meta».',
          code: 'TEMPLATE_REQUIRED',
        },
        { status: 409 }
      )
    }

    const version = process.env.WHATSAPP_API_VERSION || 'v26.0'
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
    const token = process.env.WHATSAPP_ACCESS_TOKEN

    if (!phoneNumberId || !token) {
      return Response.json(
        { error: 'إعدادات WhatsApp API غير مكتملة في متغيرات البيئة.' },
        { status: 500 }
      )
    }

    let metaPayload
    let messageType = 'text'
    let contentText = ''
    let mediaUrl = null

    if (mode === 'media') {
      mediaUrl = String(body.mediaUrl || '').trim()
      const mediaType = body.mediaType === 'document' ? 'document' : 'image'
      const caption = String(body.caption || '').trim()
      if (!mediaUrl || !/^https?:\/\//i.test(mediaUrl)) {
        return Response.json({ error: 'يرجى إدخال رابط HTTPS صالح للصورة أو الملف' }, { status: 400 })
      }
      messageType = mediaType
      contentText = caption ? `[${mediaType === 'document' ? 'ملف' : 'صورة'}] ${caption}` : `[${mediaType === 'document' ? 'ملف' : 'صورة'}]`
      metaPayload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: conversation.phone,
        type: mediaType,
        [mediaType]: {
          link: mediaUrl,
          ...(caption ? { caption } : {}),
        },
      }
    } else {
      const text = String(body.text || '').trim()
      if (!text || text.length > 4000) {
        return Response.json({ error: 'نص الرسالة غير صالح' }, { status: 400 })
      }
      contentText = text
      metaPayload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: conversation.phone,
        type: 'text',
        text: {
          preview_url: true,
          body: text,
        },
      }
    }

    const response = await fetch(
      `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(metaPayload),
      }
    )

    const result = await response.json()

    if (!response.ok) {
      console.error('WhatsApp send error:', result)
      return Response.json(
        {
          success: false,
          error: result.error?.message || 'فشل إرسال الرسالة',
          errorCode: result.error?.code || null,
          errorDetails: result.error?.error_data?.details || null,
        },
        { status: 502 }
      )
    }

    const waMessageId = result.messages?.[0]?.id
    if (!waMessageId) {
      return Response.json(
        {
          success: false,
          error: 'استجاب WhatsApp دون إرجاع رقم الرسالة.',
        },
        { status: 502 }
      )
    }

    const monthlyCount = await getMonthlyServiceMessageCount()
    const pricing = estimateMessagePricing({
      isTemplate: false,
      within24Hours: true,
      monthlyServiceCount: monthlyCount,
      phone: conversation.phone,
    })

    const now = new Date().toISOString()
    const insertRow = {
      conversation_id: conversationId,
      wa_message_id: waMessageId,
      direction: 'outgoing',
      message_type: messageType,
      content: contentText,
      status: 'accepted',
      status_at: now,
      pricing_category: pricing.category,
      is_free: pricing.isFree,
      estimated_cost_usd: pricing.costUsd,
      media_url: mediaUrl,
    }

    let { error: insertError } = await supabaseAdmin.from('whatsapp_messages').insert(insertRow)
    if (insertError && /pricing_category|estimated_cost_usd|media_url|is_free/i.test(insertError.message || '')) {
      const {
        pricing_category: _1,
        is_free: _2,
        estimated_cost_usd: _3,
        media_url: _4,
        ...basicRow
      } = insertRow
      const retry = await supabaseAdmin.from('whatsapp_messages').insert(basicRow)
      insertError = retry.error
    }

    if (insertError) {
      console.error('Outgoing message save error:', insertError)
      return Response.json(
        {
          success: false,
          error: 'قبل WhatsApp الطلب، لكن تعذر حفظ الرسالة في قاعدة البيانات.',
          messageId: waMessageId,
        },
        { status: 500 }
      )
    }

    await supabaseAdmin
      .from('whatsapp_conversations')
      .update({
        last_message: contentText,
        last_message_at: now,
        updated_at: now,
      })
      .eq('id', conversationId)

    return Response.json({
      success: true,
      messageId: waMessageId,
      status: 'accepted',
      pricing,
      message: 'تم إرسال الرسالة إلى WhatsApp — ننتظر تأكيد التسليم.',
    })
  } catch (error) {
    console.error('Send message error:', error)
    return Response.json(
      { success: false, error: error.message || 'حدث خطأ أثناء إرسال الرسالة' },
      { status: 500 }
    )
  }
}
