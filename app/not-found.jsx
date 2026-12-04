'use client'

import Link from 'next/link'
import { useClinic } from '@/lib/clinic-context'

export default function NotFoundPage() {
  const { settings, locale } = useClinic()
  const doctorName =
    locale === 'ar'
      ? settings?.doctor_profile?.name_ar || 'عيادة دكتورة عبير الدالي'
      : settings?.doctor_profile?.name_en || "Dr. Abeer El-Dali's Clinic"

  return (
    <main
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      className="min-h-screen clinic-main flex items-center justify-center p-4"
    >
      <div className="max-w-md w-full clinic-card border clinic-border rounded-3xl p-7 sm:p-9 text-center space-y-6 shadow-card animate-fade-in">
        <div className="relative mx-auto w-24 h-24 rounded-3xl clinic-accent-soft border flex items-center justify-center">
          <span className="text-4xl font-alexandria font-bold clinic-accent-text">404</span>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold clinic-accent-text">{doctorName}</p>
          <h1 className="text-xl sm:text-2xl font-alexandria font-bold clinic-text">
            {locale === 'ar' ? 'عذرًا، هذه الصفحة غير موجودة' : 'Page Not Found'}
          </h1>
          <p className="text-xs sm:text-sm clinic-text-muted leading-relaxed">
            {locale === 'ar'
              ? 'يبدو أن الرابط الذي تحاولين الوصول إليه غير صحيح أو تم نقله. يمكنك العودة لصفحة الحجز أو ملفك الطبي.'
              : 'The page you are looking for does not exist or has been moved.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Link
            href="/booking"
            className="flex-1 clinic-accent-bg text-white py-3 px-4 rounded-xl text-xs font-bold hover:opacity-90 transition shadow-glow"
          >
            {locale === 'ar' ? '📅 حجز موعد جديد' : 'Book Appointment'}
          </Link>
          <Link
            href="/patient"
            className="flex-1 clinic-surface border clinic-border clinic-accent-hover py-3 px-4 rounded-xl text-xs font-bold clinic-text transition"
          >
            {locale === 'ar' ? '🩺 ملفي الطبي' : 'My Medical File'}
          </Link>
        </div>
      </div>
    </main>
  )
}
