import { createHmac } from 'node:crypto'

/**
 * Empreinte du jour d'un expéditeur sans compte : elle permet de compter ses
 * messages sans garder son adresse. Avec la date dedans, elle change chaque jour ;
 * avec la clé, personne ne peut retrouver l'adresse en essayant toutes les autres.
 */
export function senderKey(ip: string, secret: string, now = new Date()): string {
  return createHmac('sha256', secret)
    .update(`${now.toISOString().slice(0, 10)}|${ip}`)
    .digest('hex')
}
