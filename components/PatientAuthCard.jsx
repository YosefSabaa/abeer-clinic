'use client'

import { useMemo, useState } from 'react'
import { cleanDigitsOnly, parseEgyptianNationalId } from '@/lib/egypt-national-id'

/**
 * نموذج موحد لإنشاء حساب مريضة / تسجيل الدخول / إعادة تعيين كلمة المرور
 * - تسجيل الدخول: رقم الهاتف + كلمة المرور (أرقام فقط)
 * - إنشاء الحساب: الاسم + رقم الهاتف + الرقم القومي (14 رقم) + الحالة الاجتماعية + كلمة مرور (أرقام فقط)
 * - إعادة تعيين كلمة المرور: رقم الهاتف + الرقم القومي (14 رقم) + كلمة مرور جديدة (أرقام فقط)
 */
export default function PatientAuthCard({
  onAuthSuccess,
  initialMode = 'login',
  compact = false,
  doctorName = 'دكتورة عبير الدالي',
}) {
  const [mode, setMode] = useState(initialMode) // 'login' | 'register' | 'reset'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  // Login fields
  const [loginPhone, setLoginPhone] = useState('')
  const [loginPassword, setLoginPassword] = useState('')

  // Register fields
  const [regName, setRegName] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regNationalId, setRegNationalId] = useState('')
  const [regMaritalStatus, setRegMaritalStatus] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regConfirmPassword, setRegConfirmPassword] = useState('')

  // Reset password fields
  const [resetPhone, setResetPhone] = useState('')
  const [resetNationalId, setResetNationalId] = useState('')
  const [resetNewPassword, setResetNewPassword] = useState('')
  const [resetConfirmPassword, setResetConfirmPassword] = useState('')

  const parsedRegNid = useMemo(() => {
    if (regNationalId.length !== 14) return null
    return parseEgyptianNationalId(regNationalId)
  }, [regNationalId])

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setError('')
    setSuccessMsg('')
  }

  const handleNumericInput = (setter, maxLen = 12) => (e) => {
    const digits = cleanDigitsOnly(e.target.value).slice(0, maxLen)
    setter(digits)
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')
    setLoading(true)
    try {
      const res = await fetch('/api/patient/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: loginPhone,
          password: loginPassword,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'تعذر تسجيل الدخول')
      onAuthSuccess?.(data.patient)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    if (!regMaritalStatus) {
      setError('يرجى اختيار الحالة الاجتماعية')
      return
    }
    if (!parsedRegNid?.valid) {
      setError(parsedRegNid?.error || 'يرجى إدخال الرقم القومي المصري المكون من 14 رقمًا بشكل صحيح')
      return
    }
    if (regPassword.length < 4) {
      setError('كلمة المرور يجب أن تتكون من 4 أرقام على الأقل (أرقام فقط)')
      return
    }
    if (regPassword !== regConfirmPassword) {
      setError('كلمتا المرور غير متطابقتين')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/patient/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName.trim(),
          phone: regPhone,
          nationalId: regNationalId,
          maritalStatus: regMaritalStatus,
          password: regPassword,
          confirmPassword: regConfirmPassword,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'تعذر إنشاء الحساب')
      onAuthSuccess?.(data.patient)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    if (resetNewPassword.length < 4) {
      setError('كلمة المرور الجديدة يجب أن تتكون من 4 أرقام على الأقل (أرقام فقط)')
      return
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setError('كلمتا المرور غير متطابقتين')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/patient/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: resetPhone,
          nationalId: resetNationalId,
          newPassword: resetNewPassword,
          confirmPassword: resetConfirmPassword,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'تعذر إعادة تعيين كلمة المرور')
      setSuccessMsg(data.message || 'تم إعادة تعيين كلمة المرور بنجاح!')
      setLoginPhone(resetPhone)
      setLoginPassword('')
      setResetNewPassword('')
      setResetConfirmPassword('')
      setTimeout(() => setMode('login'), 1200)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className={`clinic-card rounded-3xl border clinic-border shadow-card animate-fade-in space-y-4 ${
        compact ? 'p-4 sm:p-5' : 'max-w-md mx-auto p-6 sm:p-7'
      }`}
    >
      {!compact && (
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl clinic-accent-bg flex items-center justify-center text-white mx-auto shadow-glow">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
              />
            </svg>
          </div>
          <h1 className="text-xl font-alexandria font-bold clinic-text">حساب المريضة وملفي الطبي</h1>
          <p className="text-xs clinic-text-muted leading-relaxed">
            سجّلي الدخول أو أنشئي حسابك لحجز مواعيدك ومتابعة الروشتات والتاريخ المرضي مع {doctorName}
          </p>
        </div>
      )}

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 gap-1.5 clinic-main p-1 rounded-2xl border clinic-border">
        <button
          type="button"
          onClick={() => switchMode('login')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            mode === 'login'
              ? 'clinic-accent-bg text-white shadow-glow'
              : 'clinic-text-muted hover:clinic-text'
          }`}
        >
          تسجيل الدخول
        </button>
        <button
          type="button"
          onClick={() => switchMode('register')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            mode === 'register'
              ? 'clinic-accent-bg text-white shadow-glow'
              : 'clinic-text-muted hover:clinic-text'
          }`}
        >
          إنشاء حساب جديد
        </button>
      </div>

      {/* 1. Login Form */}
      {mode === 'login' && (
        <form onSubmit={handleLogin} className="space-y-3.5">
          <div>
            <label className="block text-xs clinic-text-muted mb-1">رقم الهاتف *</label>
            <div className="flex gap-2 min-w-0" dir="ltr">
              <span className="clinic-surface border clinic-border rounded-xl px-3 text-xs clinic-text-muted flex items-center shrink-0">
                EG +20
              </span>
              <input
                type="tel"
                inputMode="numeric"
                required
                value={loginPhone}
                onChange={handleNumericInput(setLoginPhone, 11)}
                placeholder="010XXXXXXXX"
                className="flex-1 min-w-0 w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs clinic-text-muted">كلمة المرور (أرقام فقط) *</label>
              <button
                type="button"
                onClick={() => switchMode('reset')}
                className="text-[11px] clinic-accent-text hover:underline font-bold"
              >
                نسيت كلمة المرور؟
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                required
                dir="ltr"
                value={loginPassword}
                onChange={handleNumericInput(setLoginPassword, 12)}
                placeholder="أدخل الأرقام فقط"
                className="w-full clinic-surface border clinic-border rounded-xl p-3 pe-14 clinic-text text-sm outline-none text-left"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] clinic-text-muted hover:clinic-text"
              >
                {showPassword ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs">
              {successMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full clinic-accent-bg text-white py-3 rounded-xl font-bold text-sm hover:opacity-90 transition disabled:opacity-50 shadow-glow"
          >
            {loading ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}
          </button>
        </form>
      )}

      {/* 2. Register Form */}
      {mode === 'register' && (
        <form onSubmit={handleRegister} className="space-y-3.5">
          <div>
            <label className="block text-xs clinic-text-muted mb-1">الاسم بالكامل *</label>
            <input
              type="text"
              required
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder="الاسم الثلاثي أو الرباعي"
              className="w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs clinic-text-muted mb-1">رقم الهاتف *</label>
            <div className="flex gap-2 min-w-0" dir="ltr">
              <span className="clinic-surface border clinic-border rounded-xl px-3 text-xs clinic-text-muted flex items-center shrink-0">
                EG +20
              </span>
              <input
                type="tel"
                inputMode="numeric"
                required
                value={regPhone}
                onChange={handleNumericInput(setRegPhone, 11)}
                placeholder="010XXXXXXXX"
                className="flex-1 min-w-0 w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs clinic-text-muted mb-1">
              الرقم القومي المصري (14 رقمًا) *
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={14}
              required
              dir="ltr"
              value={regNationalId}
              onChange={handleNumericInput(setRegNationalId, 14)}
              placeholder="29901011234567"
              className="w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none text-left tracking-wider"
            />
            <div className="flex items-center justify-between mt-1.5 text-[11px]">
              <span className="clinic-text-muted">{regNationalId.length} / 14 رقم</span>
              {parsedRegNid?.valid && (
                <span className="text-emerald-400 font-bold">
                  ✓ العمر المحسوب: {parsedRegNid.age} سنة (مواليد {parsedRegNid.birthDate})
                </span>
              )}
              {parsedRegNid && !parsedRegNid.valid && (
                <span className="text-red-400 font-bold">{parsedRegNid.error}</span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs clinic-text-muted mb-1">الحالة الاجتماعية *</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: 'single', label: 'آنسة' },
                { value: 'married', label: 'متزوجة' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRegMaritalStatus(opt.value)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                    regMaritalStatus === opt.value
                      ? 'clinic-accent-bg border-transparent text-white shadow-glow'
                      : 'clinic-surface clinic-border clinic-text-secondary clinic-accent-hover'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs clinic-text-muted mb-1">
                كلمة المرور (أرقام فقط) *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                required
                dir="ltr"
                value={regPassword}
                onChange={handleNumericInput(setRegPassword, 12)}
                placeholder="4 إلى 12 رقمًا"
                className="w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none text-left"
              />
            </div>

            <div>
              <label className="block text-xs clinic-text-muted mb-1">
                تأكيد كلمة المرور *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                required
                dir="ltr"
                value={regConfirmPassword}
                onChange={handleNumericInput(setRegConfirmPassword, 12)}
                placeholder="أعد إدخال الأرقام"
                className="w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none text-left"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-[11px] clinic-text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(e) => setShowPassword(e.target.checked)}
              className="w-3.5 h-3.5"
            />
            <span>إظهار كلمة المرور</span>
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full clinic-accent-bg text-white py-3 rounded-xl font-bold text-sm hover:opacity-90 transition disabled:opacity-50 shadow-glow"
          >
            {loading ? 'جاري إنشاء الحساب...' : 'إنشاء الحساب والمتابعة'}
          </button>
        </form>
      )}

      {/* 3. Reset Password Form (by National ID + Phone) */}
      {mode === 'reset' && (
        <form onSubmit={handleResetPassword} className="space-y-3.5">
          <div className="clinic-main border clinic-border rounded-xl p-3 text-xs clinic-text-secondary">
            لإعادة تعيين كلمة المرور، أدخلي <strong>رقم الهاتف</strong> و<strong>الرقم القومي</strong> المسجلين في حسابك.
          </div>

          <div>
            <label className="block text-xs clinic-text-muted mb-1">رقم الهاتف *</label>
            <input
              type="tel"
              inputMode="numeric"
              required
              dir="ltr"
              value={resetPhone}
              onChange={handleNumericInput(setResetPhone, 11)}
              placeholder="010XXXXXXXX"
              className="w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none text-left"
            />
          </div>

          <div>
            <label className="block text-xs clinic-text-muted mb-1">
              الرقم القومي (14 رقمًا) *
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={14}
              required
              dir="ltr"
              value={resetNationalId}
              onChange={handleNumericInput(setResetNationalId, 14)}
              placeholder="29901011234567"
              className="w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none text-left tracking-wider"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs clinic-text-muted mb-1">
                كلمة المرور الجديدة (أرقام فقط) *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                required
                dir="ltr"
                value={resetNewPassword}
                onChange={handleNumericInput(setResetNewPassword, 12)}
                placeholder="أرقام فقط"
                className="w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none text-left"
              />
            </div>

            <div>
              <label className="block text-xs clinic-text-muted mb-1">
                تأكيد كلمة المرور *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                required
                dir="ltr"
                value={resetConfirmPassword}
                onChange={handleNumericInput(setResetConfirmPassword, 12)}
                placeholder="أعد الإدخال"
                className="w-full clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none text-left"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs">
              {successMsg}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="clinic-surface border clinic-border px-4 py-3 rounded-xl text-xs font-bold"
            >
              رجوع
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 clinic-accent-bg text-white py-3 rounded-xl font-bold text-sm hover:opacity-90 transition disabled:opacity-50 shadow-glow"
            >
              {loading ? 'جاري التحديث...' : 'حفظ كلمة المرور الجديدة'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
