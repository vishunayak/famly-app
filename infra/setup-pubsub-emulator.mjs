/**
 * Idempotent GCP Cloud Pub/Sub Emulator Bootstrapper.
 * Creates all 5 logical topics, Dead-Letter Topics (DLQ), and Push Subscriptions
 * pointing to each microservice's `/push/pubsub` handler with native exponential backoff retries.
 *
 * When deploying to live GCP Cloud Run, create the exact same topics + push subscriptions
 * via Terraform / gcloud (`QUEUE_PROVIDER=gcp_pubsub`, unset `PUBSUB_EMULATOR_HOST`).
 *
 * Usage:
 *   $env:PUBSUB_EMULATOR_HOST="127.0.0.1:8099"
 *   node infra/setup-pubsub-emulator.mjs
 */

const EMULATOR_HOST = (process.env.PUBSUB_EMULATOR_HOST || '127.0.0.1:8099')
  .replace(/^https?:\/\//, '')
  .replace(/\/+$/, '');
const BASE_URL = `http://${EMULATOR_HOST}/v1`;
const PROJECT_ID = process.env.GCP_PROJECT_ID || 'care-app-2026';
const PREFIX = process.env.PUBSUB_TOPIC_PREFIX || 'care';

const TOPOLOGY = [
  {
    slug: 'flywheel-event-ingest',
    pushEndpoint: `${process.env.FLYWHEEL_SERVICE_URL || 'http://127.0.0.1:8095'}/v1/flywheel/queue/push/pubsub`,
  },
  {
    slug: 'whatsapp-webhook-process',
    pushEndpoint: `${process.env.AI_CART_SERVICE_URL || 'http://127.0.0.1:8083'}/v1/voice-notes/queue/push/pubsub`,
  },
  {
    slug: 'medical-record-parse',
    pushEndpoint: `${process.env.MEDICAL_SERVICE_URL || 'http://127.0.0.1:8082'}/v1/records/queue/push/pubsub`,
  },
  {
    slug: 'notification-dispatch',
    pushEndpoint: `${process.env.NOTIFICATION_SERVICE_URL || 'http://127.0.0.1:8088'}/v1/notifications/queue/push/pubsub`,
  },
  {
    slug: 'brain-tag-extract',
    pushEndpoint: `${process.env.CARE_BRAIN_SERVICE_URL || 'http://127.0.0.1:8093'}/v1/brain/queue/push/pubsub`,
  },
];

async function putIdempotent(path, body = {}) {
  const res = await fetch(`${BASE_URL}/${path}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok || res.status === 409) {
    return { ok: true, existed: res.status === 409 };
  }
  const text = await res.text().catch(() => '');
  throw new Error(`Pub/Sub Emulator PUT ${path} failed (${res.status}): ${text}`);
}

async function setup() {
  console.log(`[setup-pubsub-emulator] Provisioning topics, DLQs & push subscriptions on ${EMULATOR_HOST} (project=${PROJECT_ID})`);

  for (const item of TOPOLOGY) {
    const topicPath = `projects/${PROJECT_ID}/topics/${PREFIX}-${item.slug}`;
    const dlqTopicPath = `projects/${PROJECT_ID}/topics/${PREFIX}-${item.slug}-dlq`;
    const subPath = `projects/${PROJECT_ID}/subscriptions/${PREFIX}-${item.slug}-push`;
    const dlqSubPath = `projects/${PROJECT_ID}/subscriptions/${PREFIX}-${item.slug}-dlq-sub`;

    await putIdempotent(topicPath);
    await putIdempotent(dlqTopicPath);
    await putIdempotent(dlqSubPath, {
      topic: dlqTopicPath,
      ackDeadlineSeconds: 30,
    });
    const subRes = await putIdempotent(subPath, {
      topic: topicPath,
      pushConfig: {
        pushEndpoint: item.pushEndpoint,
      },
      ackDeadlineSeconds: 30,
      enableMessageOrdering: true,
      retryPolicy: {
        minimumBackoff: '1s',
        maximumBackoff: '30s',
      },
      deadLetterPolicy: {
        deadLetterTopic: dlqTopicPath,
        maxDeliveryAttempts: 5,
      },
    });

    console.log(
      `  [OK] ${PREFIX}-${item.slug} -> ${item.pushEndpoint} (${subRes.existed ? 'existing' : 'created'}, DLQ=${PREFIX}-${item.slug}-dlq)`
    );
  }

  console.log(`[setup-pubsub-emulator] Ready: ${TOPOLOGY.length} topics + ${TOPOLOGY.length} DLQs + ${TOPOLOGY.length} push subscriptions.`);
}

setup().catch((err) => {
  console.error('[setup-pubsub-emulator] Failed:', err);
  process.exit(1);
});
