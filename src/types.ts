export type AppRoute =
  | 'landing'
  | 'login'
  | 'onboarding'
  | 'analyzer'
  | 'roadmap'
  | 'projects'
  | 'copilot'
  | 'resume-builder'
  | 'profile';

export type TargetRole =
  | 'Data Analyst'
  | 'Python Developer'
  | 'Frontend Developer'
  | 'Software Engineer'
  | 'AI/ML Engineer';

export interface SkillItem {
  name: string;
  badge: string;
  evidence: string;
  note: string;
  importance?: string;
  recommendedImprovement?: string;
  actionLabel: string;
  actionRoute: 'roadmap' | 'projects' | 'resume-builder' | 'none';
}

export interface BreakdownMetric {
  score: number;
  note: string;
}

export interface AnalysisResult {
  currentScore: number;
  projectedScore: number;
  breakdown: {
    coreSkills: BreakdownMetric;
    experienceRelevance: BreakdownMetric;
    projectsProof: BreakdownMetric;
    atsAlignment: BreakdownMetric;
  };
  counts: {
    matched: number;
    transferable: number;
    weak: number;
    missing: number;
  };
  skills: {
    matched: SkillItem[];
    transferable: SkillItem[];
    weak: SkillItem[];
    missing: SkillItem[];
  };
  reframing: {
    original: string;
    improved: string;
  };
  fitSummary: {
    strongest: string;
    transferable: string;
    gaps: string;
    nextSteps: string;
  };
}

export interface RoadmapCourse {
  id: string;
  stepLabel: string;
  title: string;
  provider: string;
  certificate: string;
  description: string;
  hours: number;
  impactPct: number;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  relatedSkill?: string;
  isFreeLearning?: boolean;
  tags: string[];
  courseUrl: string;
  highlights: string[];
  miniProject?: {
    label: string;
    title: string;
    outcome: string;
  };
}

export type ProjectStatus =
  | 'Not Submitted'
  | 'Submitted'
  | 'Under Review'
  | 'Needs Improvement'
  | 'Verified';

export interface ProjectMilestone {
  id: string;
  text: string;
  completed: boolean;
}

export interface ProjectSubmission {
  repoUrl: string;
  description: string;
  codeSnippet: string;
  reportText: string;
  evidenceFiles: string[];
  submittedAt: string;
}

export interface CriterionResult {
  criterion: string;
  met: boolean;
  feedback: string;
}

export interface ProjectVerification {
  status: 'Needs Improvement' | 'Verified';
  summary: string;
  criteriaResults: CriterionResult[];
  demonstratedSkills: string[];
  factualResumeDescription: string;
  technologiesUsed: string[];
  achievements: string[];
  evaluatedAt: string;
}

export interface MiniProject {
  id: string;
  title: string;
  objective: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  duration: string;
  skillTag: string;
  requiredTools: string[];
  skillsDemonstrated: string[];
  architecture: string;
  workflowSteps: string[];
  instructions: string[];
  learningObjectives: string[];
  milestones: ProjectMilestone[];
  acceptanceCriteria: string[];
  deliverables: string[];
  sampleSnippet: string;
  status: ProjectStatus;
  submission: ProjectSubmission | null;
  verification: ProjectVerification | null;
  addedToResume: boolean;
}

export interface VerifiedSkill {
  id: string;
  skillName: string;
  sourceProjectId: string;
  sourceProjectTitle: string;
  evidence: string;
  createdAt?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  meta?: string;
  suggestions?: string[];
}

export interface TimelineEntry {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  isHighlight?: boolean;
}

export interface ReadinessHistoryEntry {
  id: string;
  score: number;
  projectedScore: number;
  delta: number;
  reason: string;
  source: string;
  dateLabel: string;
}

export interface ResumeProjectEntry {
  id: string;
  title: string;
  description: string;
  technologies: string[];
  verified: boolean;
  sourceProjectId?: string;
  verifiedSkills?: string[];
  achievements?: string[];
}

export interface ResumeExperienceEntry {
  id: string;
  title: string;
  bullets: string[];
}

export interface ResumeEducationEntry {
  id: string;
  text: string;
}

export interface ResumeDraft {
  name: string;
  email: string;
  summary: string;
  skillsLine: string;
  experienceTitle: string;
  primaryBullet: string;
  secondaryBullet: string;
  experiences: ResumeExperienceEntry[];
  projects: ResumeProjectEntry[];
  education: ResumeEducationEntry[];
  achievements: string[];
  projectsAboveEducation: boolean;
}

export interface ResumeVersionSnapshot {
  id: string;
  label: string;
  targetRole: TargetRole;
  updatedAtLabel: string;
  draft: ResumeDraft;
}

export interface UserPreferences {
  authenticGuardrails: boolean;
  weeklyReminders: boolean;
}

export interface UploadedResumeRecord {
  id: string;
  fileName: string;
  fileMeta: string;
  resumeText: string;
  pdfUrl?: string;
  publicId?: string;
  fileSize?: number;
  mimeType?: string;
  resourceType?: 'raw' | 'image';
  deliveryType?: 'authenticated' | 'private' | 'upload';
  storageProvider?: 'cloudinary' | 'local';
  uploadedAtLabel?: string;
  isActive: boolean;
}

export interface AppState {
  userName: string;
  userEmail: string;
  photoURL: string;
  experienceLevel: string;
  targetRole: TargetRole;
  onboardingComplete: boolean;
  resumeFileName: string | null;
  resumeFileMeta: string;
  resumeText: string;
  savedResumes: UploadedResumeRecord[];
  activeResumeId: string | null;
  jobDescription: string;
  analysis: AnalysisResult;
  roadmapRationale: string;
  roadmapCourses: RoadmapCourse[];
  completedCourseIds: string[];
  projects: MiniProject[];
  activeProjectId: string;
  verifiedSkills: VerifiedSkill[];
  resumeDraft: ResumeDraft;
  resumeVersions: ResumeVersionSnapshot[];
  acceptedSuggestion: boolean;
  chatMessages: ChatMessage[];
  readinessHistory: ReadinessHistoryEntry[];
  timeline: TimelineEntry[];
  preferences: UserPreferences;
}
