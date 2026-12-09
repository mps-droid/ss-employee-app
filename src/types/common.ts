/**
 * Pieces many answers share. Every shape in src/types follows API v2's mappers in ss-backend,
 * which decide what the server sends: dates are "YYYY-MM-DD", times of day "HH:mm", and
 * instants ISO 8601 with the Eastern offset ("2026-11-19T09:05:00-05:00").
 */

/** Someone an answer names. */
export interface PersonRef {
  id: number;
  name: string | null;
}

/** A city. */
export interface Place {
  id: number;
  name: string;
}

/** A state or country, with its ISO code ("FL", "US"). */
export interface PlaceWithCode extends Place {
  code: string | null;
}

/** An address as every answer sends it; one_line is all of it on one line. */
export interface Address {
  /** null for a guest's address, which isn't saved on its own. */
  id: number | null;
  user_id: number | null;
  label: string | null;
  address: string | null;
  address_line_2: string | null;
  city: Place | null;
  state: PlaceWithCode | null;
  country: PlaceWithCode | null;
  postal_code: string | null;
  address_lat: number | null;
  address_long: number | null;
  google_map_link: string | null;
  access_notes: string | null;
  is_primary: boolean;
  one_line: string;
  created_at?: string | null;
  updated_at?: string | null;
}

/** An address as a picker shows it. */
export interface AddressPick {
  id: number;
  label: string | null;
  one_line: string;
  is_primary: boolean;
}

/** A service, by name. */
export interface ServiceRef {
  id: number;
  name: string;
}
