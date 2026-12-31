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

function vecWarn(cx, cy, r = 13, fill = '#F59E0B') {
  return `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>
    <rect x="${(cx - r * 0.12).toFixed(1)}" y="${(cy - r * 0.48).toFixed(1)}" width="${(r * 0.24).toFixed(1)}" height="${(r * 0.56).toFixed(1)}" rx="${(r * 0.12).toFixed(1)}" fill="#FFFFFF"/>
    <circle cx="${cx}" cy="${(cy + r * 0.36).toFixed(1)}" r="${(r * 0.15).toFixed(1)}" fill="#FFFFFF"/>
  `;
}

/** Exact True Concept B FamlyNest vector mark inside teal-to-emerald squircle */
function famlyTileSvg(x, y, size, pulse = 0) {
  const r = Math.round(size * 0.27);
  const inner = size * 0.78;
  const s = inner / 70;
  const tx = x + size / 2 - 50 * s;
  const ty = y + size / 2 - 50 * s;
  const gid = `fnTile_${Math.round(x)}_${Math.round(y)}_${Math.round(size)}`;
  const glowR = (3.9 + pulse * 4.5).toFixed(2);
  const glowOp = (0.18 + pulse * 0.28).toFixed(2);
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

function topBadge(op = 1, label = '') {
  if (op <= 0.01) return '';
  if (label) {
    return `
      <g opacity="${op.toFixed(3)}">
        <rect x="48" y="36" width="330" height="54" rx="27" fill="rgba(12, 18, 28, 0.72)" stroke="rgba(251, 191, 36, 0.38)" stroke-width="1.5"/>
        <circle cx="76" cy="63" r="6" fill="#F59E0B"/>
        <text x="96" y="69" font-family="${FONT}" font-size="16" font-weight="800" letter-spacing="1.6" fill="#FEF3C7">${esc(label)}</text>
      </g>
    `;
  }
  return `
    <g opacity="${op.toFixed(3)}">
      <rect x="48" y="36" width="238" height="62" rx="31" fill="rgba(6, 26, 24, 0.66)" stroke="rgba(167, 243, 208, 0.30)" stroke-width="1.5"/>
      ${famlyTileSvg(58, 44, 46, 0)}
      <text x="118" y="76" font-family="${FONT}" font-size="26" font-weight="800" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
    </g>
  `;
}

function lowerThird(scene, t, totalDur, { isProblem = false, isER = false } = {}) {
  const pIn = easeOutCubic(seg(t, 0.65, 0.65));
  const pOut = fadeOut(t, totalDur, 0.50);
  const op = pIn * pOut;
  if (op <= 0.01) return '';
  const dy = (1 - pIn) * 28;
  const cardW = 1110;
  const cardH = 196;
  const cardY = H - cardH - 54;
  const cardBg = isER
    ? 'rgba(11, 59, 54, 0.92)'
    : isProblem
    ? 'rgba(15, 23, 36, 0.86)'
    : 'rgba(7, 27, 25, 0.86)';
  const cardStroke = isER
    ? 'rgba(252, 165, 165, 0.48)'
    : isProblem
    ? 'rgba(251, 191, 36, 0.38)'
    : 'rgba(110, 231, 183, 0.36)';
  const kickerColor = isER ? '#FCA5A5' : isProblem ? '#FCD34D' : '#6EE7B7';
  const accentColor = isER ? '#B91C1C' : isProblem ? '#F59E0B' : '#10B981';
  const subColor = isProblem ? '#E2E8F0' : '#D1FAE5';
  const barH = Math.round((cardH - 52) * easeOutCubic(seg(t, 0.85, 0.65)));

  return `
    <g opacity="${op.toFixed(3)}" transform="translate(0, ${dy.toFixed(1)})">
      <rect x="56" y="${cardY}" width="${cardW}" height="${cardH}" rx="28" fill="${cardBg}" stroke="${cardStroke}" stroke-width="2"/>
      <rect x="56" y="${cardY + 26}" width="8" height="${Math.max(8, barH)}" rx="4" fill="${accentColor}"/>
      <text x="94" y="${cardY + 56}" font-family="${FONT}" font-size="17.5" font-weight="800" letter-spacing="1.6" fill="${kickerColor}">${esc(scene.kicker)}</text>
      <text x="94" y="${cardY + 114}" font-family="${FONT}" font-size="42" font-weight="800" letter-spacing="-0.8" fill="#FFFFFF">${esc(scene.headline)}</text>
      <text x="94" y="${cardY + 158}" font-family="${FONT}" font-size="21.5" font-weight="600" fill="${subColor}">${esc(scene.sub)}</text>
    </g>
  `;
}

function phoneShell(
  x,
  y,
  w,
  h,
  {
    title,
    sub,
    badge = '',
    bg = 'rgba(7, 29, 27, 0.92)',
    stroke = 'rgba(110, 231, 183, 0.38)',
    badgeBg = 'rgba(16,185,129,0.22)',
    badgeColor = '#6EE7B7',
    headerBg = '',
    useBrandMark = true,
  }
) {
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="34" fill="${bg}" stroke="${stroke}" stroke-width="2"/>
    ${
      headerBg
        ? `<rect x="${x}" y="${y}" width="${w}" height="106" rx="34" fill="${headerBg}"/><rect x="${x}" y="${y + 72}" width="${w}" height="34" fill="${headerBg}"/>`
        : `<rect x="${x + w / 2 - 58}" y="${y + 16}" width="116" height="6" rx="3" fill="rgba(255,255,255,0.22)"/>`
    }
    ${useBrandMark ? famlyTileSvg(x + 28, y + (headerBg ? 32 : 38), 44) : vecWarn(x + 50, y + 60, 22, '#F59E0B')}
    <text x="${x + 86}" y="${y + (headerBg ? 56 : 60)}" font-family="${FONT}" font-size="21.5" font-weight="800" fill="#FFFFFF">${esc(title)}</text>
    <text x="${x + 86}" y="${y + (headerBg ? 80 : 83)}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="${useBrandMark ? '#A7F3D0' : '#FDE68A'}">${esc(sub)}</text>
    ${
      badge
        ? `
      <rect x="${x + w - 186}" y="${y + (headerBg ? 38 : 42)}" width="158" height="36" rx="18" fill="${badgeBg}" stroke="${badgeColor}" stroke-opacity="0.50" stroke-width="1.2"/>
      <text x="${x + w - 107}" y="${y + (headerBg ? 61 : 65)}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="800" fill="${badgeColor}">${esc(badge)}</text>
    `
        : ''
    }
    ${headerBg ? '' : `<line x1="${x + 28}" y1="${y + 104}" x2="${x + w - 28}" y2="${y + 104}" stroke="rgba(255,255,255,0.12)" stroke-width="1.2"/>`}
  `;
}

function buildFrameSvg(scene, t, totalDur) {
  const id = scene.id;

  // SCENE 3: ANIMATED BRAND REVEAL
  if (id === '03_brand_reveal') {
    const pVeil = easeOutCubic(seg(t, 1.0, 0.85)) * fadeOut(t, totalDur, 0.5);
    const pIcon = easeOutBack(seg(t, 1.35, 0.75));
    const pTitle = easeOutCubic(seg(t, 1.75, 0.65));
    const pSub = easeOutCubic(seg(t, 2.25, 0.65));
    const pPill = easeOutCubic(seg(t, 2.75, 0.65));
    const out = fadeOut(t, totalDur, 0.55);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.8);
    const cx = 1094;
    const cy = 352;
    const sc = (0.72 + 0.28 * pIcon).toFixed(4);

    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="brandVeil" x1="34%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#062926" stop-opacity="0"/>
            <stop offset="44%" stop-color="#062926" stop-opacity="0.80"/>
            <stop offset="100%" stop-color="#062926" stop-opacity="0.95"/>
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
          <rect x="1020" y="692" width="576" height="58" rx="29" fill="rgba(16,185,129,0.24)" stroke="rgba(110,231,183,0.52)" stroke-width="1.8"/>
          <text x="1308" y="729" text-anchor="middle" font-family="${FONT}" font-size="23" font-weight="700" fill="#FFFFFF">${esc(scene.pill)}</text>
        </g>
      </svg>
    `;
  }

  // SCENE 9: EMOTIONAL PAYOFF & ANIMATED FINALE CARD
  if (id === '09_reunion_finale') {
    const finStart = Math.max(6.8, totalDur - 5.6);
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
            <rect x="${W / 2 - 350}" y="636" width="700" height="60" rx="30" fill="rgba(255,255,255,0.14)" stroke="rgba(167,243,208,0.48)" stroke-width="1.8"/>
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

  // RIGHT-SIDE ANIMATED GLASS PANEL COORDS (keeps left 62% wide open for Indian cast faces!)
  const x = 1226;
  const y = 96;
  const w = 638;
  const h = 884;
  const pPanel = easeOutCubic(seg(t, 0.50, 0.70)) * fadeOut(t, totalDur, 0.50);
  const panelDx = (1 - easeOutCubic(seg(t, 0.50, 0.70))) * 46;
  let rightPanel = '';

  // SCENE 1: PURE HUMAN CINEMA OPENING — POETIC STORY CARDS (NO TECH PHONE BOX!)
  if (id === '01_modern_paradox') {
    const pVeil = easeOutCubic(seg(t, 0.7, 0.9));
    const pills = [
      { label: 'Groceries', dx: 0, dy: 0, pw: 186, t0: 11.1 },
      { label: 'Medicines', dx: 204, dy: 0, pw: 194, t0: 11.5 },
      { label: 'Deliveries', dx: 416, dy: 0, pw: 192, t0: 11.9 },
      { label: 'Doctors & Labs', dx: 0, dy: 64, pw: 200, t0: 12.3 },
      { label: 'Bills & Bookings', dx: 214, dy: 64, pw: 204, t0: 12.7 },
      { label: 'Family Chats', dx: 432, dy: 64, pw: 176, t0: 13.1 },
    ];
    const pillsSvg = pills
      .map((pl) => {
        const pp = easeOutCubic(seg(t, pl.t0, 0.55));
        const px = x + 18 + pl.dx;
        const py = y + 206 + pl.dy;
        const pw = pl.pw;
        return `
          <g opacity="${pp.toFixed(3)}" transform="translate(0, ${((1 - pp) * 14).toFixed(1)})">
            <rect x="${px}" y="${py}" width="${pw}" height="48" rx="24" fill="rgba(15, 23, 36, 0.74)" stroke="rgba(251, 191, 36, 0.42)" stroke-width="1.4"/>
            <text x="${px + pw / 2}" y="${py + 30}" text-anchor="middle" font-family="${FONT}" font-size="16.5" font-weight="700" fill="#FEF3C7">${esc(pl.label)}</text>
          </g>
        `;
      })
      .join('');

    // Beat-locked to exact spoken cues: Papa & Amma (0.3s) -> Arjun (4.28s) -> Kavya (7.62s) -> Ten apps (10.97s)
    const pHead = easeOutCubic(seg(t, 0.6, 0.65));
    const pStory1 = easeOutCubic(seg(t, 0.8, 0.60));
    const pStory2 = easeOutCubic(seg(t, 4.1, 0.60));
    const pStory3 = easeOutCubic(seg(t, 7.4, 0.60));

    rightPanel = `
      <g opacity="${(pPanel * pVeil).toFixed(3)}">
        <defs>
          <linearGradient id="storyVeil1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#07111C" stop-opacity="0"/>
            <stop offset="28%" stop-color="#07111C" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#07111C" stop-opacity="0.90"/>
          </linearGradient>
        </defs>
        <rect x="1140" y="0" width="780" height="${H}" fill="url(#storyVeil1)"/>

        <g opacity="${pHead.toFixed(3)}" transform="translate(0, ${((1 - pHead) * 18).toFixed(1)})">
          <text x="${x + 18}" y="${y + 114}" font-family="${FONT}" font-size="16" font-weight="800" letter-spacing="2.4" fill="#FCD34D">DISTANCE &amp; TOO MANY APPS</text>
          <text x="${x + 18}" y="${y + 168}" font-family="${FONT}" font-size="36" font-weight="800" letter-spacing="-0.6" fill="#FFFFFF">One family. Three places. Ten apps.</text>
        </g>

        ${pillsSvg}

        <!-- Three Human Lives Stretched Across Distance -->
        <g opacity="${pStory1.toFixed(3)}" transform="translate(0, ${((1 - pStory1) * 18).toFixed(1)})">
          <rect x="${x + 18}" y="${y + 394}" width="${w - 30}" height="106" rx="22" fill="rgba(255,255,255,0.07)" stroke="rgba(251,191,36,0.38)" stroke-width="1.4"/>
          <text x="${x + 44}" y="${y + 432}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.6" fill="#FCD34D">PAPA &amp; AMMA · BACK HOME IN INDIA</text>
          <text x="${x + 44}" y="${y + 470}" font-family="${FONT}" font-size="19.5" font-weight="700" fill="#FFFFFF">Overwhelmed by 10 apps — hesitant to trouble the kids</text>
        </g>

        <g opacity="${pStory2.toFixed(3)}" transform="translate(0, ${((1 - pStory2) * 18).toFixed(1)})">
          <rect x="${x + 18}" y="${y + 522}" width="${w - 30}" height="106" rx="22" fill="rgba(255,255,255,0.07)" stroke="rgba(125,211,252,0.38)" stroke-width="1.4"/>
          <text x="${x + 44}" y="${y + 560}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.6" fill="#7DD3FC">ARJUN · BUSY LIFE IN BENGALURU</text>
          <text x="${x + 44}" y="${y + 598}" font-family="${FONT}" font-size="19.5" font-weight="700" fill="#FFFFFF">Long workdays, wanting to handle every small need</text>
        </g>

        <g opacity="${pStory3.toFixed(3)}" transform="translate(0, ${((1 - pStory3) * 18).toFixed(1)})">
          <rect x="${x + 18}" y="${y + 650}" width="${w - 30}" height="106" rx="22" fill="rgba(255,255,255,0.07)" stroke="rgba(216,180,254,0.38)" stroke-width="1.4"/>
          <text x="${x + 44}" y="${y + 688}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.6" fill="#D8B4FE">KAVYA · OCEANS AWAY ABROAD</text>
          <text x="${x + 44}" y="${y + 726}" font-family="${FONT}" font-size="19.5" font-weight="700" fill="#FFFFFF">Awake past midnight, wishing distance didn't block care</text>
        </g>
      </g>
    `;
  }

  // SCENE 2: PURE EDITORIAL HUMAN GAPS STORYTELLING (NON-TECHNICAL, EMOTIONAL THESIS)
  if (id === '02_real_gaps') {
    const gaps = [
      {
        t0: 0.9,
        num: '01',
        title: 'Everyday shopping & refill chats get buried',
        sub: 'Groceries, staples & medicine requests vanish in noisy groups',
        accent: '#F59E0B',
      },
      {
        t0: 4.0,
        num: '02',
        title: 'Shopping apps don\'t know Papa\'s health',
        sub: 'Unsafe foods, wrong diets or confusing strips slip through',
        accent: '#F87171',
      },
      {
        t0: 7.2,
        num: '03',
        title: 'Siblings guess across time zones',
        sub: 'Wondering who handled what — and paying more than needed',
        accent: '#7DD3FC',
      },
    ];
    const gapsSvg = gaps
      .map((g, idx) => {
        const pg = easeOutCubic(seg(t, g.t0, 0.65));
        const gy = y + 148 + idx * 166;
        return `
          <g opacity="${pg.toFixed(3)}" transform="translate(0, ${((1 - pg) * 20).toFixed(1)})">
            <rect x="${x + 18}" y="${gy}" width="${w - 30}" height="142" rx="22" fill="rgba(15, 23, 36, 0.78)" stroke="rgba(255,255,255,0.16)" stroke-width="1.4"/>
            <text x="${x + 46}" y="${gy + 52}" font-family="${FONT}" font-size="26" font-weight="900" fill="${g.accent}">${g.num}</text>
            <text x="${x + 96}" y="${gy + 54}" font-family="${FONT}" font-size="24" font-weight="800" fill="#FFFFFF">${esc(g.title)}</text>
            <text x="${x + 96}" y="${gy + 96}" font-family="${FONT}" font-size="17" font-weight="600" fill="#CBD5E1">${esc(g.sub)}</text>
          </g>
        `;
      })
      .join('');

    const pThesis = easeOutCubic(seg(t, 10.6, 0.75));

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}">
        <defs>
          <linearGradient id="storyVeil2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#07111C" stop-opacity="0"/>
            <stop offset="28%" stop-color="#07111C" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#07111C" stop-opacity="0.90"/>
          </linearGradient>
        </defs>
        <rect x="1140" y="0" width="780" height="${H}" fill="url(#storyVeil2)"/>
        <text x="${x + 18}" y="${y + 112}" font-family="${FONT}" font-size="16" font-weight="800" letter-spacing="2.4" fill="#FCA5A5">WHY FAMILIES STILL STRUGGLE</text>
        ${gapsSvg}
        <g opacity="${pThesis.toFixed(3)}" transform="translate(0, ${((1 - pThesis) * 20).toFixed(1)})">
          <rect x="${x + 18}" y="${y + 662}" width="${w - 30}" height="170" rx="24" fill="rgba(16, 185, 129, 0.18)" stroke="rgba(110, 231, 183, 0.52)" stroke-width="1.8"/>
          <text x="${x + 46}" y="${y + 706}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.6" fill="#6EE7B7">HOW DISTANCE IS OVERCOME</text>
          <text x="${x + 46}" y="${y + 752}" font-family="${FONT}" font-size="25.5" font-weight="800" fill="#FFFFFF">Distance shouldn't block family care.</text>
          <text x="${x + 46}" y="${y + 792}" font-family="${FONT}" font-size="25.5" font-weight="800" fill="#A7F3D0">Families needed one calm bridge home.</text>
        </g>
      </g>
    `;
  }

  // SCENE 4: MOAT 1 — WHATSAPP-FIRST IN 8 INDIAN LANGUAGES (INCL. TULU)
  if (id === '04_whatsapp_first') {
    const playProg = clamp01((t - 0.8) / 8.0);
    const activeBars = Math.floor(playProg * 24);
    const curSec = Math.min(12, Math.floor(playProg * 12));
    const waveBars = Array.from({ length: 24 }, (_, i) => {
      const env = 0.45 + 0.55 * Math.sin((i / 23) * Math.PI);
      const anim = 0.5 + 0.5 * Math.sin(t * 7.8 + i * 0.68) * Math.cos(t * 3.1 - i * 0.35);
      const bh = Math.round(10 + (12 + 34 * anim) * env);
      const active = i <= activeBars;
      return `<rect x="${x + 114 + i * 16}" y="${y + 206 - bh / 2}" width="7" height="${bh}" rx="3.5" fill="${active ? '#34D399' : 'rgba(255,255,255,0.26)'}"/>`;
    }).join('');

    const pQuote = easeOutCubic(seg(t, 1.4, 0.65));
    const pBeam = easeOutCubic(seg(t, 3.6, 0.70));
    const items = [
      { start: 3.4, tag: 'FRESH', tagBg: '#047857', title: 'Fresh Palak, Tomatoes & Fruits', sub: 'Matched to quick-commerce stores · Best price' },
      { start: 4.1, tag: 'GROCERY', tagBg: '#0284C7', title: 'Whole Wheat Atta, Curd & Salt', sub: 'Checked automatically against family diet & Rx' },
      { start: 4.8, tag: 'REFILL', tagBg: '#0F766E', title: 'Telma 40 mg Monthly Strip', sub: "Matched to Papa's active prescription" },
    ];
    const itemsSvg = items
      .map((it, idx) => {
        const pi = easeOutCubic(seg(t, it.start, 0.55));
        const ry = y + 412 + idx * 104;
        return `
          <g opacity="${pi.toFixed(3)}" transform="translate(0, ${((1 - pi) * 18).toFixed(1)})">
            <rect x="${x + 28}" y="${ry}" width="${w - 56}" height="88" rx="20" fill="rgba(255,255,255,0.07)" stroke="rgba(110,231,183,0.22)" stroke-width="1.2"/>
            <rect x="${x + 46}" y="${ry + 16}" width="96" height="26" rx="13" fill="${it.tagBg}"/>
            <text x="${x + 94}" y="${ry + 34}" text-anchor="middle" font-family="${FONT}" font-size="11.5" font-weight="800" fill="#FFFFFF">${it.tag}</text>
            <text x="${x + 156}" y="${ry + 37}" font-family="${FONT}" font-size="19.5" font-weight="800" fill="#FFFFFF">${esc(it.title)}</text>
            <text x="${x + 46}" y="${ry + 68}" font-family="${FONT}" font-size="15" font-weight="600" fill="#A7F3D0">${esc(it.sub)}</text>
          </g>
        `;
      })
      .join('');

    const langs = ['English', 'Hindi', 'Kannada', 'Tulu', 'Tamil', 'Telugu', 'Marathi', '& Many More'];
    const activeLangIdx = Math.floor(Math.max(0, t - 1.2) * 1.2) % langs.length;
    const langsSvg = langs
      .map((lang, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const lx = x + 42 + col * 140;
        const ly = y + 748 + row * 46;
        const isLit = i === activeLangIdx;
        return `
          <rect x="${lx}" y="${ly}" width="130" height="36" rx="18" fill="${isLit ? '#10B981' : 'rgba(255,255,255,0.09)'}"/>
          <text x="${lx + 65}" y="${ly + 23}" text-anchor="middle" font-family="${FONT}" font-size="13.5" font-weight="800" fill="${isLit ? '#FFFFFF' : '#CBD5E1'}">${esc(lang)}</text>
        `;
      })
      .join('');

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, { title: 'WhatsApp Care Inbox', sub: 'Papa · +91 98450 •••••', badge: 'NO APP NEEDED' })}
        <rect x="${x + 28}" y="${y + 124}" width="${w - 56}" height="174" rx="22" fill="rgba(16, 185, 129, 0.15)" stroke="rgba(52, 211, 153, 0.40)" stroke-width="1.5"/>
        <text x="${x + 52}" y="${y + 156}" font-family="${FONT}" font-size="14" font-weight="800" letter-spacing="1.2" fill="#6EE7B7">PAPA'S WHATSAPP VOICE NOTE · 0:${String(curSec).padStart(2, '0')} / 0:12</text>
        <circle cx="${x + 76}" cy="${y + 206}" r="22" fill="#10B981"/>
        <polygon points="${x + 71},${y + 197} ${x + 71},${y + 215} ${x + 86},${y + 206}" fill="#FFFFFF"/>
        ${waveBars}
        <g opacity="${pQuote.toFixed(3)}">
          <text x="${x + 52}" y="${y + 272}" font-family="${FONT}" font-size="16.5" font-style="italic" font-weight="600" fill="#ECFDF5">"Beta, Telma 40, curd, wheat atta &amp; palak bhej dena"</text>
        </g>
        <g opacity="${pBeam.toFixed(3)}">
          <rect x="${x + 108}" y="${y + 318}" width="422" height="38" rx="19" fill="rgba(252, 211, 77, 0.18)" stroke="rgba(252, 211, 77, 0.50)" stroke-width="1.3"/>
          <text x="${x + 319}" y="${y + 343}" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="800" fill="#FDE68A">STRUCTURED INSTANTLY ON ARJUN'S PHONE</text>
        </g>
        <text x="${x + 32}" y="${y + 394}" font-family="${FONT}" font-size="14.5" font-weight="800" letter-spacing="1.4" fill="#94A3B8">CLEAN READY-TO-REVIEW LIST</text>
        ${itemsSvg}
        <rect x="${x + 28}" y="${y + 732}" width="${w - 56}" height="118" rx="22" fill="rgba(16,185,129,0.12)" stroke="rgba(110,231,183,0.30)" stroke-width="1.2"/>
        ${langsSvg}
      </g>
    `;
  }

  // SCENE 5: MOAT 2 — MEDICALLY CONTEXTUALIZED CART + DRUG × PANTRY SAFETY + ASK-DOCTOR GENERICS
  if (id === '05_medical_context') {
    const pChip1 = easeOutCubic(seg(t, 0.9, 0.45));
    const pChip2 = easeOutCubic(seg(t, 1.4, 0.45));
    const pChip3 = easeOutCubic(seg(t, 1.9, 0.45));
    const pAlert = easeOutBack(seg(t, 3.4, 0.60));
    const tapStart = 9.4;
    const pTap = seg(t, tapStart, 0.65);
    const pMorph = easeOutCubic(seg(t, tapStart + 0.30, 0.60));
    const pulseAmber = 0.5 + 0.5 * Math.sin(t * 1.4);
    const pDiet = easeOutCubic(seg(t, 11.2, 0.55));
    const pGen = easeOutCubic(seg(t, 13.0, 0.55));

    const alertOp = clamp01(pAlert) * (1 - pMorph);
    const safeOp = pMorph;

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, { title: '360° Health & Savings', sub: "Groceries, staples & meds tailored to Papa's health", badge: 'SAVE + SAFE' })}
        <text x="${x + 32}" y="${y + 138}" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.4" fill="#94A3B8">ACTIVE CARE PROFILE · PAPA</text>
        <g opacity="${pChip1.toFixed(3)}">
          <rect x="${x + 28}" y="${y + 152}" width="186" height="42" rx="21" fill="rgba(16,185,129,0.18)" stroke="rgba(110,231,183,0.42)" stroke-width="1.2"/>
          <text x="${x + 121}" y="${y + 178}" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="800" fill="#ECFDF5">Rx: Telma 40 (BP)</text>
        </g>
        <g opacity="${pChip2.toFixed(3)}">
          <rect x="${x + 224}" y="${y + 152}" width="176" height="42" rx="21" fill="rgba(239,68,68,0.18)" stroke="rgba(252,165,165,0.42)" stroke-width="1.2"/>
          <text x="${x + 312}" y="${y + 178}" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="800" fill="#FECACA">Allergy: Sulfa</text>
        </g>
        <g opacity="${pChip3.toFixed(3)}">
          <rect x="${x + 410}" y="${y + 152}" width="200" height="42" rx="21" fill="rgba(14,165,233,0.18)" stroke="rgba(125,211,252,0.42)" stroke-width="1.2"/>
          <text x="${x + 510}" y="${y + 178}" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="800" fill="#BAE6FD">No Curd · Low-GI</text>
        </g>

        <!-- PHASE A: AMBER DRUG x PANTRY CLASH -->
        ${
          alertOp > 0.01
            ? `
          <g opacity="${alertOp.toFixed(3)}" transform="translate(0, ${((1 - clamp01(pAlert)) * 24).toFixed(1)})">
            <rect x="${x + 28}" y="${y + 216}" width="${w - 56}" height="278" rx="24" fill="rgba(180, 83, 9, 0.28)" stroke="rgba(251, 191, 36, ${(0.52 + 0.38 * pulseAmber).toFixed(2)})" stroke-width="2.4"/>
            <rect x="${x + 50}" y="${y + 238}" width="322" height="30" rx="15" fill="#B45309"/>
            <text x="${x + 211}" y="${y + 258}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="800" fill="#FEF3C7">POTASSIUM CAUTION · RX CLASH</text>
            <text x="${x + 50}" y="${y + 308}" font-family="${FONT}" font-size="25.5" font-weight="800" fill="#FFFFFF">Potassium Salt Lite × Telma 40</text>
            <text x="${x + 50}" y="${y + 342}" font-family="${FONT}" font-size="16.5" font-weight="600" fill="#FDE68A">Can spike potassium levels alongside ARB BP medicine.</text>
            <rect x="${x + 50}" y="${y + 394}" width="${w - 100}" height="72" rx="18" fill="#10B981" stroke="#A7F3D0" stroke-width="1.5"/>
            <text x="${x + w / 2}" y="${y + 438}" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Apply Doctor-Safe Swap (1 Tap)</text>
          </g>
        `
            : ''
        }

        ${
          pTap > 0 && pTap < 1
            ? `
          <circle cx="${x + w / 2}" cy="${y + 430}" r="${(10 + pTap * 62).toFixed(1)}" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="${(1 - pTap).toFixed(2)}"/>
          <circle cx="${x + w / 2}" cy="${y + 430}" r="${(6 + pTap * 34).toFixed(1)}" fill="#FFFFFF" opacity="${((1 - pTap) * 0.45).toFixed(2)}"/>
        `
            : ''
        }

        <!-- PHASE B: EMERALD SAFE SWAP APPLIED -->
        ${
          safeOp > 0.01
            ? `
          <g opacity="${safeOp.toFixed(3)}">
            <rect x="${x + 28}" y="${y + 216}" width="${w - 56}" height="278" rx="24" fill="rgba(16, 185, 129, 0.24)" stroke="#34D399" stroke-width="2.4"/>
            ${vecCheck(x + 76, y + 266, 22, '#10B981')}
            <text x="${x + 114}" y="${y + 262}" font-family="${FONT}" font-size="24.5" font-weight="800" fill="#FFFFFF">Doctor-Safe Swap Applied</text>
            <text x="${x + 114}" y="${y + 289}" font-family="${FONT}" font-size="15.5" font-weight="700" fill="#A7F3D0">Undo Anytime · Safe with Telma 40 mg</text>
            <rect x="${x + 50}" y="${y + 318}" width="${w - 100}" height="74" rx="16" fill="rgba(6, 26, 24, 0.58)" stroke="rgba(110,231,183,0.34)" stroke-width="1.2"/>
            <text x="${x + 72}" y="${y + 350}" font-family="${FONT}" font-size="18.5" font-weight="800" fill="#FFFFFF">Standard Iodized Salt (Low-Portion Guidance)</text>
            <text x="${x + 72}" y="${y + 378}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="#6EE7B7">Zero excess potassium clash with Cardiology Rx</text>
            <rect x="${x + 50}" y="${y + 412}" width="214" height="54" rx="27" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.28)" stroke-width="1.2"/>
            <text x="${x + 157}" y="${y + 445}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="800" fill="#FFFFFF">Undo Anytime</text>
            <rect x="${x + 282}" y="${y + 412}" width="276" height="54" rx="27" fill="#0F766E"/>
            <text x="${x + 420}" y="${y + 445}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="800" fill="#FFFFFF">Diet Swaps Ready</text>
          </g>
        `
            : ''
        }

        <!-- SMART DIET SWAPS CARD -->
        <g opacity="${pDiet.toFixed(3)}" transform="translate(0, ${((1 - pDiet) * 20).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 516}" width="${w - 56}" height="154" rx="22" fill="rgba(255,255,255,0.07)" stroke="rgba(110,231,183,0.34)" stroke-width="1.4"/>
          <text x="${x + 50}" y="${y + 548}" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.3" fill="#6EE7B7">SMART ITEM RECOMMENDATIONS · DIET &amp; HEALTH</text>
          ${vecCheck(x + 64, y + 584, 13, '#10B981')}
          <text x="${x + 90}" y="${y + 590}" font-family="${FONT}" font-size="18" font-weight="800" fill="#FFFFFF">Fresh Curd  →  Almond Unsweetened Yogurt</text>
          ${vecCheck(x + 64, y + 632, 13, '#10B981')}
          <text x="${x + 90}" y="${y + 638}" font-family="${FONT}" font-size="18" font-weight="800" fill="#FFFFFF">Whole Wheat Atta  →  Khapli Emmer Atta (Low-GI)</text>
        </g>

        <!-- EXACT-SALT GENERIC SAVINGS (ASK DOCTOR — NEVER AUTO-SWAPPED) -->
        <g opacity="${pGen.toFixed(3)}" transform="translate(0, ${((1 - pGen) * 20).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 690}" width="${w - 56}" height="162" rx="22" fill="rgba(16, 185, 129, 0.16)" stroke="rgba(252, 211, 77, 0.50)" stroke-width="1.6"/>
          <text x="${x + 50}" y="${y + 724}" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.2" fill="#FDE68A">EXACT-SALT GENERIC SAVING · NEVER AUTO-SWAPPED</text>
          <text x="${x + 50}" y="${y + 762}" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">Save ₹142/mo on Telmisartan 40 mg</text>
          <text x="${x + 50}" y="${y + 796}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#D1FAE5">1-Tap: Send doctor confirmation message on WhatsApp</text>
          <text x="${x + 50}" y="${y + 826}" font-family="${FONT}" font-size="14" font-weight="700" fill="#A7F3D0">Only switched after your family doctor approves</text>
        </g>
      </g>
    `;
  }

  // SCENE 6: MOAT 3 & 4 — 4-STORE SMART SPLIT (TATA 1MG, AMAZON, BLINKIT, ZEPTO) + SELF-GROWING CATALOG + SIBLING SYNC
  if (id === '06_split_and_siblings') {
    const stores = [
      { start: 0.8, name: 'Amazon', tag: 'GROCERY & ATTA', items: 'Khapli Atta, Oats & Safe Salt', price: '₹412', accent: '#38BDF8' },
      { start: 1.5, name: 'Blinkit', tag: 'DAIRY · 10 MIN', items: 'Almond Unsweetened Yogurt', price: '₹145', accent: '#FBBF24' },
      { start: 2.2, name: 'Zepto', tag: 'FRESH PRODUCE', items: 'Fresh Palak, Tomatoes & Fruit', price: '₹128', accent: '#C084FC' },
      { start: 2.9, name: 'Tata 1mg', tag: 'MEDICINES', items: 'Telma 40 + Ecosprin 75 Refill', price: '₹218', accent: '#10B981' },
    ];
    const storesSvg = stores
      .map((s, i) => {
        const ps = easeOutCubic(seg(t, s.start, 0.45));
        const sy = y + 122 + i * 82;
        return `
          <g opacity="${ps.toFixed(3)}" transform="translate(${((1 - ps) * 24).toFixed(1)}, 0)">
            <rect x="${x + 28}" y="${sy}" width="${w - 56}" height="72" rx="16" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
            <rect x="${x + 28}" y="${sy + 14}" width="6" height="44" rx="3" fill="${s.accent}"/>
            <text x="${x + 50}" y="${sy + 31}" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">${esc(s.name)}</text>
            <rect x="${x + 170}" y="${sy + 13}" width="136" height="22" rx="11" fill="rgba(255,255,255,0.10)"/>
            <text x="${x + 238}" y="${sy + 28}" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="800" fill="#D1FAE5">${esc(s.tag)}</text>
            <text x="${x + 50}" y="${sy + 57}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="#CBD5E1">${esc(s.items)}</text>
            <text x="${x + w - 48}" y="${sy + 44}" text-anchor="end" font-family="${FONT}" font-size="24" font-weight="800" fill="#6EE7B7">${esc(s.price)}</text>
          </g>
        `;
      })
      .join('');

    const pCatalog = easeOutCubic(seg(t, 4.4, 0.55));
    const pSib = easeOutBack(seg(t, 13.4, 0.60));
    const pBoard = easeOutCubic(seg(t, 15.2, 0.55));

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, { title: 'Smart Multi-Store Split', sub: 'Your own store accounts · Zero markup', badge: 'LIVE PRICES' })}
        ${storesSvg}

        <!-- Smart Cost Savings + Many More Stores Pill -->
        <g opacity="${pCatalog.toFixed(3)}">
          <rect x="${x + 28}" y="${y + 458}" width="${w - 56}" height="80" rx="18" fill="rgba(16, 185, 129, 0.20)" stroke="rgba(252, 211, 77, 0.55)" stroke-width="1.5"/>
          ${vecCheck(x + 60, y + 498, 14, '#10B981')}
          <text x="${x + 88}" y="${y + 490}" font-family="${FONT}" font-size="17" font-weight="800" fill="#FEF3C7">Real Monthly Cost Savings · + Many More Stores</text>
          <text x="${x + 88}" y="${y + 518}" font-family="${FONT}" font-size="14" font-weight="600" fill="#D1FAE5">Best live price per item · Zero markup · Own store accounts</text>
        </g>

        <!-- Kavya (Abroad) -> Arjun (Bengaluru) Sibling Sync -->
        <g opacity="${clamp01(pSib).toFixed(3)}" transform="translate(0, ${((1 - clamp01(pSib)) * 24).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 552}" width="${w - 56}" height="142" rx="22" fill="rgba(14, 165, 233, 0.22)" stroke="rgba(56, 189, 248, 0.56)" stroke-width="2"/>
          <circle cx="${x + 76}" cy="${y + 623}" r="28" fill="#0284C7"/>
          <text x="${x + 76}" y="${y + 632}" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="800" fill="#FFFFFF">K</text>
          <text x="${x + 120}" y="${y + 592}" font-family="${FONT}" font-size="20.5" font-weight="800" fill="#FFFFFF">Kavya (Abroad) is handling this</text>
          <text x="${x + 120}" y="${y + 622}" font-family="${FONT}" font-size="15.5" font-weight="700" fill="#BAE6FD">Arjun (Bengaluru) sees live status immediately</text>
          <text x="${x + 120}" y="${y + 650}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="#E0F2FE">Private store carts · Own login per sibling</text>
          <text x="${x + 120}" y="${y + 676}" font-family="${FONT}" font-size="13.5" font-weight="700" fill="#7DD3FC">No constant phone tag across time zones</text>
        </g>

        <!-- Optional Monthly Share Plan -->
        <g opacity="${pBoard.toFixed(3)}" transform="translate(0, ${((1 - pBoard) * 18).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 710}" width="${w - 56}" height="142" rx="22" fill="rgba(255,255,255,0.07)" stroke="rgba(110,231,183,0.42)" stroke-width="1.5"/>
          <text x="${x + 50}" y="${y + 742}" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.3" fill="#6EE7B7">OPTIONAL MONTHLY CARE BUDGET · ZERO SETTLEMENTS</text>
          <text x="${x + 50}" y="${y + 778}" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Arjun (Bengaluru) 60%  ·  Kavya (London) 40%</text>
          <text x="${x + 50}" y="${y + 808}" font-family="${FONT}" font-size="15" font-weight="600" fill="#D1FAE5">Defined purely by siblings · Auto-calculated shares</text>
          <text x="${x + 50}" y="${y + 834}" font-family="${FONT}" font-size="14" font-weight="700" fill="#A7F3D0">No in-app IOUs or family money disputes</text>
        </g>
      </g>
    `;
  }

  // SCENE 7: MOAT 5 & 6 — FAMILY CARE BOARD (WHATSAPP SNAPSHOT) + MEDICINE STRIP & PHARMACY BILL CHECKER
  if (id === '07_board_and_checker') {
    const pB1 = easeOutCubic(seg(t, 0.9, 0.50));
    const pB2 = easeOutCubic(seg(t, 2.0, 0.50));
    const pB3 = easeOutCubic(seg(t, 3.1, 0.50));
    const pCheck = easeOutBack(seg(t, 6.2, 0.60));
    const pC1 = easeOutCubic(seg(t, 7.6, 0.45));
    const pC2 = easeOutCubic(seg(t, 9.0, 0.45));

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, { title: 'Care Board & Strip Checker', sub: 'Zero-nagging sync · Plain-language safety', badge: 'NO LOGIN' })}

        <!-- TOP HALF: FAMILY CARE BOARD (READ-ONLY WHATSAPP LINK) -->
        <text x="${x + 30}" y="${y + 138}" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.4" fill="#FDE68A">FAMILY CARE BOARD · PINNED IN WHATSAPP GROUP</text>
        <g opacity="${pB1.toFixed(3)}">
          <rect x="${x + 28}" y="${y + 154}" width="${w - 56}" height="74" rx="18" fill="rgba(255,255,255,0.07)" stroke="rgba(251,191,36,0.34)" stroke-width="1.2"/>
          ${vecWarn(x + 62, y + 191, 14, '#F59E0B')}
          <text x="${x + 90}" y="${y + 185}" font-family="${FONT}" font-size="18.5" font-weight="800" fill="#FFFFFF">Running Low · Khapli Atta, Greens &amp; Telma 40</text>
          <text x="${x + 90}" y="${y + 211}" font-family="${FONT}" font-size="14" font-weight="600" fill="#FDE68A">Groceries &amp; monthly refill queued for weekend</text>
        </g>
        <g opacity="${pB2.toFixed(3)}">
          <rect x="${x + 28}" y="${y + 240}" width="${w - 56}" height="74" rx="18" fill="rgba(255,255,255,0.07)" stroke="rgba(110,231,183,0.32)" stroke-width="1.2"/>
          ${vecCheck(x + 62, y + 277, 14, '#10B981')}
          <text x="${x + 90}" y="${y + 271}" font-family="${FONT}" font-size="18.5" font-weight="800" fill="#FFFFFF">Arriving Today · Ordered by Kavya (Abroad)</text>
          <text x="${x + 90}" y="${y + 297}" font-family="${FONT}" font-size="14" font-weight="600" fill="#A7F3D0">Blinkit Groceries + Amazon + Tata 1mg · Zero nagging</text>
        </g>
        <g opacity="${pB3.toFixed(3)}">
          <rect x="${x + 28}" y="${y + 328}" width="${w - 56}" height="52" rx="26" fill="rgba(16,185,129,0.20)" stroke="rgba(110,231,183,0.45)" stroke-width="1.2"/>
          <text x="${x + w / 2}" y="${y + 360}" text-anchor="middle" font-family="${FONT}" font-size="15.5" font-weight="800" fill="#FFFFFF">1 read-only link · Zero app installs or repeated status calls</text>
        </g>

        <!-- BOTTOM HALF: MEDICINE STRIP & PHARMACY BILL CHECKER -->
        <g opacity="${clamp01(pCheck).toFixed(3)}" transform="translate(0, ${((1 - clamp01(pCheck)) * 24).toFixed(1)})">
          <rect x="${x + 28}" y="${y + 408}" width="${w - 56}" height="442" rx="24" fill="rgba(15, 118, 110, 0.24)" stroke="rgba(110, 231, 183, 0.50)" stroke-width="1.8"/>
          <rect x="${x + 50}" y="${y + 432}" width="314" height="30" rx="15" fill="#0F766E"/>
          <text x="${x + 207}" y="${y + 452}" text-anchor="middle" font-family="${FONT}" font-size="12.5" font-weight="800" fill="#ECFDF5">PILL STRIP &amp; PHARMACY BILL CHECKER</text>
          <text x="${x + 50}" y="${y + 504}" font-family="${FONT}" font-size="24" font-weight="800" fill="#FFFFFF">Changed brand strip? Check instantly.</text>
          <text x="${x + 50}" y="${y + 536}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#D1FAE5">Snap any strip or pharmacy bill for a plain-language check:</text>

          <g opacity="${pC1.toFixed(3)}">
            <rect x="${x + 50}" y="${y + 564}" width="${w - 100}" height="112" rx="18" fill="rgba(6, 26, 24, 0.58)" stroke="rgba(52, 211, 153, 0.36)" stroke-width="1.2"/>
            ${vecCheck(x + 82, y + 620, 15, '#10B981')}
            <text x="${x + 112}" y="${y + 608}" font-family="${FONT}" font-size="18.5" font-weight="800" fill="#FFFFFF">Salt &amp; Strength Match Verified</text>
            <text x="${x + 112}" y="${y + 638}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="#A7F3D0">Matches usual Telmisartan 40 mg · Flags duplicate Rx</text>
            <text x="${x + 112}" y="${y + 662}" font-family="${FONT}" font-size="13.5" font-weight="700" fill="#6EE7B7">Reassuring plain language for elder parents</text>
          </g>

          <g opacity="${pC2.toFixed(3)}">
            <rect x="${x + 50}" y="${y + 694}" width="${w - 100}" height="128" rx="18" fill="rgba(180, 83, 9, 0.28)" stroke="rgba(251, 191, 36, 0.48)" stroke-width="1.4"/>
            ${vecWarn(x + 82, y + 758, 15, '#F59E0B')}
            <text x="${x + 112}" y="${y + 740}" font-family="${FONT}" font-size="18.5" font-weight="800" fill="#FFFFFF">Pharmacy Price Jump Spotted (+28%)</text>
            <text x="${x + 112}" y="${y + 770}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="#FDE68A">Usual ₹218 · Billed ₹279 — 1-tap bridge to refill cart</text>
            <text x="${x + 112}" y="${y + 798}" font-family="${FONT}" font-size="13.5" font-weight="700" fill="#FEF3C7">Helper check only · Always confirm changes with doctor</text>
          </g>
        </g>
      </g>
    `;
  }

  // SCENE 8: 2-PHASE HERO — PHASE A: FREE EMERGENCY QR SCAN FOR INSTANT HELP -> PHASE B: OFFLINE ER HANDOVER
  if (id === '08_health_er_qr') {
    const pulseER = 0.5 + 0.5 * Math.sin(t * 1.4);
    const pBrief = easeOutCubic(seg(t, 0.6, 0.55));
    const pQrIn = easeOutBack(seg(t, 4.0, 0.60));
    const morphAt = 11.0;
    const pMorph = easeOutCubic(seg(t, morphAt, 0.70));
    const qrOp = clamp01(pQrIn) * (1 - pMorph);
    const erOp = pMorph;
    const scanY = (0.5 + 0.5 * Math.sin(t * 1.8)) * 168;
    const copyAt = 15.2;
    const pTap = seg(t, copyAt, 0.65);
    const pCopied = easeOutCubic(seg(t, copyAt + 0.25, 0.45));

    // Detailed crisp vector QR matrix
    const qrCells = [
      [0,0],[1,0],[2,0],[3,0],[4,0],[6,0],[8,0],[10,0],[11,0],[12,0],[13,0],[14,0],
      [0,1],[4,1],[7,1],[9,1],[10,1],[14,1],
      [0,2],[2,2],[4,2],[6,2],[8,2],[10,2],[12,2],[14,2],
      [0,3],[4,3],[7,3],[10,3],[14,3],
      [0,4],[1,4],[2,4],[3,4],[4,4],[6,4],[8,4],[10,4],[11,4],[12,4],[13,4],[14,4],
      [6,6],[7,6],[9,6],[11,6],[13,6],
      [1,7],[3,7],[5,7],[8,7],[10,7],[12,7],[14,7],
      [0,8],[2,8],[4,8],[6,8],[9,8],[11,8],[13,8],
      [0,10],[1,10],[2,10],[3,10],[4,10],[6,10],[8,10],[10,10],[12,10],[14,10],
      [0,11],[4,11],[7,11],[9,11],[11,11],[13,11],
      [0,12],[2,12],[4,12],[6,12],[8,12],[10,12],[12,12],[14,12],
      [0,13],[4,13],[7,13],[9,13],[12,13],
      [0,14],[1,14],[2,14],[3,14],[4,14],[6,14],[8,14],[10,14],[11,14],[13,14],[14,14],
    ];
    const qrX = x + 232;
    const qrY = y + 324;
    const qrSvg = qrCells
      .map(([cx, cy]) => `<rect x="${qrX + 14 + cx * 10}" y="${qrY + 14 + cy * 10}" width="8.5" height="8.5" rx="1.5" fill="#063B37"/>`)
      .join('');

    rightPanel = `
      <g opacity="${pPanel.toFixed(3)}" transform="translate(${panelDx.toFixed(1)}, 0)">
        ${phoneShell(x, y, w, h, {
          title: 'Emergency QR & ER Handover',
          sub: 'Scan for instant help · Works offline · No login',
          badge: 'EMERGENCY READY',
          bg: 'rgba(11, 59, 54, 0.96)',
          headerBg: '#124E47',
          stroke: 'rgba(252, 165, 165, 0.50)',
          badgeBg: `rgba(185, 28, 28, ${(0.82 + 0.18 * pulseER).toFixed(2)})`,
          badgeColor: '#FFFFFF',
        })}

        <!-- 1-Tap Doctor Visit Brief (Pinned cleanly at top) -->
        <g opacity="${pBrief.toFixed(3)}">
          <rect x="${x + 28}" y="${y + 122}" width="${w - 56}" height="82" rx="18" fill="rgba(16, 185, 129, 0.22)" stroke="rgba(110, 231, 183, 0.50)" stroke-width="1.4"/>
          ${vecCheck(x + 62, y + 163, 15, '#10B981')}
          <text x="${x + 92}" y="${y + 156}" font-family="${FONT}" font-size="18.5" font-weight="800" fill="#FFFFFF">1-Tap Doctor Visit Brief (PDF / WhatsApp)</text>
          <text x="${x + 92}" y="${y + 184}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="#D1FAE5">Current meds, vitals &amp; questions to ask before appointments</text>
        </g>

        <!-- PHASE A: UNMISSABLE FREE PRINTABLE EMERGENCY QR FOR HELP CARD -->
        ${
          qrOp > 0.01
            ? `
          <g opacity="${qrOp.toFixed(3)}" transform="translate(0, ${((1 - clamp01(pQrIn)) * 24).toFixed(1)})">
            <rect x="${x + 28}" y="${y + 224}" width="${w - 56}" height="624" rx="26" fill="rgba(255,255,255,0.08)" stroke="rgba(252, 165, 165, 0.56)" stroke-width="2"/>
            <rect x="${x + 158}" y="${y + 248}" width="322" height="34" rx="17" fill="#B91C1C"/>
            <text x="${x + w / 2}" y="${y + 270}" text-anchor="middle" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.4" fill="#FFFFFF">FREE EMERGENCY QR FOR HELP</text>

            <text x="${x + w / 2}" y="${y + 308}" text-anchor="middle" font-family="${FONT}" font-size="22" font-weight="800" fill="#FFFFFF">Scan with any phone camera — zero login</text>

            <!-- Large Scannable QR Box with Animated Emerald Scan Beam -->
            <rect x="${qrX}" y="${qrY}" width="176" height="176" rx="20" fill="#FFFFFF"/>
            ${qrSvg}
            <rect x="${qrX - 6}" y="${(qrY + 4 + scanY).toFixed(1)}" width="188" height="4" rx="2" fill="#10B981" opacity="0.92"/>
            <rect x="${qrX - 6}" y="${(qrY + scanY - 8).toFixed(1)}" width="188" height="22" fill="#10B981" opacity="0.16"/>

            <!-- Who can scan it -->
            <rect x="${x + 56}" y="${y + 522}" width="166" height="44" rx="22" fill="rgba(16,185,129,0.22)" stroke="rgba(110,231,183,0.48)" stroke-width="1.2"/>
            <text x="${x + 139}" y="${y + 550}" text-anchor="middle" font-family="${FONT}" font-size="15.5" font-weight="800" fill="#ECFDF5">Neighbor</text>
            <rect x="${x + 236}" y="${y + 522}" width="166" height="44" rx="22" fill="rgba(251,191,36,0.20)" stroke="rgba(252,211,77,0.50)" stroke-width="1.2"/>
            <text x="${x + 319}" y="${y + 550}" text-anchor="middle" font-family="${FONT}" font-size="15.5" font-weight="800" fill="#FEF3C7">Ambulance</text>
            <rect x="${x + 416}" y="${y + 522}" width="166" height="44" rx="22" fill="rgba(239,68,68,0.24)" stroke="rgba(252,165,165,0.52)" stroke-width="1.2"/>
            <text x="${x + 499}" y="${y + 550}" text-anchor="middle" font-family="${FONT}" font-size="15.5" font-weight="800" fill="#FECACA">ER Doctor</text>

            <rect x="${x + 56}" y="${y + 586}" width="${w - 112}" height="122" rx="20" fill="rgba(6, 26, 24, 0.56)" stroke="rgba(110,231,183,0.34)" stroke-width="1.2"/>
            <text x="${x + 80}" y="${y + 622}" font-family="${FONT}" font-size="18.5" font-weight="800" fill="#FFFFFF">Instantly reveals critical medical info:</text>
            <text x="${x + 80}" y="${y + 654}" font-family="${FONT}" font-size="16" font-weight="600" fill="#A7F3D0">Blood Group (B+) · Severe Allergies · Active Meds</text>
            <text x="${x + 80}" y="${y + 684}" font-family="${FONT}" font-size="16" font-weight="600" fill="#FDE68A">Past Hospitalizations · Emergency Family Contacts</text>

            <rect x="${x + 56}" y="${y + 728}" width="${w - 112}" height="96" rx="20" fill="rgba(16,185,129,0.20)" stroke="#6EE7B7" stroke-width="1.4"/>
            ${vecCheck(x + 92, y + 776, 16, '#10B981')}
            <text x="${x + 124}" y="${y + 768}" font-family="${FONT}" font-size="19" font-weight="800" fill="#FFFFFF">Free Printable QR Cards &amp; 1-Page A4 Sheet</text>
            <text x="${x + 124}" y="${y + 798}" font-family="${FONT}" font-size="15" font-weight="600" fill="#D1FAE5">Keep at home, wallet, or share with caretakers</text>
          </g>
        `
            : ''
        }

        <!-- PHASE B: INSTANT OFFLINE ER HANDOVER VIEW OPENED FROM SCAN OR APP -->
        ${
          erOp > 0.01
            ? `
          <g opacity="${erOp.toFixed(3)}">
            <!-- Patient + Crimson Blood B+ -->
            <rect x="${x + 28}" y="${y + 224}" width="${w - 56}" height="122" rx="20" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>
            <text x="${x + 50}" y="${y + 264}" font-family="${FONT}" font-size="25" font-weight="800" fill="#FFFFFF">Papa (Raghavendra)</text>
            <text x="${x + 50}" y="${y + 296}" font-family="${FONT}" font-size="15.5" font-weight="600" fill="#D1FAE5">68 yrs · Hypertension · Insurance #SH-44910</text>
            <text x="${x + 50}" y="${y + 324}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="#99F6E4">Preferred ER: Manipal Hospital · 1-Tap Family Alert</text>
            <rect x="${x + w - 138}" y="${y + 238}" width="92" height="94" rx="18" fill="#B91C1C"/>
            <text x="${x + w - 92}" y="${y + 266}" text-anchor="middle" font-family="${FONT}" font-size="12.5" font-weight="800" fill="#FECACA">BLOOD</text>
            <text x="${x + w - 92}" y="${y + 312}" text-anchor="middle" font-family="${FONT}" font-size="38" font-weight="900" fill="#FFFFFF">B+</text>

            <!-- Allergies -->
            <rect x="${x + 28}" y="${y + 364}" width="${w - 56}" height="92" rx="18" fill="rgba(185, 28, 28, 0.32)" stroke="rgba(252, 165, 165, 0.56)" stroke-width="1.6"/>
            <text x="${x + 50}" y="${y + 396}" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.4" fill="#FCA5A5">CRITICAL ALLERGIES</text>
            <text x="${x + 50}" y="${y + 432}" font-family="${FONT}" font-size="21.5" font-weight="800" fill="#FFFFFF">Sulfa Drugs (Severe)  ·  Penicillin</text>

            <!-- Active Meds -->
            <rect x="${x + 28}" y="${y + 474}" width="${w - 56}" height="102" rx="18" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
            <text x="${x + 50}" y="${y + 506}" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.4" fill="#6EE7B7">ACTIVE MEDICATIONS</text>
            <text x="${x + 50}" y="${y + 542}" font-family="${FONT}" font-size="19.5" font-weight="800" fill="#FFFFFF">Telma 40 mg (1-0-0) · Ecosprin 75 mg (0-1-0)</text>

            <!-- Past Hospitalizations -->
            <rect x="${x + 28}" y="${y + 594}" width="${w - 56}" height="132" rx="18" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
            <text x="${x + 50}" y="${y + 626}" font-family="${FONT}" font-size="13.5" font-weight="800" letter-spacing="1.4" fill="#FDE68A">PAST HOSPITALIZATIONS</text>
            <text x="${x + 50}" y="${y + 662}" font-family="${FONT}" font-size="19.5" font-weight="800" fill="#FFFFFF">Nov 2024 · Manipal Hospital, Bengaluru</text>
            <text x="${x + 50}" y="${y + 694}" font-family="${FONT}" font-size="15.5" font-weight="500" fill="#D1FAE5">BP spike observation (2 days) · Echo normal</text>

            <!-- LIVE NO-LOGIN ER LINK BUTTON -->
            <rect x="${x + 28}" y="${y + 748}" width="${w - 56}" height="78" rx="20" fill="${pCopied > 0.5 ? '#10B981' : '#0F766E'}" stroke="${pCopied > 0.5 ? '#A7F3D0' : 'rgba(110,231,183,0.50)'}" stroke-width="1.8"/>
            ${
              pCopied > 0.5
                ? `${vecCheck(x + 110, y + 787, 16, '#065F46')}<text x="${x + 344}" y="${y + 795}" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">No-Login ER Link — Shared with Doctor!</text>`
                : `<text x="${x + w / 2}" y="${y + 795}" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="800" fill="#FFFFFF">Share No-Login ER Link · Works Offline</text>`
            }
            ${pTap > 0 && pTap < 1 ? `<circle cx="${x + w / 2}" cy="${y + 787}" r="${(12 + pTap * 58).toFixed(1)}" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="${(1 - pTap).toFixed(2)}"/>` : ''}
          </g>
        `
            : ''
        }
      </g>
    `;
  }

  const isProblem = id === '01_modern_paradox' || id === '02_real_gaps';
  const isER = id === '08_health_er_qr';

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="btmScrim" x1="0%" y1="58%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#041211" stop-opacity="0"/>
          <stop offset="100%" stop-color="#041211" stop-opacity="0.64"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${W}" height="${H}" fill="url(#btmScrim)"/>
      ${topBadge(easeOutCubic(seg(t, 0.3, 0.5)) * fadeOut(t, totalDur, 0.45), isProblem ? 'INDIA  ·  BENGALURU  ·  ABROAD' : '')}
      ${rightPanel}
      ${lowerThird(scene, t, totalDur, { isProblem, isER })}
    </svg>
  `;
}

export function renderFrameRgba(scene, tSec, totalDurSec) {
  const svg = buildFrameSvg(scene, tSec, totalDurSec);
  const resvg = new Resvg(svg, RESVG_OPTS);
  return resvg.render().pixels;
}

export function renderFramePng(scene, tSec, totalDurSec) {
  const svg = buildFrameSvg(scene, tSec, totalDurSec);
  const resvg = new Resvg(svg, RESVG_OPTS);
  return resvg.render().asPng();
}
