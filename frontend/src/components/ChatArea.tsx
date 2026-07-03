import React, { useRef, useEffect, useState } from 'react';
import { Message, SystemStatus } from '../types';
import { MessageItem } from './MessageItem';
import { TypingIndicator } from './TypingIndicator';
import { AlertCircle, Terminal, GraduationCap, Sparkles } from 'lucide-react';

interface ChatAreaProps {
  messages: Message[];
  isLoading: boolean;
  isThinking: boolean;
  systemStatus: SystemStatus;
  checkStatus: () => void;
  isPdfMode?: boolean;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  messages,
  isLoading,
  isThinking,
  systemStatus,
  checkStatus,
  isPdfMode = false,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const prevMessagesLengthRef = useRef(messages.length);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    // Check if user is scrolled near the bottom (within 120px threshold)
    const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 120;
    setShouldAutoScroll(isAtBottom);
  };

  useEffect(() => {
    const prevLength = prevMessagesLengthRef.current;
    prevMessagesLengthRef.current = messages.length;

    // Force scrolling to bottom on new message submission
    if (messages.length > prevLength) {
      setShouldAutoScroll(true);
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (shouldAutoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, shouldAutoScroll]);

  const showWelcome = messages.length === 0;



  return (
    <div className="flex-1 flex flex-col overflow-hidden relative">
      {/* Scrollable messages container */}
      <div 
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto py-4 flex flex-col"
      >
        {showWelcome ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 max-w-2xl mx-auto my-auto select-none">
            {/* Elegant glassmorphic branding block */}
            <div className="relative mb-6">
              <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 opacity-20 blur-lg animate-pulse-slow"></div>
              <div className="relative w-20 h-20 rounded-full bg-zinc-900 border border-purple-500/30 flex items-center justify-center">
                <GraduationCap size={36} className="text-purple-400 fill-purple-500/10" />
              </div>
              <div className="absolute -bottom-1 -right-1 bg-purple-600 text-white rounded-full p-1 border border-zinc-950">
                <Sparkles size={12} />
              </div>
            </div>

            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white mb-2 bg-gradient-to-r from-white via-zinc-200 to-purple-300 bg-clip-text text-transparent">
              Welcome to 2nd Teacher
            </h1>
            <p className="text-sm md:text-base text-zinc-400 font-medium max-w-md">
              Your local AI companion.
            </p>

            {/* Offline Alert if Ollama or Backend is down */}
            {!systemStatus.online ? (
              <div className="mt-8 p-4 rounded-xl border border-rose-500/20 bg-rose-500/5 text-rose-200 text-xs md:text-sm flex flex-col items-center max-w-md">
                <div className="flex items-center gap-2 font-semibold mb-1">
                  <AlertCircle size={16} className="text-rose-400" />
                  <span>Backend Offline</span>
                </div>
                <p className="text-zinc-400 text-center mb-3 text-[11px] leading-relaxed">
                  The Node.js + Express backend server is not running on port 5000. Start it by running:
                </p>
                <code className="px-3 py-1 bg-zinc-950 border border-white/5 rounded text-[10px] text-rose-300 font-mono flex items-center gap-1.5 select-all">
                  <Terminal size={10} /> npm run dev
                </code>
              </div>
            ) : !systemStatus.ollamaOnline ? (
              <div className="mt-8 p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-200 text-xs md:text-sm flex flex-col items-center max-w-md">
                <div className="flex items-center gap-2 font-semibold mb-1">
                  <AlertCircle size={16} className="text-amber-400" />
                  <span>Ollama Offline</span>
                </div>
                <p className="text-zinc-400 text-center mb-3 text-[11px] leading-relaxed">
                  Ollama is not running locally. Please open the Ollama app on your machine or start the Ollama service.
                </p>
                <button
                  onClick={checkStatus}
                  className="px-3 py-1.5 bg-zinc-850 hover:bg-zinc-800 border border-white/5 rounded text-xs text-white transition-colors cursor-pointer"
                >
                  Retry Connection
                </button>
              </div>
            ) : !systemStatus.modelLoaded ? (
              <div className="mt-8 p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-200 text-xs md:text-sm flex flex-col items-center max-w-md">
                <div className="flex items-center gap-2 font-semibold mb-1">
                  <AlertCircle size={16} className="text-amber-400" />
                  <span>Model Missing ({systemStatus.configuredModel})</span>
                </div>
                <p className="text-zinc-400 text-center mb-3 text-[11px] leading-relaxed">
                  The model <strong>{systemStatus.configuredModel}</strong> is not pulled in Ollama. Pull it by running:
                </p>
                <code className="px-3 py-1.5 bg-zinc-950 border border-white/5 rounded text-[10px] text-amber-300 font-mono flex items-center gap-1.5 select-all">
                  <Terminal size={10} /> ollama pull {systemStatus.configuredModel}
                </code>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="w-full flex flex-col pb-4">
            {messages.map((message) => {
              if (message.role === 'assistant' && !message.content && isThinking) {
                return null;
              }
              return <MessageItem key={message.id} message={message} isPdfMode={isPdfMode} />;
            })}
            {isLoading && isThinking && (
              <div className="w-full bg-white/[0.01] border-y border-white/[0.01]">
                <div className="flex gap-4 p-4 md:p-6 max-w-4xl mx-auto items-start">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-zinc-800/80 border border-purple-500/20 flex items-center justify-center">
                    <GraduationCap size={15} className="text-purple-400 fill-purple-500/20" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 select-none">
                      <span className="font-medium">2nd Teacher</span>
                      <span>•</span>
                      <span className="text-[10px] italic">thinking...</span>
                    </div>
                    <TypingIndicator />
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>
    </div>
  );
};
