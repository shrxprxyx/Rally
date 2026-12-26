import { type CreateFacilityInput, type Sport, type UpdateFacilityInput, type VerificationStatus } from '@rally/shared';
import type { BadgeTone } from '../components/ui';

// The owner's facilities and courts, as GET /v1/owner/facilities and /v1/owner/facilities/:id/courts answer. Plain TypeScript,
// tested in facilities.spec.ts.
export type FacilityItem = {
  id: string;
  name: string;
  address: string;
  description: string | null;
  location: { lat: number; lng: number };
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  createdAt: string;
};
export type FacilitiesPage = { items: FacilityItem[]; limit: number; offset: number };

export type OwnerCourt = {
  id: string;
  facilityId: string;
  name: string;
  description: string | null;
  requiresApproval: boolean;
  sports: Sport[];
  hours: { weekday: number; opensAt: string; closesAt: string; slotMinutes: number }[];
  prices: { sport: Sport; weekday: number; startTime: string; endTime: string; pricePaise: number }[];
  images: { id: string; path: string; position: number; url: string }[];
};

const STATUS: Record<VerificationStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'In review', tone: 'warning' },
  verified: { label: 'Verified', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
};
export const verificationBadge = (status: VerificationStatus) => STATUS[status];

// What the owner should understand about the status, in a sentence.
export function verificationNote(f: Pick<FacilityItem, 'verificationStatus' | 'rejectionReason'>): string {
  if (f.verificationStatus === 'verified') return 'Players can find and book your courts.';
  if (f.verificationStatus === 'rejected') return `Rally turned this down${f.rejectionReason ? `: ${f.rejectionReason}` : '.'} Fix it and save, and it goes back for review.`;
  return 'Rally is checking this facility. Players cannot see its courts until it is verified.';
}

// A court is ready to take bookings when it has opening hours and a price. Without either, no slot can be booked.
export const courtIsReady = (c: Pick<OwnerCourt, 'hours' | 'prices'>) => c.hours.length > 0 && c.prices.length > 0;
export const courtNeeds = (c: Pick<OwnerCourt, 'hours' | 'prices'>): string | null => {
  if (c.hours.length === 0 && c.prices.length === 0) return 'Add opening hours and prices';
  if (c.hours.length === 0) return 'Add opening hours';
  if (c.prices.length === 0) return 'Add prices';
  return null;
};

// The form: everything is text while the owner types, and becomes numbers when it is checked.
export type FacilityDraft = { name: string; address: string; description: string; lat: string; lng: string };
export const EMPTY_DRAFT: FacilityDraft = { name: '', address: '', description: '', lat: '', lng: '' };

export const draftFrom = (f: FacilityItem): FacilityDraft => ({
  name: f.name,
  address: f.address,
  description: f.description ?? '',
  lat: String(f.location.lat),
  lng: String(f.location.lng),
});

export type DraftErrors = Partial<Record<keyof FacilityDraft, string>>;

function coordinate(text: string, label: string, min: number, max: number): { value?: number; error?: string } {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return { error: `Enter the ${label}` };
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { error: `The ${label} must be a number, like 12.9716` };
  if (value < min || value > max) return { error: `The ${label} must be between ${min} and ${max}` };
  return { value };
}

// Checks the form with the API's own limits (120 characters for the name and so on). Messages say what to fix.
export function checkDraft(draft: FacilityDraft): { ok: true; input: CreateFacilityInput } | { ok: false; errors: DraftErrors } {
  const errors: DraftErrors = {};
  const name = draft.name.trim();
  const address = draft.address.trim();
  if (!name) errors.name = 'Enter the facility name';
  else if (name.length > 120) errors.name = 'Use at most 120 characters';
  if (!address) errors.address = 'Enter the address';
  else if (address.length > 300) errors.address = 'Use at most 300 characters';
  if (draft.description.length > 2000) errors.description = 'Use at most 2000 characters';
  const lat = coordinate(draft.lat, 'latitude', -90, 90);
  const lng = coordinate(draft.lng, 'longitude', -180, 180);
  if (lat.error) errors.lat = lat.error;
  if (lng.error) errors.lng = lng.error;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const description = draft.description.trim();
  return { ok: true, input: { name, address, ...(description && { description }), location: { lat: lat.value!, lng: lng.value! } } };
}

// Only what differs from what is saved, so a save never overwrites what the owner did not touch. An emptied description is sent
// as an empty string: the API stores it, and the owner sees it blank.
export function changesFrom(facility: FacilityItem, input: CreateFacilityInput): UpdateFacilityInput {
  const changes: UpdateFacilityInput = {};
  if (input.name !== facility.name) changes.name = input.name;
  if (input.address !== facility.address) changes.address = input.address;
  if ((input.description ?? '') !== (facility.description ?? '')) changes.description = input.description ?? '';
  if (input.location.lat !== facility.location.lat || input.location.lng !== facility.location.lng) changes.location = input.location;
  return changes;
}

// A phone's position, as the text the form holds. Six decimals is about 10 cm, which is more than a court needs.
export const coordinateText = (value: number) => String(Math.round(value * 1e6) / 1e6);
