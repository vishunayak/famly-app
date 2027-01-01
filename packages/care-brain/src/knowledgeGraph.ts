import type { IngredientTag } from '@app/flywheel-core';
import type {
  CareContext,
  CareMemberInput,
  GraphEdge,
  GraphNode,
  HouseholdCareGraph,
  LabMarkerSignal,
} from './types';

export function buildHouseholdCareGraph(
  ctx: CareContext,
  scopedMembers: CareMemberInput[],
  labMarkers: LabMarkerSignal[]
): HouseholdCareGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const seenNodes = new Set<string>();

  const addNode = (node: GraphNode) => {
    if (seenNodes.has(node.id)) return;
    seenNodes.add(node.id);
    nodes.push(node);
  };

  const scopeIds = new Set(scopedMembers.map((m) => m.id));

  for (const m of scopedMembers) {
    const memberNodeId = `member:${m.id}`;
    addNode({ id: memberNodeId, type: 'member', label: m.callName });

    if (m.allergies && !/none/i.test(m.allergies)) {
      const allergyId = `allergy:${m.id}`;
      addNode({ id: allergyId, type: 'allergy', label: m.allergies });
      edges.push({ from: memberNodeId, type: 'HAS_ALLERGY', to: allergyId });
    }
    if (m.conditions) {
      const condId = `cond:${m.id}`;
      addNode({ id: condId, type: 'condition', label: m.conditions });
      edges.push({ from: memberNodeId, type: 'HAS_CONDITION', to: condId });
    }
  }

  for (const med of ctx.medicines) {
    if (!scopeIds.has(med.memberId)) continue;
    const medNodeId = `med:${med.id}`;
    addNode({ id: medNodeId, type: 'medication', label: med.shortLabel || med.name });
    edges.push({ from: `member:${med.memberId}`, type: 'TAKES_MED', to: medNodeId });
  }

  for (const sym of ctx.symptoms || []) {
    if (!scopeIds.has(sym.memberId)) continue;
    const symId = `sym:${sym.id}`;
    addNode({ id: symId, type: 'symptom', label: sym.symptomTag });
    edges.push({ from: `member:${sym.memberId}`, type: 'HAS_SYMPTOM', to: symId });
  }

  for (const lab of labMarkers) {
    if (!scopeIds.has(lab.memberId)) continue;
    const labId = `lab:${lab.id}`;
    addNode({ id: labId, type: 'lab_marker', label: lab.label });
    edges.push({ from: `member:${lab.memberId}`, type: 'HAS_LAB_MARKER', to: labId });
  }

  for (const r of ctx.rules) {
    if (!(r.enabled ?? r.active)) continue;
    const rId = `rule:${r.key || r.label}`;
    addNode({ id: rId, type: 'rule', label: r.label });
    for (const m of scopedMembers) {
      edges.push({ from: `member:${m.id}`, type: 'HAS_RULE', to: rId });
    }
  }

  return { nodes, edges };
}

export function attachProductToGraph(
  graph: HouseholdCareGraph,
  productName: string,
  tags: IngredientTag[]
): { graph: HouseholdCareGraph; productNodeId: string } {
  const productNodeId = `product:${productName.trim().toLowerCase().replace(/\s+/g, '_')}`;
  const nodes = [...graph.nodes, { id: productNodeId, type: 'product' as const, label: productName }];
  const edges = [...graph.edges];
  for (const tag of tags) {
    const compId = `compound:${tag}`;
    if (!nodes.some((n) => n.id === compId)) {
      nodes.push({ id: compId, type: 'compound', label: tag });
    }
    edges.push({ from: productNodeId, type: 'CONTAINS_TAG', to: compId });
  }
  return { graph: { nodes, edges }, productNodeId };
}
