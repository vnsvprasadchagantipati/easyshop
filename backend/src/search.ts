/**
 * Escapes PostgreSQL LIKE metacharacters so the supplied text is searched
 * literally rather than interpreted as a pattern.
 */
export function escapeLikeLiteral(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
