import React, { useState } from 'react';
import { Conversation, SystemStatus, PdfDocument } from '../types';
import { PdfSection } from './PdfSection';
import { isChatModel } from '../services/api';

import { 
  MessageSquare, Plus, Trash2, Edit2, Check, X, 
  RefreshCw, AlertCircle, GraduationCap, ChevronLeft, Cpu,
  Sliders, ChevronUp, ChevronDown
} from 'lucide-react';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onRenameConversation: (id: string, newTitle: string) => void;
  systemStatus: SystemStatus;
  checkStatus: () => void;
  isOpen: boolean;
  onClose: () => void;
  onOpenModelManager?: () => void;

  // PDF Props
  uploadedPdfs: PdfDocument[];
  activePdfId: string | null;
  onSelectPdf: (id: string | null) => void;
  onDeletePdf: (id: string) => void;
  onUploadPdf: (file: File) => Promise<void>;
  isPdfChatMode: boolean;
  onTogglePdfChatMode: (mode: boolean) => void;
  isUploadingPdf: boolean;
  pdfUploadProgress: number;
  onShowSummary: (pdfName: string, summary: string) => void;
  topK: number;
  onTopKChange: (val: number) => void;
  historyWindow: number;
  onHistoryWindowChange: (val: number) => void;
  factCheck?: boolean;
  onFactCheckChange?: (val: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onRenameConversation,
  systemStatus,
  checkStatus,
  isOpen,
  onClose,
  uploadedPdfs,
  activePdfId,
  onSelectPdf,
  onDeletePdf,
  onUploadPdf,
  isPdfChatMode,
  onTogglePdfChatMode,
  isUploadingPdf,
  pdfUploadProgress,
  onShowSummary,
  topK,
  onTopKChange,
  historyWindow,
  onHistoryWindowChange,
  factCheck = false,
  onFactCheckChange,
  onOpenModelManager
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const handleStartRename = (e: React.MouseEvent, conv: Conversation) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const handleSaveRename = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (editTitle.trim()) {
      onRenameConversation(id, editTitle.trim());
    }
    setEditingId(null);
  };

  const handleCancelRename = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(null);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await checkStatus();
    setTimeout(() => setIsRefreshing(false), 800);
  };

  const getStatusBadge = () => {
    if (!systemStatus.online) {
      return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300">
          <AlertCircle size={14} className="animate-pulse text-rose-400" />
          <div className="flex-1 text-[11px] font-medium leading-tight">
            <span>Server Offline</span>
            <span className="block text-[9px] text-zinc-500">Node API down</span>
          </div>
        </div>
      );
    }
    if (!systemStatus.ollamaOnline) {
      return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300">
          <AlertCircle size={14} className="text-amber-400" />
          <div className="flex-1 text-[11px] font-medium leading-tight">
            <span>Ollama Offline</span>
            <span className="block text-[9px] text-zinc-500">Ollama app not running</span>
          </div>
        </div>
      );
    }
    if (!systemStatus.modelLoaded) {
      return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300">
          <AlertCircle size={14} className="text-amber-400" />
          <div className="flex-1 text-[11px] font-medium leading-tight">
            <span>Model Missing</span>
            <span className="block text-[9px] text-zinc-500">Need pull {systemStatus.configuredModel}</span>
          </div>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
        <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        <div className="flex-1 text-[11px] font-medium leading-tight">
          <span>Connected</span>
          <span className="block text-[9px] text-zinc-400 font-mono truncate">{systemStatus.configuredModel}</span>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div 
          onClick={onClose}
          className="md:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-40 transition-opacity"
        />
      )}

      {/* Sidebar Panel */}
      <div
        className={`fixed md:relative inset-y-0 left-0 w-72 glass-panel border-r border-white/5 flex flex-col z-50 transform md:transform-none transition-transform duration-300 select-none ${
          isOpen ? 'translate-x-0' : '-translate-x-0 md:translate-x-0'
        } ${!isOpen && 'max-md:-translate-x-full'}`}
      >
        {/* Header / Branding */}
        <div className="p-4 flex items-center justify-between border-b border-white/5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center shadow-md shadow-purple-950/20">
              <GraduationCap size={15} className="text-white fill-white/20" />
            </div>
            <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-purple-400 to-pink-300 bg-clip-text text-transparent">
              2nd Teacher
            </span>
          </div>
          
          <div className="flex items-center gap-1">
            {/* Refresh status */}
            <button
              onClick={handleRefresh}
              className={`p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-white/5 transition-all cursor-pointer ${
                isRefreshing ? 'animate-spin text-purple-400' : ''
              }`}
              title="Refresh status"
            >
              <RefreshCw size={14} />
            </button>
            {/* Close Mobile Sidebar */}
            <button
              onClick={onClose}
              className="md:hidden p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-white/5 transition-all cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
          </div>
        </div>

        {/* New Chat Action */}
        <div className="p-3">
          <button
            onClick={() => {
              onNewChat();
              onClose(); // Auto close on mobile
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-purple-600/10 hover:bg-purple-600/20 border border-purple-500/25 text-purple-200 hover:text-white transition-all duration-200 shadow-sm font-semibold text-sm cursor-pointer"
          >
            <Plus size={16} />
            <span>New Chat</span>
          </button>
        </div>

        {/* Middle scrollable content */}
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-1">
          {/* Model Selector Section */}
          {/* Models Section */}
          <div className="px-4 py-3 border-b border-white/5 space-y-3">
            <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest px-1 pt-1 select-none">
              Installed Models
            </div>
            
            <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
              {systemStatus.availableModels.filter(isChatModel).length === 0 ? (
                <div className="text-[11px] text-zinc-600 px-1 italic select-none">
                  {systemStatus.ollamaOnline ? 'No models installed' : 'Ollama is offline'}
                </div>
              ) : (
                systemStatus.availableModels.filter(isChatModel).map((model) => {
                  return (
                    <div
                      key={model}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs border border-white/5 text-zinc-400 font-mono flex items-center justify-between bg-zinc-950/40 select-text"
                    >
                      <span className="truncate flex items-center gap-1.5 flex-1 pr-1">
                        <span className="truncate">{model}</span>
                        {(model.toLowerCase().includes('qwen3') || model.toLowerCase() === 'qwen3') && (
                          <span className="text-[8px] px-1 py-0.2 rounded bg-purple-500/10 border border-purple-500/20 text-purple-300 font-mono tracking-wider scale-95 shrink-0 select-none">
                            ⚡ Fast Rec
                          </span>
                        )}
                        {(model.toLowerCase().includes('deepseek') || model.toLowerCase().includes('r1')) && (
                          <span className="text-[8px] px-1 py-0.2 rounded bg-pink-500/10 border border-pink-500/20 text-pink-300 font-mono tracking-wider scale-95 shrink-0 select-none">
                            🧠 Reason Rec
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* PDF Section */}
          <PdfSection
            uploadedPdfs={uploadedPdfs}
            activePdfId={activePdfId}
            onSelectPdf={onSelectPdf}
            onDeletePdf={onDeletePdf}
            onUploadPdf={onUploadPdf}
            isPdfChatMode={isPdfChatMode}
            onTogglePdfChatMode={onTogglePdfChatMode}
            isUploading={isUploadingPdf}
            uploadProgress={pdfUploadProgress}
            onShowSummary={onShowSummary}
          />

          {/* RAG & Chat Settings Section */}
          <div className="px-4 py-3 border-b border-white/5 space-y-2">
            <button 
              onClick={() => setShowSettings(!showSettings)}
              className="w-full flex items-center justify-between text-[10px] font-bold text-zinc-500 uppercase tracking-widest px-1 cursor-pointer hover:text-zinc-300 transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <Sliders size={12} className="text-zinc-500" />
                <span>Advance Setting</span>
              </div>
              {showSettings ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
            </button>
            
            {showSettings && (
              <div className="space-y-3 pt-2 animate-in fade-in slide-in-from-top-1 duration-200">
                {/* Top K */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-zinc-400 font-semibold block px-0.5">
                    Retrieval Chunks (Top K):
                  </label>
                  <select
                    value={topK}
                    onChange={(e) => onTopKChange(parseInt(e.target.value, 10))}
                    className="w-full bg-zinc-900 border border-white/5 hover:border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-zinc-300 outline-none cursor-pointer focus:border-purple-500/40"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => (
                      <option key={k} value={k}>
                        Top K = {k} {k === 3 ? '(Default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* History Window */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-zinc-400 font-semibold block px-0.5">
                    History Window (Messages):
                  </label>
                  <select
                    value={historyWindow}
                    onChange={(e) => onHistoryWindowChange(parseInt(e.target.value, 10))}
                    className="w-full bg-zinc-900 border border-white/5 hover:border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-zinc-300 outline-none cursor-pointer focus:border-purple-500/40"
                  >
                    {[6, 8, 10].map((w) => (
                      <option key={w} value={w}>
                        {w} Messages {w === 6 ? '(Default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Fact Check Toggle */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <label className="text-[10px] text-zinc-400 font-semibold block">
                      Fact Check Mode:
                    </label>
                    <span className="text-[8px] px-1 py-0.2 rounded bg-purple-500/10 border border-purple-500/20 text-purple-300 font-mono tracking-wider scale-95 shrink-0 select-none">
                      BETA
                    </span>
                  </div>
                  <button
                    onClick={() => onFactCheckChange?.(!factCheck)}
                    className={`w-full flex items-center justify-between border rounded-xl px-3 py-2 text-xs outline-none cursor-pointer transition-all duration-200 select-none ${
                      factCheck 
                        ? 'bg-purple-950/20 border-purple-500/35 text-purple-200 shadow-sm shadow-purple-950/5'
                        : 'bg-zinc-900 border-white/5 text-zinc-400 hover:border-zinc-800'
                    }`}
                  >
                    <span>{factCheck ? 'Enabled (Verify Claims)' : 'Disabled'}</span>
                    <div className={`w-7 h-4 rounded-full flex items-center p-0.5 transition-colors duration-200 ${factCheck ? 'bg-purple-500' : 'bg-zinc-700'}`}>
                      <div className={`w-3 h-3 rounded-full bg-white transition-transform duration-200 transform ${factCheck ? 'translate-x-3' : 'translate-x-0'}`} />
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Chat History Header */}
          <div className="px-4 pt-4 pb-1 text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
            Conversations
          </div>

          {/* Chat History List */}
          <div className="px-2 py-1 space-y-1">
            {conversations.length === 0 ? (
              <div className="text-center py-8 text-zinc-600 text-xs font-medium">
                No conversations yet
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = conv.id === activeId;
                const isEditing = conv.id === editingId;

                return (
                  <div
                    key={conv.id}
                    onClick={() => {
                      if (!isEditing) {
                        onSelectConversation(conv.id);
                        onClose();
                      }
                    }}
                    className={`group relative flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all duration-200 text-sm ${
                      isActive
                        ? 'bg-purple-600/15 border border-purple-500/25 text-purple-100'
                        : 'hover:bg-white/[0.02] border border-transparent hover:border-white/5 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-8">
                      <MessageSquare 
                        size={14} 
                        className={`flex-shrink-0 ${isActive ? 'text-purple-400' : 'text-zinc-500'}`} 
                      />
                      {isEditing ? (
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveRename(e as any, conv.id);
                            if (e.key === 'Escape') handleCancelRename(e as any);
                          }}
                          className="bg-zinc-900 border border-purple-500/30 text-white rounded px-1.5 py-0.5 text-xs outline-none w-full"
                          autoFocus
                        />
                      ) : (
                        <span className="truncate font-medium">{conv.title}</span>
                      )}
                    </div>

                    {/* Actions (Only on Hover or if Active) */}
                    <div className="absolute right-2 flex items-center gap-0.5 group-hover:opacity-100 opacity-0 transition-opacity">
                      {isEditing ? (
                        <>
                          <button
                            onClick={(e) => handleSaveRename(e, conv.id)}
                            className="p-1 rounded text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            onClick={handleCancelRename}
                            className="p-1 rounded text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={(e) => handleStartRename(e, conv)}
                            className="p-1 rounded text-zinc-500 hover:text-zinc-300 hover:bg-white/5 cursor-pointer"
                            title="Rename chat"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteConversation(conv.id);
                            }}
                            className="p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            title="Delete chat"
                          >
                            <Trash2 size={12} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="p-4 border-t border-white/5 bg-zinc-950/40 space-y-3">
          {getStatusBadge()}
          
          {onOpenModelManager && (
            <button
              onClick={onOpenModelManager}
              className="w-full py-2 bg-purple-600/10 hover:bg-purple-600/20 text-purple-300 hover:text-white border border-purple-500/20 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none"
            >
              <Cpu size={13} />
              Manage AI Models
            </button>
          )}
          
          {/* Embedding Model Diagnostics Panel */}
          <div className="pt-2.5 border-t border-white/5 space-y-1.5 text-[10px] text-zinc-400 font-mono">
            <div className="flex items-center gap-1 text-[9px] font-bold text-zinc-500 uppercase tracking-wider">
              <span>Embedding Diagnostics</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-zinc-500">Model:</span>
              <span className="truncate max-w-[140px] text-zinc-300 font-medium" title={systemStatus.configuredEmbedModel || 'nomic-embed-text'}>
                {systemStatus.configuredEmbedModel || 'nomic-embed-text'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-zinc-500">Status:</span>
              <span>
                {systemStatus.embedModelLoaded ? (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[9px] font-bold uppercase tracking-wider">Loaded</span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[9px] font-bold uppercase tracking-wider">Missing</span>
                )}
              </span>
            </div>
          </div>

          <div className="text-[10px] text-zinc-500 flex justify-between items-center font-mono pt-1 select-none">
            <span>PORT: 5000</span>
            <button
              onClick={() => {
                localStorage.removeItem('hasCompletedSetup');
                window.location.reload();
              }}
              className="text-[9px] text-purple-400 hover:text-purple-300 hover:underline cursor-pointer font-sans font-semibold"
            >
              Run Diagnostics
            </button>
            <span>v1.0.0</span>
          </div>
        </div>
      </div>
    </>
  );
};
