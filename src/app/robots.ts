import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

const PRIVATE = ['/admin', '/api', '/auth']
/**
 * Une page sans fin de variantes. Chacune des 9 000 pages du site mène à « Connexion » et à
 * « S'inscrire » avec l'adresse où revenir : 18 000 pages inutiles pour un moteur de recherche, qui
 * n'en lit qu'un peu chaque jour. Les mois et les filtres, eux, se suivent sans fin.
 */
const ENDLESS = [
  '/login',
  '/signup',
  '/reset-password',
  '/onboarding',
  '/account',
  '/calendar?',
  '/groups?',
  '/mvs?',
  '/search?',
]
/** Ils ne lisent que le lien qu'on partage, pour en montrer la carte : un calendrier filtré aussi. */
const LINK_PREVIEWS = [
  'Twitterbot',
  'facebookexternalhit',
  'LinkedInBot',
  'Discordbot',
  'Slackbot',
  'TelegramBot',
  'WhatsApp',
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: [...PRIVATE, ...ENDLESS] },
      { userAgent: LINK_PREVIEWS, allow: '/', disallow: PRIVATE },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
