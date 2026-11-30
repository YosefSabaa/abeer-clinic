'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function TicketLookupPage() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    const clean = code.trim()
    if (!clean) {
      setError('يرجى إدخال كود الحجز أولًا (مثال: CL-20261130-001)')
      return
    }
    setError('')
    router.push(`/ticket/${encodeURIComponent(clean)}`)
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5 shadow-2xl">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl clinic-accent-bg text-white flex items-center justify-center text-xl">
            🎟️
          </div>
          <h1 className="text-xl font-alexandria font-bold">عرض تذكرة الحجز</h1>
          <p className="text-xs text-slate-400">
            أدخلي رقم الحجز الموجود في رسالة التأكيد لعرض تذكرتك أو طباعتها
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1.5 font-medium">
              كود الحجز
            </label>
            <input
              type="text"
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="CL-20261130-001"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-white/50"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            className="w-full clinic-accent-bg text-white py-3 rounded-xl text-sm font-bold hover:opacity-90 transition"
          >
            عرض التذكرة
          </button>
        </form>

        <div className="flex gap-2 pt-2 border-t border-slate-800">
          <Link
            href="/patient"
            className="flex-1 bg-slate-800 text-slate-200 py-2.5 rounded-xl text-xs font-bold text-center hover:bg-slate-700 transition"
          >
            ملفي الطبي
          </Link>
          <Link
            href="/booking"
            className="flex-1 bg-slate-800 text-slate-200 py-2.5 rounded-xl text-xs font-bold text-center hover:bg-slate-700 transition"
          >
            حجز موعد جديد
          </Link>
        </div>
      </div>
    </main>
  )
}
