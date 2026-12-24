import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Coords } from '../lib/courts';
import { loadHomePlace } from '../lib/homePlaceStore';
import type { City } from '../lib/places';
import { useAuth } from '../providers/AuthProvider';

// Where the player is, for ordering courts by distance. The device location when it is allowed. When it is not (denied,
// or location is switched off), the player names a place instead, so there is never a dead end. The place is kept for as long
// as the app runs. A home location saved in the profile is used at once instead of asking.
export type LocationState =
  | { status: 'locating' }
  | { status: 'ready'; coords: Coords; source: 'device' | 'place'; label?: string }
  | { status: 'needsPlace'; reason: NoLocationReason };

// denied: the player said no, and Android will ask again. blocked: said no for good, so only the phone's settings can change
// it (asking again shows nothing). unavailable: allowed, but location is switched off on the phone or there is no fix.
export type NoLocationReason = 'denied' | 'blocked' | 'unavailable';

// A last known position up to ten minutes old is plenty for sorting courts, and it answers at once.
const MAX_AGE_MS = 10 * 60_000;

async function readDevice(): Promise<{ coords: Coords } | { reason: NoLocationReason }> {
  const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return { reason: canAskAgain ? 'denied' : 'blocked' };
  try {
    const position = (await Location.getLastKnownPositionAsync({ maxAge: MAX_AGE_MS })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { coords: { lat: position.coords.latitude, lng: position.coords.longitude } };
  } catch {
    // Allowed, but the phone cannot say: location services are off, or there is no fix.
    return { reason: 'unavailable' };
  }
}

export function useLocation() {
  const profileId = useAuth().profile?.id;
  const [state, setState] = useState<LocationState>({ status: 'locating' });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const locate = useCallback(async () => {
    setState({ status: 'locating' });
    const found = await readDevice();
    if (!mounted.current) return;
    if ('coords' in found) return setState({ status: 'ready', coords: found.coords, source: 'device' });
    // The phone cannot say where it is. A saved home location is the next best thing, and no question to answer.
    const home = profileId ? await loadHomePlace(profileId) : null;
    if (!mounted.current) return;
    setState(home ? { status: 'ready', coords: { lat: home.lat, lng: home.lng }, source: 'place', label: home.name } : { status: 'needsPlace', reason: found.reason });
  }, [profileId]);

  useEffect(() => {
    void locate();
  }, [locate]);

  const setCity = useCallback((city: City) => {
    setState({ status: 'ready', coords: { lat: city.lat, lng: city.lng }, source: 'place', label: city.name });
  }, []);

  // The player may have turned location on in the phone's settings. Coming back to the app, try again.
  const waiting = state.status === 'needsPlace';
  useEffect(() => {
    if (!waiting) return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void locate();
    });
    return () => subscription.remove();
  }, [waiting, locate]);

  // Looks up a typed place. Returns a message to show when it cannot be found, or null when the place was accepted.
  const setPlace = useCallback(async (text: string): Promise<string | null> => {
    const query = text.trim();
    if (query.length < 2) return 'Type a city or an area.';
    try {
      const [match] = await Location.geocodeAsync(query);
      if (!match) return "We couldn't find that place. Try a city or an area name.";
      if (mounted.current) setState({ status: 'ready', coords: { lat: match.latitude, lng: match.longitude }, source: 'place', label: query });
      return null;
    } catch {
      // Android's place search needs a service some phones lack, so a failure here is no sign of a bad connection.
      return "Place search isn't working on this phone. Pick a city from the list instead.";
    }
  }, []);

  return { state, locate, setCity, setPlace };
}
