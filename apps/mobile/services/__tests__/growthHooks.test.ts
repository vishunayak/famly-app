import test from 'node:test';
import assert from 'node:assert/strict';
import { getBrandConfig } from '@app/shared';
import {
  buildDoctorBriefHtml,
  buildDoctorQuestionsToAsk,
  buildErQrRedactedPayload,
  buildFridgeQrCardHtml,
  buildNestSnapshotPayload,
  buildNestSnapshotWhatsAppText,
  buildPublicShareUrl,
  generateShareToken,
} from '../publicShares';
import {
  buildPillCheckReplyText,
  checkPillStripAgainstMeds,
} from '../pillChecker';
import { buildQrSvgMarkup, createQrMatrix } from '../qrMatrix';

test('generateShareToken creates unguessable tokens and safe public URLs', () => {
  const t1 = generateShareToken();
  const t2 = generateShareToken();
  assert.equal(t1.length, 24);
  assert.notEqual(t1, t2);
  const origin = getBrandConfig().webOrigin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(buildPublicShareUrl('er_qr', t1), new RegExp(`^${origin}/er/[A-Za-z0-9]{24}$`));
  assert.match(buildPublicShareUrl('doctor_brief', t1), new RegExp(`^${origin}/brief/[A-Za-z0-9]{24}$`));
  assert.match(buildPublicShareUrl('nest_snapshot', t1), new RegExp(`^${origin}/nest/[A-Za-z0-9]{24}$`));
});

test('buildErQrRedactedPayload excludes insurance policy unless user opts in', () => {
  const base = buildErQrRedactedPayload({
    fullName: 'Raghavendra Kulkarni',
    callName: 'Papa',
    bloodGroup: 'B+',
    allergies: 'Penicillin',
    conditions: 'BP',
    activeMeds: [{ name: 'Telma 40', dosage: '40mg', timing: 'Morning' }],
    emergencyContacts: [{ name: 'Arjun', relation: 'Son', phone: '+91 98200 11223' }],
    insurancePolicy: 'POL-SECRET-99',
  });
  assert.equal(base.insurancePolicy, undefined);

  const optedIn = buildErQrRedactedPayload({
    fullName: 'Raghavendra Kulkarni',
    callName: 'Papa',
    bloodGroup: 'B+',
    activeMeds: [],
    emergencyContacts: [],
    insurancePolicy: 'POL-SECRET-99',
    includeInsurance: true,
  });
  assert.equal(optedIn.insurancePolicy, 'POL-SECRET-99');
});

test('buildDoctorQuestionsToAsk synthesizes symptoms, drug checks, and generic questions', () => {
  const qs = buildDoctorQuestionsToAsk({
    symptoms: [
      { symptomTag: 'Morning Dizziness', displayTime: 'Yesterday' },
      { symptomTag: 'Morning Dizziness', displayTime: '21 Dec' },
    ],
    drugPantryAlerts: [{ itemLabel: 'Salt Lite', medName: 'Telma 40' }],
    genericOptions: [
      { brandedName: 'Telma 40', genericName: 'Telmisartan 40', saltComposition: 'Telmisartan 40mg', savingsInr: 140 },
    ],
    refillDueSoon: [{ name: 'Telma 40', refillInDays: 3 }],
  });
  assert.equal(qs.length, 4);
  assert.match(qs[0], /logged 2 times/);
  assert.match(qs[1], /Salt Lite/);
  assert.match(qs[2], /Telmisartan 40/);

  const html = buildDoctorBriefHtml({
    appName: 'FamlyNest',
    patientName: 'Papa',
    dateLabel: '31 Dec 2026',
    metaLine: 'Dad · B+',
    allergies: 'Penicillin',
    conditions: 'BP',
    meds: [{ name: 'Telma 40', dosage: '40mg', timing: 'Morning' }],
    symptoms: [{ symptomTag: 'Dizziness', displayTime: 'Yesterday', originalMessage: 'chakkar' }],
    questionsToAsk: qs,
  });
  assert.match(html, /Questions to Ask the Doctor/);
  assert.match(html, /FamlyNest/);
});

test('buildNestSnapshotPayload excludes medical details and formats clean WhatsApp pin', () => {
  const snap = buildNestSnapshotPayload({
    medicines: [
      { shortLabel: 'Telma 40', name: 'Telma 40', memberId: 'mem_papa', refillInDays: 3 },
      { shortLabel: 'Vitamin D', name: 'Vitamin D', memberId: 'mem_amma', refillInDays: 20 },
    ],
    pendingNotes: [{ sender: 'Papa', transcript: '2 kg palak bhej dena', handledBy: 'Kavya' }],
    bills: [
      {
        id: 'bill_1',
        category: 'electricity',
        title: 'BESCOM',
        provider: 'BESCOM',
        currentAmountInr: 1850,
        status: 'upcoming',
        source: 'manual',
        claimedByName: 'Arjun',
      },
    ],
    orders: [{ title: 'Pharmacy refill', date: '29 Dec', orderedByName: 'Kavya' }],
    memberNameById: () => 'Papa',
  });
  assert.equal(snap.runningLow.length, 1);
  const text = buildNestSnapshotWhatsAppText({
    appName: 'FamlyNest',
    shareUrl: 'https://famlynest.app/nest/abc123',
    snapshot: snap,
  });
  assert.match(text, /Telma 40/);
  assert.match(text, /Kavya handling/);
  assert.match(text, /BESCOM/);
  assert.doesNotMatch(text, /allergy|discharge|policy/i);
});

test('checkPillStripAgainstMeds flags same-salt duplicate, strength mismatch, and price jumps honestly', () => {
  const activeMeds = [{ id: 'm1', name: 'Telma 40', dosage: '40mg', timing: 'Morning' }];

  const dup = checkPillStripAgainstMeds('Telsar 40mg Tablet Rs. 310', activeMeds, { m1: 238 });
  assert.equal(dup.verdict, 'same_salt_duplicate_risk');
  assert.match(dup.headline, /do not take both/i);
  assert.ok((dup.priceCheck.diffPct ?? 0) >= 25);
  assert.doesNotMatch(dup.safetyNote, /fake|counterfeit|guaranteed safe/i);

  const mismatch = checkPillStripAgainstMeds('Telma 80mg Tablet', activeMeds);
  assert.equal(mismatch.verdict, 'strength_mismatch');

  const ok = checkPillStripAgainstMeds('Telma 40mg Strip of 15 Rs. 235', activeMeds, { m1: 238 });
  assert.equal(ok.verdict, 'exact_match');

  const hiReply = buildPillCheckReplyText({
    result: dup,
    memberCallName: 'Papa',
    language: 'Hinglish',
    appName: 'FamlyNest',
  });
  assert.match(hiReply, /Dono goli saath mat lijiyega/i);
  assert.match(hiReply, /medical advice nahi/i);

  const coldCombo = checkPillStripAgainstMeds('Coldact Cold & Flu 500mg Rs. 42', activeMeds);
  assert.equal(coldCombo.verdict, 'new_or_unknown');
  assert.match(coldCombo.detectedSalt || '', /Phenylephrine/i);
  assert.match(coldCombo.disclaimer, /information only/i);
});

test('createQrMatrix produces valid finder-patterned QR SVG for tokenized ER URLs', () => {
  const url = buildPublicShareUrl('er_qr', generateShareToken());
  const matrix = createQrMatrix(url);
  assert.ok(matrix.version >= 3 && matrix.version <= 6);
  assert.equal(matrix.modules.length, matrix.size);
  // Top-left 7x7 finder outer corners are dark, center is dark, separator at index 7 is light
  assert.equal(matrix.modules[0][0], true);
  assert.equal(matrix.modules[3][3], true);
  assert.equal(matrix.modules[7][0], false);
  // Top-right & bottom-left finder centers
  assert.equal(matrix.modules[3][matrix.size - 4], true);
  assert.equal(matrix.modules[matrix.size - 4][3], true);

  const svg = buildQrSvgMarkup(url, 140, 3);
  assert.match(svg, /^<svg /);
  const html = buildFridgeQrCardHtml({
    appName: 'FamlyNest',
    shareUrl: url,
    payload: buildErQrRedactedPayload({
      fullName: 'Papa',
      callName: 'Papa',
      bloodGroup: 'B+',
      activeMeds: [],
      emergencyContacts: [],
    }),
    qrSvgMarkup: svg,
  });
  assert.match(html, /EMERGENCY CARE CARD/);
  assert.match(html, /B\+/);
});
