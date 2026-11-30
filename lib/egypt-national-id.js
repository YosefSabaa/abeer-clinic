// تحويل الأرقام العربية والهندية (٠١٢٣٤٥٦٧٨٩) إلى أرقام إنجليزية (0123456789)
export function toWesternDigits(input) {
  if (input === null || input === undefined) return ''
  return String(input)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
}

export function cleanDigitsOnly(input) {
  return toWesternDigits(input).replace(/\D/g, '')
}

// أكواد محافظات الجمهورية المعتمدة في الرقم القومي المصري
const VALID_GOV_CODES = new Set([
  '01', '02', '03', '04',
  '11', '12', '13', '14', '15', '16', '17', '18', '19',
  '21', '22', '23', '24', '25', '26', '27', '28', '29',
  '31', '32', '33', '34', '35',
  '88',
])

/**
 * تحليل الرقم القومي المصري (14 رقم) واستخراج تاريخ الميلاد والعمر بدقة
 */
export function parseEgyptianNationalId(rawId, referenceDate = new Date()) {
  const nationalId = cleanDigitsOnly(rawId)

  if (!nationalId) {
    return { valid: false, error: 'يرجى إدخال الرقم القومي المكون من 14 رقمًا' }
  }

  if (!/^\d{14}$/.test(nationalId)) {
    return { valid: false, error: 'الرقم القومي المصري يجب أن يتكون من 14 رقمًا بالضبط' }
  }

  const centuryDigit = nationalId[0]
  if (centuryDigit !== '2' && centuryDigit !== '3') {
    return { valid: false, error: 'الرقم القومي غير صحيح (الرقم الأول يجب أن يكون 2 أو 3)' }
  }

  const centuryBase = centuryDigit === '2' ? 1900 : 2000
  const year = centuryBase + Number(nationalId.slice(1, 3))
  const month = Number(nationalId.slice(3, 5))
  const day = Number(nationalId.slice(5, 7))
  const govCode = nationalId.slice(7, 9)

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { valid: false, error: 'تاريخ الميلاد داخل الرقم القومي غير صحيح' }
  }

  const birthDateObj = new Date(year, month - 1, day)
  if (
    birthDateObj.getFullYear() !== year ||
    birthDateObj.getMonth() !== month - 1 ||
    birthDateObj.getDate() !== day
  ) {
    return { valid: false, error: 'تاريخ الميلاد داخل الرقم القومي غير صالح' }
  }

  if (!VALID_GOV_CODES.has(govCode)) {
    return { valid: false, error: 'كود المحافظة في الرقم القومي غير صحيح' }
  }

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  )

  if (birthDateObj > today) {
    return { valid: false, error: 'تاريخ الميلاد في الرقم القومي لا يمكن أن يكون في المستقبل' }
  }

  let age = today.getFullYear() - year
  const monthDiff = today.getMonth() - (month - 1)
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age -= 1
  }

  if (age < 0 || age > 120) {
    return { valid: false, error: 'العمر المستخرج من الرقم القومي غير منطقي' }
  }

  const birthDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const genderDigit = Number(nationalId[12])
  const gender = genderDigit % 2 === 0 ? 'female' : 'male'

  return {
    valid: true,
    nationalId,
    birthDate,
    year,
    month,
    day,
    age,
    govCode,
    gender,
  }
}

export function extractAgeFromNationalId(rawId) {
  const parsed = parseEgyptianNationalId(rawId)
  return parsed.valid ? parsed.age : null
}
