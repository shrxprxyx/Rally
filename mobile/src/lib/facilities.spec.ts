import { describe, expect, it } from 'vitest';
import { type FacilityItem, type OwnerCourt, changesFrom, checkDraft, coordinateText, courtNeeds, draftFrom, EMPTY_DRAFT, verificationBadge, verificationNote } from './facilities';

const facility: FacilityItem = {
  id: 'f1',
  name: 'Hub',
  address: '1 Main Road',
  description: null,
  location: { lat: 12.9784, lng: 77.6408 },
  verificationStatus: 'pending',
  rejectionReason: null,
  createdAt: '2031-01-01T00:00:00Z',
};
const filled = { name: 'Hub', address: '1 Main Road', description: '', lat: '12.9784', lng: '77.6408' };

describe('checkDraft', () => {
  it('turns a filled form into the API input, trimmed, with no empty description', () => {
    expect(checkDraft({ ...filled, name: '  Hub  ' })).toEqual({ ok: true, input: { name: 'Hub', address: '1 Main Road', location: { lat: 12.9784, lng: 77.6408 } } });
    const withText = checkDraft({ ...filled, description: ' Four courts ' });
    expect(withText).toMatchObject({ ok: true, input: { description: 'Four courts' } });
  });
  it('asks for what is missing', () => {
    const result = checkDraft(EMPTY_DRAFT);
    expect(result).toEqual({
      ok: false,
      errors: { name: 'Enter the facility name', address: 'Enter the address', lat: 'Enter the latitude', lng: 'Enter the longitude' },
    });
  });
  it('accepts a comma as the decimal mark', () => expect(checkDraft({ ...filled, lat: '12,9784' })).toMatchObject({ ok: true, input: { location: { lat: 12.9784 } } }));
  it('refuses a coordinate that is not a number or is out of range', () => {
    expect(checkDraft({ ...filled, lat: 'north' })).toMatchObject({ ok: false, errors: { lat: expect.stringContaining('number') } });
    expect(checkDraft({ ...filled, lat: '91' })).toMatchObject({ ok: false, errors: { lat: expect.stringContaining('between -90 and 90') } });
    expect(checkDraft({ ...filled, lng: '-181' })).toMatchObject({ ok: false, errors: { lng: expect.stringContaining('between -180 and 180') } });
  });
  it('refuses text over the API limits', () => {
    expect(checkDraft({ ...filled, name: 'x'.repeat(121) })).toMatchObject({ ok: false, errors: { name: 'Use at most 120 characters' } });
    expect(checkDraft({ ...filled, address: 'x'.repeat(301) })).toMatchObject({ ok: false, errors: { address: 'Use at most 300 characters' } });
  });
});

describe('changesFrom', () => {
  const input = (over = {}) => {
    const r = checkDraft({ ...draftFrom(facility), ...over });
    if (!r.ok) throw new Error('draft is not valid');
    return r.input;
  };
  it('is empty when nothing changed', () => expect(changesFrom(facility, input())).toEqual({}));
  it('sends only what changed', () => {
    expect(changesFrom(facility, input({ name: 'Hub 2' }))).toEqual({ name: 'Hub 2' });
    expect(changesFrom(facility, input({ lat: '13' }))).toEqual({ location: { lat: 13, lng: 77.6408 } });
    expect(changesFrom(facility, input({ description: 'New' }))).toEqual({ description: 'New' });
  });
  it('sends an empty description when it was cleared', () => {
    expect(changesFrom({ ...facility, description: 'Old' }, input({ description: '' }))).toEqual({ description: '' });
  });
});

describe('status and court readiness', () => {
  it('words each status', () => {
    expect(verificationBadge('pending').label).toBe('In review');
    expect(verificationNote(facility)).toMatch(/cannot see/);
    expect(verificationNote({ verificationStatus: 'rejected', rejectionReason: 'No photos' })).toMatch(/turned this down: No photos/);
    expect(verificationNote({ verificationStatus: 'rejected', rejectionReason: null })).toMatch(/turned this down\./);
    expect(verificationNote({ verificationStatus: 'verified', rejectionReason: null })).toMatch(/can find and book/);
  });
  it('says what a court still needs', () => {
    const court = (hours: number, prices: number): Pick<OwnerCourt, 'hours' | 'prices'> => ({
      hours: Array.from({ length: hours }, (_, weekday) => ({ weekday, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 })),
      prices: Array.from({ length: prices }, () => ({ sport: 'tennis' as const, weekday: 1, startTime: '06:00', endTime: '22:00', pricePaise: 70000 })),
    });
    expect(courtNeeds(court(0, 0))).toBe('Add opening hours and prices');
    expect(courtNeeds(court(0, 1))).toBe('Add opening hours');
    expect(courtNeeds(court(1, 0))).toBe('Add prices');
    expect(courtNeeds(court(1, 1))).toBeNull();
  });
  it('rounds a phone position to six decimals', () => expect(coordinateText(12.97841234567)).toBe('12.978412'));
});
