/** Ce qu'il faut lire d'un passage pour savoir quelle vidéo ouvrir. */
export const STAGE_VIDEO = 'stage_url, stage_alt_url, video_blocked_in'

interface StageVideo {
  stage_url: string | null
  /** Le même passage, filmé autrement, pour les pays où le premier est bloqué. */
  stage_alt_url: string | null
  /** Pays (« JP ») où YouTube refuse `stage_url`. */
  video_blocked_in: string[] | null
}

/**
 * Pur : la vidéo qui s'ouvre dans ce pays. MBC et SBS bloquent leurs scènes au Japon : la moitié
 * des passages y menaient à « Vidéo non disponible » (2027-01-02).
 */
function stageVideoIn(
  { stage_url, stage_alt_url, video_blocked_in }: StageVideo,
  country: string | null,
): { stage_url: string | null; isBlocked: boolean } {
  if (!country || !video_blocked_in?.includes(country)) return { stage_url, isBlocked: false }
  return { stage_url: stage_alt_url, isBlocked: stage_url !== null && stage_alt_url === null }
}

/** Des passages, chacun avec la vidéo que ce visiteur peut ouvrir. */
export const stagesIn = <S extends StageVideo>(stages: readonly S[], country: string | null) =>
  stages.map((stage) => ({ ...stage, ...stageVideoIn(stage, country) }))
