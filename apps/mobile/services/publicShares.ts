import { getBrandConfig, type HouseholdBill, type PublicShareKind } from '@app/shared';

const TOKEN_ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates an unguessable 24-character share token (approx. 140 bits of entropy)
 * so public share links (/er/<token>, /brief/<token>, /nest/<token>) can never be guessed.
 */
export function generateShareToken(length = 24): string {
  const bytes = new Uint8Array(length);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  return out;
}

export function buildPublicShareUrl(kind: PublicShareKind, token: string, baseDomain = getBrandConfig().webOrigin): string {
  const cleanBase = baseDomain.replace(/\/+$/, '');
  const seg = kind === 'er_qr' ? 'er' : kind === 'doctor_brief' ? 'brief' : 'nest';
  return `${cleanBase}/${seg}/${encodeURIComponent(token)}`;
}

export interface ErQrRedactedPayload {
  memberName: string;
  callName: string;
  age?: string;
  bloodGroup: string;
  allergies: string;
  conditions: string;
  activeMeds: Array<{ name: string; dosage: string; timing: string }>;
  preferredHospital?: string;
  emergencyContacts: Array<{ name: string; relation: string; phone: string }>;
  insurancePolicy?: string; // Included ONLY when user explicitly opts in
}

export function buildErQrRedactedPayload(params: {
  fullName: string;
  callName: string;
  age?: string;
  bloodGroup?: string;
  allergies?: string;
  conditions?: string;
  activeMeds: Array<{ name: string; dosage: string; timing: string }>;
  preferredHospital?: string;
  emergencyContacts: Array<{ name: string; relation: string; phone: string }>;
  insurancePolicy?: string;
  includeInsurance?: boolean;
}): ErQrRedactedPayload {
  const base: ErQrRedactedPayload = {
    memberName: params.fullName,
    callName: params.callName,
    age: params.age,
    bloodGroup: params.bloodGroup || 'Not set',
    allergies: params.allergies?.trim() || 'None logged',
    conditions: params.conditions?.trim() || 'None logged',
    activeMeds: params.activeMeds.map((m) => ({
      name: m.name,
      dosage: m.dosage,
      timing: m.timing,
    })),
    preferredHospital: params.preferredHospital?.trim() || undefined,
    emergencyContacts: params.emergencyContacts.map((c) => ({
      name: c.name,
      relation: c.relation,
      phone: c.phone,
    })),
  };
  if (params.includeInsurance && params.insurancePolicy?.trim()) {
    base.insurancePolicy = params.insurancePolicy.trim();
  }
  return base;
}

export function buildDoctorQuestionsToAsk(params: {
  symptoms: Array<{ symptomTag: string; displayTime: string }>;
  genericOptions: Array<{ brandedName: string; genericName: string; saltComposition: string; savingsInr: number }>;
  drugPantryAlerts: Array<{ itemLabel: string; medName: string }>;
  refillDueSoon: Array<{ name: string; refillInDays: number }>;
}): string[] {
  const questions: string[] = [];

  if (params.symptoms.length > 0) {
    const topTag = params.symptoms[0].symptomTag;
    const count = params.symptoms.filter((s) => s.symptomTag === topTag).length;
    questions.push(
      count >= 2
        ? `Could "${topTag}" (logged ${count} times recently) be related to current dosage or timing?`
        : `Should we monitor "${topTag}" noted on ${params.symptoms[0].displayTime}?`
    );
  }

  for (const alert of params.drugPantryAlerts.slice(0, 2)) {
    questions.push(`Is ${alert.itemLabel} safe to use alongside ${alert.medName}?`);
  }

  for (const g of params.genericOptions.slice(0, 2)) {
    questions.push(
      `Can we switch ${g.brandedName} to same-salt ${g.genericName} (${g.saltComposition}, saves ~₹${g.savingsInr}/pack)?`
    );
  }

  if (params.refillDueSoon.length > 0) {
    questions.push(
      `Should ${params.refillDueSoon[0].name} continue at the same dose for the next refill (due in ${params.refillDueSoon[0].refillInDays}d)?`
    );
  }

  if (questions.length === 0) {
    questions.push('Are all current medicines and dosages still appropriate until the next checkup?');
  }

  return questions;
}

export interface NestSnapshotPayload {
  runningLow: Array<{ name: string; member: string; dueInDays: number }>;
  activeRequests: Array<{ summary: string; sender: string; handledBy: string | null }>;
  upcomingBills: Array<{ title: string; dueDate?: string; amountInr?: number | null; handledBy: string | null }>;
  recentOrders: Array<{ title: string; date: string; orderedBy?: string }>;
}

/**
 * Builds a strictly redacted, read-only "Family Fridge & Pantry" snapshot.
 * Deliberately excludes medical PDFs, allergies, lab reports, insurance, and store credentials.
 */
export function buildNestSnapshotPayload(params: {
  medicines: Array<{ shortLabel: string; name: string; memberId: string; refillInDays: number }>;
  pendingNotes: Array<{ sender: string; transcript: string; handledBy?: string | null }>;
  bills: HouseholdBill[];
  orders: Array<{ title: string; date: string; orderedByName?: string | null }>;
  memberNameById: (id: string) => string;
}): NestSnapshotPayload {
  return {
    runningLow: params.medicines
      .filter((m) => m.refillInDays <= 7)
      .slice(0, 6)
      .map((m) => ({
        name: m.shortLabel || m.name,
        member: params.memberNameById(m.memberId),
        dueInDays: m.refillInDays,
      })),
    activeRequests: params.pendingNotes.slice(0, 5).map((n) => ({
      summary: n.transcript.slice(0, 72),
      sender: n.sender,
      handledBy: n.handledBy || null,
    })),
    upcomingBills: params.bills
      .filter((b) => b.status === 'upcoming')
      .slice(0, 5)
      .map((b) => ({
        title: b.title,
        dueDate: b.dueDate,
        amountInr: b.currentAmountInr ?? null,
        handledBy: b.claimedByName || null,
      })),
    recentOrders: params.orders.slice(0, 3).map((o) => ({
      title: o.title,
      date: o.date,
      orderedBy: o.orderedByName || undefined,
    })),
  };
}

export function buildNestSnapshotWhatsAppText(params: {
  appName: string;
  shareUrl: string;
  snapshot: NestSnapshotPayload;
}): string {
  const { appName, shareUrl, snapshot } = params;
  const lines: string[] = [`${appName} · Family Board (View-Only)`, 'Pin this in our family group — no app needed to view:', shareUrl, ''];

  if (snapshot.runningLow.length > 0) {
    lines.push('Running Low:');
    snapshot.runningLow.forEach((r) => lines.push(`• ${r.name} (${r.member}) — in ${r.dueInDays}d`));
    lines.push('');
  }
  if (snapshot.activeRequests.length > 0) {
    lines.push('Open Requests:');
    snapshot.activeRequests.forEach((r) =>
      lines.push(`• ${r.sender}: "${r.summary}"${r.handledBy ? ` [${r.handledBy} handling]` : ' [Open]'}`)
    );
    lines.push('');
  }
  if (snapshot.upcomingBills.length > 0) {
    lines.push('Upcoming Bills:');
    snapshot.upcomingBills.forEach((b) =>
      lines.push(`• ${b.title}${b.amountInr ? ` · ₹${b.amountInr}` : ''}${b.handledBy ? ` [${b.handledBy}]` : ''}`)
    );
    lines.push('');
  }
  if (snapshot.recentOrders.length > 0) {
    lines.push('Latest Orders:');
    snapshot.recentOrders.forEach((o) =>
      lines.push(`• ${o.title} (${o.date})${o.orderedBy ? ` by ${o.orderedBy}` : ''}`)
    );
  }
  return lines.join('\n').trim();
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a print-ready A6 Fridge Emergency QR Card HTML document.
 */
export function buildFridgeQrCardHtml(params: {
  appName: string;
  shareUrl: string;
  payload: ErQrRedactedPayload;
  qrSvgMarkup: string;
}): string {
  const { appName, shareUrl, payload, qrSvgMarkup } = params;
  const meds = payload.activeMeds.length
    ? payload.activeMeds.map((m) => `<li><strong>${escapeHtml(m.name)}</strong> — ${escapeHtml(m.dosage)} (${escapeHtml(m.timing)})</li>`).join('')
    : '<li>None logged</li>';
  const contacts = payload.emergencyContacts.length
    ? payload.emergencyContacts.map((c) => `<li><strong>${escapeHtml(c.name)}</strong> (${escapeHtml(c.relation)}): ${escapeHtml(c.phone)}</li>`).join('')
    : '<li>Add emergency contact in app</li>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(payload.callName)} — Emergency Care Card</title>
<style>
  body { font-family: -apple-system, Segoe UI, sans-serif; background: #f1f5f9; padding: 24px; color: #0f172a; }
  .card { max-width: 420px; margin: 0 auto; background: #0b3b36; color: #fff; border-radius: 18px; overflow: hidden; border: 2px solid #0f766e; }
  .top { background: #b91c1c; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; }
  .top h1 { margin: 0; font-size: 18px; }
  .blood { background: #fff; color: #b91c1c; font-weight: 900; font-size: 22px; padding: 4px 12px; border-radius: 10px; }
  .body { padding: 16px 18px; }
  .qr-row { display: flex; gap: 14px; align-items: center; background: #fff; color: #0f172a; padding: 12px; border-radius: 12px; margin-bottom: 14px; }
  .sec { margin-bottom: 12px; }
  .sec h2 { margin: 0 0 4px; font-size: 11px; letter-spacing: 0.7px; color: #6ee7b7; text-transform: uppercase; }
  ul { margin: 0; padding-left: 16px; font-size: 13px; line-height: 1.5; }
  .foot { font-size: 11px; color: #9ed8ce; border-top: 1px solid rgba(110,231,183,0.2); padding-top: 10px; margin-top: 10px; text-align: center; }
  @media print { body { background: #fff; padding: 0; } .card { border: 2px solid #0b3b36; } }
</style>
</head>
<body>
  <div class="card">
    <div class="top">
      <div><div style="font-size:10px;opacity:0.9;letter-spacing:0.6px;">EMERGENCY CARE CARD</div><h1>${escapeHtml(payload.memberName)}</h1></div>
      <div class="blood">${escapeHtml(payload.bloodGroup)}</div>
    </div>
    <div class="body">
      <div class="qr-row">
        <div>${qrSvgMarkup}</div>
        <div style="font-size:12px;line-height:1.4;"><strong>Scan in an emergency</strong><br/>Opens live care card without login.<br/><span style="color:#0f766e;word-break:break-all;">${escapeHtml(shareUrl)}</span></div>
      </div>
      <div class="sec"><h2>Allergies</h2><div>${escapeHtml(payload.allergies)}</div></div>
      <div class="sec"><h2>Conditions</h2><div>${escapeHtml(payload.conditions)}</div></div>
      <div class="sec"><h2>Active Medications</h2><ul>${meds}</ul></div>
      <div class="sec"><h2>Emergency Contacts</h2><ul>${contacts}</ul></div>
      ${payload.preferredHospital ? `<div class="sec"><h2>Preferred Hospital</h2><div>${escapeHtml(payload.preferredHospital)}</div></div>` : ''}
      ${payload.insurancePolicy ? `<div class="sec"><h2>Insurance</h2><div>${escapeHtml(payload.insurancePolicy)}</div></div>` : ''}
      <div class="foot">Created free with ${escapeHtml(appName)} · No app needed to scan</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Generates a clean 1-page printable Doctor-Visit Brief HTML document.
 */
export function buildDoctorBriefHtml(params: {
  appName: string;
  patientName: string;
  dateLabel: string;
  metaLine: string;
  allergies: string;
  conditions: string;
  meds: Array<{ name: string; dosage: string; timing: string; sourceDoctor?: string }>;
  symptoms: Array<{ symptomTag: string; displayTime: string; originalMessage: string }>;
  questionsToAsk: string[];
}): string {
  const medRows = params.meds.length
    ? params.meds.map((m) => `<tr><td><strong>${escapeHtml(m.name)}</strong></td><td>${escapeHtml(m.dosage)}</td><td>${escapeHtml(m.timing)}</td><td>${escapeHtml(m.sourceDoctor || '—')}</td></tr>`).join('')
    : '<tr><td colspan="4">No active medications logged.</td></tr>';
  const symRows = params.symptoms.length
    ? params.symptoms.map((s) => `<li><strong>${escapeHtml(s.symptomTag)}</strong> (${escapeHtml(s.displayTime)}): “${escapeHtml(s.originalMessage)}”</li>`).join('')
    : '<li>No recent symptoms logged.</li>';
  const qRows = params.questionsToAsk.map((q) => `<li>${escapeHtml(q)}</li>`).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(params.patientName)} — Doctor-Visit Brief</title>
<style>
  body { font-family: -apple-system, Segoe UI, sans-serif; color: #0f172a; max-width: 760px; margin: 0 auto; padding: 24px; line-height: 1.45; }
  header { border-bottom: 3px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; }
  h1 { margin: 0; font-size: 22px; color: #0f766e; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.6px; color: #0f766e; margin: 18px 0 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
  th { background: #f0fdfa; }
  .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 12px; }
  .qbox { background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; padding: 12px 18px; }
  .note { margin-top: 20px; font-size: 11px; color: #64748b; font-style: italic; }
</style>
</head>
<body>
  <header>
    <div><h1>${escapeHtml(params.patientName)}</h1><div>${escapeHtml(params.metaLine)}</div></div>
    <div style="text-align:right;font-size:12px;"><strong>${escapeHtml(params.appName)}</strong><br/>Doctor-Visit Brief · ${escapeHtml(params.dateLabel)}</div>
  </header>
  <div class="box"><strong>Conditions:</strong> ${escapeHtml(params.conditions || 'None logged')}<br/><strong>Allergies:</strong> ${escapeHtml(params.allergies || 'None logged')}</div>
  <h2>Active Medications (${params.meds.length})</h2>
  <table><thead><tr><th>Medicine</th><th>Dosage</th><th>Timing</th><th>Prescribed By</th></tr></thead><tbody>${medRows}</tbody></table>
  <h2>Recent Symptoms (${params.symptoms.length})</h2>
  <ul>${symRows}</ul>
  <h2>Questions to Ask the Doctor</h2>
  <div class="qbox"><ol style="margin:0;padding-left:18px;">${qRows}</ol></div>
  <p class="note">Prepared via ${escapeHtml(params.appName)} as a conversation aid — always confirm any medication or diet change with the treating doctor.</p>
</body>
</html>`;
}
