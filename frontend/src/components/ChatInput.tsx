import React, { useRef, useEffect, useState } from 'react';
import { ArrowUp, Image as ImageIcon, X } from 'lucide-react';

interface SelectedImage {
  id: string;
  blob: Blob;
  previewUrl: string;
}

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (overrideText?: string) => void;
  isLoading: boolean;
  disabled: boolean;
  responseMode: 'fast' | 'reasoning' | 'coding' | 'teacher';
  onResponseModeChange: (mode: 'fast' | 'reasoning' | 'coding' | 'teacher') => void;
  
  // Vision integration props
  selectedImages: SelectedImage[];
  onAddImages: (images: SelectedImage[]) => void;
  onRemoveImage: (id: string) => void;
  isVisionEnabled: boolean;
  activeModelName?: string;
}

const QUICK_ACTIONS = [
  { label: '📖 Explain', prefix: 'Please explain this image step-by-step: ' },
  { label: '📝 Summarize', prefix: 'Please summarize this image: ' },
  { label: '❓ Quiz Me', prefix: 'Please create a short educational quiz about what is shown in this image: ' },
  { label: '🔍 Find Errors', prefix: 'Please find and explain any errors, bugs, or mistakes in this image: ' },
  { label: '🎓 Teach Concept', prefix: 'Please teach me the underlying concept shown in this image: ' },
];

export const ChatInput: React.FC<ChatInputProps> = ({
  value,
  onChange,
  onSubmit,
  isLoading,
  disabled,
  responseMode,
  onResponseModeChange,
  selectedImages,
  onAddImages,
  onRemoveImage,
  activeModelName,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Auto-grow height of textarea based on content
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    }
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if ((value.trim() || selectedImages.length > 0) && !isLoading && !disabled) {
        onSubmit();
      }
    }
  };

  const handleSendClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if ((value.trim() || selectedImages.length > 0) && !isLoading && !disabled) {
      onSubmit();
    }
  };

  // Image scaling and JPEG compression helper
  const compressAndResizeImage = (file: File): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxBoundary = 1600;

          if (width > maxBoundary || height > maxBoundary) {
            if (width > height) {
              height = Math.round((height * maxBoundary) / width);
              width = maxBoundary;
            } else {
              width = Math.round((width * maxBoundary) / height);
              height = maxBoundary;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Failed to get canvas context'));
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              if (blob) {
                resolve(blob);
              } else {
                reject(new Error('Canvas to Blob conversion failed'));
              }
            },
            'image/jpeg',
            0.8
          );
        };
        img.onerror = () => reject(new Error('Failed to load image for resizing'));
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  };

  const processImageFiles = async (files: File[]) => {
    const processed: SelectedImage[] = [];
    for (const file of files) {
      const type = file.type.toLowerCase();
      if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(type)) {
        alert(`Unsupported file format: ${file.name}. Only PNG, JPG, JPEG, and WEBP are supported.`);
        continue;
      }
      try {
        const compressedBlob = await compressAndResizeImage(file);
        const previewUrl = URL.createObjectURL(compressedBlob);
        processed.push({
          id: crypto.randomUUID(),
          blob: compressedBlob,
          previewUrl,
        });
        if (localStorage.getItem('DEBUG_VISION') !== 'false') {
          console.log(`[DEBUG] ✓ Image selected: ${file.name} (size: ${file.size} bytes, type: ${file.type})`);
        }
      } catch (err: any) {
        console.error('Error processing image:', err);
        alert(`Failed to process image ${file.name}: ${err.message}`);
      }
    }
    if (processed.length > 0) {
      onAddImages(processed);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await processImageFiles(Array.from(files));
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.indexOf('image') !== -1) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault();
      await processImageFiles(imageFiles);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      const imageFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
      if (imageFiles.length > 0) {
        await processImageFiles(imageFiles);
      }
    }
  };

  const handleQuickAction = (actionPrefix: string) => {
    if (isLoading || disabled) return;
    const combinedText = actionPrefix + value;
    onSubmit(combinedText);
  };

  return (
    <div 
      className={`w-full max-w-4xl mx-auto px-4 py-2 md:py-4 select-none relative transition-all duration-200 ${
        isDragging ? 'bg-purple-900/10 border-2 border-dashed border-purple-500 rounded-2xl' : ''
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Previews and Mode Selector Row */}
      <div className="flex flex-col gap-2 mb-2">
        {/* Quick Actions Row when images are uploaded */}
        {selectedImages.length > 0 && !isLoading && (
          <div className="flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none animate-in fade-in slide-in-from-bottom-2">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => handleQuickAction(action.prefix)}
                className="px-3 py-1 rounded-lg text-xs font-semibold select-none cursor-pointer border border-purple-500/25 bg-purple-950/20 hover:bg-purple-500/20 text-purple-300 transition-all duration-150 active:scale-95 whitespace-nowrap"
              >
                {action.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 overflow-x-auto py-0.5 scrollbar-none">
          {/* Mode selectors */}
          <div className="flex items-center gap-1.5">
            {(['fast', 'reasoning', 'coding', 'teacher'] as const).map((mode) => {
              const isActive = responseMode === mode;
              const labels = {
                fast: '⚡ Fast Mode',
                reasoning: '🧠 Reasoning Mode',
                coding: '💻 Coding Mode',
                teacher: '🎓 Teacher Mode',
              };
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={isLoading || disabled}
                  onClick={() => onResponseModeChange(mode)}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold select-none transition-all duration-200 cursor-pointer active:scale-95 whitespace-nowrap border ${
                    isActive
                      ? 'bg-purple-600 text-white border-purple-500 shadow-[0_0_12px_rgba(168,85,247,0.2)]'
                      : 'bg-zinc-900/40 border-white/5 hover:border-zinc-800/85 hover:bg-zinc-900/60 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {labels[mode]}
                </button>
              );
            })}
          </div>

          {/* Vision Capability Badge */}
          <div className="flex items-center shrink-0">
            {selectedImages.length > 0 ? (
              <div className="flex flex-col items-end">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase border select-none bg-purple-950/40 border-purple-500/20 text-purple-400 shadow-[0_0_8px_rgba(168,85,247,0.15)] flex items-center gap-1 animate-pulse">
                  👁 Vision Mode Active
                </span>
                <span className="text-[10px] font-semibold text-purple-300 mt-1 flex items-center gap-1">
                  👁 Image Detected <span className="text-zinc-600 font-normal">|</span> Using llava:7b automatically
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-end">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase border select-none bg-zinc-900/40 border-white/5 text-zinc-500 flex items-center gap-1">
                  ⚡ Text Mode Active
                </span>
                <span className="text-[10px] font-semibold text-zinc-400 mt-1 flex items-center gap-1">
                  📝 Using {activeModelName || 'qwen3'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Selected Image Thumbnails Previews */}
      {selectedImages.length > 0 && (
        <div className="flex flex-wrap gap-2.5 mb-3 p-3 bg-zinc-900/30 border border-white/5 rounded-xl animate-in fade-in slide-in-from-bottom-3 select-none">
          {selectedImages.map((img) => (
            <div key={img.id} className="relative group w-16 h-16 rounded-lg overflow-hidden border border-white/10 shadow-md">
              <img 
                src={img.previewUrl} 
                alt="Upload Preview" 
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => onRemoveImage(img.id)}
                className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 border border-white/10 hover:bg-red-600 text-white opacity-90 transition-colors cursor-pointer"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Input Text Area panel */}
      <div className="relative flex items-end glass-input rounded-2xl pl-3 pr-12 py-3">
        {/* File attachment Button */}
        <button
          type="button"
          disabled={isLoading || disabled}
          onClick={() => fileInputRef.current?.click()}
          className={`p-2 rounded-xl transition-all cursor-pointer mr-1 select-none shrink-0 ${
            isLoading || disabled
              ? 'text-zinc-700 cursor-not-allowed'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5 active:scale-95'
          }`}
          title="Upload image"
        >
          <ImageIcon size={18} />
        </button>
        <input 
          ref={fileInputRef}
          type="file"
          accept="image/png, image/jpeg, image/jpg, image/webp"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={disabled ? "System offline. Please check Ollama connection..." : "Message 2nd Teacher..."}
          rows={1}
          disabled={isLoading || disabled}
          className="w-full bg-transparent border-0 outline-none focus:outline-none resize-none max-h-[200px] text-sm md:text-base text-zinc-100 placeholder-zinc-500 pr-2 py-0.5 scrollbar-none"
          style={{ height: '24px' }}
        />

        <button
          type="button"
          onClick={handleSendClick}
          disabled={(!value.trim() && selectedImages.length === 0) || isLoading || disabled}
          className={`absolute right-3 bottom-2.5 p-2 rounded-xl transition-all cursor-pointer select-none ${
            (value.trim() || selectedImages.length > 0) && !isLoading && !disabled
              ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-950/20'
              : 'bg-zinc-800/80 text-zinc-600 border border-white/5 cursor-not-allowed'
          }`}
        >
          {isLoading ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <ArrowUp size={16} />
          )}
        </button>
      </div>
      
      {isDragging && (
        <div className="absolute inset-0 bg-purple-950/20 border-2 border-dashed border-purple-500/50 rounded-2xl pointer-events-none flex items-center justify-center backdrop-blur-[2px]">
          <span className="text-sm font-bold text-purple-300">Drop your images here to attach</span>
        </div>
      )}

      <div className="text-[10px] text-zinc-500 text-center mt-1.5 font-medium tracking-wide">
        2nd Teacher is a local assistant. Messages and images remain offline.
      </div>
    </div>
  );
};

