import { createHash } from 'node:crypto'

/**
 * Ce mot de passe figure-t-il dans une fuite de données connue ?
 *
 * On interroge « Pwned Passwords » (gratuit, sans clé) SANS lui donner le mot
 * de passe : on calcule son empreinte SHA-1, on n'envoie que ses 5 premiers
 * caractères, le service renvoie les ~1 000 empreintes qui commencent pareil,
 * et la comparaison se fait ici.
 *
 * Service en panne → `false` : mieux vaut laisser passer que bloquer toutes
 * les inscriptions.
 */
export async function isLeakedPassword(password: string): Promise<boolean> {
  const hash = createHash('sha1').update(password).digest('hex').toUpperCase()
  const prefix = hash.slice(0, 5)
  const suffix = hash.slice(5)

  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      // Le service complète sa réponse avec de fausses lignes (compteur à 0) :
      // sa taille ne trahit plus le préfixe demandé.
      headers: { 'Add-Padding': 'true', 'User-Agent': 'KStage' },
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    })
    if (!res.ok) return false
    const lines = (await res.text()).split('\n')
    return lines.some((line) => {
      const [candidate, count] = line.trim().split(':')
      return candidate === suffix && Number(count) > 0
    })
  } catch (err) {
    console.error('[leaked-password]', err)
    return false
  }
}
