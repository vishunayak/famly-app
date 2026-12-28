import { runCatalogSync } from './syncRunner';

async function main() {
  // Fast mode option via CLI env if desired; defaults to 1.5s–4s jitter per spec.
  const summary = await runCatalogSync();
  console.log(JSON.stringify({ event: 'sync_once_complete', ...summary }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error('sync:once failed:', err);
  process.exit(1);
});
