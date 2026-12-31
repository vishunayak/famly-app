/**
 * FamlyNest 2:00 Broadcast Commercial v2
 * Exact 8-scene, 120-second narrative focusing on the 3 Core Moats:
 *   1. Contextualizing Cart with Active Medical History & Preferences (Drug x Pantry Guardrail)
 *   2. Smart Split Cart across Tata 1mg / Amazon / FirstClub + Sibling Sync
 *   3. Health Brain (1-Tap Doctor Visit Pack) & Offline-Ready ER Handover Mode
 */

export const V2_SCENES = [
  {
    id: '01_distance',
    targetSec: 15.0,
    voText:
      "Distance isn't measured in kilometres. <pause> It's measured in the quiet moments you wish you could handle yourself — a nearly-empty medicine strip on Papa's table, and a family chat full of things you don't want to miss.",
    kicker: 'SUNDAY MORNING  ·  700 KM APART',
    headline: "Distance isn't measured in kilometres.",
    sub: "A nearly-empty medicine strip on Papa's table. A family chat full of care.",
  },
  {
    id: '02_brand_reveal',
    targetSec: 12.0,
    voText:
      "Meet FamlyNest. <pause> Your whole family's care, under one calm nest — built so your parents never have to learn a new app.",
    kicker: 'INTRODUCING',
    headline: 'FamlyNest.',
    tagline: "Your whole family's care, under one nest.",
    pill: 'No app needed for family  ·  You stay in control',
  },
  {
    id: '03_whatsapp_magic',
    targetSec: 15.0,
    voText:
      "Papa doesn't install anything. He simply sends a WhatsApp voice note in the language he speaks every day. <pause> In seconds, FamlyNest turns his voice into a clean, structured list on Arjun's phone.",
    kicker: 'WHATSAPP-FIRST  ·  ZERO APP INSTALL FOR PARENTS',
    headline: 'Just a normal WhatsApp voice note.',
    sub: 'English · Hindi · Hinglish · Kannada · Tamil · Telugu · Marathi',
  },
  {
    id: '04_medical_guardrail',
    targetSec: 20.0,
    voText:
      "Here's what makes FamlyNest different. <pause> Before you ever buy, it contextualizes every single cart item against your parents' active prescriptions, allergies, and diet preferences — catching unsafe drug-and-pantry clashes automatically, and suggesting doctor-safe swaps in one tap.",
    kicker: "CHECKED AGAINST PAPA'S ACTIVE RX & PREFERENCES",
    headline: 'Drug × Pantry safety before you buy.',
    sub: 'Active Rx · Allergies · Low-Sodium & Diabetic Guardrails',
  },
  {
    id: '05_smart_split_sync',
    targetSec: 18.5,
    voText:
      "Next, FamlyNest splits the cart smartly across Tata 1mg, Amazon, and FirstClub — comparing real prices, flagging exact-salt generic savings you can confirm with your doctor, and checking out directly inside your own store accounts with zero markup. <pause> And with sibling sync, nobody ever places the same order twice.",
    kicker: 'SMART SPLIT · ZERO MARKUP · SIBLING SYNC',
    headline: 'Best prices. Your own store accounts.',
    sub: 'Tata 1mg · Amazon · FirstClub  ·  Kavya is handling · Zero duplicates',
  },
  {
    id: '06_health_brain',
    targetSec: 13.5,
    voText:
      'Prescriptions, lab reports, and symptoms from WhatsApp stay organized by family member — bundled into a one-tap Doctor Visit Pack whenever an appointment comes up.',
    kicker: 'HEALTH BRAIN  ·  1-TAP DOCTOR VISIT PACK',
    headline: 'Every Rx & symptom ready for the clinic.',
    sub: 'Organized by family member  ·  Plus monthly bills via your own UPI',
  },
  {
    id: '07_er_handover',
    targetSec: 16.5,
    voText:
      "And on the one night no family ever plans for, you don't panic searching through folders. <pause> One tap opens offline-ready ER Handover Mode — blood group, allergies, active medications, past hospitalizations, and a no-login link ready to hand straight to the doctor.",
    kicker: 'FamlyNest · ER Handover',
    headline: 'Ready offline when seconds matter.',
    sub: 'Blood B+ · Allergies · Active Meds · Past Hospitalizations · No-Login ER Link',
  },
  {
    id: '08_finale',
    targetSec: 14.5,
    voText:
      "Because caring for the people who raised you shouldn't take over your calls — it should give you your conversations back. <pause> FamlyNest. Your whole family's care, under one nest.",
    tagline: "Your whole family's care, under one nest.",
    pill: 'No app needed for family  ·  You stay in control',
    cta: 'Start Your FamlyNest',
  },
];
