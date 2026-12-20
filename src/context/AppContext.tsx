import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  DEFAULT_CHAT_MESSAGES,
  DEFAULT_PROJECTS,
  DEFAULT_READINESS_HISTORY,
  DEFAULT_ROADMAP_RATIONALE,
  DEFAULT_TIMELINE,
  INITIAL_STATE,
  ROADMAP_COURSES,
  SAMPLE_JDS,
} from '../data/defaults';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { deleteResumePdfAsset } from '../lib/cloudinary';
import {
  computeEffectiveBreakdown,
  computeReadiness,
  type ReadinessComputation,
} from '../lib/readiness';
import type {
  AnalysisResult,
  AppRoute,
  AppState,
  ChatMessage,
  MiniProject,
  ProjectStatus,
  ProjectSubmission,
  ProjectVerification,
  ReadinessHistoryEntry,
  ResumeDraft,
  ResumeProjectEntry,
  ResumeVersionSnapshot,
  RoadmapCourse,
  TargetRole,
  TimelineEntry,
  UploadedResumeRecord,
  UserPreferences,
  VerifiedSkill,
} from '../types';

const ROUTE_HASH_MAP: Record<AppRoute, string> = {
  landing: '#/',
  login: '#/login',
  onboarding: '#/onboarding',
  analyzer: '#/analyzer',
  roadmap: '#/roadmap',
  projects: '#/projects',
  copilot: '#/copilot',
  'resume-builder': '#/resume-builder',
  profile: '#/profile',
};

const PUBLIC_ROUTES = new Set<AppRoute>(['landing', 'login']);

function parseHashToRoute(): AppRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').split('#')[0].split('?')[0];
  if (raw === 'login') return 'login';
  if (raw === 'onboarding') return 'onboarding';
  if (raw === 'analyzer' || raw === 'overview' || raw === 'skill-matrix') return 'analyzer';
  if (raw === 'roadmap') return 'roadmap';
  if (raw === 'projects') return 'projects';
  if (raw === 'copilot') return 'copilot';
  if (raw === 'resume-builder') return 'resume-builder';
  if (raw === 'profile' || raw === 'settings') return 'profile';
  return 'landing';
}

function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function truncate(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

function formatShortTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') {
    return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  return ts.toDate().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatShortDate(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function toMs(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return 0;
}

function buildProjectDocPayload(uid: string, project: MiniProject, isCreate: boolean) {
  const base: Record<string, unknown> = {
    id: sanitizeId(project.id, 'proj'),
    ownerId: uid,
    title: truncate(project.title || 'Guided Mini-Project', 200),
    objective: truncate(project.objective || 'Build verifiable portfolio evidence.', 2000),
    difficulty: ['Beginner', 'Intermediate', 'Advanced'].includes(project.difficulty)
      ? project.difficulty
      : 'Beginner',
    duration: truncate(project.duration || '3–5 Hours', 60),
    skillTag: truncate(project.skillTag || 'CORE SKILL', 120),
    requiredTools: (project.requiredTools ?? []).slice(0, 20),
    skillsDemonstrated: (project.skillsDemonstrated ?? []).slice(0, 20),
    architecture: truncate(project.architecture, 2000),
    workflowSteps: (project.workflowSteps ?? []).slice(0, 12),
    instructions: (project.instructions ?? []).slice(0, 20),
    learningObjectives: (project.learningObjectives ?? []).slice(0, 15),
    milestones:
      project.milestones && project.milestones.length > 0
        ? project.milestones.slice(0, 15)
        : [{ id: 'm1', text: '1. Complete initial project setup', completed: false }],
    acceptanceCriteria: (project.acceptanceCriteria ?? []).slice(0, 15),
    deliverables: (project.deliverables ?? []).slice(0, 15),
    sampleSnippet: truncate(project.sampleSnippet, 4000),
    status: project.status,
    submission: project.submission ?? null,
    verification: project.verification ?? null,
    addedToResume: Boolean(project.addedToResume),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    base.createdAt = serverTimestamp();
  }
  return base;
}

interface AppContextValue {
  route: AppRoute;
  navigate: (nextRoute: AppRoute, anchorId?: string) => void;
  user: User | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  dataLoading: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  state: AppState;
  readiness: ReadinessComputation;
  effectiveReadiness: number;
  effectiveBreakdown: AnalysisResult['breakdown'];
  completeOnboarding: () => Promise<void>;
  setTargetRole: (role: TargetRole) => void;
  setExperienceLevel: (level: string) => void;
  setResumeFile: (fileName: string | null, fileMeta: string, text?: string) => void;
  saveUploadedResumeRecord: (
    record: {
      fileName: string;
      fileMeta: string;
      resumeText: string;
      pdfUrl: string;
      publicId: string;
      fileSize: number;
      mimeType: string;
      resourceType: 'raw' | 'image';
      deliveryType: 'authenticated' | 'private' | 'upload';
    },
    replaceResumeId?: string | null
  ) => Promise<UploadedResumeRecord>;
  selectSavedResume: (resumeId: string) => Promise<void>;
  deleteSavedResume: (resumeId: string) => Promise<void>;
  deleteResume: () => Promise<void>;
  setResumeText: (text: string) => void;
  setJobDescription: (jd: string) => void;
  applyAnalysisResult: (result: AnalysisResult) => Promise<void>;
  saveRoadmap: (rationale: string, courses: RoadmapCourse[]) => Promise<void>;
  toggleCourseCompleted: (courseId: string) => Promise<void>;
  addGeneratedProject: (project: MiniProject) => Promise<void>;
  setActiveProjectId: (projectId: string) => void;
  toggleMilestone: (projectId: string, milestoneId: string) => Promise<void>;
  saveProjectSubmissionAndVerification: (
    projectId: string,
    submission: ProjectSubmission,
    status: ProjectStatus,
    verification: ProjectVerification
  ) => Promise<void>;
  addVerifiedProjectToResume: (projectId: string, entry: ResumeProjectEntry) => Promise<void>;
  updateResumeDraft: (patch: Partial<ResumeDraft>) => void;
  saveActiveResumeDraft: (draftOverride?: ResumeDraft) => Promise<void>;
  saveResumeSnapshot: (label: string) => Promise<void>;
  restoreResumeVersion: (versionId: string) => Promise<void>;
  deleteResumeVersion: (versionId: string) => Promise<void>;
  acceptReframing: (improvedBullet: string) => Promise<void>;
  rejectReframing: (originalBullet: string) => void;
  appendChatMessage: (message: ChatMessage) => Promise<void>;
  clearChatMessages: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  resetWorkspaceData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parseHashToRoute());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [state, setState] = useState<AppState>(INITIAL_STATE);

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const routeRef = useRef(route);
  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  const redirectAfterSignInRef = useRef(false);
  const intendedRouteRef = useRef<AppRoute | null>(null);

  const navigate = useCallback((nextRoute: AppRoute, anchorId?: string) => {
    if (!auth.currentUser && !PUBLIC_ROUTES.has(nextRoute)) {
      intendedRouteRef.current = nextRoute;
    }
    setRoute(nextRoute);
    const targetHash = ROUTE_HASH_MAP[nextRoute] || '#/';
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    if (anchorId) {
      window.setTimeout(() => {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashToRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Load authenticated user's profile and private workspace collections from Firestore
  const loadUserWorkspace = useCallback(async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    setDataLoading(true);
    setSyncError(null);

    try {
      const userRef = doc(db, 'users', uid);
      let userSnap;
      try {
        userSnap = await getDoc(userRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }

      let profileData: {
        displayName: string;
        email: string;
        photoURL: string;
        experienceLevel: string;
        targetRole: TargetRole;
        onboardingComplete: boolean;
        authenticGuardrails: boolean;
        weeklyReminders: boolean;
      };

      const fallbackDisplayName =
        truncate(firebaseUser.displayName?.trim() || firebaseUser.email?.split('@')[0] || 'SkillBridge Learner', 120);
      const safeEmail = truncate(firebaseUser.email || '', 254);
      const safePhoto = truncate(firebaseUser.photoURL || '', 1000);

      if (!userSnap.exists()) {
        profileData = {
          displayName: fallbackDisplayName,
          email: safeEmail,
          photoURL: safePhoto,
          experienceLevel: INITIAL_STATE.experienceLevel,
          targetRole: INITIAL_STATE.targetRole,
          onboardingComplete: false,
          authenticGuardrails: true,
          weeklyReminders: true,
        };
        try {
          await setDoc(userRef, {
            uid,
            displayName: profileData.displayName,
            email: profileData.email,
            photoURL: profileData.photoURL,
            experienceLevel: profileData.experienceLevel,
            targetRole: profileData.targetRole,
            onboardingComplete: false,
            authenticGuardrails: true,
            weeklyReminders: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
        }
      } else {
        const d = userSnap.data();
        const role = (
          ['Data Analyst', 'Python Developer', 'Frontend Developer', 'Software Engineer', 'AI/ML Engineer'].includes(
            d.targetRole
          )
            ? d.targetRole
            : INITIAL_STATE.targetRole
        ) as TargetRole;
        profileData = {
          displayName: typeof d.displayName === 'string' && d.displayName ? d.displayName : fallbackDisplayName,
          email: typeof d.email === 'string' ? d.email : safeEmail,
          photoURL: typeof d.photoURL === 'string' ? d.photoURL : safePhoto,
          experienceLevel: typeof d.experienceLevel === 'string' ? d.experienceLevel : INITIAL_STATE.experienceLevel,
          targetRole: role,
          onboardingComplete: Boolean(d.onboardingComplete),
          authenticGuardrails: typeof d.authenticGuardrails === 'boolean' ? d.authenticGuardrails : true,
          weeklyReminders: typeof d.weeklyReminders === 'boolean' ? d.weeklyReminders : true,
        };
      }

      const fetchSub = async (sub: string, maxItems = 50) => {
        try {
          const q = query(
            collection(db, 'users', uid, sub),
            where('ownerId', '==', uid),
            limit(maxItems)
          );
          return await getDocs(q);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/${sub}`);
        }
      };

      const [
        resumesSnap,
        analysesSnap,
        roadmapsSnap,
        courseProgressSnap,
        projectsSnap,
        verifiedSkillsSnap,
        resumeVersionsSnap,
        chatSnap,
        readinessSnap,
        timelineSnap,
      ] = await Promise.all([
        fetchSub('resumes', 10),
        fetchSub('analyses', 10),
        fetchSub('roadmaps', 10),
        fetchSub('courseProgress', 50),
        fetchSub('projects', 20),
        fetchSub('verifiedSkills', 50),
        fetchSub('resumeVersions', 20),
        fetchSub('chatMessages', 80),
        fetchSub('readinessHistory', 50),
        fetchSub('timeline', 30),
      ]);

      // 1. Resumes (supports multiple Cloudinary PDF records + legacy primary doc)
      const resumeDocs = resumesSnap.docs.sort((a, b) => toMs(b.data().updatedAt) - toMs(a.data().updatedAt));
      const savedResumes: UploadedResumeRecord[] = resumeDocs.map((d) => {
        const r = d.data();
        const uploadedTs = (r.uploadedAt || r.createdAt || r.updatedAt) as Timestamp | undefined;
        return {
          id: (r.id as string) || d.id,
          fileName: (r.fileName as string) || 'Resume.pdf',
          fileMeta: (r.fileMeta as string) || '',
          resumeText: (r.resumeText as string) || '',
          pdfUrl: typeof r.pdfUrl === 'string' && r.pdfUrl ? r.pdfUrl : undefined,
          publicId: typeof r.publicId === 'string' && r.publicId ? r.publicId : undefined,
          fileSize: typeof r.fileSize === 'number' ? r.fileSize : undefined,
          mimeType: typeof r.mimeType === 'string' ? r.mimeType : undefined,
          resourceType: r.resourceType === 'image' ? 'image' : r.resourceType === 'raw' ? 'raw' : undefined,
          deliveryType:
            r.deliveryType === 'private' || r.deliveryType === 'upload' || r.deliveryType === 'authenticated'
              ? r.deliveryType
              : undefined,
          storageProvider: r.storageProvider === 'cloudinary' ? 'cloudinary' : r.storageProvider === 'local' ? 'local' : undefined,
          uploadedAtLabel: uploadedTs ? formatShortDate(uploadedTs) : undefined,
          isActive: Boolean(r.isActive),
        };
      });
      const activeResumeRecord = savedResumes.find((r) => r.isActive) ?? savedResumes[0] ?? null;
      const resumeFileName = activeResumeRecord ? activeResumeRecord.fileName : null;
      const resumeFileMeta = activeResumeRecord ? activeResumeRecord.fileMeta : '';
      const resumeText =
        activeResumeRecord && activeResumeRecord.resumeText
          ? activeResumeRecord.resumeText
          : INITIAL_STATE.resumeText;

      // 2. Analysis
      const analysisDoc = analysesSnap.docs.find((d) => d.id === 'current')?.data() ?? analysesSnap.docs[0]?.data();
      const analysis: AnalysisResult = analysisDoc
        ? {
            currentScore: Number(analysisDoc.baseScore ?? INITIAL_STATE.analysis.currentScore),
            projectedScore: Number(analysisDoc.projectedScore ?? INITIAL_STATE.analysis.projectedScore),
            breakdown: analysisDoc.breakdown ?? INITIAL_STATE.analysis.breakdown,
            counts: analysisDoc.counts ?? INITIAL_STATE.analysis.counts,
            skills: analysisDoc.skills ?? INITIAL_STATE.analysis.skills,
            reframing: analysisDoc.reframing ?? INITIAL_STATE.analysis.reframing,
            fitSummary: analysisDoc.fitSummary ?? INITIAL_STATE.analysis.fitSummary,
          }
        : INITIAL_STATE.analysis;
      const jobDescription = analysisDoc && typeof analysisDoc.jobDescription === 'string'
        ? analysisDoc.jobDescription
        : SAMPLE_JDS[profileData.targetRole];

      // 3. Roadmap
      const roadmapDoc = roadmapsSnap.docs.find((d) => d.id === 'current')?.data() ?? roadmapsSnap.docs[0]?.data();
      const roadmapRationale = roadmapDoc && typeof roadmapDoc.rationale === 'string'
        ? roadmapDoc.rationale
        : DEFAULT_ROADMAP_RATIONALE;
      const roadmapCourses: RoadmapCourse[] =
        roadmapDoc && Array.isArray(roadmapDoc.courses) && roadmapDoc.courses.length > 0
          ? (roadmapDoc.courses as RoadmapCourse[])
          : ROADMAP_COURSES;

      // 4. Course progress
      const completedCourseIds = courseProgressSnap.docs
        .filter((d) => d.data().status === 'completed')
        .map((d) => d.id);

      // 5. Projects — ensure starter project exists in Firestore so verifiedSkills & updateDoc always work
      let projects: MiniProject[] = projectsSnap.docs.map((d) => {
        const p = d.data();
        return {
          id: p.id,
          title: p.title,
          objective: p.objective,
          difficulty: p.difficulty,
          duration: p.duration,
          skillTag: p.skillTag,
          requiredTools: Array.isArray(p.requiredTools) ? p.requiredTools : [],
          skillsDemonstrated: Array.isArray(p.skillsDemonstrated) ? p.skillsDemonstrated : [],
          architecture: p.architecture ?? '',
          workflowSteps: Array.isArray(p.workflowSteps) ? p.workflowSteps : [],
          instructions: Array.isArray(p.instructions) ? p.instructions : [],
          learningObjectives: Array.isArray(p.learningObjectives) ? p.learningObjectives : [],
          milestones: Array.isArray(p.milestones) ? p.milestones : [],
          acceptanceCriteria: Array.isArray(p.acceptanceCriteria) ? p.acceptanceCriteria : [],
          deliverables: Array.isArray(p.deliverables) ? p.deliverables : [],
          sampleSnippet: p.sampleSnippet ?? '',
          status: p.status ?? 'Not Submitted',
          submission: p.submission ?? null,
          verification: p.verification ?? null,
          addedToResume: Boolean(p.addedToResume),
        } as MiniProject;
      });

      if (projects.length === 0) {
        const starter = DEFAULT_PROJECTS[0];
        projects = [starter];
        const starterRef = doc(db, 'users', uid, 'projects', starter.id);
        try {
          await setDoc(starterRef, buildProjectDocPayload(uid, starter, true));
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${uid}/projects/${starter.id}`);
        }
      }

      // 6. Verified Skills
      const verifiedSkills: VerifiedSkill[] = verifiedSkillsSnap.docs.map((d) => {
        const v = d.data();
        return {
          id: v.id,
          skillName: v.skillName,
          sourceProjectId: v.sourceProjectId,
          sourceProjectTitle: v.sourceProjectTitle,
          evidence: v.evidence,
          createdAt: formatShortDate(v.createdAt as Timestamp),
        };
      });

      // 7. Resume Draft & Saved Versions
      const activeVersionDoc = resumeVersionsSnap.docs.find((d) => d.id === 'active')?.data();
      const loadedDraft: ResumeDraft = activeVersionDoc?.draft
        ? {
            ...INITIAL_STATE.resumeDraft,
            ...(activeVersionDoc.draft as Partial<ResumeDraft>),
            name: (activeVersionDoc.draft as Partial<ResumeDraft>).name || profileData.displayName,
            email: (activeVersionDoc.draft as Partial<ResumeDraft>).email || profileData.email,
          }
        : {
            ...INITIAL_STATE.resumeDraft,
            name: profileData.displayName,
            email: profileData.email,
          };

      const resumeVersions: ResumeVersionSnapshot[] = resumeVersionsSnap.docs
        .filter((d) => d.id !== 'active')
        .sort((a, b) => toMs(b.data().updatedAt) - toMs(a.data().updatedAt))
        .map((d) => {
          const v = d.data();
          return {
            id: v.id,
            label: v.label,
            targetRole: (v.targetRole || profileData.targetRole) as TargetRole,
            updatedAtLabel: formatShortDate(v.updatedAt as Timestamp),
            draft: v.draft as ResumeDraft,
          };
        });

      // 8. Chat Messages
      const chatMessages: ChatMessage[] =
        chatSnap.docs.length > 0
          ? chatSnap.docs
              .sort((a, b) => toMs(a.data().createdAt) - toMs(b.data().createdAt))
              .map((d) => {
                const m = d.data();
                return {
                  id: m.id,
                  role: m.role,
                  text: m.text,
                  timestamp: m.timestampLabel || formatShortTime(m.createdAt as Timestamp),
                  meta: m.meta,
                  suggestions: Array.isArray(m.suggestions) ? m.suggestions : undefined,
                } as ChatMessage;
              })
          : DEFAULT_CHAT_MESSAGES;

      // 9. Readiness History
      const readinessHistory: ReadinessHistoryEntry[] =
        readinessSnap.docs.length > 0
          ? readinessSnap.docs
              .sort((a, b) => toMs(b.data().createdAt) - toMs(a.data().createdAt))
              .map((d) => {
                const r = d.data();
                return {
                  id: r.id,
                  score: Number(r.score),
                  projectedScore: Number(r.projectedScore),
                  delta: Number(r.delta),
                  reason: r.reason,
                  source: r.source,
                  dateLabel: formatShortDate(r.createdAt as Timestamp),
                } as ReadinessHistoryEntry;
              })
          : DEFAULT_READINESS_HISTORY;

      // 10. Timeline
      const timeline: TimelineEntry[] =
        timelineSnap.docs.length > 0
          ? timelineSnap.docs
              .sort((a, b) => toMs(b.data().createdAt) - toMs(a.data().createdAt))
              .map((d) => {
                const t = d.data();
                return {
                  id: t.id,
                  title: t.title,
                  subtitle: t.subtitle,
                  date: t.dateLabel || formatShortDate(t.createdAt as Timestamp),
                  isHighlight: Boolean(t.isHighlight),
                } as TimelineEntry;
              })
          : DEFAULT_TIMELINE;

      setState({
        userName: profileData.displayName,
        userEmail: profileData.email,
        photoURL: profileData.photoURL,
        experienceLevel: profileData.experienceLevel,
        targetRole: profileData.targetRole,
        onboardingComplete: profileData.onboardingComplete,
        resumeFileName,
        resumeFileMeta,
        resumeText,
        savedResumes,
        activeResumeId: activeResumeRecord?.id ?? null,
        jobDescription,
        analysis,
        roadmapRationale,
        roadmapCourses,
        completedCourseIds,
        projects,
        activeProjectId: projects[0]?.id ?? DEFAULT_PROJECTS[0].id,
        verifiedSkills,
        resumeDraft: loadedDraft,
        resumeVersions,
        acceptedSuggestion: false,
        chatMessages,
        readinessHistory,
        timeline,
        preferences: {
          authenticGuardrails: profileData.authenticGuardrails,
          weeklyReminders: profileData.weeklyReminders,
        },
      });

      // Redirect signed-in users smoothly off login or landing after explicit sign-in
      if (redirectAfterSignInRef.current || routeRef.current === 'login') {
        redirectAfterSignInRef.current = false;
        const intended = intendedRouteRef.current;
        intendedRouteRef.current = null;
        if (intended && !PUBLIC_ROUTES.has(intended)) {
          navigate(profileData.onboardingComplete ? intended : 'onboarding');
        } else {
          navigate(profileData.onboardingComplete ? 'analyzer' : 'onboarding');
        }
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to load your workspace data.');
    } finally {
      setDataLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        void loadUserWorkspace(firebaseUser);
      } else {
        setState(INITIAL_STATE);
        if (!PUBLIC_ROUTES.has(routeRef.current)) {
          intendedRouteRef.current = routeRef.current;
          navigate('login');
        }
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadUserWorkspace, navigate]);

  const signInWithGoogle = async (): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    redirectAfterSignInRef.current = true;
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        redirectAfterSignInRef.current = false;
        await signOut(auth);
        setAuthError('Please use a Google account with a verified email address.');
        return false;
      }
      return true;
    } catch (err) {
      redirectAfterSignInRef.current = false;
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before finishing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup blocked by browser. Please allow popups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This preview domain is not yet authorized in Firebase Authentication. Add it under Authentication > Settings > Authorized domains.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError('Google sign-in is not enabled in Firebase Authentication settings yet.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
      }
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const signOutUser = async () => {
    try {
      await signOut(auth);
      setState(INITIAL_STATE);
      navigate('landing');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to sign out.');
    }
  };

  const readiness = useMemo(
    () => computeReadiness(state.analysis, state.verifiedSkills),
    [state.analysis, state.verifiedSkills]
  );

  const effectiveBreakdown = useMemo(
    () => computeEffectiveBreakdown(state.analysis, state.verifiedSkills),
    [state.analysis, state.verifiedSkills]
  );

  // Helpers for Firestore writes
  const persistUserPatch = async (patch: Record<string, unknown>) => {
    if (!user) return;
    const uid = user.uid;
    const ref = doc(db, 'users', uid);
    try {
      await updateDoc(ref, { ...patch, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const appendTimelineDoc = async (title: string, subtitle: string, dateLabel = 'Today') => {
    const id = `t-${Date.now()}`;
    const entry: TimelineEntry = {
      id,
      title: truncate(title, 200),
      subtitle: truncate(subtitle, 400),
      date: dateLabel,
      isHighlight: true,
    };
    setState((prev) => ({
      ...prev,
      timeline: [entry, ...prev.timeline.map((item) => ({ ...item, isHighlight: false }))].slice(0, 20),
    }));
    if (!user) return;
    const ref = doc(db, 'users', user.uid, 'timeline', id);
    try {
      await setDoc(ref, {
        id,
        ownerId: user.uid,
        title: entry.title,
        subtitle: entry.subtitle,
        dateLabel: truncate(dateLabel, 40),
        isHighlight: true,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/timeline/${id}`);
    }
  };

  const appendReadinessDoc = async (
    score: number,
    projectedScore: number,
    delta: number,
    reason: string,
    source: string
  ) => {
    const id = `rh-${Date.now()}`;
    const entry: ReadinessHistoryEntry = {
      id,
      score: Math.max(0, Math.min(100, Math.round(score))),
      projectedScore: Math.max(0, Math.min(100, Math.round(projectedScore))),
      delta: Math.max(-100, Math.min(100, Math.round(delta))),
      reason: truncate(reason, 500),
      source: truncate(source, 80),
      dateLabel: 'Today',
    };
    setState((prev) => ({
      ...prev,
      readinessHistory: [entry, ...prev.readinessHistory].slice(0, 30),
    }));
    if (!user) return;
    const ref = doc(db, 'users', user.uid, 'readinessHistory', id);
    try {
      await setDoc(ref, {
        id,
        ownerId: user.uid,
        score: entry.score,
        projectedScore: entry.projectedScore,
        delta: entry.delta,
        reason: entry.reason,
        source: entry.source,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/readinessHistory/${id}`);
    }
  };

  const persistResumeVersionDoc = async (versionId: string, label: string, targetRole: TargetRole, draft: ResumeDraft) => {
    if (!user) return;
    const safeId = sanitizeId(versionId, 'ver');
    const ref = doc(db, 'users', user.uid, 'resumeVersions', safeId);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      id: safeId,
      ownerId: user.uid,
      label: truncate(label, 120),
      targetRole: truncate(targetRole, 80),
      draft,
      updatedAt: serverTimestamp(),
    };
    try {
      if (!existing.exists()) {
        payload.createdAt = serverTimestamp();
        await setDoc(ref, payload);
      } else {
        await updateDoc(ref, {
          label: truncate(label, 120),
          targetRole: truncate(targetRole, 80),
          draft,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/resumeVersions/${safeId}`);
    }
  };

  const completeOnboarding = async () => {
    setState((prev) => ({ ...prev, onboardingComplete: true }));
    await persistUserPatch({
      onboardingComplete: true,
      targetRole: stateRef.current.targetRole,
      experienceLevel: stateRef.current.experienceLevel,
    });
    await appendTimelineDoc(
      'Completed SkillBridge Onboarding',
      `Target Role: ${stateRef.current.targetRole} • ${stateRef.current.experienceLevel}`
    );
  };

  const setTargetRole = (role: TargetRole) => {
    const sampleValues = new Set(Object.values(SAMPLE_JDS).map((jd) => jd.trim()));
    setState((prev) => {
      const currentJd = prev.jobDescription.trim();
      const isSampleOrEmpty = !currentJd || sampleValues.has(currentJd);
      return {
        ...prev,
        targetRole: role,
        jobDescription: isSampleOrEmpty ? SAMPLE_JDS[role] : prev.jobDescription,
      };
    });
    void persistUserPatch({ targetRole: role });
  };

  const setExperienceLevel = (level: string) => {
    setState((prev) => ({ ...prev, experienceLevel: level }));
    void persistUserPatch({ experienceLevel: truncate(level, 60) });
  };

  const setResumeFile = (fileName: string | null, fileMeta: string, text?: string) => {
    const nextText = typeof text === 'string' ? text : stateRef.current.resumeText;
    setState((prev) => ({
      ...prev,
      resumeFileName: fileName,
      resumeFileMeta: fileMeta,
      resumeText: nextText,
    }));
    if (user && fileName) {
      const ref = doc(db, 'users', user.uid, 'resumes', 'primary');
      void (async () => {
        try {
          const existing = await getDoc(ref);
          if (!existing.exists()) {
            await setDoc(ref, {
              id: 'primary',
              ownerId: user.uid,
              fileName: truncate(fileName, 255),
              fileMeta: truncate(fileMeta, 255),
              resumeText: truncate(nextText, 30000),
              isActive: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(ref, {
              fileName: truncate(fileName, 255),
              fileMeta: truncate(fileMeta, 255),
              resumeText: truncate(nextText, 30000),
              isActive: true,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/resumes/primary`);
        }
      })();
    }
  };

  const saveUploadedResumeRecord = async (
    record: {
      fileName: string;
      fileMeta: string;
      resumeText: string;
      pdfUrl: string;
      publicId: string;
      fileSize: number;
      mimeType: string;
      resourceType: 'raw' | 'image';
      deliveryType: 'authenticated' | 'private' | 'upload';
    },
    replaceResumeId?: string | null
  ): Promise<UploadedResumeRecord> => {
    const previousList = stateRef.current.savedResumes;
    const replacedTarget = replaceResumeId
      ? previousList.find((r) => r.id === replaceResumeId)
      : undefined;
    const targetId = sanitizeId(
      replaceResumeId || `pdf-${Date.now()}`,
      'pdf'
    );
    const nextText = record.resumeText || (replacedTarget?.resumeText ?? stateRef.current.resumeText);
    const uploadedAtLabel = new Date().toLocaleDateString([], { month: 'short', day: 'numeric' });
    const newItem: UploadedResumeRecord = {
      id: targetId,
      fileName: truncate(record.fileName, 255),
      fileMeta: truncate(record.fileMeta, 255),
      resumeText: truncate(nextText, 30000),
      pdfUrl: truncate(record.pdfUrl, 1000),
      publicId: truncate(record.publicId, 300),
      fileSize: Math.max(0, Math.min(10 * 1024 * 1024, Math.round(record.fileSize))),
      mimeType: truncate(record.mimeType || 'application/pdf', 100),
      resourceType: record.resourceType,
      deliveryType: record.deliveryType,
      storageProvider: 'cloudinary',
      uploadedAtLabel,
      isActive: true,
    };

    if (user) {
      const ref = doc(db, 'users', user.uid, 'resumes', targetId);
      try {
        const existingSnap = await getDoc(ref);
        if (!existingSnap.exists()) {
          await setDoc(ref, {
            id: targetId,
            ownerId: user.uid,
            userId: user.uid,
            fileName: newItem.fileName,
            fileMeta: newItem.fileMeta,
            resumeText: newItem.resumeText,
            pdfUrl: newItem.pdfUrl,
            publicId: newItem.publicId,
            fileSize: newItem.fileSize,
            mimeType: newItem.mimeType,
            resourceType: newItem.resourceType,
            deliveryType: newItem.deliveryType,
            storageProvider: 'cloudinary',
            uploadedAt: serverTimestamp(),
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            fileName: newItem.fileName,
            fileMeta: newItem.fileMeta,
            resumeText: newItem.resumeText,
            pdfUrl: newItem.pdfUrl,
            publicId: newItem.publicId,
            fileSize: newItem.fileSize,
            mimeType: newItem.mimeType,
            resourceType: newItem.resourceType,
            deliveryType: newItem.deliveryType,
            storageProvider: 'cloudinary',
            uploadedAt: serverTimestamp(),
            isActive: true,
            updatedAt: serverTimestamp(),
          });
        }

        // Deactivate any previously active resume records
        const toDeactivate = previousList.filter((r) => r.id !== targetId && r.isActive);
        await Promise.all(
          toDeactivate.map(async (r) => {
            try {
              const otherRef = doc(db, 'users', user.uid, 'resumes', sanitizeId(r.id, 'res'));
              const otherSnap = await getDoc(otherRef);
              if (otherSnap.exists()) {
                await updateDoc(otherRef, { isActive: false, updatedAt: serverTimestamp() });
              }
            } catch {
              // Ignore non-fatal deactivation error
            }
          })
        );

        await appendTimelineDoc(
          replaceResumeId ? 'Replaced Resume PDF' : 'Uploaded Resume PDF',
          `${newItem.fileName} stored securely in Cloudinary.`
        );
      } catch (err) {
        // Attempt rollback of the newly uploaded Cloudinary asset if Firestore persistence failed
        try {
          await deleteResumePdfAsset(newItem);
        } catch {
          // Best-effort cleanup
        }
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/resumes/${targetId}`);
        throw err instanceof Error ? err : new Error('Unable to save resume metadata in Firestore.');
      }

      // If replacing an existing Cloudinary PDF, delete the old asset strictly after Firestore update succeeds
      if (
        replacedTarget?.publicId &&
        replacedTarget.publicId !== newItem.publicId
      ) {
        try {
          await deleteResumePdfAsset(replacedTarget);
        } catch (cleanupErr) {
          console.warn('Could not delete previous Cloudinary PDF asset:', cleanupErr);
        }
      }
    }

    setState((prev) => {
      const updatedOthers = prev.savedResumes
        .filter((r) => r.id !== targetId)
        .map((r) => ({ ...r, isActive: false }));
      return {
        ...prev,
        resumeFileName: newItem.fileName,
        resumeFileMeta: newItem.fileMeta,
        resumeText: newItem.resumeText || prev.resumeText,
        savedResumes: [newItem, ...updatedOthers],
        activeResumeId: targetId,
      };
    });

    return newItem;
  };

  const selectSavedResume = async (resumeId: string) => {
    const target = stateRef.current.savedResumes.find((r) => r.id === resumeId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      resumeFileName: target.fileName,
      resumeFileMeta: target.fileMeta,
      resumeText: target.resumeText || prev.resumeText,
      activeResumeId: target.id,
      savedResumes: prev.savedResumes.map((r) => ({
        ...r,
        isActive: r.id === target.id,
      })),
    }));
    if (!user) return;
    await Promise.all(
      stateRef.current.savedResumes.map(async (r) => {
        try {
          const ref = doc(db, 'users', user.uid, 'resumes', sanitizeId(r.id, 'res'));
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, {
              isActive: r.id === target.id,
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Ignore non-fatal selection sync error
        }
      })
    );
  };

  const deleteSavedResume = async (resumeId: string) => {
    const target = stateRef.current.savedResumes.find((r) => r.id === resumeId);
    if (target?.publicId) {
      await deleteResumePdfAsset(target);
    }

    if (user) {
      const safeId = sanitizeId(resumeId, 'res');
      const ref = doc(db, 'users', user.uid, 'resumes', safeId);
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await deleteDoc(ref);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/resumes/${safeId}`);
        throw err instanceof Error ? err : new Error('Unable to delete resume record.');
      }
    }

    const remaining = stateRef.current.savedResumes.filter((r) => r.id !== resumeId);
    const nextActive =
      stateRef.current.activeResumeId === resumeId
        ? remaining[0] ?? null
        : remaining.find((r) => r.id === stateRef.current.activeResumeId) ?? remaining[0] ?? null;

    if (user && nextActive && !nextActive.isActive) {
      try {
        const nextRef = doc(db, 'users', user.uid, 'resumes', sanitizeId(nextActive.id, 'res'));
        const nextSnap = await getDoc(nextRef);
        if (nextSnap.exists()) {
          await updateDoc(nextRef, { isActive: true, updatedAt: serverTimestamp() });
        }
      } catch {
        // Non-fatal
      }
    }

    setState((prev) => ({
      ...prev,
      resumeFileName: nextActive ? nextActive.fileName : null,
      resumeFileMeta: nextActive ? nextActive.fileMeta : '',
      resumeText: nextActive ? nextActive.resumeText : '',
      activeResumeId: nextActive ? nextActive.id : null,
      savedResumes: remaining.map((r) => ({
        ...r,
        isActive: nextActive ? r.id === nextActive.id : false,
      })),
    }));

    if (user) {
      await appendTimelineDoc(
        'Removed Resume Record',
        target ? `Deleted ${target.fileName}.` : 'Removed uploaded resume.'
      );
    }
  };

  const deleteResume = async () => {
    const activeId = stateRef.current.activeResumeId;
    if (activeId) {
      await deleteSavedResume(activeId);
      return;
    }
    setState((prev) => ({
      ...prev,
      resumeFileName: null,
      resumeFileMeta: '',
      resumeText: '',
    }));
    if (!user) return;
    const ref = doc(db, 'users', user.uid, 'resumes', 'primary');
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await deleteDoc(ref);
      }
      await appendTimelineDoc('Removed Uploaded Resume', 'Upload or paste a new resume to re-analyze.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/resumes/primary`);
    }
  };

  const setResumeText = (resumeText: string) => {
    setState((prev) => ({ ...prev, resumeText }));
  };

  const setJobDescription = (jobDescription: string) => {
    setState((prev) => ({ ...prev, jobDescription }));
  };

  const applyAnalysisResult = async (result: AnalysisResult) => {
    const prevScore = readiness.currentScore;
    setState((prev) => ({
      ...prev,
      analysis: result,
      acceptedSuggestion: false,
    }));

    if (user) {
      // Save latest resume text alongside analysis
      const resumeRef = doc(db, 'users', user.uid, 'resumes', 'primary');
      try {
        const resExists = await getDoc(resumeRef);
        const fileName = truncate(stateRef.current.resumeFileName || 'Pasted Resume.txt', 255);
        const fileMeta = truncate(stateRef.current.resumeFileMeta || 'Saved in workspace', 255);
        if (!resExists.exists()) {
          await setDoc(resumeRef, {
            id: 'primary',
            ownerId: user.uid,
            fileName,
            fileMeta,
            resumeText: truncate(stateRef.current.resumeText, 30000),
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(resumeRef, {
            fileName,
            fileMeta,
            resumeText: truncate(stateRef.current.resumeText, 30000),
            isActive: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/resumes/primary`);
      }

      const analysisRef = doc(db, 'users', user.uid, 'analyses', 'current');
      try {
        const exists = await getDoc(analysisRef);
        const payload = {
          targetRole: truncate(stateRef.current.targetRole, 80),
          jobDescription: truncate(stateRef.current.jobDescription, 12000),
          baseScore: Math.max(0, Math.min(100, Math.round(result.currentScore))),
          projectedScore: Math.max(0, Math.min(100, Math.round(result.projectedScore))),
          breakdown: result.breakdown,
          counts: result.counts,
          skills: result.skills,
          reframing: result.reframing,
          fitSummary: result.fitSummary,
          updatedAt: serverTimestamp(),
        };
        if (!exists.exists()) {
          await setDoc(analysisRef, {
            id: 'current',
            ownerId: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(analysisRef, payload);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/analyses/current`);
      }
    }

    const nextComputed = computeReadiness(result, stateRef.current.verifiedSkills);
    await appendReadinessDoc(
      nextComputed.currentScore,
      nextComputed.projectedScore,
      nextComputed.currentScore - prevScore,
      `Semantic analysis completed for ${stateRef.current.targetRole} (${result.counts.matched} matched, ${result.counts.missing} missing).`,
      'Resume Analysis'
    );
    await appendTimelineDoc(
      `Analyzed Resume vs ${stateRef.current.targetRole} Role`,
      `Readiness: ${nextComputed.currentScore}% (Projected: ${nextComputed.projectedScore}%)`
    );
  };

  const saveRoadmap = async (rationale: string, courses: RoadmapCourse[]) => {
    const safeCourses = courses.slice(0, 12);
    if (safeCourses.length === 0) return;
    setState((prev) => ({
      ...prev,
      roadmapRationale: rationale,
      roadmapCourses: safeCourses,
    }));
    if (user) {
      const ref = doc(db, 'users', user.uid, 'roadmaps', 'current');
      try {
        const exists = await getDoc(ref);
        if (!exists.exists()) {
          await setDoc(ref, {
            id: 'current',
            ownerId: user.uid,
            targetRole: truncate(stateRef.current.targetRole, 80),
            rationale: truncate(rationale, 1000),
            courses: safeCourses,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            targetRole: truncate(stateRef.current.targetRole, 80),
            rationale: truncate(rationale, 1000),
            courses: safeCourses,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/roadmaps/current`);
      }
    }
    await appendTimelineDoc(
      `Generated ${stateRef.current.targetRole} Roadmap`,
      `${safeCourses.length} curated free-learning paths saved`
    );
  };

  const toggleCourseCompleted = async (courseId: string) => {
    // IMPORTANT: Completing a course tracks study progress ONLY.
    // It does NOT prove skill mastery or increase the Job Readiness Score.
    const course = stateRef.current.roadmapCourses.find((c) => c.id === courseId);
    const exists = stateRef.current.completedCourseIds.includes(courseId);
    const nextIds = exists
      ? stateRef.current.completedCourseIds.filter((id) => id !== courseId)
      : [...stateRef.current.completedCourseIds, courseId];
    setState((prev) => ({ ...prev, completedCourseIds: nextIds }));

    if (user && course) {
      const safeId = sanitizeId(courseId, 'course');
      const ref = doc(db, 'users', user.uid, 'courseProgress', safeId);
      try {
        const docSnap = await getDoc(ref);
        const nextStatus = exists ? 'in_progress' : 'completed';
        if (!docSnap.exists()) {
          await setDoc(ref, {
            id: safeId,
            ownerId: user.uid,
            courseTitle: truncate(course.title, 200),
            provider: truncate(course.provider, 120),
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            courseTitle: truncate(course.title, 200),
            provider: truncate(course.provider, 120),
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/courseProgress/${safeId}`);
      }
    }

    if (!exists && course) {
      await appendTimelineDoc(
        `Marked Course Completed: ${course.title}`,
        `${course.provider} • Learning progress saved (skill mastery requires verified project)`
      );
    }
  };

  const addGeneratedProject = async (project: MiniProject) => {
    const safeProject: MiniProject = {
      ...project,
      id: sanitizeId(project.id || `proj-${Date.now()}`, 'proj'),
      status: 'Not Submitted',
      submission: null,
      verification: null,
      addedToResume: false,
    };
    setState((prev) => ({
      ...prev,
      projects: [safeProject, ...prev.projects.filter((p) => p.id !== safeProject.id)],
      activeProjectId: safeProject.id,
    }));
    if (user) {
      const ref = doc(db, 'users', user.uid, 'projects', safeProject.id);
      try {
        await setDoc(ref, buildProjectDocPayload(user.uid, safeProject, true));
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/projects/${safeProject.id}`);
      }
    }
    await appendTimelineDoc(
      `Generated Mini-Project: ${safeProject.title}`,
      `${safeProject.difficulty} • ${safeProject.duration} • Target: ${safeProject.skillTag}`
    );
  };

  const setActiveProjectId = (projectId: string) => {
    setState((prev) => ({ ...prev, activeProjectId: projectId }));
  };

  const toggleMilestone = async (projectId: string, milestoneId: string) => {
    const target = stateRef.current.projects.find((p) => p.id === projectId);
    if (!target || target.status === 'Verified') return;
    const nextMilestones = target.milestones.map((m) =>
      m.id === milestoneId ? { ...m, completed: !m.completed } : m
    );
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, milestones: nextMilestones } : p
      ),
    }));
    if (user) {
      const ref = doc(db, 'users', user.uid, 'projects', sanitizeId(projectId, 'proj'));
      try {
        await updateDoc(ref, {
          milestones: nextMilestones.slice(0, 15),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/projects/${projectId}`);
      }
    }
  };

  const saveProjectSubmissionAndVerification = async (
    projectId: string,
    submission: ProjectSubmission,
    status: ProjectStatus,
    verification: ProjectVerification
  ) => {
    const target = stateRef.current.projects.find((p) => p.id === projectId);
    if (!target || target.status === 'Verified') return;
    const safeProjectId = sanitizeId(projectId, 'proj');

    const prevReadiness = readiness.currentScore;
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, submission, status, verification } : p
      ),
    }));

    if (user) {
      const ref = doc(db, 'users', user.uid, 'projects', safeProjectId);
      try {
        await updateDoc(ref, {
          submission,
          status,
          verification,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/projects/${safeProjectId}`);
      }
    }

    if (status === 'Verified') {
      const skillsToVerify =
        verification.demonstratedSkills.length > 0
          ? verification.demonstratedSkills
          : [target.skillTag];
      const existingNames = new Set(
        stateRef.current.verifiedSkills.map((s) => s.skillName.trim().toLowerCase())
      );
      const newlyVerified: VerifiedSkill[] = [];

      for (const rawName of skillsToVerify) {
        const cleanName = truncate(rawName.trim(), 120);
        if (!cleanName || existingNames.has(cleanName.toLowerCase())) continue;
        existingNames.add(cleanName.toLowerCase());
        const skillId = sanitizeId(`${safeProjectId}-${cleanName}`, 'skill');
        const vs: VerifiedSkill = {
          id: skillId,
          skillName: cleanName,
          sourceProjectId: safeProjectId,
          sourceProjectTitle: truncate(target.title, 200),
          evidence: truncate(verification.factualResumeDescription || verification.summary, 1000),
          createdAt: 'Today',
        };
        newlyVerified.push(vs);
        if (user) {
          const vsRef = doc(db, 'users', user.uid, 'verifiedSkills', skillId);
          try {
            await setDoc(vsRef, {
              id: skillId,
              ownerId: user.uid,
              skillName: vs.skillName,
              sourceProjectId: vs.sourceProjectId,
              sourceProjectTitle: vs.sourceProjectTitle,
              evidence: vs.evidence,
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/verifiedSkills/${skillId}`);
          }
        }
      }

      const nextVerifiedList = [...stateRef.current.verifiedSkills, ...newlyVerified];
      setState((prev) => ({
        ...prev,
        verifiedSkills: nextVerifiedList,
      }));

      const nextReadiness = computeReadiness(stateRef.current.analysis, nextVerifiedList);
      const delta = nextReadiness.currentScore - prevReadiness;
      await appendReadinessDoc(
        nextReadiness.currentScore,
        nextReadiness.projectedScore,
        delta,
        newlyVerified.length > 0
          ? `Verified "${target.title}" demonstrating ${newlyVerified.map((s) => s.skillName).join(', ')}.`
          : `Verified "${target.title}" (no additional score added because skills were already counted).`,
        'Project Verification'
      );
      await appendTimelineDoc(
        `Verified Project: ${target.title}`,
        `AI/rubric criteria met${delta > 0 ? ` • Readiness +${delta}%` : ''}`
      );
    } else {
      await appendTimelineDoc(
        `Evaluated Project: ${target.title}`,
        `Status: ${status} — review acceptance criteria feedback`
      );
    }
  };

  const addVerifiedProjectToResume = async (projectId: string, entry: ResumeProjectEntry) => {
    const safeProjectId = sanitizeId(projectId, 'proj');
    const prevDraft = stateRef.current.resumeDraft;
    const filtered = prevDraft.projects.filter((p) => p.sourceProjectId !== safeProjectId && p.id !== entry.id);
    const nextDraft: ResumeDraft = {
      ...prevDraft,
      projects: [{ ...entry, verified: true, sourceProjectId: safeProjectId }, ...filtered],
    };

    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, addedToResume: true } : p)),
      resumeDraft: nextDraft,
    }));

    if (user) {
      const ref = doc(db, 'users', user.uid, 'projects', safeProjectId);
      try {
        await updateDoc(ref, {
          addedToResume: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/projects/${safeProjectId}`);
      }
      await persistResumeVersionDoc('active', 'Active Draft', stateRef.current.targetRole, nextDraft);
    }

    await appendTimelineDoc(
      `Added Verified Project to Resume: ${entry.title}`,
      'Saved in Resume Builder with verified project badge'
    );
  };

  const updateResumeDraft = (patch: Partial<ResumeDraft>) => {
    setState((prev) => ({
      ...prev,
      resumeDraft: {
        ...prev.resumeDraft,
        ...patch,
      },
    }));
  };

  const saveActiveResumeDraft = async (draftOverride?: ResumeDraft) => {
    const draft = draftOverride ?? stateRef.current.resumeDraft;
    if (draftOverride) {
      setState((prev) => ({ ...prev, resumeDraft: draftOverride }));
    }
    await persistResumeVersionDoc('active', 'Active Draft', stateRef.current.targetRole, draft);
    await appendTimelineDoc('Saved Resume Draft', `Updated ${stateRef.current.targetRole} resume version`);
  };

  const saveResumeSnapshot = async (label: string) => {
    const id = `ver-${Date.now()}`;
    const snapshot: ResumeVersionSnapshot = {
      id,
      label: truncate(label || `Snapshot ${new Date().toLocaleDateString()}`, 120),
      targetRole: stateRef.current.targetRole,
      updatedAtLabel: 'Today',
      draft: stateRef.current.resumeDraft,
    };
    setState((prev) => ({
      ...prev,
      resumeVersions: [snapshot, ...prev.resumeVersions],
    }));
    await persistResumeVersionDoc(id, snapshot.label, snapshot.targetRole, snapshot.draft);
    await appendTimelineDoc('Saved Resume Snapshot', snapshot.label);
  };

  const restoreResumeVersion = async (versionId: string) => {
    const match = stateRef.current.resumeVersions.find((v) => v.id === versionId);
    if (!match) return;
    setState((prev) => ({ ...prev, resumeDraft: match.draft }));
    await persistResumeVersionDoc('active', 'Active Draft', stateRef.current.targetRole, match.draft);
    await appendTimelineDoc('Restored Resume Version', match.label);
  };

  const deleteResumeVersion = async (versionId: string) => {
    setState((prev) => ({
      ...prev,
      resumeVersions: prev.resumeVersions.filter((v) => v.id !== versionId),
    }));
    if (!user) return;
    const ref = doc(db, 'users', user.uid, 'resumeVersions', sanitizeId(versionId, 'ver'));
    try {
      await deleteDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/resumeVersions/${versionId}`);
    }
  };

  const acceptReframing = async (improvedBullet: string) => {
    const prevDraft = stateRef.current.resumeDraft;
    const updatedExperiences = prevDraft.experiences.map((exp, idx) =>
      idx === 0
        ? {
            ...exp,
            bullets: [improvedBullet, ...exp.bullets.slice(1)],
          }
        : exp
    );
    const nextDraft: ResumeDraft = {
      ...prevDraft,
      primaryBullet: improvedBullet,
      experiences: updatedExperiences,
    };
    setState((prev) => ({
      ...prev,
      acceptedSuggestion: true,
      analysis: {
        ...prev.analysis,
        reframing: {
          ...prev.analysis.reframing,
          improved: improvedBullet,
        },
      },
      resumeDraft: nextDraft,
    }));
    await persistResumeVersionDoc('active', 'Active Draft', stateRef.current.targetRole, nextDraft);
    await appendTimelineDoc(
      'Applied Authentic Resume Reframing',
      'Updated Experience bullet in Resume Builder draft'
    );
  };

  const rejectReframing = (originalBullet: string) => {
    setState((prev) => ({
      ...prev,
      acceptedSuggestion: false,
      resumeDraft: {
        ...prev.resumeDraft,
        primaryBullet: originalBullet,
      },
    }));
  };

  const appendChatMessage = async (message: ChatMessage) => {
    const safeId = sanitizeId(message.id || `msg-${Date.now()}`, 'msg');
    const safeMsg: ChatMessage = {
      ...message,
      id: safeId,
      text: truncate(message.text, 4000),
      timestamp: truncate(message.timestamp || 'Just now', 40),
      meta: message.meta ? truncate(message.meta, 120) : undefined,
      suggestions: message.suggestions ? message.suggestions.slice(0, 6) : undefined,
    };
    setState((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, safeMsg],
    }));
    if (!user) return;
    const ref = doc(db, 'users', user.uid, 'chatMessages', safeId);
    try {
      const payload: Record<string, unknown> = {
        id: safeId,
        ownerId: user.uid,
        role: safeMsg.role,
        text: safeMsg.text,
        timestampLabel: safeMsg.timestamp,
        createdAt: serverTimestamp(),
      };
      if (safeMsg.meta) payload.meta = safeMsg.meta;
      if (safeMsg.suggestions) payload.suggestions = safeMsg.suggestions;
      await setDoc(ref, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/chatMessages/${safeId}`);
    }
  };

  const clearChatMessages = async () => {
    const existingIds = stateRef.current.chatMessages.map((m) => m.id);
    setState((prev) => ({ ...prev, chatMessages: [] }));
    if (!user) return;
    await Promise.all(
      existingIds.map(async (id) => {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'chatMessages', sanitizeId(id, 'msg')));
        } catch {
          // Ignore missing local-only welcome message doc
        }
      })
    );
  };

  const updatePreferences = async (patch: Partial<UserPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        ...patch,
      },
    }));
    await persistUserPatch(patch);
  };

  const resetWorkspaceData = async () => {
    if (!user) {
      setState(INITIAL_STATE);
      return;
    }
    const uid = user.uid;
    const subs = [
      'resumes',
      'analyses',
      'roadmaps',
      'courseProgress',
      'projects',
      'verifiedSkills',
      'resumeVersions',
      'chatMessages',
      'readinessHistory',
      'timeline',
    ];
    const cloudResumes = stateRef.current.savedResumes.filter((r) => Boolean(r.publicId));
    await Promise.allSettled(cloudResumes.map((r) => deleteResumePdfAsset(r)));
    for (const sub of subs) {
      const q = query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(100));
      const snap = await getDocs(q);
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    }
    const starter = DEFAULT_PROJECTS[0];
    await setDoc(
      doc(db, 'users', uid, 'projects', starter.id),
      buildProjectDocPayload(uid, starter, true)
    );
    await persistUserPatch({
      targetRole: INITIAL_STATE.targetRole,
      experienceLevel: INITIAL_STATE.experienceLevel,
      authenticGuardrails: true,
      weeklyReminders: true,
    });
    setState({
      ...INITIAL_STATE,
      userName: stateRef.current.userName,
      userEmail: stateRef.current.userEmail,
      photoURL: stateRef.current.photoURL,
      onboardingComplete: stateRef.current.onboardingComplete,
      resumeDraft: {
        ...INITIAL_STATE.resumeDraft,
        name: stateRef.current.userName,
        email: stateRef.current.userEmail,
      },
    });
  };

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        user,
        authReady,
        authLoading,
        authError,
        dataLoading,
        syncError,
        clearSyncError: () => setSyncError(null),
        signInWithGoogle,
        signOutUser,
        state,
        readiness,
        effectiveReadiness: readiness.currentScore,
        effectiveBreakdown,
        completeOnboarding,
        setTargetRole,
        setExperienceLevel,
        setResumeFile,
        saveUploadedResumeRecord,
        selectSavedResume,
        deleteSavedResume,
        deleteResume,
        setResumeText,
        setJobDescription,
        applyAnalysisResult,
        saveRoadmap,
        toggleCourseCompleted,
        addGeneratedProject,
        setActiveProjectId,
        toggleMilestone,
        saveProjectSubmissionAndVerification,
        addVerifiedProjectToResume,
        updateResumeDraft,
        saveActiveResumeDraft,
        saveResumeSnapshot,
        restoreResumeVersion,
        deleteResumeVersion,
        acceptReframing,
        rejectReframing,
        appendChatMessage,
        clearChatMessages,
        updatePreferences,
        resetWorkspaceData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
