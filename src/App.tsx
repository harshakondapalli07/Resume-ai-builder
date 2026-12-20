import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { AICareerCopilot } from './pages/AICareerCopilot';
import { AIResumeBuilder } from './pages/AIResumeBuilder';
import { LandingPage } from './pages/LandingPage';
import { LearningRoadmap } from './pages/LearningRoadmap';
import { LoginOnboarding } from './pages/LoginOnboarding';
import { MiniProjectBuilder } from './pages/MiniProjectBuilder';
import { ResumeAnalyzerDashboard } from './pages/ResumeAnalyzerDashboard';
import { UserProfileProgress } from './pages/UserProfileProgress';

function AppRouter() {
  const { route, user, authReady, dataLoading, syncError, clearSyncError } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-md text-on-surface-secondary">
        <span className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <p className="text-body-sm">Restoring your SkillBridge workspace...</p>
      </div>
    );
  }

  // Protect authenticated workspace routes
  const isProtected = route !== 'landing' && route !== 'login';
  if (isProtected && !user) {
    return <LoginOnboarding initialTab="login" />;
  }

  return (
    <>
      {syncError && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-50 max-w-md bg-error-soft border border-error/30 text-error rounded-lg p-md shadow-lg flex items-start justify-between gap-md no-print"
        >
          <p className="text-body-sm">{syncError}</p>
          <button
            type="button"
            onClick={clearSyncError}
            className="text-error font-semibold text-label-sm shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {dataLoading && user && isProtected && (
        <div className="fixed top-16 left-0 right-0 z-40 h-0.5 bg-primary-soft overflow-hidden no-print">
          <div className="h-full w-1/3 bg-primary animate-pulse" />
        </div>
      )}
      {(() => {
        switch (route) {
          case 'login':
            return <LoginOnboarding initialTab="login" />;
          case 'onboarding':
            return <LoginOnboarding initialTab="onboarding" />;
          case 'analyzer':
            return <ResumeAnalyzerDashboard />;
          case 'roadmap':
            return <LearningRoadmap />;
          case 'projects':
            return <MiniProjectBuilder />;
          case 'copilot':
            return <AICareerCopilot />;
          case 'resume-builder':
            return <AIResumeBuilder />;
          case 'profile':
            return <UserProfileProgress />;
          case 'landing':
          default:
            return <LandingPage />;
        }
      })()}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
