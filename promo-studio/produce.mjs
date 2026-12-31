import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import {
  CAST_REFERENCES,
  LYRIA_SCORE_PROMPT,
  SCENES,
  VOICE_DESIGN_SPEC,
} from './storyboard.mjs';
import { renderOverlayPng } from './overlays.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_ENV = path.resolve(__dirname, '..', '.env');
const MEDIA_DIR = path.join(__dirname, 'media');
const REF_DIR = path.join(MEDIA_DIR, 'refs');
const VO_DIR = path.join(MEDIA_DIR, 'vo');
const CLIP_DIR = path.join(MEDIA_DIR, 'clips');
const OVERLAY_DIR = path.join(MEDIA_DIR, 'overlays');
const OUT_DIR = path.join(__dirname, 'output');
const STATE_PATH = path.join(MEDIA_DIR, 'studio-state.json');

for (const d of [MEDIA_DIR, REF_DIR, VO_DIR, CLIP_DIR, OVERLAY_DIR, OUT_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

function loadDotEnv() {
  if (process.env.GEMINI_API_KEY) return;
  if (!fs.existsSync(ROOT_ENV)) return;
  const raw = fs.readFileSync(ROOT_ENV, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (k && v && !process.env[k]) process.env[k] = v;
  }
}

function readState() {
  if (!fs.existsSync(STATE_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function saveState(patch) {
  const next = { ...readState(), ...patch };
  fs.writeFileSync(STATE_PATH, JSON.stringify(next, null, 2));
  return next;
}

function runFfmpeg(args, label) {
  console.log(`[ffmpeg] ${label}...`);
  execFileSync(ffmpegPath, args, { stdio: 'inherit' });
}

function probeDuration(filePath) {
  const out = execFileSync(ffprobeStatic.path, [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ])
    .toString()
    .trim();
  return Number(out) || 0;
}

function hasAudioStream(filePath) {
  try {
    const out = execFileSync(ffprobeStatic.path, [
      '-v',
      'error',
      '-select_streams',
      'a',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ])
      .toString()
      .trim();
    return out.includes('audio');
  } catch {
    return false;
  }
}

function sanitizeErr(err) {
  const key = process.env.GEMINI_API_KEY || '';
  let msg = err?.message || String(err);
  if (key && key.length >= 8) msg = msg.replaceAll(key, '[REDACTED]');
  return msg.slice(0, 600);
}

async function ensureCastReferences(ai) {
  console.log('\n=== STAGE 1: Consistent Cast Reference Portraits (Nano Banana 3) ===');
  for (const ref of CAST_REFERENCES) {
    const outFile = path.join(REF_DIR, ref.file);
    if (fs.existsSync(outFile) && fs.statSync(outFile).size > 15_000) {
      console.log(`  [cached] ${ref.key} -> ${ref.file}`);
      continue;
    }
    console.log(`  [gen] ${ref.key} portrait...`);
    let resp;
    try {
      resp = await ai.interactions.create({
        model: 'gemini-nano-banana-3',
        input: ref.prompt,
        response_modalities: ['image'],
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'image',
          mime_type: 'image/jpeg',
          aspect_ratio: '16:9',
          image_size: '2K',
        },
      });
    } catch (err) {
      console.warn(
        `  [fallback] Nano Banana 3 unavailable (${sanitizeErr(err)}); trying gemini-nano-banana-2.1...`
      );
      resp = await ai.interactions.create({
        model: 'gemini-nano-banana-2.1',
        input: ref.prompt,
        response_modalities: ['image'],
        response_format: {
          type: 'image',
          mime_type: 'image/jpeg',
          aspect_ratio: '16:9',
          image_size: '2K',
        },
      });
    }
    if (!resp.output_image?.data) {
      throw new Error(`No image returned for cast ref ${ref.key}`);
    }
    fs.writeFileSync(outFile, Buffer.from(resp.output_image.data, 'base64'));
    console.log(`  [saved] ${ref.file} (${Math.round(fs.statSync(outFile).size / 1024)} KB)`);
  }
}

async function ensureFemaleVoice(aiBeta) {
  const state = readState();
  if (state.voiceId) {
    console.log(`  [cached] Using Voice Design ID: ${state.voiceId}`);
    return state.voiceId;
  }
  console.log('  [gen] Designing Warm Modern Indian-English Female Narrator...');
  try {
    const created = await aiBeta.voices.create({
      store: true,
      voice: {
        model: 'gemini-3.8-flash-tts',
        type: 'prompted',
        display_name: VOICE_DESIGN_SPEC.display_name,
        gender: VOICE_DESIGN_SPEC.gender,
        language_code: VOICE_DESIGN_SPEC.language_code,
        prompted: { input: VOICE_DESIGN_SPEC.promptedInput },
      },
    });
    if (created?.id) {
      if (created.sample_audio?.data) {
        fs.writeFileSync(
          path.join(VO_DIR, '_voice_preview.wav'),
          Buffer.from(created.sample_audio.data, 'base64')
        );
      }
      saveState({ voiceId: created.id });
      console.log(`  [created] Custom female voice: ${created.id}`);
      return created.id;
    }
  } catch (err) {
    console.warn(
      `  [fallback] Voice Design unavailable (${sanitizeErr(err)}); using studio prebuilt ${VOICE_DESIGN_SPEC.fallbackPrebuilt}.`
    );
  }
  saveState({ voiceId: VOICE_DESIGN_SPEC.fallbackPrebuilt });
  return VOICE_DESIGN_SPEC.fallbackPrebuilt;
}

async function ensureVoiceovers(aiBeta) {
  console.log('\n=== STAGE 2: Studio Female Voiceover (Gemini 3.8 Flash TTS) ===');
  const voiceId = await ensureFemaleVoice(aiBeta);

  for (const scene of SCENES) {
    const outFile = path.join(VO_DIR, `${scene.id}.wav`);
    if (fs.existsSync(outFile) && fs.statSync(outFile).size > 8_000) {
      const dur = probeDuration(outFile);
      console.log(`  [cached] VO ${scene.id}.wav (${dur.toFixed(1)}s)`);
      continue;
    }
    console.log(`  [tts] Generating VO for ${scene.id}...`);
    const resp = await aiBeta.interactions.create({
      model: 'gemini-3.8-flash-tts',
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text: scene.voText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: scene.voStyle,
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice: voiceId }],
      },
      store: false,
    });
    if (!resp.output_audio?.data) {
      throw new Error(`No audio returned for VO ${scene.id}`);
    }
    fs.writeFileSync(outFile, Buffer.from(resp.output_audio.data, 'base64'));
    const dur = probeDuration(outFile);
    console.log(`  [saved] VO ${scene.id}.wav (${dur.toFixed(1)}s)`);
  }
}

async function ensureLyriaScore(aiBeta) {
  console.log('\n=== STAGE 3: Original 48 kHz Stereo Cinema Soundtrack (Lyria 4) ===');
  const outMp3 = path.join(MEDIA_DIR, 'score_lyria4.mp3');
  const outWav = path.join(MEDIA_DIR, 'score_lyria4.wav');
  if (fs.existsSync(outWav) && fs.statSync(outWav).size > 100_000) {
    console.log(`  [cached] score_lyria4.wav (${probeDuration(outWav).toFixed(1)}s)`);
    return outWav;
  }
  if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 100_000) {
    console.log(`  [cached] score_lyria4.mp3 (${probeDuration(outMp3).toFixed(1)}s)`);
    return outMp3;
  }

  console.log('  [music] Composing bespoke 2:25 instrumental film score with Lyria 4...');
  const resp = await aiBeta.interactions.create({
    model: 'lyria-4',
    input: LYRIA_SCORE_PROMPT,
    response_format: { type: 'audio', mime_type: 'audio/wav' },
  });
  if (!resp.output_audio?.data) {
    throw new Error('Lyria 4 returned no audio data');
  }
  const isWav = String(resp.output_audio.mime_type || '').includes('wav');
  const outFile = isWav ? outWav : outMp3;
  fs.writeFileSync(outFile, Buffer.from(resp.output_audio.data, 'base64'));
  console.log(`  [saved] ${path.basename(outFile)} (${probeDuration(outFile).toFixed(1)}s)`);
  return outFile;
}

async function uploadRefFiles(ai) {
  const uploaded = {};
  for (const ref of CAST_REFERENCES) {
    const filePath = path.join(REF_DIR, ref.file);
    console.log(`  [upload] ${ref.file} -> Gemini Files API...`);
    let f = await ai.files.upload({
      file: filePath,
      config: { mimeType: 'image/jpeg' },
    });
    while (f.state === 'PROCESSING') {
      await new Promise((r) => setTimeout(r, 2000));
      f = await ai.files.get({ name: f.name });
    }
    uploaded[ref.key] = { uri: f.uri, mime_type: f.mimeType || 'image/jpeg' };
  }
  return uploaded;
}

async function downloadVideoOutput(ai, outputVideo, outPath) {
  if (outputVideo?.data) {
    fs.writeFileSync(outPath, Buffer.from(outputVideo.data, 'base64'));
    return;
  }
  if (!outputVideo?.uri) {
    throw new Error('output_video missing both data and uri');
  }
  // Download via SDK files.download (or authenticated fetch fallback)
  try {
    await ai.files.download({ file: outputVideo.uri, downloadPath: outPath });
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 50_000) return;
  } catch {
    // Fall through to direct authenticated URI fetch
  }
  const url = new URL(outputVideo.uri);
  if (!url.searchParams.has('alt')) url.searchParams.set('alt', 'media');
  const res = await fetch(url.toString(), {
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY },
  });
  if (!res.ok) throw new Error(`Failed downloading video URI (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
}

async function ensureVideoClips(ai) {
  console.log('\n=== STAGE 4: 9 Moving 1080p Cinema Shots (Gemini Omni 1.2 Flash) ===');
  const pending = SCENES.filter((s) => {
    const p = path.join(CLIP_DIR, `${s.id}.mp4`);
    return !(fs.existsSync(p) && fs.statSync(p).size > 200_000);
  });
  if (pending.length === 0) {
    console.log('  [cached] All 9 1080p cinema clips already generated!');
    return;
  }

  const refUris = await uploadRefFiles(ai);

  // Run 2 clips concurrently for speed without tripping burst rate limits
  const CONCURRENCY = 2;
  let cursor = 0;
  async function worker() {
    while (cursor < pending.length) {
      const scene = pending[cursor++];
      const outPath = path.join(CLIP_DIR, `${scene.id}.mp4`);
      const inputParts = [
        ...scene.refs.map((k) => ({
          type: 'image',
          uri: refUris[k].uri,
          mime_type: refUris[k].mime_type,
        })),
        { type: 'text', text: scene.videoPrompt },
      ];
      console.log(`  [video] Generating ${scene.id} (1080p, ${scene.duration}s)...`);
      const t0 = Date.now();
      const interaction = await ai.interactions.create({
        model: 'gemini-omni-1.2-flash',
        input: inputParts,
        response_format: {
          type: 'video',
          delivery: 'uri',
          aspect_ratio: '16:9',
          duration: `${scene.duration}s`,
          resolution: '1080p',
        },
      });
      await downloadVideoOutput(ai, interaction.output_video, outPath);
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      const dur = probeDuration(outPath);
      console.log(
        `  [saved] ${scene.id}.mp4 (${dur.toFixed(1)}s, ${(fs.statSync(outPath).size / 1048576).toFixed(1)} MB) in ${elapsed}s`
      );
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length) }, () => worker()));
}

function buildOverlays() {
  console.log('\n=== STAGE 5: Rendering Crisp 1080p Transparent Overlays & Brand Cards ===');
  for (const scene of SCENES) {
    const outPng = path.join(OVERLAY_DIR, `${scene.id}.png`);
    renderOverlayPng(scene.overlay, outPng);
    console.log(`  [overlay] ${scene.id}.png`);
  }
}

function assembleMaster(scoreFile) {
  console.log('\n=== STAGE 6: Broadcast Master Assembly (ffmpeg 1080p H.264 + Ducked Score) ===');
  const XFADE = 0.6;
  const stagedClips = [];

  // 1. Normalize each shot to 1920x1080 @ 24fps, apply subtle overlay fade-in/out & sync per-scene VO
  for (const scene of SCENES) {
    const rawClip = path.join(CLIP_DIR, `${scene.id}.mp4`);
    const voFile = path.join(VO_DIR, `${scene.id}.wav`);
    const ovPng = path.join(OVERLAY_DIR, `${scene.id}.png`);
    const staged = path.join(MEDIA_DIR, `staged_${scene.id}.mp4`);

    const clipDur = probeDuration(rawClip) || scene.duration;
    const voDur = probeDuration(voFile);
    const targetDur = Math.max(clipDur, voDur + 1.4);
    const padTail = Math.max(0, targetDur - clipDur);
    const ovStart = scene.overlay.startSec;
    const ovEnd = Math.min(targetDur - 0.3, scene.overlay.endSec + padTail);
    const ovFadeDur = 0.45;

    const clipHasAudio = hasAudioStream(rawClip);
    const audioFilter = clipHasAudio
      ? [
          `[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.11[amb]`,
          `[2:a]aresample=48000,aformat=channel_layouts=stereo,adelay=450|450,volume=1.35[vo]`,
          `[amb][vo]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,atrim=0:${targetDur.toFixed(2)}[aout]`,
        ]
      : [
          `[2:a]aresample=48000,aformat=channel_layouts=stereo,adelay=450|450,volume=1.35,apad=whole_dur=${targetDur.toFixed(2)},atrim=0:${targetDur.toFixed(2)}[aout]`,
        ];

    const vFilter = [
      `[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p` +
        (padTail > 0.05 ? `,tpad=stop_mode=clone:stop_duration=${padTail.toFixed(2)}` : '') +
        `[base]`,
      `[1:v]format=rgba,fade=t=in:st=${ovStart.toFixed(2)}:d=${ovFadeDur}:alpha=1,fade=t=out:st=${Math.max(ovStart + 0.5, ovEnd - ovFadeDur).toFixed(2)}:d=${ovFadeDur}:alpha=1[ov]`,
      `[base][ov]overlay=0:0:shortest=1[vout]`,
      ...audioFilter,
    ].join(';');

    runFfmpeg(
      [
        '-y',
        '-i',
        rawClip,
        '-loop',
        '1',
        '-t',
        targetDur.toFixed(2),
        '-i',
        ovPng,
        '-i',
        voFile,
        '-filter_complex',
        vFilter,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ar',
        '48000',
        staged,
      ],
      `Compose shot ${scene.id}`
    );
    stagedClips.push({ path: staged, dur: probeDuration(staged) || targetDur });
  }

  // 2. Chain all 9 shots with 0.6s smooth xfade + audio crossfade
  const inputs = [];
  stagedClips.forEach((c) => inputs.push('-i', c.path));
  inputs.push('-i', scoreFile); // last input = Lyria 4 soundtrack
  const scoreIdx = stagedClips.length;

  let vChain = [];
  let aChain = [];
  let offset = 0;
  let prevV = '0:v';
  let prevA = '0:a';
  for (let i = 1; i < stagedClips.length; i++) {
    offset += stagedClips[i - 1].dur - XFADE;
    const nextV = i === stagedClips.length - 1 ? 'vmerged' : `vx${i}`;
    const nextA = i === stagedClips.length - 1 ? 'amerged' : `ax${i}`;
    vChain.push(
      `[${prevV}][${i}:v]xfade=transition=fade:duration=${XFADE}:offset=${offset.toFixed(3)}[${nextV}]`
    );
    aChain.push(`[${prevA}][${i}:a]acrossfade=d=${XFADE}:c1=tri:c2=tri[${nextA}]`);
    prevV = nextV;
    prevA = nextA;
  }
  const totalDur = offset + stagedClips[stagedClips.length - 1].dur;

  // 3. Duck Lyria 4 score gently underneath narrator + broadcast fade-out at end
  const mixChain = [
    `[amerged]asplit=2[vo_mix][vo_sc]`,
    `[${scoreIdx}:a]aresample=48000,aformat=channel_layouts=stereo,aloop=loop=-1:size=20000000,atrim=0:${totalDur.toFixed(2)},volume=0.34,afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(0, totalDur - 3.2).toFixed(2)}:d=3.0[score_bed]`,
    `[score_bed][vo_sc]sidechaincompress=threshold=0.03:ratio=4.5:attack=40:release=420:makeup=1[score_ducked]`,
    `[vo_mix][score_ducked]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9[afinal]`,
    `[vmerged]fade=t=in:st=0:d=0.8,fade=t=out:st=${Math.max(0, totalDur - 1.2).toFixed(2)}:d=1.1[vfinal]`,
  ];

  const finalOut = path.join(OUT_DIR, 'FamlyNest-Official-Promo-1080p.mp4');
  runFfmpeg(
    [
      '-y',
      ...inputs,
      '-filter_complex',
      [...vChain, ...aChain, ...mixChain].join(';'),
      '-map',
      '[vfinal]',
      '-map',
      '[afinal]',
      '-c:v',
      'libx264',
      '-profile:v',
      'high',
      '-level',
      '4.2',
      '-preset',
      'slow',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      finalOut,
    ],
    'Final 1080p broadcast master'
  );

  const finalDur = probeDuration(finalOut);
  const mb = (fs.statSync(finalOut).size / 1048576).toFixed(1);
  console.log(`\nDONE! Master film saved to:\n  ${finalOut}\n  Duration: ${finalDur.toFixed(1)}s | Size: ${mb} MB | 1920x1080 24fps H.264 + AAC`);
}

async function main() {
  loadDotEnv();
  const dryRun = process.argv.includes('--dry-run');
  const assembleOnly = process.argv.includes('--assemble-only');

  if (dryRun) {
    console.log('Dry-run OK:');
    console.log(`  Cast refs: ${CAST_REFERENCES.length}`);
    console.log(`  Scenes:    ${SCENES.length} x 15s (~2:10–2:15 final cut)`);
    console.log(`  ffmpeg:    ${ffmpegPath}`);
    console.log(`  ffprobe:   ${ffprobeStatic.path}`);
    console.log(`  API key:   ${process.env.GEMINI_API_KEY ? 'PRESENT' : 'MISSING'}`);
    buildOverlays();
    return;
  }

  if (!process.env.GEMINI_API_KEY && !assembleOnly) {
    console.error('ERROR: GEMINI_API_KEY is not set. Add GEMINI_API_KEY=... to d:\\famly-app\\.env');
    process.exit(3);
  }

  const ai = new GoogleGenAI({ httpOptions: { timeout: 600_000 } });
  const aiBeta = new GoogleGenAI({
    httpOptions: { apiVersion: 'v1beta', timeout: 600_000 },
  });

  if (!assembleOnly) {
    await ensureCastReferences(ai);
    await ensureVoiceovers(aiBeta);
    const scoreFile = await ensureLyriaScore(aiBeta);
    await ensureVideoClips(ai);
    buildOverlays();
    assembleMaster(scoreFile);
  } else {
    const scoreFile = fs.existsSync(path.join(MEDIA_DIR, 'score_lyria4.wav'))
      ? path.join(MEDIA_DIR, 'score_lyria4.wav')
      : path.join(MEDIA_DIR, 'score_lyria4.mp3');
    buildOverlays();
    assembleMaster(scoreFile);
  }
}

main().catch((err) => {
  console.error('\nPRODUCTION FAILED:', sanitizeErr(err));
  process.exit(1);
});
