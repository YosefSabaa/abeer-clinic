'use client'

import Link from 'next/link'
import { t } from '@/lib/i18n'

export default function PreviousBooking({ locale }) {
  return (
    <div className="clinic-card rounded-xl p-4 border clinic-border overflow-hidden space-y-3">
      <h3 className="font-bold text-sm flex items-center gap-2 clinic-text">
        <span className="clinic-accent-text">📄</span>
        {t(locale, 'previousBooking')}
      </h3>
      <p className="text-xs clinic-text-muted leading-relaxed">
        {t(locale, 'previousBookingDesc')}
      </p>

      <Link
        href="/patient"
        className="block w-full text-center clinic-accent-bg text-white py-2.5 rounded-lg text-xs font-bold transition hover:opacity-90 shadow-glow"
      >
        {t(locale, 'lookup')}
      </Link>
    </div>
  )
}
