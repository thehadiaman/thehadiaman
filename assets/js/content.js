// What the departure board says. The WebGL board and the flat HTML board both read this file.

// Day Hadi lands in Dubai (Dubai time). The status flap and board title follow it:
// before → ON TIME, on the day → BOARDING, after → LANDED (and the board becomes ARRIVALS).
export const ARRIVAL = '2026-12-05';

// Hadi's last day in Dubai (Dubai time). From the next day the CV page drops
// everything marked data-dubai: the Dubai rows and the Dubai part of the contact line.
export const DEPARTURE = '2027-02-05';

export const STATUS_WORDS = [' ', 'ON TIME', 'BOARDING', 'LANDED'];

// One layout per width. `status` is the coloured remarks flap, which takes the
// last `span` columns of its row.
export const LAYOUTS = {
  wide: {
    cols: 28,
    lines: ['HADI AMAN', 'SENIOR FULL STACK DEVELOPER', 'CCJ > DXB  05 DEC'],
    status: { row: 2, span: 6 },
  },
  narrow: {
    cols: 16,
    lines: ['HADI AMAN', 'SENIOR FULL', 'STACK DEVELOPER', 'CCJ > DXB', '05 DEC'],
    status: { row: 4, span: 7 },
  },
};

export const layoutFor = (width) => (width < 600 ? 'narrow' : 'wide');

// Airport pictogram next to the board title: a plane seen from above, pointing up
// in a 100 × 100 box. The boards turn it 45° for departures and 135° for arrivals.
export const PLANE_PATH =
  'M50 4C54 4 56 9 56 14V38L94 58V66L56 56V80L68 88V94L50 89L32 94V88L44 80V56L6 66V58L44 38V14C44 9 46 4 50 4Z';

export function dubaiDate(date = new Date()) {
  // en-CA formats as YYYY-MM-DD, which compares correctly as a string
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

export function dubaiClock(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date);
}

export function flightStatus(date = new Date()) {
  const today = dubaiDate(date);
  if (today < ARRIVAL) return 'ON TIME';
  if (today === ARRIVAL) return 'BOARDING';
  return 'LANDED';
}

export const boardTitle = (status) => (status === 'LANDED' ? 'ARRIVALS' : 'DEPARTURES');
