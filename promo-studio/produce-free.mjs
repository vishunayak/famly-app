import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { SCENES } from './storyboard.mjs';
import { renderFreeOverlayPng } from './overlays-free.mjs';

const CLIPS_DIR = path.resolve('media/free_clips');
const MUSIC_DIR = path.resolve('media/free_music');
const VO_DIR = path.resolve('media/free_vo');
const OV_DIR = path.resolve('media/free_overlays');
const TMP_DIR = path.resolve('media/_tmp_free_scenes');
const OUT_DIR = path.resolve('output');
const FINAL_MP4 = path.join(OUT_DIR, 'FamlyNest-Demo-Promo-1080p.mp4');

for (const d of [OV_DIR, TMP_DIR, OUT_DIR]) fs.mkdirSync(d, { recursive: true });

/** Curated 100% landscape HD watermark-free moving live-action shot plan */
const SHOT_PLAN = {
  '01_distance': [
    { file: '25377_s1a_tea_morning.mp4', ss: 1.5, weight: 0.52 },
    { file: '39803_s1b_apt_call.mp4', ss: 0.5, weight: 0.48 },
  ],
  '02_juggle': [
    { file: '4938_s2a_hands_laptop.mp4', ss: 0.5, weight: 0.48 },
    { file: '4533_s2b_accounts.mp4', ss: 1.0, weight: 0.52 },
  ],
  '03_meet_famlynest': [
    { file: '9267_s1a_alt_pour_tea.mp4', ss: 1.0, weight: 0.40 },
    { file: '25033_s3_senior_garden.mp4', ss: 0.5, weight: 0.60 },
  ],
  '04_whatsapp_voice': [
    { file: '22504_s4a_senior_phone.mp4', ss: 2.0, weight: 0.58 },
    { file: '4915_s7b_hands_phone.mp4', ss: 0.5, weight: 0.42 },
  ],
  '05_smart_cart_safety': [
    { file: '8875_s5a_groceries_phone.mp4', ss: 0.8, weight: 0.36 },
    { file: '10420_s5a_fresh_veg.mp4', ss: 0.5, weight: 0.30 },
    { file: '17540_s5b_doctor_rx.mp4', ss: 1.0, weight: 0.34 },
  ],
  '06_siblings_sync': [
    { file: '39781_s6b_tablet_call.mp4', ss: 0.5, weight: 0.58 },
    { file: '10449_s6b_woman_videocall.mp4', ss: 0.2, weight: 0.42 },
  ],
  '07_bills_bookings': [
    { file: '32182_s7a_senior_woman_device.mp4', ss: 0.2, weight: 0.54 },
    { file: '4915_s7b_hands_phone.mp4', ss: 6.0, weight: 0.46 },
  ],
  '08_er_handover': [
    { file: '5959_s8a_doctor_care.mp4', ss: 1.0, weight: 0.48 },
    { file: '17469_s8b_doctor_record.mp4', ss: 1.5, weight: 0.52 },
  ],
  '09_reunion_finale': [
    { file: '4523_s9a_family_videocall.mp4', ss: 0.5, weight: 0.40 },
    { file: '22510_s9a_senior_sunset.mp4', ss: 2.0, weight: 0.32 },
    { file: '6472_s9a_three_gen_sunset.mp4', ss: 1.0, weight: 0.28 },
  ],
};

function probeDuration(file) {
  return Number(
    execFileSync(ffprobeStatic.path, [
      '-v', 'error', '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', file,
    ]).toString().trim()
  );
}

function runFfmpeg(args, label) {
  try {
    execFileSync(ffmpegPath, args, { stdio: 'pipe' });
  } catch (err) {
    const stderr = err.stderr?.toString() || err.message;
    console.error(`[FFMPEG FAIL: ${label}]\n${stderr.slice(-1800)}`);
    throw err;
  }
}

const voManifestPath = path.join(VO_DIR, 'manifest.json');
if (!fs.existsSync(voManifestPath)) {
  throw new Error(`Missing ${voManifestPath}. Run generate-free-vo.mjs first.`);
}
const voManifest = JSON.parse(fs.readFileSync(voManifestPath, 'utf8'));

const FPS = 24;
const INNER_XFADE = 0.50;
const SCENE_XFADE = 0.65;
const VO_DELAY_MS = 520;

const renderedScenes = [];
let runningTimelineSec = 0;
let scene3StartSec = 28.0;

console.log('=== Step 1: Rendering 9 Cinema Scenes with Live Action + Glass UI + Female VO ===');

for (let si = 0; si < SCENES.length; si++) {
  const scene = SCENES[si];
  const voInfo = voManifest[scene.id];
  if (!voInfo) throw new Error(`Missing VO for ${scene.id}`);

  if (scene.id === '03_meet_famlynest') {
    scene3StartSec = Math.max(20, runningTimelineSec);
  }

  const isFirst = si === 0;
  const isFinale = scene.id === '09_reunion_finale';
  const isER = scene.id === '08_er_handover';

  // Exact scene duration driven cleanly by female narration length
  const sceneDur = isFinale
    ? Number(Math.max(17.5, voInfo.duration + 4.8).toFixed(2))
    : Number(Math.max(11.8, voInfo.duration + 1.45).toFixed(2));

  // Ensure crisp 1080p transparent overlay PNG exists
  const overlayPng = path.join(OV_DIR, `${scene.id}.png`);
  renderFreeOverlayPng(scene.id, scene.overlay, overlayPng);

  const shots = SHOT_PLAN[scene.id];
  const nShots = shots.length;
  const totalWithOverlaps = sceneDur + INNER_XFADE * (nShots - 1);

  const inputs = [];
  const vfParts = [];
  const shotDurs = [];

  // Unified cinema color polish
  const grade = isER
    ? 'eq=contrast=1.06:saturation=1.02:brightness=-0.01,colorbalance=bs=0.05:gs=0.02:rs=-0.03,vignette=PI/6'
    : 'eq=contrast=1.05:saturation=1.07:brightness=0.01,vignette=PI/6';

  for (let i = 0; i < nShots; i++) {
    const sh = shots[i];
    const clipPath = path.join(CLIPS_DIR, sh.file);
    if (!fs.existsSync(clipPath)) throw new Error(`Missing clip: ${clipPath}`);
    const srcDur = probeDuration(clipPath);
    const needDur = Number((totalWithOverlaps * sh.weight).toFixed(3));
    shotDurs.push(needDur);

    const avail = Math.max(0.5, srcDur - sh.ss);
    // Gentle cinema slow-motion if source clip is slightly shorter than needed segment
    let ss = sh.ss;
    let slowFactor = 1.0;
    if (avail < needDur + 0.25) {
      ss = 0;
      slowFactor = srcDur < needDur + 0.2 ? Math.min(1.65, (needDur + 0.3) / Math.max(1, srcDur - 0.1)) : 1.0;
    }

    inputs.push('-ss', ss.toFixed(2), '-i', clipPath);
    const ptsExpr = slowFactor > 1.01 ? `setpts=${slowFactor.toFixed(3)}*(PTS-STARTPTS)` : 'setpts=PTS-STARTPTS';
    vfParts.push(
      `[${i}:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=${FPS},setsar=1,${grade},${ptsExpr},trim=duration=${needDur.toFixed(3)},setpts=PTS-STARTPTS,format=yuv420p,settb=1/12288[v${i}]`
    );
  }

  // Chain shots inside scene with smooth INNER_XFADE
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

  // Overlay PNG input index = nShots, Voiceover WAV input index = nShots + 1
  const ovIdx = nShots;
  const voIdx = nShots + 1;
  inputs.push('-loop', '1', '-t', sceneDur.toFixed(2), '-i', overlayPng);
  inputs.push('-i', voInfo.wav);

  const ovStart = isFinale ? Math.max(7.5, voInfo.duration - 2.6) : (scene.id === '03_meet_famlynest' ? 1.4 : 1.1);
  const ovFadeOut = isFinale
    ? ''
    : `,fade=t=out:st=${Math.max(ovStart + 1.5, sceneDur - 0.85).toFixed(2)}:d=0.45:alpha=1`;

  vfParts.push(
    `[${ovIdx}:v]fps=${FPS},format=rgba,fade=t=in:st=${ovStart.toFixed(2)}:d=0.55:alpha=1${ovFadeOut}[ov]`
  );

  const introFade = isFirst ? ',fade=t=in:st=0:d=0.85' : '';
  const outroFade = isFinale ? `,fade=t=out:st=${(sceneDur - 1.1).toFixed(2)}:d=1.05` : '';

  vfParts.push(
    `[vbase][ov]overlay=0:0:shortest=1:format=auto,trim=duration=${sceneDur.toFixed(2)},setpts=PTS-STARTPTS${introFade}${outroFade},format=yuv420p,settb=1/12288[vout]`
  );

  // Pad VO with clean silence to exact sceneDur
  vfParts.push(
    `[${voIdx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${VO_DELAY_MS}|${VO_DELAY_MS},apad=whole_dur=${sceneDur.toFixed(3)},atrim=duration=${sceneDur.toFixed(3)}[aout]`
  );

  const sceneOut = path.join(TMP_DIR, `${scene.id}.mp4`);
  runFfmpeg([
    '-y', ...inputs,
    '-filter_complex', vfParts.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    sceneOut,
  ], scene.id);

  const actualDur = probeDuration(sceneOut);
  renderedScenes.push({ id: scene.id, path: sceneOut, dur: actualDur });
  runningTimelineSec += (si === 0 ? actualDur : actualDur - SCENE_XFADE);
  console.log(`  [Scene ${si + 1}/9] ${scene.id}: ${actualDur.toFixed(2)}s (VO=${voInfo.duration.toFixed(2)}s, timeline=${runningTimelineSec.toFixed(1)}s)`);
}

console.log(`\n=== Step 2: Mastering Full 2-Act Soundtrack + Sidechain Ducking + Final 1080p MP4 ===`);
console.log(`  Total film target length: ${runningTimelineSec.toFixed(1)}s | Act II music lift at: ${scene3StartSec.toFixed(1)}s`);

const act1Music = path.join(MUSIC_DIR, '493_beautiful_dream.mp3');
const act2Music = path.join(MUSIC_DIR, '839_tears_of_joy.mp3');
if (!fs.existsSync(act1Music) || !fs.existsSync(act2Music)) {
  throw new Error('Missing studio music tracks in media/free_music');
}

const masterInputs = [];
for (const s of renderedScenes) masterInputs.push('-i', s.path);
const m1Idx = renderedScenes.length;
const m2Idx = renderedScenes.length + 1;
masterInputs.push('-i', act1Music);
masterInputs.push('-i', act2Music);

const mParts = [];

// Normalize timebase on every scene stream before chaining xfade
for (let i = 0; i < renderedScenes.length; i++) {
  mParts.push(`[${i}:v]settb=1/12288,format=yuv420p[sv${i}]`);
  mParts.push(`[${i}:a]aformat=sample_rates=48000:channel_layouts=stereo[sa${i}]`);
}

let vPrev = '[sv0]';
let aPrev = '[sa0]';
let accDur = renderedScenes[0].dur;

for (let i = 1; i < renderedScenes.length; i++) {
  const offset = Math.max(0.2, accDur - SCENE_XFADE);
  const vNext = i === renderedScenes.length - 1 ? '[vfilm]' : `[vx${i}]`;
  const aNext = i === renderedScenes.length - 1 ? '[vofull]' : `[ax${i}]`;
  mParts.push(`${vPrev}[sv${i}]xfade=transition=fade:duration=${SCENE_XFADE}:offset=${offset.toFixed(3)}${vNext}`);
  mParts.push(`${aPrev}[sa${i}]acrossfade=d=${SCENE_XFADE}:c1=tri:c2=tri${aNext}`);
  vPrev = vNext;
  aPrev = aNext;
  accDur = offset + renderedScenes[i].dur;
}

const finalDur = accDur;
const musicXfade = 2.6;
const act1Dur = Number((scene3StartSec + musicXfade * 0.5).toFixed(2));
const act2Need = Number((finalDur - act1Dur + musicXfade + 1.0).toFixed(2));

// Build seamless 2-Act real studio acoustic score:
// Act I (493 Beautiful Dream — intimate piano/acoustic) lifts into Act II-III (839 Tears of Joy — uplifting sunlit acoustic/strings) right at "Meet FamlyNest"
mParts.push(
  `[${m1Idx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=start=0:duration=${act1Dur},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.6[m1]`
);
mParts.push(
  `[${m2Idx}:a]aresample=48000,aformat=channel_layouts=stereo,aloop=loop=-1:size=48000000,atrim=start=0:duration=${act2Need.toFixed(2)},asetpts=PTS-STARTPTS[m2]`
);
mParts.push(
  `[m1][m2]acrossfade=d=${musicXfade}:c1=tri:c2=tri,atrim=duration=${finalDur.toFixed(3)},asetpts=PTS-STARTPTS,volume=0.27,afade=t=out:st=${Math.max(5, finalDur - 3.2).toFixed(2)}:d=3.1[music_bed]`
);

// Broadcast sidechain ducking under Neerja's warm Indian-English voice + -14 LUFS loudness normalization
mParts.push('[vofull]asplit=2[vo_main][vo_sc]');
mParts.push(
  '[music_bed][vo_sc]sidechaincompress=threshold=0.016:ratio=4.8:attack=35:release=520:makeup=1[music_ducked]'
);
mParts.push(
  '[vo_main][music_ducked]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9[afinal]'
);

runFfmpeg([
  '-y', ...masterInputs,
  '-filter_complex', mParts.join(';'),
  '-map', '[vfilm]', '-map', '[afinal]',
  '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.2', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
  FINAL_MP4,
], 'FINAL_MASTER');

const finalInfo = JSON.parse(
  execFileSync(ffprobeStatic.path, [
    '-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels',
    '-of', 'json', FINAL_MP4,
  ]).toString()
);

const sizeMb = (Number(finalInfo.format.size) / (1024 * 1024)).toFixed(2);
const durSec = Number(finalInfo.format.duration);
const mins = Math.floor(durSec / 60);
const secs = Math.round(durSec % 60).toString().padStart(2, '0');
console.log(`\nDONE! ${FINAL_MP4}`);
console.log(`Duration: ${durSec.toFixed(2)}s (${mins}:${secs}) | Size: ${sizeMb} MB`);
console.log(JSON.stringify(finalInfo.streams, null, 2));
