import { AppleApp } from '../../../shared/mcp/appleApps';
import { AppleReadError, runJxa } from './runJxa';

interface AgendaInput {
  start?: string;
  end?: string;
  list?: string;
  query?: string;
  limit: number;
  offset: number;
  includeCompleted?: boolean;
}

// EventKit expands recurring events within the requested window. All user data
// travels through runJxa's JSON input, including the app selection.
const AGENDA_SCRIPT = String.raw`
ObjC.import('EventKit');
const store = $.EKEventStore.alloc.init;
const entity = input.events ? $.EKEntityTypeEvent : $.EKEntityTypeReminder;
// JXA can expose NSInteger values as strings. Some macOS versions only
// publish the older Authorized name for FullAccess and omit WriteOnly.
const access = () => Number($.EKEventStore.authorizationStatusForEntityType(entity));
const fullAccess = Number($.EKAuthorizationStatusFullAccess ?? $.EKAuthorizationStatusAuthorized);

function waitFor(start) {
  let finished = false;
  let result;
  start(function (value) {
    result = value;
    finished = true;
  });
  const deadline = Date.now() + 45000;
  while (!finished) {
    if (Date.now() >= deadline) throw Error('${AppleReadError.Timeout}');
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.05));
  }
  return result;
}

function requestAccess(done) {
  if (input.events && typeof store.requestFullAccessToEventsWithCompletion === 'function') {
    store.requestFullAccessToEventsWithCompletion(done);
  } else if (!input.events && typeof store.requestFullAccessToRemindersWithCompletion === 'function') {
    store.requestFullAccessToRemindersWithCompletion(done);
  } else {
    store.requestAccessToEntityTypeCompletion(entity, done);
  }
}

const status = access();
const writeOnly = Number($.EKAuthorizationStatusWriteOnly ?? 4);
if (status === Number($.EKAuthorizationStatusNotDetermined) || status === writeOnly) {
  waitFor(requestAccess);
}
if (access() !== fullAccess) throw Error('${AppleReadError.Denied}');

const start = input.start ? Date.parse(input.start) : null;
const end = input.end ? Date.parse(input.end) : null;
function fetchItems() {
  // JXA translates JavaScript null into NSNull, but EventKit expects Objective-C nil.
  const nil = $();
  if (input.events) {
    const predicate = store.predicateForEventsWithStartDateEndDateCalendars(
      $.NSDate.dateWithTimeIntervalSince1970(start / 1000),
      $.NSDate.dateWithTimeIntervalSince1970(end / 1000),
      nil
    );
    return store.eventsMatchingPredicate(predicate);
  }
  const predicate = input.includeCompleted
    ? store.predicateForRemindersInCalendars(nil)
    : store.predicateForIncompleteRemindersWithDueDateStartingEndingCalendars(nil, nil, nil);
  return waitFor(done => store.fetchRemindersMatchingPredicateCompletion(predicate, done));
}

function milliseconds(date) {
  return Math.round(date.timeIntervalSince1970 * 1000);
}

const availability = {
  [$.EKEventAvailabilityBusy]: 'busy',
  [$.EKEventAvailabilityFree]: 'free',
  [$.EKEventAvailabilityTentative]: 'tentative',
  [$.EKEventAvailabilityUnavailable]: 'unavailable',
};

function eventTimes(item) {
  const begins = milliseconds(item.startDate);
  const ends = milliseconds(item.endDate);
  // Include events that span the start boundary and instantaneous events at it.
  if (begins >= end || (begins < start && ends <= start)) return null;
  return {
    start: new Date(begins).toISOString(),
    end: new Date(ends).toISOString(),
    allDay: item.isAllDay,
    availability: availability[item.availability] ?? 'unknown',
    cancelled: Number(item.status) === Number($.EKEventStatusCanceled),
  };
}

function reminderTimes(item) {
  if (!input.includeCompleted && item.isCompleted) return null;
  const parts = item.dueDateComponents;
  if (parts.isNil()) {
    if (start !== null || end !== null) return null;
    return { due: null, completed: item.isCompleted };
  }
  const calendar = parts.calendar.isNil() ? $.NSCalendar.currentCalendar : parts.calendar;
  const due = milliseconds(calendar.dateFromComponents(parts));
  if ((start !== null && due < start) || (end !== null && due >= end)) return null;
  return {
    due: new Date(due).toISOString(),
    allDay: Number(parts.hour) === Number($.NSNotFound),
    completed: item.isCompleted,
  };
}

const items = fetchItems();
if (access() !== fullAccess) throw Error('${AppleReadError.Denied}');
if (!items || items.isNil()) throw Error('${AppleReadError.Failed}');
const matches = [];
const query = (input.query || '').toLowerCase();
const listName = (input.list || '').toLowerCase();
const count = Number(items.count);
for (let i = 0; i < count; i++) {
  const item = items.objectAtIndex(i);
  const list = ObjC.unwrap(item.calendar.title) || '';
  if (listName && list.toLowerCase() !== listName) continue;
  const times = input.events ? eventTimes(item) : reminderTimes(item);
  if (!times) continue;
  const title = ObjC.unwrap(item.title) || '';
  const location = ObjC.unwrap(item.location) || '';
  const notes = ObjC.unwrap(item.notes) || '';
  if (query && ![title, location, notes].some(text => text.toLowerCase().includes(query))) continue;
  matches.push({
    id: ObjC.unwrap(item.calendarItemIdentifier),
    list: list.slice(0, 500),
    title: title.slice(0, 500),
    location: location.slice(0, 500),
    notes: notes.slice(0, 1000),
    truncated: list.length > 500 || title.length > 500 || location.length > 500 || notes.length > 1000,
    ...times,
  });
}

matches.sort((a, b) => {
  const first = a.start || a.due || '~';
  const second = b.start || b.due || '~';
  if (first !== second) return first < second ? -1 : 1;
  return a.id.localeCompare(b.id);
});
const next = input.offset + input.limit;
return {
  timeZone: ObjC.unwrap($.NSTimeZone.localTimeZone.name),
  items: matches.slice(input.offset, next),
  total: matches.length,
  truncated: next < matches.length,
  nextOffset: next < matches.length ? next : null,
};
`;

export function readAgenda(
  app: typeof AppleApp.Calendar | typeof AppleApp.Reminders,
  input: AgendaInput,
  signal: AbortSignal,
): Promise<unknown> {
  return runJxa(AGENDA_SCRIPT, { ...input, events: app === AppleApp.Calendar }, signal);
}
