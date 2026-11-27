import type {AnalysisResult, SignalHit} from '../types';

export interface PatternRule {
  pattern: RegExp;
  score: number;
  title: string;
  reason: string;
}

export const TXT_RULES: PatternRule[] = [
  {
    pattern:
      /urgent|hurry|someone else|other (person|party|people)|many (people|are)|last (room|unit|one)|today only|book(ed)? (fast|now)|limited/i,
    score: 18,
    title: 'Artificial urgency',
    reason: 'Pressure to act fast so you skip checks is the most common scam script.',
  },
  {
    pattern:
      /(token|advance|booking (amount|fee|deposit)|refundable|security deposit)[^.]{0,50}(before|first|upfront|now|today|transfer|pay)|pay[^.]{0,40}(token|advance|deposit)[^.]{0,40}(before|first|today|now)/i,
    score: 26,
    title: 'Money requested before viewing',
    reason: 'Legit owners take deposits after you see the place and sign an agreement.',
  },
  {
    pattern:
      /gpay|google pay|phonepe|paytm|upi|@ok|@ybl|personal account|western union|gift card|crypto/i,
    score: 12,
    title: 'Payment to a personal handle',
    reason: 'Payments to personal handles are hard to trace or reverse.',
  },
  {
    pattern:
      /(can.?t|cannot|unable|not possible|no)[^.]{0,30}(visit|video|show|meet|walkthrough)|abroad|overseas|out of (town|country)|army|travell?ing/i,
    score: 20,
    title: 'Avoids showing the place live',
    reason: 'Real hosts can do a video call or send a friend or agent.',
  },
  {
    pattern: /whatsapp|telegram|text me|call me|move to|outside (the )?(app|platform)/i,
    score: 8,
    title: 'Pushes chat off-platform',
    reason: 'Moving off-platform removes the app’s protection and records.',
  },
  {
    pattern: /courier|send(ing)?( you)? (the )?keys?|keys? (by|via)/i,
    score: 18,
    title: 'Keys by courier',
    reason: 'Handing over keys without meeting is a classic phantom-flat trick.',
  },
  {
    pattern: /aadhaar|aadhar|pan card|otp|cvv|pin\b/i,
    score: 22,
    title: 'Asks for sensitive IDs or OTP',
    reason: 'Never share OTP, CVV or PIN. ID copies should come only after verification.',
  },
  {
    pattern:
      /(only|just)\s*(₹|rs\.?|inr)?\s?\d[\d,]{2,4}\b|below market|no brokerage|everything included|too good/i,
    score: 8,
    title: 'Price framed as unusually cheap',
    reason: 'A price far below the area’s norm is bait, not luck.',
  },
  {
    pattern: /near (the )?(station|metro|college|mall)/i,
    score: 5,
    title: 'Vague location claim',
    reason: '“Near station” can mean 5 minutes or 5 km. Ask for the exact address and pin.',
  },
];

export const TERM_RULES: PatternRule[] = [
  {
    pattern: /lock.?in/i,
    score: 8,
    title: 'Lock-in period',
    reason: 'You may owe rent for months if you leave early. Get the exact months in writing.',
  },
  {
    pattern: /forfeit|non.?refundable|notice[^.]{0,25}deduct/i,
    score: 16,
    title: 'Deposit loss or deduction clause',
    reason: 'Unclear refund rules are a common way deposits vanish.',
  },
  {
    pattern: /deposit[^.]{0,25}\b([3-9]|three|four|five|six)\s*months?/i,
    score: 10,
    title: 'Large deposit',
    reason: 'More than 2 months’ deposit is heavy for a short stay.',
  },
  {
    pattern:
      /(electricity|water|maintenance|wi-?fi|food)[^.]{0,30}(extra|separate|not included|additional|as per actual)/i,
    score: 8,
    title: 'Add-on charges',
    reason: 'The real monthly cost is higher than the headline rent.',
  },
  {
    pattern: /no (rent )?(agreement|receipt)|verbal/i,
    score: 18,
    title: 'No written agreement',
    reason: 'Without a signed agreement you have little recourse.',
  },
];

const KNOWN_BRANDS = [
  'magicbricks',
  'nobroker',
  '99acres',
  'housing',
  'olx',
  'nestaway',
  'squareyards',
  'airbnb',
];
const RISKY_TLDS = ['xyz', 'top', 'click', 'live', 'buzz', 'icu', 'work', 'rest', 'shop'];
const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'rb.gy', 'is.gd'];

function levenshtein(a: string, b: string): number {
  const dp = Array.from({length: a.length + 1}, (_, i) => [
    i,
    ...Array<number>(b.length).fill(0),
  ]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length];
}

export function analyzeLink(rawUrl: string): SignalHit[] {
  const u = rawUrl.trim();
  if (!u) return [];
  let parsed: URL;
  try {
    parsed = new URL(/^https?:/i.test(u) ? u : `http://${u}`);
  } catch {
    return [
      {
        score: 10,
        title: 'Link looks malformed',
        reason: 'The address can’t be parsed as a normal website.',
      },
    ];
  }

  const hits: SignalHit[] = [];
  const host = parsed.hostname.toLowerCase();
  const parts = host.split(/[.-]/);
  const tld = host.split('.').pop() || '';

  if (parsed.protocol === 'http:' && !/^https/i.test(u)) {
    hits.push({
      score: 8,
      title: 'No HTTPS',
      reason: 'Pages that ask for payment details should use HTTPS.',
    });
  }
  if (SHORTENERS.includes(host)) {
    hits.push({
      score: 14,
      title: 'Shortened link',
      reason: 'Short links hide the real destination.',
    });
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    hits.push({
      score: 22,
      title: 'Raw IP address',
      reason: 'Real listing sites use domain names.',
    });
  }
  if (RISKY_TLDS.includes(tld)) {
    hits.push({
      score: 14,
      title: 'Risky domain ending',
      reason: `Cheap endings like .${tld} are heavily used for throwaway scam sites.`,
    });
  }
  if ((host.match(/-/g) || []).length >= 2) {
    hits.push({
      score: 8,
      title: 'Many hyphens in domain',
      reason: 'Hyphen-stuffed domains often imitate real brands.',
    });
  }

  let brandMatched = false;
  for (const brand of KNOWN_BRANDS) {
    for (const part of parts) {
      if (brandMatched) break;
      const dist = levenshtein(part, brand);
      if (dist >= 1 && dist <= 2 && part.length > 4) {
        brandMatched = true;
        hits.push({
          score: 26,
          title: `Lookalike of “${brand}”`,
          reason: 'This domain is spelled almost like a known brand but isn’t.',
        });
      } else if (
        part === brand &&
        !(
          host === `${brand}.com` ||
          host === `${brand}.in` ||
          host.endsWith(`.${brand}.com`) ||
          host.endsWith(`.${brand}.in`)
        )
      ) {
        brandMatched = true;
        hits.push({
          score: 20,
          title: 'Brand name in an unrelated domain',
          reason: 'The brand appears in the address but the site isn’t the brand’s own domain.',
        });
      }
    }
  }

  if (/redirect|url=|next=|continue=/i.test(parsed.search)) {
    hits.push({
      score: 8,
      title: 'Redirect parameter',
      reason: 'The link may bounce you to another site.',
    });
  }

  return hits;
}

export function checkListingPhrases(text: string): SignalHit[] {
  const hits: SignalHit[] = [];
  for (const rule of TXT_RULES) {
    const match = rule.pattern.exec(text);
    if (match) {
      hits.push({
        score: rule.score,
        title: rule.title,
        reason: rule.reason,
        matchedText: match[0],
      });
    }
  }
  return hits;
}

export function analyzeListing(text: string, link: string, terms: string): AnalysisResult {
  const hits: SignalHit[] = [
    ...TXT_RULES.filter((r) => r.pattern.test(text)).map((r) => ({
      score: r.score,
      title: r.title,
      reason: r.reason,
    })),
    ...analyzeLink(link),
    ...TERM_RULES.filter((r) => r.pattern.test(terms)).map((r) => ({
      score: r.score,
      title: r.title,
      reason: r.reason,
    })),
  ].sort((a, b) => b.score - a.score);

  const score = Math.min(
    100,
    hits.reduce((sum, h) => sum + h.score, 0),
  );
  const level: AnalysisResult['level'] =
    score < 25 ? 'Low risk' : score < 55 ? 'Medium risk' : 'High risk';
  const colorVar = score < 25 ? 'var(--ok)' : score < 55 ? 'var(--warn)' : 'var(--bad)';

  return {score, level, colorVar, hits};
}
