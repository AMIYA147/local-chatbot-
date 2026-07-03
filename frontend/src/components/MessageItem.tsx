import React, { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import { Message, SourceChunk } from '../types';
import { MetricsBadge } from './MetricsBadge';
import { Copy, Check, User, GraduationCap, ChevronDown, ChevronUp, FileText, Brain, X } from 'lucide-react';
import { dbService } from '../services/db';
import 'katex/dist/katex.min.css';

const MessageImagesGrid: React.FC<{ imageIds: string[] }> = ({ imageIds }) => {
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [activeLightboxUrl, setActiveLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];

    const loadImages = async () => {
      const loadedUrls: string[] = [];
      for (const id of imageIds) {
        try {
          const blob = await dbService.getImage(id);
          if (blob && active) {
            const url = URL.createObjectURL(blob);
            loadedUrls.push(url);
            urls.push(url);
          }
        } catch (e) {
          console.error('Failed to load image from IndexedDB:', e);
        }
      }
      if (active) {
        setImageUrls(loadedUrls);
      }
    };

    loadImages();

    return () => {
      active = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [imageIds]);

  useEffect(() => {
    if (!activeLightboxUrl) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveLightboxUrl(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeLightboxUrl]);

  if (imageUrls.length === 0) return null;

  return (
    <>
      <div className={`grid gap-2 mt-3 select-none ${
        imageUrls.length === 1 
          ? 'grid-cols-1 max-w-[320px]' 
          : imageUrls.length === 2 
          ? 'grid-cols-2 max-w-[400px]' 
          : 'grid-cols-2 sm:grid-cols-3 max-w-[600px]'
      }`}>
        {imageUrls.map((url, i) => (
          <div
            key={i}
            onClick={() => setActiveLightboxUrl(url)}
            className="relative group rounded-lg overflow-hidden border border-white/5 bg-zinc-900/20 hover:border-purple-500/30 transition-all duration-200 cursor-pointer shadow-md"
          >
            <img
              src={url}
              alt="Attached educational context"
              className="w-full h-32 object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[0.5px]">
              <span className="text-[10px] font-bold text-white bg-black/60 px-2.5 py-1 rounded-md border border-white/10">Click to expand</span>
            </div>
          </div>
        ))}
      </div>

      {activeLightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setActiveLightboxUrl(null)}
        >
          <button
            type="button"
            className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-white transition-colors cursor-pointer"
            onClick={() => setActiveLightboxUrl(null)}
          >
            <X size={20} />
          </button>
          <div
            className="relative max-w-[90vw] max-h-[90vh] select-none p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={activeLightboxUrl}
              alt="Enlarged educational visualization"
              className="max-w-full max-h-[85vh] object-contain rounded-lg border border-white/10 shadow-2xl animate-in zoom-in-95 duration-200"
            />
          </div>
        </div>
      )}
    </>
  );
};

interface MessageItemProps {
  message: Message;
  isPdfMode?: boolean;
}

// ── Helper: extract raw text from React node tree (for code block copying) ──
const getRawText = (node: any): string => {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getRawText).join('');
  if (node.props?.children) return getRawText(node.props.children);
  return '';
};

// ── Custom code block with language label + copy button ──────────────────────
const PreBlock: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [copied, setCopied] = useState(false);
  const rawText = getRawText(children);

  let language = 'code';
  if (React.isValidElement(children)) {
    const childProps = children.props as any;
    if (childProps?.className) {
      const match = /language-(\w+)/.exec(childProps.className);
      if (match) language = match[1];
    }
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(rawText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3 rounded-lg overflow-hidden border border-zinc-800 shadow-md">
      <div className="flex items-center justify-between px-4 py-1.5 bg-zinc-900 text-xs text-zinc-400 border-b border-zinc-800 select-none">
        <span className="font-semibold text-[10px] tracking-wider uppercase">{language}</span>
        <button
          onClick={handleCopy}
          className="hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
        >
          {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
          {copied ? <span className="text-emerald-400">Copied</span> : <span>Copy</span>}
        </button>
      </div>
      <pre className="!m-0 rounded-none bg-zinc-950 p-4 overflow-x-auto text-xs md:text-sm leading-relaxed">
        {children}
      </pre>
    </div>
  );
};

// ── Source Chunk Attribution Card ────────────────────────────────────────────
const SourceChunkBadge: React.FC<{ chunk: SourceChunk; index: number }> = ({ chunk, index }) => {
  const [expanded, setExpanded] = useState(false);
  const scorePercent = Math.round(chunk.score * 100);
  const scoreColor =
    chunk.score >= 0.8
      ? 'text-emerald-400 border-emerald-500/30 bg-emerald-950/20'
      : chunk.score >= 0.6
      ? 'text-yellow-400 border-yellow-500/30 bg-yellow-950/20'
      : 'text-zinc-400 border-zinc-700/30 bg-zinc-900/20';

  return (
    <div className={`rounded-lg border text-[10px] font-mono overflow-hidden transition-all duration-200 ${scoreColor}`}>
      <button
        onClick={() => setExpanded((p) => !p)}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 cursor-pointer hover:brightness-125 transition-all"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <FileText size={9} className="flex-shrink-0" />
          <span className="truncate font-semibold">Source {index + 1}</span>
          <span className="text-zinc-500 hidden md:inline truncate">— {chunk.docName}</span>
          <span className="text-zinc-600 hidden md:inline">p.{chunk.pageNum}</span>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span className="opacity-70">{scorePercent}% match</span>
          {expanded ? <ChevronUp size={9} /> : <ChevronDown size={9} />}
        </div>
      </button>

      {expanded && (
        <div className="px-2.5 pb-2 pt-0.5 border-t border-current/20 text-zinc-400 leading-relaxed text-[9px] font-sans">
          <p className="italic line-clamp-4">{chunk.preview}…</p>
          <p className="mt-1 text-zinc-600">Chunk #{chunk.chunkIndex + 1} · page ~{chunk.pageNum}</p>
        </div>
      )}
    </div>
  );
};

// ── Main MessageItem Component ───────────────────────────────────────────────
const preprocessLaTeX = (content: string): string => {
  if (!content) return '';
  let text = content;

  // Escape currency dollar signs (dollar followed by a digit) so they are not treated as math delimiters
  // e.g. $3 million -> \$3 million, $100 -> \$100
  text = text.replace(/(?<!\\)\$\s*(\d)/g, '\\$$1');

  // --- 1. Convert Math-in-Backticks ---
  // If the LLM wrapped math inside backticks, convert it to proper LaTeX
  text = text.replace(/`([^`\n]+)`/g, (match, p1) => {
    const trimmed = p1.trim();

    // If it already has dollar signs like `$math$` or `$$math$$`, strip the backticks
    if (trimmed.startsWith('$') && trimmed.endsWith('$')) {
      return trimmed;
    }

    const hasBackslash = trimmed.includes('\\');
    const hasSubSup = trimmed.includes('_') || trimmed.includes('^');
    const hasMathOperators = /[+\-=*\/<>·∮∫∇]/.test(trimmed) || 
                             trimmed.includes('\\cdot') || 
                             trimmed.includes('\\times') || 
                             trimmed.includes('\\mu');
    const isSingleLetter = /^[a-zA-Z]$/.test(trimmed);
    const isDifferential = /^d[a-zA-Z]$/.test(trimmed);
    const isCurrentElement = /^Id[a-zA-Z]$/.test(trimmed);

    // Filter out standard programming keywords or constructs to leave actual code intact
    const isActuallyCode = /\b(const|let|var|function|import|export|return|class|npm|run|git|install|sudo|pip)\b/.test(trimmed) ||
                           /[{}[\]()'";]/.test(trimmed) && !hasBackslash;

    if ((hasBackslash || hasSubSup || hasMathOperators || isSingleLetter || isDifferential || isCurrentElement) && !isActuallyCode) {
      // If it contains block-level indicators, parse as display block $$
      if (trimmed.includes('\\oint') || trimmed.includes('\\int') || trimmed.includes('\\sum') || trimmed.includes('\\iint') || (trimmed.length > 20 && hasBackslash)) {
        return `\n\n$$\n${trimmed}\n$$\n\n`;
      }
      // Otherwise render as inline math $
      return `$${trimmed}$`;
    }

    return match;
  });
  
  // --- 2. Convert HTML Math Tags and Unicode Symbols ---
  // Convert <sub>text</sub> -> _{text}
  text = text.replace(/<sub>([\s\S]*?)<\/sub>/gi, (_, p1) => `_{${p1.trim()}}`);
  // Convert <sup>text</sup> -> ^{text}
  text = text.replace(/<sup>([\s\S]*?)<\/sup>/gi, (_, p1) => `^{${p1.trim()}}`);
  // Convert <small>text</small> -> \small{text}
  text = text.replace(/<small>([\s\S]*?)<\/small>/gi, (_, p1) => `\\small{${p1.trim()}}`);

  // Map Unicode math operators/Greek letters to LaTeX equivalents
  const unicodeMathMap: { [key: string]: string } = {
    '∮': '\\oint ',
    '∫': '\\int ',
    '∇': '\\nabla ',
    '×': '\\times ',
    '·': '\\cdot ',
    '∂': '\\partial ',
    '±': '\\pm ',
    '∞': '\\infty ',
    '≈': '\\approx ',
    '≠': '\\neq ',
    '≤': '\\leq ',
    '≥': '\\geq ',
    '→': '\\to ',
    '⇒': '\\implies ',
    '⇔': '\\iff ',
    '∬': '\\iint ',
    '∯': '\\oiint ',
    '∑': '\\sum ',
    '∏': '\\prod ',
    'α': '\\alpha ',
    'β': '\\beta ',
    'γ': '\\gamma ',
    'δ': '\\delta ',
    'ε': '\\epsilon ',
    'θ': '\\theta ',
    'λ': '\\lambda ',
    'μ': '\\mu ',
    'π': '\\pi ',
    'σ': '\\sigma ',
    'ω': '\\omega ',
    'Φ': '\\Phi ',
    'Δ': '\\Delta ',
    'Ω': '\\Omega ',
  };

  const unicodeRegex = new RegExp(Object.keys(unicodeMathMap).join('|'), 'g');
  text = text.replace(unicodeRegex, (match) => unicodeMathMap[match] || match);

  // --- 3. Standardise Block Math Delimiters ---
  // Convert \[ ... \] to $$ ... $$ and clean nested wrappers
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, p1) => {
    const cleaned = p1.replace(/\\\(|\\\)|\\\[|\\\]|\$/g, '');
    return `\n\n$$\n${cleaned.trim()}\n$$\n\n`;
  });

  // Clean double dollar blocks $$ ... $$ from any nested delimiters
  text = text.replace(/\$\$\s*([\s\S]*?)\s*\$\$/g, (_, p1) => {
    const cleaned = p1.replace(/\\\(|\\\)|\\\[|\\\]|\$/g, '');
    return `\n\n$$\n${cleaned.trim()}\n$$\n\n`;
  });

  // Convert unescaped raw brackets [ ... ] (only if they contain math equations) to $$ ... $$
  text = text.replace(/(?:\r?\n|^)\[\s*([\s\S]*?)\s*\](?:\r?\n|$)/g, (match, p1) => {
    const trimmed = p1.trim();
    if (
      trimmed.includes('\\') ||
      trimmed.includes('_') ||
      trimmed.includes('^') ||
      trimmed.includes('=') ||
      trimmed.includes('·') ||
      trimmed.includes('cdot') ||
      trimmed.includes('+') ||
      trimmed.includes('-') ||
      trimmed.includes('times') ||
      trimmed.includes('nabla') ||
      trimmed.includes('oint') ||
      trimmed.includes('int')
    ) {
      const cleaned = trimmed.replace(/\\\(|\\\)|\\\[|\\\]|\$/g, '');
      return `\n\n$$\n${cleaned}\n$$\n\n`;
    }
    return match;
  });

  // --- 4. Standardise Inline Math Delimiters ---
  // Convert \( ... \) to $ ... $
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, p1) => {
    return `$${p1.trim()}$`;
  });

  // Wrap single word LaTeX commands in inline math if not already wrapped (e.g. \Phi_B -> $\Phi_B$)
  // Avoid matching Windows file paths by checking lowercase command start or uppercase Greek characters
  text = text.replace(/(?<!\$)\\(?:[a-z]+|Phi|Delta|Omega|Gamma|Theta|Lambda|Sigma|Psi|Xi)(?:_[a-zA-Z0-9]+|_[a-zA-Z0-9]+|\{[a-zA-Z0-9]+\})?\b(?!\$)/g, (match) => {
    return `$${match}$`;
  });

  // --- 5. Handle Bare/Plain LaTeX Lines ---
  const stopwords = /\b(the|is|are|was|were|we|have|has|had|and|that|with|for|this|around|loop|curve|surface|vector|magnitude|radius|placed|uniform|field|directed|perpendicular|plane|area|induced|changing|flux|states|rate|negative|sign|indicating|to|its|it|by|from|using|holds|any|integrands|must|equal|at|every|point|space|thus|equate|c)\b/i;
  
  const lines = text.split('\n');
  const processedLines = lines.map(line => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    // Check if the line is already wrapped in a math block or is a markdown heading/list/code
    const isWrappedInMath = (trimmed.startsWith('$$') && trimmed.endsWith('$$')) || 
                            (trimmed.startsWith('$') && trimmed.endsWith('$'));
    const isMarkdownStructure = trimmed.startsWith('#') || 
                                 trimmed.startsWith('-') || 
                                 trimmed.startsWith('*') || 
                                 trimmed.startsWith('>') || 
                                 trimmed.startsWith('`');

    if (!isWrappedInMath && !isMarkdownStructure) {
      // Check if it contains a LaTeX command (backslash followed by letters)
      // and typical math expressions (equals, integrals, sums, subscripts, superscripts, vectors)
      const hasLatexCommand = /\\[a-zA-Z]+/.test(trimmed);
      const hasMathSymbols = /[=_+^]/.test(trimmed) || 
                             trimmed.includes('\\cdot') || 
                             trimmed.includes('\\int') || 
                             trimmed.includes('\\oint') || 
                             trimmed.includes('\\sum') || 
                             trimmed.includes('\\times') || 
                             trimmed.includes('\\vec') ||
                             trimmed.includes('\\nabla') ||
                             trimmed.includes('\\partial');

      // Only wrap if it contains LaTeX commands + symbols, and does NOT contain plain English text
      if (hasLatexCommand && hasMathSymbols && !stopwords.test(trimmed)) {
        return `\n\n$$\n${trimmed}\n$$\n\n`;
      }
    }
    return line;
  });
  text = processedLines.join('\n');

  // --- 6. Handle Streaming Partial Math Blocks ---
  const openDoubleDollarCount = (text.match(/\$\$/g) || []).length;
  if (openDoubleDollarCount % 2 !== 0) {
    text += '\n$$';
  }

  const openSingleDollarCount = (text.match(/(?<!\\)\$/g) || []).length;
  if (openSingleDollarCount % 2 !== 0) {
    text += '$';
  }

  return text;
};

export const MessageItem: React.FC<MessageItemProps> = ({ message, isPdfMode = false }) => {
  const [copied, setCopied] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const isUser = message.role === 'user';
  const hasSources = !isUser && (message.sourceChunks?.length ?? 0) > 0;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={`group w-full transition-all duration-300 ${
        isUser
          ? 'bg-transparent'
          : 'bg-white/[0.02] border-y border-white/[0.015]'
      }`}
    >
      <div
        className={`flex w-full gap-4 px-4 py-3 md:px-6 md:py-4 max-w-4xl mx-auto items-start ${
          isUser ? 'flex-row-reverse' : ''
        }`}
      >
        {/* Avatar */}
        <div
          className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold shadow-md select-none border ${
            isUser
              ? 'bg-purple-600/35 border-purple-500/30 text-purple-200'
              : 'bg-zinc-800/80 border-purple-500/20 text-purple-400'
          }`}
        >
          {isUser ? <User size={14} /> : <GraduationCap size={15} className="text-purple-400" />}
        </div>

        {/* Content Area */}
        <div
          className={`flex-1 flex flex-col gap-1.5 min-w-0 ${
            isUser ? 'items-end' : 'items-start'
          }`}
        >
          {/* Role label + timestamp */}
          <div className="flex items-center gap-2 text-xs text-zinc-500 select-none">
            <span className="font-medium">{isUser ? 'You' : '2nd Teacher'}</span>
            <span>•</span>
            <span>
              {new Date(message.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              })}
            </span>
            {hasSources && (
              <span className="text-[9px] text-purple-500/70 font-mono border border-purple-500/20 rounded px-1 py-0.5 bg-purple-950/10">
                RAG · {message.sourceChunks!.length} sources
              </span>
            )}
            {message.modelUsed && (
              <span className="text-[9px] text-purple-400/60 font-mono border border-purple-500/15 rounded px-1.5 py-0.2 bg-purple-950/5 scale-95 shrink-0">
                {message.modelUsed}
              </span>
            )}
          </div>

          {/* Thinking process (collapsible) */}
          {!isUser && message.thinking && message.metrics?.reasoningEnabled !== false && (
            <div className="w-full max-w-2xl mb-1.5 animate-in fade-in slide-in-from-top-1 duration-200">
              <details className="group border border-zinc-800/80 rounded-xl bg-zinc-950/40 p-2.5 overflow-hidden transition-all">
                <summary className="flex items-center gap-1.5 text-[10px] text-zinc-500 font-mono font-semibold cursor-pointer select-none hover:text-zinc-300 outline-none">
                  <Brain size={11} className="text-purple-400 animate-pulse" />
                  <span>Thought Process</span>
                </summary>
                <div className="mt-2 text-[10px] text-zinc-400 leading-relaxed font-mono whitespace-pre-wrap pl-2 border-l border-zinc-800 select-text">
                  {message.thinking}
                </div>
              </details>
            </div>
          )}

          {/* Message Bubble */}
          <div
            className={`px-4 py-3 rounded-2xl max-w-[95%] md:max-w-[85%] ${
              isUser
                ? 'bg-purple-600/15 border border-purple-500/20 text-purple-100 rounded-tr-none shadow-md shadow-purple-950/5'
                : 'bg-zinc-900/40 border border-white/5 text-zinc-100 rounded-tl-none shadow-md'
            }`}
          >
            <div className="prose prose-invert max-w-none break-words">
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[rehypeHighlight, [rehypeKatex, { throwOnError: false, errorColor: '#f43f5e' }]]}
                components={{ pre: ({ children }) => <PreBlock>{children}</PreBlock> }}
              >
                {preprocessLaTeX(message.content)}
              </ReactMarkdown>
            </div>
            {message.imageIds && message.imageIds.length > 0 && (
              <MessageImagesGrid imageIds={message.imageIds} />
            )}
          </div>

          {/* Source Chunks (PDF mode, collapsible) */}
          {hasSources && (
            <div className="w-full max-w-xl space-y-1 animate-in fade-in slide-in-from-top-1 duration-200">
              <button
                onClick={() => setShowSources((p) => !p)}
                className="flex items-center gap-1.5 text-[10px] text-purple-400/60 hover:text-purple-300 font-mono transition-colors cursor-pointer select-none"
              >
                {showSources ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                {showSources ? 'Hide' : 'Show'} {message.sourceChunks!.length} retrieved source{message.sourceChunks!.length > 1 ? 's' : ''}
              </button>
              {showSources && (
                <div className="space-y-1 max-w-full">
                  {message.sourceChunks!.map((chunk, i) => (
                    <SourceChunkBadge key={`${chunk.docName}-${chunk.chunkIndex}`} chunk={chunk} index={i} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Performance Metrics (dev mode only) */}
          {!isUser && message.metrics && (import.meta as any).env?.DEV && (
            <MetricsBadge metrics={message.metrics} isPdfMode={isPdfMode} />
          )}

          {/* Copy button */}
          <div className="flex items-center gap-2 mt-0.5 opacity-35 group-hover:opacity-100 transition-opacity duration-200">
            <button
              onClick={copyToClipboard}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] md:text-[11px] text-zinc-500 hover:text-purple-300 hover:bg-purple-500/10 border border-transparent hover:border-purple-500/20 transition-all select-none cursor-pointer active:scale-95"
              title="Copy message text"
            >
              {copied ? (
                <>
                  <Check size={11} className="text-emerald-400" />
                  <span className="text-emerald-400 font-medium">Copied!</span>
                </>
              ) : (
                <>
                  <Copy size={11} />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
