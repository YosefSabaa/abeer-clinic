'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { format } from 'date-fns'
import { useClinic } from '@/lib/clinic-context'
import { formatTime12h } from '@/lib/time-format'

const DEFAULT_VAR_MAPPING = {
  customer_name: '{اسم_المريضة}',
  patient_name: '{اسم_المريضة}',
  name: '{اسم_المريضة}',
  doctor_name: '{اسم_الطبيبة}',
  appointment_date: '{تاريخ_الحجز}',
  date: '{تاريخ_الحجز}',
  appointment_time: '{وقت_الحجز}',
  time: '{وقت_الحجز}',
  visit_type: '{نوع_الزيارة}',
  consultation_price: '{سعر_الكشف}',
  price: '{سعر_الكشف}',
  clinic_address: '{عنوان_العيادة}',
  address: '{عنوان_العيادة}',
  queue_number: '{رقم_الدور}',
  booking_code: '{كود_الحجز}',
  ticket_url: '{كود_التذكرة}',
  url: '{كود_التذكرة}',
}

const SMART_TAGS = [
  { tag: '{اسم_المريضة}', label: 'اسم المريضة' },
  { tag: '{اسم_الطبيبة}', label: 'اسم الطبيبة' },
  { tag: '{تاريخ_الحجز}', label: 'تاريخ الحجز' },
  { tag: '{وقت_الحجز}', label: 'وقت الحجز (12س)' },
  { tag: '{نوع_الزيارة}', label: 'نوع الزيارة' },
  { tag: '{سعر_الكشف}', label: 'سعر الكشف' },
  { tag: '{رقم_الدور}', label: 'رقم الدور' },
  { tag: '{كود_الحجز}', label: 'كود الحجز' },
  { tag: '{كود_التذكرة}', label: 'كود التذكرة (للأزرار)' },
  { tag: '{عنوان_العيادة}', label: 'عنوان العيادة' },
  { tag: '{رابط_التذكرة}', label: 'رابط التذكرة الكامل' },
]

function extractButtonParamValue(rawValue) {
  let val = String(rawValue ?? '').trim()
  if (!val) return ''
  if (/^\{[^}]+\}$/.test(val) && !/^\{\{\s*\d+\s*\}\}$/.test(val)) return val
  val = val.replace(/\{\{\s*\d+\s*\}\}/g, '').trim()
  const ticketMatch = val.match(/\/ticket\/([^\/\s?#]+)/)
  if (ticketMatch) return ticketMatch[1].trim()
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

export default function WhatsAppTemplatesPage() {
  const { settings } = useClinic()
  const [authenticated, setAuthenticated] = useState(null)
  const [loading, setLoading] = useState(true)

  const [templates, setTemplates] = useState([])
  const [metaError, setMetaError] = useState(null)
  const [fromMeta, setFromMeta] = useState(false)
  const [wabaInfo, setWabaInfo] = useState({ wabaId: '', apiVersion: '' })
  const [savedDefaultName, setSavedDefaultName] = useState('')
  const [tplFilter, setTplFilter] = useState('APPROVED')
  const [tplSearch, setTplSearch] = useState('')

  const [creatingPreset, setCreatingPreset] = useState('')
  const [presetMsg, setPresetMsg] = useState('')

  const [selectedTemplateKey, setSelectedTemplateKey] = useState('')
  const [customMode, setCustomMode] = useState(false)
  const [templateName, setTemplateName] = useState('appointment_confirmation_ar')
  const [languageCode, setLanguageCode] = useState('ar_EG')
  const [parameterMode, setParameterMode] = useState('named')
  const [bodyText, setBodyText] = useState('')
  const [footerText, setFooterText] = useState('')
  const [headerFormat, setHeaderFormat] = useState(null)
  const [headerText, setHeaderText] = useState('')
  const [headerValue, setHeaderValue] = useState('')
  const [buttons, setButtons] = useState([])
  const [params, setParams] = useState([])
  const [buttonParams, setButtonParams] = useState([])

  const [patients, setPatients] = useState([])
  const [appointments, setAppointments] = useState([])
  const [recipientTab, setRecipientTab] = useState('today')
  const [search, setSearch] = useState('')
  const [selectedPhones, setSelectedPhones] = useState([])
  const [manualPhone, setManualPhone] = useState('')
  const [manualName, setManualName] = useState('')

  const [sending, setSending] = useState(false)
  const [savingDefault, setSavingDefault] = useState(false)
  const [defaultMsg, setDefaultMsg] = useState('')
  const [sendResults, setSendResults] = useState(null)
  const [formError, setFormError] = useState('')

  const todayStr = format(new Date(), 'yyyy-MM-dd')

  const applyTemplateSelection = useCallback((tpl) => {
    if (!tpl) return
    setCustomMode(false)
    setSelectedTemplateKey(`${tpl.name}__${tpl.language}`)
    setTemplateName(tpl.name)
    setLanguageCode(tpl.language || 'ar_EG')
    setParameterMode(tpl.parameterMode || 'none')
    setBodyText(tpl.bodyText || '')
    setFooterText(tpl.footerText || '')
    setHeaderFormat(tpl.headerFormat || null)
    setHeaderText(tpl.headerText || '')
    setHeaderValue('')
    setButtons(tpl.buttons || [])
    setDefaultMsg('')
    setParams(
      (tpl.variables || []).map((v) => ({
        name: v,
        value: DEFAULT_VAR_MAPPING[v] || tpl.examplesMap?.[v] || '',
      }))
    )

    setButtonParams(
      (tpl.buttons || [])
        .filter((b) => b.type === 'URL' && b.hasDynamicUrl)
        .map((b) => ({
          index: b.index,
          subType: 'url',
          value: '{كود_التذكرة}',
        }))
    )
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const sessionRes = await fetch('/api/admin/session', { cache: 'no-store' }).then((r) => r.json())
      if (!sessionRes?.authenticated) {
        setAuthenticated(false)
        setLoading(false)
        return
      }
      setAuthenticated(true)

      const [tplRes, dashRes] = await Promise.all([
        fetch('/api/whatsapp/templates', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/admin/dashboard', { cache: 'no-store' }).then((r) => r.json()),
      ])

      const list = tplRes?.templates || []
      setTemplates(list)
      setFromMeta(Boolean(tplRes?.fromMeta))
      setMetaError(tplRes?.metaError || null)
      setWabaInfo({
        wabaId: tplRes?.wabaId || '',
        apiVersion: tplRes?.apiVersion || '',
      })
      const savedName = tplRes?.savedWhatsapp?.template_name || ''
      setSavedDefaultName(savedName)

      if (!tplRes?.fromMeta) {
        setTplFilter('ALL')
      }

      if (list.length > 0) {
        const preferred =
          list.find((t) => t.name === savedName && t.status === 'APPROVED') ||
          list.find((t) => t.status === 'APPROVED') ||
          list[0]
        applyTemplateSelection(preferred)
      }

      setPatients(dashRes?.patients || [])
      setAppointments(dashRes?.appointments || [])
    } catch (err) {
      setFormError(err.message || 'تعذر تحميل البيانات')
    } finally {
      setLoading(false)
    }
  }, [applyTemplateSelection])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleCreateMetaPreset = async (presetKey) => {
    setCreatingPreset(presetKey)
    setPresetMsg('')
    setFormError('')
    try {
      const res = await fetch('/api/whatsapp/templates/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          presetKey,
          siteBaseUrl: typeof window !== 'undefined' ? window.location.origin : '',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'تعذر إنشاء القالب في Meta')
      setPresetMsg(data.message)
      await loadAll()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setCreatingPreset('')
    }
  }

  const hasReminderTemplate = templates.some((t) => t.name === 'appointment_reminder_1h_ar')
  const hasSurveyTemplate = templates.some((t) => t.name === 'post_visit_survey_ar')

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase()
    return templates.filter((t) => {
      const matchStatus =
        tplFilter === 'ALL' || t.status === 'APPROVED' || t.status === 'LOCAL_DEFAULT'
      const matchQuery =
        !q ||
        t.name?.toLowerCase().includes(q) ||
        t.bodyText?.toLowerCase().includes(q) ||
        t.language?.toLowerCase().includes(q)
      return matchStatus && matchQuery
    })
  }, [templates, tplFilter, tplSearch])

  const todayRecipients = useMemo(() => {
    const rules = settings?.booking_rules || {}
    return appointments
      .filter((a) => String(a.appointment_date || '').slice(0, 10) === todayStr && a.status !== 'cancelled')
      .map((a) => {
        const isFollowup = a.slot_type === 'متابعة كشف' || a.slot_type === 'استشارة'
        const priceVal = isFollowup ? rules.followup_price || 150 : rules.consultation_price || 360
        return {
          phone: a.patient_phone,
          name: a.patient_name,
          date: a.appointment_date,
          time: a.appointment_time,
          queueNumber: a.queue_number || '',
          bookingCode: a.booking_code || '',
          ticketUrl: a.booking_code ? `/ticket/${a.booking_code}` : '',
          visitType: `${a.slot_type === 'استشارة' ? 'متابعة كشف' : a.slot_type || 'كشف'}${a.queue_number ? ` (دور #${a.queue_number})` : ''}`,
          price: `${priceVal} ${rules.currency_ar || 'ج.م'}`,
          meta: `دور #${a.queue_number || '-'} · ${formatTime12h(a.appointment_time, 'ar')}`,
        }
      })
  }, [appointments, todayStr, settings])

  const allPatientRecipients = useMemo(() => {
    const rules = settings?.booking_rules || {}
    const defaultPrice = `${rules.consultation_price || 360} ${rules.currency_ar || 'ج.م'}`
    return patients.map((p) => {
      const latestApt = appointments.find((a) => a.patient_phone === p.phone && a.status !== 'cancelled')
      return {
        phone: p.phone,
        name: p.name,
        date: latestApt?.appointment_date || todayStr,
        time: latestApt?.appointment_time || '19:00',
        queueNumber: latestApt?.queue_number || '',
        bookingCode: latestApt?.booking_code || '',
        ticketUrl: latestApt?.booking_code ? `/ticket/${latestApt.booking_code}` : '',
        visitType: latestApt?.slot_type === 'استشارة' ? 'متابعة كشف' : latestApt?.slot_type || 'كشف',
        price: defaultPrice,
        meta: p.age ? `${p.age} سنة` : 'ملف مسجل',
      }
    })
  }, [patients, appointments, todayStr, settings])

  const visibleList = useMemo(() => {
    const base = recipientTab === 'today' ? todayRecipients : allPatientRecipients
    const q = search.trim().toLowerCase()
    if (!q) return base
    return base.filter((r) => r.name?.toLowerCase().includes(q) || r.phone?.includes(q))
  }, [recipientTab, todayRecipients, allPatientRecipients, search])

  const togglePhone = (phone) => {
    setSelectedPhones((prev) =>
      prev.includes(phone) ? prev.filter((p) => p !== phone) : [...prev, phone]
    )
  }

  const toggleSelectAll = () => {
    const visiblePhones = visibleList.map((r) => r.phone)
    const allSelected = visiblePhones.length > 0 && visiblePhones.every((p) => selectedPhones.includes(p))
    if (allSelected) {
      setSelectedPhones((prev) => prev.filter((p) => !visiblePhones.includes(p)))
    } else {
      setSelectedPhones((prev) => Array.from(new Set([...prev, ...visiblePhones])))
    }
  }

  const resolvedRecipients = useMemo(() => {
    if (recipientTab === 'manual') {
      const clean = manualPhone.trim()
      if (!clean) return []
      const rules = settings?.booking_rules || {}
      return [
        {
          phone: clean,
          name: manualName.trim() || 'مريضة',
          date: todayStr,
          time: '19:00',
          queueNumber: '1',
          bookingCode: '',
          ticketUrl: '',
          visitType: 'كشف',
          price: `${rules.consultation_price || 360} ${rules.currency_ar || 'ج.م'}`,
        },
      ]
    }
    const lookup = new Map()
    for (const r of allPatientRecipients) lookup.set(r.phone, r)
    for (const r of todayRecipients) lookup.set(r.phone, r)
    return selectedPhones.map((ph) => lookup.get(ph)).filter(Boolean)
  }, [recipientTab, manualPhone, manualName, selectedPhones, allPatientRecipients, todayRecipients, todayStr, settings])

  const sampleRecipient = resolvedRecipients[0] || {
    name: 'سارة أحمد',
    date: todayStr,
    time: '19:30',
    queueNumber: '1',
    bookingCode: 'CL-20261130-001',
    visitType: 'كشف (دور #1)',
    price: `${settings?.booking_rules?.consultation_price || 360} ${settings?.booking_rules?.currency_ar || 'ج.م'}`,
  }

  const livePreview = useMemo(() => {
    if (!bodyText) return ''
    const docName = settings?.doctor_profile?.name_ar || 'دكتورة عبير الدالي'
    const address = settings?.clinic_contact?.address_ar || ''
    let text = bodyText
    for (const p of params) {
      const val = String(p.value || '')
        .replaceAll('{اسم_المريضة}', sampleRecipient.name || '')
        .replaceAll('{اسم_الطبيبة}', docName)
        .replaceAll('{عنوان_العيادة}', address)
        .replaceAll('{تاريخ_الحجز}', sampleRecipient.date || todayStr)
        .replaceAll('{وقت_الحجز}', formatTime12h(sampleRecipient.time || '19:00', 'ar'))
        .replaceAll('{نوع_الزيارة}', sampleRecipient.visitType || 'كشف')
        .replaceAll('{سعر_الكشف}', sampleRecipient.price || '')
        .replaceAll('{رقم_الدور}', sampleRecipient.queueNumber ? `#${sampleRecipient.queueNumber}` : '#1')
        .replaceAll('{كود_الحجز}', sampleRecipient.bookingCode || 'CL-001')
        .replaceAll('{كود_التذكرة}', sampleRecipient.bookingCode || 'CL-001')
      if (p.name) {
        text = text.replace(
          new RegExp(`\\{\\{\\s*${String(p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'g'),
          val || `{{${p.name}}}`
        )
      }
    }
    return text
  }, [bodyText, params, sampleRecipient, settings, todayStr])

  const liveButtonPreview = useMemo(() => {
    if (buttonParams.length === 0) return []
    const docName = settings?.doctor_profile?.name_ar || 'دكتورة عبير الدالي'
    const address = settings?.clinic_contact?.address_ar || ''
    return buttonParams.map((bp) => {
      const interpolated = String(bp.value || '')
        .replaceAll('{اسم_المريضة}', sampleRecipient.name || '')
        .replaceAll('{اسم_الطبيبة}', docName)
        .replaceAll('{عنوان_العيادة}', address)
        .replaceAll('{تاريخ_الحجز}', sampleRecipient.date || todayStr)
        .replaceAll('{وقت_الحجز}', formatTime12h(sampleRecipient.time || '19:00', 'ar'))
        .replaceAll('{نوع_الزيارة}', sampleRecipient.visitType || 'كشف')
        .replaceAll('{سعر_الكشف}', sampleRecipient.price || '')
        .replaceAll('{رقم_الدور}', sampleRecipient.queueNumber ? `#${sampleRecipient.queueNumber}` : '#1')
        .replaceAll('{كود_الحجز}', sampleRecipient.bookingCode || 'CL-001')
        .replaceAll('{كود_التذكرة}', sampleRecipient.bookingCode || 'CL-001')
        .replaceAll('{رابط_التذكرة}', sampleRecipient.bookingCode ? `/ticket/${sampleRecipient.bookingCode}` : '')
      return { index: bp.index, value: extractButtonParamValue(interpolated) }
    })
  }, [buttonParams, sampleRecipient, settings, todayStr])

  const handleSetAsDefaultBookingTemplate = async () => {
    if (!templateName.trim()) return
    setSavingDefault(true)
    setDefaultMsg('')
    setFormError('')
    try {
      const cleanedButtonParams = buttonParams.map((bp) => ({
        ...bp,
        value: extractButtonParamValue(bp.value),
      }))

      const res = await fetch('/api/whatsapp/templates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateName: templateName.trim(),
          languageCode: languageCode.trim() || 'ar_EG',
          parameterMode,
          parameters: params,
          bodyText,
          headerFormat,
          headerValue,
          buttonParams: cleanedButtonParams,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'تعذر حفظ القالب')
      setSavedDefaultName(templateName.trim())
      setDefaultMsg(data.message || 'تم اعتماد القالب لتأكيد الحجوزات التلقائي!')
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSavingDefault(false)
    }
  }

  const handleSend = async (e) => {
    e.preventDefault()
    setFormError('')
    setSendResults(null)

    if (!templateName.trim()) {
      setFormError('يرجى اختيار قالب أو كتابة اسم القالب.')
      return
    }
    if (resolvedRecipients.length === 0) {
      setFormError('يرجى اختيار مريضة واحدة على الأقل أو إدخال رقم هاتف.')
      return
    }

    setSending(true)
    try {
      const cleanedButtonParams = buttonParams.map((bp) => ({
        ...bp,
        value: extractButtonParamValue(bp.value),
      }))

      const res = await fetch('/api/whatsapp/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateName: templateName.trim(),
          languageCode: languageCode.trim() || 'ar_EG',
          parameterMode,
          parameters: params,
          headerFormat,
          headerValue,
          recipients: resolvedRecipients,
          bodyText,
          buttonParams: cleanedButtonParams,
        }),
      })
      const data = await res.json()
      if (!res.ok && !data.results) {
        throw new Error(data.error || 'فشل إرسال الرسائل')
      }
      setSendResults(data)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSending(false)
    }
  }

  if (loading || authenticated === null) {
    return (
      <main className="min-h-screen clinic-main grid place-items-center text-sm">
        جاري جلب قوالب حساب WhatsApp API...
      </main>
    )
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen clinic-main grid place-items-center p-6">
        <div className="text-center space-y-3">
          <p className="text-sm">يجب تسجيل الدخول إلى لوحة التحكم أولاً.</p>
          <Link href="/admin" className="inline-block clinic-accent-bg text-white px-5 py-2.5 rounded-xl text-xs font-bold">
            الانتقال إلى لوحة التحكم
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main dir="rtl" className="min-h-screen clinic-main p-3 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-alexandria font-bold clinic-text">
              قوالب حساب WhatsApp API
            </h1>
            <p className="text-xs clinic-text-muted mt-0.5">
              استعرضي القوالب المعتمدة من Meta، أنشئي قوالب التذكير والاستطلاع بضغطة زر، وأرسليها للمريضات.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/admin/whatsapp"
              className="bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-600/30 px-3.5 py-2 rounded-xl text-xs font-bold transition"
            >
              💬 صندوق المحادثات
            </Link>
            <Link
              href="/admin"
              className="clinic-card border clinic-border hover:clinic-surface px-4 py-2 rounded-xl text-xs font-bold transition"
            >
              ← لوحة التحكم
            </Link>
          </div>
        </header>

        {/* Auto-Create Meta Templates for 1h Reminder & 2h Survey */}
        <section className="clinic-card border clinic-accent-border-soft rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold clinic-text">
                🤖 قوالب التذكير والاستطلاع التلقائي في Meta
              </h2>
              <p className="text-[11px] clinic-text-muted">
                إنشاء القالبين مباشرة داخل حسابك في Meta بفئة <strong className="clinic-accent-text">UTILITY</strong> (أقل تكلفة ~$0.0036).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="clinic-main border clinic-border rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold clinic-text font-mono" dir="ltr">appointment_reminder_1h_ar</p>
                <p className="text-[11px] clinic-text-muted">تذكير المريضة قبل موعد الجلسة بـ 1 ساعة</p>
              </div>
              {hasReminderTemplate ? (
                <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 text-[11px] font-bold shrink-0">
                  ✓ موجود في Meta
                </span>
              ) : (
                <button
                  type="button"
                  disabled={creatingPreset === 'appointment_reminder_1h_ar'}
                  onClick={() => handleCreateMetaPreset('appointment_reminder_1h_ar')}
                  className="clinic-accent-bg text-white px-3.5 py-2 rounded-xl text-[11px] font-bold shrink-0 disabled:opacity-50"
                >
                  {creatingPreset === 'appointment_reminder_1h_ar' ? 'جاري الإنشاء...' : '+ إنشاء في Meta'}
                </button>
              )}
            </div>

            <div className="clinic-main border clinic-border rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold clinic-text font-mono" dir="ltr">post_visit_survey_ar</p>
                <p className="text-[11px] clinic-text-muted">استطلاع رأي بعد مرور ساعتين من إنهاء الكشف</p>
              </div>
              {hasSurveyTemplate ? (
                <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 text-[11px] font-bold shrink-0">
                  ✓ موجود في Meta
                </span>
              ) : (
                <button
                  type="button"
                  disabled={creatingPreset === 'post_visit_survey_ar'}
                  onClick={() => handleCreateMetaPreset('post_visit_survey_ar')}
                  className="clinic-accent-bg text-white px-3.5 py-2 rounded-xl text-[11px] font-bold shrink-0 disabled:opacity-50"
                >
                  {creatingPreset === 'post_visit_survey_ar' ? 'جاري الإنشاء...' : '+ إنشاء في Meta'}
                </button>
              )}
            </div>
          </div>

          {presetMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
              ✓ {presetMsg}
            </div>
          )}
        </section>

        {metaError ? (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold">⚠️ تعذر جلب قائمة القوالب تلقائيًا من حساب Meta (WABA: {wabaInfo.wabaId || 'غير محدد'})</p>
              <button
                type="button"
                onClick={loadAll}
                className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-bold text-[11px]"
              >
                إعادة المحاولة
              </button>
            </div>
            <p>{metaError}</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span>
                ✓ تم جلب <strong>{templates.length}</strong> قالب مباشرة من حسابك في WhatsApp API
                {wabaInfo.wabaId ? ` (WABA: ${wabaInfo.wabaId})` : ''}
              </span>
              {savedDefaultName && (
                <span className="ms-2 px-2 py-0.5 rounded-full bg-emerald-500/20 text-[11px] font-bold">
                  القالب التلقائي للحجز: {savedDefaultName}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={loadAll}
              className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 font-bold text-[11px]"
            >
              🔄 تحديث من Meta
            </button>
          </div>
        )}

        <form onSubmit={handleSend} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="clinic-card border clinic-border rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold clinic-text flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full clinic-accent-bg text-white inline-flex items-center justify-center text-xs">
                    1
                  </span>
                  اختيار القالب من حسابك
                </h2>

                <div className="flex items-center gap-2">
                  {fromMeta && !customMode && (
                    <div className="inline-flex rounded-lg clinic-main border clinic-border p-0.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setTplFilter('APPROVED')}
                        className={`px-2 py-1 rounded-md ${
                          tplFilter === 'APPROVED' ? 'clinic-accent-bg text-white' : 'clinic-text-muted'
                        }`}
                      >
                        المعتمدة
                      </button>
                      <button
                        type="button"
                        onClick={() => setTplFilter('ALL')}
                        className={`px-2 py-1 rounded-md ${
                          tplFilter === 'ALL' ? 'clinic-accent-bg text-white' : 'clinic-text-muted'
                        }`}
                      >
                        الكل ({templates.length})
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setCustomMode(!customMode)}
                    className="text-[11px] clinic-accent-text hover:underline font-bold"
                  >
                    {customMode ? 'الاختيار من القائمة' : '+ إدخال اسم قالب يدويًا'}
                  </button>
                </div>
              </div>

              {!customMode ? (
                <div className="space-y-2.5">
                  {templates.length > 4 && (
                    <input
                      type="text"
                      value={tplSearch}
                      onChange={(e) => setTplSearch(e.target.value)}
                      placeholder="ابحثي باسم القالب أو نصه..."
                      className="w-full clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs outline-none"
                    />
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pe-1">
                    {filteredTemplates.map((tpl) => {
                      const key = `${tpl.name}__${tpl.language}`
                      const isSelected = selectedTemplateKey === key
                      const isDefault = savedDefaultName === tpl.name
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => applyTemplateSelection(tpl)}
                          className={`p-3 rounded-xl border text-start transition space-y-1.5 ${
                            isSelected
                              ? 'clinic-surface clinic-accent-border shadow-sm'
                              : 'clinic-main clinic-border hover:clinic-surface'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-mono text-xs font-bold clinic-text truncate" dir="ltr">
                              {tpl.name}
                            </span>
                            <span
                              className={`text-[9px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                                tpl.status === 'APPROVED'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : tpl.status === 'LOCAL_DEFAULT'
                                    ? 'bg-sky-500/15 text-sky-300'
                                    : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {tpl.status === 'APPROVED'
                                ? 'معتمد'
                                : tpl.status === 'LOCAL_DEFAULT'
                                  ? 'تجريبي'
                                  : tpl.status}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] clinic-text-muted">
                            <span dir="ltr">{tpl.language}</span>
                            <span>•</span>
                            <span>{tpl.category}</span>
                            <span>•</span>
                            <span>{tpl.variables?.length || 0} متغيرات</span>
                            {isDefault && (
                              <span className="clinic-accent-text font-bold">★ تلقائي للحجز</span>
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] clinic-text-muted mb-1">اسم القالب في Meta *</label>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      placeholder="appointment_confirmation_ar"
                      className="w-full clinic-surface border clinic-border rounded-xl p-2.5 text-xs outline-none text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] clinic-text-muted mb-1">كود اللغة</label>
                    <select
                      value={languageCode}
                      onChange={(e) => setLanguageCode(e.target.value)}
                      className="w-full clinic-surface border clinic-border rounded-xl p-2.5 text-xs outline-none"
                    >
                      <option value="ar_EG">ar_EG (العربية - مصر)</option>
                      <option value="ar">ar (العربية العامة)</option>
                      <option value="en_US">en_US (English)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] clinic-text-muted mb-1">نوع المتغيرات</label>
                    <select
                      value={parameterMode}
                      onChange={(e) => setParameterMode(e.target.value)}
                      className="w-full clinic-surface border clinic-border rounded-xl p-2.5 text-xs outline-none"
                    >
                      <option value="named">مُسمّاة (customer_name)</option>
                      <option value="positional">رقمية ({'{{1}}, {{2}}'})</option>
                      <option value="none">بدون متغيرات (مثل hello_world)</option>
                    </select>
                  </div>
                </div>
              )}

              {headerFormat && (
                <div className="pt-3 border-t clinic-border space-y-1.5">
                  <label className="block text-xs font-bold clinic-text">
                    متغير الترويسة (Header — {headerFormat})
                  </label>
                  <input
                    type="text"
                    dir={headerFormat === 'TEXT' ? 'rtl' : 'ltr'}
                    value={headerValue}
                    onChange={(e) => setHeaderValue(e.target.value)}
                    placeholder={
                      headerFormat === 'TEXT'
                        ? headerText || 'نص متغير الترويسة'
                        : 'رابط HTTPS مباشر للصورة أو الملف'
                    }
                    className="w-full clinic-surface border clinic-border rounded-xl p-2.5 text-xs outline-none"
                  />
                </div>
              )}

              {buttonParams.length > 0 && (
                <div className="space-y-3 pt-3 border-t clinic-border">
                  <span className="text-xs font-bold clinic-text">
                    معاملات أزرار الروابط ({buttonParams.length})
                  </span>
                  <div className="space-y-2">
                    {buttonParams.map((bp, idx) => {
                      const previewVal = liveButtonPreview.find((lb) => lb.index === bp.index)?.value
                      return (
                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-3 clinic-surface border clinic-border rounded-xl p-2 text-xs flex items-center gap-2">
                            <span className="clinic-text-muted">زر #{bp.index}</span>
                            <span className="text-[10px] clinic-accent-text font-bold">URL</span>
                          </div>
                          <input
                            type="text"
                            value={bp.value}
                            onChange={(e) =>
                              setButtonParams((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                              )
                            }
                            placeholder="مثال: {كود_التذكرة}"
                            className="sm:col-span-6 clinic-surface border clinic-border rounded-xl p-2 text-xs outline-none"
                          />
                          <div className="sm:col-span-3 text-[10px] clinic-text-muted truncate" dir="ltr" title={previewVal || ''}>
                            {previewVal || '—'}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {parameterMode !== 'none' && (
                <div className="space-y-3 pt-3 border-t clinic-border">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold clinic-text">
                      متغيرات القالب ({params.length}) ·{' '}
                      <span className="clinic-text-muted font-normal">
                        {parameterMode === 'positional' ? 'رقمية' : 'مُسمّاة'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setParams((prev) => [
                          ...prev,
                          { name: parameterMode === 'positional' ? String(prev.length + 1) : '', value: '' },
                        ])
                      }
                      className="clinic-accent-soft border px-2.5 py-1 rounded-lg text-[11px] font-bold"
                    >
                      + إضافة متغير
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="clinic-text-muted">رموز تلقائية لكل مريضة:</span>
                    {SMART_TAGS.map((t) => (
                      <span
                        key={t.tag}
                        className="clinic-surface border clinic-border px-2 py-0.5 rounded-md clinic-text-secondary"
                        title={t.label}
                      >
                        {t.tag}
                      </span>
                    ))}
                  </div>

                  <div className="space-y-2">
                    {params.map((p, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          dir="ltr"
                          value={p.name}
                          onChange={(e) =>
                            setParams((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                            )
                          }
                          placeholder={parameterMode === 'positional' ? `#${idx + 1}` : 'اسم المتغير'}
                          className="sm:col-span-4 clinic-surface border clinic-border rounded-xl p-2 text-xs outline-none text-left font-mono"
                        />
                        <input
                          type="text"
                          value={p.value}
                          onChange={(e) =>
                            setParams((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                            )
                          }
                          placeholder="القيمة أو رمز تلقائي مثل {اسم_المريضة}"
                          className="sm:col-span-7 clinic-surface border clinic-border rounded-xl p-2 text-xs outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setParams((prev) => prev.filter((_, i) => i !== idx))}
                          className="sm:col-span-1 text-red-400 hover:bg-red-500/15 rounded-lg p-2 text-xs font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {livePreview && (
                <div className="space-y-1.5 pt-3 border-t clinic-border">
                  <span className="text-[11px] font-bold clinic-text-muted">معاينة شكل الرسالة:</span>
                  <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/30 p-3.5 text-xs text-emerald-50 space-y-2">
                    {headerText && <p className="font-bold text-emerald-200">{headerText}</p>}
                    <p className="whitespace-pre-line leading-relaxed">{livePreview}</p>
                    {footerText && <p className="text-[11px] opacity-70 pt-1">{footerText}</p>}
                    {buttons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-emerald-500/20">
                        {buttons.map((b, i) => {
                          const previewVal = liveButtonPreview.find((lb) => lb.index === b.index)?.value
                          return (
                            <span
                              key={i}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[11px] font-bold"
                            >
                              {b.text}
                              {previewVal && (
                                <span className="block text-[9px] opacity-70 font-normal mt-0.5 break-all" dir="ltr">
                                  {previewVal}
                                </span>
                              )}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t clinic-border flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] clinic-text-muted">
                  هل تريدين استخدام هذا القالب تلقائيًا عند كل حجز جديد من الموقع؟
                </p>
                <button
                  type="button"
                  disabled={savingDefault || !templateName.trim()}
                  onClick={handleSetAsDefaultBookingTemplate}
                  className="clinic-surface border clinic-accent-border-soft clinic-accent-text hover:clinic-accent-bg hover:text-white px-3.5 py-2 rounded-xl text-xs font-bold transition disabled:opacity-40"
                >
                  {savingDefault ? 'جاري الحفظ...' : '⭐ اعتماد لتأكيد الحجوزات تلقائيًا'}
                </button>
              </div>

              {defaultMsg && (
                <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                  ✓ {defaultMsg}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="clinic-card border clinic-border rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold clinic-text flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full clinic-accent-bg text-white inline-flex items-center justify-center text-xs">
                    2
                  </span>
                  اختيار المستلمات ({resolvedRecipients.length})
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-1.5 clinic-main p-1 rounded-xl border clinic-border text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setRecipientTab('today')}
                  className={`py-2 rounded-lg transition ${
                    recipientTab === 'today' ? 'clinic-accent-bg text-white' : 'clinic-text-muted'
                  }`}
                >
                  حجوزات اليوم ({todayRecipients.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecipientTab('patients')}
                  className={`py-2 rounded-lg transition ${
                    recipientTab === 'patients' ? 'clinic-accent-bg text-white' : 'clinic-text-muted'
                  }`}
                >
                  كل المرضى ({allPatientRecipients.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecipientTab('manual')}
                  className={`py-2 rounded-lg transition ${
                    recipientTab === 'manual' ? 'clinic-accent-bg text-white' : 'clinic-text-muted'
                  }`}
                >
                  رقم يدوي
                </button>
              </div>

              {recipientTab === 'manual' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] clinic-text-muted mb-1">رقم الهاتف المصري *</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={manualPhone}
                      onChange={(e) => setManualPhone(e.target.value)}
                      placeholder="010XXXXXXXX"
                      className="w-full clinic-surface border clinic-border rounded-xl p-2.5 text-xs outline-none text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] clinic-text-muted mb-1">اسم المريضة (للمتغيرات)</label>
                    <input
                      type="text"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="مثال: سارة أحمد"
                      className="w-full clinic-surface border clinic-border rounded-xl p-2.5 text-xs outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="ابحثي بالاسم أو الهاتف..."
                      className="flex-1 clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs outline-none"
                    />
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="clinic-surface border clinic-border clinic-accent-hover px-3 py-2 rounded-xl text-[11px] font-bold shrink-0"
                    >
                      تحديد الكل
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y clinic-border border clinic-border rounded-xl clinic-main">
                    {visibleList.length === 0 ? (
                      <p className="p-6 text-center text-xs clinic-text-muted">
                        لا توجد أسماء في هذه القائمة.
                      </p>
                    ) : (
                      visibleList.map((item) => {
                        const checked = selectedPhones.includes(item.phone)
                        return (
                          <label
                            key={item.phone}
                            className={`flex items-center justify-between gap-2 p-3 cursor-pointer hover:clinic-surface transition ${
                              checked ? 'clinic-surface' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePhone(item.phone)}
                                className="w-4 h-4 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold clinic-text truncate">{item.name}</p>
                                <p className="text-[11px] clinic-text-muted" dir="ltr">
                                  {item.phone}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] clinic-accent-text shrink-0">{item.meta}</span>
                          </label>
                        )
                      })
                    )}
                  </div>
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={sending || resolvedRecipients.length === 0}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-xl font-bold text-sm transition disabled:opacity-40 shadow-lg"
              >
                {sending
                  ? 'جاري الإرسال عبر WhatsApp Cloud API...'
                  : `📤 إرسال القالب (${resolvedRecipients.length})`}
              </button>
            </div>

            {sendResults && (
              <div className="clinic-card border clinic-border rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="clinic-text">نتيجة الإرسال</span>
                  <div className="flex gap-2">
                    <span className="text-emerald-400">نجح: {sendResults.sentCount}</span>
                    <span className="text-red-400">فشل: {sendResults.failedCount}</span>
                  </div>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {(sendResults.results || []).map((r, i) => (
                    <div
                      key={i}
                      className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                        r.ok
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-red-500/10 border-red-500/30 text-red-300'
                      }`}
                    >
                      <div className="flex justify-between font-bold">
                        <span>{r.name}</span>
                        <span dir="ltr">{r.phone}</span>
                      </div>
                      {r.ok ? (
                        <p className="text-[11px]">✓ تم قبول الرسالة من Meta (بانتظار التسليم)</p>
                      ) : (
                        <p className="text-[11px]">✕ {r.error}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </main>
  )
}
