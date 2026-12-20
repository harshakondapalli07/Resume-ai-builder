import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ChatMarkdown } from '../components/ChatMarkdown';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useApp } from '../context/AppContext';
import { authedFetch } from '../lib/api';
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

interface FailedSendState {
  text: string;
  mode: CopilotMode;
}

export function AICareerCopilot() {
  const { state, effectiveReadiness, appendChatMessage, clearChatMessages, navigate } = useApp();
  const [mode, setMode] = useState<CopilotMode>('coach');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedSend, setFailedSend] = useState<FailedSendState | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exported, setExported] = useState(false);
  const [actionsByMsgId, setActionsByMsgId] = useState<Record<string, CopilotRecommendedAction>>(
    {}
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeMode = getModeConfig(mode);
  const activeProject =
    state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0];
  const completedCoursesCount = state.roadmapCourses.filter((c) =>
    state.completedCourseIds.includes(c.id)
  ).length;
  const activeMilestonesDone = activeProject?.milestones.filter((m) => m.completed).length ?? 0;
  const activeMilestonesTotal = activeProject?.milestones.length ?? 0;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [state.chatMessages.length, sending, error]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  const requestCopilotReply = async (
    text: string,
    targetMode: CopilotMode,
    historySource: { role: 'user' | 'assistant'; text: string }[]
  ) => {
    setError(null);
    setFailedSend(null);
    setSending(true);
    const modeCfg = getModeConfig(targetMode);

    try {
      const data = await authedFetch<CopilotResponse>('/api/copilot', {
        mode: targetMode,
        message: text,
        history: historySource.slice(-10),
        context: buildCopilotContext(state, effectiveReadiness),
      });

      const assistantId = `a-${Date.now()}`;
      if (data.recommendedAction && isCopilotActionRoute(data.recommendedAction.route)) {
        setActionsByMsgId((prev) => ({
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
      setError(err instanceof Error ? err.message : 'Unable to reach SkillBridge AI Copilot.');
      setFailedSend({ text, mode: targetMode });
    } finally {
      setSending(false);
    }
  };

  const sendQuestion = async (rawText: string, overrideMode?: CopilotMode) => {
    const text = rawText.trim();
    if (!text || sending) return;
    const chosenMode = overrideMode ?? mode;
    const modeCfg = getModeConfig(chosenMode);
    setInput('');
    const timeLabel = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

    let historyBefore = state.chatMessages.map((m) => ({
      role: m.role,
      text:
        m.id === 'welcome-1'
          ? buildGreetingMessage(state, effectiveReadiness, chosenMode)
          : m.text,
    }));

    // If chat was cleared/empty, persist the personalized greeting first so it sits above the user's message
    if (state.chatMessages.length === 0) {
      const greetingText = buildGreetingMessage(state, effectiveReadiness, chosenMode);
      await appendChatMessage({
        id: `g-${Date.now()}`,
        role: 'assistant',
        text: greetingText,
        timestamp: timeLabel,
        meta: modeCfg.metaLabel,
        suggestions: modeCfg.suggestedPrompts.slice(0, 3),
      });
      historyBefore = [{ role: 'assistant', text: greetingText }];
    }

    await appendChatMessage({
      id: `u-${Date.now() + 1}`,
      role: 'user',
      text,
      timestamp: timeLabel,
    });

    await requestCopilotReply(text, chosenMode, historyBefore);
  };

  const handleRetry = async () => {
    if (!failedSend || sending) return;
    const historyWithoutLastUser = state.chatMessages
      .slice(0, Math.max(0, state.chatMessages.length - 1))
      .map((m) => ({ role: m.role, text: m.text }));
    await requestCopilotReply(failedSend.text, failedSend.mode, historyWithoutLastUser);
  };

  const handleEditFailed = () => {
    if (!failedSend) return;
    setInput(failedSend.text);
    setError(null);
    setFailedSend(null);
    textareaRef.current?.focus();
  };

  const handleRegenerate = async (assistantIndex: number) => {
    if (sending) return;
    let prevUserText: string | null = null;
    let prevUserIndex = -1;
    for (let i = assistantIndex - 1; i >= 0; i--) {
      if (state.chatMessages[i].role === 'user') {
        prevUserText = state.chatMessages[i].text;
        prevUserIndex = i;
        break;
      }
    }
    if (!prevUserText) return;
    const historyBefore = state.chatMessages
      .slice(0, prevUserIndex)
      .map((m) => ({ role: m.role, text: m.text }));
    await requestCopilotReply(prevUserText, mode, historyBefore);
  };

  const handleCopy = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      setTimeout(() => setCopiedId((curr) => (curr === msgId ? null : curr)), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  const handleExportChat = () => {
    if (state.chatMessages.length === 0) return;
    const lines = [
      `SkillBridge AI Copilot Transcript`,
      `Target Role: ${state.targetRole} (${state.experienceLevel})`,
      `Readiness: ${effectiveReadiness}% (Projected: ${state.analysis.projectedScore}%)`,
      `Exported: ${new Date().toLocaleString()}`,
      '------------------------------------------------------------',
      '',
      ...state.chatMessages.flatMap((m) => [
        `[${m.timestamp}] ${m.role === 'user' ? 'You' : m.meta ?? 'SkillBridge AI Copilot'}:`,
        m.text,
        '',
      ]),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skillbridge-copilot-${state.targetRole.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExported(true);
    setTimeout(() => setExported(false), 1800);
  };

  const handleClearChat = async () => {
    setError(null);
    setFailedSend(null);
    setActionsByMsgId({});
    await clearChatMessages();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendQuestion(input);
    }
  };

  const gapNames = state.analysis.skills.missing.map((s) => s.name).join(', ') || 'None flagged';

  let lastAssistantIndex = -1;
  for (let i = state.chatMessages.length - 1; i >= 0; i--) {
    if (state.chatMessages[i].role === 'assistant') {
      lastAssistantIndex = i;
      break;
    }
  }

  return (
    <WorkspaceShell activeNav="copilot">
      <main className="max-w-7xl w-full mx-auto px-lg lg:px-2xl py-2xl pb-24 grid grid-cols-1 lg:grid-cols-12 gap-xl flex-1">
        {/* Left: Context & Suggested Questions */}
        <aside className="lg:col-span-4 flex flex-col gap-lg">
          <div className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
            <div className="flex items-center gap-sm">
              <span className="w-9 h-9 rounded-md bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  auto_awesome
                </span>
              </span>
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  SkillBridge AI Copilot
                </h1>
                <p className="font-body text-body-sm text-on-success-soft">
                  Connected to your Resume + Target Role + Learning Roadmap
                </p>
              </div>
            </div>

            <div className="p-md rounded-md bg-surface border border-outline flex flex-col gap-xs text-body-sm text-on-surface-secondary">
              <div>
                <strong className="text-on-surface">Resume:</strong>{' '}
                {state.resumeFileName ?? 'Pasted Resume Text'}
              </div>
              <div>
                <strong className="text-on-surface">Target Role:</strong> {state.targetRole} (
                {state.experienceLevel})
              </div>
              <div>
                <strong className="text-on-surface">Readiness:</strong>{' '}
                <span className="font-medium text-on-surface">{effectiveReadiness}%</span>
                {state.analysis.projectedScore > effectiveReadiness && (
                  <span> → {state.analysis.projectedScore}% projected</span>
                )}
              </div>
              <div>
                <strong className="text-on-surface">Active Gap:</strong> {gapNames}
              </div>
              <div className="pt-xs mt-xs border-t border-outline grid grid-cols-2 gap-sm">
                <div>
                  <span className="block text-label-sm text-on-surface-muted uppercase">
                    Verified Skills
                  </span>
                  <span className="text-body-sm font-semibold text-on-surface">
                    {state.verifiedSkills.length} verified
                  </span>
                </div>
                <div>
                  <span className="block text-label-sm text-on-surface-muted uppercase">
                    Courses Tracked
                  </span>
                  <span className="text-body-sm font-semibold text-on-surface">
                    {completedCoursesCount} / {state.roadmapCourses.length} done
                  </span>
                </div>
              </div>
              {activeProject && (
                <div className="pt-xs border-t border-outline">
                  <strong className="text-on-surface">Active Project:</strong>{' '}
                  {activeProject.title} ({activeMilestonesDone}/{activeMilestonesTotal} milestones)
                </div>
              )}
            </div>
          </div>

          <div className="bg-surface-card border border-outline rounded-lg p-xl shadow-sm flex flex-col gap-md">
            <div className="flex items-center justify-between gap-sm">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Suggested Questions
              </h2>
              <span className="text-label-sm text-on-primary-soft bg-primary-soft px-sm py-0.5 rounded-full">
                {activeMode.shortLabel}
              </span>
            </div>
            <p className="text-body-sm text-on-surface-secondary -mt-xs">
              {activeMode.description}
            </p>
            <div className="flex flex-col gap-sm">
              {activeMode.suggestedPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendQuestion(q)}
                  className="text-left px-md py-sm rounded-md bg-surface border border-outline hover:border-primary text-body-sm text-on-surface cursor-pointer transition-colors disabled:opacity-60"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right: Active Chat Panel */}
        <section className="lg:col-span-8 bg-surface-card border border-outline rounded-lg shadow-sm flex flex-col min-h-[660px]">
          <div className="px-xl py-lg border-b border-outline flex flex-col gap-md">
            <div className="flex flex-wrap items-center justify-between gap-md">
              <div className="flex items-center gap-sm">
                <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true" />
                <div>
                  <span className="font-headline text-headline-sm text-on-surface block">
                    Career Guidance Session
                  </span>
                  <span className="text-label-sm text-on-surface-secondary font-normal">
                    Grounded in your saved resume, skill gaps, and project progress
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  disabled={state.chatMessages.length === 0}
                  onClick={handleExportChat}
                  className="inline-flex items-center gap-1 px-md py-xs rounded-md border border-outline text-label-md text-on-surface-secondary hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {exported ? 'check' : 'download'}
                  </span>
                  <span>{exported ? 'Exported' : 'Export'}</span>
                </button>
                <button
                  type="button"
                  disabled={state.chatMessages.length === 0 || sending}
                  onClick={() => void handleClearChat()}
                  className="px-md py-xs rounded-md border border-outline text-label-md text-on-surface-secondary hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  Clear chat
                </button>
              </div>
            </div>

            {/* Coaching Mode Selector */}
            <div className="flex flex-wrap gap-xs" role="tablist" aria-label="Copilot mode">
              {COPILOT_MODES.map((m) => {
                const isActive = m.id === mode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setMode(m.id)}
                    className={
                      isActive
                        ? 'inline-flex items-center gap-1.5 px-md py-xs rounded-full bg-primary text-on-primary text-label-md cursor-pointer transition-colors'
                        : 'inline-flex items-center gap-1.5 px-md py-xs rounded-full bg-surface border border-outline text-on-surface-secondary hover:border-primary hover:text-on-surface text-label-md cursor-pointer transition-colors'
                    }
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {m.icon}
                    </span>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 p-xl overflow-y-auto flex flex-col gap-lg bg-surface max-h-[580px]"
          >
            {state.chatMessages.length === 0 ? (
              <div className="flex flex-col gap-xs max-w-2xl">
                <div className="p-lg rounded-lg bg-surface-card border border-outline shadow-xs flex flex-col gap-sm">
                  <ChatMarkdown
                    content={buildGreetingMessage(state, effectiveReadiness, mode)}
                  />
                </div>
                <div className="flex flex-wrap gap-xs pt-xs">
                  {activeMode.suggestedPrompts.slice(0, 3).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendQuestion(prompt)}
                      className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-md hover:bg-surface-subtle cursor-pointer disabled:opacity-60 text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
                <span className="text-label-sm text-on-surface-secondary px-xs">
                  Just now • {activeMode.metaLabel}
                </span>
              </div>
            ) : (
              state.chatMessages.map((msg, idx) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex flex-col gap-xs items-end self-end max-w-xl">
                      <div className="p-lg rounded-lg bg-primary text-on-primary text-body-md whitespace-pre-wrap">
                        {msg.text}
                      </div>
                      <span className="text-label-sm text-on-surface-secondary">
                        {msg.timestamp}
                      </span>
                    </div>
                  );
                }

                const recAction = actionsByMsgId[msg.id];
                const isLastAssistant = idx === lastAssistantIndex;
                const displayText =
                  msg.id === 'welcome-1'
                    ? buildGreetingMessage(state, effectiveReadiness, mode)
                    : msg.text;

                return (
                  <div key={msg.id} className="flex flex-col gap-xs max-w-2xl">
                    <div className="p-lg rounded-lg bg-surface-card border border-outline shadow-xs flex flex-col gap-sm">
                      <ChatMarkdown content={displayText} />

                      {recAction && (
                        <div className="pt-xs border-t border-outline flex flex-wrap items-center justify-between gap-sm">
                          <span className="text-label-sm text-on-surface-secondary">
                            Recommended next step
                          </span>
                          <button
                            type="button"
                            onClick={() => navigate(recAction.route)}
                            className="inline-flex items-center gap-1.5 px-md py-xs rounded-md bg-primary-soft text-on-primary-soft hover:bg-primary hover:text-on-primary text-label-md cursor-pointer transition-colors"
                          >
                            <span
                              className="material-symbols-outlined text-[16px]"
                              aria-hidden="true"
                            >
                              {ACTION_ROUTE_ICONS[recAction.route] ?? 'arrow_forward'}
                            </span>
                            <span>{recAction.label}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {msg.suggestions && msg.suggestions.length > 0 && (
                      <div className="flex flex-wrap gap-xs pt-xs">
                        {msg.suggestions.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            disabled={sending}
                            onClick={() => void sendQuestion(suggestion)}
                            className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-md hover:bg-surface-subtle cursor-pointer disabled:opacity-60 text-left"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-sm text-label-sm text-on-surface-secondary px-xs">
                      <span>
                        {msg.timestamp} • {msg.meta ?? 'SkillBridge AI Copilot'}
                      </span>
                      <div className="inline-flex items-center gap-md">
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, displayText)}
                          className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                        >
                          <span
                            className="material-symbols-outlined text-[14px]"
                            aria-hidden="true"
                          >
                            {copiedId === msg.id ? 'check' : 'content_copy'}
                          </span>
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        {isLastAssistant && idx > 0 && (
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void handleRegenerate(idx)}
                            className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer disabled:opacity-50"
                          >
                            <span
                              className="material-symbols-outlined text-[14px]"
                              aria-hidden="true"
                            >
                              refresh
                            </span>
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="p-md rounded-lg bg-surface-card border border-outline text-body-sm text-on-surface-secondary w-fit inline-flex items-center gap-sm">
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:240ms]" />
                </span>
                <span>{activeMode.label} is drafting a response...</span>
              </div>
            )}

            {error && (
              <div className="p-md rounded-lg bg-error-soft border border-error/20 text-on-error-soft text-body-sm flex flex-wrap items-center justify-between gap-sm">
                <span>{error}</span>
                {failedSend && (
                  <div className="flex items-center gap-xs shrink-0">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={handleEditFailed}
                      className="px-sm py-xs rounded-md bg-surface-card border border-outline text-on-surface text-label-md hover:bg-surface-subtle cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleRetry()}
                      className="px-sm py-xs rounded-md bg-error text-on-primary text-label-md hover:opacity-90 cursor-pointer disabled:opacity-60"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-lg border-t border-outline bg-surface-card flex flex-col gap-xs"
          >
            <div className="flex items-end gap-sm">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={activeMode.placeholder}
                className="min-w-0 flex-1 resize-none rounded-md border border-outline bg-surface text-on-surface text-body-md px-md py-md focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none max-h-[140px]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="shrink-0 inline-flex items-center gap-xs px-lg py-md rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-lg cursor-pointer disabled:opacity-60"
              >
                <span>Send</span>
                <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                  send
                </span>
              </button>
            </div>
            <div className="flex items-center justify-between text-label-sm text-on-surface-muted px-xs">
              <span>Enter to send • Shift+Enter for new line</span>
              <span>Mode: {activeMode.label}</span>
            </div>
          </form>
        </section>
      </main>
    </WorkspaceShell>
  );
}
