export const CONDITION_OPERATORS = [
  { value: 'equals', label_ar: 'يساوي', label_en: 'Equals' },
  { value: 'not_equals', label_ar: 'لا يساوي', label_en: 'Does not equal' },
  { value: 'contains', label_ar: 'يحتوي على', label_en: 'Contains' },
  { value: 'not_empty', label_ar: 'تمت الإجابة عليه', label_en: 'Is answered' },
  { value: 'empty', label_ar: 'فارغ (بدون إجابة)', label_en: 'Is empty' },
  { value: 'gt', label_ar: 'أكبر من', label_en: 'Greater than' },
  { value: 'lt', label_ar: 'أقل من', label_en: 'Less than' },
]

export function getAnswerForQuestion(question, form) {
  if (!question) return ''
  const labelKey = question.label_ar || question.id
  if (form?.customAnswers && form.customAnswers[labelKey] !== undefined) {
    return form.customAnswers[labelKey]
  }
  if (question.field_key === 'maritalStatus') {
    return form?.maritalStatus || ''
  }
  return ''
}

function evaluateSingleRule(rule, allQuestions, form, visited) {
  if (!rule?.source_question_id) return true

  const sourceQ = allQuestions.find(
    (q) => q.id === rule.source_question_id || q.field_key === rule.source_question_id
  )
  if (!sourceQ) return true

  if (!isQuestionVisible(sourceQ, allQuestions, form, visited)) {
    return false
  }

  const rawAnswer = String(getAnswerForQuestion(sourceQ, form) ?? '').trim()
  const targetVal = String(rule.value ?? '').trim()
  const op = rule.operator || 'equals'

  switch (op) {
    case 'not_empty':
      return rawAnswer.length > 0
    case 'empty':
      return rawAnswer.length === 0
    case 'equals':
      return rawAnswer !== '' && rawAnswer.toLowerCase() === targetVal.toLowerCase()
    case 'not_equals':
      return rawAnswer !== '' && rawAnswer.toLowerCase() !== targetVal.toLowerCase()
    case 'contains':
      return targetVal !== '' && rawAnswer.toLowerCase().includes(targetVal.toLowerCase())
    case 'gt': {
      const a = Number(rawAnswer)
      const b = Number(targetVal)
      return rawAnswer !== '' && !Number.isNaN(a) && !Number.isNaN(b) && a > b
    }
    case 'lt': {
      const a = Number(rawAnswer)
      const b = Number(targetVal)
      return rawAnswer !== '' && !Number.isNaN(a) && !Number.isNaN(b) && a < b
    }
    default:
      return true
  }
}

export function isQuestionVisible(question, allQuestions = [], form = {}, visited = new Set()) {
  if (!question) return false
  const qKey = question.id || question.field_key
  if (visited.has(qKey)) return false

  const nextVisited = new Set(visited)
  nextVisited.add(qKey)

  const rules = Array.isArray(question.visibility_rules) ? question.visibility_rules : []

  if (rules.length === 0) {
    const cond = question?.condition_marital || 'all'
    if (cond === 'all' || !cond) return true
    if (!form?.maritalStatus) return false
    return cond === form.maritalStatus
  }

  const logic = question.condition_logic === 'any' ? 'any' : 'all'
  if (logic === 'any') {
    return rules.some((r) => evaluateSingleRule(r, allQuestions, form, nextVisited))
  }
  return rules.every((r) => evaluateSingleRule(r, allQuestions, form, nextVisited))
}

export function getVisibleQuestions(allQuestions = [], form = {}) {
  return allQuestions.filter(
    (q) => q.field_key !== 'age' && isQuestionVisible(q, allQuestions, form)
  )
}

export function sanitizeHiddenAnswers(allQuestions = [], nextForm = {}) {
  const cleanedCustom = { ...(nextForm.customAnswers || {}) }
  const workingForm = { ...nextForm, customAnswers: cleanedCustom }

  for (let pass = 0; pass < allQuestions.length; pass++) {
    let changed = false
    for (const q of allQuestions) {
      if (q.field_key === 'age') continue
      if (!isQuestionVisible(q, allQuestions, workingForm)) {
        const labelKey = q.label_ar || q.id
        if (cleanedCustom[labelKey] !== undefined) {
          delete cleanedCustom[labelKey]
          changed = true
        }
      }
    }
    if (!changed) break
  }

  return cleanedCustom
}