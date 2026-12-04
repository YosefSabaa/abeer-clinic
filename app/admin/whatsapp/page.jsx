'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { formatDateTime12h } from '@/lib/time-format'
import { useClinic } from '@/lib/clinic-context'
import {
  FREE_MONTHLY_SERVICE_LIMIT,
  META_EGYPT_RATES_USD,
  USD_TO_EGP_APPROX,
  normalizePricingCategory,
} from '@/lib/whatsapp/pricing'

function getStatusBadge(status) {
  switch (status) {
    case 'accepted':
      return {
        label: 'مقبولة من Meta',
        short: '◷',
        cls: 'text-amber-300 bg-amber-500/10 border-amber-500/25',
      }
    case 'sent':
      return {
        label: 'تم الإرسال',
        short: '✓',
        cls: 'text-slate-300 bg-white/5 border-white/15',
      }
    case 'delivered':
      return {
        label: 'تم التسليم',
        short: '✓✓',
        cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
      }
    case 'read':
      return {
        label: 'تمت القراءة',
        short: '✓✓',
        cls: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
      }
    case 'failed':
      return {
        label: 'فشل الإرسال',
        short: '!',
        cls: 'text-red-300 bg-red-500/15 border-red-500/30',
      }
    default:
      return {
        label: status || 'قيد الانتظار',
        short: '◷',
        cls: 'clinic-text-muted clinic-surface clinic-border',
      }
  }
}

function getWindowStatus(lastInboundAt) {
  if (!lastInboundAt) {
    return { open: false, remainingLabel: 'لا توجد رسالة واردة من المريض بعد' }
  }
  const diffMs = Date.now() - new Date(lastInboundAt).getTime()
  const windowMs = 24 * 60 * 60 * 1000
  if (diffMs >= windowMs || diffMs < 0) {
    return { open: false, remainingLabel: 'انتهت نافذة الـ 24 ساعة' }
  }
  const remMins = Math.floor((windowMs - diffMs) / 60000)
  const hours = Math.floor(remMins / 60)
  const mins = remMins % 60
  return {
    open: true,
    remainingLabel: `نافذة الرد الحر مفتوحة (${hours}س ${mins}د)`,
  }
}

function MessagePricingTag({ message }) {
  if (message.direction !== 'outgoing') return null
  if (message.status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] bg-white/10 text-white/70">
        لم تُحتسب (فشلت)
      </span>
    )
  }
  if (message.is_free) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
        مجانية • 0 ج.م
      </span>
    )
  }
  const usd = Number(message.estimated_cost_usd) || 0.0036
  const egp = (usd * USD_TO_EGP_APPROX).toFixed(2)
  const cat = message.pricing_category || 'utility'
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
      مدفوعة ({cat}) • ~${usd.toFixed(4)} ({egp} ج.م)
    </span>
  )
}

function WhatsAppInboxInner() {
  const { settings } = useClinic()
  const searchParams = useSearchParams()
  const targetPhone = searchParams.get('phone') || ''
  const targetName = searchParams.get('name') || ''
  const autoOpenedRef = useRef(false)
  const messagesEndRef = useRef(null)

  const [authenticated, setAuthenticated] = useState(null)
  const [loading, setLoading] = useState(true)
  const [conversations, setConversations] = useState([])
  const [selected, setSelected] = useState(null)
  const [messages, setMessages] = useState([])
  const [monthlyServiceCount, setMonthlyServiceCount] = useState(0)
  const [metaStatus, setMetaStatus] = useState(null)
  const [templates, setTemplates] = useState([])
  const [patients, setPatients] = useState([])

  // Sidebar filters & New Chat modal
  const [searchQuery, setSearchQuery] = useState('')
  const [convFilter, setConvFilter] = useState('all') // 'all' | 'unread' | 'open24'
  const [showNewChatModal, setShowNewChatModal] = useState(false)
  const [showDiagnostics, setShowDiagnostics] = useState(false)
  const [subscribingWaba, setSubscribingWaba] = useState(false)
  const [newPhone, setNewPhone] = useState('')
  const [newName, setNewName] = useState('')
  const [creatingChat, setCreatingChat] = useState(false)

  // Composer state
  const [composerMode, setComposerMode] = useState('text') // 'text' | 'template' | 'media'
  const [text, setText] = useState('')
  const [mediaType, setMediaType] = useState('image')
  const [mediaUrl, setMediaUrl] = useState('')
  const [mediaCaption, setMediaCaption] = useState('')
  const [selectedTplKey, setSelectedTplKey] = useState('')
  const [tplParams, setTplParams] = useState([])
  const [tplButtonParams, setTplButtonParams] = useState([])

  const [sending, setSending] = useState(false)
  const [runningCron, setRunningCron] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadConversations = useCallback(async () => {
    const response = await fetch('/api/whatsapp/conversations', { cache: 'no-store' })
    if (response.status === 401) {
      setAuthenticated(false)
      return []
    }
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'تعذر تحميل المحادثات')
    setAuthenticated(true)
    const list = result.conversations || []
    setConversations(list)
    setMonthlyServiceCount(Number(result.monthlyServiceCount) || 0)
    return list
  }, [])

  const loadMessages = useCallback(async (conversationId) => {
    if (!conversationId) return
    const response = await fetch(
      `/api/whatsapp/conversations?conversation_id=${encodeURIComponent(conversationId)}`,
      { cache: 'no-store' }
    )
    if (response.status === 401) {
      setAuthenticated(false)
      return
    }
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'تعذر تحميل الرسائل')
    setMessages(result.messages || [])
  }, [])

  const loadMetaInfo = useCallback(async () => {
    try {
      const [statusRes, tplRes, dashRes] = await Promise.all([
        fetch('/api/whatsapp/status', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
        fetch('/api/whatsapp/templates', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
        fetch('/api/admin/dashboard', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      ])
      if (statusRes) setMetaStatus(statusRes)
      if (tplRes?.templates) {
        const approved = tplRes.templates.filter(
          (t) => t.status === 'APPROVED' || t.status === 'LOCAL_DEFAULT'
        )
        setTemplates(approved.length > 0 ? approved : tplRes.templates)
      }
      if (dashRes?.patients) setPatients(dashRes.patients)
    } catch {
      // ignore background meta info errors
    }
  }, [])

  const openConversation = useCallback(
    async (conversation) => {
      setSelected(conversation)
      setMessages([])
      setError('')
      setNotice('')
      const win = getWindowStatus(conversation?.last_inbound_at)
      setComposerMode(win.open ? 'text' : 'template')
      try {
        await loadMessages(conversation.id)
        if (conversation.unread_count > 0) {
          await fetch('/api/whatsapp/mark-read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ conversationId: conversation.id }),
          })
          await loadConversations()
        }
      } catch (err) {
        setError(err.message)
      }
    },
    [loadConversations, loadMessages]
  )

  useEffect(() => {
    fetch('/api/admin/session', { cache: 'no-store' })
      .then((res) => res.json())
      .then(async (data) => {
        setAuthenticated(Boolean(data.authenticated))
        if (data.authenticated) {
          await Promise.all([loadConversations(), loadMetaInfo()])
        }
      })
      .catch(() => setAuthenticated(false))
      .finally(() => setLoading(false))
  }, [loadConversations, loadMetaInfo])

  useEffect(() => {
    if (!authenticated || !targetPhone || autoOpenedRef.current) return
    autoOpenedRef.current = true

    fetch('/api/whatsapp/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: targetPhone, patientName: targetName }),
    })
      .then((res) => res.json())
      .then(async (res) => {
        if (res?.conversation) {
          await loadConversations()
          await openConversation(res.conversation)
        }
      })
      .catch((err) => setError(err.message || 'تعذر فتح محادثة المريض'))
  }, [authenticated, targetPhone, targetName, loadConversations, openConversation])

  useEffect(() => {
    if (!authenticated) return
    const timer = setInterval(() => {
      loadConversations().catch(() => {})
    }, 5000)
    return () => clearInterval(timer)
  }, [authenticated, loadConversations])

  useEffect(() => {
    if (!selected?.id) return
    const timer = setInterval(() => {
      loadMessages(selected.id).catch(() => {})
    }, 3000)
    return () => clearInterval(timer)
  }, [selected?.id, loadMessages])

  // تحديث بيانات المحادثة المختارة عند تحديث القائمة
  useEffect(() => {
    if (!selected?.id) return
    const fresh = conversations.find((c) => c.id === selected.id)
    if (fresh && fresh.last_inbound_at !== selected.last_inbound_at) {
      setSelected(fresh)
    }
  }, [conversations, selected])

  // تهيئة القالب المختار عند فتح وضع القالب
  const activeTemplate = useMemo(
    () => templates.find((t) => `${t.name}__${t.language}` === selectedTplKey) || templates[0] || null,
    [templates, selectedTplKey]
  )

  useEffect(() => {
    if (!activeTemplate) return
    if (!selectedTplKey) {
      setSelectedTplKey(`${activeTemplate.name}__${activeTemplate.language}`)
    }
    const doctorName = settings?.doctor_profile?.name_ar || 'دكتورة عبير الدالي'
    const patientName = selected?.patient_name || 'مريضتنا الكريمة'
    const defaultVals = {
      customer_name: patientName,
      patient_name: patientName,
      name: patientName,
      doctor_name: doctorName,
      '1': patientName,
      '2': doctorName,
    }
    setTplParams(
      (activeTemplate.variables || []).map((v) => ({
        name: v,
        value: defaultVals[v] || activeTemplate.examplesMap?.[v] || '',
      }))
    )
    setTplButtonParams(
      (activeTemplate.buttons || [])
        .filter((b) => b.type === 'URL' && b.hasDynamicUrl)
        .map((b) => ({
          index: b.index,
          subType: 'url',
          value: '',
        }))
    )
  }, [activeTemplate, selected?.patient_name, settings?.doctor_profile?.name_ar, selectedTplKey])

  const windowStatus = useMemo(
    () => getWindowStatus(selected?.last_inbound_at),
    [selected?.last_inbound_at]
  )

  // حساب السعر المتوقع للرسالة الحالية قبل الإرسال
  const composerPricingPreview = useMemo(() => {
    if (composerMode === 'template') {
      const cat = normalizePricingCategory(activeTemplate?.category || 'UTILITY', true)
      const usd = META_EGYPT_RATES_USD[cat] ?? META_EGYPT_RATES_USD.utility
      const egp = (usd * USD_TO_EGP_APPROX).toFixed(2)
      return {
        isFree: false,
        label: `مدفوعة (قالب ${cat.toUpperCase()}) • ~$${usd.toFixed(4)} (~${egp} ج.م)`,
        hint: 'تُخصم فقط عند تأكيد التسليم لمستلم الرسالة',
      }
    }
    const remainingFree = Math.max(0, FREE_MONTHLY_SERVICE_LIMIT - monthlyServiceCount)
    if (remainingFree > 0) {
      return {
        isFree: true,
        label: `مجانية (0.00 ج.م)`,
        hint: `متبقي ${remainingFree} رسالة خدمة عملاء مجانية هذا الشهر`,
      }
    }
    return {
      isFree: false,
      label: `مدفوعة (رد خدمة عملاء) • ~$0.0036 (~0.18 ج.م)`,
      hint: 'تم استنفاد الـ 1,000 رد المجاني الشهري',
    }
  }, [composerMode, activeTemplate?.category, monthlyServiceCount])

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return conversations.filter((c) => {
      if (convFilter === 'unread' && !(c.unread_count > 0)) return false
      if (convFilter === 'open24' && !getWindowStatus(c.last_inbound_at).open) return false
      if (!q) return true
      return (
        c.patient_name?.toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q) ||
        c.last_message?.toLowerCase().includes(q)
      )
    })
  }, [conversations, convFilter, searchQuery])

  async function handleStartNewChat(e) {
    e.preventDefault()
    if (!newPhone.trim() || creatingChat) return
    setCreatingChat(true)
    setError('')
    try {
      const res = await fetch('/api/whatsapp/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: newPhone.trim(),
          patientName: newName.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'تعذر إنشاء المحادثة')
      setShowNewChatModal(false)
      setNewPhone('')
      setNewName('')
      await loadConversations()
      if (data.conversation) {
        await openConversation(data.conversation)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setCreatingChat(false)
    }
  }

  async function handleSend(e) {
    e.preventDefault()
    if (!selected || sending) return
    setSending(true)
    setError('')
    setNotice('')

    try {
      let payload
      if (composerMode === 'template') {
        if (!activeTemplate) throw new Error('يرجى اختيار قالب أولاً')
        let renderedPreview = activeTemplate.bodyText || ''
        for (const p of tplParams) {
          if (p.name) {
            renderedPreview = renderedPreview.replace(
              new RegExp(`\\{\\{\\s*${String(p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'g'),
              p.value || ''
            )
          }
        }
        payload = {
          conversationId: selected.id,
          mode: 'template',
          templateName: activeTemplate.name,
          languageCode: activeTemplate.language || 'ar_EG',
          parameterMode: activeTemplate.parameterMode || 'none',
          parameters: tplParams,
          buttonParams: tplButtonParams.filter((b) => b.value?.trim()),
          renderedPreview,
          templateCategory: activeTemplate.category || 'UTILITY',
        }
      } else if (composerMode === 'media') {
        payload = {
          conversationId: selected.id,
          mode: 'media',
          mediaType,
          mediaUrl: mediaUrl.trim(),
          caption: mediaCaption.trim(),
        }
      } else {
        if (!text.trim()) return
        payload = {
          conversationId: selected.id,
          mode: 'text',
          text: text.trim(),
        }
      }

      const response = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json()

      if (!response.ok) {
        if (result.code === 'TEMPLATE_REQUIRED') {
          setComposerMode('template')
        }
        throw new Error(result.error || 'فشل إرسال الرسالة')
      }

      setText('')
      setMediaUrl('')
      setMediaCaption('')
      setNotice(result.message || 'تم إرسال الرسالة بنجاح')
      await Promise.all([loadMessages(selected.id), loadConversations(), loadMetaInfo()])
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  async function handleSubscribeWaba() {
    setSubscribingWaba(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/whatsapp/status', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'فشل تفعيل الاشتراك')
      setNotice(data.message)
      await loadMetaInfo()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubscribingWaba(false)
    }
  }

  async function handleRunAutomationsNow() {
    setRunningCron(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/cron/whatsapp-automations', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'تعذر تشغيل المهام التلقائية')
      const r = data.summary?.reminders?.sent || 0
      const s = data.summary?.surveys?.sent || 0
      setNotice(`تم فحص المهام التلقائية: إرسال ${r} تذكير قبل الموعد و ${s} استطلاع رأي بعد الكشف.`)
      await loadConversations()
    } catch (err) {
      setError(err.message)
    } finally {
      setRunningCron(false)
    }
  }

  if (loading || authenticated === null) {
    return (
      <main className="min-h-screen clinic-main grid place-items-center text-sm">
        <div className="w-8 h-8 border-2 clinic-spinner rounded-full animate-spin" />
      </main>
    )
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen clinic-main grid place-items-center p-6">
        <div className="text-center space-y-3 clinic-card border clinic-border rounded-3xl p-8 max-w-sm w-full">
          <p className="text-sm font-bold clinic-text">يجب تسجيل الدخول إلى لوحة التحكم أولاً.</p>
          <Link href="/admin" className="inline-block clinic-accent-bg text-white px-5 py-2.5 rounded-xl text-xs font-bold">
            الانتقال إلى لوحة التحكم
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main dir="rtl" className="min-h-screen clinic-main flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 clinic-card/95 backdrop-blur border-b clinic-border px-3 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-base shrink-0 shadow">
              💬
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-alexandria font-bold clinic-text truncate">
                  لوحة واتساب العيادة
                </h1>
                {metaStatus && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                      metaStatus.connected
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-red-500/15 text-red-400 border-red-500/30'
                    }`}
                  >
                    {metaStatus.connected
                      ? `● متصل بـ Meta (${metaStatus.metaPhone?.quality_rating || 'GREEN'})`
                      : '● غير متصل بـ Meta'}
                  </span>
                )}
              </div>
              {metaStatus?.monthlyStats && (
                <p className="text-[11px] clinic-text-muted mt-0.5 truncate">
                  المجاني المتبقي هذا الشهر: <strong>{metaStatus.monthlyStats.freeServiceRemaining}</strong>/{FREE_MONTHLY_SERVICE_LIMIT} •
                  التكلفة التقديرية للشهر:{' '}
                  <strong className="clinic-accent-text">
                    ${metaStatus.monthlyStats.estimatedCostUsd} (~{metaStatus.monthlyStats.estimatedCostEgp} ج.م)
                  </strong>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowNewChatModal(true)}
              className="clinic-accent-bg text-white px-3 py-2 rounded-xl text-xs font-bold shadow-glow hover:opacity-90 transition"
            >
              + محادثة جديدة
            </button>
            <button
              type="button"
              onClick={() => {
                loadMetaInfo()
                setShowDiagnostics(true)
              }}
              className={`border px-3 py-2 rounded-xl text-xs font-bold transition ${
                metaStatus?.wabaSubscribed === false
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'clinic-surface clinic-border clinic-accent-hover'
              }`}
            >
              🔧 تشخيص الويب هوك
            </button>
            <button
              type="button"
              onClick={handleRunAutomationsNow}
              disabled={runningCron}
              className="clinic-surface border clinic-border clinic-accent-hover px-3 py-2 rounded-xl text-xs font-bold transition disabled:opacity-50"
              title="فحص وإرسال تذكيرات قبل ساعة واستطلاعات الرأي بعد ساعتين"
            >
              {runningCron ? 'جاري الفحص...' : '⚡ تشغيل التذكير والاستطلاع'}
            </button>
            <Link
              href="/admin/whatsapp/templates"
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-xl text-xs font-bold transition"
            >
              📤 القوالب
            </Link>
            <Link
              href="/admin"
              className="clinic-surface border clinic-border hover:clinic-card px-3 py-2 rounded-xl text-xs font-bold transition"
            >
              ← لوحة التحكم
            </Link>
          </div>
        </div>
      </header>

      {/* Alerts */}
      {(error || notice) && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 pt-3 space-y-2">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300 flex items-center justify-between gap-2">
              <span><strong>تنبيه:</strong> {error}</span>
              <button type="button" onClick={() => setError('')} className="font-bold px-2">✕</button>
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center justify-between gap-2">
              <span>✓ {notice}</span>
              <button type="button" onClick={() => setNotice('')} className="font-bold px-2">✕</button>
            </div>
          )}
        </div>
      )}

      {/* Main Split Container */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 min-h-0">
        <div className="grid grid-cols-1 md:grid-cols-[340px_1fr] gap-4 h-[calc(100vh-145px)] min-h-[540px]">
          {/* Sidebar: Conversations List (Hidden on mobile when chat is selected) */}
          <aside
            className={`rounded-2xl border clinic-border clinic-card flex flex-col overflow-hidden ${
              selected ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="p-3.5 border-b clinic-border space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm clinic-text">
                  المحادثات ({filteredConversations.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewChatModal(true)}
                  className="text-[11px] clinic-accent-text font-bold hover:underline"
                >
                  + رقم جديد
                </button>
              </div>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحثي بالاسم أو رقم الهاتف..."
                className="w-full clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs clinic-text outline-none"
              />

              <div className="grid grid-cols-3 gap-1 clinic-main p-1 rounded-xl border clinic-border text-[10px] font-bold">
                {[
                  { id: 'all', label: 'الكل' },
                  { id: 'unread', label: 'غير مقروء' },
                  { id: 'open24', label: 'رد حر 24س' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setConvFilter(tab.id)}
                    className={`py-1.5 rounded-lg transition ${
                      convFilter === tab.id ? 'clinic-accent-bg text-white' : 'clinic-text-muted'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y clinic-border">
              {filteredConversations.map((conv) => {
                const win = getWindowStatus(conv.last_inbound_at)
                const isSelected = selected?.id === conv.id
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => openConversation(conv)}
                    className={`w-full text-right p-3.5 hover:clinic-surface transition flex items-start gap-3 ${
                      isSelected ? 'clinic-surface border-s-2 clinic-accent-border' : ''
                    }`}
                  >
                    <div className="relative w-10 h-10 rounded-full clinic-accent-bg text-white flex items-center justify-center font-bold text-sm shrink-0">
                      {(conv.patient_name || conv.phone || 'م').charAt(0)}
                      <span
                        title={win.remainingLabel}
                        className={`absolute -bottom-0.5 -end-0.5 w-3 h-3 rounded-full border-2 border-[var(--bg-card)] ${
                          win.open ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs clinic-text truncate">
                          {conv.patient_name || conv.phone}
                        </span>
                        {conv.unread_count > 0 && (
                          <span className="rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-bold shrink-0">
                            {conv.unread_count}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] clinic-text-muted truncate mt-1">
                        {conv.last_message || 'محادثة جديدة — ابدئي بإرسال قالب'}
                      </p>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-[10px] clinic-text-muted font-mono" dir="ltr">
                          {conv.phone}
                        </span>
                        <span
                          className={`text-[9px] font-bold ${
                            win.open ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {win.open ? 'رد حر مجاني' : 'قالب فقط'}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })}

              {filteredConversations.length === 0 && (
                <div className="p-8 text-center space-y-3">
                  <p className="clinic-text-muted text-xs">لا توجد محادثات مطابقة</p>
                  <button
                    type="button"
                    onClick={() => setShowNewChatModal(true)}
                    className="clinic-accent-soft border px-3.5 py-2 rounded-xl text-xs font-bold"
                  >
                    + بدء محادثة جديدة
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* Active Chat Area */}
          <section
            className={`rounded-2xl border clinic-border clinic-card flex flex-col overflow-hidden ${
              !selected ? 'hidden md:flex' : 'flex'
            }`}
          >
            {!selected ? (
              <div className="flex-1 grid place-items-center p-6 text-center space-y-3">
                <div className="space-y-2">
                  <div className="w-16 h-16 mx-auto rounded-2xl clinic-surface border clinic-border flex items-center justify-center text-3xl">
                    💬
                  </div>
                  <p className="text-sm font-bold clinic-text">اختاري محادثة للبدء</p>
                  <p className="text-xs clinic-text-muted max-w-xs">
                    يمكنك أيضًا الضغط على «+ محادثة جديدة» لبدء محادثة مع أي رقم هاتف لا توجد له رسائل سابقة.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Chat Header */}
                <div className="p-3.5 sm:p-4 border-b clinic-border flex flex-wrap items-center justify-between gap-2 clinic-surface">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="md:hidden w-8 h-8 rounded-xl clinic-card border clinic-border flex items-center justify-center text-xs font-bold shrink-0"
                    >
                      →
                    </button>
                    <div className="min-w-0">
                      <h2 className="font-bold text-sm clinic-text truncate">
                        {selected.patient_name || selected.phone}
                      </h2>
                      <p className="text-[11px] clinic-text-muted font-mono" dir="ltr">
                        +{selected.phone}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] px-2.5 py-1 rounded-full font-bold border ${
                        windowStatus.open
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {windowStatus.remainingLabel}
                    </span>
                  </div>
                </div>

                {/* Messages Feed */}
                <div className="flex-1 p-3.5 sm:p-4 space-y-3 overflow-y-auto clinic-main">
                  {messages.map((msg) => {
                    const isOutgoing = msg.direction === 'outgoing'
                    const st = getStatusBadge(msg.status)

                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isOutgoing ? 'justify-start' : 'justify-end'}`}
                      >
                        <div
                          className={`max-w-[88%] sm:max-w-[75%] rounded-2xl p-3.5 text-xs space-y-2 shadow-sm ${
                            isOutgoing
                              ? 'bg-emerald-950/85 text-white border border-emerald-500/25'
                              : 'clinic-card clinic-text border clinic-border'
                          }`}
                        >
                          {msg.message_type === 'template' && (
                            <span className="inline-block text-[9px] px-2 py-0.5 rounded-md bg-white/10 text-emerald-200 font-bold">
                              📋 قالب {msg.template_name ? `(${msg.template_name})` : ''}
                            </span>
                          )}

                          {msg.media_url && msg.message_type === 'audio' && (
                            <audio
                              controls
                              preload="none"
                              src={msg.media_url}
                              className="w-full min-w-[220px] max-w-[280px] h-9"
                            />
                          )}

                          {msg.media_url && msg.message_type === 'sticker' && (
                            <img
                              src={msg.media_url}
                              alt="ملصق"
                              className="w-28 h-28 object-contain rounded-xl"
                            />
                          )}

                          {msg.media_url && msg.message_type === 'image' && (
                            <a href={msg.media_url} target="_blank" rel="noopener noreferrer" className="block">
                              <img
                                src={msg.media_url}
                                alt="صورة"
                                className="max-w-[240px] rounded-xl border border-white/10"
                              />
                            </a>
                          )}

                          {msg.media_url && msg.message_type === 'video' && (
                            <video
                              controls
                              preload="none"
                              src={msg.media_url}
                              className="max-w-[260px] rounded-xl"
                            />
                          )}

                          {msg.media_url && msg.message_type === 'document' && (
                            <a
                              href={msg.media_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold"
                            >
                              📄 فتح / تحميل الملف
                            </a>
                          )}

                          {!(msg.media_url && (msg.message_type === 'sticker' || msg.message_type === 'audio')) && (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {msg.content}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                            <span className="text-[10px] opacity-65">
                              {formatDateTime12h(msg.created_at, 'ar')}
                            </span>

                            {isOutgoing && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <MessagePricingTag message={msg} />
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${st.cls}`}
                                  title={
                                    msg.status_at
                                      ? `آخر تحديث: ${formatDateTime12h(msg.status_at, 'ar')}`
                                      : ''
                                  }
                                >
                                  <span>{st.short}</span>
                                  <span>{st.label}</span>
                                </span>
                              </div>
                            )}
                          </div>

                          {isOutgoing && msg.status === 'failed' && (
                            <div className="rounded-xl border border-red-500/30 bg-red-950/60 p-2.5 text-[11px] space-y-1 text-red-200">
                              <p className="font-bold text-red-300">سبب الفشل من Meta:</p>
                              {msg.error_code && <p>كود الخطأ: {msg.error_code}</p>}
                              {msg.error_message && <p>{msg.error_message}</p>}
                              {msg.error_details && <p className="opacity-80">{msg.error_details}</p>}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}

                  {messages.length === 0 && (
                    <div className="text-center py-12 space-y-2">
                      <p className="text-xs font-bold clinic-text">لا توجد رسائل في هذه المحادثة بعد</p>
                      <p className="text-[11px] clinic-text-muted">
                        لبدء التواصل مع رقم جديد لأول مرة، اختاري قالبًا معتمدًا من الأسفل واضغطي إرسال.
                      </p>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Multi-Mode Smart Composer */}
                <form onSubmit={handleSend} className="p-3 sm:p-4 border-t clinic-border clinic-card space-y-3">
                  {/* Mode Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl clinic-main border clinic-border p-1 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setComposerMode('text')}
                        className={`px-3 py-1.5 rounded-lg transition ${
                          composerMode === 'text'
                            ? 'clinic-accent-bg text-white'
                            : 'clinic-text-muted'
                        }`}
                      >
                        💬 رسالة نصية
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMode('template')}
                        className={`px-3 py-1.5 rounded-lg transition ${
                          composerMode === 'template'
                            ? 'bg-emerald-600 text-white'
                            : 'clinic-text-muted'
                        }`}
                      >
                        📋 قالب Meta (يعمل دائمًا)
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMode('media')}
                        className={`px-3 py-1.5 rounded-lg transition ${
                          composerMode === 'media'
                            ? 'clinic-accent-bg text-white'
                            : 'clinic-text-muted'
                        }`}
                      >
                        📎 صورة / ملف
                      </button>
                    </div>

                    {/* Live Pricing Preview Badge */}
                    <div
                      className={`text-[10px] px-2.5 py-1 rounded-lg border font-bold ${
                        composerPricingPreview.isFree
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}
                      title={composerPricingPreview.hint}
                    >
                      {composerPricingPreview.label}
                    </div>
                  </div>

                  {/* Mode A: Free-form text */}
                  {composerMode === 'text' && (
                    !windowStatus.open ? (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
                        <span>
                          انتهت نافذة الرد الحر (24 ساعة) أو لم يراسلنا المريض بعد. للإرسال الآن استخدمي قالب Meta المعتمد.
                        </span>
                        <button
                          type="button"
                          onClick={() => setComposerMode('template')}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0"
                        >
                          الانتقال لإرسال قالب ←
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          placeholder="اكتبي رسالتك للمريضة (مجانية خلال نافذة الـ 24 ساعة)..."
                          className="flex-1 min-w-0 rounded-xl clinic-surface border clinic-border px-4 py-2.5 text-xs clinic-text outline-none"
                        />
                        <button
                          type="submit"
                          disabled={sending || !text.trim()}
                          className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-xs font-bold disabled:opacity-40 shrink-0"
                        >
                          {sending ? 'جاري الإرسال...' : 'إرسال'}
                        </button>
                      </div>
                    )
                  )}

                  {/* Mode B: Meta Template (Works in ALL cases) */}
                  {composerMode === 'template' && (
                    <div className="space-y-2.5 clinic-main border clinic-border rounded-2xl p-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={selectedTplKey}
                          onChange={(e) => setSelectedTplKey(e.target.value)}
                          className="clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs clinic-text outline-none"
                        >
                          {templates.map((t) => (
                            <option key={`${t.name}__${t.language}`} value={`${t.name}__${t.language}`}>
                              {t.name} ({t.language} · {t.category})
                            </option>
                          ))}
                        </select>
                        <div className="text-[11px] clinic-text-muted flex items-center">
                          {composerPricingPreview.hint}
                        </div>
                      </div>

                      {activeTemplate?.bodyText && (
                        <p className="text-[11px] clinic-text-secondary clinic-surface border clinic-border rounded-xl p-2.5 whitespace-pre-line max-h-24 overflow-y-auto">
                          {activeTemplate.bodyText}
                        </p>
                      )}

                      {tplParams.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {tplParams.map((p, idx) => (
                            <input
                              key={idx}
                              type="text"
                              value={p.value}
                              onChange={(e) =>
                                setTplParams((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                                )
                              }
                              placeholder={`قيمة المتغير {{${p.name}}}`}
                              className="clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs clinic-text outline-none"
                            />
                          ))}
                        </div>
                      )}

                      {tplButtonParams.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {tplButtonParams.map((bp, idx) => (
                            <input
                              key={idx}
                              type="text"
                              dir="ltr"
                              value={bp.value}
                              onChange={(e) =>
                                setTplButtonParams((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                                )
                              }
                              placeholder={`متغير زر الرابط #${bp.index} (مثال: كود التذكرة)`}
                              className="clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs clinic-text outline-none text-left"
                            />
                          ))}
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={sending || !activeTemplate}
                          className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-xs font-bold disabled:opacity-40"
                        >
                          {sending ? 'جاري الإرسال...' : '📤 إرسال القالب الآن'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Mode C: Media URL */}
                  {composerMode === 'media' && (
                    !windowStatus.open ? (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                        إرسال الوسائط الحرة متاح فقط داخل نافذة الـ 24 ساعة.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <select
                          value={mediaType}
                          onChange={(e) => setMediaType(e.target.value)}
                          className="sm:col-span-2 clinic-surface border clinic-border rounded-xl px-2.5 py-2 text-xs clinic-text outline-none"
                        >
                          <option value="image">صورة</option>
                          <option value="document">ملف PDF</option>
                        </select>
                        <input
                          type="url"
                          dir="ltr"
                          required
                          value={mediaUrl}
                          onChange={(e) => setMediaUrl(e.target.value)}
                          placeholder="https://... رابط مباشر للملف أو الصورة"
                          className="sm:col-span-5 clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs clinic-text outline-none text-left"
                        />
                        <input
                          type="text"
                          value={mediaCaption}
                          onChange={(e) => setMediaCaption(e.target.value)}
                          placeholder="تعليق (اختياري)"
                          className="sm:col-span-3 clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs clinic-text outline-none"
                        />
                        <button
                          type="submit"
                          disabled={sending || !mediaUrl.trim()}
                          className="sm:col-span-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2 text-xs font-bold disabled:opacity-40"
                        >
                          {sending ? '...' : 'إرسال'}
                        </button>
                      </div>
                    )
                  )}
                </form>
              </>
            )}
          </section>
        </div>
      </div>

      {/* Modal: Webhook & Meta Connection Diagnostics */}
      {showDiagnostics && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="clinic-card border clinic-border rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-alexandria font-bold text-base clinic-text">
                🔧 تشخيص الويب هوك وحالة الرسائل
              </h3>
              <button
                type="button"
                onClick={() => setShowDiagnostics(false)}
                className="w-8 h-8 rounded-xl clinic-surface border clinic-border flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="clinic-main border clinic-border rounded-xl p-3 space-y-1">
                <span className="clinic-text-muted block text-[10px]">رابط Webhook المطلوب في Meta:</span>
                <code className="block font-mono text-[11px] clinic-accent-text break-all" dir="ltr">
                  {typeof window !== 'undefined' ? `${window.location.origin}/api/whatsapp/webhook` : '/api/whatsapp/webhook'}
                </code>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="clinic-main border clinic-border rounded-xl p-3">
                  <span className="text-[10px] clinic-text-muted block">WHATSAPP_APP_SECRET</span>
                  <strong className={metaStatus?.hasAppSecret ? 'text-emerald-400' : 'text-red-400'}>
                    {metaStatus?.hasAppSecret ? '✓ مضبوط' : '✕ غير مضبوط'}
                  </strong>
                </div>
                <div className="clinic-main border clinic-border rounded-xl p-3">
                  <span className="text-[10px] clinic-text-muted block">WHATSAPP_VERIFY_TOKEN</span>
                  <strong className={metaStatus?.hasVerifyToken ? 'text-emerald-400' : 'text-red-400'}>
                    {metaStatus?.hasVerifyToken ? '✓ مضبوط' : '✕ غير مضبوط'}
                  </strong>
                </div>
              </div>

              <div className="clinic-main border clinic-border rounded-xl p-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] clinic-text-muted block">اشتراك التطبيق في حساب واتساب (WABA subscribed_apps)</span>
                  <strong className={metaStatus?.wabaSubscribed ? 'text-emerald-400' : 'text-amber-300'}>
                    {metaStatus?.wabaSubscribed ? '✓ مفعل' : '⚠ غير مفعل أو غير معروف'}
                  </strong>
                </div>
                <button
                  type="button"
                  disabled={subscribingWaba}
                  onClick={handleSubscribeWaba}
                  className="clinic-accent-bg text-white px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 disabled:opacity-50"
                >
                  {subscribingWaba ? 'جاري التفعيل...' : 'تفعيل الاشتراك الآن'}
                </button>
              </div>

              <div className="clinic-main border clinic-border rounded-xl p-3 space-y-2">
                <span className="font-bold clinic-text block">آخر طلبات Webhook الواصلة من Meta:</span>
                {(!metaStatus?.recentWebhookLogs || metaStatus.recentWebhookLogs.length === 0) ? (
                  <p className="text-[11px] text-amber-300 leading-relaxed">
                    لم يصل أي طلب من Meta إلى السيرفر حتى الآن. تأكدي من وضع رابط الموقع المنشور (HTTPS) في Meta App → WhatsApp → Configuration → Webhook وتفعيل حقل <strong>messages</strong>.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {metaStatus.recentWebhookLogs.map((log) => (
                      <div
                        key={log.id}
                        className="clinic-surface border clinic-border rounded-lg p-2 text-[11px] flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className={`font-bold ${log.http_status === 200 ? 'text-emerald-400' : 'text-red-400'}`}>
                            [{log.http_status}] {log.event_type}
                          </span>
                          {log.details && <p className="clinic-text-muted text-[10px]">{log.details}</p>}
                        </div>
                        <span className="text-[10px] clinic-text-muted shrink-0" dir="ltr">
                          {new Date(log.created_at).toLocaleTimeString('ar-EG')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Start New Conversation with Any Phone Number */}
      {showNewChatModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="clinic-card border clinic-border rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-alexandria font-bold text-base clinic-text">
                بدء محادثة واتساب جديدة
              </h3>
              <button
                type="button"
                onClick={() => setShowNewChatModal(false)}
                className="w-8 h-8 rounded-xl clinic-surface border clinic-border flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleStartNewChat} className="space-y-3">
              <div>
                <label className="block text-[11px] clinic-text-muted mb-1">
                  رقم الهاتف (مصري أو دولي) *
                </label>
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="010XXXXXXXX أو 2010XXXXXXXX"
                  className="w-full clinic-surface border clinic-border rounded-xl p-3 text-xs clinic-text outline-none text-left"
                />
              </div>

              <div>
                <label className="block text-[11px] clinic-text-muted mb-1">
                  اسم المريضة (اختياري)
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثال: سارة أحمد"
                  className="w-full clinic-surface border clinic-border rounded-xl p-3 text-xs clinic-text outline-none"
                />
              </div>

              {patients.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-[10px] clinic-text-muted">أو اختاري من المرضى المسجلين:</span>
                  <div className="max-h-36 overflow-y-auto border clinic-border rounded-xl divide-y clinic-border clinic-main">
                    {patients.slice(0, 15).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setNewPhone(p.phone)
                          setNewName(p.name)
                        }}
                        className="w-full px-3 py-2 text-right hover:clinic-surface flex items-center justify-between text-xs"
                      >
                        <span className="font-bold clinic-text">{p.name}</span>
                        <span className="clinic-text-muted font-mono" dir="ltr">{p.phone}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={creatingChat || !newPhone.trim()}
                className="w-full clinic-accent-bg text-white py-3 rounded-xl text-xs font-bold hover:opacity-90 transition disabled:opacity-40 shadow-glow"
              >
                {creatingChat ? 'جاري الفتح...' : 'فتح المحادثة الآن'}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}

export default function WhatsAppAdminPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen clinic-main grid place-items-center text-sm">
          جاري التحميل...
        </main>
      }
    >
      <WhatsAppInboxInner />
    </Suspense>
  )
}
