'use client'

import { useState } from 'react'
import { useClinic } from '@/lib/clinic-context'
import { t } from '@/lib/i18n'

export default function ReviewsSection({ locale: propLocale }) {
  const { settings, locale: ctxLocale } = useClinic()
  const locale = propLocale || ctxLocale
  const [paused, setPaused] = useState(false)

  const reviews = (settings.reviews || []).filter((r) => r.visible !== false)
  if (reviews.length === 0) return null

  const avg = reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / reviews.length
  const durationSec = Math.max(18, reviews.length * 6)

  // نكرر القائمة مرتين لعمل حركة مستمرة بلا توقف أو فراغ
  const loopReviews = [...reviews, ...reviews]

  return (
    <section className="clinic-card border clinic-border rounded-3xl p-4 sm:p-6 shadow-card space-y-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-alexandria font-bold clinic-text">
            {t(locale, 'reviews')}
          </h2>
          <p className="text-[11px] clinic-text-muted">
            {locale === 'ar'
              ? 'تجارب حقيقية لمريضات العيادة (المس الرأي لإيقاف الحركة)'
              : 'Verified patient experiences (tap to pause)'}
          </p>
        </div>

        <div className="flex items-center gap-2 clinic-surface border clinic-border px-3 py-1.5 rounded-full">
          <span className="text-amber-400 text-xs">★★★★★</span>
          <span className="clinic-text font-bold text-xs">{avg.toFixed(1)}</span>
          <span className="clinic-text-muted text-[11px]">
            ({reviews.length} {t(locale, 'reviewCount')})
          </span>
        </div>
      </div>

      {/* Marquee Viewport */}
      <div
        dir="ltr"
        className="relative overflow-hidden py-1"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        style={{
          maskImage:
            'linear-gradient(to right, transparent, black 5%, black 95%, transparent)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent, black 5%, black 95%, transparent)',
        }}
      >
        <div
          className="reviews-marquee-track flex w-max gap-3"
          style={{
            animationDuration: `${durationSec}s`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        >
          {loopReviews.map((review, idx) => (
            <div
              key={`${review.id || idx}-${idx}`}
              dir={locale === 'ar' ? 'rtl' : 'ltr'}
              className="clinic-main w-[265px] sm:w-[290px] shrink-0 p-4 rounded-2xl border clinic-border flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-full clinic-accent-bg flex items-center justify-center text-white font-bold text-xs shrink-0">
                      {(review.name || 'م').charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <span className="block font-bold text-xs clinic-text truncate">
                        {review.name}
                      </span>
                      <span className="block text-[10px] clinic-text-muted">{review.date}</span>
                    </div>
                  </div>
                  <span className="text-amber-400 text-xs shrink-0">
                    {'★'.repeat(review.rating || 5)}
                  </span>
                </div>

                <p className="text-xs clinic-text-secondary leading-relaxed">
                  “{review.text}”
                </p>
              </div>

              <div className="flex items-center gap-1 text-[10px] text-emerald-400 font-bold">
                <span>✓</span>
                <span>{locale === 'ar' ? 'زيارة مؤكدة' : 'Verified visit'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <style jsx>{`
        @keyframes reviews-marquee {
          0% {
            transform: translate3d(0, 0, 0);
          }
          100% {
            transform: translate3d(-50%, 0, 0);
          }
        }
        .reviews-marquee-track {
          animation-name: reviews-marquee;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          will-change: transform;
        }
      `}</style>
    </section>
  )
}