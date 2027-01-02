/**
 * Posé avant React : une image morte l'est souvent avant que la page soit prête.
 *
 * Toutes nos images passent par Cloudinary, dont la formule gratuite a une limite par mois. S'il
 * ne répond pas, l'image d'origine prend la place, plus lourde mais là. Si elle manque aussi, sa
 * case reste vide (`globals.css`), sans icône cassée.
 */
export const RESCUE_IMAGES = `document.addEventListener('error', ({ target }) => {
  if (target.tagName !== 'IMG') return
  const sent = /^https:\\/\\/res\\.cloudinary\\.com\\/.+\\/(https?%3A[^/]+)$/.exec(target.currentSrc || target.src)
  if (!sent) return target.toggleAttribute('data-dead', true)
  target.removeAttribute('srcset')
  target.src = decodeURIComponent(sent[1])
}, true)
document.addEventListener('load', ({ target }) => {
  if (target.tagName === 'IMG') target.toggleAttribute('data-dead', false)
}, true)`
