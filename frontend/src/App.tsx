import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatArea } from './components/ChatArea';
import { ChatInput } from './components/ChatInput';
import { Conversation, Message, SystemStatus, PdfDocument, SourceChunk, PerformanceMetrics } from './types';
import { api, isVisionModel } from './services/api';
import { dbService } from './services/db';
import { Menu, GraduationCap } from 'lucide-react';
import { DiagnosticsWizard } from './components/DiagnosticsWizard';
import { ModelManager } from './components/ModelManager';

const LOCAL_STORAGE_ACTIVE_KEY = '2nd_teacher_active_conv_id';
const LOCAL_STORAGE_TOP_K_KEY = '2nd_teacher_settings_top_k';
const LOCAL_STORAGE_HISTORY_WINDOW_KEY = '2nd_teacher_settings_history_window';
const LOCAL_STORAGE_RESPONSE_MODE_KEY = '2nd_teacher_settings_response_mode';

// Clean prefix words from prompt to generate concise conversation titles
function generateCleanTitle(prompt: string): string {
  if (!prompt) return 'New Conversation';
  
  let clean = prompt.trim();
  
  // Remove common question prefixes/fillers case-insensitively
  const prefixes = [
    /^(explain|describe|summarize|tell me about|what is|what are|how to|how do|how does|write a|help me learn)\s+/i,
    /^(can you|please|could you)\s+/i
  ];
  
  for (const regex of prefixes) {
    clean = clean.replace(regex, '');
  }
  
  // Remove question marks at the end
  clean = clean.replace(/\?+$/, '');
  
  // Capitalize first letters of major words
  clean = clean
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
    
  if (clean.length > 30) {
    clean = clean.substring(0, 27) + '...';
  }
  
  return clean || 'New Conversation';
}

export const App: React.FC = () => {
  // --- States ---
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isThinking, setIsThinking] = useState(false);

  // --- Settings States ---
  const [topK, setTopK] = useState<number>(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_TOP_K_KEY);
    return saved ? parseInt(saved, 10) : 3;
  });
  const [historyWindow, setHistoryWindow] = useState<number>(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_HISTORY_WINDOW_KEY);
    return saved ? parseInt(saved, 10) : 6;
  });
  const [responseMode, setResponseMode] = useState<'fast' | 'reasoning' | 'coding' | 'teacher'>(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_RESPONSE_MODE_KEY);
    if (saved === 'concise') return 'fast';
    if (saved === 'detailed') return 'reasoning';
    return (saved as any) || 'fast';
  });

  const handleTopKChange = (val: number) => {
    setTopK(val);
    localStorage.setItem(LOCAL_STORAGE_TOP_K_KEY, String(val));
  };

  const handleHistoryWindowChange = (val: number) => {
    setHistoryWindow(val);
    localStorage.setItem(LOCAL_STORAGE_HISTORY_WINDOW_KEY, String(val));
  };

  const handleResponseModeChange = (mode: 'fast' | 'reasoning' | 'coding' | 'teacher') => {
    setResponseMode(mode);
    localStorage.setItem(LOCAL_STORAGE_RESPONSE_MODE_KEY, mode);
  };
  const [factCheck, setFactCheck] = useState<boolean>(() => {
    return localStorage.getItem('PREF_FACT_CHECK') === 'true';
  });
  const handleFactCheckChange = (val: boolean) => {
    setFactCheck(val);
    localStorage.setItem('PREF_FACT_CHECK', String(val));
  };
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSetupComplete, setIsSetupComplete] = useState(false);
  const [activeView, setActiveView] = useState<'chat' | 'models'>('chat');
  const [systemStatus, setSystemStatus] = useState<SystemStatus>({
    online: false,
    ollamaOnline: false,
    configuredModel: '',
    availableModels: [],
    modelLoaded: false,
  });
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // --- PDF States ---
  const [uploadedPdfs, setUploadedPdfs] = useState<PdfDocument[]>([]);
  const [activePdfId, setActivePdfId] = useState<string | null>(null);
  const [isPdfChatMode, setIsPdfChatMode] = useState(false);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [pdfUploadProgress, setPdfUploadProgress] = useState(0);

  // --- Initial Load ---
  useEffect(() => {
    // 1. Load conversations from IndexedDB
    const loadConversations = async () => {
      try {
        const convs = await dbService.getAllConversations();
        setConversations(convs);
        // Always start with a fresh welcome screen ("New Chat" state) on page reload
        setActiveId(null);
      } catch (e) {
        console.error('Failed to load saved conversations from IndexedDB', e);
      }
    };
    loadConversations();

    // 2. Perform system check
    checkSystemStatus();

    // 3. Fetch PDFs list from backend
    fetchPdfs();

    // 4. Set up status polling (every 10 seconds)
    const interval = setInterval(() => {
      checkSystemStatus();
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  // --- Helper: Save to IndexedDB ---
  const saveConversations = async (updatedConvs: Conversation[]) => {
    setConversations(updatedConvs);
    try {
      await Promise.all(updatedConvs.map(c => dbService.saveConversation(c)));
    } catch (e) {
      console.error('Failed to save conversations to IndexedDB', e);
    }
  };

  const saveActiveId = (id: string | null) => {
    setActiveId(id);
    if (id) {
      localStorage.setItem(LOCAL_STORAGE_ACTIVE_KEY, id);
    } else {
      localStorage.removeItem(LOCAL_STORAGE_ACTIVE_KEY);
    }
  };

  const fetchPdfs = async () => {
    try {
      const pdfsList = await api.getPdfs();
      setUploadedPdfs(pdfsList);
    } catch (error) {
      console.error('Failed to fetch PDFs list', error);
    }
  };

  // --- PDF Handlers ---
  const handleUploadPdf = async (file: File) => {
    setIsUploadingPdf(true);
    setPdfUploadProgress(0);
    try {
      const newPdf = await api.uploadPdf(file, (pct) => {
        setPdfUploadProgress(pct);
      });
      setUploadedPdfs(prev => [...prev, newPdf]);
      setActivePdfId(newPdf.id);
      setIsPdfChatMode(true);
      setNotification({ message: `PDF "${file.name}" uploaded successfully`, type: 'success' });
    } catch (error: any) {
      console.error('PDF upload failure:', error);
      const errMsg = error.response?.data?.error || error.message || 'Failed to upload PDF.';
      setNotification({ message: errMsg, type: 'error' });
      throw new Error(errMsg);
    } finally {
      setIsUploadingPdf(false);
      setPdfUploadProgress(0);
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleDeletePdf = async (pdfId: string) => {
    try {
      const success = await api.deletePdf(pdfId);
      if (success) {
        setUploadedPdfs(prev => prev.filter(p => p.id !== pdfId));
        if (activePdfId === pdfId) {
          setActivePdfId(null);
          setIsPdfChatMode(false);
        }
        setNotification({ message: 'Document removed successfully', type: 'success' });
      } else {
        setNotification({ message: 'Failed to delete PDF', type: 'error' });
      }
    } catch (error: any) {
      console.error('Failed to delete PDF:', error);
      setNotification({ message: error.message || 'Error deleting PDF', type: 'error' });
    } finally {
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleSelectPdf = (pdfId: string | null) => {
    setActivePdfId(pdfId);
    if (!pdfId) {
      setIsPdfChatMode(false);
    }
  };

  // --- Actions ---
  const checkSystemStatus = async () => {
    const status = await api.checkStatus();
    setSystemStatus(status);
  };



  const handleShowPdfSummary = (pdfName: string, summary: string) => {
    // 1. Determine active conversation or auto-create a new one
    let currentConvId = activeId;
    let currentConv = conversations.find(c => c.id === currentConvId);

    if (!currentConvId || !currentConv) {
      currentConvId = crypto.randomUUID();
      currentConv = {
        id: currentConvId,
        title: `Summary: ${pdfName}`,
        messages: [],
        createdAt: Date.now(),
      };
    }

    // 2. Build summary message
    const summaryMessage: Message = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: `### 🧑‍🏫 AI Summary: **${pdfName}**\n\n${summary}`,
      timestamp: Date.now(),
    };

    // 3. Append to conversation history
    const updatedConv: Conversation = {
      ...currentConv,
      messages: [...currentConv.messages, summaryMessage],
    };

    let updatedConvs: Conversation[];
    if (conversations.some(c => c.id === currentConvId)) {
      updatedConvs = conversations.map(c => c.id === currentConvId ? updatedConv : c);
    } else {
      updatedConvs = [updatedConv, ...conversations];
    }

    saveConversations(updatedConvs);
    saveActiveId(currentConvId);
    setNotification({ message: 'Summary added to chat area', type: 'success' });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleNewChat = () => {
    const newId = crypto.randomUUID();
    const newConv: Conversation = {
      id: newId,
      title: 'New Conversation',
      messages: [],
      createdAt: Date.now(),
    };
    const updated = [newConv, ...conversations];
    saveConversations(updated);
    saveActiveId(newId);
  };

  const handleSelectConversation = (id: string) => {
    saveActiveId(id);
  };

  const handleDeleteConversation = async (id: string) => {
    const updated = conversations.filter(c => c.id !== id);
    setConversations(updated);
    try {
      await dbService.deleteConversation(id);
    } catch (e) {
      console.error('Failed to delete conversation from IndexedDB', e);
    }
    
    if (activeId === id) {
      if (updated.length > 0) {
        saveActiveId(updated[0].id);
      } else {
        saveActiveId(null);
      }
    }
  };

  const handleRenameConversation = (id: string, newTitle: string) => {
    const updated = conversations.map(c => 
      c.id === id ? { ...c, title: newTitle } : c
    );
    saveConversations(updated);
  };

  // --- Vision States & Helpers ---
  const [selectedImages, setSelectedImages] = useState<{ id: string; blob: Blob; previewUrl: string }[]>([]);

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1];
        if (localStorage.getItem('DEBUG_VISION') !== 'false') {
          console.log(`[DEBUG] ✓ Base64 created: converted blob of size ${blob.size} bytes, base64 length: ${base64.length}, prefix: ${base64.substring(0, 30)}...`);
        }
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const resolveMessageImages = async (msgs: Message[]): Promise<any[]> => {
    const resolved = [];
    for (const m of msgs) {
      const resolvedMsg: any = { role: m.role, content: m.content };
      if (m.imageIds && m.imageIds.length > 0) {
        const base64Images: string[] = [];
        for (const imgId of m.imageIds) {
          try {
            const blob = await dbService.getImage(imgId);
            if (blob) {
              if (localStorage.getItem('DEBUG_VISION') !== 'false') {
                console.log(`[DEBUG] ✓ IndexedDB loaded: retrieved image ${imgId} of size ${blob.size} bytes.`);
              }
              const base64 = await blobToBase64(blob);
              base64Images.push(base64);
            } else {
              console.warn(`[DEBUG] Failed to resolve image ${imgId}: blob is null/undefined in IndexedDB`);
            }
          } catch (e) {
            console.warn(`Failed to resolve image ${imgId}:`, e);
          }
        }
        if (base64Images.length > 0) {
          resolvedMsg.images = base64Images;
        }
      }
      resolved.push(resolvedMsg);
    }
    return resolved;
  };

  const isVisionEnabled = systemStatus.configuredModel ? isVisionModel(systemStatus.configuredModel) : false;

  const handleSendMessage = async (overrideText?: string) => {
    const textToSend = (overrideText || inputText).trim();
    if ((!textToSend && selectedImages.length === 0) || isLoading) return;

    // Ensure we have an active conversation
    let currentConvId = activeId;
    let currentConv = conversations.find(c => c.id === currentConvId);

    if (!currentConvId || !currentConv) {
      currentConvId = crypto.randomUUID();
      currentConv = {
        id: currentConvId,
        title: 'New Conversation',
        messages: [],
        createdAt: Date.now(),
      };
    }

    // 1. Save selected images to IndexedDB
    const imageIds = selectedImages.map(img => img.id);
    try {
      await Promise.all(selectedImages.map(img => dbService.saveImage(img.id, img.blob)));
      if (imageIds.length > 0 && localStorage.getItem('DEBUG_VISION') !== 'false') {
        console.log(`[DEBUG] ✓ Image stored: Saved ${imageIds.length} image(s) to IndexedDB.`);
      }
    } catch (e) {
      console.error('Failed to save image blobs to IndexedDB:', e);
    }

    let preferredModel = systemStatus.configuredModel || 'qwen3';
    if (responseMode === 'reasoning' || responseMode === 'teacher') {
      preferredModel = localStorage.getItem('PREF_REASONING_MODEL') || 'deepseek-r1:8b';
    } else {
      preferredModel = localStorage.getItem('PREF_CODING_MODEL') || 'qwen3';
    }
    const activeModel = preferredModel;

    // 2. Construct user message
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: textToSend,
      timestamp: Date.now(),
      modelUsed: activeModel,
      ...(imageIds.length > 0 ? { imageIds } : {})
    };

    // 3. Add message to state
    const updatedMessages = [...currentConv.messages, userMessage];
    
    // Auto-update conversation title if it is "New Conversation" or "New Chat" and this is the first prompt
    const isFirstPrompt = currentConv.messages.length === 0 || 
                          currentConv.title === 'New Conversation' || 
                          currentConv.title === 'New Chat';
    const originalTitle = currentConv.title;
    const titleText = textToSend || (imageIds.length > 0 ? `Image Analysis (${imageIds.length})` : 'New Conversation');
    const newTitle = isFirstPrompt 
      ? generateCleanTitle(titleText)
      : originalTitle;

    // 4. Create placeholder assistant message for streaming response
    const assistantMessageId = crypto.randomUUID();
    const placeholderAssistant: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '', // starts empty, tokens will append here
      timestamp: Date.now(),
      modelUsed: activeModel,
    };

    const updatedConv: Conversation = {
      ...currentConv,
      title: newTitle,
      messages: [...updatedMessages, placeholderAssistant],
    };

    let updatedConvs: Conversation[];
    if (conversations.some(c => c.id === currentConvId)) {
      updatedConvs = conversations.map(c => c.id === currentConvId ? updatedConv : c);
    } else {
      updatedConvs = [updatedConv, ...conversations];
    }

    setConversations(updatedConvs);
    await dbService.saveConversation(updatedConv);
    saveActiveId(currentConvId);
    
    // Clear input bar and active selection
    setInputText('');
    setSelectedImages([]);
    setIsLoading(true);
    setIsThinking(true); // show typing animation initially

    let accumulatedContent = '';
    let accumulatedThinking = '';

    try {
      // Filter out connection error warning boxes to avoid model confusion
      const chatHistoryFiltered = updatedMessages
        .filter(m => !m.content.startsWith('⚠️ **Error generating response:**'));
      
      const chatHistory = await resolveMessageImages(chatHistoryFiltered);

      const onChunk = (chunk: string, thinking: string) => {
        setIsThinking(false); // hide thinking indicator immediately when first chunk arrives
        if (chunk) accumulatedContent += chunk;
        if (thinking) accumulatedThinking += thinking;

        // Update message state & IndexedDB in real-time
        setConversations(prevConvs => {
          const updated = prevConvs.map(c => {
            if (c.id === currentConvId) {
              const updatedConv = {
                ...c,
                messages: c.messages.map(m => 
                  m.id === assistantMessageId 
                    ? { ...m, content: accumulatedContent, thinking: accumulatedThinking } 
                    : m
                )
              };
              dbService.saveConversation(updatedConv).catch(e => console.error(e));
              return updatedConv;
            }
            return c;
          });
          return updated;
        });
      };

      const onDone = (sourceChunks?: SourceChunk[], metrics?: PerformanceMetrics) => {
        setIsLoading(false);
        setIsThinking(false);

        // Attach sourceChunks + metrics to the completed assistant message
        if (sourceChunks || metrics) {
          setConversations(prevConvs => {
            const updated = prevConvs.map(c => {
              if (c.id === currentConvId) {
                const updatedConv = {
                  ...c,
                  messages: c.messages.map(m =>
                    m.id === assistantMessageId
                      ? { ...m, sourceChunks, metrics, modelUsed: metrics?.model || activeModel }
                      : m
                  )
                };
                dbService.saveConversation(updatedConv).catch(e => console.error(e));
                return updatedConv;
              }
              return c;
            });
            return updated;
          });
        }

        checkSystemStatus();
      };

      const onError = (error: any) => {
        console.error('Chat stream error:', error);
        setIsLoading(false);
        setIsThinking(false);

        const errorMessageString = error.message || 'An error occurred during response streaming.';
        
        setConversations(prevConvs => {
          const finalContent = accumulatedContent 
            ? `${accumulatedContent}\n\n⚠️ **Stream interrupted:** ${errorMessageString}`
            : `⚠️ **Error generating response:**\n\n${errorMessageString}`;

          const updated = prevConvs.map(c => {
            if (c.id === currentConvId) {
              const updatedConv = {
                ...c,
                messages: c.messages.map(m => 
                  m.id === assistantMessageId 
                    ? { ...m, content: finalContent } 
                    : m
                )
              };
              dbService.saveConversation(updatedConv).catch(e => console.error(e));
              return updatedConv;
            }
            return c;
          });
          return updated;
        });
        checkSystemStatus();
      };

      const settingsPayload = { topK, historyWindow, responseMode, factCheck };
      if (localStorage.getItem('DEBUG_VISION') !== 'false') {
        const hasImages = chatHistory.some(m => m.images && m.images.length > 0);
        console.log(`[DEBUG] ✓ Frontend payload built: messages:`, chatHistory.map(m => ({
          role: m.role,
          content: m.content.substring(0, 100) + (m.content.length > 100 ? '...' : ''),
          imagesCount: m.images ? m.images.length : 0
        })), `settings:`, settingsPayload, `hasImages:`, hasImages);
      }

      if (isPdfChatMode && activePdfId) {
        await api.pdfChatStream(
          chatHistory,
          activePdfId,
          activeModel,
          settingsPayload,
          onChunk,
          (sourceChunks, metrics) => onDone(sourceChunks, metrics),
          onError
        );
      } else {
        await api.chatStream(
          chatHistory,
          activeModel,
          settingsPayload,
          onChunk,
          (metrics) => onDone(undefined, metrics),
          onError
        );
      }
    } catch (err: any) {
      console.error('Unhandled try-catch error in streaming handler:', err);
      setIsLoading(false);
      setIsThinking(false);
      checkSystemStatus();
    }
  };

  // --- Active Chat Details ---
  const activeConversation = conversations.find(c => c.id === activeId);
  const activeMessages = activeConversation ? activeConversation.messages : [];

  // Determine if input should be disabled
  // Input is disabled if Node API is down OR Ollama itself is down OR the model is not found
  const isInputDisabled = !systemStatus.online || !systemStatus.ollamaOnline || !systemStatus.modelLoaded;
  
  if (!isSetupComplete) {
    return <DiagnosticsWizard onComplete={() => setIsSetupComplete(true)} />;
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100 font-sans">
      
      {/* Sidebar Panel */}
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        onRenameConversation={handleRenameConversation}
        systemStatus={systemStatus}
        checkStatus={checkSystemStatus}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        uploadedPdfs={uploadedPdfs}
        activePdfId={activePdfId}
        onSelectPdf={handleSelectPdf}
        onDeletePdf={handleDeletePdf}
        onUploadPdf={handleUploadPdf}
        isPdfChatMode={isPdfChatMode}
        onTogglePdfChatMode={setIsPdfChatMode}
        isUploadingPdf={isUploadingPdf}
        pdfUploadProgress={pdfUploadProgress}
        onShowSummary={handleShowPdfSummary}
        topK={topK}
        onTopKChange={handleTopKChange}
        historyWindow={historyWindow}
        onHistoryWindowChange={handleHistoryWindowChange}
        factCheck={factCheck}
        onFactCheckChange={handleFactCheckChange}
        onOpenModelManager={() => setActiveView('models')}
      />

      {activeView === 'models' ? (
        <ModelManager onBackToChat={() => setActiveView('chat')} />
      ) : (
        /* Main Chat Container */
        <div className="flex-1 flex flex-col h-full overflow-hidden relative">
          
          {/* Mobile Header Bar */}
          <header className="flex md:hidden items-center justify-between px-4 py-3 border-b border-white/5 bg-zinc-950/60 backdrop-blur-md z-30 select-none">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Menu size={20} />
            </button>
            
            <div className="flex items-center gap-1.5">
              <GraduationCap size={15} className="text-purple-400 fill-purple-500/10" />
              <span className="font-extrabold text-sm tracking-tight text-white">2nd Teacher</span>
            </div>

            {/* Invisible placeholder for symmetry */}
            <div className="w-8" />
          </header>

          {/* Messaging Board */}
          <ChatArea
            messages={activeMessages}
            isLoading={isLoading}
            isThinking={isThinking}
            systemStatus={systemStatus}
            checkStatus={checkSystemStatus}
            isPdfMode={isPdfChatMode}
          />

          {/* Fixed Chat Input Controls */}
          <ChatInput
            value={inputText}
            onChange={setInputText}
            onSubmit={handleSendMessage}
            isLoading={isLoading}
            disabled={isInputDisabled}
            responseMode={responseMode}
            onResponseModeChange={handleResponseModeChange}
            selectedImages={selectedImages}
            onAddImages={(imgs) => setSelectedImages((prev) => [...prev, ...imgs])}
            onRemoveImage={(id) => {
              setSelectedImages((prev) => {
                const target = prev.find((img) => img.id === id);
                if (target) URL.revokeObjectURL(target.previewUrl);
                return prev.filter((img) => img.id !== id);
              });
            }}
            isVisionEnabled={isVisionEnabled}
            activeModelName={
              selectedImages.length > 0
                ? 'llava:7b'
                : responseMode === 'reasoning' || responseMode === 'teacher'
                ? (localStorage.getItem('PREF_REASONING_MODEL') || 'deepseek-r1:8b')
                : (localStorage.getItem('PREF_CODING_MODEL') || 'qwen3')
            }
          />
        </div>
      )}

      {/* Toast Notification */}
      {notification && (
        <div 
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border transition-all duration-300 transform translate-y-0 animate-in fade-in slide-in-from-bottom-5 ${
            notification.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-950/80 border-rose-500/30 text-rose-200'
          }`}
        >
          <div className={`w-2 h-2 rounded-full ${notification.type === 'success' ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
          <span className="text-xs font-semibold">{notification.message}</span>
        </div>
      )}
    </div>
  );
};
export default App;
