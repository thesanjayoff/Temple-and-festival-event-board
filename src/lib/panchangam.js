/**
 * Optional Panchangam Reference Module.
 *
 * IMPORTANT PRINCIPLE:
 * - Always labelled "For reference only" (குறிப்புக்காக மட்டும்).
 * - NEVER overrides an organiser's announced date.
 * - Explicitly names calculation method, library/version, ayanamsa, and location.
 * - Different regions and traditions (Drik vs Vakya, Amanta vs Purnimanta, sunrise rule)
 *   compute tithi & festival dates differently; this module never claims a single winner.
 *
 * Algorithm:
 * - Low-order Jean Meeus solar & lunar ecliptic longitudes (Astronomical Algorithms, Ch. 25 & 47)
 * - Chitrapaksha / Lahiri ayanamsa linear approximation (23°51'25" at J2000.0 + 50.29"/yr)
 * - Evaluated at 06:00 IST (approximate Chennai sunrise) for 13.0827° N, 80.2707° E.
 */

export const PANCHANGAM_META = Object.freeze({
  module: 'koyil-kalam-panchangam-ref',
  version: '1.0.0',
  method: 'Meeus low-order solar/lunar longitude (Drik approximation)',
  ayanamsa: 'Lahiri (Chitrapaksha)',
  location: 'Chennai, India (13.08°N, 80.27°E, 06:00 IST)',
  note: 'Reference only. Vakya/regional sampradaya almanacs and temple panchangams may differ by ±1 tithi or festival day.',
});

const TITHIS_EN = [
  'Shukla Pratipada', 'Shukla Dwitiya', 'Shukla Tritiya', 'Shukla Chaturthi', 'Shukla Panchami',
  'Shukla Shashthi', 'Shukla Saptami', 'Shukla Ashtami', 'Shukla Navami', 'Shukla Dashami',
  'Shukla Ekadashi', 'Shukla Dwadashi', 'Shukla Trayodashi', 'Shukla Chaturdashi', 'Purnima',
  'Krishna Pratipada', 'Krishna Dwitiya', 'Krishna Tritiya', 'Krishna Chaturthi', 'Krishna Panchami',
  'Krishna Shashthi', 'Krishna Saptami', 'Krishna Ashtami', 'Krishna Navami', 'Krishna Dashami',
  'Krishna Ekadashi', 'Krishna Dwadashi', 'Krishna Trayodashi', 'Krishna Chaturdashi', 'Amavasya',
];

const TITHIS_TA = [
  'வளர்பிறை பிரதமை', 'வளர்பிறை துவிதியை', 'வளர்பிறை திருதியை', 'வளர்பிறை சதுர்த்தி', 'வளர்பிறை பஞ்சமி',
  'வளர்பிறை சஷ்டி', 'வளர்பிறை சப்தமி', 'வளர்பிறை அஷ்டமி', 'வளர்பிறை நவமி', 'வளர்பிறை தசமி',
  'வளர்பிறை ஏகாதசி', 'வளர்பிறை துவாதசி', 'வளர்பிறை திரயோதசி', 'வளர்பிறை சதுர்த்தசி', 'பௌர்ணமி',
  'தேய்பிறை பிரதமை', 'தேய்பிறை துவிதியை', 'தேய்பிறை திருதியை', 'தேய்பிறை சதுர்த்தி', 'தேய்பிறை பஞ்சமி',
  'தேய்பிறை சஷ்டி', 'தேய்பிறை சப்தமி', 'தேய்பிறை அஷ்டமி', 'தேய்பிறை நவமி', 'தேய்பிறை தசமி',
  'தேய்பிறை ஏகாதசி', 'தேய்பிறை துவாதசி', 'தேய்பிறை திரயோதசி', 'தேய்பிறை சதுர்த்தசி', 'அமாவாசை',
];

const NAKSHATRAS_EN = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra',
  'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni',
  'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha',
  'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha',
  'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati',
];

const NAKSHATRAS_TA = [
  'அஸ்வினி', 'பரணி', 'கார்த்திகை', 'ரோகிணி', 'மிருகசீரிஷம்', 'திருவாதிரை',
  'புனர்பூசம்', 'பூசம்', 'ஆயில்யம்', 'மகம்', 'பூரம்', 'உத்திரம்',
  'ஹஸ்தம்', 'சித்திரை', 'சுவாதி', 'விசாகம்', 'அனுஷம்', 'கேட்டை',
  'மூலம்', 'பூராடம்', 'உத்திராடம்', 'திருவோணம்', 'அவிட்டம்', 'சதயம்',
  'பூரட்டாதி', 'உத்திரட்டாதி', 'ரேவதி',
];

function normDeg(d) {
  return ((d % 360) + 360) % 360;
}

function toRad(d) {
  return (d * Math.PI) / 180;
}

function toJulianDay(dateUtc) {
  return dateUtc.getTime() / 86400000 + 2440587.5;
}

function sunTropicalLon(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const L0 = normDeg(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = normDeg(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const Mr = toRad(M);
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * Mr) +
    0.000289 * Math.sin(3 * Mr);
  return normDeg(L0 + C);
}

function moonTropicalLon(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const Lprime = normDeg(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T);
  const D = normDeg(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T);
  const M = normDeg(357.5291092 + 35999.0502909 * T - 0.0001536 * T * T);
  const Mprime = normDeg(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T);
  const F = normDeg(93.272095 + 483202.0175233 * T - 0.0036539 * T * T);

  const lon =
    Lprime +
    6.288774 * Math.sin(toRad(Mprime)) +
    1.274027 * Math.sin(toRad(2 * D - Mprime)) +
    0.658314 * Math.sin(toRad(2 * D)) +
    0.213618 * Math.sin(toRad(2 * Mprime)) -
    0.185116 * Math.sin(toRad(M)) -
    0.114332 * Math.sin(toRad(2 * F)) +
    0.058793 * Math.sin(toRad(2 * D - 2 * Mprime)) +
    0.057066 * Math.sin(toRad(2 * D - M - Mprime)) +
    0.053322 * Math.sin(toRad(2 * D + Mprime)) +
    0.045758 * Math.sin(toRad(2 * D - M)) -
    0.040923 * Math.sin(toRad(M - Mprime));

  return normDeg(lon);
}

function lahiriAyanamsa(jd) {
  const yearsSinceJ2000 = (jd - 2451545.0) / 365.25;
  return 23.85708 + (50.29 / 3600) * yearsSinceJ2000;
}

/**
 * Compute reference Panchangam values for a given YYYY-MM-DD date at 06:00 IST.
 */
export function computePanchangamReference(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error(`Invalid dateStr for panchangam: ${dateStr}`);
  // 06:00 IST = 00:30 UTC
  const dtUtc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 30, 0));
  const jd = toJulianDay(dtUtc);
  const ayanamsa = lahiriAyanamsa(jd);
  const sunLon = sunTropicalLon(jd);
  const moonLon = moonTropicalLon(jd);
  const siderealMoon = normDeg(moonLon - ayanamsa);
  const elongation = normDeg(moonLon - sunLon);

  const tithiIndex = Math.floor(elongation / 12) % 30;
  const nakshatraIndex = Math.floor(siderealMoon / (360 / 27)) % 27;

  const notable = [];
  if (tithiIndex === 10 || tithiIndex === 25) notable.push({ en: 'Ekadashi (ref)', ta: 'ஏகாதசி (குறிப்பு)' });
  if (tithiIndex === 12 || tithiIndex === 27) notable.push({ en: 'Pradosham (ref — verify sunset tithi)', ta: 'பிரதோஷம் (குறிப்பு — மாலை திதி சரிபார்க்கவும்)' });
  if (tithiIndex === 14) notable.push({ en: 'Purnima (ref)', ta: 'பௌர்ணமி (குறிப்பு)' });
  if (tithiIndex === 29) notable.push({ en: 'Amavasya (ref)', ta: 'அமாவாசை (குறிப்பு)' });
  if (nakshatraIndex === 2) notable.push({ en: 'Krittika (ref)', ta: 'கார்த்திகை (குறிப்பு)' });

  return {
    date: dateStr,
    isReferenceOnly: true,
    tithiIndex,
    tithi_en: TITHIS_EN[tithiIndex],
    tithi_ta: TITHIS_TA[tithiIndex],
    paksha_en: tithiIndex < 15 ? 'Shukla (waxing)' : 'Krishna (waning)',
    paksha_ta: tithiIndex < 15 ? 'வளர்பிறை' : 'தேய்பிறை',
    nakshatraIndex,
    nakshatra_en: NAKSHATRAS_EN[nakshatraIndex],
    nakshatra_ta: NAKSHATRAS_TA[nakshatraIndex],
    ayanamsaDeg: Number(ayanamsa.toFixed(4)),
    elongationDeg: Number(elongation.toFixed(2)),
    notableObservances: notable,
    meta: PANCHANGAM_META,
  };
}
