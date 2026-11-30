import { cookies } from 'next/headers'
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { cleanDigitsOnly } from '@/lib/egypt-national-id'

const PATIENT_COOKIE_NAME = 'clinic_patient_session'
const PATIENT_SESSION_DAYS = 30

function getSecret() {
  return (
    process.env.PATIENT_SESSION_SECRET ||
    process.env.WHATSAPP_ADMIN_SESSION_SECRET ||
    'clinic-patient-session-fallback-secret'
  )
}

function sign(value) {
  return createHmac('sha256', getSecret()).update(value).digest('hex')
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''))
  const y = Buffer.from(String(b || ''))
  if (x.length !== y.length) return false
  return timingSafeEqual(x, y)
}

export function normalizeEgyptianPhone(raw) {
  let cleaned = cleanDigitsOnly(raw)
  if (cleaned.startsWith('0020')) cleaned = '0' + cleaned.slice(4)
  else if (cleaned.startsWith('20') && cleaned.length === 12) cleaned = '0' + cleaned.slice(2)
  else if (/^1\d{9}$/.test(cleaned)) cleaned = '0' + cleaned
  return cleaned
}

export function isValidNumericPassword(raw) {
  const digits = String(raw || '').trim()
  return /^\d{4,12}$/.test(digits)
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(String(password), salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || !String(storedHash).includes(':')) return false
  const [salt, keyHex] = String(storedHash).split(':')
  if (!salt || !keyHex) return false
  try {
    const derived = scryptSync(String(password), salt, 64)
    const keyBuf = Buffer.from(keyHex, 'hex')
    if (derived.length !== keyBuf.length) return false
    return timingSafeEqual(derived, keyBuf)
  } catch {
    return false
  }
}

export async function createPatientSession(patient) {
  const maxAge = PATIENT_SESSION_DAYS * 24 * 3600
  const expiresAt = Date.now() + maxAge * 1000
  const nonce = randomBytes(16).toString('hex')

  const dataB64 = Buffer.from(
    JSON.stringify({
      patientId: patient.id,
      phone: patient.phone,
      name: patient.name,
    })
  ).toString('base64url')

  const payload = `${expiresAt}.${nonce}.${dataB64}`
  const signature = sign(payload)

  const cookieStore = await cookies()
  cookieStore.set(PATIENT_COOKIE_NAME, `${payload}.${signature}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge,
  })
}

export async function getPatientSession() {
  const cookieStore = await cookies()
  const value = cookieStore.get(PATIENT_COOKIE_NAME)?.value
  if (!value) return null

  const parts = value.split('.')
  if (parts.length !== 4) return null

  const [expiresAt, nonce, dataB64, signature] = parts
  const payload = `${expiresAt}.${nonce}.${dataB64}`
  if (!/^\d+$/.test(expiresAt) || Number(expiresAt) < Date.now()) return null
  if (!safeEqual(signature, sign(payload))) return null

  try {
    const parsed = JSON.parse(Buffer.from(dataB64, 'base64url').toString('utf8'))
    if (!parsed?.phone) return null
    return {
      authenticated: true,
      patientId: parsed.patientId || null,
      phone: parsed.phone,
      name: parsed.name || '',
    }
  } catch {
    return null
  }
}

export async function destroyPatientSession() {
  const cookieStore = await cookies()
  cookieStore.set(PATIENT_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

export function sanitizePatient(patient) {
  if (!patient) return null
  const { password_hash: _removed, ...safe } = patient
  return safe
}
