/**
 * Les abréviations que les fans tapent, et que ni le nom ni les alias ne disent. Elles ne
 * servent qu'à chercher : dans `name_aliases`, « BP » ou « MX » tromperaient les robots, qui
 * y lisent le nom des artistes dans des titres de vidéos.
 */
const NICKNAMES: Record<string, string> = {
  ald1: 'alpha-drive-one',
  atz: 'ateez',
  baemon: 'babymonster',
  bnd: 'boynextdoor',
  bp: 'blackpink',
  dbsk: 'tvxq',
  dc: 'dreamcatcher',
  enha: 'enhypen',
  gd: 'gdragon',
  gidle: 'idle',
  h2h: 'hearts2hearts',
  jk: 'jung-kook',
  kiof: 'kissoflife',
  lsf: 'lesserafim',
  mx: 'monstax',
  njz: 'newjeans',
  nwjns: 'newjeans',
  omg: 'ohmygirl',
  p1h: 'p1harmony',
  ptg: 'pentagon',
  rv: 'redvelvet',
  sj: 'super-junior',
  skz: 'straykids',
  soshi: 'girls-generation',
  suju: 'super-junior',
  svt: 'seventeen',
  tbz: 'theboyz',
  xdh: 'xdinaryheroes',
}

/** `key` : une saisie déjà normalisée. */
export const slugOfNickname = (key: string): string | undefined =>
  Object.hasOwn(NICKNAMES, key) ? NICKNAMES[key] : undefined
