import React, { useState, useRef } from 'react';
import { PdfDocument } from '../types';
import { Upload, FileText, Trash2, Paperclip, AlertCircle, BookOpen, Layers } from 'lucide-react';

interface PdfSectionProps {
  uploadedPdfs: PdfDocument[];
  activePdfId: string | null;
  onSelectPdf: (id: string | null) => void;
  onDeletePdf: (id: string) => void;
  onUploadPdf: (file: File) => Promise<void>;
  isPdfChatMode: boolean;
  onTogglePdfChatMode: (mode: boolean) => void;
  isUploading: boolean;
  uploadProgress: number;
  onShowSummary: (pdfName: string, summary: string) => void;
}

export const PdfSection: React.FC<PdfSectionProps> = ({
  uploadedPdfs,
  activePdfId,
  onSelectPdf,
  onDeletePdf,
  onUploadPdf,
  isPdfChatMode,
  onTogglePdfChatMode,
  isUploading,
  uploadProgress,
  onShowSummary
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => setIsDragOver(false);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    setErrorMsg(null);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const file = files[0];
      if (file.type !== 'application/pdf') {
        setErrorMsg('Only PDF files are supported.');
        return;
      }
      try {
        await onUploadPdf(file);
      } catch (err: any) {
        setErrorMsg(err.message || 'Failed to upload PDF.');
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type !== 'application/pdf') {
        setErrorMsg('Only PDF files are supported.');
        return;
      }
      try {
        await onUploadPdf(file);
      } catch (err: any) {
        setErrorMsg(err.message || 'Failed to upload PDF.');
      }
    }
  };

  const triggerFileSelect = () => fileInputRef.current?.click();

  const formatSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const activePdf = uploadedPdfs.find((p) => p.id === activePdfId);


  return (
    <div className="px-4 py-3 border-b border-white/5 space-y-3">
      {/* Section header */}
      <div className="flex items-center justify-between text-[10px] font-bold text-zinc-500 uppercase tracking-widest px-1">
        <div className="flex items-center gap-1.5">
          <Paperclip size={12} className="text-zinc-500" />
          <span>PDF Library</span>
        </div>
        {uploadedPdfs.length > 0 && (
          <span className="text-zinc-600 font-mono">({uploadedPdfs.length})</span>
        )}
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={triggerFileSelect}
        className={`relative border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center min-h-[90px] select-none ${
          isDragOver
            ? 'border-purple-500 bg-purple-500/10 text-purple-200'
            : 'border-zinc-800 hover:border-purple-500/40 bg-zinc-950/30 hover:bg-zinc-950/60 text-zinc-400 hover:text-zinc-300'
        } ${isUploading ? 'opacity-60 cursor-not-allowed pointer-events-none' : ''}`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept=".pdf,application/pdf"
          className="hidden"
          disabled={isUploading}
        />

        {isUploading ? (
          <div className="w-full space-y-2 px-2">
            <div className="flex justify-between text-[10px] text-zinc-500 font-mono">
              <span className="animate-pulse">
                {uploadProgress < 100 ? 'Uploading PDF...' : 'Building knowledge base…'}
              </span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="w-full bg-zinc-900 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-purple-500 to-pink-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            {uploadProgress >= 100 && (
              <p className="text-[9px] text-zinc-600 text-center animate-pulse">
                Chunking · Embedding · Summarizing…
              </p>
            )}
          </div>
        ) : (
          <>
            <Upload size={18} className="mb-1.5 text-zinc-500" />
            <span className="text-[11px] font-medium leading-tight">
              Drag & Drop PDF or <span className="text-purple-400 font-semibold underline">Browse</span>
            </span>
            <span className="text-[9px] text-zinc-600 mt-0.5">Max 200MB · Auto-indexed with RAG</span>
          </>
        )}
      </div>

      {/* Error Message */}
      {errorMsg && (
        <div className="flex items-center gap-1.5 px-2 py-1 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-lg text-[10px] font-medium leading-normal animate-in fade-in select-none">
          <AlertCircle size={10} className="text-rose-400 flex-shrink-0" />
          <span className="truncate">{errorMsg}</span>
        </div>
      )}

      {/* Uploaded Files List */}
      {uploadedPdfs.length > 0 && (
        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {uploadedPdfs.map((pdf) => {
            const isActive = pdf.id === activePdfId;

            return (
              <div key={pdf.id} className="space-y-0.5">
                {/* File row */}
                <div
                  onClick={() => onSelectPdf(isActive ? null : pdf.id)}
                  className={`group relative flex items-center justify-between p-2 rounded-lg text-xs cursor-pointer transition-all duration-200 border ${
                    isActive
                      ? 'bg-purple-600/10 border-purple-500/30 text-purple-200 shadow-sm'
                      : 'bg-zinc-950/20 border-zinc-900/60 hover:bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:border-zinc-800'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 pr-12">
                    <FileText
                      size={14}
                      className={`flex-shrink-0 ${isActive ? 'text-purple-400' : 'text-zinc-500'}`}
                    />
                    <div className="flex flex-col min-w-0 leading-tight">
                      <span className="truncate font-medium">{pdf.name}</span>
                      <div className="flex items-center gap-2 text-[9px] text-zinc-500 font-mono mt-0.5">
                        <span>{pdf.pageCount} pgs</span>
                        <span>·</span>
                        <span>{formatSize(pdf.size)}</span>
                        {pdf.chunkCount !== undefined && (
                          <>
                            <span>·</span>
                            <span className="flex items-center gap-0.5">
                              <Layers size={7} className="text-purple-500/60" />
                              {pdf.chunkCount} chunks
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="absolute right-2 flex items-center gap-1">
                    {/* Summary button */}
                    {pdf.summary && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onShowSummary(pdf.name, pdf.summary!);
                        }}
                        className="p-1 rounded text-zinc-650 hover:text-purple-400 hover:bg-purple-500/10 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                        title="Show summary in chat"
                      >
                        <BookOpen size={10} />
                      </button>
                    )}
                    {/* Delete button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePdf(pdf.id);
                      }}
                      className="p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                      title="Remove document"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active PDF controls + toggle */}
      {activePdf && (
        <div className="p-2.5 rounded-xl bg-purple-950/15 border border-purple-500/15 flex flex-col gap-2 select-none animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-purple-200 truncate pr-2">
              Active: {activePdf.name}
            </span>
            {activePdf.chunkCount !== undefined && (
              <span className="text-[9px] text-purple-400/50 font-mono flex-shrink-0">
                {activePdf.chunkCount} chunks indexed
              </span>
            )}
          </div>

          <label className="flex items-center justify-between cursor-pointer group">
            <span className="text-[10px] text-zinc-400 font-medium group-hover:text-zinc-300 transition-colors">
              Ask about this PDF
            </span>
            <div className="relative">
              <input
                type="checkbox"
                checked={isPdfChatMode}
                onChange={(e) => onTogglePdfChatMode(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-zinc-400 after:border-zinc-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-purple-600 peer-checked:after:bg-white" />
            </div>
          </label>

          {isPdfChatMode && activePdf.summary && (
            <div className="pt-1 border-t border-purple-500/10">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onShowSummary(activePdf.name, activePdf.summary!);
                }}
                className="flex items-center gap-1 text-[9px] text-purple-400/60 hover:text-purple-300 transition-colors cursor-pointer"
              >
                <BookOpen size={8} />
                Show document summary
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
