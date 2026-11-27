import type {CloseCallReport, Listing} from '../types';

export const DEMO_CASES = [
  {
    emoji: '🚩',
    title: 'Likely scam',
    sub: 'Urgent token, fake link',
    txt: 'Hi! Fully furnished 1BHK near station, only ₹6,000. Owner is abroad so can’t do video. Many people are interested — pay ₹5,000 refundable token on GPay today to book before someone else. I’ll courier the key.',
    lnk: 'https://magicbriks-booking.xyz/flat/8841?redirect=pay',
    trm: 'Deposit 6 months. Deposit forfeited if you leave in notice. Electricity and maintenance extra.',
  },
  {
    emoji: '⚠️',
    title: 'Mixed signals',
    sub: 'Some costs, some trust',
    txt: '2-bed shared PG, ₹9,500/month. Visit any evening 6–8pm, the owner will meet you. Agreement on stamp paper.',
    lnk: '',
    trm: 'Lock-in 6 months. Water charges extra. Deposit 2 months, refundable at exit.',
  },
  {
    emoji: '✅',
    title: 'Looks fine',
    sub: 'Open and transparent',
    txt: '1BHK, ₹18,000. Happy to do a live video walkthrough and an in-person visit with a friend. Rent paid after agreement signing.',
    lnk: '',
    trm: 'Deposit 2 months refundable. Notice period 1 month.',
  },
];

export const OPEN_QUESTIONS = [
  'Seen the place in person or on a live video call?',
  'Owner’s identity matches the property papers?',
  'Written agreement reviewed before paying?',
  'Payment goes to a verifiable owner or platform account?',
];

export const WALKTHROUGH_PROMPTS = [
  'Ask them to pan from the room out to the balcony and street in one unbroken shot.',
  'Ask them to hold up a paper with your name written on it in frame.',
  'Ask them to open a tap, show the water pressure and flush.',
  'Ask them to show the main door, nameplate and electricity meter.',
  'Ask them to step outside and show the landmark or station they claim is nearby.',
  'Ask them to switch lights and fans on one by one.',
  'Ask them to open a window and show the view and neighbouring buildings.',
];

export const PHOTO_CHECKS = [
  'Watermarks or logos from other sites',
  'Over-staged, magazine-like photos',
  'Inconsistent lighting, floors or wall colours between rooms',
  'Same angles that appear in other listings',
];

export const ONSITE_ITEMS = [
  'Water available and pressure is good',
  'Mobile network works inside the room',
  'Windows and ventilation are adequate',
  'Entry and exit are safe, with a way out in an emergency',
  'Real commute time to college or work matches the claim',
  'Owner’s ID matches the agreement and property papers',
  'Electricity meter and wiring look safe',
  'Neighbours or the watchman confirm the owner and house rules',
];

export const QUIZ_QUESTIONS = [
  {
    prompt: '“Pay ₹3,000 token now — another family is coming in an hour. Refundable.”',
    isScam: true,
    explanation: 'Urgency plus an upfront ‘refundable’ token is the textbook scam combo.',
  },
  {
    prompt: '“Come see it Saturday. We sign the agreement first, then you pay the deposit.”',
    isScam: false,
    explanation: 'A visit before payment and a written agreement are healthy signs.',
  },
  {
    prompt: '“I’m in the army, posted far away. A courier will deliver the key after you pay.”',
    isScam: true,
    explanation: 'Unavailable owner plus keys by courier is a classic phantom-flat story.',
  },
  {
    prompt: '“Deposit is 2 months, refundable on exit as per the agreement. Electricity at actual.”',
    isScam: false,
    explanation: 'Clear deposit, clear refund rule and a transparent add-on.',
  },
];

export const TREND_CARDS = [
  {area: 'Mumbai – Central Line', pattern: 'Fake PG advance', reports: 14, delta: 28},
  {area: 'Mumbai – Western Line', pattern: 'Phantom sublet', reports: 11, delta: 15},
  {area: 'Navi Mumbai – Harbour Line', pattern: 'Fake broker fee', reports: 9, delta: -5},
  {area: 'Pune – Hinjewadi', pattern: 'Lookalike listing site', reports: 8, delta: 22},
  {area: 'Bengaluru – Koramangala', pattern: 'Deposit trap', reports: 6, delta: 9},
];

export const TREND_BARS = [
  {pattern: 'Fake PG advance', pct: 38},
  {pattern: 'Phantom sublet', pct: 27},
  {pattern: 'Fake broker fee', pct: 18},
  {pattern: 'Lookalike listing site', pct: 11},
  {pattern: 'Deposit trap', pct: 6},
];

export const RENTER_FLAGS = [
  'Urgency',
  'Token request',
  'No video',
  'Fake link',
  'Keys by courier',
  'Off-platform chat',
];

export const HOST_FLAGS = [
  'Fake payment screenshot',
  'Overpayment refund trick',
  'Tenant vanished with deposit or keys',
  'Damage not disclosed',
  'Fake ID shown',
  'Unauthorised subletting',
];

export const SEED_REPORTS: CloseCallReport[] = [
  {
    type: 'scam',
    area: 'Near a railway station (example)',
    flags: ['Urgency', 'Token request'],
    txt: 'Broker asked for ₹4,000 ‘refundable’ token before I could see the room. I asked for a video call and he stopped replying.',
    syn: true,
  },
  {
    type: 'good',
    area: 'Near a college campus (example)',
    flags: [],
    txt: 'Owner offered a live video tour, we visited with a friend, and the agreement was signed before any deposit.',
    syn: true,
  },
];

export const HOST_CHECKLIST = [
  'I offer a live video tour',
  'Renters can visit in person before paying anything',
  'Deposit is taken only after viewing and signing',
  'A written agreement with clear terms is provided',
  'Notice period and refund rules are stated up front',
  'All extra charges (electricity, water, Wi-Fi, maintenance) are listed',
  'Payments go to my named account that matches my ID',
  'Photos show the actual unit',
];

export const LISTING_SAFE_PRACTICES = [
  HOST_CHECKLIST[0],
  HOST_CHECKLIST[3],
  HOST_CHECKLIST[2],
  HOST_CHECKLIST[5],
];

export const SEED_LISTINGS: Listing[] = [
  {
    id: 's1',
    title: 'Shared PG near a metro station (demo)',
    area: 'Demo area A',
    rent: 9500,
    dep: 2,
    extras: 'Water extra',
    lock: 6,
    desc: 'Visit any evening. Agreement on stamp paper. Live video tour available.',
    score: 75,
    kyc: true,
    syn: true,
    photos: ['/src/assets/images/demo_pg_room_1795799548075.jpg'],
  },
  {
    id: 's2',
    title: '1BHK for sublet (demo)',
    area: 'Demo area B',
    rent: 18000,
    dep: 2,
    extras: 'Electricity at actual',
    lock: 3,
    desc: 'Happy to do a video walkthrough. Deposit after agreement signing.',
    score: 100,
    kyc: true,
    syn: true,
    photos: ['/src/assets/images/demo_1bhk_flat_1795799549436.jpg'],
  },
  {
    id: 's3',
    title: 'Studio, fully furnished (demo)',
    area: 'Demo area C',
    rent: 6000,
    dep: 6,
    extras: 'Maintenance extra',
    lock: 12,
    desc: 'Urgent! Many people interested, pay token today to book before someone else. Owner abroad, keys by courier.',
    score: 0,
    kyc: false,
    syn: true,
    photos: ['/src/assets/images/demo_studio_flat_1795799549499.jpg'],
  },
];

export const KYC_CHALLENGES = [
  'Look straight at the camera and say your full name.',
  'Slowly turn your head left, then right.',
  'Blink twice and smile.',
  'Hold your ID next to your face (cover the ID number).',
  'Show the property’s entrance and nameplate.',
];
