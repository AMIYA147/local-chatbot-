import { OllamaService } from './ollama.service.js';
import { VectorService } from './vector.service.js';
import { EmbeddingService } from './embedding.service.js';
import { exec } from 'child_process';
import { promisify } from 'util';
import axios from 'axios';

const execPromise = promisify(exec);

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
  backend: {
    status: 'success' | 'fail';
    message: string;
  };
  ollama: {
    status: 'success' | 'fail';
    message: string;
    installed: boolean;
    running: boolean;
  };
  models: {
    status: 'success' | 'fail';
    required: ModelDetail[];
  };
  database: {
    status: 'success' | 'fail';
    sqlite: boolean;
    message: string;
  };
  embedding: {
    status: 'success' | 'fail';
    message: string;
  };
  gpu: {
    status: 'success' | 'fail';
    available: boolean;
    name: string;
    vram: string;
  };
  availableModels: string[];
  installedModels: InstalledModelInfo[];
}

export function categorizeModel(name: string): 'Reasoning' | 'Coding' | 'Vision' | 'Embedding' | 'General Purpose' | 'Other' {
  const lower = name.toLowerCase();
  
  // 1. Embedding
  if (lower.includes('embed') || lower.includes('bge') || lower.includes('minilm') || lower.includes('nomic')) {
    return 'Embedding';
  }
  
  // 2. Vision
  if (lower.includes('llava') || lower.includes('-vl') || lower.includes('vision') || lower.includes('minicpm-v')) {
    return 'Vision';
  }
  
  // 3. Reasoning
  if (lower.includes('r1') || lower.includes('reasoning') || lower.includes('think') || lower.includes('deepseek-r1')) {
    return 'Reasoning';
  }
  
  // 4. Coding
  if (lower.includes('coder') || lower.includes('code') || lower.includes('starcoder')) {
    return 'Coding';
  }
  
  // 5. General Purpose
  if (lower.includes('llama') || lower.includes('qwen') || lower.includes('gemma') || lower.includes('mistral') || lower.includes('phi') || lower.includes('deepseek')) {
    return 'General Purpose';
  }
  
  return 'Other';
}

export class DiagnosticsService {
  /**
   * Run all diagnostic checks independently and compile a detailed report.
   */
  public static async runDiagnostics(): Promise<DiagnosticsReport> {
    const report: DiagnosticsReport = {
      backend: { status: 'success', message: 'Backend reachable & responding.' },
      ollama: { status: 'fail', message: 'Ollama not running.', installed: false, running: false },
      models: { status: 'fail', required: [] },
      database: { status: 'fail', sqlite: false, message: 'Database check failed.' },
      embedding: { status: 'fail', message: 'Embedding generation failed.' },
      gpu: { status: 'success', available: false, name: 'CPU', vram: 'N/A' },
      availableModels: [],
      installedModels: []
    };

    // 1. Database Check
    const dbOk = VectorService.checkHealth();
    report.database = {
      status: dbOk ? 'success' : 'fail',
      sqlite: dbOk,
      message: dbOk ? 'SQLite database connection operational.' : 'SQLite database is offline or uninitialized.'
    };

    // 2. Ollama Status & Models Check
    let availableModels: string[] = [];
    let installedModels: InstalledModelInfo[] = [];
    try {
      const status = await OllamaService.getSystemStatus();
      report.ollama = {
        status: 'success',
        message: 'Ollama is installed and running.',
        installed: true,
        running: true
      };
      
      const baseUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
      const response = await axios.get(`${baseUrl}/api/tags`, { timeout: 3000 }).catch(() => null);
      if (response && response.data && Array.isArray(response.data.models)) {
        availableModels = response.data.models.map((m: any) => m.name);
        installedModels = response.data.models.map((m: any) => {
          const sizeGB = m.size ? `${(m.size / (1024 * 1024 * 1024)).toFixed(1)} GB` : 'Unknown';
          const name = m.name;
          const category = categorizeModel(name);
          
          // Check if default
          const activeChat = OllamaService.selectedModel?.toLowerCase();
          const activeEmbed = EmbeddingService.getEmbedModel()?.toLowerCase();
          const isDefault = name.toLowerCase() === activeChat || name.toLowerCase() === activeEmbed;
          
          return {
            name,
            category,
            size: sizeGB,
            modifiedAt: m.modified_at ? new Date(m.modified_at).toLocaleString() : 'Unknown',
            isDefault,
            health: 'Healthy' as const
          };
        });
      } else {
        availableModels = status.availableModels;
      }
    } catch (e: any) {
      // Check if Ollama is installed but not running
      let installed = false;
      try {
        if (process.platform === 'win32') {
          await execPromise('where ollama');
        } else {
          await execPromise('which ollama');
        }
        installed = true;
      } catch (err) {
        // Not in PATH
      }
      report.ollama = {
        status: 'fail',
        message: installed ? 'Ollama is installed but not running.' : 'Ollama is not installed.',
        installed,
        running: false
      };
    }

    report.availableModels = availableModels;
    report.installedModels = installedModels;

    // 3. Required Models Check
    const requiredList = [
      { name: 'llava:7b', purpose: 'Used for image understanding and context extraction.' },
      { name: 'qwen3', purpose: 'Used for code generation, solving, and educational explanations.' },
      { name: 'nomic-embed-text', purpose: 'Used for generating vector representations of document chunks.' }
    ];

    const modelDetails: ModelDetail[] = [];
    let modelsOk = true;

    for (const req of requiredList) {
      const isInstalled = availableModels.some(m => m.toLowerCase().includes(req.name.toLowerCase()));
      if (!isInstalled) {
        modelsOk = false;
      }
      modelDetails.push({
        name: req.name,
        purpose: req.purpose,
        installed: isInstalled,
        version: isInstalled ? 'Latest' : undefined,
        size: req.name === 'llava:7b' ? '4.7 GB' : req.name === 'qwen3' ? '2.2 GB' : '274 MB'
      });
    }

    report.models = {
      status: (modelsOk && report.ollama.running) ? 'success' : 'fail',
      required: modelDetails
    };

    // 4. Embedding Check
    if (report.ollama.running) {
      try {
        const testEmbed = await EmbeddingService.generateEmbedding('healthcheck');
        if (testEmbed && testEmbed.length > 0) {
          report.embedding = {
            status: 'success',
            message: 'Embedding engine operational.'
          };
        }
      } catch (err: any) {
        report.embedding = {
          status: 'fail',
          message: `Embedding failure: ${err.message}`
        };
      }
    } else {
      report.embedding = {
        status: 'fail',
        message: 'Ollama is not running, cannot test embedding engine.'
      };
    }

    // 5. GPU Check
    const gpuInfo = await this.checkGPU();
    report.gpu = {
      status: 'success',
      available: gpuInfo.available,
      name: gpuInfo.name,
      vram: gpuInfo.vram
    };

    return report;
  }

  private static async checkGPU(): Promise<{ available: boolean; name: string; vram: string }> {
    try {
      const { stdout: nSmi } = await execPromise('nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits');
      if (nSmi && nSmi.trim()) {
        const parts = nSmi.trim().split(',');
        const name = parts[0]?.trim() || 'NVIDIA GPU';
        const vramMB = parseFloat(parts[1]?.trim() || '0');
        const vram = vramMB > 0 ? `${(vramMB / 1024).toFixed(1)} GB` : 'Unknown VRAM';
        return { available: true, name, vram };
      }
    } catch (e) {
      // ignore
    }

    try {
      if (process.platform === 'win32') {
        const { stdout: wmic } = await execPromise('wmic path win32_VideoController get name,AdapterRAM /value');
        if (wmic && wmic.trim()) {
          const lines = wmic.split('\n');
          let name = 'Generic Video Controller';
          let ramBytes = 0;
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.startsWith('Name=')) {
              name = trimmed.substring(5).trim();
            } else if (trimmed.startsWith('AdapterRAM=')) {
              ramBytes = parseInt(trimmed.substring(11).trim(), 10) || 0;
            }
          }
          const vram = ramBytes > 0 ? `${(ramBytes / (1024 * 1024 * 1024)).toFixed(1)} GB` : 'Unknown VRAM';
          const lowerName = name.toLowerCase();
          const isAccelerated = lowerName.includes('nvidia') || lowerName.includes('amd') || lowerName.includes('radeon') || lowerName.includes('arc') || lowerName.includes('iris');
          return { available: isAccelerated, name, vram };
        }
      }
    } catch (e) {
      // ignore
    }

    return { available: false, name: 'CPU / Software Renderer', vram: 'Shared system memory' };
  }
}
