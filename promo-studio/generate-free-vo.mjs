import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { SCENES } from './storyboard.mjs';

const VO_DIR = path.resolve('media/free_vo');
const TMP_DIR = path.join(VO_DIR, '_parts');
fs.mkdirSync(VO_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

const VOICE = 'en-IN-NeerjaExpressiveNeural';

/** Normalize brand/acronym spelling strictly for warm natural Indian-English TTS pronunciation */
function toSpokenText(raw) {
  return raw
    .replace(/\bFamlyNest\b/g, 'Family Nest')
    .replace(/\bTata 1mg\b/gi, 'Tata One M G')
    .replace(/\bUPI\b/g, 'U P I')
    .replace(/\bLPG\b/g, 'L P G')
    .replace(/\bER\b/g, 'E R')
    .replace(/\bID\b/g, 'I D')
    .replace(/\s+—\s+/g, ', ');
}

async function synthClause(text, outMp3) {
  if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 2000) return;
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(text, { rate: '+6%', pitch: '+0Hz' });
      const chunks = [];
      for await (const chunk of audioStream) chunks.push(chunk);
      const buf = Buffer.concat(chunks);
      if (buf.length < 1500) throw new Error(`Empty audio for: ${text}`);
      fs.writeFileSync(outMp3, buf);
      try { tts.close(); } catch {}
      return;
    } catch (e) {
      lastErr = e;
      try { tts.close(); } catch {}
      console.warn(`  [retry ${attempt}/4] ${e.message}`);
      await new Promise((r) => setTimeout(r, 1200 * attempt));
    }
  }
  throw lastErr;
}

function probeDuration(file) {
  return Number(
    execFileSync(ffprobeStatic.path, [
      '-v', 'error', '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', file,
    ]).toString().trim()
  );
}

const manifest = {};

for (const scene of SCENES) {
  const outWav = path.join(VO_DIR, `${scene.id}.wav`);
  const clauses = toSpokenText(scene.voText)
    .split(/\s*<short pause>\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const partFiles = [];
  for (let i = 0; i < clauses.length; i++) {
    const mp3Path = path.join(TMP_DIR, `${scene.id}_r6_p${i}.mp3`);
    await synthClause(clauses[i], mp3Path);
    partFiles.push(mp3Path);
  }

  // Join clauses with crisp 420ms silence + warm studio voice EQ into 48 kHz stereo WAV
  const inputs = [];
  const concatRefs = [];
  let idx = 0;
  for (let i = 0; i < partFiles.length; i++) {
    inputs.push('-i', partFiles[i]);
    concatRefs.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo[p${i}]`);
    idx++;
    if (i < partFiles.length - 1) {
      inputs.push('-f', 'lavfi', '-t', '0.42', '-i', 'anullsrc=r=48000:cl=stereo');
      concatRefs.push(`[${idx}:a]aformat=channel_layouts=stereo[g${i}]`);
      idx++;
    }
  }
  const order = [];
  for (let i = 0; i < partFiles.length; i++) {
    order.push(`[p${i}]`);
    if (i < partFiles.length - 1) order.push(`[g${i}]`);
  }
  const fc = [
    ...concatRefs,
    `${order.join('')}concat=n=${order.length}:v=0:a=1,highpass=f=85,equalizer=f=230:t=q:w=1.2:g=1.4,equalizer=f=4800:t=q:w=1.4:g=1.1,dynaudnorm=f=180:g=15:p=0.92[vout]`,
  ].join(';');

  execFileSync(ffmpegPath, [
    '-y', ...inputs,
    '-filter_complex', fc,
    '-map', '[vout]',
    '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le',
    outWav,
  ], { stdio: 'ignore' });

  const dur = probeDuration(outWav);
  manifest[scene.id] = { wav: outWav, duration: Number(dur.toFixed(2)), clauses: clauses.length };
  console.log(`[VO] ${scene.id}: ${dur.toFixed(2)}s (${clauses.length} clause${clauses.length > 1 ? 's' : ''})`);
}

fs.writeFileSync(path.join(VO_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
const totalVo = Object.values(manifest).reduce((a, b) => a + b.duration, 0);
console.log(`ALL_VO_READY total_spoken=${totalVo.toFixed(1)}s`);
process.exit(0);
