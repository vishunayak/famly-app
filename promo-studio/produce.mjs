import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { SCENES } from './storyboard.mjs';
import { renderFrameRgba } from './motion-ui.mjs';

const FRAMES_DIR = path.resolve('media/cinema_frames');
const MUSIC_DIR = path.resolve('media/free_music');
const VO_DIR = path.resolve('media/vo_v3');
const TMP_DIR = path.resolve('media/_tmp_v3_scenes');
const OUT_DIR = path.resolve('output');
const FINAL_MP4 = path.join(OUT_DIR, 'FamlyNest-Official-Promo-1080p.mp4');

for (const d of [TMP_DIR, OUT_DIR]) fs.mkdirSync(d, { recursive: true });

function probeDuration(file) {
  return Number(
    execFileSync(ffprobeStatic.path, [
      '-v', 'error', '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', file,
    ]).toString().trim()
  );
}

const voManifestPath = path.join(VO_DIR, 'manifest.json');
if (!fs.existsSync(voManifestPath)) {
  throw new Error(`Missing ${voManifestPath}. Run generate-vo.mjs first.`);
}
const voManifest = JSON.parse(fs.readFileSync(voManifestPath, 'utf8'));

const FPS = 24;
const INNER_XFADE = 0.45;
const SCENE_XFADE = 0.65;
const VO_DELAY_MS = 320;
const CONCURRENCY = 3;

/**
 * 100% FLICKER-FREE Sub-Pixel Floating-Point Bicubic Camera Motion using FFmpeg `perspective`
 * (`sense=source:eval=frame:interpolation=cubic`).
 *
 * Unlike FFmpeg `zoompan` (which rounds x/y to integer pixels every frame and causes severe
 * frame-to-frame jumping/flicker), `perspective` evaluates floating-point coordinates with a
 * 4x4 bicubic kernel every frame -> mathematically flat frame-to-frame YDIF and silky motion.
 */
function buildFlickerFreeMotionFilter(motion, frames, grade) {
  const n = Math.max(24, frames);
  const p = `(in/${n})`;

  // Default: calm subtle push-in anchored softly on left-center
  let z = `(1.00+0.055*${p})`;
  let ax = '0.38';
  let ay = '0.45';

  if (motion === 'push_in_left') {
    z = `(1.00+0.058*${p})`;
    ax = '0.35';
    ay = '0.44';
  } else if (motion === 'push_in_center') {
    z = `(1.00+0.060*${p})`;
    ax = '0.48';
    ay = '0.46';
  } else if (motion === 'pull_back_soft') {
    z = `(1.062-0.058*${p})`;
    ax = '0.40';
    ay = '0.45';
  } else if (motion === 'pan_right_gentle') {
    z = '1.055';
    ax = `(0.22+0.36*${p})`;
    ay = '0.45';
  } else if (motion === 'pan_left_gentle') {
    z = '1.055';
    ax = `(0.58-0.36*${p})`;
    ay = '0.45';
  } else if (motion === 'macro_meds_detail') {
    z = `(1.18+0.07*${p})`;
    ax = '0.30';
    ay = '0.54';
  } else if (motion === 'macro_bill_strip') {
    z = `(1.20+0.06*${p})`;
    ax = `(0.14+0.14*${p})`;
    ay = '0.34';
  } else if (motion === 'macro_er_door') {
    z = `(1.06+0.06*${p})`;
    ax = '0.34';
    ay = '0.46';
  }

  const w = `(W/${z})`;
  const h = `(H/${z})`;
  const x0 = `((W-${w})*${ax})`;
  const y0 = `((H-${h})*${ay})`;
  const x1 = `(${x0}+${w})`;
  const y1 = `(${y0}+${h})`;

  return [
    'scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos',
    'crop=1920:1080',
    'setsar=1',
    `perspective=x0=${x0}:y0=${y0}:x1=${x1}:y1=${y0}:x2=${x0}:y2=${y1}:x3=${x1}:y3=${y1}:sense=source:eval=frame:interpolation=cubic`,
    grade,
    'format=yuv420p',
    'settb=1/12288',
  ].join(',');
}

async function renderScene(scene, si, voInfo) {
  const isFirst = si === 0;
  const isProblem = scene.id === '01_modern_paradox' || scene.id === '02_real_gaps';
  const isBrand = scene.id === '03_brand_reveal';
  const isER = scene.id === '08_health_er_qr';
  const isFinale = scene.id === '09_reunion_finale';

  const voDurScaled = voInfo.duration;
  const sceneDur = isFinale
    ? Number(Math.max(13.0, voDurScaled + 2.8).toFixed(2))
    : isBrand
    ? Number(Math.max(10.8, voDurScaled + 1.1).toFixed(2))
    : Number((voDurScaled + 0.65).toFixed(2));

  const nShots = scene.shots.length;
  const totalWithOverlaps = sceneDur + INNER_XFADE * (nShots - 1);

  const inputs = [];
  const vfParts = [];
  const shotDurs = [];

  const grade = isER
    ? 'eq=contrast=1.06:saturation=0.93:brightness=-0.015,colorbalance=bs=0.05:gs=0.025:rs=-0.035,vignette=PI/5.4'
    : isProblem
    ? 'eq=contrast=1.05:saturation=0.95:brightness=-0.008,colorbalance=bs=0.025:rs=-0.008,vignette=PI/5.6'
    : 'eq=contrast=1.04:saturation=1.06:brightness=0.008,colorbalance=rs=0.020:gs=0.010:bs=-0.010,vignette=PI/6.4';

  // Support exact beat-locked shot durations (`sh.dur`) with clean normalization to totalWithOverlaps
  const hasExplicitDurs = scene.shots.every((s) => typeof s.dur === 'number');
  const rawDurSum = hasExplicitDurs ? scene.shots.reduce((a, s) => a + s.dur, 0) : 0;

  for (let i = 0; i < nShots; i++) {
    const sh = scene.shots[i];
    const imgPath = path.join(FRAMES_DIR, sh.file);
    if (!fs.existsSync(imgPath)) {
      throw new Error(`Missing cinema frame: ${imgPath}`);
    }
    let needDur;
    if (hasExplicitDurs) {
      // Keep beats 0..n-2 exact so voice cues stay millisecond-locked; let final shot absorb any tail delta
      if (i < nShots - 1) {
        needDur = Number(sh.dur.toFixed(3));
      } else {
        const usedSoFar = shotDurs.reduce((a, b) => a + b, 0);
        needDur = Number(Math.max(1.5, totalWithOverlaps - usedSoFar).toFixed(3));
      }
    } else {
      needDur = Number((totalWithOverlaps * sh.weight).toFixed(3));
    }
    const needFrames = Math.ceil(needDur * FPS);
    shotDurs.push(needDur);

    // Feed looped 24fps image stream directly into cubic perspective filter (zero zoompan jitter!)
    inputs.push('-loop', '1', '-framerate', String(FPS), '-t', (needDur + 0.1).toFixed(3), '-i', imgPath);
    vfParts.push(
      `[${i}:v]${buildFlickerFreeMotionFilter(sh.motion, needFrames, grade)},trim=duration=${needDur.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`
    );
  }

  let curLabel = '[v0]';
  let curDur = shotDurs[0];
  for (let i = 1; i < nShots; i++) {
    const offset = Math.max(0.25, curDur - INNER_XFADE);
    const nextLabel = i === nShots - 1 ? '[vbase]' : `[vx${i}]`;
    vfParts.push(`${curLabel}[v${i}]xfade=transition=fade:duration=${INNER_XFADE}:offset=${offset.toFixed(3)}${nextLabel}`);
    curLabel = nextLabel;
    curDur = offset + shotDurs[i];
  }
  if (nShots === 1) vfParts.push('[v0]copy[vbase]');

  const ovIdx = nShots;
  const voIdx = nShots + 1;
  inputs.push('-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-r', String(FPS), '-i', 'pipe:0');
  inputs.push('-i', voInfo.wav);

  const introFade = isFirst ? ',fade=t=in:st=0:d=0.80' : '';
  const outroFade = isFinale ? `,fade=t=out:st=${(sceneDur - 1.15).toFixed(2)}:d=1.10` : '';

  vfParts.push(`[${ovIdx}:v]settb=1/12288,setpts=PTS-STARTPTS[ov_sync]`);
  vfParts.push(
    `[vbase][ov_sync]overlay=0:0:shortest=1:format=auto,trim=duration=${sceneDur.toFixed(2)},setpts=PTS-STARTPTS${introFade}${outroFade},format=yuv420p,settb=1/12288[vout]`
  );
  vfParts.push(
    `[${voIdx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${VO_DELAY_MS}|${VO_DELAY_MS},apad=whole_dur=${sceneDur.toFixed(3)},atrim=duration=${sceneDur.toFixed(3)}[aout]`
  );

  const sceneOut = path.join(TMP_DIR, `${scene.id}.mp4`);
  // Reuse already-rendered scene MP4 if newer than its VO wav (avoids wasting minutes on unchanged scenes)
  if (fs.existsSync(sceneOut) && fs.statSync(sceneOut).size > 250_000) {
    const outMtime = fs.statSync(sceneOut).mtimeMs;
    const voMtime = fs.statSync(voInfo.wav).mtimeMs;
    const cachedDur = probeDuration(sceneOut);
    if (outMtime > voMtime && Math.abs(cachedDur - sceneDur) < 0.35) {
      console.log(`  [Scene ${si + 1}/${SCENES.length}] ${scene.id}: ${cachedDur.toFixed(2)}s (reused flicker-free cache)`);
      return { id: scene.id, path: sceneOut, dur: cachedDur };
    }
  }
  const args = [
    '-y', ...inputs,
    '-filter_complex', vfParts.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    sceneOut,
  ];

  const proc = spawn(ffmpegPath, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  proc.setMaxListeners(0);
  proc.stdin.setMaxListeners(0);
  let stderrBuf = '';
  proc.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
    if (stderrBuf.length > 4000) stderrBuf = stderrBuf.slice(-4000);
  });

  const totalFrames = Math.ceil(sceneDur * FPS) + 2;
  const t0 = Date.now();
  for (let f = 0; f < totalFrames; f++) {
    if (proc.killed || proc.exitCode !== null) break;
    const rgba = renderFrameRgba(scene, f / FPS, sceneDur);
    const ok = proc.stdin.write(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength));
    if (!ok) {
      await Promise.race([once(proc.stdin, 'drain'), once(proc, 'close')]);
    }
  }
  proc.stdin.end();
  const [code] = await once(proc, 'close');
  if (code !== 0) {
    console.error(`[FFMPEG FAIL ${scene.id}]\n${stderrBuf.slice(-2000)}`);
    throw new Error(`Scene ${scene.id} failed with exit code ${code}`);
  }

  const actualDur = probeDuration(sceneOut);
  console.log(
    `  [Scene ${si + 1}/${SCENES.length}] ${scene.id}: ${actualDur.toFixed(2)}s (VO=${voInfo.duration.toFixed(2)}s, ${nShots} shots, ${totalFrames} UI frames in ${((Date.now() - t0) / 1000).toFixed(1)}s)`
  );
  return { id: scene.id, path: sceneOut, dur: actualDur };
}

console.log(`=== Step 1: Rendering 9 Beat-Synced Flicker-Free Scenes (${CONCURRENCY}x parallel) ===`);
const rendered = new Array(SCENES.length);
for (let start = 0; start < SCENES.length; start += CONCURRENCY) {
  const batch = [];
  for (let j = start; j < Math.min(SCENES.length, start + CONCURRENCY); j++) {
    batch.push(
      renderScene(SCENES[j], j, voManifest[SCENES[j].id]).then((res) => {
        rendered[j] = res;
      })
    );
  }
  await Promise.all(batch);
}

let runningTime = 0;
const marks = {};
for (let i = 0; i < rendered.length; i++) {
  marks[rendered[i].id] = runningTime;
  runningTime += i === 0 ? rendered[i].dur : rendered[i].dur - SCENE_XFADE;
}

console.log('\n=== Step 2: Mastering 4-Act Broadcast Acoustic Film Score + Sidechain Ducking + 1080p MP4 ===');
const act1Track = path.join(MUSIC_DIR, '493_beautiful_dream.mp3');
const act2Track = path.join(MUSIC_DIR, '839_tears_of_joy.mp3');

const masterInputs = rendered.map((s) => ['-i', s.path]).flat();
const m1Idx = rendered.length;
const m2Idx = rendered.length + 1;
masterInputs.push('-i', act1Track, '-i', act2Track);

const mParts = [];
for (let i = 0; i < rendered.length; i++) {
  mParts.push(`[${i}:v]settb=1/12288,format=yuv420p[sv${i}]`);
  mParts.push(`[${i}:a]aformat=sample_rates=48000:channel_layouts=stereo[sa${i}]`);
}

let vPrev = '[sv0]';
let aPrev = '[sa0]';
let accDur = rendered[0].dur;
for (let i = 1; i < rendered.length; i++) {
  const offset = Math.max(0.2, accDur - SCENE_XFADE);
  const vNext = i === rendered.length - 1 ? '[vfilm]' : `[vx${i}]`;
  const aNext = i === rendered.length - 1 ? '[vofull]' : `[ax${i}]`;
  mParts.push(`${vPrev}[sv${i}]xfade=transition=fade:duration=${SCENE_XFADE}:offset=${offset.toFixed(3)}${vNext}`);
  mParts.push(`${aPrev}[sa${i}]acrossfade=d=${SCENE_XFADE}:c1=tri:c2=tri${aNext}`);
  vPrev = vNext;
  aPrev = aNext;
  accDur = offset + rendered[i].dur;
}

const finalDur = accDur;
const brandStart = marks['03_brand_reveal'] || 31.0;
const erStart = marks['08_health_er_qr'] || (finalDur - 29.0);
const finStart = marks['09_reunion_finale'] || (finalDur - 14.0);

const xf = 2.0;
const d1 = Number((brandStart + xf * 0.5).toFixed(2));
const d2 = Number((erStart - brandStart + xf).toFixed(2));
const d3 = Number((finStart - erStart + xf).toFixed(2));
const d4 = Number((finalDur - finStart + xf + 1.5).toFixed(2));

console.log(`  Timeline: ${finalDur.toFixed(1)}s | Brand@${brandStart.toFixed(1)}s | ER@${erStart.toFixed(1)}s | Finale@${finStart.toFixed(1)}s`);

mParts.push(`[${m1Idx}:a]asplit=2[m1a][m1b]`);
mParts.push(`[${m2Idx}:a]asplit=2[m2a][m2b]`);
mParts.push(`[m1a]aresample=48000,aformat=channel_layouts=stereo,atrim=start=0:duration=${d1},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.4[seg1]`);
mParts.push(`[m2a]aresample=48000,aformat=channel_layouts=stereo,atrim=start=2:duration=${d2},asetpts=PTS-STARTPTS[seg2]`);
mParts.push(`[m1b]aresample=48000,aformat=channel_layouts=stereo,atrim=start=34:duration=${d3},asetpts=PTS-STARTPTS,lowpass=f=2400,volume=0.82[seg3]`);
mParts.push(`[m2b]aresample=48000,aformat=channel_layouts=stereo,atrim=start=96:duration=${d4},asetpts=PTS-STARTPTS,volume=1.08[seg4]`);

mParts.push(`[seg1][seg2]acrossfade=d=${xf}:c1=tri:c2=tri[m12]`);
mParts.push(`[m12][seg3]acrossfade=d=${xf}:c1=tri:c2=tri[m123]`);
mParts.push(
  `[m123][seg4]acrossfade=d=${xf}:c1=tri:c2=tri,atrim=duration=${finalDur.toFixed(3)},asetpts=PTS-STARTPTS,volume=0.27,afade=t=out:st=${Math.max(5, finalDur - 3.0).toFixed(2)}:d=2.9[music_bed]`
);

mParts.push('[vofull]asplit=2[vo_main][vo_sc]');
mParts.push('[music_bed][vo_sc]sidechaincompress=threshold=0.015:ratio=4.6:attack=35:release=520:makeup=1[music_ducked]');
mParts.push('[vo_main][music_ducked]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9[afinal]');

try {
  execFileSync(
    ffmpegPath,
    [
      '-y', ...masterInputs,
      '-filter_complex', mParts.join(';'),
      '-map', '[vfilm]', '-map', '[afinal]',
      '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.2', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
      FINAL_MP4,
    ],
    { stdio: 'pipe' }
  );
} catch (err) {
  console.error('[MASTER FAIL]', err.stderr?.toString().slice(-2000));
  throw err;
}

fs.rmSync(TMP_DIR, { recursive: true, force: true });

const info = JSON.parse(
  execFileSync(ffprobeStatic.path, [
    '-v', 'error',
    '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels',
    '-of', 'json',
    FINAL_MP4,
  ]).toString()
);

const durSec = Number(info.format.duration);
const mins = Math.floor(durSec / 60);
const secs = Math.round(durSec % 60).toString().padStart(2, '0');
console.log(`\nDONE_FLICKER_FREE_PROMO! ${FINAL_MP4}`);
console.log(`Duration: ${durSec.toFixed(2)}s (${mins}:${secs}) | Size: ${(Number(info.format.size) / 1048576).toFixed(2)} MB`);
console.log(JSON.stringify(info.streams, null, 2));
