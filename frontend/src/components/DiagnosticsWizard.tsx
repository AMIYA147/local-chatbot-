import React, { useState, useEffect } from 'react';
import { GraduationCap, Sparkles, Copy, Check, RefreshCw, Download, ArrowRight, ShieldAlert, Cpu } from 'lucide-react';

export interface ModelDetail {
  name: string;
  purpose: string;
  installed: boolean;
  version?: string;
  size?: string;
}

export interface DiagnosticsReport {
  backend: { status: 'success' | 'fail'; message: string };
  ollama: { status: 'success' | 'fail'; message: string; installed: boolean; running: boolean };
  models: { status: 'success' | 'fail'; required: ModelDetail[] };
  database: { status: 'success' | 'fail'; sqlite: boolean; message: string };
  embedding: { status: 'success' | 'fail'; message: string };
  gpu: { status: 'success' | 'fail'; available: boolean; name: string; vram: string };
}

interface DiagnosticsWizardProps {
  onComplete: () => void;
}

type Step = 'splash' | 'checking' | 'wizard' | 'success';

export const DiagnosticsWizard: React.FC<DiagnosticsWizardProps> = ({ onComplete }) => {
  const [step, setStep] = useState<Step>('splash');
  const [report, setReport] = useState<DiagnosticsReport | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [customModel, setCustomModel] = useState({
    vision: localStorage.getItem('PREF_VISION_MODEL') || 'llava:7b',
    coding: localStorage.getItem('PREF_CODING_MODEL') || 'qwen3',
    embed: localStorage.getItem('PREF_EMBED_MODEL') || 'nomic-embed-text'
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [activeModelGuide, setActiveModelGuide] = useState<ModelDetail | null>(null);

  // Checks state variables
  const [backendCheck, setBackendCheck] = useState<'pending' | 'checking' | 'success' | 'fail'>('pending');
  const [ollamaCheck, setOllamaCheck] = useState<'pending' | 'checking' | 'success' | 'fail'>('pending');
  const [modelsCheck, setModelsCheck] = useState<'pending' | 'checking' | 'success' | 'fail'>('pending');
  const [dbCheck, setDbCheck] = useState<'pending' | 'checking' | 'success' | 'fail'>('pending');
  const [embeddingCheck, setEmbeddingCheck] = useState<'pending' | 'checking' | 'success' | 'fail'>('pending');

  const runDiagnosticSuite = async () => {
    setStep('checking');
    // Reset indicators
    setBackendCheck('checking');
    setOllamaCheck('pending');
    setModelsCheck('pending');
    setDbCheck('pending');
    setEmbeddingCheck('pending');

    try {
      // 1. Check Backend
      await new Promise(resolve => setTimeout(resolve, 800)); // smooth timing
      const res = await fetch('http://localhost:5000/api/diagnostics').catch(() => null);
      if (!res || !res.ok) {
        setBackendCheck('fail');
        return;
      }
      setBackendCheck('success');

      // 2. Check Ollama
      setOllamaCheck('checking');
      await new Promise(resolve => setTimeout(resolve, 800));
      const data = await res.json();
      const diag: DiagnosticsReport = data.report;
      setReport(diag);

      if (diag.ollama.status === 'fail') {
        setOllamaCheck('fail');
        setStep('wizard');
        return;
      }
      setOllamaCheck('success');

      // 3. Check Models
      setModelsCheck('checking');
      await new Promise(resolve => setTimeout(resolve, 800));
      if (diag.models.status === 'fail') {
        setModelsCheck('fail');
        setStep('wizard');
        return;
      }
      setModelsCheck('success');

      // 4. Check Database
      setDbCheck('checking');
      await new Promise(resolve => setTimeout(resolve, 800));
      if (diag.database.status === 'fail') {
        setDbCheck('fail');
        setStep('wizard');
        return;
      }
      setDbCheck('success');

      // 5. Check Embedding Engine
      setEmbeddingCheck('checking');
      await new Promise(resolve => setTimeout(resolve, 800));
      if (diag.embedding.status === 'fail') {
        setEmbeddingCheck('fail');
        setStep('wizard');
        return;
      }
      setEmbeddingCheck('success');

      // Everything passes!
      await new Promise(resolve => setTimeout(resolve, 1000));
      setStep('success');
      setTimeout(() => {
        onComplete();
      }, 1500);
    } catch (err) {
      setBackendCheck('fail');
    }
  };

  useEffect(() => {
    if (step === 'splash') {
      const timer = setTimeout(() => {
        runDiagnosticSuite();
      }, 2000);
      return () => clearTimeout(timer);
    }
    return;
  }, [step]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2500);
  };

  const handleSaveSettings = async () => {
    setIsSavingSettings(true);
    localStorage.setItem('PREF_VISION_MODEL', customModel.vision);
    localStorage.setItem('PREF_CODING_MODEL', customModel.coding);
    localStorage.setItem('PREF_EMBED_MODEL', customModel.embed);
    // Ping backend to switch active model in memory if relevant
    await fetch('http://localhost:5000/api/models/select', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: customModel.coding })
    }).catch(() => null);
    
    setIsSavingSettings(false);
    runDiagnosticSuite();
  };

  const handleLaunch = () => {
    localStorage.setItem('hasCompletedSetup', 'true');
    onComplete();
  };

  return (
    <div className="min-h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-4 relative overflow-hidden select-none">
      
      {/* Decorative ambient background glows */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-purple-600/10 blur-[120px] pointer-events-none animate-pulse-slow"></div>
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-[500px] h-[500px] rounded-full bg-pink-600/5 blur-[120px] pointer-events-none"></div>

      {step === 'splash' && (
        <div className="flex flex-col items-center animate-in fade-in zoom-in-95 duration-500">
          <div className="relative mb-6">
            <div className="absolute -inset-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 opacity-20 blur-xl animate-pulse"></div>
            <div className="relative w-28 h-28 rounded-full bg-zinc-900 border border-purple-500/30 flex items-center justify-center shadow-xl">
              <GraduationCap size={48} className="text-purple-400 fill-purple-500/10" />
            </div>
            <div className="absolute -bottom-1 -right-1 bg-purple-600 text-white rounded-full p-2 border border-zinc-950">
              <Sparkles size={16} />
            </div>
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white mb-2 bg-gradient-to-r from-white via-zinc-200 to-purple-300 bg-clip-text text-transparent">
            2nd Teacher
          </h1>
          <p className="text-zinc-500 text-sm font-medium tracking-wide">
            Preparing your AI environment...
          </p>
        </div>
      )}

      {step === 'checking' && (
        <div className="w-full max-w-md p-8 glass-card border border-white/5 rounded-2xl shadow-2xl flex flex-col items-center animate-in fade-in duration-300">
          <GraduationCap size={32} className="text-purple-400 mb-2" />
          <h2 className="text-xl font-bold text-white mb-6">System Health Diagnostic</h2>
          
          <div className="w-full space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
              <span className="text-zinc-400">Backend API</span>
              {backendCheck === 'checking' && <span className="text-purple-400 animate-pulse">Checking...</span>}
              {backendCheck === 'success' && <span className="text-emerald-400 font-semibold">✓ Operational</span>}
              {backendCheck === 'fail' && <span className="text-rose-400 font-semibold">✗ Offline</span>}
            </div>

            <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
              <span className="text-zinc-400">Ollama Daemon</span>
              {ollamaCheck === 'pending' && <span className="text-zinc-600">Pending</span>}
              {ollamaCheck === 'checking' && <span className="text-purple-400 animate-pulse">Checking...</span>}
              {ollamaCheck === 'success' && <span className="text-emerald-400 font-semibold">✓ Operational</span>}
              {ollamaCheck === 'fail' && <span className="text-rose-400 font-semibold">✗ Offline</span>}
            </div>

            <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
              <span className="text-zinc-400">AI Models</span>
              {modelsCheck === 'pending' && <span className="text-zinc-600">Pending</span>}
              {modelsCheck === 'checking' && <span className="text-purple-400 animate-pulse">Checking...</span>}
              {modelsCheck === 'success' && <span className="text-emerald-400 font-semibold">✓ Active</span>}
              {modelsCheck === 'fail' && <span className="text-rose-400 font-semibold">✗ Missing Model</span>}
            </div>

            <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
              <span className="text-zinc-400">Local Vector DB</span>
              {dbCheck === 'pending' && <span className="text-zinc-600">Pending</span>}
              {dbCheck === 'checking' && <span className="text-purple-400 animate-pulse">Checking...</span>}
              {dbCheck === 'success' && <span className="text-emerald-400 font-semibold">✓ Ready</span>}
              {dbCheck === 'fail' && <span className="text-rose-400 font-semibold">✗ Error</span>}
            </div>

            <div className="flex items-center justify-between pb-1">
              <span className="text-zinc-400">Embedding Engine</span>
              {embeddingCheck === 'pending' && <span className="text-zinc-600">Pending</span>}
              {embeddingCheck === 'checking' && <span className="text-purple-400 animate-pulse">Checking...</span>}
              {embeddingCheck === 'success' && <span className="text-emerald-400 font-semibold">✓ Verified</span>}
              {embeddingCheck === 'fail' && <span className="text-rose-400 font-semibold">✗ Failure</span>}
            </div>
          </div>

          <div className="mt-8 flex items-center justify-center gap-1.5 text-zinc-500 text-[11px]">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-purple-500 animate-ping"></span>
            <span>Running diagnostics...</span>
          </div>
        </div>
      )}

      {step === 'wizard' && report && (
        <div className="w-full max-w-2xl p-6 md:p-8 glass-card border border-white/5 rounded-2xl shadow-2xl flex flex-col md:flex-row gap-8 animate-in fade-in duration-300">
          <div className="flex-1 flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              <ShieldAlert className="text-rose-400" size={20} />
              <h2 className="text-xl font-bold text-white">Setup Diagnostic Failed</h2>
            </div>
            <p className="text-xs text-zinc-400 mb-6 leading-relaxed">
              We detected issues preventing the application from initializing. Please configure your local settings or follow the guide.
            </p>

            {/* If Ollama is completely offline/missing */}
            {!report.ollama.running && (
              <div className="flex-1 space-y-4">
                <div className="p-4 rounded-xl border border-rose-500/20 bg-rose-500/5 text-rose-200">
                  <h3 className="text-sm font-semibold mb-1">
                    {report.ollama.installed ? 'Start Ollama service' : 'Install Ollama'}
                  </h3>
                  <p className="text-zinc-400 text-xs leading-relaxed mb-3">
                    {report.ollama.installed 
                      ? 'Ollama is installed on your computer, but the server is not running. Please open your Ollama application or serve manually.'
                      : 'Ollama is required to host the models locally. Open the download page to install.'}
                  </p>

                  {report.ollama.installed ? (
                    <div className="space-y-3">
                      <div className="bg-zinc-950 p-2.5 rounded border border-white/5 flex items-center justify-between font-mono text-[10px]">
                        <span>ollama serve</span>
                        <button 
                          onClick={() => copyToClipboard('ollama serve')}
                          className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
                        >
                          {copiedText === 'ollama serve' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <a 
                        href="https://ollama.com" 
                        target="_blank" 
                        rel="noreferrer"
                        className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Download size={13} />
                        Download Ollama
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* If models are missing */}
            {report.ollama.running && report.models.status === 'fail' && (
              <div className="flex-1 space-y-4">
                <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-200">
                  <h3 className="text-sm font-semibold mb-2">Required Models Missing</h3>
                  <div className="space-y-2">
                    {report.models.required.map((m) => (
                      <div key={m.name} className="flex items-center justify-between bg-zinc-950/60 p-2.5 border border-white/5 rounded-lg text-[10px]">
                        <div>
                          <span className="font-semibold text-zinc-300">{m.name}</span>
                          <span className="text-zinc-500 block text-[9px]">{m.purpose}</span>
                        </div>
                        {m.installed ? (
                          <span className="text-emerald-400 font-semibold">✓ Installed</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-amber-400 font-semibold">Missing ({m.size})</span>
                            <button
                              onClick={() => setActiveModelGuide(m)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-[9px] font-semibold border border-white/5 transition-all cursor-pointer"
                            >
                              Install Model
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Database or embedding issue */}
            {report.ollama.running && report.models.status === 'success' && (report.database.status === 'fail' || report.embedding.status === 'fail') && (
              <div className="flex-1 p-4 rounded-xl border border-rose-500/20 bg-rose-500/5 text-rose-200">
                <h3 className="text-sm font-semibold mb-1">Database or Embedding Engine Error</h3>
                <p className="text-zinc-400 text-xs leading-relaxed">
                  The SQLite database connection could not be established or the embedding engine failed to generate test embeddings. Ensure your backend has read/write file permissions.
                </p>
              </div>
            )}

            <button
              onClick={runDiagnosticSuite}
              className="mt-6 w-full py-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw size={13} className="animate-spin-slow" />
              Re-run Diagnostic Check
            </button>
          </div>

          {/* Advanced Model Settings Form */}
          <div className="w-full md:w-72 border-t md:border-t-0 md:border-l border-white/5 pt-6 md:pt-0 md:pl-6 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-white mb-4">Advanced Preferences</h3>
              
              <div className="space-y-4 text-[11px]">
                <div className="flex flex-col gap-1.5">
                  <label className="text-zinc-400 font-medium">Vision Model (Stage 1)</label>
                  <input
                    type="text"
                    value={customModel.vision}
                    onChange={(e) => setCustomModel({ ...customModel, vision: e.target.value })}
                    className="w-full bg-zinc-900 border border-white/5 rounded-lg px-3 py-1.5 text-zinc-200 font-mono outline-none focus:border-purple-500/50 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-zinc-400 font-medium">Coding/Reasoning Model</label>
                  <input
                    type="text"
                    value={customModel.coding}
                    onChange={(e) => setCustomModel({ ...customModel, coding: e.target.value })}
                    className="w-full bg-zinc-900 border border-white/5 rounded-lg px-3 py-1.5 text-zinc-200 font-mono outline-none focus:border-purple-500/50 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-zinc-400 font-medium">Embedding Model</label>
                  <input
                    type="text"
                    value={customModel.embed}
                    onChange={(e) => setCustomModel({ ...customModel, embed: e.target.value })}
                    className="w-full bg-zinc-900 border border-white/5 rounded-lg px-3 py-1.5 text-zinc-200 font-mono outline-none focus:border-purple-500/50 transition-colors"
                  />
                </div>
              </div>
            </div>

            <div className="mt-8 space-y-2">
              <button
                disabled={isSavingSettings}
                onClick={handleSaveSettings}
                className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-white/5 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
              >
                Apply Custom Models
              </button>
              <button
                onClick={handleLaunch}
                className="w-full py-2 bg-zinc-950 text-zinc-500 hover:text-zinc-400 text-center text-[10px] block transition-colors cursor-pointer"
              >
                Skip Check & Launch Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'success' && report && (
        <div className="w-full max-w-md p-8 glass-card border border-white/5 rounded-2xl shadow-2xl flex flex-col items-center animate-in fade-in duration-300">
          <div className="relative mb-6">
            <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 opacity-20 blur-lg animate-pulse"></div>
            <div className="relative w-16 h-16 rounded-full bg-zinc-900 border border-emerald-500/30 flex items-center justify-center shadow-lg">
              <GraduationCap size={28} className="text-emerald-400 fill-emerald-500/10" />
            </div>
          </div>
          
          <h2 className="text-xl font-bold text-white mb-2">Environment Verified</h2>
          <p className="text-xs text-zinc-400 text-center mb-6 leading-relaxed max-w-xs">
            Diagnostics successfully completed. All systems and required models are operational.
          </p>

          <div className="w-full bg-zinc-950/60 p-4 border border-white/5 rounded-xl font-mono text-[10px] space-y-2.5 mb-8">
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-zinc-500">Accelerated GPU</span>
              <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                <Cpu size={10} />
                <span>{report.gpu.name} ({report.gpu.vram})</span>
              </div>
            </div>
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-zinc-500">Active Vision Model</span>
              <span className="text-zinc-300 font-semibold">{customModel.vision}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Active Chat Model</span>
              <span className="text-zinc-300 font-semibold">{customModel.coding}</span>
            </div>
          </div>

          <button
            onClick={handleLaunch}
            className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:brightness-110 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-purple-950/20 active:scale-[0.98]"
          >
            Launch 2nd Teacher
            <ArrowRight size={13} />
          </button>
        </div>
      )}

      {activeModelGuide && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md animate-in fade-in duration-200" 
          onClick={() => setActiveModelGuide(null)}
        >
          <div 
            className="relative max-w-md w-full p-6 bg-zinc-900 border border-purple-500/30 rounded-2xl shadow-2xl select-text" 
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-bold text-white">Install Model: {activeModelGuide.name}</h3>
              <button onClick={() => setActiveModelGuide(null)} className="text-zinc-500 hover:text-white cursor-pointer text-xs">✕ Close</button>
            </div>

            <div className="space-y-4 text-xs leading-relaxed text-zinc-300">
              <div className="flex gap-3">
                <div className="w-5 h-5 rounded-full bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center flex-shrink-0 font-bold font-mono">1</div>
                <p>Open your command prompt, terminal, or PowerShell window.</p>
              </div>
              <div className="flex gap-3">
                <div className="w-5 h-5 rounded-full bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center flex-shrink-0 font-bold font-mono">2</div>
                <div className="flex-1 min-w-0">
                  <p className="mb-2">Run the following command to download the model:</p>
                  <div className="bg-zinc-950 p-2.5 rounded border border-white/5 flex items-center justify-between font-mono text-[10px] select-all">
                    <span className="truncate mr-2">ollama pull {activeModelGuide.name}</span>
                    <button 
                      onClick={() => copyToClipboard(`ollama pull ${activeModelGuide.name}`)}
                      className="text-zinc-400 hover:text-white transition-colors cursor-pointer flex-shrink-0"
                    >
                      {copiedText === `ollama pull ${activeModelGuide.name}` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-5 h-5 rounded-full bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center flex-shrink-0 font-bold font-mono">3</div>
                <p>Wait for the download to complete in your terminal window.</p>
              </div>
              <div className="flex gap-3">
                <div className="w-5 h-5 rounded-full bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center flex-shrink-0 font-bold font-mono">4</div>
                <p>Return to this setup screen and click the **Re-run Diagnostic Check** button.</p>
              </div>
            </div>

            <button
              onClick={() => setActiveModelGuide(null)}
              className="mt-6 w-full py-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
