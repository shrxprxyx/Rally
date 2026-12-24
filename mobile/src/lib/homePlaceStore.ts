import * as SecureStore from 'expo-secure-store';
import { type HomePlace, homePlaceKey, parseHomePlace, serializeHomePlace } from './homePlace';

// The phone's saved copy of the home location, in secure storage (the same place as the login session). A failure to read means
// "nothing saved": the app still opens and asks again.
export async function loadHomePlace(profileId: string): Promise<HomePlace | null> {
  try {
    return parseHomePlace(await SecureStore.getItemAsync(homePlaceKey(profileId)));
  } catch {
    return null;
  }
}

export const saveHomePlace = (profileId: string, place: HomePlace) => SecureStore.setItemAsync(homePlaceKey(profileId), serializeHomePlace(place));
