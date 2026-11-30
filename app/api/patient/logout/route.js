import { destroyPatientSession } from '@/lib/patient-auth'

export const runtime = 'nodejs'

export async function POST() {
  await destroyPatientSession()
  return Response.json({ success: true })
}
