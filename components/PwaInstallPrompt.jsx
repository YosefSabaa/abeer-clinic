'use client'

import { useEffect, useState } from 'react'

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [showBanner, setShowBanner] = useState(false)
  const [isIos, setIsIos] = useState(false)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    // تسجيل Service Worker لتفعيل التثبيت كتطبيق (PWA)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    if (isStandalone) {
      setInstalled(true)
      return
    }

    const dismissedAt = Number(localStorage.getItem('pwa_prompt_dismissed_at') || 0)
    if (dismissedAt && Date.now() - dismissedAt < 3 * 24 * 60 * 60 * 1000) {
      return
    }

    const ua = window.navigator.userAgent || ''
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !window.MSStream
    setIsIos(iosDevice)
    if (iosDevice) {
      setShowBanner(true)
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
      setShowBanner(true)
    }

    const handleAppInstalled = () => {
      setInstalled(true)
      setShowBanner(false)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const handleInstallClick = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') {
      setShowBanner(false)
    }
    setDeferredPrompt(null)
  }

  const handleDismiss = () => {
    localStorage.setItem('pwa_prompt_dismissed_at', String(Date.now()))
    setShowBanner(false)
  }

  if (installed || !showBanner) return null

  return (
    <div
      dir="rtl"
      className="fixed bottom-20 sm:bottom-5 right-3 left-3 sm:left-auto sm:right-5 sm:w-80 z-40 clinic-card border clinic-accent-border-soft rounded-2xl p-3.5 shadow-2xl no-print animate-slide-up"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl clinic-accent-bg text-white flex items-center justify-center font-alexandria font-bold text-base shrink-0 shadow-glow">
          ع
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold clinic-text">تثبيت تطبيق العيادة</p>
            <button
              type="button"
              onClick={handleDismiss}
              className="text-xs clinic-text-muted hover:clinic-text px-1"
              aria-label="إغلاق"
            >
              ✕
            </button>
          </div>
          {isIos && !deferredPrompt ? (
            <p className="text-[11px] clinic-text-muted leading-relaxed">
              لتثبيت الموقع كتطبيق على الآيفون: اضغطي زر <strong>المشاركة</strong> بالأسفل ثم{' '}
              <strong>إضافة إلى الشاشة الرئيسية</strong>.
            </p>
          ) : (
            <>
              <p className="text-[11px] clinic-text-muted">
                احجزي موعدك وتابعي روشتاتك بسرعة من الشاشة الرئيسية لجهازك.
              </p>
              <button
                type="button"
                onClick={handleInstallClick}
                className="mt-1.5 w-full clinic-accent-bg text-white py-2 rounded-xl text-xs font-bold hover:opacity-90 transition shadow-glow"
              >
                📲 تثبيت التطبيق الآن
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
