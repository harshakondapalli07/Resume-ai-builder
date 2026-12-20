import { useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';

const FEATURES = [
  {
    icon: 'psychology',
    iconBg: 'bg-primary-soft text-on-primary-soft',
    title: 'AI Resume Intelligence',
    description:
      'Understand your resume beyond keywords with evidence-level evaluation against real role expectations.',
  },
  {
    icon: 'grid_view',
    iconBg: 'bg-secondary-soft text-on-secondary-soft',
    title: 'Smart Skill Gap Analysis',
    description:
      'Discover matched, transferable, weak and missing skills backed by exact lines from your resume.',
  },
  {
    icon: 'fact_check',
    iconBg: 'bg-success-soft text-on-success-soft',
    title: 'Explainable Job Fit',
    description:
      'Understand why you fit a particular role across Core Skills, Experience, Projects, and ATS Alignment.',
  },
  {
    icon: 'edit_document',
    iconBg: 'bg-warning-soft text-on-warning-soft',
    title: 'Authentic Resume Builder',
    description:
      'Improve your resume without inventing experience—reframe real projects with stronger impact verbs.',
  },
  {
    icon: 'route',
    iconBg: 'bg-primary-soft text-on-primary-soft',
    title: 'Free Certified Learning Roadmaps',
    description:
      'Learn through curated free courses and practical mini-projects that prove your readiness.',
  },
  {
    icon: 'forum',
    iconBg: 'bg-secondary-soft text-on-secondary-soft',
    title: 'AI Career Copilot',
    description:
      'Get personalized guidance at every stage, grounded in your resume, target job, and roadmap.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01 — UPLOAD RESUME',
    title: 'Share Your Background',
    description: 'Upload a PDF, DOCX, or TXT resume and select your target job description.',
  },
  {
    step: '02 — ANALYZE SKILL GAPS',
    title: "See What's Proven",
    description: 'Review matched, transferable, weak, and missing skills with transparent evidence.',
  },
  {
    step: '03 — LEARN & BUILD PROJECTS',
    title: 'Follow Free Roadmaps',
    description: 'Complete curated free courses and build guided mini-projects to close gaps.',
  },
  {
    step: '04 — BECOME JOB-READY',
    title: 'Prove Your Readiness',
    description:
      'Update your resume authentically with verified project proof and apply with clarity.',
  },
];

const PROVIDERS = ['Google', 'IBM', 'Microsoft', 'Cisco', 'freeCodeCamp', 'MongoDB', 'AWS'];

export function LandingPage() {
  const {
    navigate,
    state,
    effectiveReadiness,
    effectiveBreakdown,
    user,
    signInWithGoogle,
    authLoading,
    authError,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleGoogleAction = async () => {
    setMobileMenuOpen(false);
    if (user) {
      navigate(state.onboardingComplete ? 'analyzer' : 'onboarding');
      return;
    }
    await signInWithGoogle();
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="bg-surface text-on-surface font-body antialiased min-h-screen flex flex-col">
      {/* Sticky Navigation Bar */}
      <header className="sticky top-0 z-30 bg-surface-card border-b border-outline">
        <div className="max-w-7xl mx-auto px-lg lg:px-2xl h-16 flex items-center justify-between gap-lg">
          {/* Left: Compact Logo */}
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="flex items-center gap-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md cursor-pointer shrink-0"
          >
            <BrandLogo size={28} />
            <span className="font-headline text-headline-sm text-on-surface tracking-tight whitespace-nowrap">
              SkillBridge AI
            </span>
          </button>

          {/* Center: Nav Links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-2xl">
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="font-body text-body-md text-on-surface-secondary hover:text-on-surface transition-colors whitespace-nowrap cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => navigate('analyzer')}
              className="font-body text-body-md text-on-surface-secondary hover:text-on-surface transition-colors whitespace-nowrap cursor-pointer"
            >
              AI Resume Analysis
            </button>
            <button
              type="button"
              onClick={() => navigate('roadmap')}
              className="font-body text-body-md text-on-surface-secondary hover:text-on-surface transition-colors whitespace-nowrap cursor-pointer"
            >
              Learning Roadmaps
            </button>
            <button
              type="button"
              onClick={() => navigate('copilot')}
              className="font-body text-body-md text-on-surface-secondary hover:text-on-surface transition-colors whitespace-nowrap cursor-pointer"
            >
              AI Copilot
            </button>
          </nav>

          {/* Right: Auth Actions */}
          <div className="hidden sm:flex items-center gap-md shrink-0">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleGoogleAction()}
              className="inline-flex items-center justify-center gap-sm px-lg py-sm rounded-md bg-surface-card text-on-surface border border-outline hover:bg-surface-subtle transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <span
                className="w-4 h-4 rounded-full bg-secondary-soft text-on-secondary-soft inline-flex items-center justify-center text-label-sm font-bold"
                aria-hidden="true"
              >
                G
              </span>
              <span className="font-body text-label-lg">
                {user ? 'Open Dashboard' : authLoading ? 'Signing in...' : 'Continue with Google'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate(user ? 'analyzer' : 'login')}
              className="inline-flex items-center justify-center gap-sm px-lg py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover transition-colors whitespace-nowrap cursor-pointer"
            >
              <span className="font-body text-label-lg">
                {user ? 'Go to Workspace' : 'Get Started'}
              </span>
            </button>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-md bg-surface-card border border-outline text-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              {mobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-outline bg-surface-card px-lg py-lg flex flex-col gap-md">
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="text-left font-body text-body-md text-on-surface py-xs cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => navigate('analyzer')}
              className="text-left font-body text-body-md text-on-surface py-xs cursor-pointer"
            >
              AI Resume Analysis
            </button>
            <button
              type="button"
              onClick={() => navigate('roadmap')}
              className="text-left font-body text-body-md text-on-surface py-xs cursor-pointer"
            >
              Learning Roadmaps
            </button>
            <button
              type="button"
              onClick={() => navigate('copilot')}
              className="text-left font-body text-body-md text-on-surface py-xs cursor-pointer"
            >
              AI Copilot
            </button>
            <div className="pt-md border-t border-outline flex flex-col gap-sm">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleGoogleAction()}
                className="w-full text-center px-lg py-md rounded-md bg-surface-card text-on-surface border border-outline font-body text-label-lg cursor-pointer disabled:opacity-60"
              >
                {user ? 'Open Dashboard' : authLoading ? 'Signing in...' : 'Continue with Google'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate(user ? 'analyzer' : 'login');
                }}
                className="w-full text-center px-lg py-md rounded-md bg-primary text-on-primary font-body text-label-lg cursor-pointer"
              >
                {user ? 'Go to Workspace' : 'Get Started'}
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {authError && (
          <div className="max-w-7xl mx-auto px-lg lg:px-2xl pt-lg">
            <div
              role="alert"
              className="p-md rounded-md bg-error-soft border border-error/20 text-on-error-soft text-body-sm"
            >
              {authError}
            </div>
          </div>
        )}
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-lg lg:px-2xl py-3xl lg:py-4xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3xl items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 flex flex-col gap-xl">
              <div className="inline-flex items-center gap-sm px-md py-xs rounded-full bg-primary-soft text-on-primary-soft w-fit border border-outline">
                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                  auto_awesome
                </span>
                <span className="font-body text-label-sm tracking-wide">
                  AI-POWERED CAREER INTELLIGENCE
                </span>
              </div>

              <h1 className="font-headline text-display-xl-mobile lg:text-display-xl text-on-surface text-balance">
                Bridge the Gap Between Your{' '}
                <span className="text-primary">Skills and Opportunities</span>.
              </h1>

              <p className="font-body text-body-lg text-on-surface-secondary max-w-prose text-pretty">
                Discover how well your resume matches your dream role, identify missing skills,
                improve your experience authentically and follow a personalized free learning
                roadmap to become job-ready.
              </p>

              <div className="flex flex-wrap items-center gap-md">
                <button
                  type="button"
                  onClick={() => navigate('analyzer')}
                  className="inline-flex items-center justify-center gap-sm px-xl py-md rounded-md bg-primary text-on-primary hover:bg-primary-hover transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                    document_scanner
                  </span>
                  <span className="font-body text-label-lg">Analyze My Resume — Free</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('roadmap')}
                  className="inline-flex items-center justify-center gap-sm px-xl py-md rounded-md bg-surface-card text-on-surface border border-outline hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="font-body text-label-lg">Explore Learning Roadmaps</span>
                </button>
              </div>

              <div className="flex items-center gap-sm text-on-surface-secondary pt-xs">
                <span
                  className="material-symbols-outlined text-on-success-soft text-headline-sm"
                  aria-hidden="true"
                >
                  verified_user
                </span>
                <p className="font-body text-body-sm">
                  No keyword guessing. No fake experience. Just intelligent career guidance.
                </p>
              </div>
            </div>

            {/* Right: Floating Dashboard Preview */}
            <div className="lg:col-span-6 relative">
              <div className="bg-surface-card border border-outline rounded-xl p-xl lg:p-2xl shadow-lg flex flex-col gap-xl">
                {/* Preview Header */}
                <div className="flex items-center justify-between gap-md pb-lg border-b border-outline">
                  <div className="flex items-center gap-md min-w-0">
                    <div className="w-9 h-9 rounded-md bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                        analytics
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-on-surface truncate">
                        {state.targetRole} Readiness
                      </p>
                      <p className="font-body text-body-sm text-on-surface-secondary truncate">
                        {state.resumeFileName ?? 'Alex_Rivera_Resume.pdf'}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-success-soft text-on-success-soft tabular-nums shrink-0 whitespace-nowrap">
                    <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                      trending_up
                    </span>
                    <span className="font-body text-label-sm">
                      +{Math.max(0, state.analysis.projectedScore - effectiveReadiness)}% potential
                      improvement
                    </span>
                  </span>
                </div>

                {/* Gauge + Skill Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-xl items-center">
                  {/* Circular Gauge */}
                  <div className="sm:col-span-5 flex flex-col items-center justify-center p-lg rounded-lg bg-surface border border-outline">
                    <div className="relative w-32 h-32 flex items-center justify-center">
                      <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          stroke="#E6E8EF"
                          strokeWidth="10"
                          fill="none"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          stroke="#EEF2FF"
                          strokeWidth="10"
                          fill="none"
                          strokeDasharray="314"
                          strokeDashoffset={314 * (1 - state.analysis.projectedScore / 100)}
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          stroke="#4F46E5"
                          strokeWidth="10"
                          fill="none"
                          strokeLinecap="round"
                          strokeDasharray="314"
                          strokeDashoffset={314 * (1 - effectiveReadiness / 100)}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                          {effectiveReadiness}%
                        </span>
                        <span className="font-body text-label-sm text-on-surface-secondary">
                          Readiness
                        </span>
                      </div>
                    </div>
                    <div className="mt-md flex items-center gap-xs text-on-success-soft">
                      <span className="font-body text-label-md tabular-nums">
                        Projected: {state.analysis.projectedScore}%
                      </span>
                    </div>
                  </div>

                  {/* 4 Skill Counts + Mini Progress */}
                  <div className="sm:col-span-7 flex flex-col gap-md">
                    <div className="grid grid-cols-2 gap-sm">
                      <div className="p-md rounded-md bg-success-soft flex items-center justify-between">
                        <span className="font-body text-label-md text-on-success-soft">Matched</span>
                        <span className="font-headline text-headline-sm text-on-success-soft tabular-nums">
                          {state.analysis.skills.matched.length}
                        </span>
                      </div>
                      <div className="p-md rounded-md bg-secondary-soft flex items-center justify-between">
                        <span className="font-body text-label-md text-on-secondary-soft">
                          Transferable
                        </span>
                        <span className="font-headline text-headline-sm text-on-secondary-soft tabular-nums">
                          {state.analysis.skills.transferable.length}
                        </span>
                      </div>
                      <div className="p-md rounded-md bg-warning-soft flex items-center justify-between">
                        <span className="font-body text-label-md text-on-warning-soft">Weak</span>
                        <span className="font-headline text-headline-sm text-on-warning-soft tabular-nums">
                          {state.analysis.skills.weak.length}
                        </span>
                      </div>
                      <div className="p-md rounded-md bg-error-soft flex items-center justify-between">
                        <span className="font-body text-label-md text-on-error-soft">Missing</span>
                        <span className="font-headline text-headline-sm text-on-error-soft tabular-nums">
                          {state.analysis.skills.missing.length}
                        </span>
                      </div>
                    </div>

                    {/* Mini Skill Progress Bars */}
                    <div className="flex flex-col gap-sm pt-xs">
                      <div>
                        <div className="flex justify-between text-label-md mb-xs">
                          <span className="text-on-surface">Core Skills</span>
                          <span className="text-on-surface-secondary tabular-nums">
                            {effectiveBreakdown.coreSkills.score}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full"
                            style={{ width: `${effectiveBreakdown.coreSkills.score}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-label-md mb-xs">
                          <span className="text-on-surface">Projects &amp; Proof</span>
                          <span className="text-on-surface-secondary tabular-nums">
                            {effectiveBreakdown.projectsProof.score}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                          <div
                            className="h-full bg-secondary rounded-full"
                            style={{ width: `${effectiveBreakdown.projectsProof.score}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mini Learning Roadmap Preview */}
                <button
                  type="button"
                  onClick={() => navigate('roadmap')}
                  className="text-left p-lg rounded-lg bg-surface border border-outline hover:border-primary transition-colors flex flex-col gap-sm cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-body text-label-md text-on-surface">
                      Next Recommended Step
                    </span>
                    <span className="font-mono text-mono-sm text-primary">STEP 01</span>
                  </div>
                  <div className="flex items-center justify-between gap-md">
                    <div className="flex items-center gap-md">
                      <span className="w-8 h-8 rounded-md bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                          database
                        </span>
                      </span>
                      <div>
                        <p className="font-body text-label-lg text-on-surface">
                          SQL for Data Analysis
                        </p>
                        <p className="font-body text-body-sm text-on-surface-secondary">
                          IBM SkillsBuild • 10 hrs • Free Certificate
                        </p>
                      </div>
                    </div>
                    <span className="px-md py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm shrink-0">
                      Free
                    </span>
                  </div>
                </button>
              </div>

              {/* Floating Success Notification */}
              <div className="mt-lg lg:mt-0 lg:absolute lg:-bottom-6 lg:-left-6 bg-surface-card border border-outline rounded-lg px-lg py-md shadow-md flex items-center gap-md">
                <span className="w-8 h-8 rounded-full bg-success-soft text-on-success-soft flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                    check_circle
                  </span>
                </span>
                <div>
                  <p className="font-body text-label-md text-on-surface">
                    Authentic Reframing Applied
                  </p>
                  <p className="font-body text-body-sm text-on-surface-secondary">
                    Excel project bullet strengthened without inventing claims
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Section: 6 Bento Cards */}
        <section
          id="features"
          className="max-w-7xl mx-auto px-lg lg:px-2xl py-3xl lg:py-4xl border-t border-outline"
        >
          <div className="max-w-2xl mb-2xl">
            <h2 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface mb-md text-balance">
              Everything You Need to Become Job-Ready.
            </h2>
            <p className="font-body text-body-lg text-on-surface-secondary">
              Built for students and career switchers who want honest feedback, clear skill
              evidence, and free verified learning paths.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-xl items-stretch">
            {FEATURES.map((feature) => (
              <article
                key={feature.title}
                className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md h-full"
              >
                <div className={`w-10 h-10 rounded-md flex items-center justify-center ${feature.iconBg}`}>
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    {feature.icon}
                  </span>
                </div>
                <h3 className="font-headline text-headline-sm text-on-surface">{feature.title}</h3>
                <p className="font-body text-body-md text-on-surface-secondary">
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* How It Works: 4-Step Horizontal Section */}
        <section
          id="how-it-works"
          className="bg-surface-card border-y border-outline py-3xl lg:py-4xl"
        >
          <div className="max-w-7xl mx-auto px-lg lg:px-2xl">
            <div className="max-w-2xl mb-2xl">
              <h2 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface mb-sm">
                How SkillBridge AI Works
              </h2>
              <p className="font-body text-body-lg text-on-surface-secondary">
                Understand. Learn. Build. Prove.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-xl">
              {HOW_IT_WORKS.map((item) => (
                <div
                  key={item.step}
                  className="p-xl rounded-lg bg-surface border border-outline flex flex-col gap-md"
                >
                  <span className="font-mono text-mono-sm text-primary">{item.step}</span>
                  <h3 className="font-headline text-headline-sm text-on-surface">{item.title}</h3>
                  <p className="font-body text-body-sm text-on-surface-secondary">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Trust Section */}
        <section className="max-w-7xl mx-auto px-lg lg:px-2xl py-3xl lg:py-4xl text-center">
          <h2 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface mb-md">
            Learn. Build. Prove.
          </h2>
          <p className="font-body text-body-lg text-on-surface-secondary max-w-2xl mx-auto mb-2xl">
            Roadmaps curate free learning paths from trusted industry providers. Certificates are
            marked free only when officially verified.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-md lg:gap-xl">
            {PROVIDERS.map((provider) => (
              <span
                key={provider}
                className="px-xl py-md rounded-lg bg-surface-card border border-outline font-headline text-headline-sm text-on-surface"
              >
                {provider}
              </span>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-7xl mx-auto px-lg lg:px-2xl pb-4xl">
          <div className="bg-primary-soft border border-outline rounded-xl p-2xl lg:p-4xl text-center flex flex-col items-center gap-lg">
            <h2 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-primary-soft max-w-2xl text-balance">
              Your Next Opportunity Starts With Your Skills.
            </h2>
            <p className="font-body text-body-lg text-on-primary-soft max-w-xl">
              Run a complete, evidence-based skill gap analysis in under 60 seconds.
            </p>
            <button
              type="button"
              onClick={() => navigate('analyzer')}
              className="inline-flex items-center justify-center gap-sm px-2xl py-lg rounded-md bg-primary text-on-primary hover:bg-primary-hover transition-colors cursor-pointer"
            >
              <span className="font-body text-label-lg">Start Your Free Analysis</span>
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-surface-card border-t border-outline py-2xl">
        <div className="max-w-7xl mx-auto px-lg lg:px-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-xl">
          <div className="flex flex-col gap-xs">
            <div className="flex items-center gap-sm">
              <BrandLogo size={24} />
              <span className="font-headline text-headline-sm text-on-surface">SkillBridge AI</span>
            </div>
            <p className="font-body text-body-sm text-on-surface-secondary">
              Bridge the gap between skills and opportunities.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-xl font-body text-body-sm text-on-surface-secondary">
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-on-surface cursor-pointer"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-on-surface cursor-pointer"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => navigate('roadmap')}
              className="hover:text-on-surface cursor-pointer"
            >
              Learning Roadmaps
            </button>
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="hover:text-on-surface cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => navigate('copilot')}
              className="hover:text-on-surface cursor-pointer"
            >
              Contact
            </button>
          </div>

          <div className="flex items-center gap-md text-on-surface-secondary">
            <button
              type="button"
              onClick={() => navigate('projects')}
              aria-label="Project Builder"
              className="w-9 h-9 rounded-md border border-outline flex items-center justify-center hover:bg-surface-subtle hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                code
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('profile')}
              aria-label="Share Progress"
              className="w-9 h-9 rounded-md border border-outline flex items-center justify-center hover:bg-surface-subtle hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                share
              </span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
