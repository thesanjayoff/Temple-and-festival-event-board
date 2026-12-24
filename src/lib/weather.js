/**
 * Weather note integration for outdoor events using Open-Meteo (open provider)
 * with explicit attribution and official IMD alert link.
 * Gracefully degrades when offline or disabled so zero third-party tracking occurs
 * from the user's browser (server-side cached fetch only).
 */
import { CONFIG } from '../config.js';
import { isSafeExternalUrl } from './sanitize.js';

const CACHE_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours

export const WEATHER_ATTRIBUTION = {
  provider: 'Open-Meteo',
  providerUrl: 'https://open-meteo.com/',
  officialAlertName: 'India Meteorological Department (IMD) Warnings',
  officialAlertUrl: 'https://mausam.imd.gov.in/',
};

function describeWmoCode(code) {
  const c = Number(code);
  if (c === 0) return { en: 'Clear sky', ta: 'தெளிவான வானம்' };
  if (c >= 1 && c <= 3) return { en: 'Partly cloudy', ta: 'பகுதி மேகமூட்டம்' };
  if (c >= 45 && c <= 48) return { en: 'Fog / mist', ta: 'பனிமூட்டம்' };
  if (c >= 51 && c <= 67) return { en: 'Light to moderate rain possible', ta: 'லேசான முதல் மிதமான மழை வாய்ப்பு' };
  if (c >= 80 && c <= 82) return { en: 'Rain showers possible', ta: 'மழைத் தூறல் வாய்ப்பு' };
  if (c >= 95) return { en: 'Thunderstorm risk — check official IMD alerts', ta: 'இடியுடன் மழை வாய்ப்பு — IMD எச்சரிக்கையைப் பார்க்கவும்' };
  return { en: 'Variable outdoor conditions', ta: 'மாறும் வெளிப்புற வானிலை' };
}

export async function getOutdoorWeatherNote(db, lat, lng, dateStr) {
  if (lat == null || lng == null || !dateStr) return null;
  const cacheKey = `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}:${dateStr}`;
  const cached = db.prepare('SELECT payload_json, fetched_at FROM weather_cache WHERE cache_key = ?').get(cacheKey);
  if (cached && Date.now() - new Date(cached.fetched_at).getTime() < CACHE_TTL_MS) {
    try {
      return JSON.parse(cached.payload_json);
    } catch {
      // ignore corrupted cache
    }
  }

  if (!CONFIG.enableWeather) {
    return null;
  }

  // Build Open-Meteo URL and validate with SSRF guard
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(Number(lat).toFixed(4))}&longitude=${encodeURIComponent(Number(lng).toFixed(4))}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FKolkata&start_date=${encodeURIComponent(dateStr)}&end_date=${encodeURIComponent(dateStr)}`;
  const check = isSafeExternalUrl(url);
  if (!check.ok) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const resp = await fetch(check.url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const code = data?.daily?.weather_code?.[0];
    const tMax = data?.daily?.temperature_2m_max?.[0];
    const tMin = data?.daily?.temperature_2m_min?.[0];
    const rainProb = data?.daily?.precipitation_probability_max?.[0];
    const desc = describeWmoCode(code);
    const payload = {
      available: true,
      date: dateStr,
      summary_en: `${desc.en} (${tMin ?? '–'}–${tMax ?? '–'}°C, rain chance ${rainProb ?? '–'}%)`,
      summary_ta: `${desc.ta} (${tMin ?? '–'}–${tMax ?? '–'}°C, மழை வாய்ப்பு ${rainProb ?? '–'}%)`,
      ...WEATHER_ATTRIBUTION,
    };
    db.prepare(`
      INSERT OR REPLACE INTO weather_cache (cache_key, payload_json, fetched_at)
      VALUES (?, ?, ?)
    `).run(cacheKey, JSON.stringify(payload), new Date().toISOString());
    return payload;
  } catch {
    return {
      available: false,
      date: dateStr,
      summary_en: 'Weather note unavailable offline. Check official IMD advisories before outdoor processions.',
      summary_ta: 'இணைய இணைப்பின்றி வானிலைக் குறிப்பு கிடைக்கவில்லை. வெளிப்புற வீதியுலாவிற்கு முன் அதிகாரப்பூர்வ IMD அறிவிப்புகளைப் பார்க்கவும்.',
      ...WEATHER_ATTRIBUTION,
    };
  }
}
