/**
 * FamlyNest Official $0 Broadcast Commercial — "Distance Shouldn't Block Care."
 * Runtime: ~2:12–2:18 (9 scenes, 100% authentic Indian cast cinema photography + 24fps animated UI)
 * Voice: en-IN-NeerjaNeural (Poised Indian female studio voice, calm natural pace +2%/+4%, +0Hz pitch)
 *
 * Key Differentiators:
 *   - 360° Health-Smart Online Shopping (groceries, fresh produce, daily essentials + medicines)
 *   - Real Monthly Cost Savings (best live prices across stores with zero markup + doctor-confirmed generic savings)
 *   - Multi-Store Split across Amazon, Blinkit, Zepto, Tata 1mg & many more (inside your own store accounts)
 *   - WhatsApp-First in English, Hindi & many regional languages (zero new apps for parents)
 *   - Bengaluru & Abroad Sibling Sync + Read-Only Family Care Board + Pill/Bill Checker
 *   - 1-Tap Doctor Visit Brief + Free Emergency QR for Help + Offline ER Handover
 */

export const NARRATOR_CONFIG = {
  voice: 'en-IN-NeerjaNeural',
  defaultRate: '+4%',
};

export const SCENES = [
  {
    id: '01_modern_paradox',
    targetSec: 21.5,
    rate: '+2%',
    voText:
      'Meet Papa and Amma — living peacefully back home in India. <pause> Their son Arjun builds a busy life in Bengaluru. <pause> Their daughter Kavya is settled oceans away, abroad. <pause> Today, ten separate apps for groceries, medicines, and doctors feel overwhelming for parents — making distance feel heavier every day.',
    kicker: 'PAPA & AMMA (INDIA)  ·  ARJUN (BENGALURU)  ·  KAVYA (ABROAD)',
    headline: 'Love is everywhere. Distance makes care heavy.',
    sub: 'Ten separate apps for groceries & health overwhelm parents · Busy lives across time zones',
    shots: [
      // Exact beat-locked to clauseStarts=[0, 3.96, 7.30, 10.65] + 0.32s VO delay (INNER_XFADE=0.45s)
      { file: 'veranda_reunion_laugh.jpg', dur: 4.35, motion: 'push_in_left' },
      { file: 'arjun_bengaluru_sofa.jpg', dur: 3.80, motion: 'pan_right_gentle' },
      { file: 'kavya_london_night.jpg', dur: 3.95, motion: 'pull_back_soft' },
      { file: 'papa_meds_bills_a.jpg', dur: 9.25, motion: 'push_in_left' },
    ],
  },
  {
    id: '02_real_gaps',
    targetSec: 15.5,
    rate: '+3%',
    voText:
      'Grocery lists and refills get buried in family chats. Shopping apps don\'t know Papa\'s health — or where prices are lowest. Arjun and Kavya keep guessing across time zones, wondering who handled what. <pause> Distance shouldn\'t block care — families needed one calm bridge home.',
    kicker: 'THE GAP WE HAD TO BRIDGE',
    headline: 'Distance shouldn\'t stand in the way of care.',
    sub: 'Buried shopping & refill chats · Zero health or price context · Guessing across time zones',
    shots: [
      { file: 'kavya_london_morning.jpg', weight: 0.52, motion: 'pan_left_gentle' },
      { file: 'papa_meds_bills_b.jpg', weight: 0.48, motion: 'macro_meds_detail' },
    ],
  },
  {
    id: '03_brand_reveal',
    targetSec: 10.5,
    rate: '+2%',
    voText:
      'Meet FamlyNest. <pause> One calm nest uniting parents, Bengaluru, and abroad — with zero new apps for your parents.',
    kicker: 'ONE CALM BRIDGE HOME',
    headline: 'FamlyNest.',
    tagline: "Your whole family's care, under one nest.",
    pill: 'No app needed for family  ·  You stay in control',
    shots: [
      { file: 'veranda_brand_reveal.jpg', weight: 1.0, motion: 'push_in_left' },
    ],
  },
  {
    id: '04_whatsapp_first',
    targetSec: 11.5,
    rate: '+4%',
    voText:
      'Papa sends a normal WhatsApp voice note for groceries or refills — in English, Hindi, and many regional languages. <pause> In seconds, Arjun sees a clean list.',
    kicker: 'WHATSAPP-FIRST  ·  ZERO APP INSTALL FOR PARENTS',
    headline: 'Speak naturally. Zero new apps to learn.',
    sub: 'Groceries, essentials & refills in English, Hindi & many regional languages',
    shots: [
      // clauseStarts=[0, 7.80] + 0.32s -> Arjun enters right at 8.0s ("In seconds, Arjun sees a clean list")
      { file: 'papa_voice_note.jpg', dur: 8.15, motion: 'push_in_left' },
      { file: 'arjun_bengaluru_balcony.jpg', dur: 3.30, motion: 'pan_right_gentle' },
    ],
  },
  {
    id: '05_medical_context',
    targetSec: 18.0,
    rate: '+4%',
    voText:
      'Here is what makes FamlyNest truly different. <pause> It combines 360-degree online shopping — groceries, fresh produce, and medicines — with your family\'s health profile and smart cost savings. Recommending Khapli atta or almond yogurt, catching a salt clash with Telma 40, and spotting doctor-confirmed generic savings.',
    kicker: '360° HEALTH-SMART SHOPPING  ·  SMART COST SAVINGS',
    headline: '360° shopping guided by health & savings.',
    sub: 'Smart grocery & diet picks · Pantry × Rx safety · Real monthly savings on refills',
    shots: [
      { file: 'arjun_bengaluru_sofa.jpg', weight: 0.58, motion: 'push_in_left' },
      { file: 'arjun_bengaluru_balcony.jpg', weight: 0.42, motion: 'pan_right_gentle' },
    ],
  },
  {
    id: '06_split_and_siblings',
    targetSec: 16.5,
    rate: '+4%',
    voText:
      'Next, it splits the cart across Amazon, Blinkit, Zepto, Tata 1mg, and many more — picking the best live prices with zero markup, saving money every month inside your own accounts. <pause> From abroad, Kavya taps I\'ll handle this — Arjun sees it live, and carts stay private.',
    kicker: 'SMART MULTI-STORE SPLIT  ·  COST SAVINGS  ·  SIBLING SYNC',
    headline: 'Best prices across Amazon, Blinkit, Tata 1mg & more.',
    sub: 'Save money every month · Zero markup · Own store accounts · Effortless sibling sync',
    shots: [
      // clauseStarts=[0, 13.37] + 0.32s -> Kavya enters right at 13.5s ("From abroad, Kavya taps I'll handle this")
      { file: 'papa_voice_note.jpg', dur: 13.70, motion: 'pull_back_soft' },
      { file: 'kavya_london_morning.jpg', dur: 6.50, motion: 'push_in_left' },
    ],
  },
  {
    id: '07_board_and_checker',
    targetSec: 14.5,
    rate: '+4%',
    voText:
      'Pin one Family Care Board link in WhatsApp so everyone sees what is low or arriving today. <pause> Confused by a changed pill strip or pharmacy bill? Snap a photo to check salt, strength, and price jumps.',
    kicker: 'FAMILY CARE BOARD  ·  PILL & BILL CHECKER',
    headline: 'Zero-nagging sync. Strips checked in seconds.',
    sub: 'Groceries & refills on one WhatsApp Care Board · Salt, strength & price-jump check',
    shots: [
      // clauseStarts=[0, 5.87] + 0.32s -> Pill strip enters right at 6.1s ("Confused by a changed pill strip...")
      { file: 'arjun_bengaluru_balcony.jpg', dur: 6.35, motion: 'pan_left_gentle' },
      { file: 'papa_meds_bills_b.jpg', dur: 8.35, motion: 'macro_bill_strip' },
    ],
  },
  {
    id: '08_health_er_qr',
    targetSec: 17.5,
    rate: '+3%',
    voText:
      'One tap builds a Doctor Visit Brief before clinic visits. <pause> And in an emergency, a neighbor, ambulance, or doctor simply scans a free Emergency QR card — or opens offline ER Handover — for blood group, allergies, medicines, and past hospitalizations instantly.',
    kicker: 'FREE EMERGENCY QR FOR HELP  ·  OFFLINE ER  ·  VISIT BRIEF',
    headline: 'One QR scan gives instant life-saving clarity.',
    sub: 'Scannable by neighbors, ambulances & ER doctors · No login · Printable A4 Sheet',
    shots: [
      { file: 'hospital_emergency_entrance.jpg', weight: 0.52, motion: 'push_in_left' },
      { file: 'hospital_emergency_entrance.jpg', weight: 0.48, motion: 'macro_er_door' },
    ],
  },
  {
    id: '09_reunion_finale',
    targetSec: 13.0,
    rate: '+2%',
    voText:
      'Distance should never stand between family and care — technology should give you your unhurried conversations back. <pause> FamlyNest. Your whole family\'s care, under one nest.',
    tagline: "Your whole family's care, under one nest.",
    pill: 'No app needed for family  ·  You stay in control',
    cta: 'Start Your FamlyNest',
    shots: [
      { file: 'veranda_reunion_laugh.jpg', weight: 0.65, motion: 'push_in_center' },
      { file: 'arjun_bengaluru_balcony.jpg', weight: 0.35, motion: 'pull_back_soft' },
    ],
  },
];
