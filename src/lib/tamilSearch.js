/**
 * Tamil Unicode + Transliteration (Tanglish <-> Tamil) search module.
 * Handles exact Unicode matches, normalized phonetic Latin folding,
 * bidirectional Tamil-to-Latin transliteration, and curated religious/Chennai vocabulary aliases.
 */

const TAMIL_VOWELS = {
  'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ee', 'உ': 'u', 'ஊ': 'oo',
  'எ': 'e', 'ஏ': 'ae', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'oo', 'ஔ': 'au',
  'ஃ': 'h',
};

const TAMIL_VOWEL_SIGNS = {
  'ா': 'aa', 'ி': 'i', 'ீ': 'ee', 'ு': 'u', 'ூ': 'oo',
  'ெ': 'e', 'ே': 'ae', 'ை': 'ai', 'ொ': 'o', 'ோ': 'oo', 'ௌ': 'au',
  '்': '',
};

const TAMIL_CONSONANTS = {
  'க': 'k', 'ங': 'ng', 'ச': 'ch', 'ஞ': 'nj', 'ட': 't', 'ண': 'n',
  'த': 'th', 'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r',
  'ல': 'l', 'வ': 'v', 'ழ': 'zh', 'ள': 'l', 'ற': 'r', 'ன': 'n',
  'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h', 'ஶ': 'sh',
};

/**
 * Curated bilingual synonym groups so Tamil, English, and Tanglish queries find each other.
 */
const SYNONYM_GROUPS = [
  ['koyil', 'kovil', 'koil', 'temple', 'கோயில்', 'கோவில்', 'ஆலயம்'],
  ['pooja', 'puja', 'poojai', 'worship', 'பூஜை', 'வழிபாடு'],
  ['abhishekam', 'abishekam', 'abhishegam', 'அபிஷேகம்'],
  ['annadhanam', 'annadanam', 'anna dhanam', 'meal', 'food', 'அன்னதானம்'],
  ['pradosham', 'pradosam', 'பிரதோஷம்'],
  ['vinayagar', 'vinayaka', 'ganesha', 'ganesh', 'pillaiyar', 'விநாயகர்', 'பிள்ளையார்'],
  ['perumal', 'vishnu', 'பெருமாள்'],
  ['amman', 'devi', 'அம்மன்'],
  ['mylapore', 'mayilai', 'மயிலாப்பூர்', 'மயிலை'],
  ['adyar', 'adayar', 'அடையாறு'],
  ['tambaram', 'தாம்பரம்'],
  ['chithirai', 'chitrai', 'chitra', 'சித்திரை'],
  ['brahmotsavam', 'brahmorchavam', 'பிரம்மோற்சவம்', 'பெருவிழா'],
  ['ther', 'ratham', 'chariot', 'car festival', 'தேர்', 'தேர் திருவிழா'],
  ['procession', 'veedhi ula', 'veedhiula', 'வீதியுலா', 'ஊர்வலம்'],
  ['festival', 'vizha', 'thiruvizha', 'உற்சவம்', 'விழா', 'திருவிழா'],
  ['discourse', 'sorpozhivu', 'upanyasam', 'சொற்பொழிவு', 'பாராயணம்'],
  ['cultural', 'kalai', 'concert', 'music', 'nadaswaram', 'bharatanatyam', 'கலை நிகழ்ச்சி', 'நாதஸ்வரம்', 'பரதநாட்டியம்'],
  ['closure', 'closed', 'moodal', 'மூடல்'],
  ['deepam', 'vilakku', 'lamp', 'தீபம்', 'விளக்கு', 'தீபாராதனை'],
  ['theerthavari', 'tirthavari', 'தீர்த்தவாரி'],
  ['dwajarohanam', 'kodiyetram', 'flag', 'கொடியேற்றம்'],
  ['sayarakshai', 'evening', 'maalai', 'சாயரட்சை', 'மாலை'],
  ['suprabhatam', 'morning', 'kaalai', 'காலை'],
  ['thiruppugazh', 'tiruppugazh', 'திருப்புகழ்'],
  ['vairava', 'bhairava', 'வைரவர்', 'பைரவர்'],
  ['neela', 'nila', 'நீல'],
  ['sundara', 'sundar', 'சுந்தர'],
];

/**
 * Transliterate Tamil Unicode text to approximate Romanized Latin string.
 */
export function tamilToLatin(input) {
  if (!input) return '';
  const chars = Array.from(String(input));
  let out = '';
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (TAMIL_VOWELS[ch]) {
      out += TAMIL_VOWELS[ch];
    } else if (TAMIL_CONSONANTS[ch]) {
      const next = chars[i + 1];
      if (next && Object.prototype.hasOwnProperty.call(TAMIL_VOWEL_SIGNS, next)) {
        out += TAMIL_CONSONANTS[ch] + TAMIL_VOWEL_SIGNS[next];
        i += 1;
      } else {
        out += `${TAMIL_CONSONANTS[ch]}a`;
      }
    } else if (Object.prototype.hasOwnProperty.call(TAMIL_VOWEL_SIGNS, ch)) {
      out += TAMIL_VOWEL_SIGNS[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Fold phonetic variations in Romanized Tamil/English so common spellings match.
 */
export function phoneticFold(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/['"`.,\-_/()]+/g, ' ')
    .replace(/bh/g, 'p')
    .replace(/ph/g, 'p')
    .replace(/dh/g, 't')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'k')
    .replace(/sh/g, 's')
    .replace(/ch/g, 's')
    .replace(/zh/g, 'l')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/ii/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/uu/g, 'u')
    .replace(/ae/g, 'e')
    .replace(/ai/g, 'a')
    .replace(/ey/g, 'e')
    .replace(/ay/g, 'a')
    .replace(/oy/g, 'o')
    .replace(/v/g, 'y') // bridges kovil / koyil
    .replace(/g/g, 'k')
    .replace(/d/g, 't')
    .replace(/b/g, 'p')
    .replace(/j/g, 's')
    .replace(/(.)\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Expand a query token using synonym groups (Tamil <-> English <-> Tanglish).
 */
export function expandQueryTerms(query) {
  const clean = String(query || '').trim().toLowerCase().normalize('NFC');
  if (!clean) return [];
  const rawTokens = clean.split(/\s+/).filter(Boolean);
  return rawTokens.map((tok) => {
    const folded = phoneticFold(tamilToLatin(tok));
    const variants = new Set([tok, tamilToLatin(tok).toLowerCase(), folded]);
    for (const group of SYNONYM_GROUPS) {
      const hit = group.some((g) => {
        const gLow = g.toLowerCase();
        const gFold = phoneticFold(tamilToLatin(gLow));
        return gLow === tok || gFold === folded || (folded.length >= 3 && gFold.includes(folded));
      });
      if (hit) {
        for (const member of group) {
          variants.add(member.toLowerCase());
          variants.add(phoneticFold(tamilToLatin(member)));
        }
      }
    }
    return [...variants].filter(Boolean);
  });
}

/**
 * Build searchable haystack for an object's text fields (both Unicode & transliterated folded).
 */
export function buildSearchHaystack(fields) {
  const joined = fields.filter(Boolean).join(' ').normalize('NFC');
  const raw = joined.toLowerCase();
  const latin = tamilToLatin(joined).toLowerCase();
  const folded = phoneticFold(latin);
  return { raw, latin, folded };
}

/**
 * Return true if every query token (or one of its transliteration/synonym variants) matches.
 */
export function matchesTamilSearch(query, fields) {
  const clean = String(query || '').trim();
  if (!clean) return true;
  const termGroups = expandQueryTerms(clean);
  if (termGroups.length === 0) return true;
  const hay = buildSearchHaystack(fields);
  return termGroups.every((variants) =>
    variants.some((v) => hay.raw.includes(v) || hay.latin.includes(v) || hay.folded.includes(v))
  );
}
