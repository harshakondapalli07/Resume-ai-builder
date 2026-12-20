import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useApp } from '../context/AppContext';
import { authedFetch } from '../lib/api';
import type { MiniProject, ProjectStatus, ProjectVerification } from '../types';

const MENTOR_ACTIONS = [
  'Ask for hints',
  'Explain errors',
  'Review project',
  'Suggest improvements',
  'Explain acceptance criteria',
  'Recommend resources',
];

const STATUS_BADGE_MAP: Record<ProjectStatus, string> = {
  'Not Submitted': 'bg-surface-subtle text-on-surface-subtle',
  Submitted: 'bg-secondary-soft text-on-secondary-soft',
  'Under Review': 'bg-primary-soft text-on-primary-soft',
  'Needs Improvement': 'bg-warning-soft text-on-warning-soft',
  Verified: 'bg-success-soft text-on-success-soft',
};

export function MiniProjectBuilder() {
  const {
    navigate,
    state,
    addGeneratedProject,
    setActiveProjectId,
    toggleMilestone,
    saveProjectSubmissionAndVerification,
    addVerifiedProjectToResume,
  } = useApp();

  const project =
    state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0];

  // Generate project modal/controls
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Mentor states
  const [selectedAction, setSelectedAction] = useState<string | null>(null);
  const [mentorOutput, setMentorOutput] = useState(
    'Click any mentor action above to get targeted guidance for your current milestone.'
  );
  const [mentorQuestion, setMentorQuestion] = useState('');
  const [mentorLoading, setMentorLoading] = useState(false);
  const [mentorError, setMentorError] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  // Submission states
  const [repoUrl, setRepoUrl] = useState(project?.submission?.repoUrl ?? '');
  const [description, setDescription] = useState(project?.submission?.description ?? '');
  const [codeSnippet, setCodeSnippet] = useState(project?.submission?.codeSnippet ?? '');
  const [reportText, setReportText] = useState(project?.submission?.reportText ?? '');
  const [evidenceFiles, setEvidenceFiles] = useState<string[]>(
    project?.submission?.evidenceFiles ?? []
  );
  const [evaluating, setEvaluating] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Verified Project -> Resume integration states
  const [reviewingForResume, setReviewingForResume] = useState(false);
  const [editableResumeDesc, setEditableResumeDesc] = useState('');
  const [editableResumeTitle, setEditableResumeTitle] = useState('');
  const [resumeSuccess, setResumeSuccess] = useState(false);
  const [addingToResume, setAddingToResume] = useState(false);

  useEffect(() => {
    setRepoUrl(project?.submission?.repoUrl ?? '');
    setDescription(project?.submission?.description ?? '');
    setCodeSnippet(project?.submission?.codeSnippet ?? '');
    setReportText(project?.submission?.reportText ?? '');
    setEvidenceFiles(project?.submission?.evidenceFiles ?? []);
    setEditableResumeTitle(project?.title ?? '');
    setEditableResumeDesc(project?.verification?.factualResumeDescription ?? '');
    setReviewingForResume(false);
    setResumeSuccess(false);
    setSubmitError(null);
  }, [project?.id, project?.submission, project?.verification?.factualResumeDescription, project?.title]);

  if (!project) {
    return null;
  }

  const completedCount = project.milestones.filter((m) => m.completed).length;
  const pct =
    project.milestones.length > 0
      ? Math.round((completedCount / project.milestones.length) * 100)
      : 0;

  const handleGenerateProject = async () => {
    setGenerating(true);
    setGenError(null);
    try {
      const topGap =
        state.analysis.skills.missing[0]?.name ||
        state.analysis.skills.weak[0]?.name ||
        state.targetRole;
      const generated = await authedFetch<{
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
        milestones: string[];
        acceptanceCriteria: string[];
        deliverables: string[];
        sampleSnippet: string;
      }>('/api/projects/generate', {
        targetRole: state.targetRole,
        skillGap: topGap,
        experienceLevel: state.experienceLevel,
      });

      const newProj: MiniProject = {
        id: `proj-${Date.now()}`,
        title: generated.title,
        objective: generated.objective,
        difficulty: generated.difficulty,
        duration: generated.duration,
        skillTag: generated.skillTag,
        requiredTools: generated.requiredTools,
        skillsDemonstrated: generated.skillsDemonstrated,
        architecture: generated.architecture,
        workflowSteps: generated.workflowSteps,
        instructions: generated.instructions,
        learningObjectives: generated.learningObjectives,
        milestones: (generated.milestones || []).map((text, idx) => ({
          id: `m-${idx + 1}`,
          text,
          completed: false,
        })),
        acceptanceCriteria: generated.acceptanceCriteria,
        deliverables: generated.deliverables,
        sampleSnippet: generated.sampleSnippet,
        status: 'Not Submitted',
        submission: null,
        verification: null,
        addedToResume: false,
      };
      await addGeneratedProject(newProj);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate project.');
    } finally {
      setGenerating(false);
    }
  };

  const askMentor = async (action: string, customQuestion?: string) => {
    setSelectedAction(action);
    setMentorLoading(true);
    setMentorError(null);
    try {
      const data = await authedFetch<{ reply: string }>('/api/mentor', {
        action,
        question: customQuestion,
        projectTitle: project.title,
        objective: project.objective,
        acceptanceCriteria: project.acceptanceCriteria,
        milestonesDone: completedCount,
        totalMilestones: project.milestones.length,
      });
      setMentorOutput(data.reply);
    } catch (err) {
      setMentorError(err instanceof Error ? err.message : 'Mentor request failed.');
    } finally {
      setMentorLoading(false);
    }
  };

  const handleCustomQuestion = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = mentorQuestion.trim();
    if (!trimmed) return;
    setMentorQuestion('');
    void askMentor('Custom question', trimmed);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(project.sampleSnippet);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      setCopiedSql(false);
    }
  };

  const handleEvidenceFileAdd = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const names = files.map((f) => `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`);
    setEvidenceFiles((prev) => Array.from(new Set([...prev, ...names])).slice(0, 10));
    e.target.value = '';
  };

  const handleSubmitAndEvaluate = async () => {
    if (project.status === 'Verified') return;
    const cleanUrl = repoUrl.trim();
    if (cleanUrl && !/^https?:\/\/.+/i.test(cleanUrl)) {
      setSubmitError('Please enter a valid URL starting with http:// or https://, or leave it blank.');
      return;
    }
    if (!cleanUrl && !description.trim() && !codeSnippet.trim() && !reportText.trim()) {
      setSubmitError('Please provide at least a description, code/query snippet, report, or repository URL before submitting.');
      return;
    }
    setSubmitError(null);
    setEvaluating(true);
    try {
      const submissionPayload = {
        repoUrl: cleanUrl,
        description: description.trim(),
        codeSnippet: codeSnippet.trim(),
        reportText: reportText.trim(),
        evidenceFiles,
        submittedAt: new Date().toISOString(),
      };
      const evalResult = await authedFetch<{
        status: 'Needs Improvement' | 'Verified';
        summary: string;
        criteriaResults: { criterion: string; met: boolean; feedback: string }[];
        demonstratedSkills: string[];
        factualResumeDescription: string;
        technologiesUsed: string[];
        achievements: string[];
      }>('/api/projects/evaluate', {
        project: {
          title: project.title,
          skillsDemonstrated: project.skillsDemonstrated,
          acceptanceCriteria: project.acceptanceCriteria,
        },
        submission: submissionPayload,
        milestonesCompleted: completedCount,
        totalMilestones: project.milestones.length,
      });

      const verification: ProjectVerification = {
        ...evalResult,
        evaluatedAt: new Date().toISOString(),
      };
      await saveProjectSubmissionAndVerification(
        project.id,
        submissionPayload,
        evalResult.status,
        verification
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to evaluate submission right now.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleApproveAddToResume = async () => {
    if (!project.verification) return;
    setAddingToResume(true);
    try {
      await addVerifiedProjectToResume(project.id, {
        id: `verified-${project.id}`,
        title: editableResumeTitle.trim() || project.title,
        description: editableResumeDesc.trim() || project.verification.factualResumeDescription,
        technologies: project.verification.technologiesUsed,
        verified: true,
        sourceProjectId: project.id,
        verifiedSkills: project.verification.demonstratedSkills,
        achievements: project.verification.achievements,
      });
      setReviewingForResume(false);
      setResumeSuccess(true);
    } finally {
      setAddingToResume(false);
    }
  };

  const isLockedVerified = project.status === 'Verified';

  return (
    <WorkspaceShell activeNav="projects">
      <main className="max-w-7xl w-full mx-auto px-lg lg:px-2xl py-2xl flex flex-col gap-2xl">
        {/* Project Switcher & Generator Bar */}
        <div className="flex flex-wrap items-center justify-between gap-md">
          <div className="flex flex-wrap items-center gap-sm">
            {state.projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActiveProjectId(p.id)}
                className={`px-md py-xs rounded-full text-label-md cursor-pointer transition-colors ${
                  p.id === project.id
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-card border border-outline text-on-surface-secondary hover:bg-surface-subtle'
                }`}
              >
                {p.title.length > 36 ? `${p.title.slice(0, 36)}…` : p.title}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerateProject()}
            className="inline-flex items-center gap-xs px-lg py-sm rounded-md bg-primary-soft text-on-primary-soft hover:bg-surface-subtle text-label-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
              auto_awesome
            </span>
            <span>{generating ? 'Generating Project...' : 'Generate Project for My Gaps'}</span>
          </button>
        </div>

        {genError && (
          <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm">
            {genError}
          </div>
        )}

        {/* Project Header */}
        <section className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
          <div className="flex flex-wrap items-center gap-sm">
            <span className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-sm">
              SKILL: {project.skillTag}
            </span>
            <span className="px-md py-xs rounded-full bg-secondary-soft text-on-secondary-soft text-label-sm">
              {project.difficulty}
            </span>
            <span className="px-md py-xs rounded-full bg-surface-subtle text-on-surface-subtle text-label-sm tabular-nums">
              {project.duration}
            </span>
            <span className={`px-md py-xs rounded-full text-label-sm ${STATUS_BADGE_MAP[project.status]}`}>
              Status: {project.status}
            </span>
          </div>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-md">
            <div>
              <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface">
                {project.title}
              </h1>
              <p className="font-body text-body-md text-on-surface-secondary mt-xs">
                Tools required: {project.requiredTools.join(', ')}
              </p>
            </div>
            <div className="p-md rounded-md bg-surface border border-outline min-w-[200px] shrink-0">
              <div className="flex justify-between text-label-md mb-xs">
                <span className="text-on-surface">Milestone Progress</span>
                <span className="text-primary tabular-nums">{pct}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Verified Project-to-Resume Integration Banner */}
        {isLockedVerified && project.verification && (
          <section className="bg-success-soft/60 border border-success/40 rounded-lg p-xl shadow-sm flex flex-col gap-md">
            <div className="flex flex-wrap items-start justify-between gap-md">
              <div>
                <span className="inline-flex items-center gap-xs text-label-sm text-on-success-soft font-semibold uppercase tracking-wide">
                  <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                    verified
                  </span>
                  Project Verified — Ready for Your Resume
                </span>
                <h2 className="font-headline text-headline-md text-on-surface mt-xs">
                  {project.title}
                </h2>
                <p className="text-body-sm text-on-surface-secondary mt-xs">
                  {project.verification.factualResumeDescription}
                </p>
              </div>
              {!project.addedToResume && !reviewingForResume && (
                <button
                  type="button"
                  onClick={() => setReviewingForResume(true)}
                  className="px-xl py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer shrink-0"
                >
                  Add to My Resume
                </button>
              )}
              {project.addedToResume && (
                <button
                  type="button"
                  onClick={() => navigate('resume-builder')}
                  className="px-lg py-sm rounded-md bg-surface-card border border-outline text-on-surface hover:bg-surface-subtle text-label-md cursor-pointer shrink-0"
                >
                  View in Resume Builder
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-md text-body-sm">
              <div className="p-md rounded-md bg-surface-card border border-outline">
                <span className="font-semibold text-on-surface block mb-xs">Technologies Used</span>
                <span className="text-on-surface-secondary">
                  {project.verification.technologiesUsed.join(', ') || 'None specified'}
                </span>
              </div>
              <div className="p-md rounded-md bg-surface-card border border-outline">
                <span className="font-semibold text-on-surface block mb-xs">Verified Skills</span>
                <span className="text-on-surface-secondary">
                  {project.verification.demonstratedSkills.join(', ') || project.skillTag}
                </span>
              </div>
              <div className="p-md rounded-md bg-surface-card border border-outline">
                <span className="font-semibold text-on-surface block mb-xs">Factual Achievements</span>
                <span className="text-on-surface-secondary">
                  {project.verification.achievements.join(' • ') || 'Completed against acceptance criteria'}
                </span>
              </div>
            </div>

            {reviewingForResume && (
              <div className="p-lg rounded-md bg-surface-card border border-primary flex flex-col gap-md">
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Review &amp; Approve Resume Entry
                </h3>
                <p className="text-body-sm text-on-surface-secondary">
                  Edit the factual title and description before appending this verified project to
                  your Resume Builder. Nothing is added without your approval.
                </p>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-sm text-on-surface">Project Title</span>
                  <input
                    type="text"
                    value={editableResumeTitle}
                    onChange={(e) => setEditableResumeTitle(e.target.value)}
                    className="rounded-md border border-outline bg-surface px-md py-sm text-body-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-sm text-on-surface">Factual Resume Description</span>
                  <textarea
                    rows={3}
                    value={editableResumeDesc}
                    onChange={(e) => setEditableResumeDesc(e.target.value)}
                    className="rounded-md border border-outline bg-surface p-sm text-body-sm text-on-surface"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-sm">
                  <button
                    type="button"
                    disabled={addingToResume}
                    onClick={() => void handleApproveAddToResume()}
                    className="px-lg py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-md cursor-pointer disabled:opacity-60"
                  >
                    {addingToResume ? 'Adding...' : 'Approve & Add to Resume'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewingForResume(false)}
                    className="px-lg py-sm rounded-md border border-outline text-label-md text-on-surface hover:bg-surface-subtle cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {(resumeSuccess || project.addedToResume) && (
              <div className="p-md rounded-md bg-surface-card border border-success/40 text-on-success-soft text-body-sm font-medium flex items-center gap-sm">
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  check_circle
                </span>
                <span>Verified project successfully added to your resume.</span>
              </div>
            )}
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
          {/* Left: Full Spec, Workflow, Milestones, Submission & Evaluation */}
          <section className="lg:col-span-7 flex flex-col gap-xl">
            <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
              <div className="flex items-center justify-between gap-sm">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Objective, Architecture &amp; Starter Snippet
                </h2>
                <button
                  type="button"
                  onClick={() => void handleCopySql()}
                  className="text-label-md text-primary hover:underline cursor-pointer whitespace-nowrap"
                >
                  {copiedSql ? 'Copied' : 'Copy Snippet'}
                </button>
              </div>
              <p className="text-body-md text-on-surface-secondary">{project.objective}</p>
              <div className="flex flex-wrap gap-xs">
                {project.skillsDemonstrated.map((skill) => (
                  <span
                    key={skill}
                    className="px-sm py-xs rounded-full bg-surface-subtle text-on-surface-secondary text-label-sm"
                  >
                    {skill}
                  </span>
                ))}
              </div>
              {project.architecture && (
                <div className="p-md rounded-md bg-surface border border-outline text-body-sm text-on-surface-secondary">
                  <strong className="text-on-surface block mb-xs">Architecture:</strong>
                  {project.architecture}
                </div>
              )}
              {project.workflowSteps.length > 0 && (
                <div>
                  <h3 className="text-label-md text-on-surface mb-xs">Workflow Steps</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
                    {project.workflowSteps.map((step) => (
                      <div
                        key={step}
                        className="p-sm rounded bg-primary-soft/50 text-on-primary-soft text-body-sm"
                      >
                        {step}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="p-md rounded-md bg-surface border border-outline font-mono text-mono-sm text-on-surface overflow-x-auto">
                {project.sampleSnippet}
              </div>
            </article>

            <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
              <h2 className="font-headline text-headline-md text-on-surface">
                Learning Objectives, Instructions &amp; Deliverables
              </h2>
              <div className="flex flex-col gap-md text-body-sm text-on-surface-secondary">
                <div>
                  <strong className="text-on-surface block mb-xs">Learning Objectives</strong>
                  <ul className="list-disc pl-lg flex flex-col gap-xs">
                    {project.learningObjectives.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <strong className="text-on-surface block mb-xs">Step-by-Step Instructions</strong>
                  <ol className="list-decimal pl-lg flex flex-col gap-xs">
                    {project.instructions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-md pt-xs border-t border-outline">
                  <div>
                    <strong className="text-on-surface block mb-xs">Acceptance Criteria</strong>
                    <ul className="list-disc pl-lg flex flex-col gap-xs">
                      {project.acceptanceCriteria.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <strong className="text-on-surface block mb-xs">Expected Deliverables</strong>
                    <ul className="list-disc pl-lg flex flex-col gap-xs">
                      {project.deliverables.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </article>

            <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
              <h2 className="font-headline text-headline-md text-on-surface">Project Milestones</h2>
              <p className="text-body-sm text-on-surface-secondary">
                Checking off milestones tracks progress only. Skill verification requires submitting
                concrete evidence below against the acceptance criteria.
              </p>
              <div className="flex flex-col gap-sm">
                {project.milestones.map((milestone) => (
                  <label
                    key={milestone.id}
                    className={`p-md rounded-md bg-surface border border-outline flex items-center gap-md transition-colors ${
                      isLockedVerified ? 'opacity-80 cursor-default' : 'cursor-pointer hover:border-outline-strong'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={milestone.completed}
                      disabled={isLockedVerified}
                      onChange={() => void toggleMilestone(project.id, milestone.id)}
                      className="rounded text-primary focus:ring-primary"
                    />
                    <span
                      className={`text-body-md ${
                        milestone.completed ? 'text-on-surface' : 'text-on-surface-secondary'
                      }`}
                    >
                      {milestone.text}
                    </span>
                  </label>
                ))}
              </div>
            </article>

            <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <h2 className="font-headline text-headline-md text-on-surface">Submission &amp; Evaluation</h2>
                <span className={`px-sm py-xs rounded-full text-label-sm ${STATUS_BADGE_MAP[project.status]}`}>
                  {project.status}
                </span>
              </div>

              <label className="flex flex-col gap-xs">
                <span className="text-label-sm text-on-surface">GitHub / Demo URL (optional)</span>
                <input
                  type="url"
                  disabled={isLockedVerified}
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/your-username/sql-sales-analysis"
                  className="w-full rounded-md border border-outline bg-surface text-on-surface text-body-sm px-md py-sm focus:border-primary focus:outline-none disabled:opacity-70"
                />
              </label>

              <label className="flex flex-col gap-xs">
                <span className="text-label-sm text-on-surface">Project Description</span>
                <textarea
                  rows={2}
                  disabled={isLockedVerified}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the dataset, approach, and tools you actually used..."
                  className="w-full rounded-md border border-outline bg-surface text-on-surface text-body-sm p-sm focus:border-primary focus:outline-none disabled:opacity-70"
                />
              </label>

              <label className="flex flex-col gap-xs">
                <span className="text-label-sm text-on-surface">Source Code / Query Snippet</span>
                <textarea
                  rows={4}
                  disabled={isLockedVerified}
                  value={codeSnippet}
                  onChange={(e) => setCodeSnippet(e.target.value)}
                  placeholder="Paste your SQL queries, Python script, or code snippet..."
                  className="w-full rounded-md border border-outline bg-surface font-mono text-mono-sm text-on-surface p-sm focus:border-primary focus:outline-none disabled:opacity-70"
                />
              </label>

              <label className="flex flex-col gap-xs">
                <span className="text-label-sm text-on-surface">Final Report / Findings</span>
                <textarea
                  rows={3}
                  disabled={isLockedVerified}
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  placeholder="Share 2–3 concrete business insights from your output..."
                  className="w-full rounded-md border border-outline bg-surface text-on-surface text-body-sm p-sm focus:border-primary focus:outline-none disabled:opacity-70"
                />
              </label>

              {!isLockedVerified && (
                <div className="flex flex-col gap-xs">
                  <span className="text-label-sm text-on-surface">Attach Evidence Files (metadata reference)</span>
                  <input
                    type="file"
                    multiple
                    onChange={handleEvidenceFileAdd}
                    className="text-body-sm text-on-surface-secondary"
                  />
                </div>
              )}

              {evidenceFiles.length > 0 && (
                <div className="flex flex-wrap gap-xs">
                  {evidenceFiles.map((fileName) => (
                    <span
                      key={fileName}
                      className="px-sm py-xs rounded bg-surface-subtle text-on-surface-secondary text-label-sm"
                    >
                      {fileName}
                    </span>
                  ))}
                </div>
              )}

              {submitError && (
                <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm">
                  {submitError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-md pt-xs">
                <span className="text-body-sm text-on-surface-secondary">
                  {isLockedVerified
                    ? 'Evaluation locked as Verified. Add it to your resume above.'
                    : 'AI rubric check evaluates submitted evidence—not an independent certification.'}
                </span>
                {!isLockedVerified && (
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={() => void handleSubmitAndEvaluate()}
                    className="px-xl py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {evaluating ? 'Evaluating Evidence...' : 'Submit & Evaluate'}
                  </button>
                )}
              </div>

              {project.verification && (
                <div className="mt-sm pt-md border-t border-outline flex flex-col gap-sm">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Evaluation Breakdown ({project.verification.status})
                  </h3>
                  <p className="text-body-sm text-on-surface-secondary">
                    {project.verification.summary}
                  </p>
                  <div className="flex flex-col gap-xs">
                    {project.verification.criteriaResults.map((cr) => (
                      <div
                        key={cr.criterion}
                        className={`p-sm rounded-md border text-body-sm ${
                          cr.met
                            ? 'bg-success-soft/40 border-success/30 text-on-surface'
                            : 'bg-warning-soft/40 border-warning/30 text-on-surface'
                        }`}
                      >
                        <strong className="block">
                          {cr.met ? '✓ Met:' : '• Needs work:'} {cr.criterion}
                        </strong>
                        <span className="text-on-surface-secondary">{cr.feedback}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          </section>

          {/* Right: AI Project Mentor */}
          <aside className="lg:col-span-5 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg sticky top-24">
            <div className="flex items-center gap-sm">
              <span className="w-9 h-9 rounded-md bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  smart_toy
                </span>
              </span>
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">AI Project Mentor</h2>
                <p className="text-body-sm text-on-surface-secondary">
                  Contextual guidance without giving away full solutions.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-sm">
              {MENTOR_ACTIONS.map((action) => (
                <button
                  key={action}
                  type="button"
                  disabled={mentorLoading}
                  onClick={() => void askMentor(action)}
                  className={`px-md py-sm rounded-md text-label-md cursor-pointer transition-colors disabled:opacity-60 text-center ${
                    selectedAction === action
                      ? 'bg-primary-soft text-on-primary-soft'
                      : 'bg-surface-subtle text-on-surface hover:bg-surface'
                  }`}
                >
                  {action}
                </button>
              ))}
            </div>

            <div className="p-lg rounded-md bg-surface border border-outline text-body-sm text-on-surface min-h-[100px]">
              {mentorLoading ? 'Thinking through your milestone...' : mentorOutput}
            </div>

            {mentorError && (
              <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm">
                {mentorError}
              </div>
            )}

            <form onSubmit={handleCustomQuestion} className="flex items-center gap-sm">
              <input
                type="text"
                value={mentorQuestion}
                onChange={(e) => setMentorQuestion(e.target.value)}
                placeholder="Ask a question about this project..."
                className="min-w-0 flex-1 rounded-md border border-outline bg-surface text-on-surface text-body-sm px-md py-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-soft"
              />
              <button
                type="submit"
                disabled={mentorLoading}
                className="px-md py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-md cursor-pointer disabled:opacity-60"
              >
                Ask
              </button>
            </form>
          </aside>
        </div>
      </main>
    </WorkspaceShell>
  );
}
