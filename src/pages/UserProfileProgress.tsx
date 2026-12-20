import { useState } from 'react';
import { UserAvatar } from '../components/UserAvatar';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useApp } from '../context/AppContext';

export function UserProfileProgress() {
  const {
    navigate,
    state,
    readiness,
    effectiveReadiness,
    updatePreferences,
    resetWorkspaceData,
    signOutUser,
  } = useApp();
  const [resetting, setResetting] = useState(false);

  const completedCourses = state.completedCourseIds.length;
  const inProgressCourses = Math.max(0, state.roadmapCourses.length - completedCourses);
  const verifiedProjectsList = state.projects.filter((p) => p.status === 'Verified');
  const activeProject =
    state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0];
  const milestonePct =
    activeProject && activeProject.milestones.length > 0
      ? Math.round(
          (activeProject.milestones.filter((m) => m.completed).length /
            activeProject.milestones.length) *
            100
        )
      : 0;
  const completedCertCourses = state.roadmapCourses.filter(
    (c) => state.completedCourseIds.includes(c.id) && c.tags.includes('certificate')
  ).length;

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetWorkspaceData();
    } finally {
      setResetting(false);
    }
  };

  return (
    <WorkspaceShell activeNav="profile">
      <main className="max-w-7xl w-full mx-auto px-lg lg:px-2xl py-2xl flex flex-col gap-2xl">
        {/* Profile Header Card */}
        <section className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-lg">
          <div className="flex items-center gap-lg">
            <UserAvatar name={state.userName} src={state.photoURL} sizeClass="w-16 h-16" bordered />
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">{state.userName}</h1>
              <p className="font-body text-body-md text-on-surface-secondary">
                {state.userEmail} • Target Role:{' '}
                <strong className="text-on-surface">{state.targetRole}</strong>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-md shrink-0">
            <div className="px-lg py-sm rounded-md bg-primary-soft text-center">
              <span className="block text-label-sm text-on-primary-soft">Current Readiness</span>
              <span className="font-headline text-headline-lg text-on-primary-soft tabular-nums">
                {effectiveReadiness}%
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('resume-builder')}
              className="px-lg py-md rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer whitespace-nowrap"
            >
              Edit Resume
            </button>
          </div>
        </section>

        {/* Metrics Bento Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-lg">
          <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm">
            <span className="text-label-md text-on-surface-secondary">Completed Courses</span>
            <p className="font-headline text-display-lg text-on-surface tabular-nums mt-xs">
              {completedCourses}
            </p>
            <span className="text-body-sm text-on-success-soft">
              {inProgressCourses} remaining (study tracking)
            </span>
          </article>
          <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm">
            <span className="text-label-md text-on-surface-secondary">Free-Cert Courses Done</span>
            <p className="font-headline text-display-lg text-on-surface tabular-nums mt-xs">
              {completedCertCourses}
            </p>
            <span className="text-body-sm text-on-surface-secondary">Self-marked complete</span>
          </article>
          <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm">
            <span className="text-label-md text-on-surface-secondary">Verified Projects</span>
            <p className="font-headline text-display-lg text-on-surface tabular-nums mt-xs">
              {verifiedProjectsList.length}
            </p>
            <span className="text-body-sm text-primary tabular-nums">
              {activeProject ? `Active: ${milestonePct}% milestones` : 'None started'}
            </span>
          </article>
          <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm">
            <span className="text-label-md text-on-surface-secondary">Verified Skills</span>
            <p className="font-headline text-display-lg text-on-surface tabular-nums mt-xs">
              {state.verifiedSkills.length}
            </p>
            <span className="text-body-sm text-on-secondary-soft tabular-nums">
              +{readiness.verifiedSkillBonus}% readiness bonus
            </span>
          </article>
        </section>

        {/* Readiness History & Verified Skills */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
          <article className="lg:col-span-7 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              Readiness Score History
            </h2>
            <p className="text-body-sm text-on-surface-secondary">
              Transparent log of how your readiness score changed based on semantic analyses and
              evaluated project evidence. Never a hiring probability.
            </p>
            <div className="flex flex-col gap-sm">
              {state.readinessHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="p-md rounded-md bg-surface border border-outline flex items-center justify-between gap-md"
                >
                  <div className="min-w-0">
                    <p className="text-label-md text-on-surface">{entry.source}</p>
                    <p className="text-body-sm text-on-surface-secondary">{entry.reason}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-headline text-headline-sm text-on-surface tabular-nums">
                      {entry.score}%
                    </p>
                    <p
                      className={`text-label-sm tabular-nums ${
                        entry.delta > 0
                          ? 'text-on-success-soft'
                          : entry.delta < 0
                          ? 'text-on-error-soft'
                          : 'text-on-surface-secondary'
                      }`}
                    >
                      {entry.delta > 0 ? `+${entry.delta}%` : `${entry.delta}%`} • {entry.dateLabel}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="lg:col-span-5 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Verified Skills Log</h2>
            {state.verifiedSkills.length === 0 ? (
              <p className="text-body-sm text-on-surface-secondary">
                No verified skills earned yet. Submit concrete project evidence against acceptance
                criteria in the Project Builder to earn verified skills.
              </p>
            ) : (
              <div className="flex flex-col gap-sm">
                {state.verifiedSkills.map((vs) => (
                  <div
                    key={vs.id}
                    className="p-md rounded-md bg-success-soft/40 border border-success/30 text-body-sm"
                  >
                    <p className="font-semibold text-on-surface">{vs.skillName}</p>
                    <p className="text-on-surface-secondary text-label-sm">
                      From: {vs.sourceProjectTitle}
                    </p>
                    <p className="text-on-surface-secondary mt-xs">{vs.evidence}</p>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>

        {/* Timeline & Settings */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
          <article className="lg:col-span-7 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
            <h2 className="font-headline text-headline-md text-on-surface">
              Career Improvement Timeline
            </h2>
            <div className="flex flex-col gap-md">
              {state.timeline.map((entry) => (
                <div
                  key={entry.id}
                  className="p-md rounded-md bg-surface border border-outline flex items-center justify-between gap-md"
                >
                  <div>
                    <p className="text-label-lg text-on-surface">{entry.title}</p>
                    <p className="text-body-sm text-on-surface-secondary">{entry.subtitle}</p>
                  </div>
                  <span
                    className={`text-label-sm shrink-0 ${
                      entry.isHighlight ? 'text-primary' : 'text-on-surface-secondary'
                    }`}
                  >
                    {entry.date}
                  </span>
                </div>
              ))}
            </div>
          </article>

          <article
            id="settings"
            className="lg:col-span-5 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg scroll-mt-20"
          >
            <h2 className="font-headline text-headline-md text-on-surface">
              Preferences &amp; Settings
            </h2>
            <label className="flex items-center justify-between p-md rounded-md bg-surface border border-outline cursor-pointer">
              <span className="text-body-sm text-on-surface">Authentic Reframing Guardrails</span>
              <input
                type="checkbox"
                checked={state.preferences.authenticGuardrails}
                onChange={(e) =>
                  void updatePreferences({ authenticGuardrails: e.target.checked })
                }
                className="rounded text-primary focus:ring-primary cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between p-md rounded-md bg-surface border border-outline cursor-pointer">
              <span className="text-body-sm text-on-surface">Weekly Roadmap Reminders</span>
              <input
                type="checkbox"
                checked={state.preferences.weeklyReminders}
                onChange={(e) => void updatePreferences({ weeklyReminders: e.target.checked })}
                className="rounded text-primary focus:ring-primary cursor-pointer"
              />
            </label>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleReset()}
              className="text-center px-lg py-sm rounded-md border border-outline text-on-surface-secondary hover:bg-surface-subtle text-label-lg cursor-pointer disabled:opacity-60"
            >
              {resetting ? 'Resetting Workspace...' : 'Reset Progress'}
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="text-center px-lg py-sm rounded-md border border-outline text-on-error-soft hover:bg-error-soft text-label-lg cursor-pointer"
            >
              Sign Out
            </button>
          </article>
        </section>
      </main>
    </WorkspaceShell>
  );
}
