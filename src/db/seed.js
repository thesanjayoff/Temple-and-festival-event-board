import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { openDatabase, closeDb } from './database.js';
import { buildIstIso, todayIstDate, addDays } from '../lib/recurrence.js';
import { recordAudit } from '../lib/audit.js';

/**
 * Seeds clearly marked FICTIONAL demo data:
 * - 3 fictional temples
 * - 1 fictional festival committee
 * - Daily poojas (with recurrence + exceptions)
 * - Monthly Pradosham special pooja
 * - A 10-day festival with day numbers 1..10
 * - A schedule change with visible change reason + superseded previous version
 * - A cancellation with reason
 * - A procession with route stops & official traffic diversion notice
 * - An unverified community curator submission awaiting organiser confirmation
 */
export function seedDemoData(db, options = {}) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM organisations').get();
  if (existing.cnt > 0 && !options.force) {
    return { seeded: false, reason: 'already_populated' };
  }

  const today = options.today || todayIstDate();
  const nowIso = new Date().toISOString();
  const earlierIso = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  const insertOrg = db.prepare(`
    INSERT INTO organisations (
      slug, name_en, name_ta, type, deity_or_tradition_en, deity_or_tradition_ta,
      area_en, area_ta, address_en, address_ta, lat, lng,
      contact_phone, contact_email, show_contact, languages,
      verification_status, verification_method, verification_note, verified_at,
      permission_status, permission_date, permission_reference,
      visiting_entry_en, visiting_entry_ta, dress_code_en, dress_code_ta,
      accessibility_en, accessibility_ta, queue_info_en, queue_info_ta,
      photo_rules_en, photo_rules_ta, nearest_metro_en, nearest_metro_ta,
      nearest_bus_en, nearest_bus_ta, parking_en, parking_ta,
      is_fictional, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  const org1 = insertOrg.run(
    'sri-vairava-perumal-mylapore',
    'Sri Vairava Perumal Temple (Fictional)',
    'ஸ்ரீ வைரவர் பெருமாள் கோயில் (கற்பனை)',
    'temple',
    'Vaishnava tradition — Sri Vairava Perumal',
    'வைணவ மரபு — ஸ்ரீ வைரவர் பெருமாள்',
    'Mylapore', 'மயிலாப்பூர்',
    '14 Demo Tank East Street, Mylapore, Chennai 600004 (Fictional)',
    '14 மாதிரி குளக் கிழக்கு வீதி, மயிலாப்பூர், சென்னை 600004 (கற்பனை)',
    13.0339, 80.2696,
    '+91-44-0000-1001', 'office@vairavaperumal.example', 1, 'ta,en',
    'verified', 'written_permission', 'Signed committee letter verified (demo record).', earlierIso,
    'granted', addDays(today, -30), 'DEMO-LTR-2026-01',
    'Free darshan at East Gopuram. No paid tickets handled online.',
    'கிழக்கு கோபுரம் வழியாக இலவச தரிசனம். இணையவழி கட்டணச் சீட்டுகள் இல்லை.',
    'Traditional modest attire requested inside inner sanctum.',
    'உள் பிரகாரத்தில் பாரம்பரிய எளிய உடை அணியக் கேட்டுக்கொள்ளப்படுகிறது.',
    'Step-free ramp at South Gate; wheelchairs available at office.',
    'தெற்கு வாசலில் சாய்தள வழி; அலுவலகத்தில் சக்கர நாற்காலி வசதி உள்ளது.',
    'Shaded general queue; separate lane for elders and pregnant devotees.',
    'நிழல் கூரையுடன் பொது வரிசை; முதியோர் மற்றும் கர்ப்பிணிகளுக்கு தனி வரிசை.',
    'Photography permitted in outer prakaram only; no photography inside sanctum.',
    'வெளிப் பிரகாரத்தில் மட்டும் புகைப்படம் எடுக்கலாம்; கருவறையில் தடை.',
    'Thirumayilai MRTS (650 m)', 'திருமயிலை MRTS (650 மீ)',
    'Mylapore Tank Stop (routes 21G, 29C, 12B)', 'மயிலாப்பூர் குளம் நிறுத்தம் (21G, 29C, 12B)',
    'Limited two-wheeler parking on East Lane; no car parking during festivals.',
    'கிழக்குச் சந்தில் இருசக்கர வாகன நிறுத்தம் மட்டும்; விழா நாட்களில் கார் நிறுத்தம் இல்லை.',
    1, earlierIso, nowIso
  );

  const org2 = insertOrg.run(
    'arulmigu-neela-amman-adyar',
    'Arulmigu Neela Amman Temple (Fictional)',
    'அருள்மிகு நீல அம்மன் கோயில் (கற்பனை)',
    'temple',
    'Shakta tradition — Arulmigu Neela Amman',
    'சாக்த மரபு — அருள்மிகு நீல அம்மன்',
    'Adyar', 'அடையாறு',
    '8 Demo Riverbank Road, Adyar, Chennai 600020 (Fictional)',
    '8 மாதிரி ஆற்றங்கரை சாலை, அடையாறு, சென்னை 600020 (கற்பனை)',
    13.0067, 80.2571,
    '+91-44-0000-2002', 'trust@neelaamman.example', 1, 'ta,en',
    'verified', 'official_email', 'Confirmed via official trust domain email (demo record).', earlierIso,
    'granted', addDays(today, -24), 'DEMO-EML-2026-02',
    'Open to all devotees. Confirm annadhanam hall timings at notice board.',
    'அனைத்து பக்தர்களுக்கும் அனுமதி. அன்னதான மண்டப நேரத்தை அறிவிப்புப் பலகையில் சரிபார்க்கவும்.',
    'Clean modest attire.', 'தூய்மையான எளிய உடை.',
    'Ground-level main mandapam; handrails along west entrance.',
    'தரைத்தள முக்கிய மண்டபம்; மேற்கு நுழைவுப் பகுதியில் கைப்பிடி உள்ளது.',
    'Single queue on weekdays; token distribution at office on Fridays.',
    'வார நாட்களில் ஒரே வரிசை; வெள்ளிக்கிழமைகளில் அலுவலகத்தில் டோக்கன் வழங்கப்படும்.',
    'No photography of devotees or children. Outer gopuram only with permission.',
    'பக்தர்கள் மற்றும் குழந்தைகளைப் புகைப்படம் எடுக்க வேண்டாம். அனுமதியுடன் வெளி கோபுரம் மட்டும்.',
    'Indira Nagar MRTS (1.1 km)', 'இந்திரா நகர் MRTS (1.1 கி.மீ)',
    'Adyar Depot (routes 5E, 23C, 47A)', 'அடையாறு பணிமனை (5E, 23C, 47A)',
    'Small courtyard parking for bicycles and two-wheelers.',
    'மிதிவண்டி மற்றும் இருசக்கர வாகனங்களுக்கு சிறிய நிறுத்துமிடம்.',
    1, earlierIso, nowIso
  );

  const org3 = insertOrg.run(
    'sri-sundara-vinayagar-tambaram',
    'Sri Sundara Vinayagar Koil (Fictional)',
    'ஸ்ரீ சுந்தர விநாயகர் கோயில் (கற்பனை)',
    'temple',
    'Ganapatya / Smartha tradition — Sri Sundara Vinayagar',
    'காணாபத்ய மரபு — ஸ்ரீ சுந்தர விநாயகர்',
    'Tambaram', 'தாம்பரம்',
    '22 Demo Station Cross Street, East Tambaram, Chennai 600059 (Fictional)',
    '22 மாதிரி நிலையக் குறுக்கு வீதி, கிழக்கு தாம்பரம், சென்னை 600059 (கற்பனை)',
    12.9249, 80.1275,
    '+91-44-0000-3003', 'committee@sundaravinayagar.example', 0, 'ta,en',
    'verified', 'callback', 'Committee secretary confirmed by verification callback (demo record).', earlierIso,
    'granted', addDays(today, -18), 'DEMO-CAL-2026-03',
    'Quiet neighbourhood shrine. Morning and evening darshan only.',
    'அமைதியான சுற்றுப்புறக் கோயில். காலை மற்றும் மாலை தரிசனம் மட்டும்.',
    'Modest attire.', 'எளிய உடை.',
    'Wide front entrance suitable for walkers and wheelchairs.',
    'சக்கர நாற்காலி செல்லக்கூடிய அகன்ற முன் நுழைவாயில்.',
    'No separate queue needed on normal days.',
    'சாதாரண நாட்களில் தனி வரிசை தேவையில்லை.',
    'Committee-supplied images only.', 'குழு வழங்கிய படங்கள் மட்டுமே.',
    'Tambaram Railway Station (500 m)', 'தாம்பரம் ரயில் நிலையம் (500 மீ)',
    'East Tambaram Bus Stand (350 m, routes 51, 91, M51)', 'கிழக்கு தாம்பரம் பேருந்து நிலையம் (350 மீ)',
    'Street parking along cross road; keep temple gate clear.',
    'குறுக்குச் சாலையில் வாகன நிறுத்தம்; கோயில் வாசலை அடைக்க வேண்டாம்.',
    1, earlierIso, nowIso
  );

  const org4 = insertOrg.run(
    'mylapore-chithirai-festival-committee',
    'Mylapore Chithirai Festival Committee (Fictional)',
    'மயிலாப்பூர் சித்திரை விழாக்குழு (கற்பனை)',
    'festival_committee',
    'Civic & temple festival coordination committee',
    'நகர மற்றும் கோயில் விழா ஒருங்கிணைப்புக் குழு',
    'Mylapore', 'மயிலாப்பூர்',
    'Chitrakulam Pavilion Office, Mylapore, Chennai 600004 (Fictional)',
    'சித்திரக்குளம் மண்டப அலுவலகம், மயிலாப்பூர், சென்னை 600004 (கற்பனை)',
    13.0315, 80.2682,
    '+91-44-0000-4004', 'festival@chithiraicommittee.example', 1, 'ta,en',
    'verified', 'written_permission', 'Joint trust resolution verified (demo record).', earlierIso,
    'granted', addDays(today, -20), 'DEMO-RES-2026-04',
    'Public street processions and cultural programmes are open to all.',
    'பொது வீதியுலா மற்றும் கலை நிகழ்ச்சிகள் அனைவருக்கும் திறந்திருக்கும்.',
    'Comfortable footwear for street processions.',
    'வீதியுலாவிற்கு வசதியான காலணிகள் அணியலாம்.',
    'Seated viewing area for elders near Pavilion North Gate.',
    'மண்டபம் வடக்கு வாசல் அருகில் முதியோருக்கான இருக்கைப் பகுதி.',
    'Follow volunteer barricades during car festival.',
    'தேர் திருவிழாவின் போது தன்னார்வலர் தடுப்புகளைப் பின்பற்றவும்.',
    'Official festival coverage only; please respect family privacy.',
    'அதிகாரப்பூர்வ படப்பிடிப்பு மட்டுமே; குடும்பங்களின் தனியுரிமையை மதிக்கவும்.',
    'Thirumayilai MRTS (500 m)', 'திருமயிலை MRTS (500 மீ)',
    'Luz Corner / Mylapore Tank stops', 'லஸ் கார்னர் / மயிலாப்பூர் குளம் நிறுத்தங்கள்',
    'Use public transport; Mada streets are vehicle-free during processions.',
    'பொதுப் போக்குவரத்தைப் பயன்படுத்தவும்; வீதியுலா நேரத்தில் மாட வீதிகளில் வாகனத் தடை.',
    1, earlierIso, nowIso
  );

  // Seed users (admin + organiser + curator)
  const insertUser = db.prepare(`
    INSERT INTO users (email, name, role, org_id, mfa_enabled, mfa_secret, revoked, created_at)
    VALUES (?, ?, ?, ?, 0, '', 0, ?)
  `);
  const adminUser = insertUser.run('admin@koyilkalam.example', 'Platform Moderator (Demo)', 'admin', null, earlierIso);
  const org1User = insertUser.run('office@vairavaperumal.example', 'R. Subramanian (Demo Secretary)', 'organiser', org1.lastInsertRowid, earlierIso);
  const org2User = insertUser.run('trust@neelaamman.example', 'K. Lakshmi (Demo Trustee)', 'organiser', org2.lastInsertRowid, earlierIso);
  insertUser.run('curator@community.example', 'M. Kavitha (Demo Curator)', 'curator', null, earlierIso);

  // Seed a 10-day Festival
  const festStart = today;
  const festEnd = addDays(today, 9);
  const routeStops = [
    { name_en: 'East Gopuram Start', name_ta: 'கிழக்கு கோபுரம் தொடக்கம்', lat: 13.0339, lng: 80.2696, time: '07:00' },
    { name_en: 'North Mada Street', name_ta: 'வடக்கு மாட வீதி', lat: 13.0348, lng: 80.2690, time: '07:45' },
    { name_en: 'West Mada Street', name_ta: 'மேற்கு மாட வீதி', lat: 13.0342, lng: 80.2676, time: '08:30' },
    { name_en: 'South Mada Street', name_ta: 'தெற்கு மாட வீதி', lat: 13.0329, lng: 80.2683, time: '09:15' },
    { name_en: 'East Gopuram Return', name_ta: 'கிழக்கு கோபுரம் நிறைவு', lat: 13.0339, lng: 80.2696, time: '10:00' },
  ];

  const fest1 = db.prepare(`
    INSERT INTO festivals (
      slug, org_id, title_en, title_ta, description_en, description_ta,
      start_date, end_date, route_notes_en, route_notes_ta, route_stops_json,
      diversion_notice_en, diversion_notice_ta, diversion_source_name, diversion_source_url, diversion_verified_date,
      is_fictional, status, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    'chithirai-brahmotsavam-demo',
    org4.lastInsertRowid,
    'Chithirai Brahmotsavam — 10-Day Festival (Fictional)',
    'சித்திரை பிரம்மோற்சவம் — 10 நாள் பெருவிழா (கற்பனை)',
    'Fictional ten-day annual festival schedule demonstrating multi-day festival coordination, processions, annadhanam, cultural programmes, and official traffic diversion notices.',
    'பல நாள் விழா ஒருங்கிணைப்பு, வீதியுலா, அன்னதானம், கலை நிகழ்ச்சிகள் மற்றும் அதிகாரப்பூர்வ போக்குவரத்து மாற்ற அறிவிப்புகளை விளக்கும் கற்பனைப் பத்து நாள் விழா.',
    festStart, festEnd,
    'Procession circulates around the four Mada streets clockwise. Volunteers guide elders at corners.',
    'நான்கு மாட வீதிகளிலும் கடிகாரத் திசையில் வீதியுலா நடைபெறும். மூலைகளில் தன்னார்வலர்கள் வழிகாட்டுவார்கள்.',
    JSON.stringify(routeStops),
    'Demo advisory: Vehicle traffic diverted from Mada streets between 6:30 am and 11:00 am on procession days via Luz Church Road.',
    'மாதிரி அறிவிப்பு: வீதியுலா நாட்களில் காலை 6:30 முதல் 11:00 வரை மாட வீதிகளில் வாகனங்கள் லஸ் சர்ச் சாலை வழியாகத் திருப்பி விடப்படும்.',
    'Greater Chennai Traffic Police (Demo Reference)',
    'https://eservices.tnpolice.gov.in/',
    today,
    1, 'active', earlierIso, nowIso
  );

  const insertEvent = db.prepare(`
    INSERT INTO events (
      uid, org_id, festival_id, festival_day, title_en, title_ta, category,
      start_at, end_at, timezone, is_outdoor,
      recurrence_rule, recurrence_label_en, recurrence_label_ta, recurrence_exceptions,
      venue_en, venue_ta, notes_en, notes_ta, entry_info_en, entry_info_ta,
      status, supersedes_id, sequence_num, verification_state,
      source_label, source_url, publisher_name, published_by_user_id,
      change_reason_en, change_reason_ta,
      diversion_notice_en, diversion_notice_ta, diversion_source_name, diversion_source_url, diversion_verified_date,
      is_fictional, is_superseded, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  // 1. Daily poojas (recurring with an exception date!)
  insertEvent.run(
    'demo-vp-suprabhatam@koyilkalam.example',
    org1.lastInsertRowid, null, null,
    'Daily Morning Abhishekam & Pooja',
    'தினசரி காலை அபிஷேகம் மற்றும் பூஜை',
    'daily_pooja',
    buildIstIso(today, '06:00'), buildIstIso(today, '07:00'), 'Asia/Kolkata', 0,
    'FREQ=DAILY', 'Daily at 6:00 am (except maintenance closure day)', 'தினமும் காலை 6:00 மணிக்கு (பராமரிப்பு மூடல் நாள் தவிர)',
    addDays(today, 4),
    'Main Sanctum', 'முக்கிய கருவறை',
    'Regular morning pooja as published by the temple committee.',
    'கோயில் குழு வெளியிட்ட வழக்கமான காலை பூஜை.',
    'Free entry. No prior booking required.', 'இலவச அனுமதி. முன்பதிவு தேவையில்லை.',
    'scheduled', null, 0, 'verified',
    'Temple notice board & committee letter', '', 'R. Subramanian (Demo Secretary)', org1User.lastInsertRowid,
    '', '', '', '', '', '', null, 1, 0, earlierIso, earlierIso
  );

  // 2. Schedule CHANGE example with superseded previous version!
  const supersededEv = insertEvent.run(
    'demo-vp-sayarakshai-prev@koyilkalam.example',
    org1.lastInsertRowid, null, null,
    'Evening Sayarakshai Pooja (Previous Timing)',
    'மாலை சாயரட்சை பூஜை (முந்தைய நேரம்)',
    'daily_pooja',
    buildIstIso(today, '18:30'), buildIstIso(today, '19:15'), 'Asia/Kolkata', 0,
    '', '', '', '',
    'Main Sanctum', 'முக்கிய கருவறை',
    'Original published timing prior to festival preparation adjustment.',
    'விழா ஏற்பாட்டிற்கு முந்தைய அசல் அறிவிக்கப்பட்ட நேரம்.',
    'Free entry.', 'இலவச அனுமதி.',
    'completed', null, 0, 'verified',
    'Temple notice board', '', 'R. Subramanian (Demo Secretary)', org1User.lastInsertRowid,
    'Superseded by revised 7:00 pm timing.', 'புதிய இரவு 7:00 நேரத்தால் மாற்றப்பட்டது.',
    '', '', '', '', null, 1, 1, earlierIso, twoHoursAgoIso
  );

  const changedEv = insertEvent.run(
    'demo-vp-sayarakshai@koyilkalam.example',
    org1.lastInsertRowid, null, null,
    'Evening Sayarakshai Pooja',
    'மாலை சாயரட்சை பூஜை',
    'daily_pooja',
    buildIstIso(today, '19:00'), buildIstIso(today, '19:45'), 'Asia/Kolkata', 0,
    'FREQ=DAILY', 'Daily at 7:00 pm (updated)', 'தினமும் இரவு 7:00 மணிக்கு (மாற்றப்பட்டது)', '',
    'Main Sanctum', 'முக்கிய கருவறை',
    'Updated timing during Chithirai festival week to allow procession dispersal.',
    'வீதியுலா கூட்டம் கலைய வசதியாக சித்திரை விழா வாரத்தில் நேரம் மாற்றப்பட்டுள்ளது.',
    'Free entry. Arrive 10 minutes early for deeparadhana.',
    'இலவச அனுமதி. தீபாராதனைக்கு 10 நிமிடங்கள் முன் வருகை தரவும்.',
    'changed', supersededEv.lastInsertRowid, 1, 'verified',
    'Temple office update notice', '', 'R. Subramanian (Demo Secretary)', org1User.lastInsertRowid,
    'Changed from 6:30 pm to 7:00 pm to accommodate festival street lamp lighting.',
    'விழா விளக்கேற்றலுக்காக மாலை 6:30 இலிருந்து 7:00 ஆக மாற்றப்பட்டது.',
    '', '', '', '', null, 1, 0, earlierIso, twoHoursAgoIso
  );

  db.prepare(`
    INSERT INTO event_history (
      event_id, version_seq, previous_start_at, previous_end_at, previous_venue_en, previous_status,
      new_start_at, new_end_at, new_venue_en, new_status, reason_en, reason_ta, actor_name, created_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    changedEv.lastInsertRowid, 1,
    buildIstIso(today, '18:30'), buildIstIso(today, '19:15'), 'Main Sanctum', 'scheduled',
    buildIstIso(today, '19:00'), buildIstIso(today, '19:45'), 'Main Sanctum', 'changed',
    'Changed from 6:30 pm to 7:00 pm to accommodate festival street lamp lighting.',
    'விழா விளக்கேற்றலுக்காக மாலை 6:30 இலிருந்து 7:00 ஆக மாற்றப்பட்டது.',
    'R. Subramanian (Demo Secretary)', twoHoursAgoIso
  );

  // 3. Weekly/Monthly special pooja (Pradosham)
  insertEvent.run(
    'demo-vp-pradosham@koyilkalam.example',
    org1.lastInsertRowid, null, null,
    'Pradosham Special Pooja & Abhishekam',
    'பிரதோஷ சிறப்பு பூஜை மற்றும் அபிஷேகம்',
    'special_pooja',
    buildIstIso(addDays(today, 2), '17:30'), buildIstIso(addDays(today, 2), '19:00'), 'Asia/Kolkata', 0,
    '', 'Bi-monthly as announced by committee', 'குழு அறிவிப்பின்படி மாதத்திற்கு இருமுறை', '',
    'Nandi Mandapam', 'நந்தி மண்டபம்',
    'Date follows the temple committee announcement. Check panchangam strip only as reference.',
    'தேதி கோயில் குழுவின் அறிவிப்பைப் பின்பற்றுகிறது. பஞ்சாங்கக் குறிப்பை குறிப்புக்காக மட்டும் பார்க்கவும்.',
    'Free darshan. Elders may use the shaded side seating.',
    'இலவச தரிசனம். முதியோர் பக்கவாட்டு நிழல் இருக்கைகளைப் பயன்படுத்தலாம்.',
    'scheduled', null, 0, 'verified',
    'Temple printed calendar', '', 'R. Subramanian (Demo Secretary)', org1User.lastInsertRowid,
    '', '', '', '', '', '', null, 1, 0, earlierIso, earlierIso
  );

  // 4. Annadhanam today
  insertEvent.run(
    'demo-na-annadhanam@koyilkalam.example',
    org2.lastInsertRowid, null, null,
    'Afternoon Annadhanam',
    'மதிய அன்னதானம்',
    'annadhanam',
    buildIstIso(today, '12:30'), buildIstIso(today, '14:00'), 'Asia/Kolkata', 0,
    'FREQ=WEEKLY;BYDAY=SU,TU,FR', 'Every Sun, Tue, Fri at 12:30 pm', 'ஒவ்வொரு ஞாயிறு, செவ்வாய், வெள்ளி மதியம் 12:30 மணி', '',
    'Community Dining Hall (West Wing)', 'அன்னதான கூடம் (மேற்குப் பகுதி)',
    'Simple vegetarian meal served in batches. No booking or fee.',
    'எளிய சைவ உணவு குழுக்களாகப் பரிமாறப்படும். முன்பதிவு அல்லது கட்டணம் இல்லை.',
    'Open to all. Tokens issued at hall entrance from 12:15 pm.',
    'அனைவருக்கும் திறந்தது. மதியம் 12:15 முதல் வாயிலில் டோக்கன் வழங்கப்படும்.',
    'scheduled', null, 0, 'verified',
    'Trust official email', '', 'K. Lakshmi (Demo Trustee)', org2User.lastInsertRowid,
    '', '', '', '', '', '', null, 1, 0, earlierIso, earlierIso
  );

  // 5. CANCELLED event example
  const cancelledEv = insertEvent.run(
    'demo-na-friday-vilakku@koyilkalam.example',
    org2.lastInsertRowid, null, null,
    'Evening Courtyard Deepam Programme',
    'மாலை வெளிமுற்ற தீப வழிபாடு',
    'special_pooja',
    buildIstIso(today, '18:00'), buildIstIso(today, '19:30'), 'Asia/Kolkata', 1,
    '', '', '', '',
    'Open Courtyard', 'திறந்த வெளிமுற்றம்',
    'Outdoor lamp lighting cancelled due to wet courtyard flooring after rain forecast.',
    'மழை முன்னறிவிப்பால் வெளிமுற்றத் தரை ஈரமாக உள்ளதால் விளக்கேற்றும் நிகழ்ச்சி ரத்து செய்யப்பட்டுள்ளது.',
    'Normal indoor darshan continues inside the main sanctum.',
    'உள்ளரங்க முக்கிய கருவறையில் வழக்கமான தரிசனம் தொடரும்.',
    'cancelled', null, 2, 'verified',
    'Trust cancellation notice', '', 'K. Lakshmi (Demo Trustee)', org2User.lastInsertRowid,
    'Cancelled due to outdoor safety after rainfall advisory.',
    'மழை அறிவிப்பால் வெளிப்புறப் பாதுகாப்பு கருதி ரத்து செய்யப்பட்டது.',
    '', '', '', '', null, 1, 0, earlierIso, twoHoursAgoIso
  );

  db.prepare(`
    INSERT INTO event_history (
      event_id, version_seq, previous_start_at, previous_end_at, previous_venue_en, previous_status,
      new_start_at, new_end_at, new_venue_en, new_status, reason_en, reason_ta, actor_name, created_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    cancelledEv.lastInsertRowid, 2,
    buildIstIso(today, '18:00'), buildIstIso(today, '19:30'), 'Open Courtyard', 'scheduled',
    buildIstIso(today, '18:00'), buildIstIso(today, '19:30'), 'Open Courtyard', 'cancelled',
    'Cancelled due to outdoor safety after rainfall advisory.',
    'மழை அறிவிப்பால் வெளிப்புறப் பாதுகாப்பு கருதி ரத்து செய்யப்பட்டது.',
    'K. Lakshmi (Demo Trustee)', twoHoursAgoIso
  );

  // 6. Closure notice (matches the daily pooja exception on today + 4!)
  insertEvent.run(
    'demo-vp-closure@koyilkalam.example',
    org1.lastInsertRowid, null, null,
    'Morning Sanctum Closed for Scheduled Maintenance',
    'திட்டமிட்ட பராமரிப்பிற்காக காலை கருவறை மூடல்',
    'closure',
    buildIstIso(addDays(today, 4), '06:00'), buildIstIso(addDays(today, 4), '10:30'), 'Asia/Kolkata', 0,
    '', '', '', '',
    'Main Sanctum', 'முக்கிய கருவறை',
    'Morning pooja exception: sanctum closed for electrical and cleaning work. Reopens for evening darshan.',
    'மின் மற்றும் தூய்மைப் பணிகளுக்காக காலை கருவறை மூடப்பட்டிருக்கும். மாலை தரிசனத்திற்கு திறக்கப்படும்.',
    'Office enquiry desk remains open.', 'விசாரணை அலுவலகம் திறந்திருக்கும்.',
    'scheduled', null, 0, 'verified',
    'Official temple circular', '', 'R. Subramanian (Demo Secretary)', org1User.lastInsertRowid,
    '', '', '', '', '', '', null, 1, 0, earlierIso, earlierIso
  );

  // 7. Tambaram Vinayagar evening pooja + discourse
  insertEvent.run(
    'demo-sv-morning@koyilkalam.example',
    org3.lastInsertRowid, null, null,
    'Morning Sankatahara Darshan',
    'காலை சங்கடஹர விநாயகர் தரிசனம்',
    'daily_pooja',
    buildIstIso(today, '06:30'), buildIstIso(today, '08:30'), 'Asia/Kolkata', 0,
    'FREQ=DAILY', 'Daily at 6:30 am', 'தினமும் காலை 6:30 மணிக்கு', '',
    'Main Shrine', 'முக்கிய சந்நிதி',
    'Calm neighbourhood morning darshan.', 'அமைதியான காலை தரிசனம்.',
    'Free entry.', 'இலவச அனுமதி.',
    'scheduled', null, 0, 'verified',
    'Committee callback confirmation', '', 'Sundara Vinayagar Committee (Demo)', null,
    '', '', '', '', '', '', null, 1, 0, earlierIso, earlierIso
  );

  insertEvent.run(
    'demo-sv-discourse@koyilkalam.example',
    org3.lastInsertRowid, null, null,
    'Tamil Thiruppugazh Discourse',
    'தமிழ் திருப்புகழ் சொற்பொழிவு',
    'discourse',
    buildIstIso(addDays(today, 3), '18:30'), buildIstIso(addDays(today, 3), '20:00'), 'Asia/Kolkata', 0,
    '', '', '', '',
    'Front Mandapam', 'முன் மண்டபம்',
    'Reading and explanation of classical verses in plain Tamil.',
    'செவ்வியல் பாடல்களை எளிய தமிழில் விளக்கும் சொற்பொழிவு.',
    'Open seating, free entry.', 'திறந்த இருக்கை, இலவச அனுமதி.',
    'scheduled', null, 0, 'verified',
    'Committee notice board', '', 'Sundara Vinayagar Committee (Demo)', null,
    '', '', '', '', '', '', null, 1, 0, earlierIso, earlierIso
  );

  // 8. Full 10-Day Chithirai Brahmotsavam festival schedule (Days 1..10)
  const tenDays = [
    { day: 1, title_en: 'Day 1: Dwajarohanam (Flag Hoisting)', title_ta: 'நாள் 1: கொடியேற்றம்', cat: 'festival_day', start: '07:00', end: '09:30', outdoor: 1, venue_en: 'Flagstaff Courtyard', venue_ta: 'கொடிமர முற்றம்' },
    { day: 2, title_en: 'Day 2: Morning Suryaprabha Procession', title_ta: 'நாள் 2: சூரியபிரபை வீதியுலா', cat: 'procession', start: '07:00', end: '10:00', outdoor: 1, venue_en: 'Four Mada Streets', venue_ta: 'நான்கு மாட வீதிகள்', diversion: true },
    { day: 3, title_en: 'Day 3: Classical Nadaswaram & Thavil Concert', title_ta: 'நாள் 3: நாதஸ்வரம் மற்றும் தவில் இசை நிகழ்ச்சி', cat: 'cultural', start: '18:00', end: '20:30', outdoor: 0, venue_en: 'Chitrakulam Pavilion', venue_ta: 'சித்திரக்குளம் மண்டபம்' },
    { day: 4, title_en: 'Day 4: Community Annadhanam & Bhajan', title_ta: 'நாள் 4: சமூக அன்னதானம் மற்றும் பஜனை', cat: 'annadhanam', start: '12:00', end: '14:30', outdoor: 0, venue_en: 'Festival Dining Hall', venue_ta: 'விழா அன்னதான கூடம்' },
    { day: 5, title_en: 'Day 5: Rishabha / Garuda Vahana Procession', title_ta: 'நாள் 5: கருட / ரிஷப வாகன வீதியுலா', cat: 'procession', start: '06:30', end: '10:30', outdoor: 1, venue_en: 'Four Mada Streets', venue_ta: 'நான்கு மாட வீதிகள்', diversion: true },
    { day: 6, title_en: 'Day 6: Evening Thirumurai & Nalayiram Recital', title_ta: 'நாள் 6: மாலை திருமுறை மற்றும் நாலாயிர பாராயணம்', cat: 'discourse', start: '17:30', end: '19:30', outdoor: 0, venue_en: 'Chitrakulam Pavilion', venue_ta: 'சித்திரக்குளம் மண்டபம்' },
    { day: 7, title_en: 'Day 7: Ther (Chariot) Procession', title_ta: 'நாள் 7: தேர் திருவிழா (வீதியுலா)', cat: 'procession', start: '07:00', end: '11:30', outdoor: 1, venue_en: 'Four Mada Streets', venue_ta: 'நான்கு மாட வீதிகள்', diversion: true },
    { day: 8, title_en: 'Day 8: Traditional Folk Dance & Music Evening', title_ta: 'நாள் 8: பாரம்பரிய கலை நிகழ்ச்சி மாலை', cat: 'cultural', start: '18:30', end: '20:30', outdoor: 1, venue_en: 'Pavilion Grounds', venue_ta: 'மண்டப மைதானம்' },
    { day: 9, title_en: 'Day 9: Theerthavari (Sacred Water Ceremony)', title_ta: 'நாள் 9: தீர்த்தவாரி', cat: 'festival_day', start: '08:00', end: '10:30', outdoor: 1, venue_en: 'Demo Temple Tank Steps', venue_ta: 'மாதிரி குளப் படிகள்' },
    { day: 10, title_en: 'Day 10: Dwaja Avarohanam (Festival Closing)', title_ta: 'நாள் 10: கொடியிறக்கம் (விழா நிறைவு)', cat: 'festival_day', start: '18:00', end: '20:00', outdoor: 1, venue_en: 'Flagstaff Courtyard', venue_ta: 'கொடிமர முற்றம்' },
  ];

  for (const d of tenDays) {
    const dayDate = addDays(festStart, d.day - 1);
    insertEvent.run(
      `demo-chithirai-day-${d.day}@koyilkalam.example`,
      org4.lastInsertRowid, fest1.lastInsertRowid, d.day,
      d.title_en, d.title_ta, d.cat,
      buildIstIso(dayDate, d.start), buildIstIso(dayDate, d.end), 'Asia/Kolkata', d.outdoor,
      '', '', '', '',
      d.venue_en, d.venue_ta,
      `Day ${d.day} of the fictional 10-day Chithirai Brahmotsavam festival.`,
      `கற்பனைப் பத்து நாள் சித்திரை பிரம்மோற்சவத்தின் ${d.day}-ஆம் நாள் நிகழ்வு.`,
      'Open to all. Free public event.', 'அனைவருக்கும் அனுமதி. இலவச பொது நிகழ்வு.',
      'scheduled', null, 0, 'verified',
      'Festival committee printed programme', '', 'Mylapore Chithirai Festival Committee (Demo)', null,
      '', '',
      d.diversion ? 'Demo traffic diversion: Mada streets closed to vehicles 6:30 am – 11:00 am. Use Luz Church Road.' : '',
      d.diversion ? 'மாதிரி போக்குவரத்து மாற்றம்: காலை 6:30 – 11:00 மாட வீதிகளில் வாகனத் தடை. லஸ் சர்ச் சாலை வழியே செல்லவும்.' : '',
      d.diversion ? 'Greater Chennai Traffic Police (Demo Reference)' : '',
      d.diversion ? 'https://eservices.tnpolice.gov.in/' : '',
      d.diversion ? today : null,
      1, 0, earlierIso, nowIso
    );
  }

  // 9. UNVERIFIED community curator submission (hidden from default calendar feeds!)
  insertEvent.run(
    'demo-curator-submission-1@koyilkalam.example',
    org2.lastInsertRowid, null, null,
    'Weekend Bharatanatyam Recital (Unverified Submission)',
    'வார இறுதி பரதநாட்டிய நிகழ்ச்சி (உறுதிப்படுத்தப்படாதது)',
    'cultural',
    buildIstIso(addDays(today, 1), '18:00'), buildIstIso(addDays(today, 1), '19:30'), 'Asia/Kolkata', 0,
    '', '', '', '',
    'Side Hall (unconfirmed)', 'பக்கவாட்டு மண்டபம் (உறுதிப்படுத்தப்படவில்லை)',
    'Submitted from a neighbourhood notice board photo. Awaiting confirmation from Arulmigu Neela Amman Temple office.',
    'சுற்றுப்புற அறிவிப்புப் பலகை புகைப்படத்திலிருந்து சமர்ப்பிக்கப்பட்டது. கோயில் அலுவலக உறுதிப்படுத்தலுக்காகக் காத்திருக்கிறது.',
    'Unconfirmed — please check directly with the temple office before travelling.',
    'உறுதிப்படுத்தப்படாதது — நேரில் செல்லும் முன் கோயில் அலுவலகத்தைத் தொடர்புகொள்ளவும்.',
    'scheduled', null, 0, 'unverified',
    'Community notice board photo', 'https://example.org/demo-notice-photo',
    'M. Kavitha (Demo Curator)', null,
    '', '', '', '', '', '', null, 1, 0, twoHoursAgoIso, twoHoursAgoIso
  );

  // Seed a sample report & pilot metrics
  db.prepare(`
    INSERT INTO reports (target_type, target_id, reason, details, reporter_note, status, created_at)
    VALUES ('event', ?, 'outdated', 'Poster at bus stop still lists 6:30 pm instead of 7:00 pm.', 'Demo report', 'open', ?)
  `).run(changedEv.lastInsertRowid, twoHoursAgoIso);

  db.prepare(`
    INSERT INTO share_card_views (event_id, snapshot_updated_at, viewed_at, was_stale)
    VALUES (?, ?, ?, 1)
  `).run(changedEv.lastInsertRowid, earlierIso, nowIso);

  db.prepare(`
    INSERT INTO pilot_metrics (org_id, metric_type, value_num, notes, recorded_at)
    VALUES (?, 'time_to_publish_min', 4.5, 'Demo baseline: poster/WhatsApp took ~35 min across forwarding.', ?)
  `).run(org1.lastInsertRowid, nowIso);

  recordAudit(db, {
    actorUserId: adminUser.lastInsertRowid,
    actorName: 'Platform Moderator (Demo)',
    actorRole: 'admin',
    action: 'seed_demo_data',
    targetType: 'system',
    targetId: 'demo',
    summary: 'Seeded 3 fictional temples, 1 fictional festival committee, 10-day festival, change history, cancellation, diversion, and unverified curator submission.',
  });

  return { seeded: true, orgCount: 4, festivalId: fest1.lastInsertRowid };
}

// Allow running standalone via `npm run seed`
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const db = openDatabase();
  const res = seedDemoData(db, { force: false });
  console.log('Seed result:', res);
  closeDb();
}
