import { headers } from 'next/headers'

/** « JP », « FR » : le pays d'où l'on regarde le site. `null` en local. */
export const visitorCountry = async () => (await headers()).get('x-vercel-ip-country')
