import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { ChatMarkdown } from '../components/ChatMarkdown';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useApp } from '../context/AppContext';
import { SAMPLE_JDS, TARGET_ROLES } from '../data/defaults';
import { authedFetch } from '../lib/api';
import { checkAuthenticity } from '../lib/authenticity';
import {
  MAX_PDF_BYTES,
  checkCloudinaryStatus,
  downloadResumePdf,
  formatFileSize,
  isPdfFile,
  uploadResumePdf,
  type CloudinaryStatus,
} from '../lib/cloudinary';
import {
  ACTION_ROUTE_ICONS,
  COPILOT_MODES,
  buildCopilotContext,
  buildGreetingMessage,
  getModeConfig,
  isCopilotActionRoute,
  type CopilotMode,
  type CopilotRecommendedAction,
  type CopilotResponse,
} from '../lib/copilot';
import type { AnalysisResult, SkillItem, TargetRole, UploadedResumeRecord } from '../types';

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

export function ResumeAnalyzerDashboard() {
  const {
    navigate,
    state,
    readiness,
    effectiveReadiness,
    effectiveBreakdown,
    setTargetRole,
    setResumeFile,
    saveUploadedResumeRecord,
    selectSavedResume,
    deleteSavedResume,
    deleteResume,
    setResumeText,
    setJobDescription,
    applyAnalysisResult,
    acceptReframing,
    rejectReframing,
    appendChatMessage,
  } = useApp();

  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFileInfo, setSelectedFileInfo] = useState<{ name: string; size: number } | null>(
    null
  );
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [previewResume, setPreviewResume] = useState<UploadedResumeRecord | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [cloudinaryStatus, setCloudinaryStatus] = useState<CloudinaryStatus | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState(
    `Ready to benchmark against ${state.targetRole}`
  );
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [generatingJd, setGeneratingJd] = useState(false);
  const [jdError, setJdError] = useState<string | null>(null);
  const [jdMeta, setJdMeta] = useState<{
    suggestedRole: TargetRole;
    rationale: string;
    matchedHighlights: string[];
  } | null>(null);

  // Resume Authenticity Translator local states
  const candidateSentences = useMemo(() => {
    const lines = (state.resumeText || '')
      .split(/\n+/)
      .map((line) => line.replace(/^[\s•\-*]+/, '').trim())
      .filter((line) => line.length >= 18 && line.length <= 280);
    const list = [state.analysis.reframing.original, ...lines];
    return Array.from(new Set(list.filter(Boolean))).slice(0, 12);
  }, [state.resumeText, state.analysis.reframing.original]);

  const [selectedOriginalBullet, setSelectedOriginalBullet] = useState(
    state.analysis.reframing.original
  );
  const [editingBullet, setEditingBullet] = useState(false);
  const [draftImprovedBullet, setDraftImprovedBullet] = useState(state.analysis.reframing.improved);
  const [rewriting, setRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);

  // Floating AI Copilot Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copilotMode, setCopilotMode] = useState<CopilotMode>('coach');
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotSending, setCopilotSending] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [copilotFailedText, setCopilotFailedText] = useState<string | null>(null);
  const [copilotCopiedId, setCopilotCopiedId] = useState<string | null>(null);
  const [copilotActions, setCopilotActions] = useState<Record<string, CopilotRecommendedAction>>(
    {}
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const drawerMsgsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedOriginalBullet(state.analysis.reframing.original);
    setDraftImprovedBullet(state.analysis.reframing.improved);
  }, [state.analysis.reframing.original, state.analysis.reframing.improved]);

  useEffect(() => {
    setAnalysisStatus(`Ready to benchmark against ${state.targetRole}`);
  }, [state.targetRole]);

  useEffect(() => {
    let active = true;
    checkCloudinaryStatus().then((status) => {
      if (active) setCloudinaryStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (drawerOpen && drawerMsgsRef.current) {
      drawerMsgsRef.current.scrollTop = drawerMsgsRef.current.scrollHeight;
    }
  }, [drawerOpen, state.chatMessages.length, copilotSending]);

  const processResumeFile = async (file: File, replaceId: string | null = null) => {
    setUploadError(null);
    setUploadSuccess(null);
    setSelectedFileInfo({ name: file.name, size: file.size });

    const lower = file.name.toLowerCase();
    const isPdf = isPdfFile(file);
    const isDocx = lower.endsWith('.docx');
    const isTxt = lower.endsWith('.txt');

    if (!isPdf && !isDocx && !isTxt) {
      setUploadError('Invalid file type. Please upload a PDF (up to 10 MB), DOCX, or TXT file.');
      return;
    }

    if (isPdf && file.size > MAX_PDF_BYTES) {
      setUploadError('File exceeds the 10 MB maximum size limit.');
      return;
    }
    if (!isPdf && file.size > 5 * 1024 * 1024) {
      setUploadError('DOCX and TXT files must be 5 MB or smaller.');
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
        await saveUploadedResumeRecord(
          {
            fileName: uploaded.fileName,
            fileMeta: metaParts.join(' • '),
            resumeText: uploaded.extractedText,
            pdfUrl: uploaded.pdfUrl,
            publicId: uploaded.publicId,
            fileSize: uploaded.fileSize,
            mimeType: uploaded.mimeType,
            resourceType: uploaded.resourceType,
            deliveryType: uploaded.deliveryType,
          },
          replaceId
        );
        setUploadSuccess(
          uploaded.extractionNote
            ? `Uploaded "${uploaded.fileName}" (${formatFileSize(uploaded.fileSize)}). ${uploaded.extractionNote}`
            : `Uploaded "${uploaded.fileName}" (${formatFileSize(uploaded.fileSize)}) securely to Cloudinary.`
        );
        setCloudinaryStatus('ready');

        if (uploaded.extractedText) {
          const sampleSet = new Set(Object.values(SAMPLE_JDS).map((j) => j.trim()));
          const currentJd = state.jobDescription.trim();
          if (!currentJd || sampleSet.has(currentJd)) {
            setAnalysisStatus('Resume extracted — generating a tailored target JD...');
            await handleGenerateJdFromResume(uploaded.extractedText);
          } else {
            setAnalysisStatus(`Resume saved and ready to analyze for ${state.targetRole}`);
          }
        }
      } else {
        const sizeKb = Math.max(1, Math.round(file.size / 1024));
        const base64Data = await fileToBase64(file);
        setUploadProgress(65);
        const parsed = await authedFetch<{ text: string; parser: string }>('/api/parse-resume', {
          fileName: file.name,
          mimeType: file.type,
          base64Data,
        });
        setResumeFile(
          file.name,
          `${sizeKb} KB • Extracted ${parsed.text.length.toLocaleString()} chars`,
          parsed.text
        );
        setUploadProgress(100);
        setUploadSuccess(
          `Extracted "${file.name}" (${sizeKb} KB). For cloud PDF storage, preview, and download, upload a PDF file.`
        );
        const sampleSet = new Set(Object.values(SAMPLE_JDS).map((j) => j.trim()));
        const currentJd = state.jobDescription.trim();
        if (!currentJd || sampleSet.has(currentJd)) {
          setAnalysisStatus('Resume extracted — generating a tailored target JD...');
          await handleGenerateJdFromResume(parsed.text);
        } else {
          setAnalysisStatus(`Resume extracted and ready to analyze for ${state.targetRole}`);
        }
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to upload resume. Please try again.'
      );
    } finally {
      setUploading(false);
      setReplaceTargetId(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processResumeFile(file, replaceTargetId);
  };

  const handleDrop = async (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processResumeFile(file, replaceTargetId);
  };

  const handleTriggerReplace = (resumeId?: string) => {
    setReplaceTargetId(resumeId ?? state.activeResumeId ?? null);
    fileInputRef.current?.click();
  };

  const handleDownloadSaved = async (resume: UploadedResumeRecord) => {
    setDownloadingId(resume.id);
    setUploadError(null);
    try {
      await downloadResumePdf(resume);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to download PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteSaved = async (resumeId: string) => {
    setDeletingId(resumeId);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      if (resumeId === state.activeResumeId && !state.savedResumes.some((r) => r.id === resumeId)) {
        await deleteResume();
      } else {
        await deleteSavedResume(resumeId);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to delete resume.');
    } finally {
      setDeletingId(null);
    }
  };

  const activeSavedResume =
    state.savedResumes.find((r) => r.id === state.activeResumeId) ??
    state.savedResumes.find((r) => r.isActive) ??
    state.savedResumes[0] ??
    null;

  const handleGenerateJdFromResume = async (resumeOverride?: string) => {
    const sourceResume = (resumeOverride ?? state.resumeText).trim();
    if (!sourceResume) {
      setJdError('Please upload or paste a resume first.');
      return;
    }
    setGeneratingJd(true);
    setJdError(null);
    setAnalysisError(null);
    try {
      const data = await authedFetch<{
        suggestedRole: TargetRole;
        jobDescription: string;
        rationale: string;
        matchedHighlights: string[];
      }>('/api/generate-jd', {
        resumeText: sourceResume,
        targetRole: state.targetRole,
        experienceLevel: state.experienceLevel,
      });
      setJobDescription(data.jobDescription);
      setJdMeta({
        suggestedRole: data.suggestedRole,
        rationale: data.rationale,
        matchedHighlights: data.matchedHighlights ?? [],
      });
      setAnalysisStatus(`Tailored JD generated from your resume (${data.suggestedRole})`);
    } catch (err) {
      setJdError(err instanceof Error ? err.message : 'Unable to generate JD from resume.');
    } finally {
      setGeneratingJd(false);
    }
  };

  const handleAnalyze = async () => {
    if (!state.resumeText.trim()) {
      setAnalysisError('Please upload a resume or paste resume text first.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysisStatus(`Analyzing evidence against ${state.targetRole}...`);
    try {
      const data = await authedFetch<AnalysisResult>('/api/analyze', {
        resumeText: state.resumeText,
        targetRole: state.targetRole,
        jobDescription: state.jobDescription,
      });
      await applyAnalysisResult(data);
      setAnalysisStatus(`Live analysis saved for ${state.targetRole}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI analysis service.';
      setAnalysisError(msg);
      setAnalysisStatus('Analysis paused — check error below');
    } finally {
      setAnalyzing(false);
    }
  };

  const verifiedContextText = useMemo(() => {
    const skillNames = state.verifiedSkills.map((s) => s.skillName).join(', ');
    const techNames = state.projects
      .filter((p) => p.status === 'Verified')
      .flatMap((p) => p.verification?.technologiesUsed ?? p.requiredTools)
      .join(', ');
    return `${state.resumeText}\n${skillNames}\n${techNames}`;
  }, [state.resumeText, state.verifiedSkills, state.projects]);

  const rewriteCheck = useMemo(
    () => checkAuthenticity(selectedOriginalBullet, draftImprovedBullet, verifiedContextText),
    [selectedOriginalBullet, draftImprovedBullet, verifiedContextText]
  );

  const handleGenerateRewrite = async () => {
    setRewriting(true);
    setRewriteError(null);
    try {
      const data = await authedFetch<{ improved: string; warnings?: string[] }>('/api/rewrite', {
        bullet: selectedOriginalBullet,
        targetRole: state.targetRole,
        context: verifiedContextText,
        strictGuardrails: state.preferences.authenticGuardrails,
      });
      setDraftImprovedBullet(data.improved);
      setEditingBullet(false);
    } catch (err) {
      setRewriteError(err instanceof Error ? err.message : 'Rewrite failed.');
    } finally {
      setRewriting(false);
    }
  };

  const activeProject =
    state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0];

  const requestDrawerReply = async (
    trimmed: string,
    historySource: { role: 'user' | 'assistant'; text: string }[]
  ) => {
    setCopilotError(null);
    setCopilotFailedText(null);
    setCopilotSending(true);
    const modeCfg = getModeConfig(copilotMode);
    try {
      const data = await authedFetch<CopilotResponse>('/api/copilot', {
        mode: copilotMode,
        message: trimmed,
        history: historySource.slice(-10),
        context: buildCopilotContext(state, effectiveReadiness),
      });
      const assistantId = `a-${Date.now()}`;
      if (data.recommendedAction && isCopilotActionRoute(data.recommendedAction.route)) {
        setCopilotActions((prev) => ({
          ...prev,
          [assistantId]: data.recommendedAction!,
        }));
      }
      await appendChatMessage({
        id: assistantId,
        role: 'assistant',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        meta: modeCfg.metaLabel,
        suggestions:
          Array.isArray(data.followUps) && data.followUps.length > 0
            ? data.followUps.slice(0, 3)
            : undefined,
      });
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'AI Copilot request failed.');
      setCopilotFailedText(trimmed);
    } finally {
      setCopilotSending(false);
    }
  };

  const sendCopilotMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || copilotSending) return;
    setCopilotInput('');
    const nowLabel = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const modeCfg = getModeConfig(copilotMode);

    let historyBefore = state.chatMessages.map((m) => ({
      role: m.role,
      text:
        m.id === 'welcome-1'
          ? buildGreetingMessage(state, effectiveReadiness, copilotMode)
          : m.text,
    }));

    if (state.chatMessages.length === 0) {
      const greetingText = buildGreetingMessage(state, effectiveReadiness, copilotMode);
      await appendChatMessage({
        id: `g-${Date.now()}`,
        role: 'assistant',
        text: greetingText,
        timestamp: nowLabel,
        meta: modeCfg.metaLabel,
        suggestions: modeCfg.suggestedPrompts.slice(0, 2),
      });
      historyBefore = [{ role: 'assistant', text: greetingText }];
    }

    await appendChatMessage({
      id: `u-${Date.now() + 1}`,
      role: 'user',
      text: trimmed,
      timestamp: nowLabel,
    });
    await requestDrawerReply(trimmed, historyBefore);
  };

  const handleCopilotCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopilotCopiedId(id);
      setTimeout(() => setCopilotCopiedId((curr) => (curr === id ? null : curr)), 1500);
    } catch {
      setCopilotCopiedId(null);
    }
  };

  const handleCopilotSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendCopilotMessage(copilotInput);
  };

  const potentialDelta = Math.max(0, state.analysis.projectedScore - effectiveReadiness);

  const renderSkillAction = (item: SkillItem, fallbackColorClass: string) => {
    if (item.actionRoute === 'none') {
      return <span className={`text-label-md ${fallbackColorClass}`}>{item.actionLabel}</span>;
    }
    return (
      <button
        type="button"
        onClick={() =>
          navigate(
            item.actionRoute === 'roadmap'
              ? 'roadmap'
              : item.actionRoute === 'projects'
              ? 'projects'
              : 'resume-builder'
          )
        }
        className="text-left text-label-md text-primary hover:underline cursor-pointer w-fit"
      >
        {item.actionLabel}
      </button>
    );
  };

  return (
    <WorkspaceShell activeNav="analyzer">
      <main className="max-w-7xl w-full mx-auto px-lg lg:px-2xl py-2xl pb-24 flex flex-col gap-2xl">
        {/* Page Heading */}
        <div>
          <h1 className="font-headline text-display-lg text-on-surface mb-xs">
            Let&apos;s Understand Your Career Readiness.
          </h1>
          <p className="font-body text-body-lg text-on-surface-secondary">
            Analyze your resume against your target job and discover your next steps.
          </p>
        </div>

        {/* Row 1: Upload + Job Description */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-stretch">
          {/* Resume Upload Card */}
          <article className="lg:col-span-6 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
            <div className="flex items-center justify-between gap-md flex-wrap">
              <h2 className="font-headline text-headline-md text-on-surface">1. Your Resume</h2>
            </div>

            {/* Tabs: Upload vs Paste */}
            <div
              role="tablist"
              aria-label="Resume input mode"
              className="inline-flex items-center gap-xs p-xs rounded-md bg-surface-subtle border border-outline w-fit"
            >
              <button
                role="tab"
                type="button"
                aria-selected={inputMode === 'upload'}
                onClick={() => setInputMode('upload')}
                className={`px-lg py-xs rounded text-label-md cursor-pointer whitespace-nowrap ${
                  inputMode === 'upload'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-subtle hover:text-on-surface'
                }`}
              >
                Upload File
              </button>
              <button
                role="tab"
                type="button"
                aria-selected={inputMode === 'paste'}
                onClick={() => setInputMode('paste')}
                className={`px-lg py-xs rounded text-label-md cursor-pointer whitespace-nowrap ${
                  inputMode === 'paste'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-subtle hover:text-on-surface'
                }`}
              >
                Paste Resume Text
              </button>
            </div>

            {inputMode === 'upload' ? (
              <div className="flex flex-col gap-md flex-1">
                {cloudinaryStatus === 'unconfigured' && (
                  <div className="p-sm rounded-md bg-warning-soft border border-warning/30 text-on-warning-soft text-body-sm">
                    Cloudinary PDF storage is not configured yet. Add{' '}
                    <strong>CLOUDINARY_CLOUD_NAME</strong>, <strong>CLOUDINARY_API_KEY</strong>, and{' '}
                    <strong>CLOUDINARY_API_SECRET</strong> in Settings &gt; Secrets to enable cloud PDF storage.
                  </div>
                )}
                {cloudinaryStatus === 'unreachable' && (
                  <div className="p-sm rounded-md bg-warning-soft border border-warning/30 text-on-warning-soft text-body-sm">
                    The backend PDF upload API (<code>/api/resumes/status</code>) is unreachable on this URL.
                    Make sure your server is running and redeployed with the latest backend routes (static-only hosts like plain Vercel dist deploys do not run Express routes).
                  </div>
                )}
                {cloudinaryStatus === 'auth_error' && (
                  <div className="p-sm rounded-md bg-warning-soft border border-warning/30 text-on-warning-soft text-body-sm">
                    Your sign-in session could not be verified for PDF storage. Please sign out and sign in with Google again.
                  </div>
                )}

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!uploading) setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => void handleDrop(e)}
                  className={`border-2 border-dashed rounded-lg p-xl flex flex-col items-center justify-center text-center gap-sm cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-primary bg-primary-soft/40'
                      : 'border-outline-strong bg-surface hover:border-primary'
                  }`}
                >
                  <span className="w-10 h-10 rounded-full bg-primary-soft text-on-primary-soft flex items-center justify-center">
                    <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                      upload_file
                    </span>
                  </span>
                  <p className="font-body text-label-lg text-on-surface">
                    {uploading
                      ? `Uploading ${selectedFileInfo?.name ?? 'resume'}...`
                      : 'Drag & drop your resume PDF here'}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-secondary">
                    PDF stored securely in Cloudinary (max 10 MB) • DOCX &amp; TXT text extraction supported (max 5 MB)
                  </p>
                  {selectedFileInfo && uploading && (
                    <p className="font-body text-label-sm text-primary">
                      {selectedFileInfo.name} ({formatFileSize(selectedFileInfo.size)}) • {uploadProgress}%
                    </p>
                  )}
                  <span className="mt-xs px-lg py-xs rounded-md bg-surface-card border border-outline text-label-md text-on-surface">
                    {uploading ? `Uploading ${uploadProgress}%` : 'Browse Files'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf,.docx,.txt"
                    disabled={uploading}
                    onChange={(e) => void handleFileChange(e)}
                    className="sr-only"
                  />
                </label>

                {uploading && (
                  <div className="flex flex-col gap-xs" aria-live="polite">
                    <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-200"
                        style={{ width: `${Math.max(4, uploadProgress)}%` }}
                      />
                    </div>
                    <span className="text-label-sm text-on-surface-secondary">
                      {uploadProgress < 95
                        ? `Uploading PDF securely (${uploadProgress}%)...`
                        : 'Finalizing cloud storage & text extraction...'}
                    </span>
                  </div>
                )}

                {uploadSuccess && (
                  <div className="p-sm rounded-md bg-success-soft text-on-success-soft text-body-sm flex items-start gap-xs">
                    <span className="material-symbols-outlined text-[16px] mt-0.5 shrink-0" aria-hidden="true">
                      check_circle
                    </span>
                    <span>{uploadSuccess}</span>
                  </div>
                )}

                {uploadError && (
                  <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm flex items-start gap-xs">
                    <span className="material-symbols-outlined text-[16px] mt-0.5 shrink-0" aria-hidden="true">
                      error
                    </span>
                    <span>{uploadError}</span>
                  </div>
                )}

                {state.resumeFileName && (
                  <div className="p-md rounded-md bg-surface border border-outline flex flex-col gap-sm">
                    <div className="flex items-center justify-between gap-md flex-wrap">
                      <div className="flex items-center gap-md min-w-0">
                        <span className="w-9 h-9 rounded-md bg-success-soft text-on-success-soft flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                            {activeSavedResume?.publicId ? 'picture_as_pdf' : 'description'}
                          </span>
                        </span>
                        <div className="min-w-0">
                          <p className="font-body text-label-lg text-on-surface truncate">
                            {state.resumeFileName}
                          </p>
                          <p className="font-body text-body-sm text-on-surface-secondary truncate">
                            {state.resumeFileMeta}
                            {activeSavedResume?.uploadedAtLabel
                              ? ` • ${activeSavedResume.uploadedAtLabel}`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-xs flex-wrap shrink-0">
                        {activeSavedResume?.publicId && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewResume(activeSavedResume)}
                              className="inline-flex items-center gap-1 px-sm py-xs rounded text-label-md text-primary hover:bg-primary-soft cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                visibility
                              </span>
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              disabled={downloadingId === activeSavedResume.id}
                              onClick={() => void handleDownloadSaved(activeSavedResume)}
                              className="inline-flex items-center gap-1 px-sm py-xs rounded text-label-md text-on-surface-secondary hover:bg-surface-subtle cursor-pointer disabled:opacity-60"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                download
                              </span>
                              <span>{downloadingId === activeSavedResume.id ? '...' : 'Download'}</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => handleTriggerReplace(activeSavedResume?.id)}
                          className="px-sm py-xs rounded text-label-md text-primary hover:bg-primary-soft cursor-pointer disabled:opacity-60"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === (activeSavedResume?.id ?? 'active')}
                          onClick={() =>
                            void (activeSavedResume
                              ? handleDeleteSaved(activeSavedResume.id)
                              : deleteResume())
                          }
                          className="px-sm py-xs rounded text-label-md text-on-error-soft hover:bg-error-soft cursor-pointer disabled:opacity-60"
                        >
                          {deletingId === activeSavedResume?.id ? 'Removing...' : 'Remove'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {state.savedResumes.length > 1 && (
                  <div className="pt-xs border-t border-outline flex flex-col gap-xs">
                    <span className="text-label-sm text-on-surface-secondary uppercase tracking-wide">
                      Previously Uploaded Resumes ({state.savedResumes.length})
                    </span>
                    <div className="flex flex-col gap-xs max-h-40 overflow-y-auto pr-1">
                      {state.savedResumes.map((rec) => {
                        const isSelected = rec.id === activeSavedResume?.id;
                        return (
                          <div
                            key={rec.id}
                            className={`px-sm py-xs rounded-md border flex items-center justify-between gap-sm text-body-sm ${
                              isSelected
                                ? 'bg-primary-soft/50 border-primary/40'
                                : 'bg-surface border-outline'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => void selectSavedResume(rec.id)}
                              className="min-w-0 flex-1 text-left flex items-center gap-xs cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px] text-primary shrink-0" aria-hidden="true">
                                {rec.publicId ? 'picture_as_pdf' : 'description'}
                              </span>
                              <span className="truncate font-medium text-on-surface">
                                {rec.fileName}
                              </span>
                              <span className="text-label-sm text-on-surface-muted shrink-0">
                                {rec.fileSize ? formatFileSize(rec.fileSize) : ''}
                              </span>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              {rec.publicId && (
                                <>
                                  <button
                                    type="button"
                                    aria-label={`Preview ${rec.fileName}`}
                                    onClick={() => setPreviewResume(rec)}
                                    className="p-1 rounded hover:bg-surface-subtle text-primary cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                      visibility
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Download ${rec.fileName}`}
                                    disabled={downloadingId === rec.id}
                                    onClick={() => void handleDownloadSaved(rec)}
                                    className="p-1 rounded hover:bg-surface-subtle text-on-surface-secondary cursor-pointer disabled:opacity-50"
                                  >
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                      download
                                    </span>
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                aria-label={`Delete ${rec.fileName}`}
                                disabled={deletingId === rec.id}
                                onClick={() => void handleDeleteSaved(rec.id)}
                                className="p-1 rounded hover:bg-error-soft text-on-error-soft cursor-pointer disabled:opacity-50"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  delete
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-md flex-1">
                <textarea
                  rows={6}
                  value={state.resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  className="w-full flex-1 rounded-md border border-outline bg-surface-card text-on-surface text-body-sm p-md focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-soft"
                  placeholder="Paste your resume text here..."
                />
              </div>
            )}
          </article>

          {/* Job Description Card */}
          <article className="lg:col-span-6 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
            <div className="flex items-center justify-between gap-md flex-wrap">
              <h2 className="font-headline text-headline-md text-on-surface">
                2. Target Job Description
              </h2>
              <select
                value={state.targetRole}
                onChange={(e) => setTargetRole(e.target.value as TargetRole)}
                className="rounded-md border border-outline bg-surface-card text-on-surface text-label-md py-xs pl-md pr-xl focus:border-primary cursor-pointer"
              >
                {TARGET_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex flex-col gap-xs flex-1">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <span className="font-body text-label-md text-on-surface-secondary">
                  Paste or generate job description
                </span>
                <div className="flex items-center gap-sm flex-wrap">
                  <button
                    type="button"
                    disabled={generatingJd || !state.resumeText.trim()}
                    onClick={() => void handleGenerateJdFromResume()}
                    className="inline-flex items-center gap-1 px-sm py-0.5 rounded-md bg-primary-soft text-on-primary-soft hover:bg-primary hover:text-on-primary text-label-sm cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      auto_awesome
                    </span>
                    <span>{generatingJd ? 'Generating...' : 'Suggest from Resume'}</span>
                  </button>
                  {state.jobDescription.trim() !== SAMPLE_JDS[state.targetRole].trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setJdMeta(null);
                        setJdError(null);
                        setJobDescription(SAMPLE_JDS[state.targetRole]);
                      }}
                      className="font-body text-label-sm text-on-surface-secondary hover:text-primary hover:underline cursor-pointer"
                    >
                      Load sample JD
                    </button>
                  )}
                </div>
              </div>
              <textarea
                rows={6}
                value={state.jobDescription}
                onChange={(e) => {
                  setJobDescription(e.target.value);
                  if (jdMeta) setJdMeta(null);
                }}
                placeholder="Click 'Suggest from Resume' to draft a targeted job description based on your resume, or paste one here..."
                className="w-full flex-1 rounded-md border border-outline bg-surface-card text-on-surface text-body-sm p-md focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-soft"
              />
            </label>

            {jdMeta && (
              <div className="p-sm rounded-md bg-primary-soft border border-outline text-body-sm text-on-primary-soft flex flex-col gap-xs">
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <span className="font-medium">
                    Tailored from your resume: {jdMeta.rationale}
                  </span>
                  {jdMeta.suggestedRole !== state.targetRole && (
                    <button
                      type="button"
                      onClick={() => setTargetRole(jdMeta.suggestedRole)}
                      className="px-sm py-0.5 rounded-full bg-surface-card border border-primary/30 text-primary text-label-sm hover:bg-primary hover:text-on-primary cursor-pointer whitespace-nowrap"
                    >
                      Switch role to {jdMeta.suggestedRole}
                    </button>
                  )}
                </div>
                {jdMeta.matchedHighlights.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-label-sm text-on-surface-secondary">Based on:</span>
                    {jdMeta.matchedHighlights.map((skill) => (
                      <span
                        key={skill}
                        className="px-sm py-0.5 rounded-full bg-surface-card text-on-surface text-label-sm border border-outline"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {jdError && (
              <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm">
                {jdError}
              </div>
            )}

            {analysisError && (
              <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm">
                {analysisError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-md pt-xs">
              <span className="font-body text-body-sm text-on-surface-secondary">
                {analysisStatus}
              </span>
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void handleAnalyze()}
                className="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-sm px-xl py-md rounded-md bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  auto_awesome
                </span>
                <span className="font-body text-label-lg">
                  {analyzing ? 'Analyzing...' : 'Analyze My Resume'}
                </span>
              </button>
            </div>
          </article>
        </section>

        {/* Row 2: Readiness Score + Explainable Fit Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-stretch">
          {/* Readiness Score Card */}
          <article className="lg:col-span-5 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col justify-between gap-lg">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-on-surface">
                Job Readiness Score
              </h2>
              <span className="px-md py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm tabular-nums whitespace-nowrap">
                +{potentialDelta}% Potential
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-xl py-sm">
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <svg className="w-36 h-36 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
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
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-headline text-display-lg text-on-surface tabular-nums">
                    {effectiveReadiness}%
                  </span>
                  <span className="font-body text-label-sm text-on-surface-secondary">Current</span>
                </div>
              </div>

              <div className="flex flex-col gap-md flex-1 w-full">
                <div className="p-md rounded-md bg-surface border border-outline flex items-center justify-between">
                  <span className="font-body text-body-sm text-on-surface-secondary">
                    Current Readiness
                  </span>
                  <span className="font-headline text-headline-sm text-on-surface tabular-nums">
                    {effectiveReadiness}%
                  </span>
                </div>
                <div className="p-md rounded-md bg-primary-soft flex items-center justify-between">
                  <span className="font-body text-body-sm text-on-primary-soft">
                    Projected Readiness
                  </span>
                  <span className="font-headline text-headline-sm text-on-primary-soft tabular-nums">
                    {state.analysis.projectedScore}%
                  </span>
                </div>
                <div className="p-md rounded-md bg-success-soft flex items-center justify-between">
                  <span className="font-body text-body-sm text-on-success-soft">
                    Potential Improvement
                  </span>
                  <span className="font-headline text-headline-sm text-on-success-soft tabular-nums">
                    +{potentialDelta}%
                  </span>
                </div>
              </div>
            </div>

            <p className="font-body text-body-sm text-on-surface-secondary pt-md border-t border-outline">
              Baseline semantic score ({readiness.baseScore}%) + unique verified project skills (+
              {readiness.verifiedSkillBonus}%) = <strong>{readiness.currentScore}%</strong>.
              Completing a course tracks learning only and does not increase this score. Readiness
              is an evidence indicator—never a hiring probability.
            </p>
          </article>

          {/* Explainable Fit Breakdown */}
          <article className="lg:col-span-7 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col justify-between gap-lg">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface mb-xs">
                Explainable Fit Breakdown
              </h2>
              <p className="font-body text-body-sm text-on-surface-secondary">
                How your current resume performs across four hiring signals.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-lg">
              <div>
                <div className="flex justify-between items-center mb-xs">
                  <span className="font-body text-label-lg text-on-surface">Core Skills</span>
                  <span className="font-body text-label-lg text-primary tabular-nums">
                    {effectiveBreakdown.coreSkills.score}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden mb-xs">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-500"
                    style={{ width: `${effectiveBreakdown.coreSkills.score}%` }}
                  />
                </div>
                <p className="font-body text-body-sm text-on-surface-secondary">
                  {effectiveBreakdown.coreSkills.note}
                </p>
              </div>

              <div>
                <div className="flex justify-between items-center mb-xs">
                  <span className="font-body text-label-lg text-on-surface">
                    Experience Relevance
                  </span>
                  <span className="font-body text-label-lg text-on-secondary-soft tabular-nums">
                    {effectiveBreakdown.experienceRelevance.score}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden mb-xs">
                  <div
                    className="h-full bg-secondary rounded-full transition-all duration-500"
                    style={{ width: `${effectiveBreakdown.experienceRelevance.score}%` }}
                  />
                </div>
                <p className="font-body text-body-sm text-on-surface-secondary">
                  {effectiveBreakdown.experienceRelevance.note}
                </p>
              </div>

              <div>
                <div className="flex justify-between items-center mb-xs">
                  <span className="font-body text-label-lg text-on-surface">
                    Projects &amp; Proof
                  </span>
                  <span className="font-body text-label-lg text-on-warning-soft tabular-nums">
                    {effectiveBreakdown.projectsProof.score}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden mb-xs">
                  <div
                    className="h-full bg-warning rounded-full transition-all duration-500"
                    style={{ width: `${effectiveBreakdown.projectsProof.score}%` }}
                  />
                </div>
                <p className="font-body text-body-sm text-on-surface-secondary">
                  {effectiveBreakdown.projectsProof.note}
                </p>
              </div>

              <div>
                <div className="flex justify-between items-center mb-xs">
                  <span className="font-body text-label-lg text-on-surface">ATS Alignment</span>
                  <span className="font-body text-label-lg text-on-success-soft tabular-nums">
                    {effectiveBreakdown.atsAlignment.score}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden mb-xs">
                  <div
                    className="h-full bg-success rounded-full transition-all duration-500"
                    style={{ width: `${effectiveBreakdown.atsAlignment.score}%` }}
                  />
                </div>
                <p className="font-body text-body-sm text-on-surface-secondary">
                  {effectiveBreakdown.atsAlignment.note}
                </p>
              </div>
            </div>
          </article>
        </section>

        {/* Row 3: Four-Tier Skill Matrix */}
        <section id="skill-matrix" className="flex flex-col gap-lg scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div>
              <h2 className="font-headline text-headline-lg text-on-surface">
                Four-Tier Skill Matrix
              </h2>
              <p className="font-body text-body-md text-on-surface-secondary">
                Every skill is categorized by actual evidence in your resume.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('roadmap')}
              className="inline-flex items-center gap-xs text-label-lg text-primary hover:underline cursor-pointer"
            >
              <span>Close gaps in Learning Roadmap</span>
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-xl items-stretch">
            {/* MATCHED */}
            <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" />
                  MATCHED ({state.analysis.skills.matched.length})
                </span>
                <span className="text-body-sm text-on-surface-secondary">Verified in resume</span>
              </div>
              <div className="flex flex-col gap-md">
                {state.analysis.skills.matched.map((item) => (
                  <div
                    key={item.name}
                    className="p-md rounded-md bg-surface border border-outline flex flex-col gap-xs"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-headline text-headline-sm text-on-surface">
                        {item.name}
                      </span>
                      <span className="text-label-sm text-on-success-soft bg-success-soft px-sm py-xs rounded-full shrink-0">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-body-sm text-on-surface-secondary">
                      <strong>Evidence:</strong> {item.evidence}
                    </p>
                    <p className="text-body-sm text-on-surface-secondary">
                      <strong>AI Note:</strong> {item.note}
                    </p>
                    {renderSkillAction(item, 'text-on-success-soft')}
                  </div>
                ))}
              </div>
            </article>

            {/* TRANSFERABLE */}
            <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-secondary-soft text-on-secondary-soft text-label-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                  TRANSFERABLE ({state.analysis.skills.transferable.length})
                </span>
                <span className="text-body-sm text-on-surface-secondary">Bridgeable experience</span>
              </div>
              <div className="flex flex-col gap-md">
                {state.analysis.skills.transferable.map((item) => (
                  <div
                    key={item.name}
                    className="p-md rounded-md bg-surface border border-outline flex flex-col gap-xs"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-headline text-headline-sm text-on-surface">
                        {item.name}
                      </span>
                      <span className="text-label-sm text-on-secondary-soft bg-secondary-soft px-sm py-xs rounded-full shrink-0">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-body-sm text-on-surface-secondary">
                      <strong>Evidence:</strong> {item.evidence}
                    </p>
                    <p className="text-body-sm text-on-surface-secondary">
                      <strong>AI Note:</strong> {item.note}
                    </p>
                    {renderSkillAction(item, 'text-on-secondary-soft')}
                  </div>
                ))}
              </div>
            </article>

            {/* WEAK */}
            <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-warning-soft text-on-warning-soft text-label-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-warning" />
                  WEAK ({state.analysis.skills.weak.length})
                </span>
                <span className="text-body-sm text-on-surface-secondary">Needs project proof</span>
              </div>
              <div className="flex flex-col gap-md">
                {state.analysis.skills.weak.map((item) => (
                  <div
                    key={item.name}
                    className="p-md rounded-md bg-surface border border-outline flex flex-col gap-xs"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-headline text-headline-sm text-on-surface">
                        {item.name}
                      </span>
                      <span className="text-label-sm text-on-warning-soft bg-warning-soft px-sm py-xs rounded-full shrink-0">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-body-sm text-on-surface-secondary">
                      <strong>Evidence:</strong> {item.evidence}
                    </p>
                    <p className="text-body-sm text-on-surface-secondary">
                      <strong>AI Note:</strong> {item.note}
                    </p>
                    {item.importance && (
                      <p className="text-body-sm text-on-surface-secondary">
                        <strong>Importance:</strong> {item.importance}
                      </p>
                    )}
                    {item.recommendedImprovement && (
                      <p className="text-body-sm text-on-surface-secondary">
                        <strong>Next Step:</strong> {item.recommendedImprovement}
                      </p>
                    )}
                    {renderSkillAction(item, 'text-on-warning-soft')}
                  </div>
                ))}
              </div>
            </article>

            {/* MISSING */}
            <article className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-error-soft text-on-error-soft text-label-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-error" />
                  MISSING ({state.analysis.skills.missing.length})
                </span>
                <span className="text-body-sm text-on-surface-secondary">
                  Required by target role
                </span>
              </div>
              <div className="flex flex-col gap-md">
                {state.analysis.skills.missing.map((item) => (
                  <div
                    key={item.name}
                    className="p-md rounded-md bg-surface border border-outline flex flex-col gap-xs"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-headline text-headline-sm text-on-surface">
                        {item.name}
                      </span>
                      <span className="text-label-sm text-on-error-soft bg-error-soft px-sm py-xs rounded-full shrink-0">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-body-sm text-on-surface-secondary">
                      <strong>Why it matters:</strong> {item.evidence}
                    </p>
                    {item.importance && (
                      <p className="text-body-sm text-on-surface-secondary">
                        <strong>Importance:</strong> {item.importance}
                      </p>
                    )}
                    {item.recommendedImprovement && (
                      <p className="text-body-sm text-on-surface-secondary">
                        <strong>Recommended:</strong> {item.recommendedImprovement}
                      </p>
                    )}
                    {renderSkillAction(item, 'text-on-error-soft')}
                  </div>
                ))}
              </div>
            </article>
          </div>
        </section>

        {/* Row 4: Resume Authenticity Translator & Fit Summary */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-stretch">
          <article className="lg:col-span-7 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-lg">
            <div className="flex flex-wrap items-center justify-between gap-md">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Make Your Experience Speak Better.
                </h2>
                <p className="font-body text-body-sm text-on-surface-secondary">
                  Strengthen weak phrasing without fabricating roles, tools, or metrics.
                </p>
              </div>
              <span className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-warning-soft text-on-warning-soft text-label-sm">
                <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                  shield
                </span>
                <span>Authentic Reframing — No Invented Experience</span>
              </span>
            </div>

            <label className="flex flex-col gap-xs">
              <span className="text-label-sm text-on-surface-secondary">
                Choose a resume sentence to rewrite
              </span>
              <select
                value={selectedOriginalBullet}
                onChange={(e) => setSelectedOriginalBullet(e.target.value)}
                className="w-full rounded-md border border-outline bg-surface text-on-surface text-body-sm px-md py-sm focus:border-primary focus:outline-none"
              >
                {candidateSentences.map((sentence) => (
                  <option key={sentence} value={sentence}>
                    {sentence.length > 100 ? `${sentence.slice(0, 100)}…` : sentence}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
              <div className="p-lg rounded-md bg-surface border border-outline flex flex-col gap-xs">
                <span className="font-body text-label-sm text-on-surface-secondary">
                  ORIGINAL BULLET
                </span>
                <p className="font-body text-body-md text-on-surface-secondary">
                  &ldquo;{selectedOriginalBullet}&rdquo;
                </p>
              </div>
              <div className="p-lg rounded-md bg-primary-soft border border-outline flex flex-col gap-xs">
                <span className="font-body text-label-sm text-on-primary-soft">
                  AUTHENTICALLY IMPROVED
                </span>
                {editingBullet ? (
                  <textarea
                    rows={3}
                    value={draftImprovedBullet}
                    onChange={(e) => setDraftImprovedBullet(e.target.value)}
                    className="w-full rounded-md border border-primary bg-surface-card text-on-surface text-body-sm p-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                ) : (
                  <p className="font-body text-body-md text-on-primary-soft">
                    &ldquo;{draftImprovedBullet}&rdquo;
                  </p>
                )}
              </div>
            </div>

            {state.preferences.authenticGuardrails && draftImprovedBullet.trim() && (
              rewriteCheck.isClean ? (
                <div className="p-sm rounded-md bg-success-soft text-on-success-soft text-body-sm inline-flex items-center gap-xs w-fit">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    verified_user
                  </span>
                  <span>Fact-check passed: no unverified numbers or tools detected.</span>
                </div>
              ) : (
                <div className="p-sm rounded-md bg-warning-soft border border-warning/30 text-on-warning-soft text-body-sm flex flex-col gap-1">
                  <div className="inline-flex items-center gap-xs font-semibold">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      warning
                    </span>
                    <span>Authenticity Fact-Check Alert</span>
                  </div>
                  {rewriteCheck.warnings.map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </div>
              )
            )}

            {rewriteError && (
              <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm">
                {rewriteError}
              </div>
            )}

            {state.acceptedSuggestion && (
              <div className="p-md rounded-md bg-success-soft text-on-success-soft text-body-sm flex items-center justify-between gap-sm flex-wrap">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                    check_circle
                  </span>
                  <span>Suggestion saved to your Resume Builder draft.</span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('resume-builder')}
                  className="font-semibold underline cursor-pointer"
                >
                  Open Resume Builder
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-md pt-xs">
              <button
                type="button"
                onClick={() => {
                  setEditingBullet(false);
                  void acceptReframing(draftImprovedBullet);
                }}
                className="px-lg py-sm rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer"
              >
                Accept Suggestion
              </button>
              <button
                type="button"
                onClick={() => setEditingBullet((prev) => !prev)}
                className="px-lg py-sm rounded-md bg-surface-card border border-outline text-on-surface hover:bg-surface-subtle text-label-lg cursor-pointer"
              >
                {editingBullet ? 'Preview' : 'Edit'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingBullet(false);
                  rejectReframing(selectedOriginalBullet);
                }}
                className="px-lg py-sm rounded-md bg-surface-card border border-outline text-on-error-soft hover:bg-error-soft text-label-lg cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={rewriting}
                onClick={() => void handleGenerateRewrite()}
                className="px-lg py-sm rounded-md bg-surface-subtle text-on-primary-soft hover:bg-primary-soft text-label-md cursor-pointer disabled:opacity-60"
              >
                {rewriting ? 'Reframing...' : 'Refresh with AI'}
              </button>
            </div>
          </article>

          {/* Fit Summary */}
          <article className="lg:col-span-5 bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              Why You Are or Aren&apos;t a Strong Fit.
            </h2>
            <ul className="flex flex-col gap-md text-body-sm text-on-surface-secondary">
              <li className="flex items-start gap-sm">
                <span
                  className="material-symbols-outlined text-on-success-soft text-headline-sm shrink-0"
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <span>
                  <strong className="text-on-surface">Strongest qualifications:</strong>{' '}
                  {state.analysis.fitSummary.strongest}
                </span>
              </li>
              <li className="flex items-start gap-sm">
                <span
                  className="material-symbols-outlined text-on-secondary-soft text-headline-sm shrink-0"
                  aria-hidden="true"
                >
                  swap_horiz
                </span>
                <span>
                  <strong className="text-on-surface">Transferable skills:</strong>{' '}
                  {state.analysis.fitSummary.transferable}
                </span>
              </li>
              <li className="flex items-start gap-sm">
                <span
                  className="material-symbols-outlined text-on-error-soft text-headline-sm shrink-0"
                  aria-hidden="true"
                >
                  error
                </span>
                <span>
                  <strong className="text-on-surface">Important skill gaps:</strong>{' '}
                  {state.analysis.fitSummary.gaps}
                </span>
              </li>
              <li className="flex items-start gap-sm">
                <span
                  className="material-symbols-outlined text-primary text-headline-sm shrink-0"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
                <span>
                  <strong className="text-on-surface">Recommended next steps:</strong>{' '}
                  {state.analysis.fitSummary.nextSteps}
                </span>
              </li>
            </ul>
          </article>
        </section>
      </main>

      {/* Floating AI Career Copilot Button */}
      <button
        type="button"
        aria-label="Open SkillBridge AI Copilot"
        onClick={() => setDrawerOpen(true)}
        className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-sm px-lg py-md rounded-full bg-primary text-on-primary shadow-lg hover:bg-primary-hover transition-transform hover:scale-105 cursor-pointer"
      >
        <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
          auto_awesome
        </span>
        <span className="font-body text-label-lg">AI Copilot</span>
      </button>

      {/* Slide-Over Copilot Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-on-surface/30"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-full max-w-md bg-surface-card border-l border-outline shadow-2xl flex flex-col h-full">
            <div className="p-lg border-b border-outline flex flex-col gap-sm">
              <div className="flex items-center justify-between gap-md">
                <div>
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    SkillBridge AI Copilot
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-secondary">
                    Connected to Resume + {state.targetRole} + Roadmap
                  </p>
                </div>
                <div className="flex items-center gap-xs">
                  <button
                    type="button"
                    aria-label="Open full AI Copilot page"
                    title="Open full chat"
                    onClick={() => {
                      setDrawerOpen(false);
                      navigate('copilot');
                    }}
                    className="w-9 h-9 rounded-md border border-outline flex items-center justify-center text-on-surface-secondary hover:bg-surface-subtle cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      open_in_full
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close Copilot"
                    onClick={() => setDrawerOpen(false)}
                    className="w-9 h-9 rounded-md border border-outline flex items-center justify-center text-on-surface-secondary hover:bg-surface-subtle cursor-pointer"
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="Copilot mode">
                {COPILOT_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={copilotMode === m.id}
                    onClick={() => setCopilotMode(m.id)}
                    className={
                      copilotMode === m.id
                        ? 'px-sm py-0.5 rounded-full bg-primary text-on-primary text-label-sm cursor-pointer'
                        : 'px-sm py-0.5 rounded-full bg-surface border border-outline text-on-surface-secondary text-label-sm hover:border-primary cursor-pointer'
                    }
                  >
                    {m.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div
              ref={drawerMsgsRef}
              className="flex-1 p-lg overflow-y-auto flex flex-col gap-md bg-surface"
            >
              {state.chatMessages.length === 0 && (
                <div className="flex flex-col gap-xs max-w-[92%]">
                  <div className="p-md rounded-lg bg-surface-card border border-outline flex flex-col gap-xs">
                    <ChatMarkdown
                      content={buildGreetingMessage(state, effectiveReadiness, copilotMode)}
                      compact
                    />
                  </div>
                  <span className="text-[11px] text-on-surface-muted px-0.5">
                    {getModeConfig(copilotMode).metaLabel}
                  </span>
                </div>
              )}
              {state.chatMessages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div
                      key={msg.id}
                      className="p-md rounded-lg bg-primary text-on-primary text-body-sm self-end max-w-[85%] whitespace-pre-wrap"
                    >
                      {msg.text}
                    </div>
                  );
                }
                const recAction = copilotActions[msg.id];
                const displayText =
                  msg.id === 'welcome-1'
                    ? buildGreetingMessage(state, effectiveReadiness, copilotMode)
                    : msg.text;
                return (
                  <div key={msg.id} className="flex flex-col gap-xs max-w-[92%]">
                    <div className="p-md rounded-lg bg-surface-card border border-outline flex flex-col gap-xs">
                      <ChatMarkdown content={displayText} compact />
                      {recAction && (
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerOpen(false);
                            navigate(recAction.route);
                          }}
                          className="mt-1 self-start inline-flex items-center gap-1 px-sm py-0.5 rounded-md bg-primary-soft text-on-primary-soft hover:bg-primary hover:text-on-primary text-label-sm cursor-pointer transition-colors"
                        >
                          <span
                            className="material-symbols-outlined text-[14px]"
                            aria-hidden="true"
                          >
                            {ACTION_ROUTE_ICONS[recAction.route] ?? 'arrow_forward'}
                          </span>
                          <span>{recAction.label}</span>
                        </button>
                      )}
                    </div>
                    {msg.suggestions && msg.suggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {msg.suggestions.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            disabled={copilotSending}
                            onClick={() => void sendCopilotMessage(suggestion)}
                            className="px-sm py-0.5 rounded-full bg-primary-soft text-on-primary-soft text-label-sm hover:bg-surface-subtle cursor-pointer disabled:opacity-60 text-left"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-on-surface-muted px-0.5">
                      <span>{msg.meta ?? 'SkillBridge AI Copilot'}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopilotCopy(msg.id, displayText)}
                        className="inline-flex items-center gap-0.5 hover:text-on-surface cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          {copilotCopiedId === msg.id ? 'check' : 'content_copy'}
                        </span>
                        <span>{copilotCopiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
              {state.chatMessages.length <= 3 && (
                <div className="flex flex-wrap gap-xs">
                  {getModeConfig(copilotMode).suggestedPrompts.slice(0, 2).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={copilotSending}
                      onClick={() => void sendCopilotMessage(prompt)}
                      className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-md hover:bg-surface-subtle cursor-pointer text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
              {copilotSending && (
                <div className="p-md rounded-lg bg-surface-card border border-outline text-body-sm text-on-surface-secondary w-fit inline-flex items-center gap-xs">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:120ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:240ms]" />
                  </span>
                  <span>Thinking...</span>
                </div>
              )}
              {copilotError && (
                <div className="p-sm rounded-md bg-error-soft text-on-error-soft text-body-sm flex items-center justify-between gap-sm">
                  <span>{copilotError}</span>
                  {copilotFailedText && (
                    <button
                      type="button"
                      disabled={copilotSending}
                      onClick={() =>
                        void requestDrawerReply(
                          copilotFailedText,
                          state.chatMessages
                            .slice(0, Math.max(0, state.chatMessages.length - 1))
                            .map((m) => ({ role: m.role, text: m.text }))
                        )
                      }
                      className="px-sm py-0.5 rounded bg-error text-on-primary text-label-sm cursor-pointer shrink-0"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}
            </div>

            <form
              onSubmit={handleCopilotSubmit}
              className="p-md border-t border-outline flex items-center gap-sm bg-surface-card"
            >
              <input
                type="text"
                value={copilotInput}
                onChange={(e) => setCopilotInput(e.target.value)}
                placeholder={getModeConfig(copilotMode).placeholder}
                className="min-w-0 flex-1 rounded-md border border-outline bg-surface text-on-surface text-body-sm px-md py-sm focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <button
                type="submit"
                disabled={copilotSending || !copilotInput.trim()}
                className="px-md py-sm rounded-md bg-primary text-on-primary text-label-md hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
              >
                Send
              </button>
            </form>
          </aside>
        </div>
      )}

      <PdfPreviewModal
        resume={previewResume}
        onClose={() => setPreviewResume(null)}
      />
    </WorkspaceShell>
  );
}
