'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useClinic } from '@/lib/clinic-context'
import { t } from '@/lib/i18n'

export default function DoctorProfile({ locale: propLocale }) {
  const { settings, locale: ctxLocale } = useClinic()
  const locale = propLocale || ctxLocale
  const [imgError, setImgError] = useState(false)
  const [bioExpanded, setBioExpanded] = useState(false)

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

  const scrollToBooking = () => {
    const el = document.getElementById('booking-flow')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.scrollBy({ top: 300, behavior: 'smooth' })
    }
  }

  const contactItems = [
    contact.whatsapp && {
      key: 'whatsapp',
      href: `https://wa.me/${contact.whatsapp}`,
      external: true,
      label: t(locale, 'whatsapp'),
      cls: 'bg-emerald-500/12 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.328-1.766-.641-3.094-1.328-5.109-4.469-5.266-4.672-.156-.203-1.266-1.688-1.266-3.219s.797-2.281 1.078-2.594c.281-.313.609-.391.813-.391.203 0 .406 0 .578.016.188.016.438-.078.688.531.25.609.859 2.094.938 2.25.078.156.125.344.016.547-.109.203-.156.344-.313.516-.156.172-.328.391-.469.531-.156.156-.328.328-.141.641.188.313.844 1.391 1.813 2.25 1.25 1.109 2.297 1.453 2.609 1.609.313.156.5.125.688-.078.188-.203.797-.938 1.016-1.25.219-.313.422-.266.719-.156.297.109 1.875.891 2.203 1.047.328.156.547.234.625.375.078.141.078.797-.172 1.5z" />
        </svg>
      ),
    },
    contact.phone && {
      key: 'phone',
      href: `tel:${contact.phone}`,
      external: false,
      label: t(locale, 'call'),
      cls: 'clinic-surface clinic-border clinic-text clinic-accent-hover',
      icon: (
        <svg className="w-4 h-4 clinic-accent-text shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
          />
        </svg>
      ),
    },
    contact.map_url && {
      key: 'map',
      href: contact.map_url,
      external: true,
      label: t(locale, 'map'),
      cls: 'clinic-surface clinic-border clinic-text clinic-accent-hover',
      icon: (
        <svg className="w-4 h-4 clinic-accent-text shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
      ),
    },
    contact.facebook_url && {
      key: 'facebook',
      href: contact.facebook_url,
      external: true,
      label: locale === 'ar' ? 'فيسبوك' : 'Facebook',
      cls: 'bg-blue-500/12 border-blue-500/30 text-blue-400 hover:bg-blue-500/20',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24">
          <path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0z" />
        </svg>
      ),
    },
  ].filter(Boolean)

  return (
    <section className="relative clinic-card rounded-3xl border clinic-border shadow-card overflow-hidden animate-fade-in">
      {/* Subtle Ambient Glow */}
      <div
        className="pointer-events-none absolute -top-20 -end-16 w-56 h-56 rounded-full opacity-20 blur-3xl"
        style={{ background: 'var(--accent-primary)' }}
      />
      <div
        className="pointer-events-none absolute -bottom-24 -start-16 w-56 h-56 rounded-full opacity-15 blur-3xl"
        style={{ background: 'var(--accent-secondary)' }}
      />

      <div className="h-1 w-full clinic-accent-bg" />

      <div className="relative p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          {/* Doctor Identity: Horizontal compact layout on mobile */}
          <div className="lg:col-span-8 space-y-3 min-w-0">
            <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
              {/* Portrait */}
              <div className="relative shrink-0">
                <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-2xl sm:rounded-3xl p-[2.5px] clinic-accent-bg shadow-glow">
                  <div className="relative w-full h-full rounded-[14px] sm:rounded-[21px] overflow-hidden clinic-surface flex items-center justify-center">
                    {!imgError ? (
                      <Image
                        src={doc.image || '/doctor.jpg'}
                        alt={name || 'Doctor'}
                        fill
                        className="object-cover"
                        onError={() => setImgError(true)}
                      />
                    ) : (
                      <span className="text-2xl sm:text-3xl font-alexandria font-bold clinic-accent-text">
                        {(name || 'د').charAt(0)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Live Availability Dot */}
                <span
                  title={isAvailable ? t(locale, 'available') : t(locale, 'unavailable')}
                  className={`absolute -bottom-1 -end-1 w-5 h-5 rounded-full border-2 border-[var(--bg-card)] flex items-center justify-center shadow ${
                    isAvailable ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                </span>
              </div>

              {/* Name, Title, Badges */}
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {badge && (
                    <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] clinic-accent-soft px-2 sm:px-2.5 py-0.5 rounded-full border font-bold">
                      ✦ {badge}
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 clinic-surface border clinic-border px-2 py-0.5 rounded-full text-[10px] sm:text-[11px]">
                    <span className="text-amber-400">★</span>
                    <strong className="clinic-text">{avgRating.toFixed(1)}</strong>
                    <span className="clinic-text-muted">({visibleReviews.length})</span>
                  </span>

                  <span
                    className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] border font-bold ${
                      isAvailable
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                        : 'bg-red-500/10 text-red-400 border-red-500/25'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isAvailable ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'
                      }`}
                    />
                    {isAvailable ? t(locale, 'available') : t(locale, 'unavailable')}
                  </span>
                </div>

                <h1 className="text-base sm:text-2xl font-alexandria font-bold clinic-text leading-snug truncate">
                  {name}
                </h1>
                <p className="text-[11px] sm:text-sm clinic-accent-text font-semibold leading-snug line-clamp-2">
                  {title}
                </p>
              </div>
            </div>

            {/* Bio & Address: Compact & Clean on Mobile */}
            {(bio || address) && (
              <div className="clinic-main/80 border clinic-border rounded-2xl p-3 sm:p-3.5 space-y-2">
                {bio && (
                  <div>
                    <p
                      className={`text-[11px] sm:text-xs clinic-text-secondary leading-relaxed ${
                        bioExpanded ? '' : 'line-clamp-2 sm:line-clamp-none'
                      }`}
                    >
                      {bio}
                    </p>
                    {bio.length > 90 && (
                      <button
                        type="button"
                        onClick={() => setBioExpanded(!bioExpanded)}
                        className="sm:hidden text-[10px] font-bold clinic-accent-text mt-1"
                      >
                        {bioExpanded
                          ? locale === 'ar'
                            ? 'عرض أقل'
                            : 'Show less'
                          : locale === 'ar'
                            ? 'اقرئي المزيد...'
                            : 'Read more...'}
                      </button>
                    )}
                  </div>
                )}

                {address && (
                  <p className="flex items-start gap-1.5 text-[11px] clinic-text-muted pt-1.5 border-t clinic-border">
                    <span className="clinic-accent-text shrink-0">📍</span>
                    <span className="leading-relaxed">{address}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right/Bottom Action Bar: CTA + 1-Row Icon Contact Strip on Mobile */}
          <div className="lg:col-span-4 w-full space-y-2.5">
            <button
              type="button"
              onClick={scrollToBooking}
              className="w-full clinic-accent-bg text-white py-3 px-4 rounded-2xl text-xs sm:text-sm font-bold shadow-glow hover:opacity-95 active:scale-[0.98] transition flex items-center justify-center gap-2"
            >
              <span>📅</span>
              <span>{locale === 'ar' ? 'احجزي موعدك الآن' : 'Book Appointment Now'}</span>
            </button>

            {contactItems.length > 0 && (
              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(4, contactItems.length)}, minmax(0, 1fr))`,
                }}
              >
                {contactItems.map((item) => (
                  <a
                    key={item.key}
                    href={item.href}
                    target={item.external ? '_blank' : undefined}
                    rel={item.external ? 'noopener noreferrer' : undefined}
                    className={`border rounded-2xl py-2.5 px-1.5 flex flex-col items-center justify-center gap-1 active:scale-95 transition ${item.cls}`}
                  >
                    {item.icon}
                    <span className="text-[10px] sm:text-[11px] font-bold truncate max-w-full">
                      {item.label}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}