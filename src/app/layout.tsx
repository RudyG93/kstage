import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono, Bricolage_Grotesque } from 'next/font/google'
import { Suspense } from 'react'
import { preconnect } from 'react-dom'
import Link from '@/components/ui/link'
import { SITE_URL } from '@/lib/site'
import { Toaster } from 'sonner'
import './globals.css'
import { ThemeProvider } from '@/components/layout/theme-provider'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { SiteNav } from '@/components/layout/site-nav'
import { HeaderSearch } from '@/components/search/header-search'
import { Footer } from '@/components/layout/footer'
import { InstallListener } from '@/components/layout/install-listener'
import { InstantNavigation } from '@/components/layout/instant-navigation'
import { TimezoneCookie } from '@/components/layout/timezone-cookie'
import { NotificationOpenTracker } from '@/components/analytics/notification-open-tracker'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { HeaderBack } from '@/components/layout/header-back'
import { HeaderViewer } from '@/components/layout/header-viewer'
import { LanguageMenu } from '@/components/layout/language-menu'
import { MoreMenu } from '@/components/layout/more-menu'
import { OfflineNote } from '@/components/layout/offline-note'
import { getT } from '@/lib/i18n/server'
import { getDeviceTimeZone } from '@/lib/profiles/timezone'
import { LocaleProvider } from '@/lib/i18n/provider'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  // Precharge en NON (perf 2026-08-22) : 23 108 octets pousses en haute
  // priorite sur 100 % des pages publiques, alors que les deux seuls usages de
  // font-mono vivent dans /admin. Le @font-face reste emis : l'admin la charge
  // en lazy, en display swap, sur une page lue par une personne.
  preload: false,
})

const bricolage = Bricolage_Grotesque({
  variable: '--font-bricolage',
  subsets: ['latin'],
  weight: ['600', '700', '800'],
})

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  const title = t('KStage — your k-pop calendar')
  const description = t(
    'Your k-pop calendar — releases, music videos, music shows, concerts and birthdays.',
  )
  return {
    metadataBase: new URL(SITE_URL),
    // Google Search Console : à garder, Google revérifie la balise régulièrement.
    verification: { google: 'C_EqN6nUm2Yh3mgjtPk2EK4D9cPKOQtAcZkFroZ_y80' },
    title: { default: title, template: '%s · KStage' },
    description,
    manifest: '/manifest.webmanifest',
    // L'iPhone fabriquait ses propres liens vers un plan, pour les seules adresses
    // qu'il reconnaissait. Les nôtres sont là pour toutes les salles.
    formatDetection: { address: false, date: false, telephone: false, email: false },
    appleWebApp: { capable: true, title: 'KStage', statusBarStyle: 'black-translucent' },
    // L'adresse de chaque page, sans ses réglages (« ?month= », « ?q= »), pour Google et pour un lien
    // partagé. Titre et description sont ceux de la page. Ne rien en redire ailleurs : une page qui
    // déclare `openGraph` perd le nom et l'image du site.
    alternates: { canonical: './' },
    openGraph: { type: 'website', siteName: 'KStage', url: './' },
    twitter: { card: 'summary_large_image' },
  }
}

/** Une image qui n'arrive pas laisse sa case vide (`globals.css`), pas une icône cassée. */
const HIDE_DEAD_IMAGES = `for (const type of ['error', 'load'])
  document.addEventListener(type, ({ target }) => {
    if (target.tagName === 'IMG') target.toggleAttribute('data-dead', type === 'error')
  }, true)`

export const viewport: Viewport = {
  themeColor: '#0B0D12',
  width: 'device-width',
  initialScale: 1,
}

// La langue vient des en-têtes de la requête : aucun aller-retour, le shell
// (header, nav, footer) part tout de suite. L'auth, elle, vit dans
// <HeaderViewer/>, sous Suspense.
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const t = await getT()
  // Les photos et les vignettes viennent de là : on ouvre la connexion d'avance.
  preconnect('https://res.cloudinary.com')
  preconnect('https://i.ytimg.com')

  return (
    <html
      lang={t.locale}
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        {/* Avant React : une image morte l'est souvent avant que la page soit prête. */}
        <script dangerouslySetInnerHTML={{ __html: HIDE_DEAD_IMAGES }} />
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          <LocaleProvider locale={t.locale}>
            {/* Header : retour, logo, puis à droite langue, compte et menu. Sur
              téléphone, la navigation et la recherche sont dans la barre du bas. */}
            {/* Skip-link (WCAG 2.4.1) : premier focus de la page — le clavier
              saute header + nav vers le contenu. Visible seulement au focus. */}
            <a
              href="#main"
              className="focus:bg-primary focus:text-primary-foreground sr-only z-50 rounded-md focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:px-3 focus:py-2 focus:text-sm focus:font-semibold"
            >
              {t('Skip to content')}
            </a>
            <header className="bg-background sticky top-0 z-30 border-b">
              {/* Grid 3 zones (gauche/centre/droite) : la recherche est centrée au
                lieu de pousser les groupes avec un flex-1 déséquilibré. */}
              <div className="mx-auto grid h-14 w-full max-w-[1400px] grid-cols-[auto_1fr_auto] items-center gap-3 px-3 md:px-4">
                <div className="flex items-center gap-2 md:gap-3">
                  <Link
                    href="/"
                    className="flex shrink-0 items-center gap-1.5 transition-opacity hover:opacity-80"
                  >
                    <span className="bg-primary text-primary-foreground font-heading flex size-[27px] items-center justify-center rounded-md text-[14px] font-extrabold">
                      K
                    </span>
                    <span className="font-heading hidden text-base font-extrabold min-[350px]:inline">
                      Stage
                    </span>
                  </Link>
                  <HeaderBack />
                  <SiteNav variant="header" />
                </div>
                <div className="flex min-w-0 justify-center">
                  <div className="hidden w-full max-w-md md:block">
                    <HeaderSearch />
                  </div>
                </div>
                <div className="flex items-center gap-1 md:gap-2">
                  <div className="hidden md:flex">
                    <ThemeToggle />
                  </div>
                  <LanguageMenu />
                  {/* Le seul morceau viewer-dependant du shell — async
                    sous Suspense, le reste du header ne l'attend plus. */}
                  <Suspense fallback={<span className="inline-block size-8" aria-hidden />}>
                    <HeaderViewer />
                  </Suspense>
                  <MoreMenu />
                </div>
              </div>
            </header>
            <OfflineNote />
            <main
              id="main"
              tabIndex={-1}
              className="flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] outline-none md:pb-6"
            >
              {children}
            </main>
            <SiteNav variant="bottom" />
            <Footer />
            <Toaster position="bottom-right" richColors closeButton />
            <TimezoneCookie served={await getDeviceTimeZone()} />
            <InstallListener />
            <Suspense fallback={null}>
              <InstantNavigation />
            </Suspense>
            {/* Attribution des ouvertures de push (`?src=push`). */}
            <NotificationOpenTracker />
          </LocaleProvider>
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
