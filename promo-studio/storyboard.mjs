/**
 * FamlyNest Official Promotional & Product Intro Film — "700 Kilometres Closer"
 * 9 x 15s moving 1080p cinema scenes (~2:10–2:15 final cut with smooth crossfades)
 * Real live-action actors kept consistent via Nano Banana 3 reference portraits,
 * narrated by a Warm Modern Indian-English Female voice (Gemini 3.8 Flash TTS),
 * scored by a bespoke 48 kHz Lyria 4 instrumental soundtrack.
 */

export const CAST_REFERENCES = [
  {
    key: 'papa',
    file: 'ref_papa.jpg',
    prompt:
      'Editorial 35mm cinema character reference portrait, waist-up, natural warm morning daylight: A dignified, gentle Indian father in his late 60s named Raghavendra, neatly combed silver-grey hair, thin warm tortoiseshell reading glasses, soft trimmed moustache, wearing a crisp off-white cream cotton kurta, warm kind eyes and a peaceful natural expression. Soft-focus sunlit Bengaluru home veranda with potted green plants behind him. Natural authentic skin texture, photorealistic film photography, zero text, zero logos.',
  },
  {
    key: 'amma',
    file: 'ref_amma.jpg',
    prompt:
      'Editorial 35mm cinema character reference portrait, waist-up, natural warm morning daylight: A graceful, affectionate Indian mother in her mid 60s named Meera, soft salt-and-pepper hair tied in a neat low bun with a small sprig of white jasmine, tiny subtle maroon bindi, wearing a soft pastel sage-mint and cream cotton handloom saree, warm genuine smile. Soft-focus sunlit Indian veranda with warm wood and indoor greens behind her. Authentic photorealistic film photography, zero text, zero logos.',
  },
  {
    key: 'arjun',
    file: 'ref_arjun.jpg',
    prompt:
      'Editorial 35mm cinema character reference portrait, waist-up, soft natural apartment daylight: A relatable urban Indian man in his early 30s named Arjun, neat short dark hair, light trimmed beard, wearing a relaxed deep-teal linen casual shirt, warm thoughtful caring eyes. Soft-focus modern Bengaluru apartment interior with sheer curtains and indoor plant behind him. Authentic photorealistic film photography, zero text, zero logos.',
  },
  {
    key: 'kavya',
    file: 'ref_kavya.jpg',
    prompt:
      'Editorial 35mm cinema character reference portrait, waist-up, soft natural apartment daylight: A warm, confident urban Indian woman in her early 30s named Kavya, shoulder-length dark hair, tiny minimal gold stud earrings, wearing a relaxed sky-blue cotton linen blouse, natural reassuring smile. Soft-focus bright modern Mumbai home workspace behind her. Authentic photorealistic film photography, zero text, zero logos.',
  },
];

export const VOICE_DESIGN_SPEC = {
  display_name: 'FamlyNest Storyteller Female IN',
  gender: 'female',
  language_code: 'en-IN',
  fallbackPrebuilt: 'Sulafat',
  promptedInput:
    'A warm, deeply expressive modern Indian-English female brand storyteller in her early 30s, like an acclaimed Google India or Airbnb emotional cinema commercial narrator. Crystal-clear diction, soft warmth and quiet empathy in her tone, natural unhurried conversational rhythm, gentle smile in her voice, never robotic and never salesy.',
};

export const LYRIA_SCORE_PROMPT =
  'A 145-second heartwarming, broadcast-grade modern Indian-acoustic cinema commercial film score in C major at 92 BPM. Strictly instrumental, zero vocals, no singing, no spoken words. Opens from 0:00 to 0:30 with intimate solo felt piano and delicate warm acoustic guitar harmonics. Swells gently at 0:30 into an uplifting, sunlit modern brand soundtrack with warm Rhodes keys, light cello warmth, acoustic plucked strings, and a soft organic shaker pulse from 0:30 to 1:48. Transitions smoothly at 1:48 to 2:04 into a calm, steady, deeply reassuring warm string pad and subtle low pulse. Blooms from 2:04 to 2:25 into an emotional, soaring sunlit acoustic-and-strings resolution ending on a lingering peaceful Cmaj9 piano chord. Clean spacious studio mastering with open mid-range for a female voiceover.';

export const SCENES = [
  {
    id: '01_distance',
    duration: 15,
    refs: ['papa', 'amma', 'arjun'],
    voStyle: 'warm, tender, reflective, gentle intimate cinema pacing',
    voText:
      'Sunday morning. Seven hundred kilometres apart. <short pause> Distance isn\'t really measured in kilometres — it\'s measured in the quiet moments you wish you could handle yourself.',
    overlay: {
      kind: 'chapter_pill',
      kicker: 'SUNDAY MORNING  ·  700 KM APART',
      headline: 'Distance is felt in the little things.',
      sub: 'A nearly-empty medicine strip. A bill tucked beneath a teacup.',
      position: 'bottom-left',
      startSec: 2.0,
      endSec: 13.5,
    },
    videoPrompt:
      '[0-8s] Warm 35mm cinema tracking shot on a sunlit Indian home veranda with terracotta plants and teakwood furniture: the father from the first image sits beside a steaming brass cup of filter coffee, gently turning over a nearly-empty medicine blister strip and tucking a folded electricity bill under his saucer while the mother from the second image waters a potted tulsi plant in soft golden morning sunbeams. [8-15s] Smooth cinematic cut to a bright modern Bengaluru high-rise apartment: the son from the third image stands by a tall sunlit window holding a ceramic coffee mug, looking down thoughtfully at his smartphone with quiet affectionate concern as daylight moves across his face. Realistic natural movement, shallow depth of field, warm golden-and-teal cinematography. Sound design: soft morning birds, gentle clink of ceramic saucer, quiet city breeze. No dialogue, no background music, no text on screen.',
  },
  {
    id: '02_juggle',
    duration: 15,
    refs: ['arjun', 'kavya'],
    voStyle: 'relatable, warm, empathetic, lightly brisk storytelling pace',
    voText:
      'A voice note buried in the family chat. A sister ordering the exact same medicine by mistake. A consumer ID lost in old messages. <short pause> Caring for family shouldn\'t feel this scattered.',
    overlay: {
      kind: 'chapter_pill',
      kicker: 'THE WEEKLY JUGGLE',
      headline: 'Love shouldn\'t get tangled in logistics.',
      sub: 'Scattered chats · Duplicate orders · Forgotten bill IDs',
      position: 'bottom-left',
      startSec: 1.5,
      endSec: 13.5,
    },
    videoPrompt:
      '[0-7s] Smooth cinematic handheld shot of the son from the first image sitting at a modern dining table with a laptop open, scrolling rapidly back through his smartphone with a relatable look of mild stress and concentration as afternoon light filters through sheer blinds. [7-15s] Smooth match-cut to the sister from the second image in a bright Mumbai apartment kitchen holding a pharmacy delivery pouch while glancing down at her phone screen with a sudden wry sigh of realization, shaking her head gently. Natural realistic human gestures, warm natural cinema color grade, crisp 35mm lens look. Sound design: soft phone notification chimes, rustle of paper bag, gentle room tone. No dialogue, no background music, no text on screen.',
  },
  {
    id: '03_meet_famlynest',
    duration: 15,
    refs: ['papa', 'amma'],
    voStyle: 'warm, hopeful, poised, inspiring calm clarity',
    voText:
      'Meet FamlyNest. <short pause> Your whole family\'s care, under one calm nest — built so your parents never have to learn a new app.',
    overlay: {
      kind: 'brand_reveal',
      kicker: 'INTRODUCING',
      tagline: 'Your whole family\'s care, under one nest.',
      sub: 'No app needed for family  ·  You stay in control',
      startSec: 2.2,
      endSec: 13.8,
    },
    videoPrompt:
      '[0-15s] Single continuous breathtaking 35mm cinema push-in shot through a breezy sunlit Indian home veranda framed by lush emerald indoor plants and billowing sheer white curtains: the father from the first image and the mother from the second image sit together over steaming morning chai, sharing a warm unhurried smile as golden sunbeams and soft dust motes drift through the air. Camera glides calmly to compose them softly on the left third, leaving clean sunlit negative space on the right. Radiant warm emerald-and-gold morning atmosphere. Sound design: gentle breeze through leaves, peaceful morning stillness. No dialogue, no background music, no text on screen.',
  },
  {
    id: '04_whatsapp_voice',
    duration: 15,
    refs: ['papa', 'arjun'],
    voStyle: 'warm, conversational, cheerful reassurance with a gentle smile',
    voText:
      'Papa doesn\'t download anything. He simply sends a normal WhatsApp voice note — in Hinglish, Hindi, Kannada, Tamil, Telugu, Marathi, or English. <short pause> In seconds, FamlyNest turns his voice into a clean list on Arjun\'s phone.',
    overlay: {
      kind: 'feature_card',
      kicker: 'WHATSAPP-FIRST  ·  7 INDIAN LANGUAGES',
      headline: 'Zero new apps for parents.',
      bullets: [
        '“Telma 40, 2 kg palak & atta bhej dena…”',
        'English · Hindi · Hinglish · Kannada · Tamil · Telugu · Marathi',
      ],
      position: 'bottom-left',
      startSec: 1.8,
      endSec: 13.8,
    },
    videoPrompt:
      '[0-9s] Intimate warm 35mm cinema shot: the father from the first image sits relaxed in a sunlit cane veranda chair, smiling warmly and comfortably as he lifts his everyday smartphone, holds the bottom screen with his thumb to record a casual voice message, speaking naturally with gentle hand expression — completely effortless and happy. [9-15s] Smooth sunlit cut to the son from the second image in a crisp modern Bengaluru apartment lifting his phone as soft daylight illuminates his relaxed smile of delight while reading a clear organized list. Realistic motion, cinema depth of field. Sound design: gentle morning ambiance, soft button tap. No audible speech or dialogue, no background music, no text on screen.',
  },
  {
    id: '05_smart_cart_safety',
    duration: 15,
    refs: ['arjun', 'papa'],
    voStyle: 'warm, clear, trustworthy, confident modern brand tone',
    voText:
      'Before you pay, FamlyNest checks every item against active prescriptions and allergies — catching unsafe grocery swaps automatically. Compare real prices across Tata 1mg, Amazon, and FirstClub, spot exact-salt generic savings to ask your doctor, and check out in your own apps.',
    overlay: {
      kind: 'feature_card',
      kicker: 'SMART CART  ·  DRUG × PANTRY SAFETY',
      headline: 'Checked against active Rx. Zero markup.',
      bullets: [
        'Flags Salt Lite × Telma 40 interaction + 1-tap safe swap',
        'Tata 1mg · Amazon · FirstClub — your own store accounts',
      ],
      position: 'bottom-left',
      startSec: 1.5,
      endSec: 14.0,
    },
    videoPrompt:
      '[0-8s] Sleek modern lifestyle 35mm cinema shot: over-the-shoulder of the son from the first image relaxing on a sunlit modern sofa, smoothly tapping his smartphone with confident calm, followed by a gentle camera focus pull to fresh vibrant green spinach, oats, and a neat prescription folder on a warm wood table. [8-15s] Warm golden afternoon cut to the father from the second image opening his front teakwood door with a grateful smile to receive a neat brown grocery bag and sealed pharmacy delivery pouch handed over at the doorstep. Natural authentic human movement, warm teal-and-amber color palette. Sound design: gentle footsteps, crisp paper bag rustle. No dialogue, no background music, no text on screen.',
  },
  {
    id: '06_siblings_sync',
    duration: 15,
    refs: ['kavya', 'arjun'],
    voStyle: 'warm, light, harmonious, modern conversational pacing',
    voText:
      'Sharing care with a sibling? One tap shows everyone who\'s handling each request. Every sibling keeps their own private store carts, with one shared monthly care budget and zero awkward money math.',
    overlay: {
      kind: 'feature_card',
      kicker: '1 OWNER + CO-COORDINATORS',
      headline: 'Two siblings. One calm rhythm.',
      bullets: [
        'Kavya taps “I\'ll handle this” — Arjun never double-orders',
        'Isolated private carts · Auto-split monthly budget',
      ],
      position: 'bottom-left',
      startSec: 1.6,
      endSec: 13.8,
    },
    videoPrompt:
      '[0-8s] Bright modern 35mm cinema shot in a sunlit Mumbai home office: the sister from the first image glances at her smartphone, taps the screen once with an effortless confident smile, closes her laptop smoothly, and lifts a ceramic coffee cup with peaceful ease. [8-15s] Smooth match-cut to the brother from the second image stepping onto his leafy Bengaluru balcony, checking his smartphone for a brief moment, breaking into a genuine relieved smile, and tucking the phone neatly into his pocket as he enjoys the breeze. Fluid cinematic camera motion, natural daylight. Sound design: soft laptop close, gentle balcony breeze. No dialogue, no background music, no text on screen.',
  },
  {
    id: '07_bills_bookings',
    duration: 15,
    refs: ['amma', 'arjun'],
    voStyle: 'warm, calm, reassuring, crisp clarity',
    voText:
      'Electricity, broadband, and LPG refills live in their own calm Bills tab. Amma clicks one bill photo on WhatsApp, FamlyNest matches their saved consumer ID automatically — never typed twice — and you pay directly in your own UPI app.',
    overlay: {
      kind: 'feature_card',
      kicker: 'SAVE-ONCE BILLS  ·  ZERO IN-APP PAYMENTS',
      headline: 'Saved IDs. Paid via your own UPI.',
      bullets: [
        'PIN-aware Indian boards · Official LPG WhatsApp refills',
        'Copy Consumer ID in 1 tap — pay in PhonePe, GPay or bank',
      ],
      position: 'bottom-left',
      startSec: 1.6,
      endSec: 13.8,
    },
    videoPrompt:
      '[0-8s] Warm sunlit 35mm cinema shot: the mother from the first image sits happily at a teakwood dining table beside a teacup and small bowl of jasmine, casually holding her smartphone above a folded paper electricity bill to take a single quick photo, smiling effortlessly without any confusion. [8-15s] Smooth cut to the son from the second image sitting calmly in a bright modern café, tapping his smartphone smoothly twice, nodding with quiet satisfaction, and setting his phone face-down beside his espresso. Rich film color grade, smooth micro-movement. Sound design: soft camera shutter click, gentle café murmur. No dialogue, no background music, no text on screen.',
  },
  {
    id: '08_er_handover',
    duration: 15,
    refs: ['arjun'],
    voStyle: 'focused, steady, deeply reassuring, calm quiet strength',
    voText:
      'And on the one night no family ever plans for, you don\'t panic searching through folders. <short pause> One tap opens offline-ready ER Handover Mode — blood group, allergies, active medications, past hospitalizations, and a no-login link ready for the doctor.',
    overlay: {
      kind: 'er_card',
      kicker: 'FamlyNest · ER Handover',
      headline: 'Ready offline when seconds matter.',
      bullets: [
        'Blood B+ · Allergies · Active Meds · Past Hospitalizations',
        'No-login shareable ER link + 1-tap family WhatsApp alert',
      ],
      position: 'bottom-left',
      startSec: 1.8,
      endSec: 14.0,
    },
    videoPrompt:
      '[0-8s] Atmospheric 35mm twilight cinema tracking shot: gentle rain droplets glimmer on glass outside a modern clean Indian hospital entrance bathed in composed deep forest-teal and soft warm amber lights; the son from the first image walks steadily and calmly through automatic sliding doors into a well-lit serene hospital reception. [8-15s] Dignified over-the-shoulder close-up as he calmly turns his smartphone screen toward an attentive Indian emergency physician in a crisp white coat; the doctor reads the screen closely and gives a firm, reassuring nod of clarity. Composed, dignified, zero graphic imagery, rich teal cinema lighting. Sound design: soft rain on glass, quiet automatic glass doors, calm footsteps. No dialogue, no background music, no text on screen.',
  },
  {
    id: '09_reunion_finale',
    duration: 15,
    refs: ['papa', 'amma', 'arjun', 'kavya'],
    voStyle: 'heartfelt, warm, gently uplifting, lingering emotional warmth',
    voText:
      'Because caring for the people who raised you shouldn\'t take over your calls — it should give you your conversations back. <short pause> FamlyNest. Your whole family\'s care, under one nest.',
    overlay: {
      kind: 'finale_card',
      tagline: 'Your whole family\'s care, under one nest.',
      sub: 'No app needed for family  ·  You stay in control',
      cta: 'FamlyNest',
      startSec: 9.2,
      endSec: 15.0,
    },
    videoPrompt:
      '[0-10s] Breathtaking golden-hour 35mm cinema shot on the breezy sunlit veranda: the father from the first image and the mother from the second image sit close together laughing joyfully over steaming evening tea while happily waving at a smartphone propped on the wooden table during a relaxed family video call, warm sunset rim light illuminating green leaves and floating golden air. [10-15s] Smooth slow dreamy camera pull-back into warm glowing golden-emerald soft bokeh sunset light fading gently toward deep serene forest-teal serenity. Rich cinema cinematography, pure emotional warmth. Sound design: gentle evening breeze, warm ambient stillness. No dialogue, no background music, no text on screen.',
  },
];
