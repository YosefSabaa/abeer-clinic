import { requireAdmin } from '@/lib/whatsapp-auth'
import { loadClinicSettingsFromDB, saveClinicSettingsToDB } from '@/lib/clinic-settings-server'
import {
  sendCustomWhatsAppTemplate,
  formatArabicDate,
  extractButtonParamValue,
  getTemplateUrlButtonIndex,
} from '@/lib/whatsapp/send-template'
import { formatTime12h } from '@/lib/time-format'

export const runtime = 'nodejs'

function extractTemplateDetails(tpl) {
  const components = Array.isArray(tpl.components) ? tpl.components : []
  const bodyComp = components.find((c) => c.type === 'BODY')
  const headerComp = components.find((c) => c.type === 'HEADER')
  const footerComp = components.find((c) => c.type === 'FOOTER')
  const buttonsComp = components.find((c) => c.type === 'BUTTONS')

  const bodyText = bodyComp?.text || ''
  const matches = [...String(bodyText).matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)]
  const seen = new Set()
  const vars = []
  let hasPositional = false

  for (const m of matches) {
    const raw = m[1].trim()
    if (seen.has(raw)) continue
    seen.add(raw)
    if (/^\d+$/.test(raw)) hasPositional = true
    vars.push(raw)
  }

  let parameterMode = 'none'
  if (vars.length > 0) {
    if (tpl.parameter_format === 'POSITIONAL') parameterMode = 'positional'
    else if (tpl.parameter_format === 'NAMED') parameterMode = 'named'
    else parameterMode = hasPositional ? 'positional' : 'named'
  }

  const examplesMap = {}
  const namedExamples = bodyComp?.example?.body_text_named_params || []
  for (const ex of namedExamples) {
    if (ex?.param_name && ex?.example) {
      examplesMap[ex.param_name] = ex.example
    }
  }
  const positionalExamples = bodyComp?.example?.body_text?.[0] || []
  positionalExamples.forEach((exVal, idx) => {
    examplesMap[String(idx + 1)] = exVal
  })

  const headerFormat = headerComp?.format || null
  const headerText = headerComp?.text || ''
  const headerHasVar =
    headerFormat === 'TEXT'
      ? /\{\{[^}]+\}\}/.test(headerText)
      : ['IMAGE', 'DOCUMENT', 'VIDEO'].includes(headerFormat || '')

  const buttons = (buttonsComp?.buttons || []).map((b, idx) => ({
    index: idx,
    type: b.type,
    subType: b.type === 'URL' ? 'url' : b.type === 'PHONE_NUMBER' ? 'phone_number' : 'quick_reply',
    text: b.text,
    url: b.url || '',
    hasDynamicUrl: b.type === 'URL' && /\{\{[^}]+\}\}/.test(b.url || ''),
    example: Array.isArray(b.example) ? b.example[0] || '' : '',
  }))

  return {
    id: tpl.id || `${tpl.name}_${tpl.language}`,
    name: tpl.name,
    status: tpl.status || 'UNKNOWN',
    language: tpl.language || 'ar',
    category: tpl.category || 'UTILITY',
    parameterFormat: tpl.parameter_format || null,
    bodyText,
    footerText: footerComp?.text || '',
    headerFormat: headerHasVar ? headerFormat : null,
    headerText,
    buttons,
    variables: vars,
    examplesMap,
    parameterMode,
  }
}

const FALLBACK_TEMPLATES = [
  {
    id: 'local-appointment_confirmation_ar',
    name: 'appointment_confirmation_ar',
    status: 'LOCAL_DEFAULT',
    language: 'ar_EG',
    category: 'UTILITY',
    bodyText:
      'مرحبًا {{customer_name}}، تم تأكيد حجز موعدك لدى {{doctor_name}} بتاريخ {{appointment_date}} الساعة {{appointment_time}} ({{visit_type}}) - {{consultation_price}}. العنوان: {{clinic_address}}',
    footerText: '',
    headerFormat: null,
    headerText: '',
    buttons: [],
    variables: [
      'customer_name',
      'doctor_name',
      'appointment_date',
      'appointment_time',
      'visit_type',
      'consultation_price',
      'clinic_address',
    ],
    examplesMap: {},
    parameterMode: 'named',
  },
  {
    id: 'local-hello_world',
    name: 'hello_world',
    status: 'LOCAL_DEFAULT',
    language: 'en_US',
    category: 'UTILITY',
    bodyText:
      'Welcome and congratulations! This message demonstrates your ability to send a WhatsApp message notification from the Cloud API.',
    footerText: '',
    headerFormat: null,
    headerText: '',
    buttons: [],
    variables: [],
    examplesMap: {},
    parameterMode: 'none',
  },
]

export async function GET() {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
  const version = process.env.WHATSAPP_API_VERSION || 'v22.0'

  const { settings } = await loadClinicSettingsFromDB()
  const savedWhatsapp = settings?.whatsapp_settings || {}

  if (!token || !wabaId) {
    return Response.json({
      templates: FALLBACK_TEMPLATES,
      fromMeta: false,
      wabaId: wabaId || null,
      apiVersion: version,
      metaError: 'متغيرات WHATSAPP_ACCESS_TOKEN أو WHATSAPP_BUSINESS_ACCOUNT_ID غير مكتملة في .env.local',
      savedWhatsapp,
    })
  }

  try {
    const allRawTemplates = []
    let nextUrl = `https://graph.facebook.com/${version}/${wabaId}/message_templates?fields=id,name,status,language,category,parameter_format,components&limit=100`
    let pageCount = 0

    while (nextUrl && pageCount < 5) {
      const res = await fetch(nextUrl, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const result = await res.json()

      if (!res.ok) {
        const errCode = result?.error?.code
        let hint = ''
        if (errCode === 190) {
          hint = ' — التوكن منتهي الصلاحية، يرجى تجديد WHATSAPP_ACCESS_TOKEN.'
        } else if (errCode === 10 || errCode === 200 || errCode === 100) {
          hint =
            ' — تأكد من أن التوكن يمتلك صلاحية whatsapp_business_management وأن WHATSAPP_BUSINESS_ACCOUNT_ID صحيح.'
        }
        return Response.json({
          templates: FALLBACK_TEMPLATES,
          fromMeta: false,
          wabaId,
          apiVersion: version,
          metaError: `${result?.error?.message || 'تعذر جلب القوالب من Meta'}${
            errCode ? ` (كود ${errCode})` : ''
          }${hint}`,
          savedWhatsapp,
        })
      }

      if (Array.isArray(result.data)) {
        allRawTemplates.push(...result.data)
      }
      nextUrl = result?.paging?.next || null
      pageCount += 1
    }

    const metaTemplates = allRawTemplates
      .map(extractTemplateDetails)
      .sort((a, b) => {
        if (a.status === 'APPROVED' && b.status !== 'APPROVED') return -1
        if (a.status !== 'APPROVED' && b.status === 'APPROVED') return 1
        return a.name.localeCompare(b.name)
      })

    return Response.json({
      templates: metaTemplates.length > 0 ? metaTemplates : FALLBACK_TEMPLATES,
      fromMeta: metaTemplates.length > 0,
      totalCount: metaTemplates.length,
      wabaId,
      apiVersion: version,
      metaError:
        metaTemplates.length === 0
          ? 'تم الاتصال بحساب Meta بنجاح، لكن لا توجد قوالب منشأة في هذا الحساب بعد.'
          : null,
      savedWhatsapp,
    })
  } catch (error) {
    return Response.json({
      templates: FALLBACK_TEMPLATES,
      fromMeta: false,
      wabaId,
      apiVersion: version,
      metaError: error.message || 'حدث خطأ أثناء الاتصال بخوادم Meta',
      savedWhatsapp,
    })
  }
}

export async function PUT(request) {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const templateName = String(body.templateName || '').trim()
    if (!templateName) {
      return Response.json({ error: 'اسم القالب مطلوب' }, { status: 400 })
    }

    const { settings } = await loadClinicSettingsFromDB()

    const cleanedButtonParams = Array.isArray(body.buttonParams)
      ? body.buttonParams
          .filter((bp) => bp && bp.index !== undefined && bp.index !== null)
          .map((bp) => {
            const cleaned = extractButtonParamValue(String(bp.value || ''))
            return {
              index: bp.index,
              subType: bp.subType || 'url',
              value: cleaned,
            }
          })
          .filter((bp) => bp.value && bp.value.length > 0)
      : []

    const nextWhatsappSettings = {
      ...(settings.whatsapp_settings || {}),
      auto_confirmation_enabled: true,
      template_configured: true,
      template_name: templateName,
      template_language: String(body.languageCode || 'ar_EG').trim(),
      template_parameter_mode: body.parameterMode || 'named',
      template_parameters: Array.isArray(body.parameters) ? body.parameters : [],
      template_body_text: String(body.bodyText || ''),
      template_header_format: body.headerFormat || null,
      template_header_value: String(body.headerValue || ''),
      template_button_params: cleanedButtonParams,
    }

    const updated = await saveClinicSettingsToDB({
      whatsapp_settings: nextWhatsappSettings,
    })

    return Response.json({
      success: true,
      message: `تم اعتماد القالب "${templateName}" كقالب تأكيد الحجز التلقائي بنجاح!`,
      whatsapp_settings: updated.whatsapp_settings,
    })
  } catch (error) {
    console.error('Save default WhatsApp template error:', error)
    return Response.json({ error: error.message || 'تعذر حفظ القالب الافتراضي' }, { status: 500 })
  }
}

function interpolateValue(rawValue, recipient, settings) {
  const docName = settings?.doctor_profile?.name_ar || 'دكتورة عبير الدالي'
  const clinicAddress = settings?.clinic_contact?.address_ar || ''
  const consultPrice = `${settings?.booking_rules?.consultation_price || 360} ${settings?.booking_rules?.currency_ar || 'ج.م'}`
  const dateIso = recipient.date || new Date().toISOString().slice(0, 10)

  return String(rawValue ?? '')
    .replaceAll('{اسم_المريضة}', recipient.name || '')
    .replaceAll('{اسم_الطبيبة}', docName)
    .replaceAll('{عنوان_العيادة}', clinicAddress)
    .replaceAll('{تاريخ_الحجز}', formatArabicDate(dateIso))
    .replaceAll('{وقت_الحجز}', recipient.time ? formatTime12h(recipient.time, 'ar') : '')
    .replaceAll('{نوع_الزيارة}', recipient.visitType || 'كشف')
    .replaceAll('{سعر_الكشف}', recipient.price || consultPrice)
    .replaceAll('{رقم_الدور}', recipient.queueNumber ? `#${recipient.queueNumber}` : '')
    .replaceAll('{كود_الحجز}', recipient.bookingCode || '')
    .replaceAll('{كود_التذكرة}', recipient.bookingCode || '')
    .replaceAll('{رابط_التذكرة}', recipient.ticketUrl || '')
}

export async function POST(request) {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const templateName = String(body.templateName || '').trim()
    const languageCode = String(body.languageCode || 'ar_EG').trim()
    const parameterMode = body.parameterMode || 'named'
    const rawParams = Array.isArray(body.parameters) ? body.parameters : []
    const recipients = Array.isArray(body.recipients) ? body.recipients : []
    const bodyText = String(body.bodyText || '')
    const headerFormat = body.headerFormat || null
    const rawHeaderValue = String(body.headerValue || '')
    const rawButtonParams = Array.isArray(body.buttonParams) ? body.buttonParams : []

    if (!templateName) {
      return Response.json({ error: 'يرجى اختيار القالب أولاً' }, { status: 400 })
    }

    if (recipients.length === 0) {
      return Response.json({ error: 'يرجى اختيار مريضة واحدة على الأقل أو إدخال رقم هاتف' }, { status: 400 })
    }

    const { settings } = await loadClinicSettingsFromDB()

    let dynamicUrlIndex = null
    if (rawButtonParams.length > 0) {
      dynamicUrlIndex = await getTemplateUrlButtonIndex(templateName, languageCode)
    }

    const results = []

    for (const recipient of recipients) {
      const resolvedParams = rawParams.map((p) => ({
        name: p.name,
        value: interpolateValue(p.value, recipient, settings),
      }))
      const resolvedHeaderValue = interpolateValue(rawHeaderValue, recipient, settings)

      const resolvedButtonParams = rawButtonParams
        .filter((bp) => bp && bp.value)
        .map((bp) => {
          const interpolated = interpolateValue(bp.value, recipient, settings)
          const cleaned = extractButtonParamValue(interpolated)
          return {
            index: dynamicUrlIndex !== null ? dynamicUrlIndex : bp.index,
            subType: bp.subType || 'url',
            value: cleaned,
          }
        })
        .filter((bp) => bp.value && bp.value.length > 0)

      let renderedPreview = bodyText
      if (renderedPreview) {
        for (const p of resolvedParams) {
          if (p.name) {
            renderedPreview = renderedPreview.replace(
              new RegExp(`\\{\\{\\s*${String(p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'g'),
              p.value
            )
          }
        }
      }

      try {
        const sent = await sendCustomWhatsAppTemplate({
          phone: recipient.phone,
          patientName: recipient.name || recipient.phone,
          templateName,
          languageCode,
          parameterMode,
          parameters: resolvedParams,
          headerFormat,
          headerValue: resolvedHeaderValue,
          buttonParams: resolvedButtonParams,
          renderedPreview,
        })
        results.push({
          phone: recipient.phone,
          name: recipient.name || recipient.phone,
          ok: true,
          messageId: sent.messageId || null,
          error: null,
        })
      } catch (err) {
        results.push({
          phone: recipient.phone,
          name: recipient.name || recipient.phone,
          ok: false,
          messageId: null,
          error: err.message || 'فشل الإرسال',
          errorCode: err.metaCode || null,
        })
      }
    }

    const sentCount = results.filter((r) => r.ok).length
    return Response.json({
      success: sentCount > 0,
      sentCount,
      failedCount: results.length - sentCount,
      results,
    })
  } catch (error) {
    console.error('Send template batch error:', error)
    return Response.json({ error: error.message || 'حدث خطأ أثناء الإرسال' }, { status: 500 })
  }
}