/** Where a lesson is begun or gone on with. It is played with hearts; practice, reviews and jump tests load elsewhere and have none. */
export const sessionPath = (lessonId: string): string => `/lessons/${encodeURIComponent(lessonId)}/session?hearts=1&checks=1`;
