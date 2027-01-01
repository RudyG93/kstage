import { unstable_isUnrecognizedActionError, unstable_rethrow } from 'next/navigation'
import type { PlainMessage } from '@/lib/i18n/translate'

export type Refused = { error: PlainMessage }

export const isRefused = (answer: unknown): answer is Refused =>
  typeof answer === 'object' && answer !== null && 'error' in answer

/**
 * Une action du serveur qui répond toujours, même hors réseau. Une coupure lève une erreur, et
 * React remplaçait alors toute la page par l'écran d'erreur, avec ce qu'on venait d'y écrire.
 */
export const reachable =
  <Args extends unknown[], Answer>(action: (...args: Args) => Promise<Answer>) =>
  async (...args: Args): Promise<Answer | Refused> => {
    try {
      return await action(...args)
    } catch (error) {
      // Pour Next, une redirection est une erreur : elle suit son chemin.
      unstable_rethrow(error)
      return {
        error: unstable_isUnrecognizedActionError(error)
          ? 'KStage was just updated. Reload the page, then try again.'
          : 'That didn’t go through. Check your connection, then try again.',
      }
    }
  }
