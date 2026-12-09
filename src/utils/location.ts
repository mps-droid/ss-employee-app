import Geolocation from '@react-native-community/geolocation';

/**
 * Where the phone is, for a clock-in or clock-out: { latitude, longitude }, or null when
 * location is off, refused or slow. The server takes the visit without it; the office only
 * hears when a clock-in is far from the site.
 */
// A type, not an interface, so it can go as an upload's fields.
export type Position = {
  latitude: number;
  longitude: number;
};

export const getPosition = ({ timeout = 8000 }: { timeout?: number } = {}) =>
  new Promise<Position | null>(resolve => {
    try {
      Geolocation.getCurrentPosition(
        position => {
          const latitude = Number(position?.coords?.latitude);
          const longitude = Number(position?.coords?.longitude);
          resolve(
            Number.isFinite(latitude) && Number.isFinite(longitude)
              ? { latitude, longitude }
              : null,
          );
        },
        () => resolve(null),
        { enableHighAccuracy: true, timeout, maximumAge: 60000 },
      );
    } catch {
      resolve(null);
    }
  });
