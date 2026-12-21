import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Alexandria, IBM_Plex_Sans_Arabic } from 'next/font/google'
import { ClinicSettingsProvider } from '@/lib/clinic-context'
import PwaInstallPrompt from '@/components/PwaInstallPrompt'
import { Analytics } from '@vercel/analytics/next'

const alexandria = Alexandria({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-alexandria',
})

const ibmPlex = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex',
})

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://dr-abeer-eldali.vercel.app'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),

  title: {
    default: 'عيادة دكتورة عبير الدالي | استشاري النساء والتوليد',
    template: '%s | عيادة دكتورة عبير الدالي',
  },

  description:
    'احجزي دورك أونلاين وتابعي ملفك الطبي والروشتات مع دكتورة عبير الدالي — استشاري ورئيس قسم النساء والتوليد بمستشفى MSH، استشاري المناظير والحقن المجهري.',

  keywords: [
    'دكتورة عبير الدالي',
    'عيادة دكتورة عبير الدالي',
    'دكتورة نساء وتوليد',
    'استشاري نساء وتوليد',
    'حجز دكتورة نساء وتوليد أونلاين',
    'متابعة حمل',
    'حقن مجهري',
    'مناظير نسائية',
    'Dr Abeer El-Dali',
  ],

  applicationName: 'عيادة دكتورة عبير الدالي',
  manifest: '/manifest.json',

  alternates: {
    canonical: '/booking',
  },

  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'عيادة د. عبير',
  },

  icons: {
    icon: [{ url: '/icon.ico', type: 'image/x-icon' }],
    shortcut: '/icon.ico',
    apple: '/icon.ico',
  },

  openGraph: {
    type: 'website',
    locale: 'ar_EG',
    url: '/booking',
    siteName: 'عيادة دكتورة عبير الدالي',
    title: 'عيادة دكتورة عبير الدالي | حجز المواعيد أونلاين',
    description:
      'احجزي موعدك أونلاين بنظام الدور وتابعي ملفك الطبي والروشتات بسهولة وأمان.',
    images: [
      {
        url: '/opengraph-image.png',
        width: 1200,
        height: 630,
        alt: 'عيادة دكتورة عبير الدالي',
      },
    ],
  },

  twitter: {
    card: 'summary_large_image',
    title: 'عيادة دكتورة عبير الدالي',
    description: 'احجزي دورك أونلاين وتابعي ملفك الطبي.',
    images: ['/opengraph-image.png'],
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#1A050A',
}

const clinicJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'MedicalClinic',
  name: 'عيادة دكتورة عبير الدالي',
  alternateName: "Dr. Abeer El-Dali's OB/GYN Clinic",
  url: SITE_URL,
  image: `${SITE_URL}/doctor.jpg`,
  medicalSpecialty: 'Obstetrics and Gynecology',
  description:
    'عيادة دكتورة عبير الدالي — استشاري ورئيس قسم النساء والتوليد بمستشفى MSH المتخصصة، استشاري المناظير والحقن المجهري.',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'برج الفاروق 2 حي الجامعة - بجوار الراتب الشامي مقابل وكالة أبو ريا',
    addressCountry: 'EG',
  },
  physician: {
    '@type': 'Physician',
    name: 'دكتورة عبير الدالي',
    medicalSpecialty: 'Obstetrics and Gynecology',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      data-theme="dark"
      className={`${alexandria.variable} ${ibmPlex.variable}`}
    >
      <body className="font-ibm-plex antialiased clinic-main overflow-x-hidden">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(clinicJsonLd) }}
        />
        <ClinicSettingsProvider>
          {children}
          <PwaInstallPrompt />
        </ClinicSettingsProvider>
        <Analytics />
      </body>
    </html>
  )
}
