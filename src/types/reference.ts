/**
 * The public lists under /web, which take no token. Services come whole, as { items }; countries
 * and states come a page at a time as PlaceWithCode, and cities as Place (see ./common).
 */

/** A service the business offers. No price: that is agreed per client. */
export interface Service {
  id: number;
  name: string;
  abbreviation: string | null;
  description: string | null;
  average_rating: number | null;
  rating: number | null;
}
