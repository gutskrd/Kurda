/** The words of a question a stand-in database is asked: an often-asked one comes with a name beside them (`db/often.ts`). */
export const wordsOf = (asked: string | { text: string }): string => (typeof asked === 'string' ? asked : asked.text);
