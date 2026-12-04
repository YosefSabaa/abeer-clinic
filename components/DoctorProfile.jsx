'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useClinic } from '@/lib/clinic-context'
import { t } from '@/lib/i18n'

export default function DoctorProfile({ locale: propLocale }) {
  const { settings, locale: ctxLocale } = useClinic()
  const locale = propLocale || ctxLocale
  const [imgError, setImgError] = useState(false)

  const doc = settings.doctor_profile || {}
  const contact = settings.clinic_contact || {}
  const visibleReviews = (settings.reviews || []).filter((r) => r.visible !== false)
  const avgRating =
    visibleReviews.length > 0
      ? visibleReviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / visibleReviews.length
      : 5.0

  const name = locale === 'ar' ? doc.name_ar : doc.name_en || doc.name_ar
  const title = locale === 'ar' ? doc.title_ar : doc.title_en || doc.title_ar
  const bio = locale === 'ar' ? doc.bio_ar : doc.bio_en || doc.bio_ar
  const badge = locale === 'ar' ? doc.badge_ar : doc.badge_en || doc.badge_ar
  const address = locale === 'ar' ? contact.address_ar : contact.address_en || contact.address_ar
  const isAvailable = doc.available_for_booking !== false

  return (
    <section className="clinic-card rounded-2xl sm:rounded-3xl border clinic-border shadow-card overflow-hidden animate-fade-in">
      <div className="h-1 w-full clinic-accent-bg" />

      <div className="p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          {/* القسم الرئيسي: الصورة + البيانات */}
          <div className="lg:col-span-8 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 min-w-0">
            <div className="relative shrink-0">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl p-[2px] clinic-accent-bg shadow-glow">
                <div className="relative w-full h-full rounded-[14px] overflow-hidden clinic-surface flex items-center justify-center">
                  {!imgError ? (
                    <Image
                      src={doc.image || '/doctor.jpg'}
                      alt={name || 'Doctor'}
                      fill
                      className="object-cover"
                      onError={() => setImgError(true)}
                    />
                  ) : (
                    <span className="text-2xl font-alexandria font-bold clinic-accent-text">
                      {(name || 'د').charAt(0)}
                    </span>
                  )}
                </div>
              </div>

              <span
                title={isAvailable ? t(locale, 'available') : t(locale, 'unavailable')}
                className={`absolute -bottom-1 -end-1 w-5 h-5 rounded-full border-2 border-[var(--bg-card)] flex items-center justify-center ${
                  isAvailable ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
              </span>
            </div>

            <div className="flex-1 min-w-0 text-center sm:text-start space-y-2">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                {badge && (
                  <span className="inline-flex items-center gap-1 text-[11px] clinic-accent-soft px-2.5 py-0.5 rounded-full border font-bold">
                    {badge}
                  </span>
                )}

                {isAvailable ? (
                  <span className="inline-flex items-center gap-1.5 bg-emerald-500/10 text-emerald-500 px-2.5 py-0.5 rounded-full text-[11px] border border-emerald-500/25 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {t(locale, 'available')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 bg-red-500/10 text-red-500 px-2.5 py-0.5 rounded-full text-[11px] border border-red-500/25 font-bold">
                    {t(locale, 'unavailable')}
                  </span>
                )}

                <span className="inline-flex items-center gap-1 clinic-surface border clinic-border px-2.5 py-0.5 rounded-full text-[11px]">
                  <span className="text-amber-500">★</span>
                  <strong className="clinic-text">{avgRating.toFixed(1)}</strong>
                  <span className="clinic-text-muted">({visibleReviews.length})</span>
                </span>
              </div>

              <div>
                <h1 className="text-lg sm:text-2xl font-alexandria font-bold clinic-text truncate">
                  {name}
                </h1>
                <p className="text-xs sm:text-sm clinic-text-secondary mt-0.5">{title}</p>
              </div>

              {address && (
                <p className="flex items-start justify-center sm:justify-start gap-1.5 text-xs clinic-text-muted leading-relaxed">
                  <svg
                    className="w-4 h-4 clinic-accent-text shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <span>{address}</span>
                </p>
              )}
            </div>
          </div>

          {/* قسم أزرار التواصل: صف متساوٍ على الموبايل والتابلت، وصندوق جانبي على الكمبيوتر */}
          {(contact.phone || contact.whatsapp || contact.map_url) && (
            <div className="lg:col-span-4 w-full lg:clinic-surface lg:border lg:clinic-border lg:rounded-2xl lg:p-3">
              <div className="grid grid-cols-3 lg:grid-cols-2 gap-2">
                {contact.whatsapp && (
                  <a
                    href={`https://wa.me/${contact.whatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lg:col-span-2 inline-flex items-center justify-center gap-2 bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 active:scale-95 text-emerald-500 px-3 py-2.5 rounded-xl text-xs font-bold transition"
                  >
                    <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.328-1.766-.641-3.094-1.328-5.109-4.469-5.266-4.672-.156-.203-1.266-1.688-1.266-3.219s.797-2.281 1.078-2.594c.281-.313.609-.391.813-.391.203 0 .406 0 .578.016.188.016.438-.078.688.531.25.609.859 2.094.938 2.25.078.156.125.344.016.547-.109.203-.156.344-.313.516-.156.172-.328.391-.469.531-.156.156-.328.328-.141.641.188.313.844 1.391 1.813 2.25 1.25 1.109 2.297 1.453 2.609 1.609.313.156.5.125.688-.078.188-.203.797-.938 1.016-1.25.219-.313.422-.266.719-.156.297.109 1.875.891 2.203 1.047.328.156.547.234.625.375.078.141.078.797-.172 1.5z" />
                    </svg>
                    <span>{t(locale, 'whatsapp')}</span>
                  </a>
                )}

                {contact.phone && (
                  <a
                    href={`tel:${contact.phone}`}
                    className="inline-flex items-center justify-center gap-1.5 clinic-card lg:clinic-main border clinic-border clinic-accent-hover active:scale-95 clinic-text px-3 py-2.5 rounded-xl text-xs font-bold transition"
                  >
                    <svg className="w-3.5 h-3.5 clinic-accent-text shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                      />
                    </svg>
                    <span>{t(locale, 'call')}</span>
                  </a>
                )}

                {contact.map_url && (
                  <a
                    href={contact.map_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 clinic-card lg:clinic-main border clinic-border clinic-accent-hover active:scale-95 clinic-text px-3 py-2.5 rounded-xl text-xs font-bold transition"
                  >
                    <svg className="w-3.5 h-3.5 clinic-accent-text shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
                      />
                    </svg>
                    <span>{t(locale, 'map')}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* النبذة التعريفية بعرض كامل */}
        {bio && (
          <p className="border-t clinic-border pt-3.5 text-xs clinic-text-secondary leading-relaxed">
            {bio}
          </p>
        )}
      </div>
    </section>
  )
}