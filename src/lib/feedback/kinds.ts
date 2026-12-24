export const FEEDBACK_KINDS = ['data', 'bug', 'idea'] as const
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]

/** Mêmes bornes que la contrainte `feedback_body_check` (0084). */
export const BODY_MIN = 10
export const BODY_MAX = 1000
