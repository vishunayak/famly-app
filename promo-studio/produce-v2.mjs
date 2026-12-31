import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { V2_SCENES } from './v2-storyboard.mjs';
import { renderFrameRgba } from './v2-motion-ui.mjs';

const CLIPS_DIR = path.resolve('media/free_clips');
const MUSIC_DIR = path.resolve('media/free_music');
const VO_DIR = path.resolve('media/v2_vo');
const TMP_DIR = path.resolve('media/_tmp_v2_scenes');
const OUT_DIR = path.resolve('output');
const FINAL_MP4 = path.join(OUT_DIR, 'FamlyNest-Promo-v2-1080p.mp4');

for (const d of [TMP_DIR, OUT_DIR]) fs.mkdirSync(d, { recursive: true });

/**
 * Curated 100% watermark-free landscape HD moving live-action shot plan for v2.
 * Automatically picks best available upgraded clips with safe fallback to verified clips.
 */
function pickClip(...candidates) {
  for (const name of candidates) {
    const p = path.join(CLIPS_DIR, name);
    if (fs.existsSync(p) && fs.statSync(p).size > 100_000) {
      const info = probeVideo(p);
      if (info.w >= info.h && info.w >= 1280 && info.dur >= 2.5) return { file: name, path: p, dur: info.dur };
    }
  }
  throw new Error(`No valid landscape HD clip found among: ${candidates.join(', ')}`);
}

function probeVideo(p) {
  try {
    const out = execFileSync(ffprobeStatic.path, [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height:format=duration',
      '-of', 'json', p,
    ]).toString();
    const j = JSON.parse(out);
    const st = j.streams?.[0] || {};
    return { w: st.width || 0, h: st.height || 0, dur: Number(j.format?.duration || 0) };
  } catch {
    return { w: 0, h: 0, dur: 0 };
  }
}

function probeDuration(file) {
  return Number(
    execFileSync(ffprobeStatic.path, [
      '-v', 'error', '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', file,
    ]).toString().trim()
  );
}

const SHOT_PLAN = {
  '01_distance': [
    { pick: ['25377_s1a_tea_morning.mp4'], ss: 1.0, weight: 0.36 },
    { pick: ['16420_rx_bottles_meds.mp4', '17540_s5b_doctor_rx.mp4'], ss: 0.5, weight: 0.28 },
    { pick: ['39803_s1b_apt_call.mp4'], ss: 0.5, weight: 0.36 },
  ],
  '02_brand_reveal': [
    { pick: ['100252_pour_tea_rustic.mp4', '9267_s1a_alt_pour_tea.mp4'], ss: 0.8, weight: 0.36 },
    { pick: ['21632_old_couple_table.mp4', '25033_s3_senior_garden.mp4'], ss: 0.5, weight: 0.64 },
  ],
  '03_whatsapp_magic': [
    { pick: ['22504_s4a_senior_phone.mp4'], ss: 2.0, weight: 0.56 },
    { pick: ['4915_s7b_hands_phone.mp4'], ss: 0.5, weight: 0.44 },
  ],
  '04_medical_guardrail': [
    { pick: ['39803_s1b_apt_call.mp4'], ss: 5.0, weight: 0.34 },
    { pick: ['17540_s5b_doctor_rx.mp4'], ss: 1.0, weight: 0.34 },
    { pick: ['10420_s5a_fresh_veg.mp4'], ss: 0.5, weight: 0.32 },
  ],
  '05_smart_split_sync': [
    { pick: ['8875_s5a_groceries_phone.mp4'], ss: 0.6, weight: 0.30 },
    { pick: ['42130_deliver_pkg_home.mp4', '31297_receive_parcel_door.mp4'], ss: 0.5, weight: 0.34 },
    { pick: ['39781_s6b_tablet_call.mp4', '10449_s6b_woman_videocall.mp4'], ss: 0.5, weight: 0.36 },
  ],
  '06_health_brain': [
    { pick: ['28149_doctor_bp_check.mp4', '17469_s8b_doctor_record.mp4'], ss: 1.0, weight: 0.36 },
    { pick: ['17603_doctor_chart_alt.mp4', '17469_s8b_doctor_record.mp4'], ss: 1.0, weight: 0.34 },
    { pick: ['4533_s2b_accounts.mp4'], ss: 1.5, weight: 0.30 },
  ],
  '07_er_handover': [
    { pick: ['2846_rain_window.mp4'], ss: 1.0, weight: 0.30 },
    { pick: ['5959_s8a_doctor_care.mp4'], ss: 1.0, weight: 0.35 },
    { pick: ['48385_doctor_records_alt.mp4', '17469_s8b_doctor_record.mp4'], ss: 0.8, weight: 0.35 },
  ],
  '08_finale': [
    { pick: ['4523_s9a_family_videocall.mp4'], ss: 0.5, weight: 0.42 },
    { pick: ['22510_s9a_senior_sunset.mp4'], ss: 2.0, weight: 0.30 },
    { pick: ['6472_s9a_three_gen_sunset.mp4'], ss: 1.0, weight: 0.28 },
  ],
};

const voManifestPath = path.join(VO_DIR, 'manifest.json');
if (!fs.existsSync(voManifestPath)) {
  throw new Error(`Missing ${voManifestPath}. Run v2-generate-vo.mjs first.`);
}
const voManifest = JSON.parse(fs.readFileSync(voManifestPath, 'utf8'));

const FPS = 24;
const INNER_XFADE = 0.45;
const SCENE_XFADE = 0.60;
const VO_DELAY_MS = 380;

async function renderSceneWithLiveUi(scene, si, voInfo) {
  const isFirst = si === 0;
  const isBrand = scene.id === '02_brand_reveal';
  const isER = scene.id === '07_er_handover';
  const isFinale = scene.id === '08_finale';

  const sceneDur = isFinale
    ? Number(Math.max(15.2, voInfo.duration + 4.2).toFixed(2))
    : isBrand
    ? Number(Math.max(11.4, voInfo.duration + 2.1).toFixed(2))
    : Number(Math.max(scene.targetSec - 0.6, voInfo.duration + 1.05).toFixed(2));

  const shotDefs = SHOT_PLAN[scene.id];
  const resolved = shotDefs.map((d) => ({ ...d, clip: pickClip(...d.pick) }));
  const nShots = resolved.length;
  const totalWithOverlaps = sceneDur + INNER_XFADE * (nShots - 1);

  const inputs = [];
  const vfParts = [];
  const shotDurs = [];

  // Rich warm teal & golden-amber commercial grade (composed twilight forest-teal for ER)
  const grade = isER
    ? 'eq=contrast=1.08:saturation=0.92:brightness=-0.03,colorbalance=bs=0.07:gs=0.03:rs=-0.05,vignette=PI/5'
    : 'eq=contrast=1.06:saturation=1.09:brightness=0.01,colorbalance=rs=0.025:gs=0.01:bs=-0.015,vignette=PI/6';

  for (let i = 0; i < nShots; i++) {
    const sh = resolved[i];
    const needDur = Number((totalWithOverlaps * sh.weight).toFixed(3));
    shotDurs.push(needDur);

    const avail = Math.max(0.5, sh.clip.dur - sh.ss);
    let ss = sh.ss;
    let slowFactor = 1.0;
    if (avail < needDur + 0.25) {
      ss = 0;
      slowFactor = sh.clip.dur < needDur + 0.2 ? Math.min(1.65, (needDur + 0.3) / Math.max(1, sh.clip.dur - 0.1)) : 1.0;
    }

    inputs.push('-ss', ss.toFixed(2), '-i', sh.clip.path);
    const ptsExpr = slowFactor > 1.01 ? `setpts=${slowFactor.toFixed(3)}*(PTS-STARTPTS)` : 'setpts=PTS-STARTPTS';
    vfParts.push(
      `[${i}:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=${FPS},setsar=1,${grade},${ptsExpr},trim=duration=${needDur.toFixed(3)},setpts=PTS-STARTPTS,format=yuv420p,settb=1/12288[v${i}]`
    );
  }

  let curLabel = '[v0]';
  let curDur = shotDurs[0];
  for (let i = 1; i < nShots; i++) {
    const offset = Math.max(0.2, curDur - INNER_XFADE);
    const nextLabel = i === nShots - 1 ? '[vbase]' : `[vx${i}]`;
    vfParts.push(`${curLabel}[v${i}]xfade=transition=fade:duration=${INNER_XFADE}:offset=${offset.toFixed(3)}${nextLabel}`);
    curLabel = nextLabel;
    curDur = offset + shotDurs[i];
  }
  if (nShots === 1) vfParts.push('[v0]copy[vbase]');

  // Input nShots = live 24fps raw RGBA animated glass UI piped from Node stdin!
  // Input nShots + 1 = warm female VO WAV
  const ovIdx = nShots;
  const voIdx = nShots + 1;
  inputs.push('-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-r', String(FPS), '-i', 'pipe:0');
  inputs.push('-i', voInfo.wav);

  const introFade = isFirst ? ',fade=t=in:st=0:d=0.75' : '';
  const outroFade = isFinale ? `,fade=t=out:st=${(sceneDur - 1.1).toFixed(2)}:d=1.05` : '';

  vfParts.push(
    `[vbase][${ovIdx}:v]overlay=0:0:shortest=1:format=auto,trim=duration=${sceneDur.toFixed(2)},setpts=PTS-STARTPTS${introFade}${outroFade},format=yuv420p,settb=1/12288[vout]`
  );
  vfParts.push(
    `[${voIdx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${VO_DELAY_MS}|${VO_DELAY_MS},apad=whole_dur=${sceneDur.toFixed(3)},atrim=duration=${sceneDur.toFixed(3)}[aout]`
  );

  const sceneOut = path.join(TMP_DIR, `${scene.id}.mp4`);
  const args = [
    '-y', ...inputs,
    '-filter_complex', vfParts.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    sceneOut,
  ];

  const proc = spawn(ffmpegPath, args, { stdio: ['pipe', 'ignore', 'pipe'] });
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
    console.error(`[FFMPEG FAIL ${scene.id}]\n${stderrBuf.slice(-1800)}`);
    throw new Error(`Scene ${scene.id} failed with exit code ${code}`);
  }

  const actualDur = probeDuration(sceneOut);
  const clipNames = resolved.map((r) => r.clip.file.split('_')[0]).join('+');
  console.log(`  [Scene ${si + 1}/8] ${scene.id}: ${actualDur.toFixed(2)}s (VO=${voInfo.duration.toFixed(2)}s, ${totalFrames} anim frames in ${((Date.now() - t0) / 1000).toFixed(1)}s, clips=${clipNames})`);
  return { id: scene.id, path: sceneOut, dur: actualDur };
}

console.log('=== Step 1: Rendering 8 Scenes with Live Action + 24fps Animated Glass UI + Female VO ===');
const rendered = [];
let runningTime = 0;
const marks = {};

for (let i = 0; i < V2_SCENES.length; i++) {
  const sc = V2_SCENES[i];
  marks[sc.id] = runningTime;
  const res = await renderSceneWithLiveUi(sc, i, voManifest[sc.id]);
  rendered.push(res);
  runningTime += (i === 0 ? res.dur : res.dur - SCENE_XFADE);
}

console.log(`\n=== Step 2: Mastering 3-Act Studio Acoustic Film Score + Ducking + 1080p MP4 ===`);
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
const brandStart = marks['02_brand_reveal'] || 14.0;
const erStart = marks['07_er_handover'] || (finalDur - 31.0);
const finStart = marks['08_finale'] || (finalDur - 15.0);

const xf = 2.0;
const d1 = Number((brandStart + xf * 0.5).toFixed(2));
const d2 = Number(((erStart - brandStart) + xf).toFixed(2));
const d3 = Number(((finStart - erStart) + xf).toFixed(2));
const d4 = Number(((finalDur - finStart) + xf + 1.0).toFixed(2));

console.log(`  Timeline: ${finalDur.toFixed(1)}s | Brand@${brandStart.toFixed(1)}s | ER@${erStart.toFixed(1)}s | Finale@${finStart.toFixed(1)}s`);

// 4-segment emotional arc matching user's brief:
// 1) Delicate solo felt piano (Act I)
// 2) Uplifting acoustic guitar & cello groove (Brand Reveal -> Health Brain)
// 3) Calm, warm, low-passed reassuring string/piano pad (ER Handover Mode)
// 4) Soaring warm piano-and-strings resolution (Emotional Payoff & Finale)
mParts.push(`[${m1Idx}:a]asplit=2[m1a][m1b]`);
mParts.push(`[${m2Idx}:a]asplit=2[m2a][m2b]`);
mParts.push(`[m1a]aresample=48000,aformat=channel_layouts=stereo,atrim=start=0:duration=${d1},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.4[seg1]`);
mParts.push(`[m2a]aresample=48000,aformat=channel_layouts=stereo,atrim=start=2:duration=${d2},asetpts=PTS-STARTPTS[seg2]`);
mParts.push(`[m1b]aresample=48000,aformat=channel_layouts=stereo,atrim=start=34:duration=${d3},asetpts=PTS-STARTPTS,lowpass=f=2400,volume=0.82[seg3]`);
mParts.push(`[m2b]aresample=48000,aformat=channel_layouts=stereo,atrim=start=96:duration=${d4},asetpts=PTS-STARTPTS,volume=1.08[seg4]`);

mParts.push(`[seg1][seg2]acrossfade=d=${xf}:c1=tri:c2=tri[m12]`);
mParts.push(`[m12][seg3]acrossfade=d=${xf}:c1=tri:c2=tri[m123]`);
mParts.push(`[m123][seg4]acrossfade=d=${xf}:c1=tri:c2=tri,atrim=duration=${finalDur.toFixed(3)},asetpts=PTS-STARTPTS,volume=0.28,afade=t=out:st=${Math.max(5, finalDur - 3.0).toFixed(2)}:d=2.9[music_bed]`);

// Broadcast sidechain ducking beneath female narrator + -14 LUFS mastering
mParts.push('[vofull]asplit=2[vo_main][vo_sc]');
mParts.push('[music_bed][vo_sc]sidechaincompress=threshold=0.015:ratio=4.8:attack=35:release=500:makeup=1[music_ducked]');
mParts.push('[vo_main][music_ducked]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9[afinal]');

try {
  execFileSync(ffmpegPath, [
    '-y', ...masterInputs,
    '-filter_complex', mParts.join(';'),
    '-map', '[vfilm]', '-map', '[afinal]',
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.2', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    FINAL_MP4,
  ], { stdio: 'pipe' });
} catch (err) {
  console.error('[MASTER FAIL]', err.stderr?.toString().slice(-1800));
  throw err;
}

const info = JSON.parse(
  execFileSync(ffprobeStatic.path, [
    '-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels',
    '-of', 'json', FINAL_MP4,
  ]).toString()
);

const durSec = Number(info.format.duration);
const mins = Math.floor(durSec / 60);
const secs = Math.round(durSec % 60).toString().padStart(2, '0');
console.log(`\nDONE_V2! ${FINAL_MP4}`);
console.log(`Duration: ${durSec.toFixed(2)}s (${mins}:${secs}) | Size: ${(Number(info.format.size) / 1048576).toFixed(2)} MB`);
console.log(JSON.stringify(info.streams, null, 2));
