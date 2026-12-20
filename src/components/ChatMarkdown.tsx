import { useState, type ReactNode } from 'react';

interface ChatMarkdownProps {
  content: string;
  compact?: boolean;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${tokenIdx++}`}
          className="px-1 py-0.5 rounded bg-surface-subtle border border-outline font-mono text-[12px] text-on-surface"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${tokenIdx++}`} className="font-semibold text-on-surface">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${tokenIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-md border border-outline bg-surface overflow-hidden my-1">
      <div className="flex items-center justify-between px-sm py-xs border-b border-outline bg-surface-subtle">
        <span className="font-mono text-[11px] uppercase tracking-wide text-on-surface-secondary">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-on-surface-secondary hover:text-on-surface cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            {copied ? 'check' : 'content_copy'}
          </span>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-sm overflow-x-auto font-mono text-[12px] leading-relaxed text-on-surface whitespace-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

type Block =
  | { type: 'code'; language: string; content: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'paragraph'; text: string };

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', language, content: codeLines.join('\n') });
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (join consecutive plain text lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('```') ||
        /^#{1,3}\s+/.test(next) ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i++;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

export function ChatMarkdown({ content, compact = false }: ChatMarkdownProps) {
  const blocks = parseBlocks(content);
  const textClass = compact ? 'text-body-sm' : 'text-body-md';

  return (
    <div className={`flex flex-col ${compact ? 'gap-xs' : 'gap-sm'} ${textClass} text-on-surface`}>
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return <CodeBlock key={`b-${idx}`} code={block.content} language={block.language} />;
        }
        if (block.type === 'heading') {
          const sizeClass =
            block.level === 1
              ? compact
                ? 'text-body-md font-semibold'
                : 'text-headline-sm font-semibold'
              : compact
              ? 'text-body-sm font-semibold'
              : 'text-body-md font-semibold';
          return (
            <div key={`b-${idx}`} className={`${sizeClass} text-on-surface pt-1`}>
              {renderInline(block.text, `h-${idx}`)}
            </div>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={`b-${idx}`} className="list-disc pl-5 flex flex-col gap-1">
              {block.items.map((item, itemIdx) => (
                <li key={`ul-${idx}-${itemIdx}`} className="leading-relaxed">
                  {renderInline(item, `ul-${idx}-${itemIdx}`)}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={`b-${idx}`} className="list-decimal pl-5 flex flex-col gap-1">
              {block.items.map((item, itemIdx) => (
                <li key={`ol-${idx}-${itemIdx}`} className="leading-relaxed">
                  {renderInline(item, `ol-${idx}-${itemIdx}`)}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p key={`b-${idx}`} className="leading-relaxed">
            {renderInline(block.text, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
}
