/**
 * The booking rules, in one place. worker/booking.mjs enforces them; the /book page (src/components/BookingPicker.tsx)
 * reads the meeting types, the time zone and the field limits from here so the two can't drift apart.
 * Nothing here is secret, and nothing else is imported, so the page's bundle gets only this object.
 */
export const RULES = {
  timezone: "America/Chicago", // Derek's working hours are in this zone, daylight saving included
  types: {
    intro: { minutes: 20, label: "Intro call" },
    consult: { minutes: 45, label: "Consult" },
  },
  weekdays: [1, 2, 3, 4, 5], // 0 is Sunday
  open: "09:00",
  close: "17:00", // a meeting must end by this time
  slotStepMinutes: 30, // start times offered every half hour
  bufferMinutes: 15, // kept clear before and after anything busy
  noticeHours: 12,
  horizonDays: 21,
  maxPerDay: 4, // bookings made through the site, per day in `timezone`
  busyCalendars: [], // other calendar ids that should also block time; the main calendar always does
  noteInInvite: true, // the visitor's note goes in the event description, which Google emails to them
  host: "Derek Belfield",
  // Abuse limits.
  minFormSeconds: 3, // a post sooner than this after the form token was issued is dropped
  formTokenHours: 6,
  perAddressPerDay: 3, // bookings per connection, and per email address, per day
  attemptsPerAddressPerDay: 12,
  limits: { name: 80, email: 254, note: 600 },
  retentionDays: 180,
};
