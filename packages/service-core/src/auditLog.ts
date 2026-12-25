import { generateId, logInfo } from './index';

export type AuditAction =
  | 'record.upload_url_created'
  | 'record.parsed'
  | 'record.superseded'
  | 'emergency_summary.viewed'
  | 'member.created'
  | 'member.updated'
  | 'member.deleted';

export interface AuditEvent {
  id: string;
  householdId: string;
  actorId: string;
  service: string;
  action: AuditAction;
  resourceType: string;
  resourceId: string;
  timestamp: string;
}

const auditEventsByHousehold = new Map<string, AuditEvent[]>();

/**
 * Records a privacy-safe audit event (NO raw PII, phone numbers, or medical text).
 */
export function recordAuditEvent(input: Omit<AuditEvent, 'id' | 'timestamp'>): AuditEvent {
  const event: AuditEvent = {
    ...input,
    id: generateId('aud'),
    timestamp: new Date().toISOString(),
  };

  if (!auditEventsByHousehold.has(input.householdId)) {
    auditEventsByHousehold.set(input.householdId, []);
  }
  auditEventsByHousehold.get(input.householdId)!.unshift(event);

  logInfo(input.service, 'audit_event', {
    action: event.action,
    resourceType: event.resourceType,
    resourceId: event.resourceId,
    householdId: event.householdId,
  });

  return event;
}

export function listAuditEvents(householdId: string, limit = 50): AuditEvent[] {
  return (auditEventsByHousehold.get(householdId) || []).slice(0, limit);
}
