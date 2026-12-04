import { requireAdmin } from '@/lib/whatsapp-auth'

export const runtime = 'nodejs'

const PRESET_META_TEMPLATES = {
  appointment_reminder_1h_ar: {
    name: 'appointment_reminder_1h_ar',
    language: 'ar_EG',
    category: 'UTILITY',
    components: [
      {
        type: 'BODY',
        text: 'مرحبًا {{1}}،\nنذكركِ بموعدك اليوم لدى {{2}} بعد ساعة تقريبًا.\n\n📅 التاريخ: {{3}}\n🕒 الوقت التقريبي: {{4}}\n🎟️ رقم الدور: {{5}}\n📍 العنوان: {{6}}\n\nنتشرف بحضورك في الموعد المحدد.',
        example: {
          body_text: [
            [
              'سارة أحمد',
              'دكتورة عبير الدالي',
              'السبت، 5 ديسمبر 2026',
              '07:30 م',
              '#4',
              'برج الفاروق 2 حي الجامعة',
            ],
          ],
        },
      },
      {
        type: 'FOOTER',
        text: 'عيادة دكتورة عبير الدالي للنساء والتوليد',
      },
      {
        type: 'BUTTONS',
        buttons: [
          {
            type: 'URL',
            text: 'عرض تذكرة الحجز',
            url: 'https://abeer-clinic.vercel.app/ticket/{{1}}',
            example: ['CL-20261205-004'],
          },
        ],
      },
    ],
  },
  post_visit_survey_ar: {
    name: 'post_visit_survey_ar',
    language: 'ar_EG',
    category: 'UTILITY',
    components: [
      {
        type: 'BODY',
        text: 'مرحبًا {{1}}،\nشكرًا لزيارتك اليوم لدى {{2}}. نتمنى لكِ دوام الصحة والعافية.\n\nيسعدنا جدًا معرفة رأيكِ وتقييمكِ لتجربة الكشف والخدمة بالعيادة في دقيقة واحدة عبر الرابط التالي.',
        example: {
          body_text: [['سارة أحمد', 'دكتورة عبير الدالي']],
        },
      },
      {
        type: 'FOOTER',
        text: 'رأيكِ يساعدنا على تقديم رعاية أفضل دائمًا',
      },
      {
        type: 'BUTTONS',
        buttons: [
          {
            type: 'URL',
            text: 'تقييم الزيارة الآن',
            url: 'https://abeer-clinic.vercel.app/feedback/{{1}}',
            example: ['CL-20261205-004'],
          },
        ],
      },
    ],
  },
}

export async function POST(request) {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
  const version = process.env.WHATSAPP_API_VERSION || 'v26.0'

  if (!token || !wabaId) {
    return Response.json(
      { error: 'متغيرات WHATSAPP_ACCESS_TOKEN أو WHATSAPP_BUSINESS_ACCOUNT_ID غير مكتملة.' },
      { status: 500 }
    )
  }

  try {
    const body = await request.json()
    const presetKey = body.presetKey
    const siteBaseUrl = String(
      body.siteBaseUrl ||
        process.env.NEXT_PUBLIC_SITE_URL ||
        request.headers.get('origin') ||
        'https://abeer-clinic.vercel.app'
    ).replace(/\/+$/, '')

    let payload
    if (presetKey && PRESET_META_TEMPLATES[presetKey]) {
      payload = structuredClone(PRESET_META_TEMPLATES[presetKey])
      // استبدال الدومين بدومين الموقع الفعلي
      const btnComp = payload.components.find((c) => c.type === 'BUTTONS')
      if (btnComp?.buttons?.[0]?.url) {
        if (presetKey === 'appointment_reminder_1h_ar') {
          btnComp.buttons[0].url = `${siteBaseUrl}/ticket/{{1}}`
        } else if (presetKey === 'post_visit_survey_ar') {
          btnComp.buttons[0].url = `${siteBaseUrl}/feedback/{{1}}`
        }
      }
    } else if (body.name && Array.isArray(body.components)) {
      payload = {
        name: String(body.name).trim(),
        language: String(body.language || 'ar_EG').trim(),
        category: String(body.category || 'UTILITY').toUpperCase(),
        components: body.components,
      }
    } else {
      return Response.json({ error: 'بيانات القالب غير مكتملة' }, { status: 400 })
    }

    const res = await fetch(
      `https://graph.facebook.com/${version}/${wabaId}/message_templates`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    )

    const result = await res.json()

    if (!res.ok) {
      return Response.json(
        {
          success: false,
          error: result?.error?.error_user_msg || result?.error?.message || 'فشل إنشاء القالب في Meta',
          metaCode: result?.error?.code || null,
          details: result?.error || null,
        },
        { status: 400 }
      )
    }

    return Response.json({
      success: true,
      id: result.id,
      status: result.status || 'PENDING',
      category: result.category || payload.category,
      name: payload.name,
      message: `تم إرسال القالب "${payload.name}" إلى Meta بنجاح (الحالة: ${result.status || 'قيد المراجعة'}).`,
    })
  } catch (error) {
    console.error('Create Meta template error:', error)
    return Response.json({ error: error.message || 'حدث خطأ أثناء إنشاء القالب' }, { status: 500 })
  }
}
