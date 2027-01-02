/**
 * Débordée, la base abandonne une lecture au bout de trois secondes, et la page entière tombait avec
 * elle : l'accueil et la recherche, deux fois le 2 janvier 2027. La même question, reposée aussitôt,
 * passe presque toujours.
 *
 * L'en-tête change la question : sans lui, Next rend la réponse déjà reçue.
 */
export const steadyFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init)
  const isReading = /^(?:GET|HEAD)$/i.test(init?.method ?? 'GET')
  if (response.status !== 500 || !isReading) return response
  const headers = new Headers(init?.headers)
  headers.set('x-retry-count', '1')
  return fetch(input, { ...init, headers })
}
