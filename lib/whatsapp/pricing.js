// Meta WhatsApp Business Platform per-message pricing & status helpers
// Rates for Egypt (+20) effective October 1, 2026 (USD)

export const META_EGYPT_RATES_USD = {
  marketing: 0.0644,
  utility: 0.0036,
  authentication: 0.0036,
  service: 0.0036, // First 1,000 service replies/month per phone number are FREE
}

export const FREE_MONTHLY_SERVICE_LIMIT = 1000
export const USD_TO_EGP_APPROX = 50 // Approximate display conversion

export const STATUS_PRIORITY = {
  pending: 0,
  accepted: 1,
  sent: 2,
  delivered: 3,
  read: 4,
  failed: 5,
}

/**
 * Prevents out-of-order Meta webhooks from downgrading a message status
 * (e.g., an arriving 'sent' webhook will not overwrite 'delivered' or 'read').
 */
export function shouldUpdateStatus(currentStatus, nextStatus) {
  if (!nextStatus) return false
  if (!currentStatus) return true
  if (currentStatus === nextStatus) return true
  if (nextStatus === 'failed') return currentStatus !== 'read' && currentStatus !== 'delivered'

  const currentRank = STATUS_PRIORITY[currentStatus] ?? 0
  const nextRank = STATUS_PRIORITY[nextStatus] ?? 0
  return nextRank > currentRank
}

/**
 * Normalizes Meta template category to lowercase pricing category.
 */
export function normalizePricingCategory(rawCategory, isTemplate = false) {
  const cat = String(rawCategory || '').trim().toLowerCase()
  if (cat === 'marketing') return 'marketing'
  if (cat === 'authentication') return 'authentication'
  if (cat === 'utility') return 'utility'
  if (cat === 'service') return 'service'
  return isTemplate ? 'utility' : 'service'
}

/**
 * Estimates whether a WhatsApp message is free or paid and its Meta cost.
 */
export function estimateMessagePricing({
  isTemplate = false,
  templateCategory = 'UTILITY',
  within24Hours = false,
  monthlyServiceCount = 0,
  phone = '',
}) {
  const cleanPhone = String(phone || '').replace(/\D/g, '')
  const isEgypt = !cleanPhone || cleanPhone.startsWith('20') || cleanPhone.startsWith('01')

  if (!isTemplate) {
    // Non-template (text/media) can only be sent inside the 24h customer service window.
    // First 1,000 service messages/month are free; afterwards billed at utility/service rate.
    const withinFreeQuota = monthlyServiceCount < FREE_MONTHLY_SERVICE_LIMIT
    const costUsd = withinFreeQuota ? 0 : isEgypt ? META_EGYPT_RATES_USD.service : 0.005
    const costEgp = Number((costUsd * USD_TO_EGP_APPROX).toFixed(2))
    return {
      category: 'service',
      isFree: costUsd === 0,
      costUsd,
      costEgp,
      labelAr: costUsd === 0 ? 'مجانية (خدمة عملاء 24س)' : `مدفوعة (~$${costUsd.toFixed(4)})`,
      noteAr: withinFreeQuota
        ? `ضمن أول ${FREE_MONTHLY_SERVICE_LIMIT} رد مجاني شهريًا (${monthlyServiceCount}/${FREE_MONTHLY_SERVICE_LIMIT})`
        : 'تم تجاوز حد الـ 1,000 رد المجاني الشهري',
    }
  }

  const category = normalizePricingCategory(templateCategory, true)
  const rateUsd = isEgypt
    ? META_EGYPT_RATES_USD[category] ?? META_EGYPT_RATES_USD.utility
    : category === 'marketing'
      ? 0.08
      : 0.01

  const costEgp = Number((rateUsd * USD_TO_EGP_APPROX).toFixed(2))

  const categoryNames = {
    utility: 'خدمي (Utility)',
    marketing: 'تسويقي (Marketing)',
    authentication: 'توثيق (Auth)',
  }

  return {
    category,
    isFree: false,
    costUsd: rateUsd,
    costEgp,
    within24Hours,
    labelAr: `مدفوعة • ${categoryNames[category] || category} (~$${rateUsd.toFixed(4)} / ~${costEgp} ج.م)`,
    noteAr: 'تُخصم من رصيد Meta فقط عند تأكيد التسليم للمستلم',
  }
}
