# Koyil Kalam (கோயில் காலம்)

A privacy-first, bilingual (Tamil & English) temple and festival event board built with **zero npm runtime dependencies** using server-rendered HTML, Node.js built-in SQLite (`node:sqlite`), progressive enhancement, and an installable PWA.

> **App name config:** Rename the entire app from one place — `APP_NAME` / `APP_NAME_TA` in [`src/config.js`](src/config.js) (or via environment variables `APP_NAME` / `APP_NAME_TA`).

> **Demo data notice:** On first run (`DEMO_MODE=1`), this app seeds **three fictional temples** and **one fictional festival committee**, all explicitly labelled as fictional sample records.

> **Privacy / DPDP Act disclaimer (not legal advice):** The plain-language privacy notice at `/privacy` is aligned with principles of India's Digital Personal Data Protection (DPDP) Act, 2023. **It is not legal advice.** Consult qualified legal counsel before operating publicly.

---

## Quick Start

Requires **Node.js >= 22.5** (built-in `node:sqlite`). No `npm install` needed!

```bash
npm start
# Open http://localhost:3000
```

Run tests and the automated evaluation harness:

```bash
npm test
npm run eval
```

### Single-Container Deployment (Docker)

```bash
docker compose up --build -d
# Persists SQLite database in the koyil_kalam_data volume (/data/koyilkalam.db)
```

### Demo Accounts (OTP Login at `/auth/login`)

In local demo mode (`DEMO_OTP_MODE=1`), the issued 6-digit OTP is displayed on screen for testing:
- **Organiser (Sri Vairava Perumal Temple):** `office@vairavaperumal.example`
- **Organiser (Arulmigu Neela Amman Temple):** `trust@neelaamman.example`
- **Moderator / Admin:** `admin@koyilkalam.example`

---

## Core Principles (Enforced in Code & UI)

1. **Organiser is source of truth:** Only organisations verified by an admin (`written_permission`, `callback`, or `official_email`) display as verified. Community curator submissions show as **Unverified** and stay hidden from default calendar feeds unless opted in.
2. **Consent first & one-click removal:** Every organisation stores `permission_status`, `permission_date`, and `permission_reference`. Organisers can withdraw consent and hide their entire schedule with one click from `/dashboard`.
3. **Dates are the organiser's announcement:** Panchangam details are computed only as a clearly labelled **"For reference only"** strip naming its method (`Meeus low-order solar/lunar longitude`), ayanamsa (`Lahiri / Chitrapaksha`), and location (`Chennai, 06:00 IST`). They never override committee dates.
4. **Neutral & respectful:** Zero ads, zero popularity rankings, zero commercial promotion, zero commentary on practices. Events list chronologically (or by distance on `/nearby`).
5. **No money handled:** Standing warning shown across pages and share cards: *"Do not pay through links in forwarded messages. Always confirm any offering, ticket, or payment directly with the temple office."*
6. **Safety notices:** Procession traffic diversions link to official sources with verification date. Outdoor weather notes come from Open-Meteo (server-side cached, with attribution and IMD official alert link).
7. **Privacy by default:** Anonymous follows via signed HttpOnly cookie (no account needed), zero third-party scripts or trackers, strict CSP (`script-src 'self'`), EXIF/metadata stripping on uploaded notice images, `noindex` on private/unverified pages, and `robots.txt` blocking `/feeds/personal/`.

---

## Key Features & Routes

- **Discovery:** `/` (Today), `/week` (This week), `/festivals` (10-day festival calendar + procession route SVG + diversion notices), `/orgs` (Organisations & visiting info), `/map` (Offline privacy-safe SVG map), `/nearby` (Distance-sorted, never popularity)
- **Tamil Search with Transliteration:** `src/lib/tamilSearch.js` matches Tamil Unicode, English, Tanglish phonetic variants (`mayilai` → `மயிலாப்பூர்`, `poojai`/`puja` → `பூஜை`, `kovil`/`koyil` → `கோயில்`, `abishegam` → `அபிஷேகம்`)
- **iCalendar Feeds (RFC 5545):**
  - Organisation: `/feeds/org/:slug.ics` (optional `?include_unverified=1`)
  - Festival: `/feeds/festival/:slug.ics`
  - Area: `/feeds/area/:area.ics`
  - Secret Personal Feed: `/feeds/personal/:token.ics` (high-entropy token, regenerate/revoke at `/following`, optional `VALARM` reminders off by default)
  - Live Validator: `/feeds/validator`
- **Share Cards & Print Exports:**
  - WhatsApp-friendly SVG card: `/share/event/:id.svg` (embeds `Last updated`, live link, and staleness warning when changed/cancelled/passed)
  - Bilingual A4 printable notice board: `/orgs/:slug/notice` (`@media print` for native Tamil shaping)
  - Binary PDF export (EN): `/orgs/:slug/notice.pdf`
- **Organiser Dashboard (`/dashboard`):** Add/edit/cancel events with change history + superseded snapshots + `SEQUENCE` increments, 3-slot daily pooja template, bulk festival entry, poster-to-event helper (metadata stripped, prompt-injection neutralized, mandatory confirm screen, optional AI OFF by default), confirm/reject curator submissions, TOTP MFA toggle
- **Moderation (`/moderation`):** Organiser claim approval, public report queue (`/report`), takedown handling, instant user revocation (deletes all active sessions immediately), immutable audit log
- **Open Integrations:** `/api/v1/events.json`, `/api/v1/organisations.json`, `/api/v1/festivals.json`, schema.org `Event` JSON-LD, embeddable widget `/embed/:slug`

---

## Calendar Feed Refresh Behaviour (Honest Delays)

Subscribed `.ics` feeds propagate schedule changes and cancellations using stable `UID`, incremented `SEQUENCE`, and `STATUS:CANCELLED`. Client refresh intervals are controlled by each calendar app:
- **Google Calendar:** Typically every **12–24 hours**
- **Apple Calendar:** **15 minutes to 1 day** (configurable)
- **Outlook:** Typically every **3–24 hours**
- **Thunderbird:** Configurable per calendar (default **30 minutes**)

---

## Verification & Evaluation Results

Automated checks run via `npm test` and `npm run eval`:
- **Unit & integration tests:** Event model, recurrence & `EXDATE` exceptions, change tracking & supersession, RFC 5545 folding/validation (including Tamil UTF-8), Tamil/Tanglish search, share-card staleness, SSRF/XSS/EXIF/RBAC/TOTP security checks, 200-date panchangam sanity sweep, and HTTP integration tests.
- **iCalendar validator pass rate:** **5/5 (100%)** across all seeded organisation and festival feeds.
- **Panchangam 200-date sweep (Jan–Jul 2026):** 200/200 valid tithi & nakshatra outputs, 7 Purnima and 7 Amavasya cycles detected, within ±1 tithi of 2026 astronomical full/new moon anchors (discrepancies expected at sunrise vs sunset boundaries and vs Vakya regional almanacs).
- **Security & safety checks:** SSRF private/metadata/loopback hosts blocked; prompt-injection phrases filtered and payment keywords flagged in poster helper; `<script>` XSS payloads stripped.

### Known Limits (Honest Status)

1. **Field pilot not yet executed:** The repository provides demo data, aggregate metrics (`/evaluation`), and `npm run eval`, but an actual **8-week pilot with 5+ real temples**, **50-event accuracy audits per organiser**, and **10-devotee usability sessions** must be conducted with participating committees.
2. **Calendar app manual testing:** Feeds pass the built-in RFC 5545 validator; manual import/update testing in live Google Calendar, Apple Calendar, Outlook, and Thunderbird accounts has not been executed from this offline environment.
3. **Binary PDF Tamil shaping:** `/orgs/:slug/notice.pdf` uses PDF Type1 Helvetica (ASCII/English) to stay zero-dependency; for full complex-script Tamil shaping, use the companion `/orgs/:slug/notice` bilingual A4 print view via browser print-to-PDF.
4. **Poster OCR & optional AI:** Image uploads are validated and EXIF-stripped, and pasted notice text is parsed deterministically. Built-in binary image OCR (e.g., Tesseract) and local LLM translation remain optional external integrations (off by default).
5. **Email/Push delivery:** Digest generation, quiet hours, and `VALARM` reminders are implemented; live SMTP relay and VAPID push server keys must be supplied for production push/email dispatch.
6. **In-memory rate limiting:** Sufficient for a single-container server; switch to a shared store if horizontally scaled.
