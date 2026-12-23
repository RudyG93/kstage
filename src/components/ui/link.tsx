import NextLink from 'next/link'

/**
 * Le lien du site, à utiliser partout à la place de `next/link`.
 *
 * Next interroge le serveur pour CHAQUE lien visible (35 fois sur l'accueil, 250
 * en parcourant les groupes). Ici ça n'accélérait rien, et ça ralentissait le
 * défilement. `InstantNavigation` charge d'avance ce qui sert vraiment.
 */
const Link: typeof NextLink = (props) => <NextLink prefetch={false} {...props} />

export default Link
