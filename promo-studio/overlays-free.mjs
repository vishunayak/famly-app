import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';

const W = 1920;
const H = 1080;
const FONT = 'Segoe UI, Inter, Helvetica Neue, Arial, sans-serif';

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Exact True Concept B FamlyNest vector mark inside teal-to-emerald squircle */
function famlyTileSvg(x, y, size) {
  const r = Math.round(size * 0.27);
  const inner = size * 0.78;
  const s = inner / 70;
  const tx = x + size / 2 - 50 * s;
  const ty = y + size / 2 - 50 * s;
  const gid = `fnTileGrad_${Math.round(x)}_${Math.round(y)}_${Math.round(size)}`;
  return `
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0B6E66"/>
        <stop offset="55%" stop-color="#0D9488"/>
        <stop offset="100%" stop-color="#14B8A6"/>
      </linearGradient>
    </defs>
    <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${r}" fill="url(#${gid})"/>
    <g transform="translate(${tx.toFixed(2)}, ${ty.toFixed(2)}) scale(${s.toFixed(4)})">
      <circle cx="36.8" cy="26.8" r="6.7" fill="#FFFFFF"/>
      <circle cx="63.2" cy="26.8" r="6.7" fill="#B5F5D4"/>
      <circle cx="50" cy="50" r="3.9" fill="#FCD34D"/>
      <path d="M33.2 51.4 C32.2 48.2, 32.8 45.2, 35.4 43.2 L47.4 34.4 C49.0 33.2, 51.0 33.2, 52.6 34.4 L62.6 42.0 C64.4 43.4, 64.6 46.2, 62.6 48.4 L61.7 49.3 L51.6 41.3 C50.6 40.5, 49.4 40.5, 48.4 41.3 L33.2 51.4 Z" fill="#FFFFFF"/>
      <path d="M43.2 34.4 C38.5 32.8, 32.0 33.8, 27.2 37.8 C22.5 41.8, 21.6 48.8, 23.8 55.8 C27.2 65.8, 37.5 74.6, 47.2 79.4 C49.0 80.3, 51.0 80.3, 52.8 79.4 L58.6 75.7 C51.2 72.5, 42.8 66.8, 36.8 60.0 C31.6 54.0, 29.5 48.4, 30.2 44.5 C30.8 41.2, 34.6 38.8, 43.2 34.4 Z" fill="#FFFFFF"/>
      <path d="M56.8 34.4 C61.5 32.8, 68.0 33.8, 72.8 37.8 C77.5 41.8, 78.4 48.8, 76.2 55.8 C73.4 64.4, 67.6 70.2, 61.3 73.7 L53.2 70.6 C59.8 66.8, 65.4 61.6, 67.8 56.6 C62.0 61.4, 54.8 65.1, 48.6 65.4 C45.8 65.5, 44.7 62.9, 46.1 60.7 C47.1 59.1, 48.9 58.6, 51.4 58.1 C58.0 56.6, 64.2 52.2, 66.6 46.8 C67.5 44.6, 66.6 42.0, 64.2 40.0 L56.8 34.4 Z" fill="#B5F5D4"/>
    </g>
  `;
}

function topWatermark() {
  return `
    <rect x="48" y="36" width="238" height="62" rx="31" fill="rgba(6, 26, 24, 0.62)" stroke="rgba(167, 243, 208, 0.28)" stroke-width="1.5"/>
    ${famlyTileSvg(58, 44, 46)}
    <text x="118" y="76" font-family="${FONT}" font-size="26" font-weight="800" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
  `;
}

function rightPanelShell(x, y, w, h, { bg = 'rgba(7, 29, 27, 0.90)', stroke = 'rgba(110, 231, 183, 0.36)', headerTitle = '', headerSub = '', badgeText = '', badgeBg = 'rgba(16,185,129,0.22)', badgeColor = '#6EE7B7' }) {
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="34" fill="${bg}" stroke="${stroke}" stroke-width="2"/>
    <rect x="${x + w / 2 - 58}" y="${y + 16}" width="116" height="6" rx="3" fill="rgba(255,255,255,0.22)"/>
    ${famlyTileSvg(x + 28, y + 40, 42)}
    <text x="${x + 84}" y="${y + 62}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">${esc(headerTitle)}</text>
    <text x="${x + 84}" y="${y + 84}" font-family="${FONT}" font-size="15" font-weight="600" fill="#A7F3D0">${esc(headerSub)}</text>
    ${badgeText ? `
      <rect x="${x + w - 184}" y="${y + 44}" width="156" height="36" rx="18" fill="${badgeBg}" stroke="${badgeColor}" stroke-opacity="0.45" stroke-width="1.2"/>
      <text x="${x + w - 106}" y="${y + 67}" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="800" fill="${badgeColor}">${esc(badgeText)}</text>
    ` : ''}
    <line x1="${x + 28}" y1="${y + 104}" x2="${x + w - 28}" y2="${y + 104}" stroke="rgba(255,255,255,0.12)" stroke-width="1.2"/>
  `;
}

function buildFeatureMockup(sceneId) {
  const x = 1230;
  const y = 115;
  const w = 626;
  const h = 846;

  if (sceneId === '02_juggle') {
    // Floating chaotic notification chips on top-right
    const chips = [
      { y: 120, dot: '#F59E0B', title: 'Family Group · 14 unread', msg: 'Papa sent a 2:14 voice note · "Beta sunna..."' },
      { y: 244, dot: '#EF4444', title: 'Duplicate Order Alert', msg: 'Kavya just ordered Telma 40 too — already ordered!' },
      { y: 368, dot: '#38BDF8', title: 'BESCOM Electricity Due', msg: 'Consumer ID lost in last month’s chats...' },
    ];
    return chips.map((c) => `
      <rect x="1290" y="${c.y}" width="566" height="102" rx="22" fill="rgba(12, 24, 24, 0.84)" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
      <circle cx="1328" cy="${c.y + 38}" r="8" fill="${c.dot}"/>
      <text x="1350" y="${c.y + 44}" font-family="${FONT}" font-size="19" font-weight="800" fill="#FFFFFF">${esc(c.title)}</text>
      <text x="1350" y="${c.y + 76}" font-family="${FONT}" font-size="17" font-weight="500" fill="#CBD5E1">${esc(c.msg)}</text>
    `).join('');
  }

  if (sceneId === '04_whatsapp_voice') {
    const bars = [12, 24, 34, 20, 42, 28, 16, 38, 46, 26, 18, 36, 44, 22, 30, 14, 28, 40, 24, 16, 32, 22, 14];
    const waveSvg = bars.map((bh, i) => `<rect x="${x + 114 + i * 16}" y="${y + 204 - bh / 2}" width="7" height="${bh}" rx="3.5" fill="${i < 15 ? '#34D399' : 'rgba(255,255,255,0.28)'}"/>`).join('');
    return `
      ${rightPanelShell(x, y, w, h, {
        headerTitle: 'WhatsApp Care Inbox',
        headerSub: 'Papa · +91 98450 •••••',
        badgeText: 'NO APP NEEDED',
      })}
      <!-- Incoming WhatsApp Voice Bubble -->
      <rect x="${x + 28}" y="${y + 128}" width="${w - 56}" height="172" rx="22" fill="rgba(16, 185, 129, 0.14)" stroke="rgba(52, 211, 153, 0.35)" stroke-width="1.5"/>
      <text x="${x + 52}" y="${y + 160}" font-family="${FONT}" font-size="15" font-weight="800" letter-spacing="1.2" fill="#6EE7B7">PAPA'S WHATSAPP VOICE NOTE · 0:14</text>
      <circle cx="${x + 76}" cy="${y + 204}" r="22" fill="#10B981"/>
      <polygon points="${x + 71},${y + 195} ${x + 71},${y + 213} ${x + 86},${y + 204}" fill="#FFFFFF"/>
      ${waveSvg}
      <text x="${x + 52}" y="${y + 276}" font-family="${FONT}" font-size="19" font-style="italic" font-weight="600" fill="#ECFDF5">“Telma 40 khatam ho rahi hai, 2 kg palak aur atta bhej dena”</text>

      <!-- Conversion pill -->
      <rect x="${x + 104}" y="${y + 322}" width="418" height="38" rx="19" fill="rgba(252, 211, 77, 0.16)" stroke="rgba(252, 211, 77, 0.45)" stroke-width="1.2"/>
      <text x="${x + 313}" y="${y + 347}" text-anchor="middle" font-family="${FONT}" font-size="14.5" font-weight="800" fill="#FDE68A">STRUCTURED AUTOMATICALLY IN 2 SECONDS</text>

      <!-- Extracted Smart List -->
      <text x="${x + 32}" y="${y + 398}" font-family="${FONT}" font-size="16" font-weight="800" letter-spacing="1.4" fill="#94A3B8">PERSONALIZED LIST FOR PAPA</text>
      ${[
        { tag: 'ACTIVE RX', tagBg: '#0F766E', title: 'Telma 40 mg Tablet (Strip of 15)', sub: 'Matches Papa\'s active BP prescription · Verified' },
        { tag: 'PANTRY', tagBg: '#047857', title: 'Fresh Palak / Spinach · 2 kg', sub: 'Best local price matched · ₹68' },
        { tag: 'PANTRY', tagBg: '#047857', title: 'Aashirvaad Whole Wheat Atta · 5 kg', sub: 'Saved household preference · ₹248' },
      ].map((it, idx) => {
        const ry = y + 418 + idx * 108;
        return `
          <rect x="${x + 28}" y="${ry}" width="${w - 56}" height="92" rx="20" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.12)" stroke-width="1.2"/>
          <rect x="${x + 48}" y="${ry + 18}" width="102" height="26" rx="13" fill="${it.tagBg}"/>
          <text x="${x + 99}" y="${ry + 36}" text-anchor="middle" font-family="${FONT}" font-size="12" font-weight="800" fill="#FFFFFF">${it.tag}</text>
          <text x="${x + 166}" y="${ry + 39}" font-family="${FONT}" font-size="21" font-weight="800" fill="#FFFFFF">${esc(it.title)}</text>
          <text x="${x + 48}" y="${ry + 72}" font-family="${FONT}" font-size="16" font-weight="500" fill="#A7F3D0">${esc(it.sub)}</text>
        `;
      }).join('')}

      <!-- 7 Languages Bar -->
      <rect x="${x + 28}" y="${y + 754}" width="${w - 56}" height="58" rx="18" fill="rgba(16,185,129,0.14)" stroke="rgba(110,231,183,0.28)" stroke-width="1.2"/>
      <text x="${x + w / 2}" y="${y + 790}" text-anchor="middle" font-family="${FONT}" font-size="17" font-weight="700" fill="#ECFDF5">English · Hindi · Hinglish · Kannada · Tamil · Telugu · Marathi</text>
    `;
  }

  if (sceneId === '05_smart_cart_safety') {
    return `
      ${rightPanelShell(x, y, w, h, {
        headerTitle: 'Smart Cart & Rx Guard',
        headerSub: 'Checked against Papa’s active prescriptions',
        badgeText: 'ZERO MARKUP',
      })}
      <!-- Drug x Pantry Alert Card -->
      <rect x="${x + 28}" y="${y + 128}" width="${w - 56}" height="240" rx="22" fill="rgba(180, 83, 9, 0.22)" stroke="rgba(251, 191, 36, 0.55)" stroke-width="1.8"/>
      <rect x="${x + 50}" y="${y + 148}" width="268" height="30" rx="15" fill="#B45309"/>
      <text x="${x + 184}" y="${y + 168}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="800" fill="#FEF3C7">DRUG × PANTRY INTERACTION</text>
      <text x="${x + 50}" y="${y + 216}" font-family="${FONT}" font-size="25" font-weight="800" fill="#FFFFFF">Salt Lite  ×  Telma 40 mg</text>
      <text x="${x + 50}" y="${y + 248}" font-family="${FONT}" font-size="17" font-weight="500" fill="#FDE68A">Potassium-salt substitutes can spike K+ with Telmisartan.</text>
      <!-- 1-Tap Safe Swap Bar -->
      <rect x="${x + 50}" y="${y + 276}" width="${w - 100}" height="66" rx="18" fill="rgba(16, 185, 129, 0.24)" stroke="#34D399" stroke-width="1.6"/>
      <circle cx="${x + 76}" cy="${y + 308}" r="14" fill="#10B981"/>
      <polyline points="${x + 69},${y + 308} ${x + 74},${y + 313} ${x + 84},${y + 302}" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="${x + 100}" y="${y + 304}" font-family="${FONT}" font-size="18" font-weight="800" fill="#FFFFFF">1-Tap Safe Swap Applied</text>
      <text x="${x + 100}" y="${y + 328}" font-family="${FONT}" font-size="15" font-weight="600" fill="#A7F3D0">Swapped to Regular Tata Iodized Salt · Safe for Papa</text>

      <!-- Multi-store Split -->
      <text x="${x + 32}" y="${y + 412}" font-family="${FONT}" font-size="16" font-weight="800" letter-spacing="1.4" fill="#94A3B8">RECOMMENDED SPLIT · YOUR OWN ACCOUNTS</text>
      ${[
        { store: 'Tata 1mg', badge: 'PHARMACY', items: 'Telma 40 + Ecosprin 75', price: '₹218' },
        { store: 'Amazon Fresh', badge: 'GROCERY', items: 'Tata Salt + Chakki Atta 5 kg', price: '₹276' },
        { store: 'FirstClub', badge: 'PRODUCE', items: 'Fresh Organic Palak 2 kg', price: '₹68' },
      ].map((s, idx) => {
        const sy = y + 432 + idx * 88;
        return `
          <rect x="${x + 28}" y="${sy}" width="${w - 56}" height="74" rx="18" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.12)" stroke-width="1.2"/>
          <text x="${x + 50}" y="${sy + 33}" font-family="${FONT}" font-size="21" font-weight="800" fill="#FFFFFF">${esc(s.store)}</text>
          <text x="${x + 50}" y="${sy + 58}" font-family="${FONT}" font-size="15" font-weight="500" fill="#CBD5E1">${esc(s.items)}</text>
          <text x="${x + w - 52}" y="${sy + 45}" text-anchor="end" font-family="${FONT}" font-size="24" font-weight="800" fill="#6EE7B7">${esc(s.price)}</text>
        `;
      }).join('')}

      <!-- Exact-Salt Generic Savings Card -->
      <rect x="${x + 28}" y="${y + 714}" width="${w - 56}" height="96" rx="20" fill="rgba(13, 148, 136, 0.24)" stroke="rgba(94, 234, 212, 0.45)" stroke-width="1.5"/>
      <text x="${x + 52}" y="${y + 752}" font-family="${FONT}" font-size="19" font-weight="800" fill="#FFFFFF">Exact-Salt Generic Savings Found: ₹142/mo</text>
      <text x="${x + 52}" y="${y + 784}" font-family="${FONT}" font-size="16" font-weight="600" fill="#A7F3D0">Telmisartan 40 mg · Ask Papa’s doctor before switching</text>
    `;
  }

  if (sceneId === '06_siblings_sync') {
    return `
      ${rightPanelShell(x, y, w, h, {
        headerTitle: 'Family Coordination',
        headerSub: '1 Owner + Co-Coordinators',
        badgeText: 'SYNCED LIVE',
      })}
      <!-- Calm Live Handling Banner -->
      <rect x="${x + 28}" y="${y + 132}" width="${w - 56}" height="128" rx="22" fill="rgba(14, 165, 233, 0.16)" stroke="rgba(56, 189, 248, 0.48)" stroke-width="1.8"/>
      <circle cx="${x + 76}" cy="${y + 196}" r="28" fill="#0284C7"/>
      <text x="${x + 76}" y="${y + 205}" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="800" fill="#FFFFFF">K</text>
      <text x="${x + 122}" y="${y + 186}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">Kavya is handling this request</text>
      <text x="${x + 122}" y="${y + 218}" font-family="${FONT}" font-size="15" font-weight="600" fill="#BAE6FD">Papa's Sunday Medicines &amp; Groceries · No duplicate orders</text>

      <!-- Isolated Private Store Carts -->
      <text x="${x + 32}" y="${y + 306}" font-family="${FONT}" font-size="16" font-weight="800" letter-spacing="1.4" fill="#94A3B8">ISOLATED PRIVATE STORE CARTS</text>
      <rect x="${x + 28}" y="${y + 324}" width="276" height="142" rx="20" fill="rgba(255,255,255,0.06)" stroke="rgba(110,231,183,0.3)" stroke-width="1.4"/>
      <text x="${x + 50}" y="${y + 362}" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Arjun (Owner)</text>
      <text x="${x + 50}" y="${y + 392}" font-family="${FONT}" font-size="16" font-weight="600" fill="#6EE7B7">Own Tata 1mg &amp; Amazon</text>
      <text x="${x + 50}" y="${y + 436}" font-family="${FONT}" font-size="15" font-weight="600" fill="#CBD5E1">Cart stays clean &amp; private</text>

      <rect x="${x + 322}" y="${y + 324}" width="276" height="142" rx="20" fill="rgba(255,255,255,0.06)" stroke="rgba(56,189,248,0.35)" stroke-width="1.4"/>
      <text x="${x + 344}" y="${y + 362}" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Kavya (Co-Coord)</text>
      <text x="${x + 344}" y="${y + 392}" font-family="${FONT}" font-size="16" font-weight="600" fill="#7DD3FC">Own Tata 1mg &amp; Amazon</text>
      <text x="${x + 344}" y="${y + 436}" font-family="${FONT}" font-size="15" font-weight="600" fill="#CBD5E1">3 items ready to checkout</text>

      <!-- Shared Monthly Care Budget -->
      <rect x="${x + 28}" y="${y + 498}" width="${w - 56}" height="312" rx="24" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" stroke-width="1.4"/>
      <text x="${x + 54}" y="${y + 540}" font-family="${FONT}" font-size="15" font-weight="800" letter-spacing="1.4" fill="#6EE7B7">SHARED MONTHLY CARE BUDGET</text>
      <text x="${x + 54}" y="${y + 592}" font-family="${FONT}" font-size="42" font-weight="800" fill="#FFFFFF">₹10,000 <tspan font-size="20" font-weight="600" fill="#94A3B8">/ month</tspan></text>
      <!-- Dual Progress Bar -->
      <rect x="${x + 54}" y="${y + 622}" width="518" height="24" rx="12" fill="rgba(255,255,255,0.12)"/>
      <rect x="${x + 54}" y="${y + 622}" width="310" height="24" rx="12" fill="#10B981"/>
      <rect x="${x + 372}" y="${y + 622}" width="200" height="24" rx="12" fill="#38BDF8"/>
      <text x="${x + 54}" y="${y + 680}" font-family="${FONT}" font-size="19" font-weight="800" fill="#6EE7B7">● Arjun · 60%  (₹6,000)</text>
      <text x="${x + 572}" y="${y + 680}" text-anchor="end" font-family="${FONT}" font-size="19" font-weight="800" fill="#7DD3FC">● Kavya · 40%  (₹4,000)</text>
      <rect x="${x + 54}" y="${y + 716}" width="518" height="62" rx="16" fill="rgba(16,185,129,0.12)"/>
      <text x="${x + 313}" y="${y + 754}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="700" fill="#D1FAE5">Transparent care tracking · No awkward in-app settlements</text>
    `;
  }

  if (sceneId === '07_bills_bookings') {
    return `
      ${rightPanelShell(x, y, w, h, {
        headerTitle: 'Bills & Bookings',
        headerSub: 'PIN 560038 · Indiranagar, Bengaluru',
        badgeText: 'SAVE ONCE',
      })}
      <!-- WhatsApp Scan Match -->
      <rect x="${x + 28}" y="${y + 128}" width="${w - 56}" height="106" rx="20" fill="rgba(16, 185, 129, 0.16)" stroke="rgba(52, 211, 153, 0.42)" stroke-width="1.5"/>
      <circle cx="${x + 64}" cy="${y + 160}" r="12" fill="#10B981"/>
      <polyline points="${x + 58},${y + 160} ${x + 62},${y + 164} ${x + 70},${y + 155}" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="${x + 86}" y="${y + 166}" font-family="${FONT}" font-size="16" font-weight="800" letter-spacing="0.8" fill="#6EE7B7">AMMA'S WHATSAPP BILL PHOTO SCANNED</text>
      <text x="${x + 52}" y="${y + 202}" font-family="${FONT}" font-size="17.5" font-weight="600" fill="#FFFFFF">Matched saved BESCOM ID automatically — never typed twice</text>

      <!-- Saved Utility Cards -->
      <text x="${x + 32}" y="${y + 278}" font-family="${FONT}" font-size="16" font-weight="800" letter-spacing="1.4" fill="#94A3B8">SAVED HOUSEHOLD ACCOUNTS</text>

      <!-- BESCOM -->
      <rect x="${x + 28}" y="${y + 296}" width="${w - 56}" height="156" rx="22" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" stroke-width="1.4"/>
      <text x="${x + 52}" y="${y + 338}" font-family="${FONT}" font-size="23" font-weight="800" fill="#FFFFFF">BESCOM Electricity</text>
      <text x="${x + 52}" y="${y + 370}" font-family="${FONT}" font-size="17" font-weight="600" fill="#A7F3D0">Account ID: 4920184712  ·  Due 5th</text>
      <text x="${x + w - 52}" y="${y + 344}" text-anchor="end" font-family="${FONT}" font-size="28" font-weight="800" fill="#FFFFFF">₹1,840</text>
      <rect x="${x + 52}" y="${y + 390}" width="176" height="44" rx="22" fill="#0D9488"/>
      <text x="${x + 140}" y="${y + 418}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="800" fill="#FFFFFF">Copy ID &amp; Pay</text>
      <text x="${x + 246}" y="${y + 418}" font-family="${FONT}" font-size="15" font-weight="600" fill="#CBD5E1">Opens GPay / PhonePe / Bank</text>

      <!-- Indane LPG -->
      <rect x="${x + 28}" y="${y + 474}" width="${w - 56}" height="148" rx="22" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" stroke-width="1.4"/>
      <text x="${x + 52}" y="${y + 516}" font-family="${FONT}" font-size="23" font-weight="800" fill="#FFFFFF">Indane LPG Cylinder Refill</text>
      <text x="${x + 52}" y="${y + 548}" font-family="${FONT}" font-size="17" font-weight="600" fill="#A7F3D0">Consumer #71829401  ·  Official WhatsApp Bot</text>
      <rect x="${x + 52}" y="${y + 566}" width="276" height="42" rx="21" fill="rgba(16,185,129,0.22)" stroke="#34D399" stroke-width="1.2"/>
      <text x="${x + 190}" y="${y + 593}" text-anchor="middle" font-family="${FONT}" font-size="15.5" font-weight="800" fill="#FFFFFF">1-Tap Official WhatsApp Refill</text>

      <!-- Zero In-App Payments Trust Bar -->
      <rect x="${x + 28}" y="${y + 654}" width="${w - 56}" height="152" rx="22" fill="rgba(11, 59, 54, 0.85)" stroke="rgba(252, 211, 77, 0.42)" stroke-width="1.5"/>
      <text x="${x + 54}" y="${y + 700}" font-family="${FONT}" font-size="21" font-weight="800" fill="#FDE68A">Zero In-App Payments. 100% Control.</text>
      <text x="${x + 54}" y="${y + 736}" font-family="${FONT}" font-size="17" font-weight="500" fill="#ECFDF5">FamlyNest never touches your bank or UPI PIN.</text>
      <text x="${x + 54}" y="${y + 768}" font-family="${FONT}" font-size="17" font-weight="500" fill="#A7F3D0">You always pay directly in GPay, PhonePe, or your own bank.</text>
    `;
  }

  if (sceneId === '08_er_handover') {
    // Exact Option 3 Deep Forest-Teal + Crimson Badge ER Handover Mode
    return `
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="34" fill="rgba(11, 59, 54, 0.95)" stroke="rgba(252, 165, 165, 0.46)" stroke-width="2.2"/>
      <!-- Header band -->
      <rect x="${x}" y="${y}" width="${w}" height="108" rx="34" fill="#124E47"/>
      <rect x="${x}" y="${y + 74}" width="${w}" height="34" fill="#124E47"/>
      ${famlyTileSvg(x + 28, y + 32, 44)}
      <text x="${x + 86}" y="${y + 58}" font-family="${FONT}" font-size="23" font-weight="800" fill="#FFFFFF">FamlyNest · ER Handover</text>
      <text x="${x + 86}" y="${y + 82}" font-family="${FONT}" font-size="15" font-weight="600" fill="#A7F3D0">Show directly to triage doctor · Works offline</text>
      <rect x="${x + w - 166}" y="${y + 38}" width="138" height="34" rx="17" fill="#B91C1C"/>
      <text x="${x + w - 97}" y="${y + 60}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="800" fill="#FFFFFF">OFFLINE READY</text>

      <!-- Patient + Crimson Blood Group -->
      <rect x="${x + 28}" y="${y + 132}" width="${w - 56}" height="122" rx="22" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>
      <text x="${x + 52}" y="${y + 174}" font-family="${FONT}" font-size="28" font-weight="800" fill="#FFFFFF">Papa (Raghavendra)</text>
      <text x="${x + 52}" y="${y + 206}" font-family="${FONT}" font-size="17" font-weight="600" fill="#D1FAE5">68 yrs · Male · Hypertension · PIN 560038</text>
      <text x="${x + 52}" y="${y + 234}" font-family="${FONT}" font-size="15" font-weight="600" fill="#99F6E4">Insurance: Star Health Senior · Policy #SH-44910</text>
      <rect x="${x + w - 144}" y="${y + 146}" width="96" height="94" rx="18" fill="#B91C1C"/>
      <text x="${x + w - 96}" y="${y + 174}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="800" fill="#FECACA">BLOOD</text>
      <text x="${x + w - 96}" y="${y + 220}" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="900" fill="#FFFFFF">B+</text>

      <!-- Allergies (Critical Red Tint) -->
      <rect x="${x + 28}" y="${y + 274}" width="${w - 56}" height="92" rx="20" fill="rgba(185, 28, 28, 0.28)" stroke="rgba(252, 165, 165, 0.52)" stroke-width="1.5"/>
      <text x="${x + 50}" y="${y + 306}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.4" fill="#FCA5A5">CRITICAL ALLERGIES</text>
      <text x="${x + 50}" y="${y + 344}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">Sulfa Drugs (Severe)  ·  Penicillin</text>

      <!-- Active Meds -->
      <rect x="${x + 28}" y="${y + 384}" width="${w - 56}" height="106" rx="20" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
      <text x="${x + 50}" y="${y + 416}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.4" fill="#6EE7B7">ACTIVE MEDICATIONS</text>
      <text x="${x + 50}" y="${y + 450}" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Telma 40 mg (1-0-0) · Ecosprin 75 mg (0-1-0)</text>
      <text x="${x + 50}" y="${y + 476}" font-family="${FONT}" font-size="15" font-weight="600" fill="#A7F3D0">Verified from active prescription · Updated this week</text>

      <!-- Past Hospitalizations -->
      <rect x="${x + 28}" y="${y + 508}" width="${w - 56}" height="132" rx="20" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
      <text x="${x + 50}" y="${y + 540}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.4" fill="#FDE68A">PAST HOSPITALIZATIONS</text>
      <rect x="${x + w - 166}" y="${y + 522}" width="118" height="28" rx="14" fill="rgba(16,185,129,0.28)" stroke="#6EE7B7" stroke-width="1"/>
      <text x="${x + w - 107}" y="${y + 541}" text-anchor="middle" font-family="${FONT}" font-size="12" font-weight="800" fill="#FFFFFF">DISCHARGE</text>
      <text x="${x + 50}" y="${y + 576}" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Nov 2024 · Manipal Hospital, Old Airport Rd</text>
      <text x="${x + 50}" y="${y + 608}" font-family="${FONT}" font-size="16" font-weight="500" fill="#D1FAE5">BP spike observation (2 days) · Echo normal · Dr. R. Nair</text>

      <!-- Nearby ER & No-Login Share -->
      <rect x="${x + 28}" y="${y + 662}" width="276" height="62" rx="18" fill="#10B981"/>
      <text x="${x + 166}" y="${y + 700}" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="800" fill="#FFFFFF">Share No-Login ER Link</text>

      <rect x="${x + 322}" y="${y + 662}" width="276" height="62" rx="18" fill="#B91C1C"/>
      <text x="${x + 460}" y="${y + 700}" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="800" fill="#FFFFFF">Alert Family on WhatsApp</text>

      <text x="${x + w / 2}" y="${y + 792}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="600" fill="#A7F3D0">Nearby Reputed ER (560038): Manipal · Sakra · Apollo 1-Tap Call</text>
    `;
  }

  return '';
}

export function buildFreeOverlaySvg(sceneId, overlay) {
  if (overlay.kind === 'brand_reveal') {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="brandVeil" x1="38%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#062926" stop-opacity="0"/>
            <stop offset="46%" stop-color="#062926" stop-opacity="0.76"/>
            <stop offset="100%" stop-color="#062926" stop-opacity="0.93"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#brandVeil)"/>
        ${famlyTileSvg(1030, 278, 148)}
        <text x="1030" y="478" font-family="${FONT}" font-size="22" font-weight="800" letter-spacing="3.5" fill="#6EE7B7">${esc(overlay.kicker)}</text>
        <text x="1026" y="576" font-family="${FONT}" font-size="98" font-weight="800" letter-spacing="-2.5" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
        <text x="1030" y="646" font-family="${FONT}" font-size="35" font-weight="600" fill="#ECFDF5">${esc(overlay.tagline)}</text>
        <rect x="1030" y="692" width="568" height="58" rx="29" fill="rgba(16,185,129,0.22)" stroke="rgba(110,231,183,0.48)" stroke-width="1.8"/>
        <text x="1314" y="729" text-anchor="middle" font-family="${FONT}" font-size="23" font-weight="700" fill="#FFFFFF">${esc(overlay.sub)}</text>
      </svg>
    `;
  }

  if (overlay.kind === 'finale_card') {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="finBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#063B37" stop-opacity="0.93"/>
            <stop offset="55%" stop-color="#0B6B62" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="#119C7F" stop-opacity="0.92"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#finBg)"/>
        ${famlyTileSvg(W / 2 - 96, 192, 192)}
        <text x="${W / 2}" y="492" text-anchor="middle" font-family="${FONT}" font-size="116" font-weight="800" letter-spacing="-3" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
        <text x="${W / 2}" y="572" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="600" fill="#ECFDF5">${esc(overlay.tagline)}</text>
        <rect x="${W / 2 - 345}" y="636" width="690" height="60" rx="30" fill="rgba(255,255,255,0.14)" stroke="rgba(167,243,208,0.48)" stroke-width="1.8"/>
        <text x="${W / 2}" y="674" text-anchor="middle" font-family="${FONT}" font-size="25" font-weight="700" fill="#FFFFFF">${esc(overlay.sub)}</text>
        <rect x="${W / 2 - 220}" y="750" width="440" height="76" rx="38" fill="#FFFFFF"/>
        <text x="${W / 2}" y="798" text-anchor="middle" font-family="${FONT}" font-size="28" font-weight="800" fill="#0F766E">Start Your FamlyNest</text>
      </svg>
    `;
  }

  const isER = overlay.kind === 'er_card';
  const hasRightMockup = ['04_whatsapp_voice', '05_smart_cart_safety', '06_siblings_sync', '07_bills_bookings', '08_er_handover'].includes(sceneId);
  const bullets = overlay.bullets || (overlay.sub ? [overlay.sub] : []);
  const cardH = bullets.length >= 2 ? 236 : 196;
  const cardY = H - cardH - 64;
  const cardW = hasRightMockup ? 1100 : 980;
  const cardBg = isER ? 'rgba(11, 59, 54, 0.92)' : 'rgba(7, 27, 25, 0.84)';
  const cardStroke = isER ? 'rgba(252, 165, 165, 0.48)' : 'rgba(110, 231, 183, 0.36)';
  const kickerColor = isER ? '#FCA5A5' : '#6EE7B7';
  const accentColor = isER ? '#B91C1C' : '#10B981';

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="btmScrim" x1="0%" y1="55%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#041211" stop-opacity="0"/>
          <stop offset="100%" stop-color="#041211" stop-opacity="0.62"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${W}" height="${H}" fill="url(#btmScrim)"/>
      ${topWatermark()}
      ${buildFeatureMockup(sceneId)}

      <!-- Cinema lower-third card -->
      <rect x="60" y="${cardY}" width="${cardW}" height="${cardH}" rx="28" fill="${cardBg}" stroke="${cardStroke}" stroke-width="2"/>
      <rect x="60" y="${cardY + 26}" width="8" height="${cardH - 52}" rx="4" fill="${accentColor}"/>
      <text x="98" y="${cardY + 54}" font-family="${FONT}" font-size="18" font-weight="800" letter-spacing="1.8" fill="${kickerColor}">${esc(overlay.kicker)}</text>
      <text x="98" y="${cardY + 112}" font-family="${FONT}" font-size="44" font-weight="800" letter-spacing="-0.8" fill="#FFFFFF">${esc(overlay.headline)}</text>
      ${bullets
        .map(
          (line, idx) =>
            `<text x="98" y="${cardY + 158 + idx * 38}" font-family="${FONT}" font-size="23" font-weight="600" fill="#D1FAE5">${esc(line)}</text>`
        )
        .join('')}
    </svg>
  `;
}

export function renderFreeOverlayPng(sceneId, overlay, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const svg = buildFreeOverlaySvg(sceneId, overlay);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: W },
    font: { loadSystemFonts: true },
  });
  const png = resvg.render().asPng();
  fs.writeFileSync(outPath, png);
  return outPath;
}
