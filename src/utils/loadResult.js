/**
 * What a reload should put in state for one table, given the query result and what is
 * already there.
 *
 * A failed query keeps the previous rows. Writes reload everything after an error, and
 * an error usually means the connection dropped — so `data || []` turned "your save
 * failed" into an app with no fixtures, no attendance and no stats, at exactly the
 * moment the toast told the user to check their connection.
 */
export function rowsOrPrevious(result, previous) {
  if (result?.error) return previous;
  return result?.data || [];
}
