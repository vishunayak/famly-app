import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { NARRATOR_CONFIG, SCENES } from './storyboard.mjs';

const VO_DIR = path.resolve('media/vo_v3');
const TMP_DIR = path.join(VO_DIR, '_parts');
fs.mkdirSync(VO_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

const VOICE = NARRATOR_CONFIG.voice;

function toSpokenText(raw) {
  return raw
    .replace(/\bFamlyNest\b/g, 'Family Nest')
    .replace(/\bTata 1mg\b/gi, 'Tata One M G')
    .replace(/\bUPI\b/g, 'U P I')
    .replace(/\bLPG\b/g, 'L P G')
    .replace(/\bER\b/g, 'E R')
    .replace(/\bQR\b/g, 'Q R')
    .replace(/\bA4\b/g, 'A four')
    .replace(/\bTelma 40\b/g, 'Telma forty')
    .replace(/\s+—\s+/g, ', ');
}

async function synthClause(text, rate, outMp3) {
  if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 2000) return;
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      // Natural +0Hz pitch & untouched cadence so there are zero pitch drops or rushed syllables
      const { audioStream } = tts.toStream(text, { rate, pitch: '+0Hz' });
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

console.log(`=== Synthesizing Warm Poised Indian Female Voiceover (${VOICE}, $0, natural pitch/pace) ===`);
for (const scene of SCENES) {
  const outWav = path.join(VO_DIR, `${scene.id}.wav`);
  const rate = scene.rate || NARRATOR_CONFIG.defaultRate || '+0%';
  const clauses = toSpokenText(scene.voText)
    .split(/\s*<pause>\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const partFiles = [];
  const clauseDurs = [];
  let anyChanged = !fs.existsSync(outWav);
  for (let i = 0; i < clauses.length; i++) {
    const tag = rate.replace(/[^a-z0-9]/gi, '');
    const hash = crypto.createHash('md5').update(`${VOICE}|${rate}|0Hz|${clauses[i]}`).digest('hex').slice(0, 8);
    const mp3Path = path.join(TMP_DIR, `${scene.id}_in_${tag}_${hash}_p${i}.mp3`);
    if (!fs.existsSync(mp3Path) || fs.statSync(mp3Path).size <= 2000) anyChanged = true;
    await synthClause(clauses[i], rate, mp3Path);
    partFiles.push(mp3Path);
    const trimWav = path.join(TMP_DIR, `${scene.id}_trim_${hash}_p${i}.wav`);
    if (!fs.existsSync(trimWav) || fs.statSync(trimWav).size <= 2000) {
      anyChanged = true;
      execFileSync(
        ffmpegPath,
        [
          '-y', '-i', mp3Path,
          '-af', 'aresample=48000,aformat=channel_layouts=stereo,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.06:start_threshold=-45dB,areverse',
          '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', trimWav,
        ],
        { stdio: 'ignore' }
      );
    }
    clauseDurs.push(Number(probeDuration(trimWav).toFixed(2)));
  }

  const gapSec = 0.34;
  if (anyChanged) {
    const inputs = [];
    const concatRefs = [];
    let idx = 0;
    for (let i = 0; i < partFiles.length; i++) {
      inputs.push('-i', partFiles[i]);
      concatRefs.push(
        `[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.06:start_threshold=-45dB,areverse[p${i}]`
      );
      idx++;
      if (i < partFiles.length - 1) {
        inputs.push('-f', 'lavfi', '-t', String(gapSec), '-i', 'anullsrc=r=48000:cl=stereo');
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
      `${order.join('')}concat=n=${order.length}:v=0:a=1,highpass=f=80,equalizer=f=190:t=q:w=1.2:g=2.2,equalizer=f=2800:t=q:w=1.5:g=-0.8,equalizer=f=6500:t=q:w=1.8:g=-2.0,acompressor=threshold=-18dB:ratio=2.2:attack=18:release=220:makeup=1.5,dynaudnorm=f=220:g=13:p=0.88[vout]`,
    ].join(';');

    execFileSync(
      ffmpegPath,
      [
        '-y', ...inputs,
        '-filter_complex', fc,
        '-map', '[vout]',
        '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le',
        outWav,
      ],
      { stdio: 'ignore' }
    );
  }

  const dur = probeDuration(outWav);
  const clauseStarts = [];
  let cursor = 0;
  for (let i = 0; i < clauseDurs.length; i++) {
    clauseStarts.push(Number(cursor.toFixed(2)));
    cursor += clauseDurs[i] + gapSec;
  }
  manifest[scene.id] = { wav: outWav, duration: Number(dur.toFixed(2)), clauses: clauses.length, clauseDurs, clauseStarts, voice: VOICE, rate };
  console.log(`  [VO] ${scene.id}: ${dur.toFixed(2)}s (starts=${JSON.stringify(clauseStarts)}, durs=${JSON.stringify(clauseDurs)})`);
}

fs.writeFileSync(path.join(VO_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
const totalVo = Object.values(manifest).reduce((a, b) => a + b.duration, 0);
console.log(`ALL_IN_VO_READY total_spoken=${totalVo.toFixed(1)}s voice=${VOICE}`);
process.exit(0);
