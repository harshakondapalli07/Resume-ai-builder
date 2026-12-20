import { useState } from 'react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useApp } from '../context/AppContext';
import { authedFetch } from '../lib/api';
import type { RoadmapCourse } from '../types';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All Courses' },
  { id: 'certificate', label: 'Free Certificates' },
  { id: 'under10', label: 'Under 10 Hours' },
  { id: 'beginner', label: 'Beginner Friendly' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

export function LearningRoadmap() {
  const { navigate, state, effectiveReadiness, saveRoadmap, toggleCourseCompleted } = useApp();
  const [filter, setFilter] = useState('all');
  const [toastCourse, setToastCourse] = useState<string | null>(null);
  const [activeCourseModal, setActiveCourseModal] = useState<RoadmapCourse | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const courses = state.roadmapCourses;
  const filteredCourses = courses.filter(
    (course) => filter === 'all' || course.tags.includes(filter)
  );

  const totalHours = courses.reduce((sum, c) => sum + c.hours, 0);
  const verifiedCerts = courses.filter((c) => c.tags.includes('certificate')).length;
  const totalMiniProjects = courses.filter((c) => Boolean(c.miniProject)).length;

  const handleToggleComplete = async (course: RoadmapCourse) => {
    const wasCompleted = state.completedCourseIds.includes(course.id);
    await toggleCourseCompleted(course.id);
    if (!wasCompleted) {
      setToastCourse(course.title);
    } else {
      setToastCourse(null);
    }
  };

  const handleGenerateRoadmap = async () => {
    setGenerating(true);
    setGenError(null);
    try {
      const data = await authedFetch<{ rationale: string; courses: RoadmapCourse[] }>(
        '/api/roadmap',
        {
          targetRole: state.targetRole,
          experienceLevel: state.experienceLevel,
          missingSkills: state.analysis.skills.missing.map((s) => s.name),
          weakSkills: state.analysis.skills.weak.map((s) => s.name),
          jobDescription: state.jobDescription,
        }
      );
      if (Array.isArray(data.courses) && data.courses.length > 0) {
        await saveRoadmap(data.rationale, data.courses);
        setFilter('all');
      } else {
        throw new Error('No roadmap courses returned.');
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate roadmap right now.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <WorkspaceShell activeNav="roadmap">
      <main className="max-w-7xl w-full mx-auto px-lg lg:px-2xl py-2xl flex flex-col gap-2xl">
        {/* Header & Readiness Progress */}
        <section className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-md">
            <div>
              <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface">
                Your Personalized Career Growth Roadmap.
              </h1>
              <p className="font-body text-body-md text-on-surface-secondary">
                Free curated courses from verified providers paired with mini-projects to prove your
                skills.
              </p>
            </div>
            <div className="flex items-center gap-md shrink-0 flex-wrap">
              <div className="px-md py-sm rounded-md bg-surface border border-outline text-center">
                <span className="block text-label-sm text-on-surface-secondary">Current</span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {effectiveReadiness}%
                </span>
              </div>
              <span className="material-symbols-outlined text-primary" aria-hidden="true">
                arrow_forward
              </span>
              <div className="px-md py-sm rounded-md bg-primary-soft text-center">
                <span className="block text-label-sm text-on-primary-soft">Projected</span>
                <span className="font-headline text-headline-md text-on-primary-soft tabular-nums">
                  {state.analysis.projectedScore}%
                </span>
              </div>
            </div>
          </div>

          <div className="w-full h-3 rounded-full bg-surface-subtle overflow-hidden relative">
            <div
              className="h-full bg-primary-soft rounded-full"
              style={{ width: `${state.analysis.projectedScore}%` }}
            />
            <div
              className="h-full bg-primary rounded-full absolute top-0 left-0 transition-all duration-500"
              style={{ width: `${effectiveReadiness}%` }}
            />
          </div>

          {/* Filter Options & AI Generate Action */}
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div className="flex flex-wrap items-center gap-sm" role="group" aria-label="Filter courses">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`px-md py-xs rounded-full text-label-md cursor-pointer transition-colors whitespace-nowrap ${
                    filter === opt.id
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-subtle text-on-surface-subtle hover:bg-surface'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerateRoadmap()}
              className="inline-flex items-center gap-xs px-lg py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                auto_awesome
              </span>
              <span>{generating ? 'Generating...' : 'Generate Personalized Roadmap'}</span>
            </button>
          </div>

          {genError && (
            <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm">
              {genError}
            </div>
          )}
        </section>

        {/* Progress Toast */}
        {toastCourse && (
          <div className="p-md rounded-lg bg-success-soft border border-outline text-on-success-soft text-body-sm flex items-center justify-between gap-md flex-wrap">
            <div className="flex items-center gap-sm">
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                check_circle
              </span>
              <span>
                <strong>{toastCourse}</strong> marked completed for learning tracking. Complete and
                verify a mini-project to prove skill mastery and update your readiness score.
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('projects')}
              className="font-semibold underline shrink-0 cursor-pointer"
            >
              Open Project Builder
            </button>
          </div>
        )}

        {/* Two-Column Layout: Vertical Roadmap + Summary Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2xl items-start">
          {/* Vertical Connected Roadmap */}
          <section className="lg:col-span-8 flex flex-col gap-xl">
            {filteredCourses.length === 0 ? (
              <div className="bg-surface-card border border-outline rounded-lg p-2xl text-center flex flex-col items-center gap-md">
                <p className="font-headline text-headline-md text-on-surface">
                  No courses match this filter
                </p>
                <p className="text-body-sm text-on-surface-secondary">
                  Try switching back to All Courses to view your complete {state.targetRole} path.
                </p>
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="px-lg py-sm rounded-md bg-primary text-on-primary text-label-md cursor-pointer"
                >
                  Show All Courses
                </button>
              </div>
            ) : (
              filteredCourses.map((course) => {
                const isCompleted = state.completedCourseIds.includes(course.id);
                return (
                  <article
                    key={course.id}
                    className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-sm">
                      <div className="flex flex-wrap items-center gap-sm">
                        <span className="font-mono text-mono-sm px-sm py-xs rounded bg-primary-soft text-on-primary-soft">
                          {course.stepLabel}
                        </span>
                        <span className="px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm">
                          {course.isFreeLearning === false ? 'Check Cost' : 'Free Learning'}
                        </span>
                        <span
                          className={`px-sm py-xs rounded-full text-label-sm ${
                            course.level === 'Beginner'
                              ? 'bg-secondary-soft text-on-secondary-soft'
                              : 'bg-warning-soft text-on-warning-soft'
                          }`}
                        >
                          {course.level}
                        </span>
                      </div>
                      <span className="text-label-md text-on-surface-secondary tabular-nums">
                        {course.hours} hours • +{course.impactPct}% potential (via project)
                      </span>
                    </div>

                    <div>
                      <h2 className="font-headline text-headline-md text-on-surface mb-xs">
                        {course.title}
                      </h2>
                      <p className="font-body text-body-sm text-on-surface-secondary mb-xs">
                        Provider: <strong>{course.provider}</strong> • Certificate:{' '}
                        <strong>{course.certificate}</strong>
                      </p>
                      {course.relatedSkill && (
                        <p className="font-body text-body-sm text-primary mb-sm">
                          Target Skill: <strong>{course.relatedSkill}</strong>
                        </p>
                      )}
                      <p className="font-body text-body-md text-on-surface-secondary">
                        {course.description}
                      </p>
                    </div>

                    {course.miniProject && (
                      <div className="p-md rounded-md bg-surface border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-md">
                        <div>
                          <span className="font-body text-label-sm text-primary">
                            {course.miniProject.label}
                          </span>
                          <p className="font-body text-label-lg text-on-surface">
                            {course.miniProject.title}
                          </p>
                          <p className="font-body text-body-sm text-on-surface-secondary">
                            {course.miniProject.outcome}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('projects')}
                          className="px-md py-xs rounded-md bg-primary-soft text-on-primary-soft hover:bg-surface-subtle text-label-md shrink-0 text-center cursor-pointer whitespace-nowrap"
                        >
                          Open Project
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-md pt-sm border-t border-outline">
                      <button
                        type="button"
                        onClick={() => navigate('projects')}
                        className="px-lg py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer"
                      >
                        Start Learning
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveCourseModal(course)}
                        className="px-lg py-sm rounded-md bg-surface-card border border-outline text-on-surface hover:bg-surface-subtle text-label-lg cursor-pointer"
                      >
                        View Course
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleComplete(course)}
                        className={`px-lg py-sm rounded-md text-label-lg cursor-pointer transition-colors ${
                          isCompleted
                            ? 'bg-success-soft text-on-success-soft'
                            : 'bg-surface-card border border-outline text-on-success-soft hover:bg-success-soft'
                        }`}
                      >
                        {isCompleted ? 'Completed ✓' : 'Mark Completed'}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </section>

          {/* Right-Side Summary Panel */}
          <aside className="lg:col-span-4 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg sticky top-24">
            <h2 className="font-headline text-headline-md text-on-surface">Roadmap Summary</h2>

            <div className="grid grid-cols-2 gap-md">
              <div className="p-md rounded-md bg-surface border border-outline">
                <span className="block text-label-sm text-on-surface-secondary">Total Hours</span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {totalHours} hrs
                </span>
              </div>
              <div className="p-md rounded-md bg-surface border border-outline">
                <span className="block text-label-sm text-on-surface-secondary">Completed</span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {state.completedCourseIds.length}/{courses.length}
                </span>
              </div>
              <div className="p-md rounded-md bg-surface border border-outline">
                <span className="block text-label-sm text-on-surface-secondary">
                  Free Certificates
                </span>
                <span className="font-headline text-headline-md text-on-success-soft tabular-nums">
                  {verifiedCerts} Verified
                </span>
              </div>
              <div className="p-md rounded-md bg-surface border border-outline">
                <span className="block text-label-sm text-on-surface-secondary">Mini-Projects</span>
                <span className="font-headline text-headline-md text-primary tabular-nums">
                  {totalMiniProjects}
                </span>
              </div>
            </div>

            <div className="p-lg rounded-md bg-primary-soft flex flex-col gap-xs">
              <span className="font-body text-label-md text-on-primary-soft">
                Why this learning order?
              </span>
              <p className="font-body text-body-sm text-on-primary-soft">
                {state.roadmapRationale}
              </p>
            </div>

            <p className="text-body-sm text-on-surface-secondary border-t border-outline pt-md">
              Note: Marking a course completed tracks your study progress only. Verified skill
              mastery and readiness score increases come from evaluated mini-project evidence.
            </p>

            <button
              type="button"
              onClick={() => navigate('copilot')}
              className="w-full inline-flex items-center justify-center gap-sm px-lg py-md rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer"
            >
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                auto_awesome
              </span>
              <span>Ask AI Copilot About My Roadmap</span>
            </button>
          </aside>
        </div>
      </main>

      {/* Course Details Modal */}
      {activeCourseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-lg">
          <div
            className="fixed inset-0 bg-on-surface/40"
            onClick={() => setActiveCourseModal(null)}
            aria-hidden="true"
          />
          <div className="relative bg-surface-card border border-outline rounded-xl p-2xl max-w-lg w-full shadow-2xl flex flex-col gap-lg">
            <div className="flex items-start justify-between gap-md">
              <div>
                <span className="font-mono text-mono-sm text-primary">
                  {activeCourseModal.stepLabel}
                </span>
                <h3 className="font-headline text-headline-lg text-on-surface mt-xs">
                  {activeCourseModal.title}
                </h3>
                <p className="text-body-sm text-on-surface-secondary">
                  {activeCourseModal.provider} • {activeCourseModal.hours} hours •{' '}
                  {activeCourseModal.certificate}
                </p>
                {activeCourseModal.relatedSkill && (
                  <p className="text-label-sm text-primary mt-xs">
                    Closes gap: {activeCourseModal.relatedSkill}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setActiveCourseModal(null)}
                className="w-9 h-9 rounded-md border border-outline flex items-center justify-center text-on-surface-secondary hover:bg-surface-subtle cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <p className="text-body-md text-on-surface-secondary">
              {activeCourseModal.description}
            </p>

            <div>
              <h4 className="font-headline text-label-lg text-on-surface mb-sm">
                What You Will Learn
              </h4>
              <ul className="list-disc pl-lg flex flex-col gap-xs text-body-sm text-on-surface-secondary">
                {activeCourseModal.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-sm pt-md border-t border-outline">
              <button
                type="button"
                onClick={() => setActiveCourseModal(null)}
                className="px-lg py-sm rounded-md border border-outline text-label-md text-on-surface hover:bg-surface-subtle cursor-pointer"
              >
                Close
              </button>
              <a
                href={activeCourseModal.courseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-lg py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-md"
              >
                Open Provider Page
              </a>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
