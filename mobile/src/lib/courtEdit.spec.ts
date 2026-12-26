import { describe, expect, it } from 'vitest';
import { lineText, DEFAULT_DAY, TIME_OPTIONS, coverageGaps, copyToAll, dayError, daysLabel, hoursBody, linesFrom, paiseToRupeesText, pricesError, rulesFrom, rupeesToPaise, sameWeek, weekError, weekFrom, type WeekHours } from './courtEdit';

const rule = (sport: 'tennis' | 'badminton', weekday: number, startTime: string, endTime: string, pricePaise: number) => ({ sport, weekday, startTime, endTime, pricePaise });

describe('opening hours', () => {
  const stored = [
    { weekday: 1, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 },
    { weekday: 0, opensAt: '08:00', closesAt: '12:00', slotMinutes: 30 },
  ];
  it('shows a day with no hours as closed and keeps Monday first', () => {
    const week = weekFrom(stored);
    expect(week[1]).toEqual(stored[0] && { opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 });
    expect(week[2]).toBeNull();
    expect(Object.keys(week).map(Number)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it('sends only the open days, by weekday', () => {
    expect(hoursBody(weekFrom(stored)).hours.map((h) => h.weekday)).toEqual([0, 1]);
    expect(hoursBody(copyToAll(DEFAULT_DAY)).hours).toHaveLength(7);
  });
  it('round-trips what the API sent', () => expect(sameWeek(weekFrom(stored), weekFrom(hoursBody(weekFrom(stored)).hours))).toBe(true));
  it('notices a changed day', () => {
    const a = weekFrom(stored);
    const b: WeekHours = { ...a, 1: { ...a[1]!, slotMinutes: 90 } };
    expect(sameWeek(a, b)).toBe(false);
  });
  it('refuses a day that closes before it opens or has no room for a slot', () => {
    expect(dayError({ opensAt: '10:00', closesAt: '10:00', slotMinutes: 60 })).toBe('It must open before it closes');
    expect(dayError({ opensAt: '10:00', closesAt: '10:30', slotMinutes: 60 })).toBe('The opening hours must fit at least one slot');
    expect(dayError(DEFAULT_DAY)).toBeUndefined();
  });
  it('names the day that is wrong', () => {
    const week = copyToAll(DEFAULT_DAY);
    week[3] = { opensAt: '12:00', closesAt: '11:00', slotMinutes: 60 };
    expect(weekError(week)).toBe('Wednesday: It must open before it closes');
  });
  it('offers every half hour from 4:00 to 23:30', () => {
    expect(TIME_OPTIONS[0]).toBe('04:00');
    expect(TIME_OPTIONS.at(-1)).toBe('23:30');
    expect(TIME_OPTIONS).toHaveLength(40);
  });
});

describe('price lines', () => {
  const rules = [
    rule('tennis', 1, '06:00', '18:00', 50000),
    rule('tennis', 2, '06:00', '18:00', 50000),
    rule('tennis', 0, '06:00', '18:00', 50000),
    rule('tennis', 1, '18:00', '22:00', 80000),
    rule('badminton', 1, '06:00', '22:00', 35000),
  ];
  it('groups rules that differ only by weekday, Monday first', () => {
    const lines = linesFrom(rules, ['tennis', 'badminton']);
    expect(lines).toEqual([
      { sport: 'badminton', weekdays: [1], startTime: '06:00', endTime: '22:00', pricePaise: 35000 },
      { sport: 'tennis', weekdays: [1, 2, 0], startTime: '06:00', endTime: '18:00', pricePaise: 50000 },
      { sport: 'tennis', weekdays: [1], startTime: '18:00', endTime: '22:00', pricePaise: 80000 },
    ]);
  });
  it('drops a sport the court no longer offers, and expands back to one rule per weekday', () => {
    const lines = linesFrom(rules, ['tennis']);
    expect(lines.some((l) => l.sport === 'badminton')).toBe(false);
    expect(rulesFrom(lines)).toHaveLength(4);
  });
  it('words the days', () => {
    expect(daysLabel([0, 1, 2, 3, 4, 5, 6])).toBe('Every day');
    expect(daysLabel([1, 2, 3, 4, 5])).toBe('Monday to Friday');
    expect(daysLabel([6, 0])).toBe('Saturday, Sunday');
    expect(daysLabel([1])).toBe('Monday');
    expect(daysLabel([1, 3])).toBe('Monday, Wednesday');
  });
  it('says until the end of the day for 23:59', () => {
    expect(lineText({ sport: 'tennis', weekdays: [1, 2, 3, 4, 5], startTime: '06:00', endTime: '23:59', pricePaise: 1 })).toBe('Monday to Friday, 6:00 am to the end of the day');
  });
  it('refuses overlapping ranges, an empty day list and a backwards range', () => {
    const line = { sport: 'tennis' as const, weekdays: [1], startTime: '06:00', endTime: '12:00', pricePaise: 50000 };
    expect(pricesError([line])).toBeUndefined();
    expect(pricesError([line, { ...line, startTime: '11:00', endTime: '14:00' }])).toMatch(/must not overlap/);
    expect(pricesError([line, { ...line, startTime: '12:00', endTime: '14:00' }])).toBeUndefined();
    expect(pricesError([{ ...line, weekdays: [] }])).toBe('Tennis: pick at least one day');
    expect(pricesError([{ ...line, startTime: '12:00', endTime: '06:00' }])).toBe('Tennis: a price must start before it ends');
  });
});

describe('rupees', () => {
  it('turns typed rupees into paise', () => {
    expect(rupeesToPaise('500')).toBe(50000);
    expect(rupeesToPaise(' 350.5 ')).toBe(35050);
    expect(rupeesToPaise('350,25')).toBe(35025);
    expect(rupeesToPaise('0')).toBe(0);
  });
  it('refuses anything else', () => {
    for (const bad of ['', 'abc', '-5', '1.234', '1e3', '₹500', '9999999']) expect(rupeesToPaise(bad)).toBeUndefined();
  });
  it('writes paise back as the owner would type it', () => {
    expect(paiseToRupeesText(50000)).toBe('500');
    expect(paiseToRupeesText(35050)).toBe('350.50');
  });
});

describe('coverageGaps', () => {
  const week: WeekHours = { ...copyToAll({ opensAt: '06:00', closesAt: '10:00', slotMinutes: 60 }), 0: null };
  const all = [1, 2, 3, 4, 5, 6];
  it('is quiet when every open slot has a price', () => {
    expect(coverageGaps(week, [{ sport: 'tennis', weekdays: all, startTime: '06:00', endTime: '10:00', pricePaise: 1 }], ['tennis'])).toEqual([]);
  });
  it('says a sport with no price at all has none yet', () => {
    expect(coverageGaps(week, [], ['tennis'])).toEqual(['Tennis has no price yet.']);
  });
  it('names the days with an unpriced slot', () => {
    const lines = [{ sport: 'tennis' as const, weekdays: [1, 2, 3, 4, 5], startTime: '06:00', endTime: '10:00', pricePaise: 1 }];
    expect(coverageGaps(week, lines, ['tennis'])).toEqual(['Tennis has slots with no price on Sat.']);
  });
  it('treats the end of a range as not covered, like the API', () => {
    const lines = [{ sport: 'tennis' as const, weekdays: all, startTime: '06:00', endTime: '09:00', pricePaise: 1 }];
    expect(coverageGaps(week, lines, ['tennis'])[0]).toMatch(/no price on Mon, Tue/);
  });
  it('checks each sport on its own', () => {
    const lines = [{ sport: 'tennis' as const, weekdays: all, startTime: '06:00', endTime: '10:00', pricePaise: 1 }];
    expect(coverageGaps(week, lines, ['tennis', 'badminton'])).toEqual(['Badminton has no price yet.']);
  });
});
