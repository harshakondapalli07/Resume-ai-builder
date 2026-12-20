import type { AnalysisResult, VerifiedSkill } from '../types';

export interface ReadinessComputation {
  currentScore: number;
  projectedScore: number;
  baseScore: number;
  verifiedSkillBonus: number;
  uniqueVerifiedSkillNames: string[];
  potentialImprovement: number;
}

/**
 * Explainable Job Readiness Score Engine.
 * - Starts from semantic resume analysis baseline (required skills, evidence quality, transferable skills).
 * - Adds credit strictly for UNIQUE verified skills backed by evaluated project submissions.
 * - Never awards readiness simply for opening a course or clicking "Mark Completed".
 * - Prevents double-counting the same skill across multiple projects or existing matched skills.
 */
export function computeReadiness(
  analysis: AnalysisResult,
  verifiedSkills: VerifiedSkill[]
): ReadinessComputation {
  const baseScore = Math.max(0, Math.min(100, Math.round(analysis.currentScore)));
  const projectedScore = Math.max(
    baseScore,
    Math.min(96, Math.round(analysis.projectedScore))
  );

  // Deduplicate existing strongly matched skills so verified projects don't double-count them
  const alreadyMatched = new Set(
    analysis.skills.matched.map((s) => s.name.trim().toLowerCase())
  );
  const uniqueNewSkills = new Set<string>();

  for (const vs of verifiedSkills) {
    const normalized = vs.skillName.trim().toLowerCase();
    if (!normalized || alreadyMatched.has(normalized)) continue;
    uniqueNewSkills.add(normalized);
  }

  // Up to +6 points per unique verified gap/weak skill, capped by projected headroom
  const rawBonus = uniqueNewSkills.size * 6;
  const maxHeadroom = Math.max(0, projectedScore - baseScore);
  const verifiedSkillBonus = Math.min(rawBonus, maxHeadroom);
  const currentScore = Math.min(96, baseScore + verifiedSkillBonus);

  return {
    currentScore,
    projectedScore,
    baseScore,
    verifiedSkillBonus,
    uniqueVerifiedSkillNames: Array.from(uniqueNewSkills),
    potentialImprovement: Math.max(0, projectedScore - currentScore),
  };
}

/**
 * Computes explainable 4-signal breakdown bars incorporating verified mini-project skills.
 * - `projectsProof` and `coreSkills` receive modest credit for unique verified gap/weak skills.
 * - `experienceRelevance` and `atsAlignment` stay anchored to the resume analysis until re-run.
 */
export function computeEffectiveBreakdown(
  analysis: AnalysisResult,
  verifiedSkills: VerifiedSkill[]
): AnalysisResult['breakdown'] {
  const { uniqueVerifiedSkillNames } = computeReadiness(analysis, verifiedSkills);
  const count = uniqueVerifiedSkillNames.length;
  if (count === 0) {
    return analysis.breakdown;
  }

  const label = count === 1 ? '1 verified project skill' : `${count} verified project skills`;
  const projectsBoost = Math.min(35, count * 8);
  const coreBoost = Math.min(24, count * 5);

  const clamp = (n: number) => Math.max(0, Math.min(96, Math.round(n)));

  return {
    coreSkills: {
      score: clamp(analysis.breakdown.coreSkills.score + coreBoost),
      note: `${analysis.breakdown.coreSkills.note} (+${coreBoost}% from ${label})`,
    },
    experienceRelevance: analysis.breakdown.experienceRelevance,
    projectsProof: {
      score: clamp(analysis.breakdown.projectsProof.score + projectsBoost),
      note: `${analysis.breakdown.projectsProof.note} (+${projectsBoost}% from ${label})`,
    },
    atsAlignment: analysis.breakdown.atsAlignment,
  };
}
