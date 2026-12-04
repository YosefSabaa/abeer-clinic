'use client'

import { CONDITION_OPERATORS } from '@/lib/question-conditions'

const QUESTION_TYPES = [
  { value: 'select', label_ar: 'اختيار متعدد', label_en: 'Multiple Choice' },
  { value: 'number', label_ar: 'رقم', label_en: 'Number' },
  { value: 'text', label_ar: 'نص قصير', label_en: 'Short Text' },
  { value: 'textarea', label_ar: 'نص طويل', label_en: 'Long Text' },
  { value: 'yes_no', label_ar: 'نعم / لا', label_en: 'Yes / No' },
]

export default function BookingQuestionsEditor({ questions = [], onChange, locale = 'ar' }) {
  const updateQuestion = (index, patch) => {
    const next = questions.map((q, i) => (i === index ? { ...q, ...patch } : q))
    onChange(next)
  }

  const moveQuestion = (index, direction) => {
    const target = index + direction
    if (target < 0 || target >= questions.length) return
    const next = [...questions]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    onChange(next)
  }

  const removeQuestion = (index) => {
    onChange(questions.filter((_, i) => i !== index))
  }

  const addQuestion = () => {
    const id = `q-${Date.now()}`
    onChange([
      ...questions,
      {
        id,
        field_key: id,
        type: 'text',
        label_ar: '',
        label_en: '',
        hint_ar: '',
        hint_en: '',
        required: false,
        condition_marital: 'all',
        condition_logic: 'all',
        visibility_rules: [],
        options: [],
      },
    ])
  }

  const addOption = (qIndex) => {
    const q = questions[qIndex]
    const nextOptions = [
      ...(q.options || []),
      { id: `opt-${Date.now()}`, value: `opt_${Date.now()}`, label_ar: '', label_en: '' },
    ]
    updateQuestion(qIndex, { options: nextOptions })
  }

  const updateOption = (qIndex, optIndex, patch) => {
    const q = questions[qIndex]
    const nextOptions = (q.options || []).map((opt, i) =>
      i === optIndex ? { ...opt, ...patch } : opt
    )
    updateQuestion(qIndex, { options: nextOptions })
  }

  const removeOption = (qIndex, optIndex) => {
    const q = questions[qIndex]
    updateQuestion(qIndex, {
      options: (q.options || []).filter((_, i) => i !== optIndex),
    })
  }

  const getEffectiveRules = (q) => {
    if (Array.isArray(q.visibility_rules) && q.visibility_rules.length > 0) {
      return q.visibility_rules
    }
    if (q.condition_marital === 'married' || q.condition_marital === 'single') {
      const maritalQ = questions.find((item) => item.field_key === 'maritalStatus')
      if (maritalQ) {
        return [
          {
            id: `legacy-${q.id}`,
            source_question_id: maritalQ.id,
            operator: 'equals',
            value: q.condition_marital,
          },
        ]
      }
    }
    return []
  }

  const addRule = (qIndex) => {
    const q = questions[qIndex]
    const otherQuestions = questions.filter((item, i) => i !== qIndex && item.field_key !== 'age')
    const defaultSource = otherQuestions[0]
    const currentRules = getEffectiveRules(q)

    const defaultVal =
      defaultSource?.type === 'yes_no'
        ? 'نعم'
        : defaultSource?.type === 'select'
          ? defaultSource.options?.[0]?.value || defaultSource.options?.[0]?.label_ar || ''
          : ''

    updateQuestion(qIndex, {
      condition_marital: 'all',
      condition_logic: q.condition_logic || 'all',
      visibility_rules: [
        ...currentRules,
        {
          id: `rule-${Date.now()}`,
          source_question_id: defaultSource?.id || '',
          operator: 'equals',
          value: defaultVal,
        },
      ],
    })
  }

  const updateRule = (qIndex, ruleIdx, patch) => {
    const q = questions[qIndex]
    const currentRules = getEffectiveRules(q)
    const nextRules = currentRules.map((r, i) => (i === ruleIdx ? { ...r, ...patch } : r))
    updateQuestion(qIndex, {
      condition_marital: 'all',
      visibility_rules: nextRules,
    })
  }

  const removeRule = (qIndex, ruleIdx) => {
    const q = questions[qIndex]
    const currentRules = getEffectiveRules(q)
    const nextRules = currentRules.filter((_, i) => i !== ruleIdx)
    updateQuestion(qIndex, {
      condition_marital: 'all',
      visibility_rules: nextRules,
    })
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-alexandria font-bold clinic-text">
          {locale === 'ar' ? 'أسئلة الحجز والشروط الذكية' : 'Booking Questions & Conditional Logic'}
        </h2>
        <p className="text-xs clinic-text-muted mt-0.5">
          {locale === 'ar'
            ? 'يمكنك ربط ظهور أي سؤال بإجابة سؤال آخر أو عدة أسئلة معًا. (العمر يُسحب تلقائيًا من الرقم القومي).'
            : 'Show or hide any question based on answers to other questions.'}
        </p>
      </div>

      <div className="space-y-4">
        {questions.map((q, qIdx) => {
          const rules = getEffectiveRules(q)
          const otherQuestions = questions.filter((item, i) => i !== qIdx && item.field_key !== 'age')

          return (
            <div
              key={q.id || qIdx}
              className="clinic-main border clinic-border rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full clinic-surface border clinic-border text-xs font-bold flex items-center justify-center clinic-text">
                    {qIdx + 1}
                  </span>

                  <select
                    value={q.type}
                    onChange={(e) => {
                      const nextType = e.target.value
                      updateQuestion(qIdx, {
                        type: nextType,
                        options:
                          nextType === 'select' && (!q.options || q.options.length === 0)
                            ? [
                                { id: `opt-${Date.now()}-1`, value: 'opt1', label_ar: '', label_en: '' },
                                { id: `opt-${Date.now()}-2`, value: 'opt2', label_ar: '', label_en: '' },
                              ]
                            : q.options || [],
                      })
                    }}
                    className="clinic-surface border clinic-border rounded-xl px-3 py-2 text-xs font-bold clinic-text outline-none min-w-[130px]"
                  >
                    {QUESTION_TYPES.map((qt) => (
                      <option key={qt.value} value={qt.value}>
                        {locale === 'ar' ? qt.label_ar : qt.label_en}
                      </option>
                    ))}
                  </select>

                  <span className="text-[11px] clinic-text-muted">
                    {rules.length === 0 ? '• يظهر للجميع' : `• مرتبط بـ ${rules.length} شرط`}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveQuestion(qIdx, -1)}
                    disabled={qIdx === 0}
                    title="نقل لأعلى"
                    className="w-8 h-8 rounded-lg clinic-surface border clinic-border flex items-center justify-center text-xs disabled:opacity-30 clinic-accent-hover transition"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveQuestion(qIdx, 1)}
                    disabled={qIdx === questions.length - 1}
                    title="نقل لأسفل"
                    className="w-8 h-8 rounded-lg clinic-surface border clinic-border flex items-center justify-center text-xs disabled:opacity-30 clinic-accent-hover transition"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => removeQuestion(qIdx)}
                    title="حذف السؤال"
                    className="w-8 h-8 rounded-lg clinic-surface border clinic-border hover:border-red-500/50 text-red-400 flex items-center justify-center transition"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold clinic-text">السؤال</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] clinic-text-muted mb-1">عربي</label>
                    <input
                      type="text"
                      value={q.label_ar || ''}
                      onChange={(e) => updateQuestion(qIdx, { label_ar: e.target.value })}
                      placeholder="مثال: هل يوجد حمل حاليًا؟"
                      className="w-full clinic-surface border clinic-border rounded-xl px-3.5 py-2.5 text-xs clinic-text outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] clinic-text-muted mb-1">English · اختياري</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={q.label_en || ''}
                      onChange={(e) => updateQuestion(qIdx, { label_en: e.target.value })}
                      placeholder="Visit reason"
                      className="w-full clinic-surface border clinic-border rounded-xl px-3.5 py-2.5 text-xs clinic-text outline-none text-left"
                    />
                  </div>
                </div>
              </div>

              {q.type === 'select' ? (
                <div className="space-y-2.5">
                  <span className="text-xs font-bold clinic-text">الاختيارات</span>
                  <div className="space-y-2.5">
                    {(q.options || []).map((opt, optIdx) => (
                      <div key={opt.id || optIdx} className="flex items-end gap-2">
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] clinic-text-muted mb-1">عربي</label>
                            <input
                              type="text"
                              value={opt.label_ar || ''}
                              onChange={(e) =>
                                updateOption(qIdx, optIdx, {
                                  label_ar: e.target.value,
                                  value: opt.value || e.target.value,
                                })
                              }
                              placeholder="آنسة / متزوجة"
                              className="w-full clinic-surface border clinic-border rounded-xl px-3.5 py-2.5 text-xs clinic-text outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] clinic-text-muted mb-1">English · اختياري</label>
                            <input
                              type="text"
                              dir="ltr"
                              value={opt.label_en || ''}
                              onChange={(e) => updateOption(qIdx, optIdx, { label_en: e.target.value })}
                              placeholder="Option label"
                              className="w-full clinic-surface border clinic-border rounded-xl px-3.5 py-2.5 text-xs clinic-text outline-none text-left"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeOption(qIdx, optIdx)}
                          className="w-9 h-10 rounded-xl clinic-surface border clinic-border hover:border-red-500/50 text-red-400 flex items-center justify-center shrink-0"
                          title="حذف الاختيار"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => addOption(qIdx)}
                    className="w-full py-2.5 rounded-xl border border-dashed clinic-border clinic-accent-hover text-xs font-bold clinic-text-secondary hover:clinic-text transition"
                  >
                    + ضيف اختيار
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <span className="text-[11px] clinic-text-muted">تلميح للمريضة · اختياري</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={q.hint_ar || ''}
                      onChange={(e) => updateQuestion(qIdx, { hint_ar: e.target.value })}
                      placeholder="تلميح يظهر داخل الخانة (عربي)"
                      className="w-full clinic-surface border clinic-border rounded-xl px-3.5 py-2 text-xs clinic-text outline-none"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={q.hint_en || ''}
                      onChange={(e) => updateQuestion(qIdx, { hint_en: e.target.value })}
                      placeholder="Optional hint (English)"
                      className="w-full clinic-surface border clinic-border rounded-xl px-3.5 py-2 text-xs clinic-text outline-none text-left"
                    />
                  </div>
                </div>
              )}

              {otherQuestions.length > 0 && (
                <div className="clinic-card border clinic-border rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold clinic-accent-text">
                      شروط ظهور هذا السؤال
                    </span>

                    <div className="flex items-center gap-2">
                      {rules.length > 1 && (
                        <select
                          value={q.condition_logic || 'all'}
                          onChange={(e) => updateQuestion(qIdx, { condition_logic: e.target.value })}
                          className="clinic-surface border clinic-border rounded-lg px-2.5 py-1 text-[11px] font-bold clinic-text outline-none"
                        >
                          <option value="all">تحقق كل الشروط (و)</option>
                          <option value="any">تحقق أي شرط (أو)</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => addRule(qIdx)}
                        className="clinic-accent-soft border px-2.5 py-1 rounded-lg text-[11px] font-bold"
                      >
                        + إضافة شرط
                      </button>
                    </div>
                  </div>

                  {rules.length === 0 ? (
                    <p className="text-[11px] clinic-text-muted">
                      يظهر هذا السؤال دائمًا لجميع المرضى. اضغط «+ إضافة شرط» لربطه بإجابة سؤال آخر.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {rules.map((rule, rIdx) => {
                        const sourceQ = otherQuestions.find(
                          (item) => item.id === rule.source_question_id || item.field_key === rule.source_question_id
                        )
                        const needsValue = !['empty', 'not_empty'].includes(rule.operator || 'equals')

                        return (
                          <div
                            key={rule.id || rIdx}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                          >
                            <select
                              value={rule.source_question_id}
                              onChange={(e) => {
                                const nextSource = otherQuestions.find((item) => item.id === e.target.value)
                                const nextDefaultVal =
                                  nextSource?.type === 'yes_no'
                                    ? 'نعم'
                                    : nextSource?.type === 'select'
                                      ? nextSource.options?.[0]?.value || nextSource.options?.[0]?.label_ar || ''
                                      : ''
                                updateRule(qIdx, rIdx, {
                                  source_question_id: e.target.value,
                                  value: nextDefaultVal,
                                })
                              }}
                              className="sm:col-span-5 clinic-surface border clinic-border rounded-xl p-2 text-xs clinic-text outline-none"
                            >
                              {otherQuestions.map((oq) => (
                                <option key={oq.id} value={oq.id}>
                                  {oq.label_ar || oq.label_en || oq.id}
                                </option>
                              ))}
                            </select>

                            <select
                              value={rule.operator || 'equals'}
                              onChange={(e) => updateRule(qIdx, rIdx, { operator: e.target.value })}
                              className="sm:col-span-3 clinic-surface border clinic-border rounded-xl p-2 text-xs clinic-text outline-none"
                            >
                              {CONDITION_OPERATORS.map((op) => (
                                <option key={op.value} value={op.value}>
                                  {locale === 'ar' ? op.label_ar : op.label_en}
                                </option>
                              ))}
                            </select>

                            <div className="sm:col-span-3">
                              {!needsValue ? (
                                <span className="block text-[11px] clinic-text-muted text-center">—</span>
                              ) : sourceQ?.type === 'yes_no' ? (
                                <select
                                  value={rule.value || 'نعم'}
                                  onChange={(e) => updateRule(qIdx, rIdx, { value: e.target.value })}
                                  className="w-full clinic-surface border clinic-border rounded-xl p-2 text-xs clinic-text outline-none"
                                >
                                  <option value="نعم">نعم</option>
                                  <option value="لا">لا</option>
                                </select>
                              ) : sourceQ?.type === 'select' ? (
                                <select
                                  value={rule.value || ''}
                                  onChange={(e) => updateRule(qIdx, rIdx, { value: e.target.value })}
                                  className="w-full clinic-surface border clinic-border rounded-xl p-2 text-xs clinic-text outline-none"
                                >
                                  {(sourceQ.options || []).map((opt) => {
                                    const optVal = opt.value || opt.label_ar
                                    return (
                                      <option key={opt.id || optVal} value={optVal}>
                                        {opt.label_ar || opt.label_en || optVal}
                                      </option>
                                    )
                                  })}
                                </select>
                              ) : (
                                <input
                                  type={sourceQ?.type === 'number' ? 'number' : 'text'}
                                  value={rule.value || ''}
                                  onChange={(e) => updateRule(qIdx, rIdx, { value: e.target.value })}
                                  placeholder="القيمة المطلوبة"
                                  className="w-full clinic-surface border clinic-border rounded-xl p-2 text-xs clinic-text outline-none"
                                />
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => removeRule(qIdx, rIdx)}
                              className="sm:col-span-1 text-red-400 hover:bg-red-500/15 rounded-lg p-2 text-xs font-bold"
                              title="حذف الشرط"
                            >
                              ✕
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t clinic-border">
                <span className="text-xs font-bold clinic-text">إجباري</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(q.required)}
                  onClick={() => updateQuestion(qIdx, { required: !q.required })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                    q.required ? 'clinic-accent-solid' : 'clinic-surface border clinic-border'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      q.required ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <button
        type="button"
        onClick={addQuestion}
        className="w-full py-3 rounded-2xl border border-dashed clinic-border clinic-accent-hover text-xs font-bold clinic-accent-text hover:clinic-surface transition"
      >
        + إضافة سؤال جديد
      </button>
    </div>
  )
}