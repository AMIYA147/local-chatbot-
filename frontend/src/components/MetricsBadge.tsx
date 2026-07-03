import React, { useState } from 'react';
import { PerformanceMetrics } from '../types';
import { ChevronDown, ChevronUp, BarChart2 } from 'lucide-react';

interface MetricsBadgeProps {
  metrics: PerformanceMetrics;
  isPdfMode?: boolean;
}

/**
 * MetricsBadge — displays latency and token metrics below an assistant message.
 */
export const MetricsBadge: React.FC<MetricsBadgeProps> = ({ metrics, isPdfMode = false }) => {
  const [expanded, setExpanded] = useState(false);

  const formatMs = (ms?: number): string => {
    if (ms === undefined) return '—';
    return `${ms}ms`;
  };

  // Warning check: warn if context size is large (e.g. > 20,000 characters)
  const isContextTooLarge = (metrics.contextChars ?? 0) > 20000;

  return (
    <div className="w-full mt-2.5 px-1 select-none font-mono text-[10px]">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
      >
        <BarChart2 size={11} className="text-purple-400" />
        <span className="font-semibold uppercase tracking-wider text-[9px] text-zinc-400">Diagnostics:</span>
        <span className="text-zinc-400 font-semibold">{formatMs(metrics.totalMs)} total</span>
        {expanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
      </button>

      {expanded && (
        <div className="mt-2 p-3 bg-zinc-900/60 border border-zinc-800/80 rounded-xl space-y-3 max-w-sm animate-in fade-in slide-in-from-top-1 duration-150">
          {/* Mode & Model info */}
          <div className="space-y-1">
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Execution Mode:</span>
              <span className="text-purple-300 font-semibold capitalize">{metrics.executionMode ?? '—'}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Response Mode:</span>
              <span className="text-purple-300 font-semibold capitalize">{metrics.mode ?? '—'}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Model:</span>
              <span className="text-zinc-300 font-semibold truncate max-w-[150px]">{metrics.model ?? '—'}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Reasoning Enabled:</span>
              <span className="text-zinc-300 font-semibold">{metrics.reasoningEnabled !== undefined ? (metrics.reasoningEnabled ? 'True' : 'False') : '—'}</span>
            </div>
          </div>

          {/* Tokens Breakdown */}
          <div className="space-y-1">
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Prompt Tokens:</span>
              <span className="text-zinc-300 font-semibold">{metrics.promptTokens ?? '—'}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Visible Tokens:</span>
              <span className="text-zinc-300 font-semibold">{metrics.visibleTokens ?? '—'}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Reasoning Tokens:</span>
              <span className="text-zinc-300 font-semibold">{metrics.reasoningTokens ?? '—'}</span>
            </div>
            <div className="flex justify-between font-semibold border-b border-zinc-800 pb-1">
              <span className="text-zinc-400">Total Tokens:</span>
              <span className="text-purple-300">{metrics.totalTokens ?? '—'}</span>
            </div>
          </div>

          {/* Speed & Times */}
          <div className="space-y-1">
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Tokens/sec:</span>
              <span className="text-purple-300 font-semibold">{metrics.tokensPerSec !== undefined ? `${metrics.tokensPerSec}` : '—'}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-800/20 pb-1">
              <span className="text-zinc-500">Generation Time:</span>
              <span className="text-zinc-300 font-semibold">{formatMs(metrics.generationMs)}</span>
            </div>
            <div className="flex justify-between font-semibold border-b border-zinc-800 pb-1">
              <span className="text-zinc-400">Total Time:</span>
              <span className="text-purple-300">{formatMs(metrics.totalMs)}</span>
            </div>
          </div>

          {/* RAG/Context diagnostics if PDF mode */}
          {isPdfMode && (
            <div className="space-y-1">
              <div className="flex justify-between border-b border-zinc-800/20 pb-1">
                <span className="text-zinc-500">Retrieved Chunks:</span>
                <span className="text-zinc-300 font-semibold">
                  {metrics.retrievedChunksCount !== undefined && metrics.topK !== undefined
                    ? `${metrics.retrievedChunksCount}/${metrics.topK}`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between border-b border-zinc-800/20 pb-1">
                <span className="text-zinc-500">History Messages Included:</span>
                <span className="text-zinc-300 font-semibold">{metrics.historyMessagesCount ?? 0}</span>
              </div>
              <div className="flex justify-between border-b border-zinc-800/20 pb-1">
                <span className="text-zinc-500">Context Characters:</span>
                <span className={`font-semibold ${isContextTooLarge ? 'text-amber-400 animate-pulse' : 'text-zinc-300'}`}>
                  {metrics.contextChars !== undefined ? metrics.contextChars.toLocaleString() : 0}
                </span>
              </div>
              <div className="flex justify-between border-b border-zinc-800/20 pb-1">
                <span className="text-zinc-500">Retrieval Time:</span>
                <span className="text-zinc-300 font-semibold">{formatMs(metrics.retrievalMs)}</span>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-1">
                <span className="text-zinc-500">Prompt Construction Time:</span>
                <span className="text-zinc-300 font-semibold">{formatMs(metrics.promptConstructionMs)}</span>
              </div>
              {isContextTooLarge && (
                <div className="text-[9px] text-amber-500/80 bg-amber-950/20 border border-amber-500/10 rounded px-2 py-1 mt-1 font-sans leading-normal">
                  ⚠️ **Warning:** Context size is large. This may increase model inference latency.
                </div>
              )}
            </div>
          )}

          {/* Prompt Template Used */}
          {metrics.promptTemplate && (
            <div className="space-y-1 pt-1">
              <span className="text-zinc-500 block mb-1">Prompt Template Used:</span>
              <textarea
                readOnly
                value={metrics.promptTemplate}
                className="w-full h-24 bg-zinc-950 border border-zinc-800/80 rounded-lg p-2 text-[9px] text-zinc-400 font-mono resize-none focus:outline-none scrollbar-thin select-text"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
