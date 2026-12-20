import { useState, type ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import { TARGET_ROLES } from '../data/defaults';
import type { AppRoute, TargetRole } from '../types';
import { BrandLogo } from './BrandLogo';
import { UserAvatar } from './UserAvatar';

interface WorkspaceShellProps {
  children: ReactNode;
  activeNav:
    | 'overview'
    | 'analyzer'
    | 'matrix'
    | 'roadmap'
    | 'projects'
    | 'copilot'
    | 'resume-builder'
    | 'profile'
    | 'settings';
}

interface NavItemConfig {
  id: WorkspaceShellProps['activeNav'];
  label: string;
  icon: string;
  route: AppRoute;
  anchor?: string;
}

const PRIMARY_NAV: NavItemConfig[] = [
  { id: 'overview', label: 'Overview', icon: 'dashboard', route: 'analyzer' },
  { id: 'analyzer', label: 'Resume Analyzer', icon: 'document_scanner', route: 'analyzer' },
  {
    id: 'matrix',
    label: 'Skill Gap Matrix',
    icon: 'grid_view',
    route: 'analyzer',
    anchor: 'skill-matrix',
  },
  { id: 'roadmap', label: 'Learning Roadmap', icon: 'route', route: 'roadmap' },
  { id: 'projects', label: 'Project Builder', icon: 'build_circle', route: 'projects' },
  { id: 'copilot', label: 'AI Copilot', icon: 'auto_awesome', route: 'copilot' },
  { id: 'resume-builder', label: 'Resume Builder', icon: 'edit_document', route: 'resume-builder' },
];

const SECONDARY_NAV: NavItemConfig[] = [
  { id: 'profile', label: 'My Profile', icon: 'person', route: 'profile' },
  { id: 'settings', label: 'Settings', icon: 'settings', route: 'profile', anchor: 'settings' },
];

export function WorkspaceShell({ children, activeNav }: WorkspaceShellProps) {
  const { navigate, state, setTargetRole, effectiveReadiness } = useApp();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const firstName = state.userName.split(' ')[0] || 'Alex';

  const handleNavClick = (item: NavItemConfig) => {
    setMobileNavOpen(false);
    navigate(item.route, item.anchor);
  };

  const renderNavLinks = () => (
    <>
      {PRIMARY_NAV.map((item) => {
        const isActive = activeNav === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavClick(item)}
            aria-current={isActive ? 'page' : undefined}
            className={`w-full flex items-center gap-md px-md py-sm rounded-md transition-colors text-left cursor-pointer whitespace-nowrap ${
              isActive
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-headline-sm shrink-0" aria-hidden="true">
              {item.icon}
            </span>
            <span className="font-body text-label-lg">{item.label}</span>
          </button>
        );
      })}
      <div className="my-sm border-t border-outline" />
      {SECONDARY_NAV.map((item) => {
        const isActive = activeNav === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavClick(item)}
            aria-current={isActive ? 'page' : undefined}
            className={`w-full flex items-center gap-md px-md py-sm rounded-md transition-colors text-left cursor-pointer whitespace-nowrap ${
              isActive
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-headline-sm shrink-0" aria-hidden="true">
              {item.icon}
            </span>
            <span className="font-body text-label-lg">{item.label}</span>
          </button>
        );
      })}
    </>
  );

  return (
    <div className="bg-surface text-on-surface font-body antialiased min-h-screen flex">
      {/* Persistent Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-surface-card border-r border-outline min-h-screen sticky top-0 z-30 h-screen no-print">
        <div className="h-16 px-xl flex items-center gap-sm border-b border-outline shrink-0">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="flex items-center gap-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md cursor-pointer"
          >
            <BrandLogo size={26} />
            <span className="font-headline text-headline-sm text-on-surface whitespace-nowrap">
              SkillBridge AI
            </span>
          </button>
        </div>

        <nav
          aria-label="Workspace navigation"
          className="flex-1 p-md flex flex-col gap-xs overflow-y-auto"
        >
          {renderNavLinks()}
        </nav>

        <div className="p-md border-t border-outline shrink-0">
          <div className="p-md rounded-lg bg-surface border border-outline flex flex-col gap-xs">
            <span className="font-body text-label-md text-on-surface">AI Career Intelligence</span>
            <p className="font-body text-body-sm text-on-surface-secondary">
              Grounded in your resume evidence. No hiring guarantees.
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-on-surface/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-surface-card border-r border-outline h-full flex flex-col shadow-2xl">
            <div className="h-16 px-xl flex items-center justify-between border-b border-outline">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  navigate('landing');
                }}
                className="flex items-center gap-sm cursor-pointer"
              >
                <BrandLogo size={26} />
                <span className="font-headline text-headline-sm text-on-surface">
                  SkillBridge AI
                </span>
              </button>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-outline text-on-surface-secondary hover:bg-surface-subtle cursor-pointer"
              >
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <nav
              aria-label="Mobile workspace navigation"
              className="flex-1 p-md flex flex-col gap-xs overflow-y-auto"
            >
              {renderNavLinks()}
            </nav>
            <div className="p-md border-t border-outline">
              <div className="p-md rounded-lg bg-surface border border-outline flex flex-col gap-xs">
                <span className="font-body text-label-md text-on-surface">AI Career Intelligence</span>
                <p className="font-body text-body-sm text-on-surface-secondary">
                  Grounded in your resume evidence. No hiring guarantees.
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-surface-card border-b border-outline px-lg lg:px-2xl flex items-center justify-between gap-lg sticky top-0 z-20 no-print">
          <div className="flex items-center gap-md min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-outline text-on-surface hover:bg-surface-subtle cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                menu
              </span>
            </button>
            <p className="font-headline text-headline-sm text-on-surface truncate">
              Good morning, {firstName}!
            </p>
          </div>

          <div className="flex items-center gap-md shrink-0">
            <label className="hidden sm:flex items-center gap-sm">
              <span className="font-body text-label-md text-on-surface-secondary whitespace-nowrap">
                Target Role:
              </span>
              <select
                value={state.targetRole}
                onChange={(e) => setTargetRole(e.target.value as TargetRole)}
                className="rounded-md border border-outline bg-surface-card text-on-surface text-label-lg py-xs pl-md pr-xl focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-soft cursor-pointer"
              >
                {TARGET_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>

            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-md border border-outline bg-surface-card text-on-surface-secondary hover:bg-surface-subtle cursor-pointer"
              >
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  notifications
                </span>
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-sm w-80 bg-surface-card border border-outline rounded-lg shadow-xl z-40 p-md flex flex-col gap-sm">
                    <div className="flex items-center justify-between pb-xs border-b border-outline">
                      <span className="font-headline text-label-lg text-on-surface">
                        Notifications
                      </span>
                      <span className="text-label-sm text-primary tabular-nums">
                        {effectiveReadiness}% Ready
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('projects');
                      }}
                      className="text-left p-sm rounded-md hover:bg-surface-subtle transition-colors cursor-pointer"
                    >
                      <p className="text-label-md text-on-surface">
                        {(() => {
                          const activeProj =
                            state.projects.find((p) => p.id === state.activeProjectId) ??
                            state.projects[0];
                          return activeProj ? activeProj.title : 'Guided Mini-Project Ready';
                        })()}
                      </p>
                      <p className="text-body-sm text-on-surface-secondary">
                        {(() => {
                          const activeProj =
                            state.projects.find((p) => p.id === state.activeProjectId) ??
                            state.projects[0];
                          if (!activeProj) return 'Start a project to verify your skills.';
                          const done = activeProj.milestones.filter((m) => m.completed).length;
                          return `${done} of ${activeProj.milestones.length} milestones • ${activeProj.status}`;
                        })()}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('roadmap');
                      }}
                      className="text-left p-sm rounded-md hover:bg-surface-subtle transition-colors cursor-pointer"
                    >
                      <p className="text-label-md text-on-surface">
                        {state.verifiedSkills.length > 0
                          ? `${state.verifiedSkills.length} Verified Skill${state.verifiedSkills.length === 1 ? '' : 's'} Earned`
                          : 'Close Your Top Skill Gap'}
                      </p>
                      <p className="text-body-sm text-on-surface-secondary">
                        {state.completedCourseIds.length} of {state.roadmapCourses.length} roadmap
                        courses marked complete.
                      </p>
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate('profile')}
              className="flex items-center gap-sm rounded-full p-xs pr-md border border-outline hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
            >
              <UserAvatar name={state.userName} src={state.photoURL} sizeClass="w-7 h-7" />
              <span className="hidden md:inline font-body text-label-md text-on-surface whitespace-nowrap">
                {state.userName}
              </span>
            </button>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}
