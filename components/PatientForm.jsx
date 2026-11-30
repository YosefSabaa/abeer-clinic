'use client'

import { useMemo } from 'react'
import { useClinic } from '@/lib/clinic-context'
import { t } from '@/lib/i18n'
import PatientAuthCard from '@/components/PatientAuthCard'

export function isQuestionVisibleForMaritalStatus(question, maritalStatus) {
  const cond = question?.condition_marital || 'all'
  if (cond === 'all' || !cond) return true
  if (!maritalStatus) return false
  return cond === maritalStatus
}

export default function PatientForm({
  locale: propLocale,
  form,
  setForm,
  patientAccount,
  onAuthSuccess,
  onLogout,
}) {
  const { settings, locale: ctxLocale } = useClinic()
  const locale = propLocale || ctxLocale
  const allQuestions = settings.booking_questions || []

  const visibleQuestions = useMemo(
    () =>
      allQuestions.filter((q) => {
        // استبعاد سؤال العمر اليدوي لأنه يُسحب تلقائيًا من الرقم القومي
        if (q.field_key === 'age') return false
        return isQuestionVisibleForMaritalStatus(q, form.maritalStatus)
      }),
    [allQuestions, form.maritalStatus]
  )

  const setCustomAnswer = (question, value) => {
    const labelKey = question.label_ar || question.id
    const nextCustom = { ...(form.customAnswers || {}), [labelKey]: value }

    const patch = { customAnswers: nextCustom }
    if (question.field_key === 'maritalStatus') {
      patch.maritalStatus = value
      // عند تغيير الحالة الاجتماعية، نحذف إجابات الأسئلة التي لم تعد مرئية
      for (const q of allQuestions) {
        if (!isQuestionVisibleForMaritalStatus(q, value)) {
          delete nextCustom[q.label_ar || q.id]
        }
      }
    }
    setForm((prev) => ({ ...prev, ...patch }))
  }

  const getCustomValue = (question) => {
    const labelKey = question.label_ar || question.id
    if (form.customAnswers && form.customAnswers[labelKey] !== undefined) {
      return form.customAnswers[labelKey]
    }
    if (question.field_key === 'maritalStatus') return form.maritalStatus || ''
    return ''
  }

  const doctorName =
    locale === 'ar'
      ? settings?.doctor_profile?.name_ar || 'دكتورة عبير الدالي'
      : settings?.doctor_profile?.name_en || 'Dr. Abeer El-Dali'

  return (
    <div className="clinic-card rounded-2xl p-4 border clinic-border shadow-card animate-slide-up overflow-hidden space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm clinic-text-secondary">
          <span className="w-6 h-6 rounded-full clinic-accent-bg text-white flex items-center justify-center text-xs font-bold shrink-0">
            3
          </span>
          <span className="font-bold">{t(locale, 'patientInfo')}</span>
        </div>

        {patientAccount && (
          <button
            type="button"
            onClick={onLogout}
            className="text-[11px] text-red-400 hover:underline font-bold"
          >
            تبديل الحساب
          </button>
        )}
      </div>

      {!patientAccount ? (
        <div className="space-y-3">
          <p className="text-xs clinic-text-muted leading-relaxed">
            لإتمام الحجز وحفظ سجلك الطبي، يرجى تسجيل الدخول أو إنشاء حساب جديد برقم الهاتف والرقم القومي:
          </p>
          <PatientAuthCard
            compact
            initialMode="register"
            doctorName={doctorName}
            onAuthSuccess={onAuthSuccess}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* بطاقة بيانات الحساب المسجل + العمر المسحوب من الرقم القومي */}
          <div className="clinic-surface border clinic-accent-border-soft rounded-2xl p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl clinic-accent-bg text-white flex items-center justify-center font-bold text-sm shrink-0">
                  {(patientAccount.name || 'م').charAt(0)}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold clinic-text truncate">{patientAccount.name}</p>
                  <p className="text-[11px] clinic-accent-text" dir="ltr">
                    {patientAccount.phone}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {patientAccount.age !== null && patientAccount.age !== undefined && (
                  <span className="clinic-card border clinic-border px-2.5 py-1 rounded-full font-bold clinic-text">
                    العمر: {patientAccount.age} سنة
                  </span>
                )}
                {patientAccount.national_id && (
                  <span
                    className="clinic-card border clinic-border px-2.5 py-1 rounded-full clinic-text-muted font-mono"
                    dir="ltr"
                  >
                    {patientAccount.national_id.slice(0, 4)}••••••{patientAccount.national_id.slice(-4)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* الأسئلة الطبية الديناميكية المشروطة بالحالة الاجتماعية */}
          {visibleQuestions.length > 0 && (
            <div className="space-y-3.5 pt-2 border-t clinic-border">
              {visibleQuestions.map((q) => {
                const label =
                  locale === 'ar' ? q.label_ar || q.label_en : q.label_en || q.label_ar
                const hint = locale === 'ar' ? q.hint_ar : q.hint_en || q.hint_ar
                const val = getCustomValue(q)

                return (
                  <div key={q.id} className="min-w-0 animate-fade-in">
                    <label className="block text-[11px] clinic-text-muted mb-1.5">
                      {label} {q.required ? <span className="clinic-accent-text">*</span> : ''}
                    </label>

                    {q.type === 'select' && (
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                        {(q.options || []).map((opt) => {
                          const optLabel =
                            locale === 'ar'
                              ? opt.label_ar || opt.label_en
                              : opt.label_en || opt.label_ar
                          const optValue = opt.value || opt.label_ar
                          const isSelected = val === optValue || val === opt.label_ar
                          return (
                            <button
                              key={opt.id || optValue}
                              type="button"
                              onClick={() => setCustomAnswer(q, optValue)}
                              className={`sm:flex-1 py-2.5 px-3 rounded-xl text-xs font-bold border transition active:scale-95 truncate ${
                                isSelected
                                  ? 'clinic-accent-bg border-transparent text-white shadow-glow'
                                  : 'clinic-surface clinic-border clinic-text-secondary clinic-accent-hover'
                              }`}
                            >
                              {optLabel}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {q.type === 'yes_no' && (
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { v: 'نعم', l: locale === 'ar' ? 'نعم' : 'Yes' },
                          { v: 'لا', l: locale === 'ar' ? 'لا' : 'No' },
                        ].map((opt) => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => setCustomAnswer(q, opt.v)}
                            className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                              val === opt.v
                                ? 'clinic-accent-bg border-transparent text-white'
                                : 'clinic-surface clinic-border clinic-text-secondary'
                            }`}
                          >
                            {opt.l}
                          </button>
                        ))}
                      </div>
                    )}

                    {q.type === 'number' && (
                      <input
                        type="number"
                        min="0"
                        max="120"
                        value={val}
                        onChange={(e) => setCustomAnswer(q, e.target.value)}
                        placeholder={hint || label}
                        className="w-full min-w-0 clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none transition"
                      />
                    )}

                    {q.type === 'text' && (
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => setCustomAnswer(q, e.target.value)}
                        placeholder={hint || label}
                        className="w-full min-w-0 clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none transition"
                      />
                    )}

                    {q.type === 'textarea' && (
                      <textarea
                        rows={2}
                        value={val}
                        onChange={(e) => setCustomAnswer(q, e.target.value)}
                        placeholder={hint || label}
                        className="w-full min-w-0 clinic-surface border clinic-border rounded-xl p-3 clinic-text text-sm outline-none transition"
                      />
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
