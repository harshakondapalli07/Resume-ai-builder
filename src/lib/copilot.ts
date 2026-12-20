import type { AppRoute, AppState } from '../types';
import { computeEffectiveBreakdown } from './readiness';

export type CopilotMode = 'coach' | 'resume' | 'interview' | 'project';

export type CopilotActionRoute =
  | 'analyzer'
  | 'roadmap'
  | 'projects'
  | 'resume-builder'
  | 'profile';

export interface CopilotRecommendedAction {
  label: string;
  route: CopilotActionRoute;
}

export interface CopilotResponse {
  reply: string;
  followUps: string[];
  recommendedAction: CopilotRecommendedAction | null;
  mode: CopilotMode;
}

export interface CopilotModeConfig {
  id: CopilotMode;
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
  placeholder: string;
  metaLabel: string;
  suggestedPrompts: string[];
}

export const COPILOT_MODES: CopilotModeConfig[] = [
  {
    id: 'coach',
    label: 'Career Coach',
    shortLabel: 'Coach',
    icon: 'auto_awesome',
    description: 'Prioritize skill gaps, weekly study plans, and realistic readiness progress.',
    placeholder: 'Ask about your skill gaps, score breakdown, or next best step...',
    metaLabel: 'Career Coach • SkillBridge AI',
    suggestedPrompts: [
      'Why is my readiness score where it is right now?',
      'Build me a focused 7-day plan to close my top missing skill.',
      'Which gap should I tackle first for the highest impact?',
      'What free learning resources align with my target role?',
    ],
  },
  {
    id: 'resume',
    label: 'Resume Reviewer',
    shortLabel: 'Resume',
    icon: 'description',
    description: 'Tighten bullets truthfully, fix ATS phrasing, and spot missing role signals.',
    placeholder: 'Paste a bullet to tighten or ask how to improve your resume...',
    metaLabel: 'Resume Reviewer • SkillBridge AI',
    suggestedPrompts: [
      'Critique my current resume against the target job description.',
      'Rewrite my weakest bullet factually without inventing metrics.',
      'Which ATS keywords from the job description are missing?',
      'How should I position my transferable skills on my resume?',
    ],
  },
  {
    id: 'interview',
    label: 'Interview Prep',
    shortLabel: 'Interview',
    icon: 'record_voice_over',
    description: 'Practice STAR behavioral prompts and role-specific technical questions.',
    placeholder: 'Ask for a mock question or paste your answer for feedback...',
    metaLabel: 'Interview Prep • SkillBridge AI',
    suggestedPrompts: [
      'Ask me a realistic technical interview question for my target role.',
      'Give me a STAR behavioral question based on my resume.',
      'How should I explain a skill gap honestly in an interview?',
      'Quiz me on the top missing skill for this role.',
    ],
  },
  {
    id: 'project',
    label: 'Project Guide',
    shortLabel: 'Projects',
    icon: 'terminal',
    description: 'Get architecture hints, debugging help, and acceptance-criteria guidance.',
    placeholder: 'Ask about your active mini-project, milestones, or code approach...',
    metaLabel: 'Project Guide • SkillBridge AI',
    suggestedPrompts: [
      'Break down the next milestone for my active mini-project.',
      'What evidence will actually satisfy my project acceptance criteria?',
      'Suggest a small portfolio project that proves my biggest skill gap.',
      'Give me hints for structuring my project README and report.',
    ],
  },
];

export const ACTION_ROUTE_ICONS: Record<CopilotActionRoute, string> = {
  analyzer: 'analytics',
  roadmap: 'route',
  projects: 'terminal',
  'resume-builder': 'description',
  profile: 'person',
};

export function isCopilotActionRoute(value: string): value is AppRoute {
  return (
    value === 'analyzer' ||
    value === 'roadmap' ||
    value === 'projects' ||
    value === 'resume-builder' ||
    value === 'profile'
  );
}

export function getModeConfig(mode: CopilotMode): CopilotModeConfig {
  return COPILOT_MODES.find((m) => m.id === mode) ?? COPILOT_MODES[0];
}

export function getFirstName(userName?: string | null): string {
  const cleaned = String(userName ?? '').trim();
  if (!cleaned) return '';
  const first = cleaned.split(/\s+/)[0].replace(/[^a-zA-Z'-]/g, '');
  return first.slice(0, 30);
}

export function getGreetingTimePrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function buildGreetingMessage(
  state: AppState,
  effectiveReadiness: number,
  mode: CopilotMode
): string {
  const firstName = getFirstName(state.userName);
  const greeting = `${getGreetingTimePrefix()}${firstName ? `, ${firstName}` : ''}!`;
  const topGap = state.analysis.skills.missing[0]?.name;
  const gapLine = topGap
    ? ` Your top missing skill right now is **${topGap}**.`
    : ' All key skills for your current benchmark are covered.';

  const modePrompt: Record<CopilotMode, string> = {
    coach:
      'What would you like to work on first—your skill gaps, study plan, or readiness breakdown?',
    resume:
      'Paste a resume bullet you want tightened, or ask me to review your resume against your target job description.',
    interview:
      'Ready to practice? Ask for a role-specific technical or STAR behavioral question, or paste an answer for feedback.',
    project:
      'Tell me where you are stuck on your active mini-project, or ask how to structure evidence for verification.',
  };

  return (
    `${greeting} I'm your **SkillBridge AI Copilot**.\n\n` +
    `I'm tuned to your **${state.targetRole}** goal (${effectiveReadiness}% readiness).${gapLine}\n\n` +
    modePrompt[mode]
  );
}

export function buildCopilotContext(state: AppState, effectiveReadiness: number) {
  const activeProject =
    state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0];

  return {
    userName: state.userName,
    resumeFileName: state.resumeFileName,
    targetRole: state.targetRole,
    experienceLevel: state.experienceLevel,
    jobDescription: state.jobDescription,
    readiness: effectiveReadiness,
    projected: state.analysis.projectedScore,
    breakdown: computeEffectiveBreakdown(state.analysis, state.verifiedSkills),
    readinessReasons: state.readinessHistory.slice(0, 4).map((r) => r.reason),
    matchedSkills: state.analysis.skills.matched.map((s) => s.name),
    transferableSkills: state.analysis.skills.transferable.map((s) => s.name),
    gaps: state.analysis.skills.missing.map((s) => s.name),
    weakSkills: state.analysis.skills.weak.map((s) => s.name),
    completedCourseTitles: state.roadmapCourses
      .filter((c) => state.completedCourseIds.includes(c.id))
      .map((c) => c.title),
    roadmapCourses: state.roadmapCourses.slice(0, 8).map((c) => ({
      title: c.title,
      provider: c.provider,
      relatedSkill: c.relatedSkill ?? '',
    })),
    activeProjectTitle: activeProject?.title ?? '',
    activeProjectStatus: activeProject?.status ?? 'Not Submitted',
    completedMilestones: activeProject?.milestones.filter((m) => m.completed).length ?? 0,
    totalMilestones: activeProject?.milestones.length ?? 0,
    verifiedProjects: state.projects
      .filter((p) => p.status === 'Verified')
      .map((p) => p.title),
    verifiedSkills: state.verifiedSkills.map((s) => s.skillName),
    resumeText: state.resumeText,
  };
}
