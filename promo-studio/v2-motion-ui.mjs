import { Resvg } from '@resvg/resvg-js';

export const W = 1920;
export const H = 1080;

const FONT = 'Segoe UI';
const RESVG_OPTS = {
  fitTo: { mode: 'width', value: W },
  font: {
    loadSystemFonts: false,
    fontFiles: [
      'C:/Windows/Fonts/segoeui.ttf',
      'C:/Windows/Fonts/segoeuib.ttf',
      'C:/Windows/Fonts/seguisb.ttf',
      'C:/Windows/Fonts/segoeuii.ttf',
    ],
    defaultFontFamily: 'Segoe UI',
  },
};

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function easeOutCubic(p) {
  const t = clamp01(p);
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(p) {
  const t = clamp01(p);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function seg(t, start, dur) {
  return clamp01((t - start) / Math.max(0.001, dur));
}

function fadeOut(t, totalDur, lead = 0.55) {
  if (t <= totalDur - lead) return 1;
  return clamp01((totalDur - t) / lead);
}

function vecCheck(cx, cy, r = 13, fill = '#10B981') {
  const p1x = (cx - r * 0.44).toFixed(1);
  const p1y = (cy + r * 0.02).toFixed(1);
  const p2x = (cx - r * 0.10).toFixed(1);
  const p2y = (cy + r * 0.36).toFixed(1);
  const p3x = (cx + r * 0.48).toFixed(1);
  const p3y = (cy - r * 0.32).toFixed(1);
  return `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>
    <polyline points="${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}" fill="none" stroke="#FFFFFF" stroke-width="${(r * 0.21).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>
  `;
}

/** Exact True Concept B FamlyNest vector mark inside teal-to-emerald squircle, with optional animated golden hearth glow */
function famlyTileSvg(x, y, size, pulse = 0) {
  const r = Math.round(size * 0.27);
  const inner = size * 0.78;
  const s = inner / 70;
  const tx = x + size / 2 - 50 * s;
  const ty = y + size / 2 - 50 * s;
  const gid = `fnTile_${Math.round(x)}_${Math.round(y)}_${Math.round(size)}`;
  const glowR = (3.9 + pulse * 4.5).toFixed(2);
  const glowOp = (0.18 + pulse * 0.26).toFixed(2);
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
      ${pulse > 0 ? `<circle cx="50" cy="50" r="${glowR}" fill="#FCD34D" fill-opacity="${glowOp}"/>` : ''}
      <circle cx="50" cy="50" r="3.9" fill="#FCD34D"/>
      <path d="M33.2 51.4 C32.2 48.2, 32.8 45.2, 35.4 43.2 L47.4 34.4 C49.0 33.2, 51.0 33.2, 52.6 34.4 L62.6 42.0 C64.4 43.4, 64.6 46.2, 62.6 48.4 L61.7 49.3 L51.6 41.3 C50.6 40.5, 49.4 40.5, 48.4 41.3 L33.2 51.4 Z" fill="#FFFFFF"/>
      <path d="M43.2 34.4 C38.5 32.8, 32.0 33.8, 27.2 37.8 C22.5 41.8, 21.6 48.8, 23.8 55.8 C27.2 65.8, 37.5 74.6, 47.2 79.4 C49.0 80.3, 51.0 80.3, 52.8 79.4 L58.6 75.7 C51.2 72.5, 42.8 66.8, 36.8 60.0 C31.6 54.0, 29.5 48.4, 30.2 44.5 C30.8 41.2, 34.6 38.8, 43.2 34.4 Z" fill="#FFFFFF"/>
      <path d="M56.8 34.4 C61.5 32.8, 68.0 33.8, 72.8 37.8 C77.5 41.8, 78.4 48.8, 76.2 55.8 C73.4 64.4, 67.6 70.2, 61.3 73.7 L53.2 70.6 C59.8 66.8, 65.4 61.6, 67.8 56.6 C62.0 61.4, 54.8 65.1, 48.6 65.4 C45.8 65.5, 44.7 62.9, 46.1 60.7 C47.1 59.1, 48.9 58.6, 51.4 58.1 C58.0 56.6, 64.2 52.2, 66.6 46.8 C67.5 44.6, 66.6 42.0, 64.2 40.0 L56.8 34.4 Z" fill="#B5F5D4"/>
    </g>
  `;
}

function topBadge(op = 1) {
  if (op <= 0.01) return '';
  return `
    <g opacity="${op.toFixed(3)}">
      <rect x="48" y="36" width="238" height="62" rx="31" fill="rgba(6, 26, 24, 0.64)" stroke="rgba(167, 243, 208, 0.28)" stroke-width="1.5"/>
      ${famlyTileSvg(58, 44, 46, 0)}
      <text x="118" y="76" font-family="${FONT}" font-size="26" font-weight="800" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
    </g>
  `;
}

function lowerThird(scene, t, totalDur, { wide = false, isER = false } = {}) {
  const pIn = easeOutCubic(seg(t, 0.65, 0.65));
  const pOut = fadeOut(t, totalDur, 0.50);
  const op = pIn * pOut;
  if (op <= 0.01) return '';
  const dy = (1 - pIn) * 28;
  const cardW = wide ? 1020 : 1096;
  const cardH = 198;
  const cardY = H - cardH - 58;
  const cardBg = isER ? 'rgba(11, 59, 54, 0.92)' : 'rgba(7, 27, 25, 0.84)';
  const cardStroke = isER ? 'rgba(252, 165, 165, 0.48)' : 'rgba(110, 231, 183, 0.36)';
  const kickerColor = isER ? '#FCA5A5' : '#6EE7B7';
  const accentColor = isER ? '#B91C1C' : '#10B981';
  const barH = Math.round((cardH - 52) * easeOutCubic(seg(t, 0.85, 0.65)));

  return `
    <g opacity="${op.toFixed(3)}" transform="translate(0, ${dy.toFixed(1)})">
      <rect x="60" y="${cardY}" width="${cardW}" height="${cardH}" rx="28" fill="${cardBg}" stroke="${cardStroke}" stroke-width="2"/>
      <rect x="60" y="${cardY + 26}" width="8" height="${Math.max(8, barH)}" rx="4" fill="${accentColor}"/>
      <text x="98" y="${cardY + 56}" font-family="${FONT}" font-size="18" font-weight="800" letter-spacing="1.7" fill="${kickerColor}">${esc(scene.kicker)}</text>
      <text x="98" y="${cardY + 114}" font-family="${FONT}" font-size="43" font-weight="800" letter-spacing="-0.8" fill="#FFFFFF">${esc(scene.headline)}</text>
      <text x="98" y="${cardY + 158}" font-family="${FONT}" font-size="22.5" font-weight="600" fill="#D1FAE5">${esc(scene.sub)}</text>
    </g>
  `;
}

function phoneShell(x, y, w, h, { title, sub, badge = '', bg = 'rgba(7, 29, 27, 0.91)', stroke = 'rgba(110, 231, 183, 0.38)', badgeBg = 'rgba(16,185,129,0.22)', badgeColor = '#6EE7B7', headerBg = '' }) {
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="34" fill="${bg}" stroke="${stroke}" stroke-width="2"/>
    ${headerBg ? `<rect x="${x}" y="${y}" width="${w}" height="106" rx="34" fill="${headerBg}"/><rect x="${x}" y="${y + 72}" width="${w}" height="34" fill="${headerBg}"/>` : `<rect x="${x + w / 2 - 58}" y="${y + 16}" width="116" height="6" rx="3" fill="rgba(255,255,255,0.22)"/>`}
    ${famlyTileSvg(x + 28, y + (headerBg ? 32 : 38), 44)}
    <text x="${x + 86}" y="${y + (headerBg ? 56 : 60)}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">${esc(title)}</text>
    <text x="${x + 86}" y="${y + (headerBg ? 80 : 83)}" font-family="${FONT}" font-size="15" font-weight="600" fill="#A7F3D0">${esc(sub)}</text>
    ${badge ? `
      <rect x="${x + w - 186}" y="${y + (headerBg ? 38 : 42)}" width="158" height="36" rx="18" fill="${badgeBg}" stroke="${badgeColor}" stroke-opacity="0.50" stroke-width="1.2"/>
      <text x="${x + w - 107}" y="${y + (headerBg ? 61 : 65)}" text-anchor="middle" font-family="${FONT}" font-size="13.5" font-weight="800" fill="${badgeColor}">${esc(badge)}</text>
    ` : ''}
    ${headerBg ? '' : `<line x1="${x + 28}" y1="${y + 104}" x2="${x + w - 28}" y2="${y + 104}" stroke="rgba(255,255,255,0.12)" stroke-width="1.2"/>`}
  `;
}

function buildFrameSvg(scene, t, totalDur) {
  const id = scene.id;

  // SCENE 2: ANIMATED BRAND REVEAL
  if (id === '02_brand_reveal') {
    const pVeil = easeOutCubic(seg(t, 1.3, 0.9)) * fadeOut(t, totalDur, 0.5);
    const pIcon = easeOutBack(seg(t, 1.65, 0.75));
    const pTitle = easeOutCubic(seg(t, 2.05, 0.65));
    const pSub = easeOutCubic(seg(t, 2.55, 0.65));
    const pPill = easeOutCubic(seg(t, 3.05, 0.65));
    const out = fadeOut(t, totalDur, 0.55);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.8);
    const cx = 1094;
    const cy = 352;
    const sc = (0.72 + 0.28 * pIcon).toFixed(4);

    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="brandVeil" x1="36%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#062926" stop-opacity="0"/>
            <stop offset="46%" stop-color="#062926" stop-opacity="0.78"/>
            <stop offset="100%" stop-color="#062926" stop-opacity="0.94"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#brandVeil)" opacity="${pVeil.toFixed(3)}"/>
        <g opacity="${(clamp01(pIcon) * out).toFixed(3)}" transform="translate(${cx}, ${cy}) scale(${sc}) translate(${-cx}, ${-cy})">
          ${famlyTileSvg(1020, 278, 148, pulse)}
        </g>
        <g opacity="${(pTitle * out).toFixed(3)}" transform="translate(0, ${((1 - pTitle) * 24).toFixed(1)})">
          <text x="1020" y="478" font-family="${FONT}" font-size="22" font-weight="800" letter-spacing="3.5" fill="#6EE7B7">${esc(scene.kicker)}</text>
          <text x="1016" y="576" font-family="${FONT}" font-size="98" font-weight="800" letter-spacing="-2.5" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
        </g>
        <g opacity="${(pSub * out).toFixed(3)}" transform="translate(0, ${((1 - pSub) * 20).toFixed(1)})">
          <text x="1020" y="646" font-family="${FONT}" font-size="35" font-weight="600" fill="#ECFDF5">${esc(scene.tagline)}</text>
        </g>
        <g opacity="${(pPill * out).toFixed(3)}" transform="translate(0, ${((1 - pPill) * 18).toFixed(1)})">
          <rect x="1020" y="692" width="568" height="58" rx="29" fill="rgba(16,185,129,0.24)" stroke="rgba(110,231,183,0.52)" stroke-width="1.8"/>
          <text x="1304" y="729" text-anchor="middle" font-family="${FONT}" font-size="23" font-weight="700" fill="#FFFFFF">${esc(scene.pill)}</text>
        </g>
      </svg>
    `;
  }

  // SCENE 8: EMOTIONAL PAYOFF & ANIMATED FINALE CARD
  if (id === '08_finale') {
    const finStart = Math.max(6.2, totalDur - 6.0);
    const pBg = easeOutCubic(seg(t, finStart, 0.95));
    const pIcon = easeOutBack(seg(t, finStart + 0.35, 0.75));
    const pBrand = easeOutCubic(seg(t, finStart + 0.65, 0.65));
    const pTag = easeOutCubic(seg(t, finStart + 1.05, 0.65));
    const pCta = easeOutCubic(seg(t, finStart + 1.45, 0.65));
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.6);
    const sc = (0.76 + 0.24 * pIcon).toFixed(4);
    const badgeOp = 1 - pBg;

    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="finBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#063B37" stop-opacity="0.96"/>
            <stop offset="55%" stop-color="#0B6B62" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#119C7F" stop-opacity="0.95"/>
          </linearGradient>
        </defs>
        ${topBadge(badgeOp * easeOutCubic(seg(t, 0.3, 0.6)))}
        <g opacity="${pBg.toFixed(3)}">
          <rect x="0" y="0" width="${W}" height="${H}" fill="url(#finBg)"/>
          <g opacity="${clamp01(pIcon).toFixed(3)}" transform="translate(${W / 2}, 288) scale(${sc}) translate(${-W / 2}, -288)">
            ${famlyTileSvg(W / 2 - 96, 192, 192, pulse)}
          </g>
          <g opacity="${pBrand.toFixed(3)}" transform="translate(0, ${((1 - pBrand) * 26).toFixed(1)})">
            <text x="${W / 2}" y="492" text-anchor="middle" font-family="${FONT}" font-size="116" font-weight="800" letter-spacing="-3" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
          </g>
          <g opacity="${pTag.toFixed(3)}" transform="translate(0, ${((1 - pTag) * 20).toFixed(1)})">
            <text x="${W / 2}" y="572" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="600" fill="#ECFDF5">${esc(scene.tagline)}</text>
            <rect x="${W / 2 - 345}" y="636" width="690" height="60" rx="30" fill="rgba(255,255,255,0.14)" stroke="rgba(167,243,208,0.48)" stroke-width="1.8"/>
            <text x="${W / 2}" y="674" text-anchor="middle" font-family="${FONT}" font-size="25" font-weight="700" fill="#FFFFFF">${esc(scene.pill)}</text>
          </g>
          <g opacity="${pCta.toFixed(3)}" transform="translate(0, ${((1 - pCta) * 18).toFixed(1)})">
            <rect x="${W / 2 - 220}" y="750" width="440" height="76" rx="38" fill="#FFFFFF"/>
            <text x="${W / 2}" y="798" text-anchor="middle" font-family="${FONT}" font-size="28" font-weight="800" fill="#0F766E">${esc(scene.cta)}</text>
          </g>
        </g>
      </svg>
    `;
  }

  // COMMON BASE FOR SCENES 1, 3, 4, 5, 6, 7
  const x = 1226;
  const y = 108;
  const w = 634;
  const h = 858;
  const pPanel = easeOutCubic(seg(t, 0.55, 0.70)) * fadeOut(t, totalDur, 0.50);
  const panelDx = (1 - easeOutCubic(seg(t, 0.55, 0.70))) * 46;

  let rightPanel = '';

  // SCENE 3: ANIMATED WHATSAPP VOICE WAVE -> STRUCTURED LIST -> GLOWING 7 LANGUAGES
  if (id === '03_whatsapp_magic') {
    const playProg = clamp01((t - 1.0) / 8.5);
    const activeBars = Math.floor(playProg * 24);
    const curSec = Math.min(14, Math.floor(playProg * 14));
    const waveBars = Array.from({ length: 24 }, (_, i) => {
      const env = 0.45 + 0.55 * Math.sin((i / 23) * Math.PI);
      const anim = 0.5 + 0.5 * Math.sin(t * 7.8 + i * 0.68) * Math.cos(t * 3.1 - i * 0.35);
      const bh = Math.round(10 + (12 + 34 * anim) * env);
      const active = i <= activeBars;
      return `<rect x="${x + 114 + i * 16}" y="${y + 206 - bh / 2}" width="7" height="${bh}" rx="3.5" fill="${active ? '#34D399' : 'rgba(255,255,255,0.26)'}"/>`;
    }).join('');

    const pQuote = easeOutCubic(seg(t, 1.8, 0.65));
    const pBeam = easeOutCubic(seg(t, 4.0, 0.75));
    const items = [
      { start: 4.8, tag: 'ACTIVE RX', tagBg: '#0F766E', title: 'Telma 40 mg Tablet (Strip of 15)', sub: "Matches Papa's active BP prescription" },
      { start: 5.5, tag: 'PRODUCE', tagBg: '#047857', title: 'Fresh Palak / Spinach · 2 kg', sub: 'Best local price matched · FirstClub' },
      { start: 6.2, tag: 'PANTRY', tagBg: '#047857', title: 'Low-Sodium Salt + Rolled Oats', sub: 'Flagged for automatic Rx safety check' },
    ];
    const itemsSvg = items.map((it, idx) => {
      const pi = easeOutCubic(seg(t, it.start, 0.55));
      const ry = y + 416 + idx * 108;
      return `
        <g opacity="${pi.toFixed(3)}" transform="translate(0, ${((1 - pi) * 20).toFixed(1)})">
          <rect x="${x + 28}" y="${ry}" width="${w - 56}" height="92" rx="20" fill="rgba(255,255,255,0.07)" stroke="rgba(110,231,183,0.22)" stroke-width="1.2"/>
          <rect x="${x + 48}" y="${ry + 18}" width="102" height="26" rx="13" fill="${it.tagBg}"/>
          <text x="${x + 99}" y="${ry + 36}" text-anchor="middle" font-family="${FONT}" font-size="12" font-weight="800" fill="#FFFFFF">${it.tag}</text>
          <text x="${x + 166}" y="${ry + 39}" font-family="${FONT}" font-size="20.5" font-weight="800" fill="#FFFFFF">${esc(it.title)}</text>
          <text x="${x + 48}" y="${ry + 72}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#A7F3D0">${esc(it.sub)}</text>
        </g>
      `;
    }).join('');

    const langs = ['English', 'Hindi', 'Hinglish', 'Kannada', 'Tamil', 'Telugu', 'Marathi'];
    const activeLangIdx = Math.floor(Math.max(0, t - 2.0) * 1.15) % langs.length;
    const langsSvg = langs.map((lang, i) => {
      const lx = x + 36 + i * 81;
      const isLit = i === activeLangIdx;
      return `
        <rect x="${lx}" y="${y + 762}" width="74" height="36" rx="18" fill="${isLit ? '#10B981' : 'rgba(255,255,255,0.08)'}"/>
        <text x="${lx + 37}" y="${y + 785}" text-anchor="middle" font-family="${FONT}" font-size="12.5" font-weight="800" fill="${isLit ? '#FFFFFF' : '#CBD5E1'}">${lang}</text>
      `;
    }).join('');

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, { title: 'WhatsApp Care Inbox', sub: 'Papa · +91 98450 •••••', badge: 'NO APP NEEDED' })}
        <rect x="${x + 28}" y="${y + 126}" width="${w - 56}" height="176" rx="22" fill="rgba(16, 185, 129, 0.15)" stroke="rgba(52, 211, 153, 0.40)" stroke-width="1.5"/>
        <text x="${x + 52}" y="${y + 158}" font-family="${FONT}" font-size="14.5" font-weight="800" letter-spacing="1.2" fill="#6EE7B7">PAPA'S WHATSAPP VOICE NOTE · 0:${String(curSec).padStart(2, '0')} / 0:14</text>
        <circle cx="${x + 76}" cy="${y + 206}" r="22" fill="#10B981"/>
        <polygon points="${x + 71},${y + 197} ${x + 71},${y + 215} ${x + 86},${y + 206}" fill="#FFFFFF"/>
        ${waveBars}
        <g opacity="${pQuote.toFixed(3)}">
          <text x="${x + 52}" y="${y + 276}" font-family="${FONT}" font-size="17.5" font-style="italic" font-weight="600" fill="#ECFDF5">"Beta, Telma 40, 2 kg palak, low-sodium salt aur oats bhej dena"</text>
        </g>
        <g opacity="${pBeam.toFixed(3)}">
          <rect x="${x + 114}" y="${y + 322}" width="406" height="38" rx="19" fill="rgba(252, 211, 77, 0.18)" stroke="rgba(252, 211, 77, 0.50)" stroke-width="1.3"/>
          <text x="${x + 317}" y="${y + 347}" text-anchor="middle" font-family="${FONT}" font-size="14.5" font-weight="800" fill="#FDE68A">STRUCTURED AUTOMATICALLY IN 2 SECONDS</text>
        </g>
        <text x="${x + 32}" y="${y + 398}" font-family="${FONT}" font-size="15.5" font-weight="800" letter-spacing="1.4" fill="#94A3B8">CLEAN LIST ON ARJUN'S PHONE</text>
        ${itemsSvg}
        <rect x="${x + 28}" y="${y + 750}" width="${w - 56}" height="60" rx="20" fill="rgba(16,185,129,0.12)" stroke="rgba(110,231,183,0.28)" stroke-width="1.2"/>
        ${langsSvg}
      </g>
    `;
  }

  // SCENE 4: LIVE AMBER ALERT -> TAP RIPPLE -> GREEN DOCTOR-SAFE SWAP MORPH!
  if (id === '04_medical_guardrail') {
    const pChip1 = easeOutCubic(seg(t, 1.1, 0.5));
    const pChip2 = easeOutCubic(seg(t, 1.7, 0.5));
    const pChip3 = easeOutCubic(seg(t, 2.3, 0.5));
    const pAlert = easeOutBack(seg(t, 4.2, 0.65));
    const tapStart = 11.4;
    const pTap = seg(t, tapStart, 0.7);
    const pMorph = easeOutCubic(seg(t, tapStart + 0.35, 0.65));
    const pulseAmber = 0.5 + 0.5 * Math.sin(t * 5.2);

    const pShield1 = easeOutCubic(seg(t, 13.0, 0.45));
    const pShield2 = easeOutCubic(seg(t, 13.7, 0.45));
    const pShield3 = easeOutCubic(seg(t, 14.4, 0.45));

    const alertOp = clamp01(pAlert) * (1 - pMorph);
    const safeOp = pMorph;

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, { title: 'Medical Context Guard', sub: "Papa's Cardiology Rx + Family Preferences", badge: 'RX GUARD ON' })}
        <!-- Context Chips -->
        <text x="${x + 32}" y="${y + 140}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.4" fill="#94A3B8">ACTIVE CARE PROFILE · PAPA</text>
        <g opacity="${pChip1.toFixed(3)}">
          <rect x="${x + 28}" y="${y + 156}" width="184" height="44" rx="22" fill="rgba(16,185,129,0.18)" stroke="rgba(110,231,183,0.42)" stroke-width="1.2"/>
          <text x="${x + 120}" y="${y + 183}" text-anchor="middle" font-family="${FONT}" font-size="14.5" font-weight="800" fill="#ECFDF5">Rx: Telma 40 (BP)</text>
        </g>
        <g opacity="${pChip2.toFixed(3)}">
          <rect x="${x + 224}" y="${y + 156}" width="188" height="44" rx="22" fill="rgba(239,68,68,0.18)" stroke="rgba(252,165,165,0.42)" stroke-width="1.2"/>
          <text x="${x + 318}" y="${y + 183}" text-anchor="middle" font-family="${FONT}" font-size="14.5" font-weight="800" fill="#FECACA">Allergy: Sulfa</text>
        </g>
        <g opacity="${pChip3.toFixed(3)}">
          <rect x="${x + 424}" y="${y + 156}" width="182" height="44" rx="22" fill="rgba(14,165,233,0.18)" stroke="rgba(125,211,252,0.42)" stroke-width="1.2"/>
          <text x="${x + 515}" y="${y + 183}" text-anchor="middle" font-family="${FONT}" font-size="14.5" font-weight="800" fill="#BAE6FD">Low-Na / Diabetic</text>
        </g>

        <!-- PHASE A: AMBER SAFETY CLASH CARD -->
        ${alertOp > 0.01 ? `
          <g opacity="${alertOp.toFixed(3)}" transform="translate(0, ${((1 - clamp01(pAlert)) * 28).toFixed(1)})">
            <rect x="${x + 28}" y="${y + 228}" width="${w - 56}" height="318" rx="26" fill="rgba(180, 83, 9, 0.28)" stroke="rgba(251, 191, 36, ${(0.52 + 0.38 * pulseAmber).toFixed(2)})" stroke-width="2.4"/>
            <rect x="${x + 52}" y="${y + 252}" width="318" height="32" rx="16" fill="#B45309"/>
            <text x="${x + 211}" y="${y + 273}" text-anchor="middle" font-family="${FONT}" font-size="13.5" font-weight="800" fill="#FEF3C7">POTASSIUM CAUTION · RX CLASH</text>
            <text x="${x + 52}" y="${y + 328}" font-family="${FONT}" font-size="27" font-weight="800" fill="#FFFFFF">Potassium Salt Lite × Telma 40</text>
            <text x="${x + 52}" y="${y + 364}" font-family="${FONT}" font-size="17.5" font-weight="600" fill="#FDE68A">Potassium-based salt substitutes can spike K+ levels</text>
            <text x="${x + 52}" y="${y + 390}" font-family="${FONT}" font-size="17.5" font-weight="600" fill="#FDE68A">when taken alongside ARB blood-pressure medicine.</text>
            <!-- Swap CTA Button -->
            <rect x="${x + 52}" y="${y + 432}" width="${w - 104}" height="76" rx="20" fill="#10B981" stroke="#A7F3D0" stroke-width="1.5"/>
            <text x="${x + w / 2}" y="${y + 478}" text-anchor="middle" font-family="${FONT}" font-size="21" font-weight="800" fill="#FFFFFF">Apply Doctor-Safe Swap (1 Tap)</text>
          </g>
        ` : ''}

        <!-- TAP RIPPLE ANIMATION -->
        ${pTap > 0 && pTap < 1 ? `
          <circle cx="${x + w / 2}" cy="${y + 470}" r="${(10 + pTap * 64).toFixed(1)}" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="${(1 - pTap).toFixed(2)}"/>
          <circle cx="${x + w / 2}" cy="${y + 470}" r="${(6 + pTap * 36).toFixed(1)}" fill="#FFFFFF" opacity="${((1 - pTap) * 0.45).toFixed(2)}"/>
        ` : ''}

        <!-- PHASE B: MORPHED GLOWING GREEN SAFE CARD -->
        ${safeOp > 0.01 ? `
          <g opacity="${safeOp.toFixed(3)}">
            <rect x="${x + 28}" y="${y + 228}" width="${w - 56}" height="318" rx="26" fill="rgba(16, 185, 129, 0.24)" stroke="#34D399" stroke-width="2.4"/>
            ${vecCheck(x + 82, y + 284, 24, '#10B981')}
            <text x="${x + 122}" y="${y + 280}" font-family="${FONT}" font-size="26" font-weight="800" fill="#FFFFFF">Doctor-Safe Swap Applied</text>
            <text x="${x + 122}" y="${y + 308}" font-family="${FONT}" font-size="16" font-weight="700" fill="#A7F3D0">Undo Anytime · Zero Clinical Risk</text>

            <rect x="${x + 52}" y="${y + 344}" width="${w - 104}" height="82" rx="18" fill="rgba(6, 26, 24, 0.56)" stroke="rgba(110,231,183,0.34)" stroke-width="1.2"/>
            <text x="${x + 76}" y="${y + 378}" font-family="${FONT}" font-size="19" font-weight="800" fill="#FFFFFF">Tata Iodized Salt (Low-Portion Guidance)</text>
            <text x="${x + 76}" y="${y + 408}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#6EE7B7">Safe with Papa's Telma 40 mg Cardiology Rx</text>

            <rect x="${x + 52}" y="${y + 448}" width="218" height="58" rx="29" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.28)" stroke-width="1.2"/>
            <text x="${x + 161}" y="${y + 484}" text-anchor="middle" font-family="${FONT}" font-size="16.5" font-weight="800" fill="#FFFFFF">Undo Swap Anytime</text>
            <rect x="${x + 288}" y="${y + 448}" width="268" height="58" rx="29" fill="#0F766E"/>
            <text x="${x + 422}" y="${y + 484}" text-anchor="middle" font-family="${FONT}" font-size="16.5" font-weight="800" fill="#FFFFFF">Proceed to Smart Split</text>
          </g>
        ` : ''}

        <!-- BOTTOM 3 VERIFICATION ROWS -->
        <text x="${x + 32}" y="${y + 592}" font-family="${FONT}" font-size="14.5" font-weight="800" letter-spacing="1.4" fill="#94A3B8">AUTOMATIC PRE-CHECKOUT GUARDRAILS</text>
        ${[
          { p: pShield1, title: 'Active Prescriptions Verified', sub: 'Telma 40 · Ecosprin 75 checked across all items' },
          { p: pShield2, title: 'Allergy & Dietary Guard Active', sub: 'Low-sodium & diabetic-friendly preferences enforced' },
          { p: pShield3, title: 'Doctor-Safe Alternatives Only', sub: 'Never auto-changes prescriptions without doctor' },
        ].map((r, i) => {
          const ry = y + 610 + i * 74;
          const op = (0.35 + 0.65 * r.p).toFixed(3);
          return `
            <g opacity="${op}">
              <rect x="${x + 28}" y="${ry}" width="${w - 56}" height="62" rx="16" fill="rgba(255,255,255,0.06)" stroke="rgba(110,231,183,${(0.14 + 0.32 * r.p).toFixed(2)})" stroke-width="1.2"/>
              ${vecCheck(x + 60, ry + 31, 13, r.p > 0.5 ? '#10B981' : '#334155')}
              <text x="${x + 88}" y="${ry + 28}" font-family="${FONT}" font-size="17.5" font-weight="800" fill="#FFFFFF">${esc(r.title)}</text>
              <text x="${x + 88}" y="${ry + 50}" font-family="${FONT}" font-size="14" font-weight="600" fill="#A7F3D0">${esc(r.sub)}</text>
            </g>
          `;
        }).join('')}
      </g>
    `;
  }

  // SCENE 5: SMART SPLIT CART + GENERIC SAVINGS + KAVYA SIBLING SYNC
  if (id === '05_smart_split_sync') {
    const stores = [
      { start: 1.2, name: 'Tata 1mg', tag: 'MEDICINES', items: 'Telma 40 + Ecosprin 75', price: '₹218', accent: '#10B981' },
      { start: 2.0, name: 'Amazon', tag: 'DAILY ESSENTIALS', items: 'Safe Iodized Salt + Rolled Oats', price: '₹276', accent: '#38BDF8' },
      { start: 2.8, name: 'FirstClub', tag: 'FRESH PRODUCE', items: 'Fresh Organic Palak · 2 kg', price: '₹68', accent: '#FBBF24' },
    ];
    const storesSvg = stores.map((s, i) => {
      const ps = easeOutCubic(seg(t, s.start, 0.55));
      const sy = y + 132 + i * 102;
      return `
        <g opacity="${ps.toFixed(3)}" transform="translate(${((1 - ps) * 28).toFixed(1)}, 0)">
          <rect x="${x + 28}" y="${sy}" width="${w - 56}" height="88" rx="20" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)" stroke-width="1.3"/>
          <rect x="${x + 28}" y="${sy + 18}" width="6" height="52" rx="3" fill="${s.accent}"/>
          <text x="${x + 54}" y="${sy + 38}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">${esc(s.name)}</text>
          <rect x="${x + 184}" y="${sy + 18}" width="144" height="24" rx="12" fill="rgba(255,255,255,0.10)"/>
          <text x="${x + 256}" y="${sy + 34}" text-anchor="middle" font-family="${FONT}" font-size="11.5" font-weight="800" fill="#D1FAE5">${s.tag}</text>
          <text x="${x + 54}" y="${sy + 68}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#CBD5E1">${esc(s.items)}</text>
          <text x="${x + w - 52}" y="${sy + 52}" text-anchor="end" font-family="${FONT}" font-size="27" font-weight="800" fill="#6EE7B7">${s.price}</text>
        </g>
      `;
    }).join('');

    const pSave = easeOutCubic(seg(t, 5.2, 0.65));
    const pOwn = easeOutCubic(seg(t, 8.2, 0.60));
    const pSib = easeOutBack(seg(t, 13.8, 0.70));

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, { title: 'Smart Split Cart', sub: 'Real pack prices · Best store per item', badge: 'ZERO MARKUP' })}
        ${storesSvg}

        <!-- Exact-Salt Generic Saving Card -->
        <g opacity="${pSave.toFixed(3)}" transform="translate(0, ${((1 - pSave) * 20).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 452}" width="${w - 56}" height="122" rx="22" fill="rgba(16, 185, 129, 0.18)" stroke="rgba(52, 211, 153, 0.48)" stroke-width="1.6"/>
          <text x="${x + 52}" y="${y + 486}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.2" fill="#6EE7B7">EXACT-SALT GENERIC SAVING · NEVER AUTO-SWAPPED</text>
          <text x="${x + 52}" y="${y + 522}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">Save ₹142/mo on Telmisartan 40 mg</text>
          <text x="${x + 52}" y="${y + 552}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#D1FAE5">1-Tap: Confirm with Dr. Sharma on WhatsApp</text>
        </g>

        <!-- Own Store Accounts Pill -->
        <g opacity="${pOwn.toFixed(3)}">
          <rect x="${x + 28}" y="${y + 594}" width="${w - 56}" height="56" rx="18" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>
          ${vecCheck(x + 60, y + 622, 13, '#10B981')}
          <text x="${x + 88}" y="${y + 628}" font-family="${FONT}" font-size="17" font-weight="800" fill="#FFFFFF">Checkout directly in your own store apps · Zero markup</text>
        </g>

        <!-- Sibling Sync Banner -->
        <g opacity="${clamp01(pSib).toFixed(3)}" transform="translate(0, ${((1 - clamp01(pSib)) * 28).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 672}" width="${w - 56}" height="148" rx="24" fill="rgba(14, 165, 233, 0.22)" stroke="rgba(56, 189, 248, 0.58)" stroke-width="2"/>
          <circle cx="${x + 80}" cy="${y + 746}" r="30" fill="#0284C7"/>
          <text x="${x + 80}" y="${y + 756}" text-anchor="middle" font-family="${FONT}" font-size="25" font-weight="800" fill="#FFFFFF">K</text>
          <text x="${x + 128}" y="${y + 732}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">Kavya is handling this request</text>
          <text x="${x + 128}" y="${y + 762}" font-family="${FONT}" font-size="16" font-weight="700" fill="#BAE6FD">Zero duplicate orders · Own private carts</text>
          <text x="${x + 128}" y="${y + 790}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="#E0F2FE">Shared monthly care budget synced live</text>
        </g>
      </g>
    `;
  }

  // SCENE 6: HEALTH BRAIN + 1-TAP DOCTOR VISIT PACK + BRIEF BILLS FLASH
  if (id === '06_health_brain') {
    const mods = [
      { start: 1.1, title: 'Active Prescriptions', sub: 'Cardiology Rx · Telma 40, Ecosprin 75' },
      { start: 1.9, title: 'WhatsApp Symptoms Timeline', sub: 'BP 128/82 · Mild dizziness logged Tuesday' },
      { start: 2.7, title: 'Lab Reports & Scans', sub: 'HbA1c 6.1% · Lipid Profile organized by member' },
    ];
    const modsSvg = mods.map((m, i) => {
      const pm = easeOutCubic(seg(t, m.start, 0.55));
      const my = y + 148 + i * 112;
      return `
        <g opacity="${pm.toFixed(3)}" transform="translate(0, ${((1 - pm) * 20).toFixed(1)})">
          <rect x="${x + 28}" y="${my}" width="${w - 56}" height="96" rx="20" fill="rgba(255,255,255,0.07)" stroke="rgba(110,231,183,0.26)" stroke-width="1.3"/>
          ${vecCheck(x + 64, my + 48, 16, '#10B981')}
          <text x="${x + 98}" y="${my + 42}" font-family="${FONT}" font-size="21" font-weight="800" fill="#FFFFFF">${esc(m.title)}</text>
          <text x="${x + 98}" y="${my + 72}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#A7F3D0">${esc(m.sub)}</text>
        </g>
      `;
    }).join('');

    const pPack = easeOutBack(seg(t, 4.4, 0.65));
    const pBills = easeOutCubic(seg(t, 7.6, 0.65));

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, { title: 'Health Brain · Papa', sub: 'Organized automatically per family member', badge: 'DOCTOR READY' })}
        <text x="${x + 32}" y="${y + 134}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.4" fill="#94A3B8">BUNDLED CLINICAL RECORD</text>
        ${modsSvg}

        <!-- 1-Tap Doctor Visit Pack CTA -->
        <g opacity="${clamp01(pPack).toFixed(3)}" transform="translate(0, ${((1 - clamp01(pPack)) * 22).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 498}" width="${w - 56}" height="106" rx="22" fill="#0F766E" stroke="#6EE7B7" stroke-width="1.8"/>
          ${vecCheck(x + 76, y + 551, 20, '#10B981')}
          <text x="${x + 114}" y="${y + 544}" font-family="${FONT}" font-size="23" font-weight="800" fill="#FFFFFF">1-Tap Doctor Visit Pack (PDF)</text>
          <text x="${x + 114}" y="${y + 574}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#D1FAE5">Ready to share before every clinic appointment</text>
        </g>

        <!-- Brief Monthly Bills & LPG Flash -->
        <g opacity="${pBills.toFixed(3)}" transform="translate(0, ${((1 - pBills) * 24).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 634}" width="${w - 56}" height="184" rx="22" fill="rgba(255,255,255,0.06)" stroke="rgba(252,211,77,0.42)" stroke-width="1.5"/>
          <text x="${x + 52}" y="${y + 670}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.3" fill="#FDE68A">PLUS · MONTHLY BILLS &amp; LPG REFILLS</text>
          <text x="${x + 52}" y="${y + 706}" font-family="${FONT}" font-size="20.5" font-weight="800" fill="#FFFFFF">BESCOM Electricity · Indane LPG Saved IDs</text>
          <text x="${x + 52}" y="${y + 738}" font-family="${FONT}" font-size="16" font-weight="600" fill="#D1FAE5">Tracked calmly in their own Bills tab — never typed twice.</text>
          <rect x="${x + 52}" y="${y + 758}" width="370" height="38" rx="19" fill="rgba(16,185,129,0.20)"/>
          <text x="${x + 237}" y="${y + 782}" text-anchor="middle" font-family="${FONT}" font-size="14.5" font-weight="800" fill="#A7F3D0">Zero in-app payments · Pay via your own UPI app</text>
        </g>
      </g>
    `;
  }

  // SCENE 7: DEEP FOREST-TEAL ER HANDOVER MODE + LIVE "COPIED!" LINK ANIMATION
  if (id === '07_er_handover') {
    const pulseER = 0.5 + 0.5 * Math.sin(t * 4.5);
    const pBlood = easeOutBack(seg(t, 1.2, 0.55));
    const pR1 = easeOutCubic(seg(t, 2.0, 0.50));
    const pR2 = easeOutCubic(seg(t, 2.7, 0.50));
    const pR3 = easeOutCubic(seg(t, 3.4, 0.50));
    const copyAt = 10.6;
    const pTap = seg(t, copyAt, 0.65);
    const pCopied = easeOutCubic(seg(t, copyAt + 0.25, 0.45));

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, {
          title: 'FamlyNest · ER Handover',
          sub: 'Show directly to triage doctor · Works offline',
          badge: 'OFFLINE READY',
          bg: 'rgba(11, 59, 54, 0.96)',
          headerBg: '#124E47',
          stroke: 'rgba(252, 165, 165, 0.48)',
          badgeBg: `rgba(185, 28, 28, ${(0.82 + 0.18 * pulseER).toFixed(2)})`,
          badgeColor: '#FFFFFF',
        })}

        <!-- Patient + Crimson Blood B+ -->
        <rect x="${x + 28}" y="${y + 130}" width="${w - 56}" height="122" rx="22" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>
        <text x="${x + 52}" y="${y + 172}" font-family="${FONT}" font-size="27" font-weight="800" fill="#FFFFFF">Papa (Raghavendra)</text>
        <text x="${x + 52}" y="${y + 204}" font-family="${FONT}" font-size="16.5" font-weight="600" fill="#D1FAE5">68 yrs · Male · Hypertension · PIN 560038</text>
        <text x="${x + 52}" y="${y + 232}" font-family="${FONT}" font-size="15" font-weight="600" fill="#99F6E4">Insurance: Star Health Senior · #SH-44910</text>
        <g opacity="${clamp01(pBlood).toFixed(3)}">
          <rect x="${x + w - 144}" y="${y + 144}" width="96" height="94" rx="18" fill="#B91C1C"/>
          <text x="${x + w - 96}" y="${y + 172}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="800" fill="#FECACA">BLOOD</text>
          <text x="${x + w - 96}" y="${y + 218}" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="900" fill="#FFFFFF">B+</text>
        </g>

        <!-- Allergies -->
        <g opacity="${pR1.toFixed(3)}" transform="translate(0, ${((1 - pR1) * 18).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 272}" width="${w - 56}" height="92" rx="20" fill="rgba(185, 28, 28, 0.30)" stroke="rgba(252, 165, 165, 0.55)" stroke-width="1.6"/>
          <text x="${x + 50}" y="${y + 304}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.4" fill="#FCA5A5">CRITICAL ALLERGIES</text>
          <text x="${x + 50}" y="${y + 342}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">Sulfa Drugs (Severe)  ·  Penicillin</text>
        </g>

        <!-- Active Meds -->
        <g opacity="${pR2.toFixed(3)}" transform="translate(0, ${((1 - pR2) * 18).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 382}" width="${w - 56}" height="106" rx="20" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
          <text x="${x + 50}" y="${y + 414}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.4" fill="#6EE7B7">ACTIVE MEDICATIONS</text>
          <text x="${x + 50}" y="${y + 448}" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Telma 40 mg (1-0-0) · Ecosprin 75 mg (0-1-0)</text>
          <text x="${x + 50}" y="${y + 474}" font-family="${FONT}" font-size="15" font-weight="600" fill="#A7F3D0">Verified from Cardiology Rx · Always cached offline</text>
        </g>

        <!-- Past Hospitalizations -->
        <g opacity="${pR3.toFixed(3)}" transform="translate(0, ${((1 - pR3) * 18).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 506}" width="${w - 56}" height="132" rx="20" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
          <text x="${x + 50}" y="${y + 538}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.4" fill="#FDE68A">PAST HOSPITALIZATIONS</text>
          <rect x="${x + w - 166}" y="${y + 520}" width="118" height="28" rx="14" fill="rgba(16,185,129,0.28)" stroke="#6EE7B7" stroke-width="1"/>
          <text x="${x + w - 107}" y="${y + 539}" text-anchor="middle" font-family="${FONT}" font-size="12" font-weight="800" fill="#FFFFFF">DISCHARGE</text>
          <text x="${x + 50}" y="${y + 574}" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Nov 2024 · Manipal Hospital, Bengaluru</text>
          <text x="${x + 50}" y="${y + 606}" font-family="${FONT}" font-size="16" font-weight="500" fill="#D1FAE5">BP spike observation (2 days) · Echo normal · Dr. R. Nair</text>
        </g>

        <!-- LIVE ANIMATED NO-LOGIN SHAREABLE ER LINK BUTTON -->
        <rect x="${x + 28}" y="${y + 664}" width="${w - 56}" height="74" rx="20" fill="${pCopied > 0.5 ? '#10B981' : '#0F766E'}" stroke="${pCopied > 0.5 ? '#A7F3D0' : 'rgba(110,231,183,0.50)'}" stroke-width="1.8"/>
        ${pCopied > 0.5
          ? `${vecCheck(x + 114, y + 701, 16, '#065F46')}<text x="${x + 344}" y="${y + 709}" text-anchor="middle" font-family="${FONT}" font-size="20.5" font-weight="800" fill="#FFFFFF">No-Login Shareable ER Link — Copied!</text>`
          : `<text x="${x + w / 2}" y="${y + 709}" text-anchor="middle" font-family="${FONT}" font-size="20.5" font-weight="800" fill="#FFFFFF">Share No-Login ER Link with Doctor</text>`}
        ${pTap > 0 && pTap < 1 ? `<circle cx="${x + w / 2}" cy="${y + 701}" r="${(12 + pTap * 58).toFixed(1)}" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="${(1 - pTap).toFixed(2)}"/>` : ''}

        <text x="${x + w / 2}" y="${y + 796}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="600" fill="#A7F3D0">Nearby ER (560038): Manipal · Sakra · Apollo 1-Tap Call</text>
      </g>
    `;
  }

  const isER = id === '07_er_handover';
  const hasPanel = Boolean(rightPanel);

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="btmScrim" x1="0%" y1="58%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#041211" stop-opacity="0"/>
          <stop offset="100%" stop-color="#041211" stop-opacity="0.62"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${W}" height="${H}" fill="url(#btmScrim)"/>
      ${topBadge(easeOutCubic(seg(t, 0.3, 0.5)) * fadeOut(t, totalDur, 0.45))}
      ${rightPanel}
      ${lowerThird(scene, t, totalDur, { wide: !hasPanel, isER })}
    </svg>
  `;
}

export function renderFrameRgba(scene, tSec, totalDurSec) {
  const svg = buildFrameSvg(scene, tSec, totalDurSec);
  const resvg = new Resvg(svg, RESVG_OPTS);
  return resvg.render().pixels; // Uint8Array (1920 * 1080 * 4)
}

export function renderFramePng(scene, tSec, totalDurSec) {
  const svg = buildFrameSvg(scene, tSec, totalDurSec);
  const resvg = new Resvg(svg, RESVG_OPTS);
  return resvg.render().asPng();
}
