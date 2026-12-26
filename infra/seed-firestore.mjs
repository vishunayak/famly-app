/**
 * Standalone, idempotent Firestore seed script for local Emulator or GCP Firestore.
 *
 * Usage (Local Firestore Emulator):
 *   $env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8089"
 *   node infra/seed-firestore.mjs
 *
 * Optional: pass a custom householdId:
 *   node infra/seed-firestore.mjs my-household-id
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Firestore } = require('@google-cloud/firestore');

const PROJECT_ID = process.env.GCP_PROJECT_ID || 'famly-app-2026';
const HOUSEHOLD_ID = process.argv[2] || process.env.SEED_HOUSEHOLD_ID || 'demo-household';
const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

console.log(
  `Seeding Firestore (${isEmulator ? `EMULATOR ${process.env.FIRESTORE_EMULATOR_HOST}` : `LIVE PROJECT ${PROJECT_ID}`}) -> households/${HOUSEHOLD_ID}`
);

const db = new Firestore({ projectId: PROJECT_ID });
const now = new Date().toISOString();

async function seed() {
  const hhRef = db.collection('households').doc(HOUSEHOLD_ID);

  // 1. Household root doc
  await hhRef.set(
    {
      id: HOUSEHOLD_ID,
      coordinatorUid: HOUSEHOLD_ID,
      coordinatorPhone: '+91 98200 11223',
      displayName: 'Deshmukh Family',
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );

  // 2. Family Members
  const members = [
    {
      id: 'fam_papa',
      householdId: HOUSEHOLD_ID,
      callName: 'Papa',
      fullName: 'Ramesh Deshmukh',
      relationTag: 'Dad',
      phone: '+91 98200 44556',
      age: '68 yrs',
      bloodGroup: 'O+',
      pinCode: '560001',
      conditions: 'Hypertension, Mild Diabetes',
      allergies: 'Penicillin',
      whatsappLinked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fam_amma',
      householdId: HOUSEHOLD_ID,
      callName: 'Amma',
      fullName: 'Sunita Deshmukh',
      relationTag: 'Mom',
      phone: '+91 98201 44120',
      age: '64 yrs',
      bloodGroup: 'B+',
      pinCode: '560001',
      conditions: 'Mild Osteopenia, Vitamin D deficiency',
      allergies: 'None known',
      whatsappLinked: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const m of members) {
    await hhRef.collection('members').doc(m.id).set(m, { merge: true });
  }

  // 3. Care Rules / Preferences
  const rules = [
    { id: 'bp_low_sodium', label: 'BP / Low Sodium', description: 'Prefer low-sodium items and flag high-salt snacks.', active: false },
    { id: 'diabetic_friendly', label: 'Diabetic Friendly', description: 'Swap refined sugar for low-GI or sugar-free options.', active: false },
    { id: 'gluten_free', label: 'Gluten-Free', description: 'Swap regular wheat atta/snacks to gluten-free alternatives.', active: false },
    { id: 'no_curd', label: 'No Curd', description: 'Skip curd/dahi requests or offer dairy-free alternatives.', active: false },
    { id: 'pure_veg', label: 'Pure Veg', description: 'Filter out non-vegetarian recommendations.', active: false },
    { id: 'jain_no_onion_garlic', label: 'Jain (No Onion/Garlic)', description: 'Exclude onion, garlic, and root vegetables.', active: false },
  ];
  for (const r of rules) {
    await hhRef.collection('rules').doc(r.id).set({ ...r, householdId: HOUSEHOLD_ID, createdAt: now }, { merge: true });
  }

  // 4. Medical Records (with v2 active superseding v1)
  const records = [
    {
      id: 'rec_seed_cardio_v2',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      category: 'Prescription',
      title: 'BP & Cardiac Follow-up Rx',
      doctor: 'Dr. S. Kulkarni',
      specialty: 'Cardiology',
      date: '2026-12-10',
      version: 2,
      status: 'active',
      supersedesId: 'rec_seed_cardio_v1',
      overrideNote: 'Follow-up visit: upgraded Telma 20 (evening) to Telma 40 (morning after breakfast) and continued Ecosprin 75.',
      files: [{ id: 'f_c2', name: 'Kulkarni_Cardio_Dec.pdf', pages: 2, type: 'PDF' }],
      extractedMeds: [
        { name: 'Telma 40 Tablet', dosage: '40 mg • 1 tab', timing: 'Morning after breakfast', condition: 'BP / Hypertension', store: 'tata_1mg', change: 'updated', previousDosage: '20 mg • 1 tab (Evening)' },
        { name: 'Ecosprin 75 Tablet', dosage: '75 mg • 1 tab', timing: 'Afternoon after lunch', condition: 'Cardiac care', store: 'tata_1mg', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_seed_cardio_v1',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      category: 'Prescription',
      title: 'Initial BP Consultation Rx',
      doctor: 'Dr. S. Kulkarni',
      specialty: 'Cardiology',
      date: '2026-08-14',
      version: 1,
      status: 'superseded',
      supersededById: 'rec_seed_cardio_v2',
      files: [{ id: 'f_c1', name: 'Kulkarni_Cardio_Aug.pdf', pages: 1, type: 'PDF' }],
      extractedMeds: [
        { name: 'Telma 20 Tablet', dosage: '20 mg • 1 tab', timing: 'Evening', condition: 'BP / Hypertension', store: 'tata_1mg', change: 'stopped' },
        { name: 'Ecosprin 75 Tablet', dosage: '75 mg • 1 tab', timing: 'Afternoon after lunch', condition: 'Cardiac care', store: 'tata_1mg', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_seed_diabetes',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      category: 'Lab Report',
      title: 'HbA1c & Fasting Glucose Panel',
      doctor: 'Dr. Meera Joshi',
      specialty: 'Diabetes',
      date: '2026-11-28',
      version: 1,
      status: 'active',
      overrideNote: 'HbA1c at 7.1% — continue weekly fasting checks.',
      files: [{ id: 'f_d1', name: 'Lab_HbA1c_Nov.pdf', pages: 3, type: 'PDF' }],
      extractedMeds: [
        { name: 'Accu-Chek Active 50 Strips', dosage: '3x / week fasting', timing: 'Before breakfast', condition: 'Diabetes care', store: 'amazon_pharmacy', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_seed_ortho',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_amma',
      category: 'Prescription',
      title: 'Bone Density & Vitamin D Review',
      doctor: 'Dr. Meera Joshi',
      specialty: 'Ortho & Bone',
      date: '2026-11-12',
      version: 1,
      status: 'active',
      files: [{ id: 'f_o1', name: 'Amma_Ortho_Nov.jpg', pages: 1, type: 'Photo' }],
      extractedMeds: [
        { name: 'Shelcal 500mg', dosage: '500 mg + Vit D3', timing: 'Night after dinner', condition: 'Bone & Vitamin D', store: 'amazon_pharmacy', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const rec of records) {
    await hhRef.collection('records').doc(rec.id).set(rec, { merge: true });
  }

  // 5. Smart Cart
  const cartItems = [
    { originalSpoken: 'BP tablets', category: 'Medicine', name: 'Telma 40 Tablet', store: 'tata_1mg', reason: "Matched Papa's active Cardiology prescription.", action: 'add', estimatedPriceInr: 238 },
    { originalSpoken: 'sugar test strips', category: 'Medicine', name: 'Accu-Chek Active 50 Strips', store: 'amazon_pharmacy', reason: 'Lowest price on Amazon · Pharmacy.', action: 'add', estimatedPriceInr: 986 },
    { originalSpoken: 'salt', category: 'Grocery', name: 'Tata Salt Lite (Low Sodium)', store: 'firstclub', reason: 'Lower sodium swap for BP care.', action: 'swap', estimatedPriceInr: 45 },
  ];
  await hhRef.collection('carts').doc('cart_seed_1').set(
    {
      id: 'cart_seed_1',
      householdId: HOUSEHOLD_ID,
      status: 'draft',
      sourceTranscript: 'Send BP tablets, sugar test strips, and low sodium salt',
      items: cartItems,
      storeBuckets: {
        tata_1mg: cartItems.filter((i) => i.store === 'tata_1mg'),
        amazon_pharmacy: cartItems.filter((i) => i.store === 'amazon_pharmacy'),
        firstclub: cartItems.filter((i) => i.store === 'firstclub'),
      },
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );

  // 6. Notifications
  const notifications = [
    { id: 'notif_seed_refill_1', type: 'refill.due_soon', priority: 'high', title: 'Refill due in 4 days: Telma 40', body: "Papa's BP medicine is running low. Add to Cart soon.", targetTab: 'HealthTab', read: false },
    { id: 'notif_seed_voice_1', type: 'whatsapp.voice_received', priority: 'high', title: 'New voice note from Papa (0:14)', body: '“BP wali goli, dahi, normal atta, aur fresh palak mangwa do.”', targetTab: 'CartTab', read: false },
    { id: 'notif_seed_text_1', type: 'whatsapp.text_received', priority: 'normal', title: 'New WhatsApp text from Amma', body: '“Shelcal aur sugar test strips bhej dena, aur ek Ecosprin bhi.”', targetTab: 'CartTab', read: false },
  ];
  for (const n of notifications) {
    await hhRef.collection('notifications').doc(n.id).set({ ...n, householdId: HOUSEHOLD_ID, createdAt: now }, { merge: true });
  }

  // 7. Global System-Onboarded Platforms Registry
  const platforms = [
    { key: 'tata_1mg', displayName: 'Tata 1mg', categories: ['Medicine'], searchMode: 'hybrid', cacheTtlSeconds: 3600, enabled: true },
    { key: 'amazon_pharmacy', displayName: 'Amazon', categories: ['Medicine', 'Grocery'], subPlatforms: ['Pharmacy', 'Fresh', 'Daily'], searchMode: 'direct', cacheTtlSeconds: 900, enabled: true },
    { key: 'firstclub', displayName: 'FirstClub', categories: ['Grocery'], searchMode: 'cached', cacheTtlSeconds: 1800, enabled: true },
    { key: 'blinkit', displayName: 'Blinkit', categories: ['Grocery'], searchMode: 'direct', cacheTtlSeconds: 600, enabled: true },
    { key: 'zepto', displayName: 'Zepto', categories: ['Grocery'], searchMode: 'direct', cacheTtlSeconds: 600, enabled: true },
  ];
  for (const p of platforms) {
    await db.collection('platforms').doc(p.key).set(p, { merge: true });
  }

  console.log('Seed complete:');
  console.log(`  - households/${HOUSEHOLD_ID} (root)`);
  console.log(`  - ${members.length} members`);
  console.log(`  - ${rules.length} rules`);
  console.log(`  - ${records.length} medical records`);
  console.log(`  - 1 smart cart`);
  console.log(`  - ${notifications.length} notifications`);
  console.log(`  - ${platforms.length} global platforms`);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
