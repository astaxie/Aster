import { runInNewContext } from 'node:vm';

import { afterEach, describe, expect, test, vi } from 'vitest';

import { AppleApp } from '../../../shared/mcp/appleApps';
import { readAgenda } from './agenda';
import * as runner from './runJxa';

const signal = new AbortController().signal;
const page = { limit: 5, offset: 0 };
const range = { start: '2026-01-01T08:00:00+08:00', end: '2026-01-02T08:00:00+08:00' };
const list = { title: 'Work' };
const nil = { isNil: () => true };

function date(iso: string) {
  return { timeIntervalSince1970: Date.parse(iso) / 1000 };
}

// Run the exact JXA body against an in-memory EventKit store on every platform.
// The bridge distinguishes Objective-C nil ($()) from JavaScript null (NSNull).
function eventKit(items: unknown[], initialAccess = 3) {
  let access = initialAccess;
  function authorize(done: (granted: boolean) => void) {
    access = 3;
    done(true);
  }
  const records = { count: items.length, objectAtIndex: (index: number) => items[index], isNil: () => false };
  const store = {
    requestFullAccessToEventsWithCompletion: vi.fn(authorize),
    requestFullAccessToRemindersWithCompletion: vi.fn(authorize),
    predicateForEventsWithStartDateEndDateCalendars: vi.fn(),
    eventsMatchingPredicate: () => records,
    predicateForRemindersInCalendars: vi.fn(),
    predicateForIncompleteRemindersWithDueDateStartingEndingCalendars: vi.fn(),
    fetchRemindersMatchingPredicateCompletion: (_: unknown, done: (items: unknown) => void) => done(records),
  };
  const bridge = Object.assign(() => nil, {
    EKEventStore: {
      alloc: { init: store },
      authorizationStatusForEntityType: () => String(access),
    },
    EKAuthorizationStatusAuthorized: 3,
    EKAuthorizationStatusNotDetermined: 0,
    EKEventAvailabilityBusy: 0,
    EKEventAvailabilityFree: 1,
    EKEventAvailabilityTentative: 2,
    EKEventAvailabilityUnavailable: 3,
    EKEventStatusCanceled: 3,
    NSDate: { dateWithTimeIntervalSince1970: Number },
    NSTimeZone: { localTimeZone: { name: 'UTC' } },
  });
  vi.spyOn(runner, 'runJxa').mockImplementation(async (script, input) => runInNewContext(
    '(function () {' + script + '})()',
    { input, $: bridge, ObjC: { import: vi.fn(), unwrap: (value: unknown) => value } },
  ));
  return store;
}

afterEach(() => vi.restoreAllMocks());

describe('readAgenda', () => {
  test('keeps overlapping occurrences, excludes adjacent events and pages in chronological order', async () => {
    const event = (start: string, end: string) => ({
      calendar: list, calendarItemIdentifier: 'series', startDate: date(start), endDate: date(end),
    });
    const store = eventKit([
      event(range.end, '2026-01-03T00:00:00Z'),
      event('2026-01-01T02:00:00Z', range.end),
      event('2025-12-31T22:00:00Z', range.start),
      event('2025-12-31T23:00:00Z', '2026-01-01T01:00:00Z'),
    ]);
    const result = await readAgenda(AppleApp.Calendar, { ...page, ...range, limit: 1 }, signal);
    expect(store.predicateForEventsWithStartDateEndDateCalendars).toHaveBeenCalledWith(
      Date.parse(range.start) / 1000, Date.parse(range.end) / 1000, nil,
    );
    expect(result).toMatchObject({
      items: [{ list: list.title, start: '2025-12-31T23:00:00.000Z' }],
      total: 2, nextOffset: 1, truncated: true,
    });
  });

  test('keeps free and cancelled events distinguishable when checking for conflicts', async () => {
    const event = { calendar: list, startDate: date(range.start), endDate: date(range.end) };
    eventKit([
      { ...event, calendarItemIdentifier: 'a', availability: '1', status: '1', isAllDay: true },
      { ...event, calendarItemIdentifier: 'b', availability: '0', status: '3' },
      { ...event, calendarItemIdentifier: 'c', availability: '-1', status: '0' },
    ]);
    await expect(readAgenda(AppleApp.Calendar, { ...page, ...range }, signal)).resolves.toMatchObject({
      items: [
        { id: 'a', availability: 'free', cancelled: false, allDay: true },
        { id: 'b', availability: 'busy', cancelled: true },
        { id: 'c', availability: 'unknown', cancelled: false },
      ],
    });
  });

  test('includes undated reminders only in unbounded queries and filters completed entries', async () => {
    const reminder = (due?: string, completed = false) => ({
      calendar: list, calendarItemIdentifier: 'item', isCompleted: completed,
      dueDateComponents: due ? {
        isNil: () => false,
        calendar: { isNil: () => false, dateFromComponents: () => date(due) },
      } : nil,
    });
    const store = eventKit([reminder(), reminder(range.start), reminder(range.end), reminder(undefined, true)]);
    const result = await readAgenda(AppleApp.Reminders, { ...page, offset: 2 }, signal);
    expect(store.predicateForIncompleteRemindersWithDueDateStartingEndingCalendars).toHaveBeenCalledWith(nil, nil, nil);
    expect(result).toMatchObject({ total: 3, nextOffset: null, items: [{ due: null }] });
    await expect(readAgenda(AppleApp.Reminders, { ...page, ...range }, signal)).resolves.toMatchObject({
      total: 1, items: [{ due: '2026-01-01T00:00:00.000Z' }],
    });
    await expect(readAgenda(AppleApp.Reminders, { ...page, includeCompleted: true }, signal))
      .resolves.toMatchObject({ total: 4 });
  });

  test('requests access only for the selected entity and handles EventKit integer strings', async () => {
    const calendarStore = eventKit([], 4);
    await readAgenda(AppleApp.Calendar, { ...page, ...range }, signal);
    expect(calendarStore.requestFullAccessToEventsWithCompletion).toHaveBeenCalledOnce();
    expect(calendarStore.requestFullAccessToRemindersWithCompletion).not.toHaveBeenCalled();

    const reminderStore = eventKit([], 0);
    await readAgenda(AppleApp.Reminders, page, signal);
    expect(reminderStore.requestFullAccessToRemindersWithCompletion).toHaveBeenCalledOnce();
    expect(reminderStore.requestFullAccessToEventsWithCompletion).not.toHaveBeenCalled();
  });

  test('distinguishes permission refusal from a successful empty result', async () => {
    eventKit([]);
    await expect(readAgenda(AppleApp.Reminders, page, signal)).resolves.toMatchObject({ total: 0, items: [] });
    const denied = eventKit([], 2);
    await expect(readAgenda(AppleApp.Reminders, page, signal)).rejects.toThrow(runner.AppleReadError.Denied);
    expect(denied.requestFullAccessToRemindersWithCompletion).not.toHaveBeenCalled();
    expect(denied.predicateForIncompleteRemindersWithDueDateStartingEndingCalendars).not.toHaveBeenCalled();
  });

  test('does not fetch calendar data after the initial permission request is refused', async () => {
    const store = eventKit([], 0);
    store.requestFullAccessToEventsWithCompletion.mockImplementation(done => done(false));
    await expect(readAgenda(AppleApp.Calendar, { ...page, ...range }, signal))
      .rejects.toThrow(runner.AppleReadError.Denied);
    expect(store.predicateForEventsWithStartDateEndDateCalendars).not.toHaveBeenCalled();
  });
});
