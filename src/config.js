/**
 * Single source of truth for application identity and runtime configuration.
 * Change APP_NAME / APP_NAME_TA here to rename the entire application.
 */
export const APP_NAME = process.env.APP_NAME || 'Koyil Kalam';
export const APP_NAME_TA = process.env.APP_NAME_TA || 'கோயில் காலம்';
export const APP_TAGLINE = process.env.APP_TAGLINE || 'Verified temple & festival schedule board';
export const APP_TAGLINE_TA = process.env.APP_TAGLINE_TA || 'உறுதிப்படுத்தப்பட்ட கோயில் மற்றும் விழா அட்டவணைப் பலகை';

export const CONFIG = Object.freeze({
  appName: APP_NAME,
  appNameTa: APP_NAME_TA,
  appTagline: APP_TAGLINE,
  appTaglineTa: APP_TAGLINE_TA,
  port: Number.parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  baseUrl: (process.env.BASE_URL || `http://localhost:${process.env.PORT || '3000'}`).replace(/\/+$/, ''),
  dbPath: process.env.DB_PATH || './data/koyilkalam.db',
  timezone: 'Asia/Kolkata',
  defaultLang: process.env.DEFAULT_LANG === 'ta' ? 'ta' : 'en',
  sessionCookie: 'kk_session',
  followCookie: 'kk_follow',
  langCookie: 'kk_lang',
  csrfCookie: 'kk_csrf',
  secretKey: process.env.APP_SECRET || '',
  enableAiAssist: process.env.ENABLE_AI_ASSIST === '1',
  aiEndpoint: process.env.AI_LOCAL_ENDPOINT || '',
  enableWeather: process.env.ENABLE_WEATHER !== '0',
  maxUploadBytes: 2 * 1024 * 1024, // 2 MB strict upload limit
  allowedImageTypes: ['image/png', 'image/jpeg', 'image/webp'],
  demoOtpMode: process.env.DEMO_OTP_MODE !== '0',
  demoMode: process.env.DEMO_MODE !== '0',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@koyilkalam.example',
  rateLimitWindowMs: 60 * 1000,
  rateLimitMax: Number.parseInt(process.env.RATE_LIMIT_MAX || '120', 10),
  authRateLimitMax: Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX || '15', 10),
});
