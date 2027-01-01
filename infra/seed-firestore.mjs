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

const PROJECT_ID = process.env.GCP_PROJECT_ID || 'care-app-2026';
const WEB_ORIGIN = (process.env.APP_WEB_ORIGIN || 'https://care-app.example').replace(/\/+$/, '');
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
  // 2. Family Members (Papa, Amma, Arjun, Kavya)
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
      pinCode: '576107',
      conditions: 'Hypertension (BP), Mild Diabetes (HbA1c 7.1%), Renal Watch (eGFR 54)',
      allergies: 'Penicillin, Avoid NSAIDs',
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
      pinCode: '576107',
      conditions: 'Hypothyroidism (TSH), Mild Osteopenia, Low Iron (Ferritin 16 ng/mL)',
      allergies: 'Sulfa drugs',
      whatsappLinked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fam_arjun',
      householdId: HOUSEHOLD_ID,
      callName: 'Arjun',
      fullName: 'Arjun Deshmukh',
      relationTag: 'Sibling',
      phone: '+91 98200 11223',
      age: '36 yrs',
      bloodGroup: 'O+',
      pinCode: '560066',
      conditions: 'Seasonal Allergic Rhinitis, Borderline LDL (132 mg/dL)',
      allergies: 'None known',
      whatsappLinked: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fam_kavya',
      householdId: HOUSEHOLD_ID,
      callName: 'Kavya',
      fullName: 'Kavya Deshmukh',
      relationTag: 'Sibling',
      phone: '+91 98450 77889',
      age: '32 yrs',
      bloodGroup: 'B+',
      pinCode: '560066',
      conditions: 'Low Iron (Ferritin 18 ng/mL), Occasional Migraine',
      allergies: 'Peanuts',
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
    { id: 'bp_low_sodium', label: 'BP / Low Sodium', description: 'Prefer low-sodium items and flag high-salt snacks.', active: true },
    { id: 'diabetic_friendly', label: 'Diabetic Friendly', description: 'Swap refined sugar for low-GI or sugar-free options.', active: true },
    { id: 'gluten_free', label: 'Gluten-Free', description: 'Swap regular wheat atta/snacks to gluten-free alternatives.', active: false },
    { id: 'no_curd', label: 'No Curd', description: 'Skip curd/dahi requests or offer dairy-free alternatives.', active: false },
    { id: 'pure_veg', label: 'Pure Veg', description: 'Filter out non-vegetarian recommendations.', active: false },
    { id: 'jain_no_onion_garlic', label: 'Jain (No Onion/Garlic)', description: 'Exclude onion, garlic, and root vegetables.', active: false },
  ];
  for (const r of rules) {
    await hhRef.collection('rules').doc(r.id).set({ ...r, householdId: HOUSEHOLD_ID, createdAt: now }, { merge: true });
  }

  // 4. Medical Records (Prescriptions, Lab Reports, Discharge Summaries, Hospital Visits for all 4 members)
  const records = [
    // --- PAPA ---
    {
      id: 'rec_seed_cardio_v2',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      category: 'Prescription',
      title: 'BP, Cardiac & Lipid Follow-up Rx',
      doctor: 'Dr. S. Kulkarni',
      specialty: 'Cardiology',
      date: '2026-12-10',
      version: 2,
      status: 'active',
      supersedesId: 'rec_seed_cardio_v1',
      overrideNote: 'Follow-up visit: upgraded Telma 20 (evening) to Telma 40 (morning after breakfast), continued Ecosprin 75 and Atorva 10.',
      files: [
        { id: 'f_c2', name: 'Papa_Cardio_Rx_Dec26.pdf', pages: 2, type: 'PDF' },
        { id: 'f_c2_ecg', name: 'Papa_ECG_Dec26.jpg', pages: 1, type: 'Photo' },
      ],
      extractedMeds: [
        { name: 'Telma 40 Tablet', dosage: '40 mg • 1 tab', timing: 'Morning after breakfast', condition: 'BP / Hypertension', store: 'tata_1mg', change: 'updated', previousDosage: '20 mg • 1 tab (Evening)' },
        { name: 'Ecosprin 75 Tablet', dosage: '75 mg • 1 tab', timing: 'Afternoon after lunch', condition: 'Cardiac care', store: 'tata_1mg', change: 'kept' },
        { name: 'Atorva 10mg Tablet', dosage: '10 mg • 1 tab', timing: 'Night after dinner', condition: 'Cholesterol / Lipid', store: 'tata_1mg', change: 'kept' },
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
      files: [{ id: 'f_c1', name: 'Papa_Cardio_Aug26.pdf', pages: 1, type: 'PDF' }],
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
      title: 'HbA1c, Renal & Potassium Panel (eGFR 54, K+ 5.2)',
      doctor: 'SRL Diagnostics · Dr. Meera Joshi',
      specialty: 'Diabetes',
      date: '2026-11-28',
      version: 1,
      status: 'active',
      overrideNote: 'HbA1c 7.1%, eGFR 54 mL/min, Serum K+ 5.2 mEq/L, LDL 118 mg/dL — check potassium & sugar labels with doctor.',
      files: [{ id: 'f_d1', name: 'Papa_HbA1c_Renal_Nov26.pdf', pages: 3, type: 'PDF' }],
      extractedMeds: [
        { name: 'Glycomet-GP 1 Tablet', dosage: '1mg/500mg • 1 tab', timing: 'Before breakfast', condition: 'Diabetes care', store: 'tata_1mg', change: 'kept' },
        { name: 'Accu-Chek Active 50 Strips', dosage: '3x / week fasting', timing: 'Before breakfast', condition: 'Diabetes care', store: 'amazon_pharmacy', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_papa_discharge_2025',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      category: 'Discharge Summary',
      title: 'Manipal Hospital Discharge Summary — BP Stabilization',
      doctor: 'Dr. S. Kulkarni',
      specialty: 'Cardiology',
      date: '2025-10-18',
      version: 1,
      status: 'active',
      overrideNote: '2-day observation after BP spike (176/104) following OTC cold decongestant. Discharged stable on Telma 40 morning; avoid OTC NSAIDs and decongestant cold strips; log morning dizziness.',
      files: [{ id: 'f_p_dis', name: 'Manipal_Discharge_Papa_Oct25.pdf', pages: 4, type: 'PDF' }],
      extractedMeds: [],
      createdAt: now,
      updatedAt: now,
    },

    // --- AMMA ---
    {
      id: 'rec_seed_ortho',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_amma',
      category: 'Prescription',
      title: 'Thyroid, Bone Health & Iron Care Rx',
      doctor: 'Dr. Meera Joshi',
      specialty: 'Ortho & Bone',
      date: '2026-11-12',
      version: 1,
      status: 'active',
      overrideNote: 'Take Thyronorm 50mcg empty stomach morning; keep Shelcal 500 & antacids 4+ hrs apart; keep Autrin iron 2 hrs apart from milk/tea.',
      files: [{ id: 'f_o1', name: 'Amma_Endo_Ortho_Nov26.jpg', pages: 1, type: 'Photo' }],
      extractedMeds: [
        { name: 'Thyronorm 50mcg Tablet', dosage: '50 mcg • 1 tab', timing: 'Early morning empty stomach', condition: 'Thyroid (TSH)', store: 'amazon_pharmacy', change: 'kept' },
        { name: 'Shelcal 500mg', dosage: '500 mg + Vit D3', timing: 'Night after dinner', condition: 'Bone & Vitamin D', store: 'amazon_pharmacy', change: 'kept' },
        { name: 'Autrin Iron Capsule', dosage: '1 cap', timing: 'After lunch (2 hrs from dairy)', condition: 'Low Iron / Ferritin', store: 'tata_1mg', change: 'new' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_amma_labs_2026',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_amma',
      category: 'Lab Report',
      title: 'Thyroid (TSH 4.9), Ferritin & Vitamin D Panel',
      doctor: 'Metropolis Diagnostics',
      specialty: 'General / Viral',
      date: '2026-11-28',
      version: 1,
      status: 'active',
      overrideNote: 'TSH 4.9 mIU/L, Serum Ferritin 16 ng/mL (Low Iron), Vitamin D 19 ng/mL — pair iron-rich greens with Vitamin C foods.',
      files: [{ id: 'f_a_lab', name: 'Amma_TSH_Ferritin_Nov26.pdf', pages: 3, type: 'PDF' }],
      extractedMeds: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_amma_discharge_2025',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_amma',
      category: 'Discharge Summary',
      title: 'KMC Hospital Discharge Summary — Right Knee Arthroscopy',
      doctor: 'Dr. Rajesh Pai',
      specialty: 'Ortho & Bone',
      date: '2025-07-09',
      version: 1,
      status: 'active',
      overrideNote: 'Day-care arthroscopy completed smoothly. Continue Shelcal 500 + Vitamin D3 and home knee physiotherapy; Sulfa antibiotic allergy noted.',
      files: [{ id: 'f_a_dis', name: 'KMC_Discharge_Amma_Jul25.pdf', pages: 3, type: 'PDF' }],
      extractedMeds: [],
      createdAt: now,
      updatedAt: now,
    },

    // --- ARJUN ---
    {
      id: 'rec_arjun_ent_rx',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_arjun',
      category: 'Prescription',
      title: 'Seasonal Allergy & B-Vitamin Wellness Rx',
      doctor: 'Dr. N. Rao (Bengaluru)',
      specialty: 'General / Viral',
      date: '2026-11-05',
      version: 1,
      status: 'active',
      overrideNote: 'Take Montair LC only during seasonal pollen flares; no BP or NSAID restriction.',
      files: [{ id: 'f_ar_rx', name: 'Arjun_ENT_Nov26.pdf', pages: 1, type: 'PDF' }],
      extractedMeds: [
        { name: 'Montair LC Tablet', dosage: '10mg/5mg • 1 tab', timing: 'Night (SOS allergy)', condition: 'Seasonal Rhinitis', store: 'tata_1mg', change: 'kept' },
        { name: 'Neurobion Forte Tablet', dosage: '1 tab', timing: 'After breakfast', condition: 'Vitamin B12 support', store: 'amazon_pharmacy', change: 'new' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_arjun_annual_lab',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_arjun',
      category: 'Lab Report',
      title: 'Annual Executive Lipid & Vitamin B12 Check',
      doctor: '1mg Diagnostics',
      specialty: 'Cardiology',
      date: '2026-10-22',
      version: 1,
      status: 'active',
      overrideNote: 'Borderline LDL 132 mg/dL, HbA1c 5.3% normal, Vitamin B12 245 pg/mL — focus on high-fiber oats and regular running.',
      files: [{ id: 'f_ar_lab', name: 'Arjun_Annual_Labs_Oct26.pdf', pages: 4, type: 'PDF' }],
      extractedMeds: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_arjun_ortho_visit',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_arjun',
      category: 'Hospital Visit',
      title: 'Sports Ortho Review — Runner\'s Knee',
      doctor: 'Dr. Vikram Hegde (Manipal Bengaluru)',
      specialty: 'Ortho & Bone',
      date: '2026-06-14',
      version: 1,
      status: 'active',
      overrideNote: 'Mild patellar tendon strain after 10K run. Advised quad strengthening and rest; cleared to resume training.',
      files: [{ id: 'f_ar_vis', name: 'Arjun_SportsOrtho_Jun26.jpg', pages: 1, type: 'Photo' }],
      extractedMeds: [],
      createdAt: now,
      updatedAt: now,
    },

    // --- KAVYA ---
    {
      id: 'rec_kavya_rx',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_kavya',
      category: 'Prescription',
      title: 'Iron Support & Migraine Care Rx',
      doctor: 'Dr. Priya Nair',
      specialty: 'Neuro / Eye',
      date: '2026-12-01',
      version: 1,
      status: 'active',
      overrideNote: 'Take Orofer XT after lunch (2 hrs away from coffee/milk). Dolo 650 SOS for migraine headaches.',
      files: [{ id: 'f_ka_rx', name: 'Kavya_Wellness_Dec26.pdf', pages: 1, type: 'PDF' }],
      extractedMeds: [
        { name: 'Orofer XT Iron Tablet', dosage: '1 tab', timing: 'After lunch', condition: 'Low Iron / Ferritin', store: 'tata_1mg', change: 'new' },
        { name: 'Dolo 650 Tablet', dosage: '650 mg • SOS', timing: 'SOS headache/fever', condition: 'Migraine / SOS', store: 'tata_1mg', change: 'kept' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_kavya_cbc_lab',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_kavya',
      category: 'Lab Report',
      title: 'CBC & Serum Ferritin Wellness Report',
      doctor: 'Apollo Diagnostics',
      specialty: 'General / Viral',
      date: '2026-11-20',
      version: 1,
      status: 'active',
      overrideNote: 'Hemoglobin 11.1 g/dL, Ferritin 18 ng/mL (Low Iron) — include iron-rich greens & citrus pairing.',
      files: [{ id: 'f_ka_lab', name: 'Kavya_CBC_Ferritin_Nov26.pdf', pages: 2, type: 'PDF' }],
      extractedMeds: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rec_kavya_er_discharge',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_kavya',
      category: 'Discharge Summary',
      title: 'Apollo ER Observation Discharge — Nut Allergy Urticaria',
      doctor: 'Apollo Emergency Desk',
      specialty: 'General / Viral',
      date: '2024-09-11',
      version: 1,
      status: 'active',
      overrideNote: 'Mild hives after peanut-based snack; resolved after 4-hour antihistamine observation. Strict peanut avoidance recorded.',
      files: [{ id: 'f_ka_dis', name: 'Apollo_ER_Kavya_Sep24.pdf', pages: 2, type: 'PDF' }],
      extractedMeds: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const rec of records) {
    await hhRef.collection('records').doc(rec.id).set(rec, { merge: true });
  }

  // 5. Smart Cart
  const cartItems = [
    { originalSpoken: 'BP tablets', category: 'Medicine', name: 'Telma 40 Tablet', store: 'tata_1mg', reason: "Matched Papa's active Cardiology prescription.", action: 'add', estimatedPriceInr: 476 },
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
    { id: 'tata_1mg', key: 'tata_1mg', displayName: 'Tata 1mg', categories: ['Medicine'], searchMode: 'hybrid', cacheTtlSeconds: 3600, supportsPrescriptionUpload: true, supportsAutoCartLink: true, enabled: true },
    { id: 'amazon_pharmacy', key: 'amazon_pharmacy', displayName: 'Amazon', categories: ['Medicine', 'Grocery'], subPlatforms: ['Pharmacy', 'Fresh', 'Daily'], searchMode: 'direct', cacheTtlSeconds: 900, supportsPrescriptionUpload: true, supportsAutoCartLink: true, enabled: true },
    { id: 'firstclub', key: 'firstclub', displayName: 'FirstClub', categories: ['Grocery'], searchMode: 'cached', cacheTtlSeconds: 1800, supportsPrescriptionUpload: false, supportsAutoCartLink: true, enabled: true },
    { id: 'blinkit', key: 'blinkit', displayName: 'Blinkit', categories: ['Grocery'], searchMode: 'direct', cacheTtlSeconds: 600, supportsPrescriptionUpload: false, supportsAutoCartLink: true, enabled: true },
    { id: 'flipkart', key: 'flipkart', displayName: 'Flipkart', categories: ['Grocery'], searchMode: 'direct', cacheTtlSeconds: 600, supportsPrescriptionUpload: false, supportsAutoCartLink: true, enabled: true },
    { id: 'zepto', key: 'zepto', displayName: 'Zepto', categories: ['Grocery'], searchMode: 'direct', cacheTtlSeconds: 600, supportsPrescriptionUpload: false, supportsAutoCartLink: true, enabled: true },
  ];
  for (const p of platforms) {
    await db.collection('platforms').doc(p.key).set(p, { merge: true });
  }

  // 7b. Catalog Products & Multi-Store Offers
  const catalogProducts = [
    { id: 'p_telma_1mg', platform: 'tata_1mg', name: 'Telma 40 Tablet (Strip of 30)', category: 'Medicine', priceInr: 476, mrpInr: 530, inStock: true, source: 'cache' },
    { id: 'p_telma_amz', platform: 'amazon_pharmacy', name: 'Telma 40 Tablet (Strip of 30)', category: 'Medicine', priceInr: 468, mrpInr: 530, inStock: true, source: 'direct' },
    { id: 'p_accu_amz', platform: 'amazon_pharmacy', name: 'Accu-Chek Active 50 Strips', category: 'Medicine', priceInr: 986, mrpInr: 1115, inStock: true, source: 'direct' },
    { id: 'p_accu_1mg', platform: 'tata_1mg', name: 'Accu-Chek Active 50 Strips', category: 'Medicine', priceInr: 1028, mrpInr: 1115, inStock: true, source: 'cache' },
    { id: 'p_salt_fc', platform: 'firstclub', name: 'Tata Salt Lite (Low Sodium, 1kg)', category: 'Grocery', priceInr: 45, mrpInr: 52, inStock: true, source: 'cache' },
    { id: 'p_milk_fc', platform: 'firstclub', name: 'Double Toned Low-Fat Milk (1L)', category: 'Grocery', priceInr: 68, mrpInr: 72, inStock: true, source: 'cache' },
    { id: 'p_spinach_fc', platform: 'firstclub', name: 'Fresh Spinach & Flaxseeds Combo', category: 'Grocery', priceInr: 145, mrpInr: 185, inStock: true, source: 'cache' },
  ];
  for (const prod of catalogProducts) {
    await db.collection('catalog_products').doc(prod.id).set(prod, { merge: true });
  }

  const catalogOffers = [
    { id: 'off_telma_1mg', platform: 'tata_1mg', productName: 'Telma 40 Tablet', priceInr: 476, mrpInr: 530, savingsInr: 54, inStock: true, deliveryEta: 'Same day' },
    { id: 'off_telma_amz', platform: 'amazon_pharmacy', productName: 'Telma 40 Tablet', priceInr: 468, mrpInr: 530, savingsInr: 62, inStock: true, deliveryEta: 'Next day' },
    { id: 'off_accu_amz', platform: 'amazon_pharmacy', productName: 'Accu-Chek Active 50 Strips', priceInr: 986, mrpInr: 1115, savingsInr: 129, inStock: true, deliveryEta: 'Next day' },
    { id: 'off_accu_1mg', platform: 'tata_1mg', productName: 'Accu-Chek Active 50 Strips', priceInr: 1028, mrpInr: 1115, savingsInr: 87, inStock: true, deliveryEta: 'Same day' },
    { id: 'off_salt_fc', platform: 'firstclub', productName: 'Tata Salt Lite (Low Sodium)', priceInr: 45, mrpInr: 52, savingsInr: 7, inStock: true, deliveryEta: '2 hrs' },
  ];
  for (const off of catalogOffers) {
    await db.collection('catalog_offers').doc(off.id).set(off, { merge: true });
  }

  // 7c. Default Care Preferences (Recommendation Service)
  const defaultPrefs = [
    { id: 'bp_low_sodium', key: 'bp_low_sodium', label: 'BP / Low Sodium', description: 'Prefer low-sodium items and flag high-salt snacks.' },
    { id: 'diabetic_friendly', key: 'diabetic_friendly', label: 'Diabetic Friendly', description: 'Swap refined sugar for low-GI or sugar-free picks.' },
    { id: 'gluten_free', key: 'gluten_free', label: 'Gluten-Free', description: 'Swap regular wheat atta/snacks to gluten-free alternatives.' },
    { id: 'no_curd', key: 'no_curd', label: 'No Curd', description: 'Skip curd/dahi requests or offer dairy-free alternatives.' },
    { id: 'pure_veg', key: 'pure_veg', label: 'Pure Veg', description: 'Filter out non-vegetarian recommendations.' },
    { id: 'jain_no_onion_garlic', key: 'jain_no_onion_garlic', label: 'Jain (No Onion/Garlic)', description: 'Exclude onion, garlic, and root vegetables.' },
    { id: 'lactose_free', key: 'lactose_free', label: 'Lactose-Free', description: 'Prefer lactose-free or plant-based dairy alternatives.' },
    { id: 'zero_added_sugar', key: 'zero_added_sugar', label: 'No Added Sugar', description: 'Flag and swap products containing added refined sugar.' },
    { id: 'fresh_firstclub', key: 'fresh_firstclub', label: 'Fresh → FirstClub', description: 'Route fresh greens, veggies & dairy to FirstClub.' },
  ];
  for (const dp of defaultPrefs) {
    await db.collection('default_preferences').doc(dp.id).set(dp, { merge: true });
  }

  // 7d. Voice Notes & Requests (AI Cart Service — rich scenarios testing CareGraph 360 across all 4 members)
  const voiceNotes = [
    {
      id: 'vn-1',
      householdId: HOUSEHOLD_ID,
      sender: 'Papa',
      messageType: 'voice',
      duration: '0:16',
      receivedAt: '10 mins ago',
      transcript: 'Telma 40, Coldact for cold, Tata Salt Lite, aur nariyal pani mangwa do.',
      parsed: false,
      intent: 'cart',
      items: [
        { id: 'vni-1-bp', spokenPhrase: 'Telma 40', category: 'Medicine', baseName: 'Telma 40 Tablet', packLabel: 'Strip of 30', defaultStore: 'tata_1mg', basePrice: 476, baseMrp: 530, whySuggested: "Matched Papa's active Cardiology Rx" },
        { id: 'vni-1-cold', spokenPhrase: 'Coldact', category: 'Medicine', baseName: 'Coldact Cold & Flu Capsule', packLabel: 'Strip of 10', defaultStore: 'tata_1mg', basePrice: 42, baseMrp: 48, whySuggested: 'Flagged by CareGraph 360 (decongestant vs BP)' },
        { id: 'vni-1-salt', spokenPhrase: 'Tata Salt Lite', category: 'Grocery', baseName: 'Tata Salt Lite (Low Sodium)', packLabel: '1 kg Pack', defaultStore: 'firstclub', basePrice: 45, baseMrp: 52, whySuggested: 'Potassium check vs Telma 40 / Renal lab' },
        { id: 'vni-1-coco', spokenPhrase: 'nariyal pani', category: 'Grocery', baseName: 'Tender Coconut Water (Nariyal Pani)', packLabel: '200 ml', defaultStore: 'firstclub', basePrice: 55, baseMrp: 65, whySuggested: 'Potassium info check vs lab report' },
      ],
    },
    {
      id: 'vn-2',
      householdId: HOUSEHOLD_ID,
      sender: 'Amma',
      messageType: 'text',
      duration: 'Text',
      receivedAt: '25 mins ago',
      transcript: 'Thyronorm 50, Digene acidity tablet, Shelcal, aur 500g palak bhej dena.',
      parsed: false,
      intent: 'cart',
      items: [
        { id: 'vni-2-thy', spokenPhrase: 'Thyronorm 50', category: 'Medicine', baseName: 'Thyronorm 50mcg Tablet', packLabel: 'Bottle of 120', defaultStore: 'amazon_pharmacy', basePrice: 118, baseMrp: 135, whySuggested: "Matched Amma's Thyroid Rx" },
        { id: 'vni-2-dig', spokenPhrase: 'Digene', category: 'Medicine', baseName: 'Digene Antacid Tablet', packLabel: 'Strip of 15', defaultStore: 'tata_1mg', basePrice: 28, baseMrp: 32, whySuggested: 'CareGraph 360 timing tip: 4 hrs from Thyronorm' },
        { id: 'vni-2-shelcal', spokenPhrase: 'Shelcal', category: 'Medicine', baseName: 'Shelcal 500mg', packLabel: 'Strip of 15', defaultStore: 'amazon_pharmacy', basePrice: 132, baseMrp: 155, whySuggested: "Matched Amma's Bone & Vit D Rx" },
        { id: 'vni-2-palak', spokenPhrase: '500g palak', category: 'Grocery', baseName: 'Fresh Spinach (Palak)', packLabel: '500 g', defaultStore: 'firstclub', basePrice: 45, baseMrp: 55, whySuggested: 'Matches Low Iron / Ferritin lab note' },
      ],
    },
    {
      id: 'vn-3',
      householdId: HOUSEHOLD_ID,
      sender: 'Arjun',
      messageType: 'text',
      duration: 'Text',
      receivedAt: '1 hr ago',
      transcript: 'Combiflam, rolled oats, and fresh milk for Bengaluru flat.',
      parsed: false,
      intent: 'cart',
      items: [
        { id: 'vni-3-comb', spokenPhrase: 'Combiflam', category: 'Medicine', baseName: 'Combiflam Tablet', packLabel: 'Strip of 20', defaultStore: 'tata_1mg', basePrice: 46, baseMrp: 52, whySuggested: 'Personal item for Arjun (isolated from Papa NSAID rule)' },
        { id: 'vni-3-oats', spokenPhrase: 'rolled oats', category: 'Grocery', baseName: 'Rolled Oats', packLabel: '500 g', defaultStore: 'firstclub', basePrice: 145, baseMrp: 175, whySuggested: 'High-fiber pick aligned with lipid report' },
        { id: 'vni-3-milk', spokenPhrase: 'fresh milk', category: 'Grocery', baseName: 'Amul Taaza Toned Milk', packLabel: '1 L', defaultStore: 'firstclub', basePrice: 64, baseMrp: 72, whySuggested: 'Daily staple' },
      ],
    },
    {
      id: 'vn-4',
      householdId: HOUSEHOLD_ID,
      sender: 'Kavya',
      messageType: 'voice',
      duration: '0:11',
      receivedAt: 'Yesterday',
      transcript: 'Orofer XT iron strips, roasted peanuts snack, and fresh pomegranate.',
      parsed: true,
      intent: 'cart',
      items: [
        { id: 'vni-4-oro', spokenPhrase: 'Orofer XT', category: 'Medicine', baseName: 'Orofer XT Iron Tablet', packLabel: 'Strip of 10', defaultStore: 'tata_1mg', basePrice: 162, baseMrp: 185, whySuggested: "Matched Kavya's Iron Rx" },
        { id: 'vni-4-pnut', spokenPhrase: 'peanuts', category: 'Grocery', baseName: 'Roasted Peanuts Pack', packLabel: '200 g', defaultStore: 'firstclub', basePrice: 75, baseMrp: 90, whySuggested: 'Rank #1 Allergy flag for Kavya (Peanuts)' },
        { id: 'vni-4-pom', spokenPhrase: 'pomegranate', category: 'Grocery', baseName: 'Fresh Pomegranate (Anar)', packLabel: '500 g', defaultStore: 'firstclub', basePrice: 120, baseMrp: 140, whySuggested: 'Iron-rich fruit matching Ferritin note' },
      ],
    },
  ];
  for (const vn of voiceNotes) {
    await hhRef.collection('voice_notes').doc(vn.id).set(vn, { merge: true });
  }

  // 7e. Order History (AI Cart Service)
  const orders = [
    { id: 'ord-dec-1', householdId: HOUSEHOLD_ID, title: 'Monthly BP Refill & Essentials', stores: ['Tata 1mg', 'FirstClub'], total: 1240, saved: 420, itemCount: 5, date: '18 Dec', monthKey: 'Dec', createdAt: '2026-12-18T10:00:00.000Z' },
    { id: 'ord-dec-2', householdId: HOUSEHOLD_ID, title: 'Diabetes Strips & Pantry', stores: ['Amazon · Pharmacy', 'FirstClub'], total: 1890, saved: 560, itemCount: 4, date: '04 Dec', monthKey: 'Dec', createdAt: '2026-12-04T10:00:00.000Z' },
    { id: 'ord-nov-1', householdId: HOUSEHOLD_ID, title: 'Amma & Papa Monthly Care Pack', stores: ['Tata 1mg', 'Amazon · Pharmacy'], total: 2310, saved: 740, itemCount: 6, date: '15 Nov', monthKey: 'Nov', createdAt: '2026-11-15T10:00:00.000Z' },
  ];
  for (const ord of orders) {
    await hhRef.collection('orders').doc(ord.id).set(ord, { merge: true });
  }

  // 8. Generic Same-Salt Alternatives (Comparison Service)
  const genericAlternatives = [
    {
      id: 'gen_telma40',
      brandedName: 'Telma 40 Tablet',
      brandedStore: 'tata_1mg',
      saltComposition: 'Telmisartan 40mg',
      genericName: 'Telmisartan 40mg Generic (Monthly 60 tabs)',
      genericManufacturer: 'Zeelab / Jan Aushadhi',
      brandedPriceInr: 476,
      genericPriceInr: 136,
      savingsInr: 340,
      packLabel: 'Monthly Pack (60 tabs)',
      inStock: true,
      requiresDoctorConfirm: true,
    },
    {
      id: 'gen_ecosprin75',
      brandedName: 'Ecosprin 75 Tablet',
      brandedStore: 'tata_1mg',
      saltComposition: 'Aspirin 75mg (Gastro-resistant)',
      genericName: 'Aspirin 75mg EC Generic',
      genericManufacturer: 'Jan Aushadhi',
      brandedPriceInr: 36,
      genericPriceInr: 14,
      savingsInr: 22,
      packLabel: 'Pack of 4 strips (56 tabs)',
      inStock: true,
      requiresDoctorConfirm: true,
    },
    {
      id: 'gen_shelcal500',
      brandedName: 'Shelcal 500mg',
      brandedStore: 'amazon_pharmacy',
      saltComposition: 'Calcium 500mg + Vitamin D3 250 IU',
      genericName: 'Calcium + Vit D3 Generic',
      genericManufacturer: 'Cipla / Generic',
      brandedPriceInr: 264,
      genericPriceInr: 118,
      savingsInr: 146,
      packLabel: 'Pack of 2 strips (30 tabs)',
      inStock: true,
      requiresDoctorConfirm: true,
    },
    {
      id: 'gen_atorva10',
      brandedName: 'Atorva 10mg Tablet',
      brandedStore: 'tata_1mg',
      saltComposition: 'Atorvastatin 10mg',
      genericName: 'Zeelab Atorvastatin 10mg',
      genericManufacturer: 'Zeelab / Jan Aushadhi',
      brandedPriceInr: 112,
      genericPriceInr: 34,
      savingsInr: 78,
      packLabel: 'Strip of 15',
      inStock: true,
      requiresDoctorConfirm: true,
    },
    {
      id: 'gen_glycomet_gp1',
      brandedName: 'Glycomet-GP 1 Tablet',
      brandedStore: 'tata_1mg',
      saltComposition: 'Glimepiride 1mg + Metformin 500mg',
      genericName: 'Jan Aushadhi Glimepiride + Metformin',
      genericManufacturer: 'BPPI / Jan Aushadhi',
      brandedPriceInr: 168,
      genericPriceInr: 42,
      savingsInr: 126,
      packLabel: 'Strip of 15',
      inStock: true,
      requiresDoctorConfirm: true,
    },
    {
      id: 'gen_thyronorm50',
      brandedName: 'Thyronorm 50mcg Tablet',
      brandedStore: 'amazon_pharmacy',
      saltComposition: 'Levothyroxine Sodium 50mcg',
      genericName: 'Levothyroxine 50mcg (Maintain doctor-monitored brand)',
      genericManufacturer: 'Abbott / Generic',
      brandedPriceInr: 118,
      genericPriceInr: 74,
      savingsInr: 44,
      packLabel: 'Bottle of 120',
      inStock: true,
      requiresDoctorConfirm: true,
    },
  ];
  for (const g of genericAlternatives) {
    await db.collection('generic_alternatives').doc(g.id).set(g, { merge: true });
  }

  // 9. Pantry-to-Health Auto-Guardrails (CareGraph 360 Pantry References)
  const guardrails = [
    {
      id: 'gr_low_iron_amma',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_amma',
      memberCallName: 'Amma',
      labFinding: 'Low Iron (Ferritin 16 ng/mL)',
      sourceLabDate: '2026-11-28',
      message: "Info reference from Amma's Nov lab report: Pair iron-rich spinach & greens with Vitamin C foods (lemon/amla).",
      suggestedItemName: 'Fresh Spinach & Flaxseeds Combo',
      suggestedPackLabel: '500g spinach + 200g flaxseeds',
      suggestedPriceInr: 145,
      suggestedMrpInr: 185,
      store: 'firstclub',
      dismissed: false,
    },
    {
      id: 'gr_potassium_papa',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      memberCallName: 'Papa',
      labFinding: 'Potassium & Renal Watch (K+ 5.2, eGFR 54)',
      sourceLabDate: '2026-11-28',
      message: "Info reference from Papa's renal lab: Check potassium labels on salt substitutes and coconut water with doctor.",
      suggestedItemName: 'Whole Grain Khapli Atta (2 kg)',
      suggestedPackLabel: '2 kg Bag',
      suggestedPriceInr: 240,
      suggestedMrpInr: 280,
      store: 'firstclub',
      dismissed: false,
    },
    {
      id: 'gr_low_iron_kavya',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_kavya',
      memberCallName: 'Kavya',
      labFinding: 'Low Iron (Ferritin 18 ng/mL)',
      sourceLabDate: '2026-11-20',
      message: "Info reference from Kavya's CBC panel: Iron-rich greens & pomegranate align with ferritin notes (keep 2h from dairy/coffee).",
      suggestedItemName: 'Fresh Pomegranate (500g)',
      suggestedPackLabel: '500g Pack',
      suggestedPriceInr: 120,
      suggestedMrpInr: 140,
      store: 'firstclub',
      dismissed: false,
    },
  ];
  for (const gr of guardrails) {
    await hhRef.collection('pantry_guardrails').doc(gr.id).set(gr, { merge: true });
  }

  // 10. Voice-Note Symptom Log (Medical Service — Papa, Amma & Kavya)
  const symptoms = [
    {
      id: 'sym_1',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      memberCallName: 'Papa',
      symptomTag: 'Morning Dizziness',
      originalMessage: 'Beta, subah se thoda chakkar aa raha hai',
      source: 'whatsapp_voice',
      severity: 'moderate',
      loggedAt: '2026-12-26T08:15:00.000Z',
      displayTime: 'Yesterday, 8:15 AM',
    },
    {
      id: 'sym_2',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      memberCallName: 'Papa',
      symptomTag: 'Morning Dizziness',
      originalMessage: 'Aaj phir uthte waqt halka chakkar laga',
      source: 'whatsapp_voice',
      severity: 'mild',
      loggedAt: '2026-12-21T07:50:00.000Z',
      displayTime: '21 Dec, 7:50 AM',
    },
    {
      id: 'sym_3',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      memberCallName: 'Papa',
      symptomTag: 'Morning Dizziness',
      originalMessage: 'Subah BP goli ke baad thoda halka chakkar tha',
      source: 'whatsapp_text',
      severity: 'mild',
      loggedAt: '2026-12-15T09:10:00.000Z',
      displayTime: '15 Dec, 9:10 AM',
    },
    {
      id: 'sym_4',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_amma',
      memberCallName: 'Amma',
      symptomTag: 'Afternoon Fatigue',
      originalMessage: 'Dopahar ko thakaan lag rahi hai kuch din se',
      source: 'whatsapp_voice',
      severity: 'mild',
      loggedAt: '2026-12-24T15:20:00.000Z',
      displayTime: '24 Dec, 3:20 PM',
    },
    {
      id: 'sym_5',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_amma',
      memberCallName: 'Amma',
      symptomTag: 'Afternoon Fatigue',
      originalMessage: 'Aaj phir shaam ko pair bhaari aur thakaan thi',
      source: 'whatsapp_text',
      severity: 'mild',
      loggedAt: '2026-12-18T17:10:00.000Z',
      displayTime: '18 Dec, 5:10 PM',
    },
    {
      id: 'sym_6',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_kavya',
      memberCallName: 'Kavya',
      symptomTag: 'Evening Headache',
      originalMessage: 'Mild migraine headache after long flight',
      source: 'whatsapp_text',
      severity: 'mild',
      loggedAt: '2026-12-22T19:40:00.000Z',
      displayTime: '22 Dec, 7:40 PM',
    },
  ];
  for (const s of symptoms) {
    await hhRef.collection('symptoms').doc(s.id).set(s, { merge: true });
  }

  // 11. Emergency Profiles (ER Handover Mode — Medical Service)
  const emergencyProfiles = [
    {
      id: 'fam_papa',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_papa',
      memberName: 'Ramesh Deshmukh (Papa)',
      age: '68 yrs',
      bloodGroup: 'O+',
      allergies: 'Penicillin allergy · Avoid NSAIDs',
      conditions: 'Hypertension (BP), Mild Diabetes (HbA1c 7.1%)',
      preferredHospital: 'Manipal Hospital, Old Airport Road, Bengaluru',
      insurancePolicy: 'HDFC ERGO Optima Secure • #HD-8841-2093',
      insuranceTpa: 'Medi Assist TPA • Toll-free 1800-425-9449',
      erShareLink: `${WEB_ORIGIN}/er/ramesh-d-8x9k`,
      vitalsSnapshot30d: {
        avgBp: '128/82 mmHg',
        bpRange: '118/76 – 142/88',
        avgFastingSugar: '134 mg/dL',
        hba1c: '7.1%',
        readingsCount: 24,
      },
      emergencyContacts: [
        { name: 'Arjun Deshmukh', relation: 'Son (Primary)', phone: '+91 98200 11223' },
        { name: 'Kavya Deshmukh', relation: 'Sister (Sibling Group)', phone: '+91 98450 77889' },
        { name: 'Manipal ER Desk', relation: 'Preferred Hospital', phone: '+91 80 2502 4444' },
      ],
    },
    {
      id: 'fam_amma',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_amma',
      memberName: 'Sunita Deshmukh (Amma)',
      age: '64 yrs',
      bloodGroup: 'B+',
      allergies: 'None known',
      conditions: 'Low Iron (Ferritin 18 ng/mL), Mild Osteopenia',
      preferredHospital: 'Manipal Hospital, Old Airport Road, Bengaluru',
      insurancePolicy: 'HDFC ERGO Optima Secure • #HD-8841-2094',
      insuranceTpa: 'Medi Assist TPA • Toll-free 1800-425-9449',
      erShareLink: `${WEB_ORIGIN}/er/sunita-d-4m2p`,
      vitalsSnapshot30d: {
        avgBp: '122/78 mmHg',
        bpRange: '116/74 – 130/82',
        avgFastingSugar: '104 mg/dL',
        hba1c: '5.8%',
        readingsCount: 16,
      },
      emergencyContacts: [
        { name: 'Arjun Deshmukh', relation: 'Son (Primary)', phone: '+91 98200 11223' },
        { name: 'Kavya Deshmukh', relation: 'Daughter (Sibling Group)', phone: '+91 98450 77889' },
        { name: 'Manipal ER Desk', relation: 'Preferred Hospital', phone: '+91 80 2502 4444' },
      ],
    },
    {
      id: 'fam_arjun',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_arjun',
      memberName: 'Arjun Deshmukh',
      age: '36 yrs',
      bloodGroup: 'O+',
      allergies: 'None known',
      conditions: 'Seasonal Allergic Rhinitis, Borderline LDL (132 mg/dL)',
      preferredHospital: 'Manipal Hospital, Whitefield, Bengaluru',
      insurancePolicy: 'Corporate Floater • #IC-5521-9041',
      insuranceTpa: 'Vidal Health TPA • 1800-425-8888',
      erShareLink: `${WEB_ORIGIN}/er/arjun-d-7k2m`,
      vitalsSnapshot30d: {
        avgBp: '118/76 mmHg',
        bpRange: '112/72 – 124/80',
        avgFastingSugar: '92 mg/dL',
        hba1c: '5.3%',
        readingsCount: 8,
      },
      emergencyContacts: [
        { name: 'Kavya Deshmukh', relation: 'Sister', phone: '+91 98450 77889' },
        { name: 'Ramesh Deshmukh (Papa)', relation: 'Father', phone: '+91 98200 44556' },
      ],
    },
    {
      id: 'fam_kavya',
      householdId: HOUSEHOLD_ID,
      memberId: 'fam_kavya',
      memberName: 'Kavya Deshmukh',
      age: '32 yrs',
      bloodGroup: 'B+',
      allergies: 'Peanuts (strict avoidance — prior urticaria)',
      conditions: 'Low Iron (Ferritin 18 ng/mL), Occasional Migraine',
      preferredHospital: 'Apollo Hospitals, Bannerghatta Road, Bengaluru',
      insurancePolicy: 'Global Travel & India Care • #AX-7712-3081',
      insuranceTpa: 'Medi Assist TPA • 1800-425-9449',
      erShareLink: `${WEB_ORIGIN}/er/kavya-d-3r9q`,
      vitalsSnapshot30d: {
        avgBp: '112/72 mmHg',
        bpRange: '108/68 – 118/76',
        avgFastingSugar: '89 mg/dL',
        hba1c: '5.1%',
        readingsCount: 6,
      },
      emergencyContacts: [
        { name: 'Arjun Deshmukh', relation: 'Brother', phone: '+91 98200 11223' },
        { name: 'Sunita Deshmukh (Amma)', relation: 'Mother', phone: '+91 98201 44120' },
      ],
    },
  ];
  for (const ep of emergencyProfiles) {
    await hhRef.collection('emergency_profiles').doc(ep.id).set(ep, { merge: true });
  }

  // 11. Canonical Search Catalog (Phase 2 — used by catalog-search-service)
  const catalogItems = [
    {
      id: 'med-telma-40',
      type: 'medicine',
      canonicalName: 'Telma 40',
      aliases: ['telma 40', 'telma40', 'telma', 'telmisartan 40', 'bp wali goli', 'bp tablet', 'bp tablets'],
      saltComposition: 'Telmisartan 40mg',
      packSize: 'Strip of 30',
      category: 'medicine',
      clinicalCategory: 'Cardiology / BP',
      isOtc: false,
      storeRefs: {
        tata1mg: { sku: '1mg-telma-40-30', url: 'https://www.1mg.com/drugs/telma-40-tablet-69630', priceInr: 476, mrpInr: 530 },
        amazon_pharmacy: { sku: 'amz-telma-40-30', url: 'https://www.amazon.in/s?k=Telma+40+Strip+of+30', priceInr: 468, mrpInr: 530 },
      },
      genericAlternative: {
        name: 'Telmisartan 40mg Generic',
        saltComposition: 'Telmisartan 40mg',
        manufacturer: 'Zeelab / Jan Aushadhi',
        priceInr: 136,
        packSize: 'Strip of 30',
        savingsEstimateInr: 340,
        inStock: true,
      },
    },
    {
      id: 'med-ecosprin-75',
      type: 'medicine',
      canonicalName: 'Ecosprin 75',
      aliases: ['ecosprin 75', 'ecosprin75', 'ecosprin', 'aspirin 75', 'blood thinner'],
      saltComposition: 'Aspirin 75mg',
      packSize: 'Strip of 14',
      category: 'medicine',
      clinicalCategory: 'Cardiology / Chronic Care',
      isOtc: false,
      storeRefs: {
        tata1mg: { sku: '1mg-ecosprin-75-14', url: 'https://www.1mg.com/drugs/ecosprin-75-tablet-25894', priceInr: 6, mrpInr: 7 },
        amazon_pharmacy: { sku: 'amz-ecosprin-75-14', url: 'https://www.amazon.in/s?k=Ecosprin+75+Tablet', priceInr: 6, mrpInr: 7 },
      },
    },
    {
      id: 'med-dolo-650',
      type: 'medicine',
      canonicalName: 'Dolo 650',
      aliases: ['dolo 650', 'dolo650', 'dolo', 'paracetamol 650', 'fever tablet', 'bukhar ki goli'],
      saltComposition: 'Paracetamol 650mg',
      packSize: 'Strip of 15',
      category: 'medicine',
      clinicalCategory: 'OTC / Fever & Pain',
      isOtc: true,
      storeRefs: {
        tata1mg: { sku: '1mg-dolo-650-15', url: 'https://www.1mg.com/drugs/dolo-650-tablet-74467', priceInr: 30, mrpInr: 34 },
        amazon_pharmacy: { sku: 'amz-dolo-650-15', url: 'https://www.amazon.in/s?k=Dolo+650+Tablet', priceInr: 29, mrpInr: 34 },
      },
    },
    {
      id: 'med-glycomet-gp1',
      type: 'medicine',
      canonicalName: 'Glycomet-GP 1',
      aliases: ['glycomet-gp 1', 'glycomet gp 1', 'glycomet gp1', 'glycomet', 'sugar wali goli', 'diabetes tablet'],
      saltComposition: 'Glimepiride 1mg + Metformin 500mg',
      packSize: 'Strip of 15',
      category: 'medicine',
      clinicalCategory: 'Diabetes Care',
      isOtc: false,
      storeRefs: {
        tata1mg: { sku: '1mg-glycomet-gp1-15', url: 'https://www.1mg.com/drugs/glycomet-gp-1-tablet-pr-133015', priceInr: 132, mrpInr: 152 },
        amazon_pharmacy: { sku: 'amz-glycomet-gp1-15', url: 'https://www.amazon.in/s?k=Glycomet+GP+1', priceInr: 129, mrpInr: 152 },
      },
    },
    {
      id: 'med-shelcal-500',
      type: 'medicine',
      canonicalName: 'Shelcal 500',
      aliases: ['shelcal 500', 'shelcal500', 'shelcal', 'calcium tablet', 'vitamin d3'],
      saltComposition: 'Elemental Calcium 500mg + Vitamin D3',
      packSize: 'Strip of 15',
      category: 'medicine',
      clinicalCategory: 'Supplement / Bone Care',
      isOtc: true,
      storeRefs: {
        tata1mg: { sku: '1mg-shelcal-500-15', url: 'https://www.1mg.com/otc/shelcal-500-tablet-otc101500', priceInr: 138, mrpInr: 155 },
        amazon_pharmacy: { sku: 'amz-shelcal-500-15', url: 'https://www.amazon.in/s?k=Shelcal+500+Tablet', priceInr: 132, mrpInr: 155 },
      },
    },
    {
      id: 'groc-spinach',
      type: 'grocery',
      category: 'grocery',
      canonicalName: 'Fresh Spinach (Palak)',
      aliases: ['fresh spinach', 'spinach', 'palak', 'paalak', 'hara palak'],
      unit: '250g / 500g',
      dietaryTags: ['iron_rich', 'low_sodium', 'diabetic_friendly'],
      storeRefs: {
        blinkit: { sku: 'blk-palak-500', url: 'https://blinkit.com/s/?q=fresh+spinach+palak', priceInr: 42, mrpInr: 55 },
        zepto: { sku: 'zpt-palak-500', url: 'https://www.zeptonow.com/search?query=fresh+spinach+palak', priceInr: 44, mrpInr: 55 },
        firstclub: { sku: 'fc-palak-500', url: 'https://www.firstclub.co.in/search?q=spinach', priceInr: 48, mrpInr: 55 },
      },
    },
    {
      id: 'groc-flaxseeds',
      type: 'grocery',
      category: 'grocery',
      canonicalName: 'Flaxseeds (Alsi)',
      aliases: ['flaxseeds', 'flaxseed', 'flax seeds', 'alsi', 'alsi seeds'],
      unit: '200g',
      dietaryTags: ['omega_3', 'heart_friendly', 'diabetic_friendly'],
      storeRefs: {
        blinkit: { sku: 'blk-flax-200', url: 'https://blinkit.com/s/?q=flaxseeds+200g', priceInr: 95, mrpInr: 120 },
        zepto: { sku: 'zpt-flax-200', url: 'https://www.zeptonow.com/search?query=flaxseeds+200g', priceInr: 99, mrpInr: 120 },
        firstclub: { sku: 'fc-flax-200', url: 'https://www.firstclub.co.in/search?q=flaxseeds', priceInr: 92, mrpInr: 120 },
      },
    },
    {
      id: 'groc-amul-milk',
      type: 'grocery',
      category: 'grocery',
      canonicalName: 'Amul Taaza Toned Milk',
      aliases: ['amul taaza', 'amul milk', 'toned milk', 'milk', 'doodh', 'dudh'],
      unit: '1L',
      dietaryTags: ['everyday_staple'],
      storeRefs: {
        blinkit: { sku: 'blk-amul-taaza-1l', url: 'https://blinkit.com/s/?q=Amul+Taaza+Toned+Milk+1L', priceInr: 56, mrpInr: 58 },
        zepto: { sku: 'zpt-amul-taaza-1l', url: 'https://www.zeptonow.com/search?query=Amul+Taaza+Toned+Milk+1L', priceInr: 57, mrpInr: 58 },
        firstclub: { sku: 'fc-amul-taaza-1l', url: 'https://www.firstclub.co.in/search?q=Amul+Taaza+Milk', priceInr: 56, mrpInr: 58 },
      },
    },
    {
      id: 'groc-rolled-oats',
      type: 'grocery',
      category: 'grocery',
      canonicalName: 'Rolled Oats',
      aliases: ['rolled oats', 'oats', 'plain oats'],
      unit: '500g',
      dietaryTags: ['high_fiber', 'cholesterol_friendly'],
      storeRefs: {
        blinkit: { sku: 'blk-oats-500', url: 'https://blinkit.com/s/?q=rolled+oats+500g', priceInr: 165, mrpInr: 199 },
        zepto: { sku: 'zpt-oats-500', url: 'https://www.zeptonow.com/search?query=rolled+oats+500g', priceInr: 169, mrpInr: 199 },
        firstclub: { sku: 'fc-oats-500', url: 'https://www.firstclub.co.in/search?q=rolled+oats', priceInr: 158, mrpInr: 199 },
      },
    },
    {
      id: 'groc-lite-salt',
      type: 'grocery',
      category: 'grocery',
      canonicalName: 'Low-Sodium Lite Salt (Tata Salt Lite)',
      aliases: ['tata salt lite', 'lite salt', 'low sodium salt', 'low-sodium lite salt', 'bp salt', 'namak', 'salt'],
      unit: '1kg',
      dietaryTags: ['low_sodium', 'bp_friendly'],
      storeRefs: {
        blinkit: { sku: 'blk-salt-lite-1kg', url: 'https://blinkit.com/s/?q=Tata+Salt+Lite+1kg', priceInr: 45, mrpInr: 52 },
        zepto: { sku: 'zpt-salt-lite-1kg', url: 'https://www.zeptonow.com/search?query=Tata+Salt+Lite+1kg', priceInr: 46, mrpInr: 52 },
        firstclub: { sku: 'fc-salt-lite-1kg', url: 'https://www.firstclub.co.in/search?q=Tata+Salt+Lite', priceInr: 44, mrpInr: 52 },
      },
    },
  ];
  for (const ci of catalogItems) {
    await db.collection('catalog_items').doc(ci.id).set({ ...ci, updatedAt: now }, { merge: true });
  }

  // Update Mom & Dad PIN codes to Udupi validation cluster (576107)
  await hhRef.collection('members').doc('fam_papa').set({ pinCode: '576107' }, { merge: true });
  await hhRef.collection('members').doc('fam_amma').set({ pinCode: '576107' }, { merge: true });

  console.log('Seed complete:');
  console.log(`  - households/${HOUSEHOLD_ID} (root)`);
  console.log(`  - ${members.length} members`);
  console.log(`  - ${rules.length} rules`);
  console.log(`  - ${records.length} medical records`);
  console.log(`  - 1 smart cart`);
  console.log(`  - ${notifications.length} notifications`);
  console.log(`  - ${platforms.length} global platforms`);
  console.log(`  - ${genericAlternatives.length} generic alternatives`);
  console.log(`  - ${guardrails.length} pantry guardrails`);
  console.log(`  - ${symptoms.length} symptom log entries`);
  console.log(`  - ${emergencyProfiles.length} emergency profiles`);
  console.log(`  - ${catalogItems.length} canonical catalog items (catalog_items)`);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
