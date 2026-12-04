import { requireAdmin } from '@/lib/whatsapp-auth'

export const runtime = 'nodejs'

export async function GET(_request, context) {
  if (!(await requireAdmin('manageWhatsapp'))) {
    return new Response('Unauthorized', { status: 401 })
  }

  const params = await context.params
  const mediaId = String(params?.mediaId || '').trim()
  if (!mediaId || !/^[a-zA-Z0-9_-]+$/.test(mediaId)) {
    return new Response('Invalid media ID', { status: 400 })
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const version = process.env.WHATSAPP_API_VERSION || 'v26.0'

  if (!token) {
    return new Response('WhatsApp token is not configured', { status: 500 })
  }

  try {
    // 1. جلب رابط التحميل المؤقت من Meta
    const metaRes = await fetch(`https://graph.facebook.com/${version}/${mediaId}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })

    if (!metaRes.ok) {
      const errText = await metaRes.text().catch(() => '')
      console.error('Meta media lookup failed:', metaRes.status, errText)
      return new Response('Media not found or expired', { status: 404 })
    }

    const metaData = await metaRes.json()
    const downloadUrl = metaData?.url
    if (!downloadUrl) {
      return new Response('Media URL missing', { status: 404 })
    }

    // 2. تحميل الملف من Meta باستخدام التوكن وبثه للمتصفح
    const fileRes = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${token}` },
    })

    if (!fileRes.ok) {
      return new Response('Failed to download media from Meta', { status: 502 })
    }

    const contentType =
      fileRes.headers.get('content-type') || metaData.mime_type || 'application/octet-stream'

    return new Response(fileRes.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
      },
    })
  } catch (err) {
    console.error('WhatsApp media proxy error:', err)
    return new Response('Media proxy error', { status: 500 })
  }
}
