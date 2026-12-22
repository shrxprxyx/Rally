import type { Coords } from './courts';

// Cities a player can pick when the phone's location is off. Looking up a typed place depends on a service that many Android
// phones do not have, so this list is the choice that always works. The point is the middle of the city: the courts are
// ordered by distance from it, and nothing more exact is needed or kept.
export type City = { name: string } & Coords;

export const CITIES: City[] = [
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { name: 'Mysuru', lat: 12.2958, lng: 76.6394 },
  { name: 'Hyderabad', lat: 17.385, lng: 78.4867 },
  { name: 'Kochi', lat: 9.9312, lng: 76.2673 },
  { name: 'Mumbai', lat: 19.076, lng: 72.8777 },
  { name: 'Pune', lat: 18.5204, lng: 73.8567 },
  { name: 'Delhi', lat: 28.6139, lng: 77.209 },
  { name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
];
