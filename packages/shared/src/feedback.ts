/** Feedback dos usuários: opinião, sugestão ou problema (bug), com até 4.000 caracteres e 3 fotos. */
export const FEEDBACK_TYPES = ["suggestion", "bug", "opinion"] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];
export const FEEDBACK_LABEL: Record<FeedbackType, string> = { suggestion: "Sugestão", bug: "Problema (bug)", opinion: "Opinião" };
export const FEEDBACK_MAX_CHARS = 4000;
export const FEEDBACK_MAX_PHOTOS = 3;
