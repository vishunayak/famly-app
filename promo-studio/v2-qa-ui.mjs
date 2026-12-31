import fs from 'node:fs';
import { V2_SCENES } from './v2-storyboard.mjs';
import { renderFramePng } from './v2-motion-ui.mjs';

const outDir = 'C:/Users/vishu/.gemini/antigravity/brain/091d27be-d910-4adb-9318-ec41783b9696/scratch/v2_ui_qa';
fs.mkdirSync(outDir, { recursive: true });

const samples = [
  { id: '03_whatsapp_magic', t: 7.5, name: '03_wa_mid.png' },
  { id: '04_medical_guardrail', t: 7.5, name: '04_amber_alert.png' },
  { id: '04_medical_guardrail', t: 15.0, name: '04_green_swapped.png' },
  { id: '05_smart_split_sync', t: 15.5, name: '05_split_kavya.png' },
  { id: '06_health_brain', t: 10.0, name: '06_health_bills.png' },
  { id: '07_er_handover', t: 13.0, name: '07_er_copied.png' },
];

for (const s of samples) {
  const sc = V2_SCENES.find((x) => x.id === s.id);
  const t0 = Date.now();
  const png = renderFramePng(sc, s.t, sc.targetSec);
  fs.writeFileSync(`${outDir}/${s.name}`, png);
  console.log(`OK ${s.name} (${Date.now() - t0}ms)`);
}
