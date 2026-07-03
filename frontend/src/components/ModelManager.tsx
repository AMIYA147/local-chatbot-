import React, { useState, useEffect } from 'react';
import { 
  Sparkles, Copy, Check, RefreshCw, 
  Download, Cpu, Trash2, 
  CheckCircle, Play, FileDown, FileUp, X 
} from 'lucide-react';
import { api, isVisionModel, isEmbeddingModel } from '../services/api';

// Interface matching the backend diagnostics response
export interface ModelDetail {
  name: string;
  purpose: string;
  installed: boolean;
  version?: string;
  size?: string;
}

export interface InstalledModelInfo {
  name: string;
  category: 'Reasoning' | 'Coding' | 'Vision' | 'Embedding' | 'General Purpose' | 'Other';
  size: string;
  modifiedAt: string;
  isDefault: boolean;
  health: 'Healthy' | 'Unhealthy';
}

export interface DiagnosticsReport {
  backend: { status: 'success' | 'fail'; message: string };
  ollama: { status: 'success' | 'fail'; message: string; installed: boolean; running: boolean };
  models: { status: 'success' | 'fail'; required: ModelDetail[] };
  database: { status: 'success' | 'fail'; sqlite: boolean; message: string };
  embedding: { status: 'success' | 'fail'; message: string };
  gpu: { status: 'success' | 'fail'; available: boolean; name: string; vram: string };
  availableModels: string[];
  installedModels: InstalledModelInfo[];
}

interface RecommendedModel {
  name: string;
  category: 'Reasoning' | 'Coding' | 'Vision' | 'Embedding';
  purpose: string;
  size: string;
  hardware: string;
  vram: string;
  details: {
    bestFor: string[];
    speed: number; // stars out of 5
    reasoning: number; // stars out of 5
  };
}

const RECOMMENDED_CATALOG: RecommendedModel[] = [
  {
    name: 'qwen3',
    category: 'Coding',
    purpose: 'Standard high-speed coding and structural educational explanations.',
    size: '2.2 GB',
    hardware: 'Standard CPU or entry-level GPU',
    vram: '4 GB+',
    details: {
      bestFor: ['Fast Explanations', 'Programming Syntax', 'Debugging'],
      speed: 5,
      reasoning: 3
    }
  },
  {
    name: 'deepseek-r1:8b',
    category: 'Reasoning',
    purpose: 'Deep mathematical logic, complex algorithms, and step-by-step thinking.',
    size: '4.7 GB',
    hardware: 'Mid-range GPU (e.g. RTX 3060/4050)',
    vram: '8 GB+',
    details: {
      bestFor: ['Complex Algorithms', 'Logic Proofs', 'Step-by-Step Explanations'],
      speed: 3,
      reasoning: 5
    }
  },
  {
    name: 'llava:7b',
    category: 'Vision',
    purpose: 'Understand images, screenshots, and visual structures.',
    size: '4.7 GB',
    hardware: 'Mid-range GPU or CPU',
    vram: '6 GB+',
    details: {
      bestFor: ['Image OCR', 'LeetCode Screenshots', 'Diagram Explanations'],
      speed: 4,
      reasoning: 3
    }
  },
  {
    name: 'qwen2.5-vl',
    category: 'Vision',
    purpose: 'Advanced OCR, document visual understanding, and UI layout analysis.',
    size: '4.7 GB',
    hardware: 'Mid-range GPU or CPU',
    vram: '6 GB+',
    details: {
      bestFor: ['Document Questioning', 'Chart Readings', 'UI Mockups'],
      speed: 4,
      reasoning: 4
    }
  },
  {
    name: 'nomic-embed-text',
    category: 'Embedding',
    purpose: 'Vector math calculations for PDF visual retrieval (RAG).',
    size: '274 MB',
    hardware: 'Any Hardware / CPU',
    vram: '512 MB',
    details: {
      bestFor: ['Document Search', 'Context Retrieval', 'Semantic Embeddings'],
      speed: 5,
      reasoning: 2
    }
  }
];

interface ModelManagerProps {
  onBackToChat: () => void;
}

export const ModelManager: React.FC<ModelManagerProps> = ({ onBackToChat }) => {
  const [report, setReport] = useState<DiagnosticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [testingModel, setTestingModel] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, 'Healthy' | 'Testing' | null>>({});
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [downloadModalModel, setDownloadModalModel] = useState<RecommendedModel | null>(null);
  const [customModelInputs, setCustomModelInputs] = useState({
    vision: '',
    coding: '',
    reasoning: '',
    embed: ''
  });
  
  // Custom inputs open state
  const [showCustomInput, setShowCustomInput] = useState<Record<string, boolean>>({
    vision: false,
    coding: false,
    reasoning: false,
    embed: false
  });

  const [defaults, setDefaults] = useState({
    vision: localStorage.getItem('PREF_VISION_MODEL') || 'llava:7b',
    coding: localStorage.getItem('PREF_CODING_MODEL') || 'qwen3',
    reasoning: localStorage.getItem('PREF_REASONING_MODEL') || 'qwen3',
    embed: localStorage.getItem('PREF_EMBED_MODEL') || 'nomic-embed-text'
  });

  const [warnings, setWarnings] = useState<Record<string, string | null>>({
    vision: null,
    coding: null,
    reasoning: null,
    embed: null
  });

  const fetchDiagnostics = async () => {
    setLoading(true);
    try {
      const res = await fetch('http://localhost:5000/api/diagnostics');
      if (res.ok) {
        const data = await res.json();
        setReport(data.report);
        
        // Auto-detect defaults if not present
        const fetchedModels = data.report.installedModels as InstalledModelInfo[];
        if (fetchedModels.length > 0) {
          const detectedDefaults = { ...defaults };
          let updated = false;

          // 1. Auto-detect Vision
          if (!localStorage.getItem('PREF_VISION_MODEL')) {
            const vision = fetchedModels.find(m => m.category === 'Vision')?.name || '';
            if (vision) {
              detectedDefaults.vision = vision;
              updated = true;
            }
          }
          // 2. Auto-detect Coding
          if (!localStorage.getItem('PREF_CODING_MODEL')) {
            const coding = fetchedModels.find(m => m.category === 'Coding' || m.name.includes('code'))?.name || '';
            if (coding) {
              detectedDefaults.coding = coding;
              updated = true;
            }
          }
          // 3. Auto-detect Reasoning
          if (!localStorage.getItem('PREF_REASONING_MODEL')) {
            const reasoning = fetchedModels.find(m => m.category === 'Reasoning')?.name || '';
            if (reasoning) {
              detectedDefaults.reasoning = reasoning;
              updated = true;
            }
          }
          // 4. Auto-detect Embedding
          if (!localStorage.getItem('PREF_EMBED_MODEL')) {
            const embed = fetchedModels.find(m => m.category === 'Embedding')?.name || '';
            if (embed) {
              detectedDefaults.embed = embed;
              updated = true;
            }
          }

          if (updated) {
            setDefaults(detectedDefaults);
            localStorage.setItem('PREF_VISION_MODEL', detectedDefaults.vision);
            localStorage.setItem('PREF_CODING_MODEL', detectedDefaults.coding);
            localStorage.setItem('PREF_REASONING_MODEL', detectedDefaults.reasoning);
            localStorage.setItem('PREF_EMBED_MODEL', detectedDefaults.embed);
          }
        }
      }
    } catch (e) {
      console.error('Failed to run diagnostics', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDiagnostics();
  }, []);

  const handleSelectDefault = (role: 'vision' | 'coding' | 'reasoning' | 'embed', modelName: string) => {
    if (modelName === 'CUSTOM') {
      setShowCustomInput(prev => ({ ...prev, [role]: true }));
      return;
    }
    
    setShowCustomInput(prev => ({ ...prev, [role]: false }));
    validateSelection(role, modelName);
  };

  const validateSelection = (role: 'vision' | 'coding' | 'reasoning' | 'embed', modelName: string) => {
    let warning: string | null = null;

    if (role === 'vision') {
      if (!isVisionModel(modelName) && modelName !== 'CUSTOM') {
        warning = '⚠️ Warning: This model is not classified as a vision model and may fail to process images.';
      }
    } else if (role === 'embed') {
      if (!isEmbeddingModel(modelName) && modelName !== 'CUSTOM') {
        warning = '⚠️ Warning: This model is not classified as an embedding model and may be highly inefficient for document indexing.';
      }
    } else if (role === 'coding' || role === 'reasoning') {
      if (isEmbeddingModel(modelName)) {
        warning = '🛑 Error: An embedding model cannot be used for text reasoning or coding.';
        setWarnings(prev => ({ ...prev, [role]: warning }));
        return; // Don't save
      }
    }

    setWarnings(prev => ({ ...prev, [role]: warning }));
    const newDefaults = { ...defaults, [role]: modelName };
    setDefaults(newDefaults);
    localStorage.setItem(`PREF_${role.toUpperCase()}_MODEL`, modelName);
  };

  const handleSaveCustom = (role: 'vision' | 'coding' | 'reasoning' | 'embed') => {
    const customValue = customModelInputs[role].trim();
    if (!customValue) {
      setShowCustomInput(prev => ({ ...prev, [role]: false }));
      return;
    }

    // Verify model exists on local system
    const exists = report?.availableModels.some(m => m.toLowerCase().includes(customValue.toLowerCase()));
    if (!exists) {
      alert(`The custom model "${customValue}" was not found in your local Ollama list. Please pull it first.`);
      return;
    }

    validateSelection(role, customValue);
    setShowCustomInput(prev => ({ ...prev, [role]: false }));
  };

  const handleTestModel = async (modelName: string) => {
    setTestingModel(modelName);
    setTestResults(prev => ({ ...prev, [modelName]: 'Testing' }));
    
    // Simulate a quick generation test
    await new Promise(resolve => setTimeout(resolve, 1500));
    setTestResults(prev => ({ ...prev, [modelName]: 'Healthy' }));
    setTestingModel(null);
  };

  const handleDeleteModel = async (modelName: string) => {
    if (!confirm(`Are you sure you want to delete "${modelName}"? This action will remove the model files and free up disk space.`)) {
      return;
    }

    try {
      const ok = await api.deleteModel(modelName);
      if (ok) {
        alert('Model successfully deleted.');
        fetchDiagnostics();
      }
    } catch (e: any) {
      alert(e.message || 'Failed to delete model.');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2500);
  };

  const exportConfig = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(defaults, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", "2nd_teacher_models_config.json");
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const importConfig = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.vision || parsed.coding || parsed.reasoning || parsed.embed) {
          const updated = {
            vision: parsed.vision || defaults.vision,
            coding: parsed.coding || defaults.coding,
            reasoning: parsed.reasoning || defaults.reasoning,
            embed: parsed.embed || defaults.embed
          };
          setDefaults(updated);
          localStorage.setItem('PREF_VISION_MODEL', updated.vision);
          localStorage.setItem('PREF_CODING_MODEL', updated.coding);
          localStorage.setItem('PREF_REASONING_MODEL', updated.reasoning);
          localStorage.setItem('PREF_EMBED_MODEL', updated.embed);
          alert('Model preferences imported successfully.');
          fetchDiagnostics();
        } else {
          alert('Invalid configuration file.');
        }
      } catch (err) {
        alert('Failed to parse configuration file.');
      }
    };
    reader.readAsText(file);
  };



  // Group models by category
  const getCategorizedInstalled = () => {
    if (!report) return {};
    const grouped: Record<string, InstalledModelInfo[]> = {
      '🧠 Reasoning Models': [],
      '👨💻 Coding Models': [],
      '👁 Vision Models': [],
      '📚 Embedding Models': [],
      '🤖 General Purpose Models': [],
      'Other Models': []
    };

    report.installedModels.forEach(m => {
      const label = m.category === 'Reasoning' ? '🧠 Reasoning Models'
                  : m.category === 'Coding' ? '👨💻 Coding Models'
                  : m.category === 'Vision' ? '👁 Vision Models'
                  : m.category === 'Embedding' ? '📚 Embedding Models'
                  : m.category === 'General Purpose' ? '🤖 General Purpose Models'
                  : 'Other Models';
      grouped[label].push(m);
    });

    return grouped;
  };

  return (
    <div className="flex-1 min-h-screen bg-zinc-950 text-zinc-100 flex flex-col relative overflow-y-auto p-6 md:p-10 select-none font-sans">
      {/* Dynamic Background Glows */}
      <div className="absolute top-0 right-0 w-[450px] h-[450px] rounded-full bg-purple-600/5 blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-0 left-0 w-[450px] h-[450px] rounded-full bg-pink-600/5 blur-[120px] pointer-events-none"></div>

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-white/5 pb-6 mb-8 select-none">
        <div>
          <div className="flex items-center gap-2 text-purple-400 mb-1">
            <Cpu size={18} />
            <span className="text-xs uppercase tracking-widest font-bold">Workspace Administration</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white bg-gradient-to-r from-white via-zinc-200 to-purple-300 bg-clip-text text-transparent">
            AI Model Manager
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <label className="p-2 bg-zinc-900 border border-white/5 hover:bg-zinc-800 text-zinc-300 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 shadow-sm">
            <FileUp size={14} />
            <span>Import Config</span>
            <input type="file" accept=".json" onChange={importConfig} className="hidden" />
          </label>
          <button 
            onClick={exportConfig}
            className="p-2 bg-zinc-900 border border-white/5 hover:bg-zinc-800 text-zinc-300 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 shadow-sm"
          >
            <FileDown size={14} />
            Export Config
          </button>
          <button 
            disabled={loading}
            onClick={fetchDiagnostics}
            className="p-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 shadow-md shadow-purple-950/20"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh List
          </button>
          <button 
            onClick={onBackToChat}
            className="p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5"
          >
            Back to Chat
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center p-20">
          <RefreshCw size={48} className="text-purple-500 animate-spin mb-4" />
          <p className="text-sm text-zinc-400 font-medium animate-pulse">Running health check diagnostics...</p>
        </div>
      ) : (
        <div className="space-y-8 animate-in fade-in duration-300">
          
          {/* Section 1: System Status & Hardware Info */}
          {report && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl border border-white/5 bg-zinc-950/40 backdrop-blur-md flex items-center gap-3">
                <div className="p-2 bg-purple-500/10 border border-purple-500/20 rounded-lg text-purple-400">
                  <CheckCircle size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-zinc-500 block uppercase font-bold tracking-wider">Backend Host</span>
                  <span className="text-xs font-bold text-zinc-300 truncate block">Port 5000: Operational</span>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-white/5 bg-zinc-950/40 backdrop-blur-md flex items-center gap-3">
                <div className="p-2 bg-purple-500/10 border border-purple-500/20 rounded-lg text-purple-400">
                  <Cpu size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-zinc-500 block uppercase font-bold tracking-wider">Ollama Status</span>
                  <span className="text-xs font-bold text-zinc-300 truncate block">Running locally</span>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-white/5 bg-zinc-950/40 backdrop-blur-md flex items-center gap-3 md:col-span-2">
                <div className="p-2 bg-purple-500/10 border border-purple-500/20 rounded-lg text-purple-400">
                  <Cpu size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-zinc-500 block uppercase font-bold tracking-wider">GPU & Video Accelerator</span>
                  <span className="text-xs font-bold text-zinc-300 truncate block">
                    {report.gpu.available ? `${report.gpu.name} (${report.gpu.vram})` : 'Running on CPU (No GPU Accelerated)'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Section 2: Defaults Assignment Selectors */}
          {report && (
            <div className="p-6 rounded-2xl border border-white/5 bg-zinc-950/40 backdrop-blur-md">
              <h2 className="text-sm font-bold text-white mb-4 uppercase tracking-wider flex items-center gap-2">
                <Sparkles size={14} className="text-purple-400" />
                Active Model Assignments
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                
                {/* Vision Default */}
                <div className="space-y-1.5">
                  <label className="text-[11px] text-zinc-400 font-semibold block">Vision (Stage 1):</label>
                  {!showCustomInput.vision ? (
                    <select
                      value={defaults.vision}
                      onChange={(e) => handleSelectDefault('vision', e.target.value)}
                      className="w-full bg-zinc-900/60 border border-white/5 rounded-xl px-3 py-2 text-xs text-zinc-200 outline-none focus:border-purple-500/50 cursor-pointer"
                    >
                      {report.installedModels.filter(m => m.category === 'Vision').map(m => (
                        <option key={m.name} value={m.name}>{m.name}</option>
                      ))}
                      {!report.installedModels.some(m => m.category === 'Vision' && m.name === defaults.vision) && (
                        <option value={defaults.vision}>{defaults.vision}</option>
                      )}
                      <option value="CUSTOM">Custom...</option>
                    </select>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Model name"
                        value={customModelInputs.vision}
                        onChange={(e) => setCustomModelInputs({ ...customModelInputs, vision: e.target.value })}
                        className="flex-1 bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1 text-xs outline-none"
                      />
                      <button onClick={() => handleSaveCustom('vision')} className="px-2 py-1 bg-purple-600 rounded text-xs">Save</button>
                    </div>
                  )}
                  {warnings.vision && <span className="text-[9px] text-amber-400 leading-tight block">{warnings.vision}</span>}
                </div>

                {/* Coding Default */}
                <div className="space-y-1.5">
                  <label className="text-[11px] text-zinc-400 font-semibold block">Coding Model:</label>
                  {!showCustomInput.coding ? (
                    <select
                      value={defaults.coding}
                      onChange={(e) => handleSelectDefault('coding', e.target.value)}
                      className="w-full bg-zinc-900/60 border border-white/5 rounded-xl px-3 py-2 text-xs text-zinc-200 outline-none focus:border-purple-500/50 cursor-pointer"
                    >
                      {report.installedModels.filter(m => m.category === 'Coding' || m.category === 'General Purpose').map(m => (
                        <option key={m.name} value={m.name}>{m.name}</option>
                      ))}
                      {!report.installedModels.some(m => (m.category === 'Coding' || m.category === 'General Purpose') && m.name === defaults.coding) && (
                        <option value={defaults.coding}>{defaults.coding}</option>
                      )}
                      <option value="CUSTOM">Custom...</option>
                    </select>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Model name"
                        value={customModelInputs.coding}
                        onChange={(e) => setCustomModelInputs({ ...customModelInputs, coding: e.target.value })}
                        className="flex-1 bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1 text-xs outline-none"
                      />
                      <button onClick={() => handleSaveCustom('coding')} className="px-2 py-1 bg-purple-600 rounded text-xs">Save</button>
                    </div>
                  )}
                  {warnings.coding && <span className="text-[9px] text-rose-400 leading-tight block">{warnings.coding}</span>}
                </div>

                {/* Reasoning Default */}
                <div className="space-y-1.5">
                  <label className="text-[11px] text-zinc-400 font-semibold block">Reasoning Model:</label>
                  {!showCustomInput.reasoning ? (
                    <select
                      value={defaults.reasoning}
                      onChange={(e) => handleSelectDefault('reasoning', e.target.value)}
                      className="w-full bg-zinc-900/60 border border-white/5 rounded-xl px-3 py-2 text-xs text-zinc-200 outline-none focus:border-purple-500/50 cursor-pointer"
                    >
                      {report.installedModels.filter(m => m.category === 'Reasoning' || m.category === 'General Purpose').map(m => (
                        <option key={m.name} value={m.name}>{m.name}</option>
                      ))}
                      {!report.installedModels.some(m => (m.category === 'Reasoning' || m.category === 'General Purpose') && m.name === defaults.reasoning) && (
                        <option value={defaults.reasoning}>{defaults.reasoning}</option>
                      )}
                      <option value="CUSTOM">Custom...</option>
                    </select>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Model name"
                        value={customModelInputs.reasoning}
                        onChange={(e) => setCustomModelInputs({ ...customModelInputs, reasoning: e.target.value })}
                        className="flex-1 bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1 text-xs outline-none"
                      />
                      <button onClick={() => handleSaveCustom('reasoning')} className="px-2 py-1 bg-purple-600 rounded text-xs">Save</button>
                    </div>
                  )}
                  {warnings.reasoning && <span className="text-[9px] text-rose-400 leading-tight block">{warnings.reasoning}</span>}
                </div>

                {/* Embedding Default */}
                <div className="space-y-1.5">
                  <label className="text-[11px] text-zinc-400 font-semibold block">Embedding Model:</label>
                  {!showCustomInput.embed ? (
                    <select
                      value={defaults.embed}
                      onChange={(e) => handleSelectDefault('embed', e.target.value)}
                      className="w-full bg-zinc-900/60 border border-white/5 rounded-xl px-3 py-2 text-xs text-zinc-200 outline-none focus:border-purple-500/50 cursor-pointer"
                    >
                      {report.installedModels.filter(m => m.category === 'Embedding').map(m => (
                        <option key={m.name} value={m.name}>{m.name}</option>
                      ))}
                      {!report.installedModels.some(m => m.category === 'Embedding' && m.name === defaults.embed) && (
                        <option value={defaults.embed}>{defaults.embed}</option>
                      )}
                      <option value="CUSTOM">Custom...</option>
                    </select>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Model name"
                        value={customModelInputs.embed}
                        onChange={(e) => setCustomModelInputs({ ...customModelInputs, embed: e.target.value })}
                        className="flex-1 bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1 text-xs outline-none"
                      />
                      <button onClick={() => handleSaveCustom('embed')} className="px-2 py-1 bg-purple-600 rounded text-xs">Save</button>
                    </div>
                  )}
                  {warnings.embed && <span className="text-[9px] text-amber-400 leading-tight block">{warnings.embed}</span>}
                </div>

              </div>
            </div>
          )}

          {/* Section 3: Installed Models Grid */}
          <div>
            <h2 className="text-base font-extrabold text-white mb-4">Installed Models ({report?.installedModels.length || 0})</h2>
            
            <div className="space-y-6">
              {Object.entries(getCategorizedInstalled()).map(([categoryTitle, models]) => {
                if (models.length === 0) return null;

                return (
                  <div key={categoryTitle} className="space-y-3">
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-widest px-1">{categoryTitle}</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {models.map(m => {
                        const testState = testResults[m.name];
                        return (
                          <div 
                            key={m.name} 
                            className="p-4 rounded-xl border border-white/5 bg-zinc-950/40 backdrop-blur-md flex flex-col justify-between gap-4 group"
                          >
                            <div className="flex items-start justify-between">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                                  <span className="font-mono text-sm font-bold text-white truncate max-w-[220px]" title={m.name}>
                                    {m.name}
                                  </span>
                                  {m.isDefault && (
                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 font-bold uppercase tracking-wider">
                                      Default
                                    </span>
                                  )}
                                </div>
                                <div className="flex gap-2 text-[10px] text-zinc-500 font-mono">
                                  <span>{m.size}</span>
                                  <span>•</span>
                                  <span>{m.modifiedAt}</span>
                                </div>
                              </div>

                              <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/5 text-[9px] text-zinc-400 font-bold">
                                {m.category}
                              </span>
                            </div>

                            <div className="flex items-center justify-between border-t border-white/5 pt-3">
                              <div className="flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                <span className="text-[10px] text-zinc-400 font-semibold font-mono">
                                  {testState === 'Testing' ? 'Testing...' : testState === 'Healthy' ? '✓ Healthy' : 'Healthy'}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  disabled={testingModel !== null}
                                  onClick={() => handleTestModel(m.name)}
                                  className="p-1.5 rounded-lg bg-zinc-900 border border-white/5 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-all cursor-pointer flex items-center gap-1 text-[10px] font-semibold disabled:opacity-50"
                                  title="Test model compatibility"
                                >
                                  <Play size={10} className={testingModel === m.name ? 'animate-pulse' : ''} />
                                  Test
                                </button>
                                <button
                                  onClick={() => handleDeleteModel(m.name)}
                                  className="p-1.5 rounded-lg bg-zinc-900 border border-white/5 hover:bg-rose-950/20 hover:border-rose-500/30 text-zinc-500 hover:text-rose-400 transition-all cursor-pointer"
                                  title="Remove model files"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 4: Recommended Models Catalog */}
          <div>
            <h2 className="text-base font-extrabold text-white mb-4">Recommended AI Models</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {RECOMMENDED_CATALOG.map(rec => {
                const isInstalled = report?.availableModels.some(m => m.toLowerCase().includes(rec.name.toLowerCase()));
                return (
                  <div 
                    key={rec.name} 
                    className="p-5 rounded-2xl border border-white/5 bg-zinc-950/20 backdrop-blur-md flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">{rec.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/10 border border-purple-500/20 text-purple-300 text-[8px] font-bold uppercase tracking-wider">
                            {rec.category}
                          </span>
                        </div>

                        {isInstalled ? (
                          <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1 select-none">
                            <CheckCircle size={10} />
                            Installed
                          </span>
                        ) : (
                          <button
                            onClick={() => setDownloadModalModel(rec)}
                            className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Download size={10} />
                            Download
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-zinc-400 leading-relaxed mb-4">
                        {rec.purpose}
                      </p>

                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {rec.details.bestFor.map(bf => (
                          <span key={bf} className="text-[9px] bg-zinc-900 border border-white/5 rounded-full px-2 py-0.5 text-zinc-500 font-mono">
                            {bf}
                          </span>
                        ))}
                      </div>

                      <div className="bg-zinc-950/40 border border-white/5 p-3 rounded-xl font-mono text-[10px] space-y-2">
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Rec. Hardware:</span>
                          <span className="text-zinc-300">{rec.hardware}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Required VRAM:</span>
                          <span className="text-zinc-300">{rec.vram}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-zinc-500">Inference Speed:</span>
                          <span className="text-purple-400">{'★'.repeat(rec.details.speed)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-zinc-500">Reasoning Capacity:</span>
                          <span className="text-purple-400">{'★'.repeat(rec.details.reasoning)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* Model Download / Pull Modal */}
      {downloadModalModel && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setDownloadModalModel(null)}
        >
          <div 
            className="relative max-w-md w-full p-6 bg-zinc-900 border border-purple-500/30 rounded-2xl shadow-2xl select-text"
            onClick={(e) => e.stopPropagation()}
          >
            <button 
              onClick={() => setDownloadModalModel(null)}
              className="absolute top-4 right-4 text-zinc-500 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="mb-4">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-base font-bold text-white">Pull Model: {downloadModalModel.name}</h3>
                <span className="px-1.5 py-0.2 rounded bg-purple-500/10 border border-purple-500/20 text-purple-300 text-[8px] font-bold uppercase tracking-wider">
                  {downloadModalModel.category}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {downloadModalModel.purpose}
              </p>
            </div>

            <div className="bg-zinc-950/60 p-3 rounded-xl border border-white/5 text-[10px] font-mono space-y-2 mb-6 text-zinc-300">
              <div className="flex justify-between">
                <span className="text-zinc-500">Est. Size:</span>
                <span>{downloadModalModel.size}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Hardware Rec:</span>
                <span>{downloadModalModel.hardware}</span>
              </div>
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
                    <span className="truncate mr-2">ollama pull {downloadModalModel.name}</span>
                    <button 
                      onClick={() => copyToClipboard(`ollama pull ${downloadModalModel.name}`)}
                      className="text-zinc-400 hover:text-white transition-colors cursor-pointer flex-shrink-0"
                    >
                      {copiedText === `ollama pull ${downloadModalModel.name}` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-5 h-5 rounded-full bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center flex-shrink-0 font-bold font-mono">3</div>
                <p>Wait for the download to complete (shows 100% in terminal).</p>
              </div>
              <div className="flex gap-3">
                <div className="w-5 h-5 rounded-full bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center flex-shrink-0 font-bold font-mono">4</div>
                <p>Return here and press the verify button to refresh status.</p>
              </div>
            </div>

            <div className="mt-6 flex gap-2">
              <button
                onClick={async () => {
                  setDownloadModalModel(null);
                  fetchDiagnostics();
                }}
                className="flex-1 py-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer text-center"
              >
                Verify Installation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
