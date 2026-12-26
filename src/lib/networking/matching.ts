// Deterministic networking compatibility & CRM relationship scoring (no fake AI stubs).

export interface MatchProfile {
  industry?: string | null;
  city?: string | null;
  tags?: string[] | null;
}

export interface CompatibilityResult {
  score: number;
  reasons: string[];
}

function norm(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function computeCompatibilityScore(
  viewer: MatchProfile,
  candidate: MatchProfile,
  mutualConnections = 0
): CompatibilityResult {
  let score = 15; // Base directory founder match score
  const reasons: string[] = [];

  const vInd = norm(viewer.industry);
  const cInd = norm(candidate.industry);
  if (vInd && cInd) {
    if (vInd === cInd) {
      score += 35;
      reasons.push(`Same industry (${candidate.industry})`);
    } else if (vInd.includes(cInd) || cInd.includes(vInd)) {
      score += 20;
      reasons.push('Related industry');
    }
  }

  const vCity = norm(viewer.city);
  const cCity = norm(candidate.city);
  if (vCity && cCity && (vCity === cCity || vCity.split(',')[0] === cCity.split(',')[0])) {
    score += 25;
    reasons.push(`Same city (${candidate.city})`);
  }

  const vTags = new Set((viewer.tags ?? []).map(norm).filter(Boolean));
  const sharedTags = (candidate.tags ?? []).map(norm).filter((tag) => vTags.has(tag));
  if (sharedTags.length > 0) {
    score += Math.min(20, sharedTags.length * 10);
    reasons.push(`${sharedTags.length} shared tag${sharedTags.length > 1 ? 's' : ''}`);
  }

  if (mutualConnections > 0) {
    score += Math.min(15, mutualConnections * 5);
    reasons.push(`${mutualConnections} mutual contact${mutualConnections > 1 ? 's' : ''}`);
  }

  return {
    score: Math.min(100, score),
    reasons,
  };
}

export type PipelineStage = 'new' | 'contacted' | 'qualified' | 'proposal' | 'won' | 'lost';

const STAGE_POINTS: Record<PipelineStage, number> = {
  new: 15,
  contacted: 30,
  qualified: 50,
  proposal: 70,
  won: 95,
  lost: 5,
};

export function computeRelationshipScore(params: {
  stage: PipelineStage;
  activityCount: number;
  daysSinceLastTouch: number;
  dealValue: number;
}): number {
  let score = STAGE_POINTS[params.stage] ?? 15;
  score += Math.min(15, Math.max(0, params.activityCount) * 4);
  if (params.dealValue >= 50000) score += 8;
  else if (params.dealValue >= 10000) score += 4;
  if (params.stage !== 'won' && params.stage !== 'lost') {
    if (params.daysSinceLastTouch > 30) score -= 20;
    else if (params.daysSinceLastTouch > 14) score -= 10;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}
