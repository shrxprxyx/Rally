// Distances shown to players are rounded to 100 m (NFR-10), so the exact figure never leaves the server.
export function roundedKm(metres: number): number {
  return Math.round(metres / 100) / 10;
}
