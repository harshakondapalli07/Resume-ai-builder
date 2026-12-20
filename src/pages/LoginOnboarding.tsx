import { useEffect, useState, type ChangeEvent } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';
import { authedFetch } from '../lib/api';
import {
  MAX_PDF_BYTES,
  formatFileSize,
  isPdfFile,
  uploadResumePdf,
} from '../lib/cloudinary';
import type { TargetRole } from '../types';

const CAREER_GOALS: TargetRole[] = [
  'Data Analyst',
  'Python Developer',
  'Frontend Developer',
  'AI/ML Engineer',
];

const EXPERIENCE_LEVELS = ['Student / Grad', '0–2 Years', 'Career Switcher'];

interface LoginOnboardingProps {
  initialTab?: 'login' | 'onboarding';
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function LoginOnboarding({ initialTab = 'login' }: LoginOnboardingProps) {
  const {
    navigate,
    state,
    user,
    authLoading,
    authError,
    signInWithGoogle,
    completeOnboarding,
    setTargetRole,
    setExperienceLevel,
    setResumeFile,
    saveUploadedResumeRecord,
    setJobDescription,
  } = useApp();
  const [activeTab, setActiveTab] = useState<'login' | 'onboarding'>(
    user ? initialTab : 'login'
  );
  const [step, setStep] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    setActiveTab(user ? initialTab : 'login');
  }, [initialTab, user]);

  const handleGoogleSignIn = async () => {
    await signInWithGoogle();
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadSuccess(null);

    const lower = file.name.toLowerCase();
    const isPdf = isPdfFile(file);
    if (!isPdf && !lower.endsWith('.docx') && !lower.endsWith('.txt')) {
      setUploadError('Only PDF, DOCX, and TXT files are supported.');
      return;
    }

    if (isPdf && file.size > MAX_PDF_BYTES) {
      setUploadError('PDF file exceeds the 10 MB limit. Please upload a smaller PDF.');
      return;
    }
    if (!isPdf && file.size > 5 * 1024 * 1024) {
      setUploadError('DOCX/TXT file exceeds the 5 MB limit. Please upload a smaller file.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      if (isPdf) {
        const uploaded = await uploadResumePdf(file, (pct) => setUploadProgress(pct));
        const metaParts = [formatFileSize(uploaded.fileSize), 'Stored in Cloudinary'];
        if (uploaded.extractedText) {
          metaParts.push(`${uploaded.extractedText.length.toLocaleString()} chars extracted`);
        }
        await saveUploadedResumeRecord({
          fileName: uploaded.fileName,
          fileMeta: metaParts.join(' • '),
          resumeText: uploaded.extractedText,
          pdfUrl: uploaded.pdfUrl,
          publicId: uploaded.publicId,
          fileSize: uploaded.fileSize,
          mimeType: uploaded.mimeType,
          resourceType: uploaded.resourceType,
          deliveryType: uploaded.deliveryType,
        });
        setUploadSuccess(
          `Uploaded "${uploaded.fileName}" (${formatFileSize(uploaded.fileSize)}) securely.`
        );
      } else {
        const sizeKb = Math.max(1, Math.round(file.size / 1024));
        const base64Data = await fileToBase64(file);
        setUploadProgress(65);
        const parsed = await authedFetch<{ text: string; parser: string }>(
          '/api/parse-resume',
          { fileName: file.name, mimeType: file.type, base64Data }
        );
        setResumeFile(
          file.name,
          `${sizeKb} KB • Extracted ${parsed.text.length.toLocaleString()} chars`,
          parsed.text
        );
        setUploadProgress(100);
        setUploadSuccess(`Extracted "${file.name}" (${sizeKb} KB).`);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload resume.');
    } finally {
      setUploading(false);
    }
  };

  const handleTabSwitch = (tab: 'login' | 'onboarding') => {
    if (tab === 'onboarding' && !user) {
      setActiveTab('login');
      return;
    }
    setActiveTab(tab);
    navigate(tab);
  };

  const handleStartAnalysis = async () => {
    setFinishing(true);
    try {
      await completeOnboarding();
      navigate('analyzer');
    } finally {
      setFinishing(false);
    }
  };

  return (
    <div className="bg-surface text-on-surface font-body antialiased min-h-screen flex flex-col">
      {/* Minimal Auth Header */}
      <header className="h-16 bg-surface-card border-b border-outline px-lg lg:px-2xl flex items-center justify-between gap-md">
        <button
          type="button"
          onClick={() => navigate('landing')}
          className="flex items-center gap-sm cursor-pointer shrink-0"
        >
          <BrandLogo size={28} />
          <span className="font-headline text-headline-sm text-on-surface whitespace-nowrap">
            SkillBridge AI
          </span>
        </button>

        <div
          role="tablist"
          aria-label="Authentication or Onboarding view"
          className="inline-flex items-center gap-xs p-xs rounded-md bg-surface-subtle border border-outline shrink-0"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'login'}
            onClick={() => handleTabSwitch('login')}
            className={`px-lg py-xs rounded text-label-md cursor-pointer whitespace-nowrap ${
              activeTab === 'login'
                ? 'bg-surface-card text-on-surface shadow-sm'
                : 'text-on-surface-subtle hover:text-on-surface'
            }`}
          >
            Sign In
          </button>
          {user && (
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'onboarding'}
              onClick={() => handleTabSwitch('onboarding')}
              className={`px-lg py-xs rounded text-label-md cursor-pointer whitespace-nowrap ${
                activeTab === 'onboarding'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-on-surface-subtle hover:text-on-surface'
              }`}
            >
              Onboarding (6 Steps)
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-lg lg:p-2xl">
        {!user || activeTab === 'login' ? (
          <section className="w-full max-w-md bg-surface-card border border-outline rounded-xl p-2xl shadow-md flex flex-col gap-xl">
            <div className="flex flex-col items-center text-center gap-sm">
              <BrandLogo size={44} />
              <h1 className="font-headline text-headline-lg text-on-surface">
                {user ? `Signed in as ${state.userName}` : 'Welcome to SkillBridge AI'}
              </h1>
              <p className="text-body-sm text-on-surface-secondary">
                Bridge the gap between skills and opportunities. Sign in securely with your Google
                account to save resumes, roadmaps, and verified projects.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm"
              >
                {authError}
              </div>
            )}

            {user ? (
              <div className="flex flex-col gap-sm">
                <button
                  type="button"
                  onClick={() => navigate(state.onboardingComplete ? 'analyzer' : 'onboarding')}
                  className="w-full inline-flex items-center justify-center gap-sm px-lg py-md rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer"
                >
                  <span>
                    {state.onboardingComplete ? 'Go to Dashboard' : 'Continue Onboarding'}
                  </span>
                  <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleGoogleSignIn()}
                className="w-full inline-flex items-center justify-center gap-sm px-lg py-md rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer disabled:opacity-60 transition-colors"
              >
                <span
                  className="w-5 h-5 rounded-full bg-surface-card text-primary inline-flex items-center justify-center text-label-sm font-bold"
                  aria-hidden="true"
                >
                  G
                </span>
                <span>{authLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
              </button>
            )}

            <div className="flex items-center justify-center gap-sm text-on-surface-secondary pt-xs border-t border-outline">
              <span
                className="material-symbols-outlined text-on-success-soft text-headline-sm"
                aria-hidden="true"
              >
                verified_user
              </span>
              <p className="font-body text-body-sm">
                Google authentication only. Your data stays private to your account.
              </p>
            </div>
          </section>
        ) : (
          <section className="w-full max-w-2xl bg-surface-card border border-outline rounded-xl p-2xl shadow-md flex flex-col gap-xl">
            <div className="flex items-center justify-between gap-md">
              <span className="font-mono text-mono-sm text-primary whitespace-nowrap">
                STEP {step} OF 6
              </span>
              <div className="flex-1 h-2 rounded-full bg-surface-subtle overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${(step / 6) * 100}%` }}
                />
              </div>
            </div>

            {step === 1 && (
              <div className="flex flex-col gap-md">
                <h2 className="font-headline text-headline-lg text-on-surface">
                  Welcome, {state.userName.split(' ')[0] || 'there'}!
                </h2>
                <p className="text-body-lg text-on-surface-secondary">
                  In 6 quick steps, we&apos;ll benchmark your resume against your target role and
                  generate a personalized free learning roadmap saved to your account.
                </p>
              </div>
            )}

            {step === 2 && (
              <div className="flex flex-col gap-md">
                <h2 className="font-headline text-headline-lg text-on-surface">
                  Choose Your Career Goal
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                  {CAREER_GOALS.map((goal) => {
                    const selected = state.targetRole === goal;
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => setTargetRole(goal)}
                        className={`p-lg rounded-lg text-left text-label-lg cursor-pointer transition-colors ${
                          selected
                            ? 'border-2 border-primary bg-primary-soft text-on-primary-soft'
                            : 'border border-outline bg-surface text-on-surface hover:border-outline-strong'
                        }`}
                      >
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="flex flex-col gap-md">
                <h2 className="font-headline text-headline-lg text-on-surface">
                  Select Your Experience Level
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
                  {EXPERIENCE_LEVELS.map((level) => {
                    const selected = state.experienceLevel === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setExperienceLevel(level)}
                        className={`p-lg rounded-lg text-label-lg cursor-pointer transition-colors ${
                          selected
                            ? 'border-2 border-primary bg-primary-soft text-on-primary-soft'
                            : 'border border-outline bg-surface text-on-surface hover:border-outline-strong'
                        }`}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="flex flex-col gap-md">
                <h2 className="font-headline text-headline-lg text-on-surface">
                  Upload Resume or Skip
                </h2>
                <label className="border-2 border-dashed border-outline-strong rounded-lg p-xl text-center bg-surface hover:border-primary transition-colors cursor-pointer block">
                  <p className="text-label-lg text-on-surface">
                    {uploading
                      ? `Uploading resume (${uploadProgress}%)...`
                      : state.resumeFileName ?? 'Click to upload your resume PDF'}
                  </p>
                  <p className="text-body-sm text-on-surface-secondary mt-xs">
                    {state.resumeFileMeta || 'PDF up to 10 MB (secure Cloudinary storage) • DOCX/TXT up to 5 MB'}
                  </p>
                  <input
                    type="file"
                    accept="application/pdf,.pdf,.docx,.txt"
                    disabled={uploading}
                    onChange={(e) => void handleFileUpload(e)}
                    className="sr-only"
                  />
                </label>
                {uploading && (
                  <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-200"
                      style={{ width: `${Math.max(4, uploadProgress)}%` }}
                    />
                  </div>
                )}
                {uploadSuccess && (
                  <p className="text-body-sm text-on-success-soft bg-success-soft p-sm rounded-md">
                    {uploadSuccess}
                  </p>
                )}
                {uploadError && (
                  <p className="text-body-sm text-error bg-error-soft p-sm rounded-md">
                    {uploadError}
                  </p>
                )}
              </div>
            )}

            {step === 5 && (
              <div className="flex flex-col gap-md">
                <h2 className="font-headline text-headline-lg text-on-surface">
                  Add Job Description or Choose Sample Role
                </h2>
                <textarea
                  rows={4}
                  value={state.jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  className="w-full rounded-md border border-outline bg-surface text-on-surface text-body-sm p-md focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-soft"
                />
              </div>
            )}

            {step === 6 && (
              <div className="flex flex-col gap-md">
                <h2 className="font-headline text-headline-lg text-on-surface">
                  Ready to Start AI Analysis
                </h2>
                <p className="text-body-md text-on-surface-secondary">
                  Everything is set for{' '}
                  <strong className="text-on-surface">{state.targetRole}</strong> (
                  {state.experienceLevel}). Click below to open your Resume Analyzer Dashboard.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-md border-t border-outline">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((prev) => Math.max(1, prev - 1))}
                className="px-lg py-sm rounded-md border border-outline text-label-lg text-on-surface hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Back
              </button>
              {step < 6 ? (
                <button
                  type="button"
                  onClick={() => setStep((prev) => Math.min(6, prev + 1))}
                  className="px-xl py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer"
                >
                  Next Step
                </button>
              ) : (
                <button
                  type="button"
                  disabled={finishing}
                  onClick={() => void handleStartAnalysis()}
                  className="px-xl py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer disabled:opacity-60"
                >
                  {finishing ? 'Saving...' : 'Start AI Analysis'}
                </button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
