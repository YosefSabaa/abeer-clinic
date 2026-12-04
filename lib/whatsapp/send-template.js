import { format } from 'date-fns'
import { ar } from 'date-fns/locale'
import { DOCTOR } from '@/lib/constants'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { estimateMessagePricing } from '@/lib/whatsapp/pricing'

export function normalizeWhatsAppPhone(raw) {
  let phone = String(raw || '').replace(/\D/g, '')

  if (phone.startsWith('0020')) {
    phone = phone.slice(2)
  } else if (phone.startsWith('0')) {
    phone = '20' + phone.slice(1)
  } else if (phone.startsWith('1') && phone.length === 10) {
    phone = '20' + phone
  }

  if (!/^\d{10,15}$/.test(phone)) {
    throw new Error('رقم الهاتف غير صالح للإرسال عبر WhatsApp')
  }

  return phone
}

export function sanitizeParam(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function formatArabicDate(dateStr) {
  try {
    const [y, m, d] = String(dateStr).split('-').map(Number)
    const dateObj = new Date(y, m - 1, d)
    if (Number.isNaN(dateObj.getTime())) return dateStr
    return format(dateObj, 'EEEE، d MMMM yyyy', { locale: ar })
  } catch {
    return dateStr
  }
}

export function formatArabicTime(timeStr) {
  const match = String(timeStr || '').match(/^(\d{1,2}):(\d{2})/)
  if (!match) return timeStr

  let hours = Number(match[1])
  const minutes = match[2]
  const period = hours >= 12 ? 'م' : 'ص'
  hours = hours % 12 || 12

  return `${String(hours).padStart(2, '0')}:${minutes} ${period}`
}

export function extractButtonParamValue(rawValue) {
  let val = String(rawValue ?? '').trim()
  if (!val) return ''

  if (/^\{[^}]+\}$/.test(val) && !/^\{\{\s*\d+\s*\}\}$/.test(val)) {
    return val
  }

  val = val.replace(/\{\{\s*\d+\s*\}\}/g, '').trim()

  const ticketMatch = val.match(/\/ticket\/([^\/\s?#]+)/)
  if (ticketMatch) return ticketMatch[1].trim()

  const feedbackMatch = val.match(/\/feedback\/([^\/\s?#]+)/)
  if (feedbackMatch) return feedbackMatch[1].trim()

  try {
    if (/^https?:\/\//i.test(val)) {
      const url = new URL(val)
      const parts = url.pathname.split('/').filter(Boolean)
      const last = parts[parts.length - 1] || ''
      if (/\{\{/.test(last)) return ''
      return last || ''
    }
  } catch {
    // ignore
  }

  val = val.replace(/\{\{[^}]*\}\}/g, '').trim()
  return val
}

function buildRenderedConfirmationMessage({
  customerName,
  doctorName,
  appointmentDate,
  appointmentTime,
  visitType,
  consultationPrice,
  clinicAddress,
}) {
  return [
    `مرحبًا ${customerName}،`,
    '',
    `تم تأكيد حجز موعدك بنجاح لدى ${doctorName}.`,
    '',
    'تفاصيل الحجز:',
    '',
    `📅 التاريخ: ${appointmentDate}`,
    `🕒 الوقت: ${appointmentTime}`,
    `🩺 نوع الزيارة: ${visitType}`,
    `💰 سعر الكشف: ${consultationPrice}`,
    '',
    '📍 عنوان العيادة:',
    `${clinicAddress}`,
    '',
    'يرجى الحضور في الموعد المحدد.',
    '',
    'شكرًا لثقتكم بنا.',
    doctorName,
  ].join('\n')
}

export async function saveTemplateMessageToInbox({
  phone,
  patientName,
  waMessageId,
  content,
  templateName = null,
  templateCategory = 'UTILITY',
}) {
  const now = new Date().toISOString()

  const { data: conversation, error: convError } = await supabaseAdmin
    .from('whatsapp_conversations')
    .upsert(
      {
        phone,
        patient_name: patientName,
        last_message: content,
        last_message_at: now,
        updated_at: now,
      },
      { onConflict: 'phone' }
    )
    .select('id, last_inbound_at')
    .single()

  if (convError || !conversation) {
    console.error('Failed to upsert WhatsApp conversation:', convError)
    return null
  }

  const lastInbound = conversation.last_inbound_at
    ? new Date(conversation.last_inbound_at).getTime()
    : 0
  const within24Hours = lastInbound > 0 && Date.now() - lastInbound < 24 * 60 * 60 * 1000

  const pricing = estimateMessagePricing({
    isTemplate: true,
    templateCategory,
    within24Hours,
    phone,
  })

  const fullRow = {
    conversation_id: conversation.id,
    wa_message_id: waMessageId,
    direction: 'outgoing',
    message_type: 'template',
    content,
    status: 'accepted',
    status_at: now,
    pricing_category: pricing.category,
    is_free: pricing.isFree,
    estimated_cost_usd: pricing.costUsd,
    template_name: templateName,
  }

  let { error: msgError } = await supabaseAdmin.from('whatsapp_messages').insert(fullRow)
  if (msgError && /pricing_category|estimated_cost_usd|template_name|is_free/i.test(msgError.message || '')) {
    const {
      pricing_category: _1,
      is_free: _2,
      estimated_cost_usd: _3,
      template_name: _4,
      ...basicRow
    } = fullRow
    const retry = await supabaseAdmin.from('whatsapp_messages').insert(basicRow)
    msgError = retry.error
  }

  if (msgError) {
    console.error('Failed to save WhatsApp template message:', msgError)
  }

  return { conversationId: conversation.id, pricing }
}

export async function sendMetaTemplateRequest({
  version,
  phoneNumberId,
  token,
  to,
  templateName,
  languageCode,
  bodyParameters = [],
  headerParameters = [],
  buttonParameters = [],
}) {
  const components = []

  if (Array.isArray(headerParameters) && headerParameters.length > 0) {
    components.push({ type: 'header', parameters: headerParameters })
  }

  if (Array.isArray(bodyParameters) && bodyParameters.length > 0) {
    components.push({ type: 'body', parameters: bodyParameters })
  }

  if (Array.isArray(buttonParameters) && buttonParameters.length > 0) {
    for (const btn of buttonParameters) {
      components.push({
        type: 'button',
        sub_type: btn.subType || 'url',
        index: String(btn.index),
        parameters: [{ type: 'text', text: sanitizeParam(btn.value || '-') }],
      })
    }
  }

  const templateObj = {
    name: templateName,
    language: { code: languageCode },
  }

  if (components.length > 0) {
    templateObj.components = components
  }

  const requestBody = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: templateObj,
  }

  const response = await fetch(
    `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    }
  )

  const result = await response.json()
  return { ok: response.ok, result }
}

export async function getTemplateUrlButtonIndex(templateName, languageCode) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
  const version = process.env.WHATSAPP_API_VERSION || 'v26.0'

  if (!token || !wabaId) return null

  try {
    const res = await fetch(
      `https://graph.facebook.com/${version}/${wabaId}/message_templates?name=${encodeURIComponent(
        templateName
      )}&fields=components,language&limit=50`,
      { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
    )
    const data = await res.json()
    const templates = data?.data || []

    const tpl =
      templates.find(
        (t) =>
          t.name === templateName &&
          (t.language === languageCode || t.language === 'ar' || t.language === 'ar_EG')
      ) || templates.find((t) => t.name === templateName)

    if (!tpl) return null

    const buttonsComp = tpl.components?.find((c) => c.type === 'BUTTONS')
    const buttons = buttonsComp?.buttons || []

    let urlButtonIndex = buttons.findIndex(
      (b) => b.type === 'URL' && /\{\{[^}]+\}\}/.test(b.url || '')
    )

    if (urlButtonIndex < 0) {
      urlButtonIndex = buttons.findIndex((b) => b.type === 'URL')
    }

    return urlButtonIndex >= 0 ? urlButtonIndex : null
  } catch {
    return null
  }
}

export async function sendCustomWhatsAppTemplate({
  phone,
  patientName,
  templateName,
  languageCode = 'ar_EG',
  parameterMode = 'named',
  parameters = [],
  headerFormat = null,
  headerValue = '',
  buttonParams = [],
  renderedPreview = '',
  templateCategory = 'UTILITY',
}) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  const version = process.env.WHATSAPP_API_VERSION || 'v26.0'

  if (!token || !phoneNumberId) {
    throw new Error('متغيرات WhatsApp API غير مكتملة في .env.local')
  }

  if (!templateName?.trim()) {
    throw new Error('يرجى تحديد اسم القالب')
  }

  const to = normalizeWhatsAppPhone(phone)
  let bodyParameters = []
  let headerParameters = []
  let buttonParameters = []

  if (headerFormat && headerValue?.trim()) {
    const cleanHeader = headerValue.trim()
    if (headerFormat === 'IMAGE') {
      headerParameters = [{ type: 'image', image: { link: cleanHeader } }]
    } else if (headerFormat === 'DOCUMENT') {
      headerParameters = [{ type: 'document', document: { link: cleanHeader } }]
    } else if (headerFormat === 'VIDEO') {
      headerParameters = [{ type: 'video', video: { link: cleanHeader } }]
    } else if (headerFormat === 'TEXT') {
      headerParameters = [{ type: 'text', text: sanitizeParam(cleanHeader) }]
    }
  }

  if (parameterMode !== 'none' && Array.isArray(parameters) && parameters.length > 0) {
    bodyParameters = parameters.map((p) => {
      const cleanVal = sanitizeParam(p.value || '-')
      if (parameterMode === 'named' && p.name && !/^\d+$/.test(String(p.name).trim())) {
        return { type: 'text', parameter_name: String(p.name).trim(), text: cleanVal }
      }
      return { type: 'text', text: cleanVal }
    })
  }

  if (Array.isArray(buttonParams) && buttonParams.length > 0) {
    buttonParameters = buttonParams
      .filter((bp) => bp && bp.index !== undefined && bp.index !== null)
      .map((bp) => {
        const cleaned = extractButtonParamValue(bp.value)
        return {
          index: bp.index,
          subType: bp.subType || 'url',
          value: cleaned,
        }
      })
      .filter((bp) => bp.value && bp.value.length > 0)
  }

  let { ok, result } = await sendMetaTemplateRequest({
    version,
    phoneNumberId,
    token,
    to,
    templateName: templateName.trim(),
    languageCode,
    bodyParameters,
    headerParameters,
    buttonParameters,
  })

  if (!ok && result?.error?.code === 132001 && languageCode === 'ar_EG') {
    const retry = await sendMetaTemplateRequest({
      version,
      phoneNumberId,
      token,
      to,
      templateName: templateName.trim(),
      languageCode: 'ar',
      bodyParameters,
      headerParameters,
      buttonParameters,
    })
    ok = retry.ok
    result = retry.result
  }

  if (!ok) {
    const errCode = result?.error?.code ? ` (كود ${result.error.code})` : ''
    const errMsg =
      result?.error?.error_data?.details ||
      result?.error?.message ||
      'فشل إرسال قالب واتساب'
    const error = new Error(`${errMsg}${errCode}`)
    error.metaCode = result?.error?.code || null
    error.metaRaw = result
    throw error
  }

  const waMessageId = result.messages?.[0]?.id
  let saved = null
  if (waMessageId) {
    const content =
      renderedPreview?.trim() ||
      `[قالب: ${templateName}]\n${parameters.map((p) => `${p.name ? `${p.name}: ` : ''}${p.value}`).join('\n')}`

    saved = await saveTemplateMessageToInbox({
      phone: to,
      patientName: sanitizeParam(patientName || to),
      waMessageId,
      content,
      templateName: templateName.trim(),
      templateCategory,
    })
  }

  return { ok: true, messageId: waMessageId, result, pricing: saved?.pricing || null }
}

function interpolateBookingTag(rawValue, ctx) {
  return String(rawValue ?? '')
    .replaceAll('{اسم_المريضة}', ctx.customerName)
    .replaceAll('{اسم_الطبيبة}', ctx.doctorName)
    .replaceAll('{عنوان_العيادة}', ctx.clinicAddress)
    .replaceAll('{تاريخ_الحجز}', ctx.appointmentDate)
    .replaceAll('{وقت_الحجز}', ctx.appointmentTime)
    .replaceAll('{نوع_الزيارة}', ctx.visitType)
    .replaceAll('{سعر_الكشف}', ctx.consultationPrice)
    .replaceAll('{رقم_الدور}', ctx.queueNumber ? `#${ctx.queueNumber}` : '')
    .replaceAll('{كود_الحجز}', ctx.bookingCode || '')
    .replaceAll('{كود_التذكرة}', ctx.bookingCode || '')
    .replaceAll('{رابط_التذكرة}', ctx.ticketUrl || '')
}

export async function sendAppointmentTemplate({
  phone,
  name,
  date,
  time,
  visitType,
  consultationPrice,
  doctorName,
  clinicAddress,
  queueNumber,
  bookingCode,
  ticketUrl,
  templateName,
  whatsappSettings = null,
}) {
  const resolvedDoctor = doctorName || DOCTOR.name
  const resolvedAddress = clinicAddress || DOCTOR.address
  const ctx = {
    customerName: sanitizeParam(name),
    doctorName: sanitizeParam(resolvedDoctor),
    appointmentDate: sanitizeParam(formatArabicDate(date)),
    appointmentTime: sanitizeParam(formatArabicTime(time)),
    visitType: sanitizeParam(visitType || 'كشف'),
    consultationPrice: sanitizeParam(consultationPrice || DOCTOR.consultationPrice || '360 ج.م'),
    clinicAddress: sanitizeParam(resolvedAddress),
    queueNumber,
    bookingCode,
    ticketUrl: sanitizeParam(ticketUrl || ''),
  }

  if (whatsappSettings?.template_configured && whatsappSettings?.template_name) {
    const savedParams = Array.isArray(whatsappSettings.template_parameters)
      ? whatsappSettings.template_parameters
      : []
    const resolvedParams = savedParams.map((p) => ({
      name: p.name,
      value: interpolateBookingTag(p.value, ctx),
    }))

    const savedButtonParams = Array.isArray(whatsappSettings.template_button_params)
      ? whatsappSettings.template_button_params
      : []

    const dynamicUrlIndex = await getTemplateUrlButtonIndex(
      whatsappSettings.template_name,
      whatsappSettings.template_language || process.env.WHATSAPP_TEMPLATE_LANG || 'ar_EG'
    )

    const resolvedButtonParams = savedButtonParams
      .map((bp) => {
        const interpolated = interpolateBookingTag(bp.value, ctx)
        const cleaned = extractButtonParamValue(interpolated)
        return {
          index: dynamicUrlIndex !== null ? dynamicUrlIndex : bp.index,
          subType: bp.subType || 'url',
          value: cleaned,
        }
      })
      .filter((bp) => bp.value && bp.value.length > 0)

    let preview = whatsappSettings.template_body_text || ''
    if (preview) {
      for (const p of resolvedParams) {
        if (p.name) {
          preview = preview.replace(
            new RegExp(`\\{\\{\\s*${String(p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'g'),
            p.value
          )
        }
      }
    }

    return sendCustomWhatsAppTemplate({
      phone,
      patientName: ctx.customerName,
      templateName: whatsappSettings.template_name,
      languageCode: whatsappSettings.template_language || process.env.WHATSAPP_TEMPLATE_LANG || 'ar_EG',
      parameterMode: whatsappSettings.template_parameter_mode || 'named',
      parameters: resolvedParams,
      headerFormat: whatsappSettings.template_header_format || null,
      headerValue: interpolateBookingTag(whatsappSettings.template_header_value || '', ctx),
      buttonParams: resolvedButtonParams,
      renderedPreview: preview || buildRenderedConfirmationMessage(ctx),
    })
  }

  const resolvedTemplateName = (
    templateName ||
    whatsappSettings?.template_name ||
    'appointment_confirmation_ar'
  ).trim()

  const defaultParams = [
    { name: 'customer_name', value: ctx.customerName },
    { name: 'doctor_name', value: ctx.doctorName },
    { name: 'appointment_date', value: ctx.appointmentDate },
    { name: 'appointment_time', value: ctx.appointmentTime },
    { name: 'visit_type', value: ctx.visitType },
    { name: 'consultation_price', value: ctx.consultationPrice },
    { name: 'clinic_address', value: ctx.clinicAddress },
  ]

  return sendCustomWhatsAppTemplate({
    phone,
    patientName: ctx.customerName,
    templateName: resolvedTemplateName,
    languageCode: process.env.WHATSAPP_TEMPLATE_LANG || 'ar_EG',
    parameterMode: 'named',
    parameters: defaultParams,
    renderedPreview: buildRenderedConfirmationMessage(ctx),
  })
}
