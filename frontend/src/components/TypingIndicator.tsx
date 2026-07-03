import React from 'react';

export const TypingIndicator: React.FC = () => {
  return (
    <div className="flex items-center space-x-1.5 px-4 py-3 bg-zinc-900/40 border border-white/5 rounded-2xl max-w-[80px] justify-center shadow-inner">
      <span 
        className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" 
        style={{ animationDelay: '0ms', animationDuration: '1s' }} 
      />
      <span 
        className="w-2 h-2 bg-purple-400/85 rounded-full animate-bounce" 
        style={{ animationDelay: '150ms', animationDuration: '1s' }} 
      />
      <span 
        className="w-2 h-2 bg-purple-400/70 rounded-full animate-bounce" 
        style={{ animationDelay: '300ms', animationDuration: '1s' }} 
      />
    </div>
  );
};
