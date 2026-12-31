import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';

const W = 1920;
const H = 1080;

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
  const gid = `fnTileGrad_${Math.round(x)}_${Math.round(y)}`;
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

function buildOverlaySvg(overlay) {
  const font = 'Segoe UI, Inter, Helvetica Neue, Arial, sans-serif';

  if (overlay.kind === 'brand_reveal') {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="brandVeil" x1="40%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#062926" stop-opacity="0"/>
            <stop offset="48%" stop-color="#062926" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#062926" stop-opacity="0.90"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#brandVeil)"/>
        ${famlyTileSvg(1060, 290, 140)}
        <text x="1060" y="480" font-family="${font}" font-size="22" font-weight="800" letter-spacing="3.5" fill="#6EE7B7">${esc(overlay.kicker)}</text>
        <text x="1056" y="576" font-family="${font}" font-size="96" font-weight="800" letter-spacing="-2.5" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
        <text x="1060" y="644" font-family="${font}" font-size="34" font-weight="600" fill="#ECFDF5">${esc(overlay.tagline)}</text>
        <rect x="1060" y="688" width="532" height="54" rx="27" fill="rgba(16,185,129,0.22)" stroke="rgba(110,231,183,0.45)" stroke-width="1.8"/>
        <text x="1326" y="723" text-anchor="middle" font-family="${font}" font-size="22" font-weight="700" fill="#FFFFFF">${esc(overlay.sub)}</text>
      </svg>
    `;
  }

  if (overlay.kind === 'finale_card') {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="finBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#063B37" stop-opacity="0.95"/>
            <stop offset="55%" stop-color="#0B6B62" stop-opacity="0.94"/>
            <stop offset="100%" stop-color="#119C7F" stop-opacity="0.94"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#finBg)"/>
        ${famlyTileSvg(W / 2 - 92, 200, 184)}
        <text x="${W / 2}" y="492" text-anchor="middle" font-family="${font}" font-size="112" font-weight="800" letter-spacing="-3" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>
        <text x="${W / 2}" y="572" text-anchor="middle" font-family="${font}" font-size="40" font-weight="600" fill="#ECFDF5">${esc(overlay.tagline)}</text>
        <rect x="${W / 2 - 335}" y="636" width="670" height="58" rx="29" fill="rgba(255,255,255,0.14)" stroke="rgba(167,243,208,0.45)" stroke-width="1.8"/>
        <text x="${W / 2}" y="674" text-anchor="middle" font-family="${font}" font-size="24" font-weight="700" fill="#FFFFFF">${esc(overlay.sub)}</text>
        <rect x="${W / 2 - 210}" y="748" width="420" height="72" rx="36" fill="#FFFFFF"/>
        <text x="${W / 2}" y="794" text-anchor="middle" font-family="${font}" font-size="27" font-weight="800" fill="#0F766E">Start Your FamlyNest</text>
      </svg>
    `;
  }

  const isER = overlay.kind === 'er_card';
  const bullets = overlay.bullets || (overlay.sub ? [overlay.sub] : []);
  const cardH = bullets.length >= 2 ? 236 : 196;
  const cardY = H - cardH - 64;
  const cardW = isER ? 1020 : 940;
  const cardBg = isER ? 'rgba(11, 59, 54, 0.90)' : 'rgba(7, 27, 25, 0.80)';
  const cardStroke = isER ? 'rgba(252, 165, 165, 0.45)' : 'rgba(110, 231, 183, 0.34)';
  const kickerColor = isER ? '#FCA5A5' : '#6EE7B7';
  const accentColor = isER ? '#B91C1C' : '#10B981';

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <linearGradient id="btmScrim" x1="0%" y1="60%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#041211" stop-opacity="0"/>
          <stop offset="100%" stop-color="#041211" stop-opacity="0.58"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${W}" height="${H}" fill="url(#btmScrim)"/>
      <!-- Subtle top-left FamlyNest glass pill watermark -->
      <rect x="44" y="34" width="232" height="62" rx="31" fill="rgba(6, 26, 24, 0.56)" stroke="rgba(167, 243, 208, 0.25)" stroke-width="1.5"/>
      ${famlyTileSvg(54, 42, 46)}
      <text x="114" y="74" font-family="${font}" font-size="26" font-weight="800" fill="#FFFFFF">Famly<tspan fill="#A7F3D0" font-weight="600">Nest</tspan><tspan fill="#FCD34D">.</tspan></text>

      <!-- Crisp cinema lower-third card -->
      <rect x="64" y="${cardY}" width="${cardW}" height="${cardH}" rx="26" fill="${cardBg}" stroke="${cardStroke}" stroke-width="2"/>
      <rect x="64" y="${cardY + 26}" width="8" height="${cardH - 52}" rx="4" fill="${accentColor}"/>
      ${isER ? `<rect x="${64 + cardW - 140}" y="${cardY + 26}" width="108" height="96" rx="18" fill="#B91C1C"/><text x="${64 + cardW - 86}" y="${cardY + 58}" text-anchor="middle" font-family="${font}" font-size="15" font-weight="800" fill="#FECACA">BLOOD</text><text x="${64 + cardW - 86}" y="${cardY + 104}" text-anchor="middle" font-family="${font}" font-size="40" font-weight="900" fill="#FFFFFF">B+</text>` : ''}
      <text x="102" y="${cardY + 54}" font-family="${font}" font-size="18" font-weight="800" letter-spacing="1.8" fill="${kickerColor}">${esc(overlay.kicker)}</text>
      <text x="102" y="${cardY + 112}" font-family="${font}" font-size="44" font-weight="800" letter-spacing="-0.8" fill="#FFFFFF">${esc(overlay.headline)}</text>
      ${bullets
        .map(
          (line, idx) =>
            `<text x="102" y="${cardY + 158 + idx * 38}" font-family="${font}" font-size="24" font-weight="600" fill="#D1FAE5">${esc(line)}</text>`
        )
        .join('')}
    </svg>
  `;
}

export function renderOverlayPng(overlay, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const svg = buildOverlaySvg(overlay);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: W },
    font: { loadSystemFonts: true },
  });
  const png = resvg.render().asPng();
  fs.writeFileSync(outPath, png);
  return outPath;
}
