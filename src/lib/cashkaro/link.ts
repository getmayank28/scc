/**
 * CashKaro's tracking link for one click.
 *
 * CashKaro reserves p1 for itself, so it's sent empty; our click id goes in p2
 * and our user id in p3. Both come back on every row of their daily MIS,
 * which is how a report row is matched to the click.
 */
export function buildTrackingUrl(
  template: string,
  ids: { clickId: string; userId: string },
): string {
  const url = new URL(template);
  url.searchParams.set("p1", "");
  url.searchParams.set("p2", ids.clickId);
  url.searchParams.set("p3", ids.userId);
  return url.toString();
}
