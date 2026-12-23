import NextLink from 'next/link'

/**
 * Le lien du site, à utiliser partout à la place de `next/link`.
 *
 * Next interroge le serveur pour CHAQUE lien visible (35 fois sur l'accueil, 250
 * en parcourant les groupes). Ici ça n'accélérait rien, et ça ralentissait le
 * défilement. `InstantNavigation` charge d'avance ce qui sert vraiment.
 */
// `as` : garde la vérification des adresses internes que Next ajoute à son lien.
const Link = ((props) => <NextLink prefetch={false} {...props} />) as typeof NextLink

export default Link
