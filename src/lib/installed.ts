/** Ouvert depuis l'écran d'accueil, et non dans un onglet. */
export const isInstalled = (): boolean =>
  window.matchMedia('(display-mode: standalone)').matches ||
  Boolean((navigator as { standalone?: boolean }).standalone)
