import crypto from 'node:crypto';
import type { QueueJob, QueueTopic } from './asyncQueue';

export type QueueProviderKind = 'database' | 'memory' | 'gcp_pubsub' | 'aws_sqs';

export interface BrokerPublishResult {
  provider: 'gcp_pubsub' | 'aws_sqs';
  brokerMessageId: string;
  destination: string;
}

/**
 * Cloud-agnostic Broker Port for publishing jobs to external cloud queues
 * (GCP Cloud Pub/Sub or AWS SQS) without leaking vendor SDKs into services.
 */
export interface QueueBrokerPort {
  readonly provider: 'gcp_pubsub' | 'aws_sqs';
  publish(job: QueueJob): Promise<BrokerPublishResult>;
}

function topicToSlug(topic: QueueTopic): string {
  return String(topic).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function topicToEnvKey(topic: QueueTopic): string {
  return String(topic).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

export interface GcpPubSubBrokerConfig {
  projectId?: string;
  topicPrefix?: string;
  emulatorHost?: string;
  accessToken?: string;
  fetchImpl?: typeof fetch;
}

/**
 * GCP Cloud Pub/Sub Broker Adapter (REST v1 + Pub/Sub Emulator compatible).
 * - Uses `orderingKey = householdId` for per-household ordering.
 * - Sets `attributes.idempotencyKey` & `attributes.jobId` for effectively-once consumers.
 * - Native retries & Dead-Letter Topic (`deadLetterPolicy`) are configured on the Pub/Sub subscription.
 */
export class GcpPubSubQueueBroker implements QueueBrokerPort {
  readonly provider = 'gcp_pubsub' as const;
  private readonly projectId: string;
  private readonly topicPrefix: string;
  private readonly emulatorHost?: string;
  private readonly staticAccessToken?: string;
  private readonly fetchImpl: typeof fetch;
  private cachedToken: { token: string; expiresAtMs: number } | null = null;

  constructor(config: GcpPubSubBrokerConfig = {}) {
    this.projectId = config.projectId || process.env.GCP_PROJECT_ID || 'care-app-2026';
    this.topicPrefix = config.topicPrefix || process.env.PUBSUB_TOPIC_PREFIX || 'care';
    this.emulatorHost = config.emulatorHost ?? process.env.PUBSUB_EMULATOR_HOST;
    this.staticAccessToken = config.accessToken ?? process.env.GCP_PUBSUB_ACCESS_TOKEN;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private async resolveAuthHeader(): Promise<string | null> {
    if (this.emulatorHost) return null; // Local Pub/Sub Emulator needs no OAuth header
    if (this.staticAccessToken) return `Bearer ${this.staticAccessToken}`;
    const now = Date.now();
    if (this.cachedToken && this.cachedToken.expiresAtMs > now + 30_000) {
      return `Bearer ${this.cachedToken.token}`;
    }
    // Live GCP Cloud Run / GKE / GCE Metadata Server OAuth token (uses attached Service Account IAM)
    try {
      const res = await this.fetchImpl(
        'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
        { headers: { 'Metadata-Flavor': 'Google' } }
      );
      if (!res.ok) return null;
      const json = (await res.json()) as { access_token?: string; expires_in?: number };
      if (!json.access_token) return null;
      this.cachedToken = {
        token: json.access_token,
        expiresAtMs: now + Math.max(60, Number(json.expires_in || 300)) * 1000,
      };
      return `Bearer ${json.access_token}`;
    } catch {
      return null;
    }
  }

  resolveTopicPath(topic: QueueTopic): string {
    const override = process.env[`GCP_PUBSUB_TOPIC_${topicToEnvKey(topic)}`];
    if (override) return override;
    return `projects/${this.projectId}/topics/${this.topicPrefix}-${topicToSlug(topic)}`;
  }

  resolveEndpointUrl(topic: QueueTopic): string {
    const topicPath = this.resolveTopicPath(topic);
    const base = this.emulatorHost
      ? `http://${this.emulatorHost.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
      : 'https://pubsub.googleapis.com';
    return `${base}/v1/${topicPath}:publish`;
  }

  async publish(job: QueueJob): Promise<BrokerPublishResult> {
    const destination = this.resolveTopicPath(job.topic);
    const url = this.resolveEndpointUrl(job.topic);
    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    const authHeader = await this.resolveAuthHeader();
    if (authHeader) {
      headers['authorization'] = authHeader;
    }

    const body = {
      messages: [
        {
          data: Buffer.from(JSON.stringify(job), 'utf8').toString('base64'),
          orderingKey: job.householdId || 'global',
          attributes: {
            jobId: job.id,
            topic: String(job.topic),
            householdId: job.householdId || 'global',
            idempotencyKey: job.idempotencyKey || job.id,
            priority: job.priority,
            maxAttempts: String(job.maxAttempts),
          },
        },
      ],
    };

    const res = await this.fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`GCP Pub/Sub publish failed (${res.status}): ${errText}`);
    }

    const json = (await res.json().catch(() => ({}))) as { messageIds?: string[] };
    return {
      provider: 'gcp_pubsub',
      brokerMessageId: json.messageIds?.[0] || job.id,
      destination,
    };
  }
}

export interface AwsSqsBrokerConfig {
  region?: string;
  accountId?: string;
  queuePrefix?: string;
  fifo?: boolean;
  endpointOverride?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
  fetchImpl?: typeof fetch;
}

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function signAwsSigV4(params: {
  method: string;
  url: URL;
  region: string;
  service: string;
  body: string;
  contentType: string;
  amzTarget: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  now?: Date;
}): Record<string, string> {
  const now = params.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.body);

  const canonicalHeadersList: Array<[string, string]> = [
    ['content-type', params.contentType],
    ['host', params.url.host],
    ['x-amz-date', amzDate],
    ['x-amz-target', params.amzTarget],
  ];
  if (params.sessionToken) {
    canonicalHeadersList.push(['x-amz-security-token', params.sessionToken]);
  }
  canonicalHeadersList.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = canonicalHeadersList.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = canonicalHeadersList.map(([k]) => k).join(';');
  const canonicalRequest = [
    params.method.toUpperCase(),
    params.url.pathname || '/',
    params.url.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.region}/${params.service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.region);
  const kService = hmacSha256(kRegion, params.service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authHeader = `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const out: Record<string, string> = {
    'content-type': params.contentType,
    'x-amz-date': amzDate,
    'x-amz-target': params.amzTarget,
    authorization: authHeader,
  };
  if (params.sessionToken) {
    out['x-amz-security-token'] = params.sessionToken;
  }
  return out;
}

/**
 * AWS SQS Broker Adapter (SQS JSON 1.0 protocol + FIFO deduplication & LocalStack compatible).
 * - Uses native `MessageDeduplicationId = idempotencyKey || jobId` and `MessageGroupId = householdId` for FIFO queues.
 * - Uses lightweight SigV4 signing (zero AWS SDK dependency lock-in).
 * - Native SQS `VisibilityTimeout` + `RedrivePolicy` handles retries & DLQ when deployed on AWS.
 */
export class AwsSqsQueueBroker implements QueueBrokerPort {
  readonly provider = 'aws_sqs' as const;
  private readonly region: string;
  private readonly accountId: string;
  private readonly queuePrefix: string;
  private readonly fifo: boolean;
  private readonly endpointOverride?: string;
  private readonly accessKeyId?: string;
  private readonly secretAccessKey?: string;
  private readonly sessionToken?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: AwsSqsBrokerConfig = {}) {
    this.region = config.region || process.env.AWS_REGION || 'ap-south-1';
    this.accountId = config.accountId || process.env.AWS_ACCOUNT_ID || '000000000000';
    this.queuePrefix = config.queuePrefix || process.env.AWS_SQS_QUEUE_PREFIX || 'care';
    this.fifo = config.fifo ?? (process.env.AWS_SQS_FIFO !== 'false');
    this.endpointOverride = config.endpointOverride ?? process.env.AWS_SQS_ENDPOINT;
    this.accessKeyId = config.accessKeyId ?? process.env.AWS_ACCESS_KEY_ID;
    this.secretAccessKey = config.secretAccessKey ?? process.env.AWS_SECRET_ACCESS_KEY;
    this.sessionToken = config.sessionToken ?? process.env.AWS_SESSION_TOKEN;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  resolveQueueUrl(topic: QueueTopic): string {
    const override = process.env[`AWS_SQS_QUEUE_URL_${topicToEnvKey(topic)}`];
    if (override) return override;
    const suffix = this.fifo ? '.fifo' : '';
    const queueName = `${this.queuePrefix}-${topicToSlug(topic)}${suffix}`;
    const base = this.endpointOverride
      ? this.endpointOverride.replace(/\/+$/, '')
      : `https://sqs.${this.region}.amazonaws.com`;
    return `${base}/${this.accountId}/${queueName}`;
  }

  async publish(job: QueueJob): Promise<BrokerPublishResult> {
    const queueUrl = this.resolveQueueUrl(job.topic);
    const endpointUrl = new URL(this.endpointOverride || `https://sqs.${this.region}.amazonaws.com/`);

    const payloadObj: Record<string, unknown> = {
      QueueUrl: queueUrl,
      MessageBody: JSON.stringify(job),
      MessageAttributes: {
        jobId: { DataType: 'String', StringValue: job.id },
        topic: { DataType: 'String', StringValue: String(job.topic) },
        householdId: { DataType: 'String', StringValue: job.householdId || 'global' },
        idempotencyKey: { DataType: 'String', StringValue: job.idempotencyKey || job.id },
        priority: { DataType: 'String', StringValue: job.priority },
      },
    };

    if (queueUrl.endsWith('.fifo')) {
      payloadObj.MessageGroupId = (job.householdId || 'global').slice(0, 128);
      payloadObj.MessageDeduplicationId = (job.idempotencyKey || job.id).slice(0, 128);
    }

    const body = JSON.stringify(payloadObj);
    const contentType = 'application/x-amz-json-1.0';
    const amzTarget = 'AmazonSQS.SendMessage';

    const headers: Record<string, string> =
      this.accessKeyId && this.secretAccessKey
        ? signAwsSigV4({
            method: 'POST',
            url: endpointUrl,
            region: this.region,
            service: 'sqs',
            body,
            contentType,
            amzTarget,
            accessKeyId: this.accessKeyId,
            secretAccessKey: this.secretAccessKey,
            sessionToken: this.sessionToken,
          })
        : {
            'content-type': contentType,
            'x-amz-target': amzTarget,
          };

    const res = await this.fetchImpl(endpointUrl.toString(), {
      method: 'POST',
      headers,
      body,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`AWS SQS SendMessage failed (${res.status}): ${errText}`);
    }

    const json = (await res.json().catch(() => ({}))) as { MessageId?: string };
    return {
      provider: 'aws_sqs',
      brokerMessageId: json.MessageId || job.id,
      destination: queueUrl,
    };
  }
}

/**
 * Decodes an inbound GCP Cloud Pub/Sub HTTP push envelope into a canonical `QueueJob`.
 */
export function parseGcpPubSubPushBody(body: unknown): QueueJob | null {
  const envelope = body as {
    message?: { data?: string; attributes?: Record<string, string>; messageId?: string };
  } | null;
  if (!envelope?.message?.data) return null;
  try {
    const raw = Buffer.from(envelope.message.data, 'base64').toString('utf8');
    const parsed = JSON.parse(raw) as QueueJob;
    if (!parsed || !parsed.topic || !parsed.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Decodes an inbound AWS SQS event batch (`{ Records: [{ body, messageId }] }`)
 * or single SQS record into canonical `QueueJob[]`.
 */
export function parseAwsSqsEventBody(body: unknown): QueueJob[] {
  const obj = body as { Records?: Array<{ body?: string; Body?: string }> } | null;
  const records = Array.isArray(obj?.Records)
    ? obj.Records
    : body && typeof body === 'object' && ('body' in body || 'Body' in body)
    ? [body as { body?: string; Body?: string }]
    : [];

  const jobs: QueueJob[] = [];
  for (const rec of records) {
    const raw = rec.body ?? rec.Body;
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as QueueJob;
      if (parsed && parsed.topic && parsed.id) {
        jobs.push(parsed);
      }
    } catch {
      // ignore malformed record
    }
  }
  return jobs;
}

export function resolveQueueProviderKind(): QueueProviderKind {
  const raw = (process.env.QUEUE_PROVIDER || '').trim().toLowerCase();
  if (raw === 'gcp_pubsub' || raw === 'pubsub' || raw === 'gcp') return 'gcp_pubsub';
  if (raw === 'aws_sqs' || raw === 'sqs' || raw === 'aws') return 'aws_sqs';
  if (raw === 'memory') return 'memory';
  if (raw === 'database' || raw === 'firestore') return 'database';
  return (process.env.DB_PROVIDER || 'memory').toLowerCase() === 'firestore' ? 'database' : 'memory';
}

export function createQueueBrokerFromEnv(): QueueBrokerPort | null {
  const kind = resolveQueueProviderKind();
  if (kind === 'gcp_pubsub') return new GcpPubSubQueueBroker();
  if (kind === 'aws_sqs') return new AwsSqsQueueBroker();
  return null;
}
