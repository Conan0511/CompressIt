import { ArrowUpRight, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

interface DropZoneProps {
  onSelectFile: (file: File) => void;
  isProbing: boolean;
  error: string | null;
}

export function DropZone({ onSelectFile, isProbing, error }: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onSelectFile(files[0]);
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-8">
      {/* Minimal Headline */}
      <div className="space-y-3 text-center">
        <h1 className="font-display text-4xl leading-[1.08] font-bold tracking-tight text-white sm:text-5xl">
          Best quality for{' '}
          <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 bg-clip-text text-transparent">
            TikTok.
          </span>
        </h1>
        <p className="text-sm text-zinc-400">
          1080p60 · HDR safe · Free &amp; private
        </p>
      </div>

      {/* Clean Studio Dropzone */}
      <div className="relative">
        <div
          className={`pointer-events-none absolute -inset-[1px] rounded-[28px] bg-gradient-to-r from-cyan-400/45 via-sky-500/15 to-fuchsia-500/45 blur-sm transition-opacity duration-300 ${
            dragging ? 'opacity-100' : 'opacity-25'
          }`}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => !isProbing && inputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isProbing) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!isProbing) handleFiles(e.dataTransfer.files);
          }}
          className={`glass-panel group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[26px] border px-6 py-16 text-center transition-all duration-300 sm:px-12 sm:py-20 ${
            dragging
              ? 'scale-[1.01] border-cyan-400/80 bg-cyan-500/[0.08]'
              : 'border-white/[0.09] hover:border-cyan-400/45'
          } ${isProbing ? 'pointer-events-none opacity-75' : ''}`}
        >
          {/* Corner Compression Brackets */}
          <span className="pointer-events-none absolute top-4 left-4 h-4 w-4 rounded-tl-md border-t-2 border-l-2 border-cyan-400/40 transition-all duration-300 group-hover:top-5 group-hover:left-5 group-hover:border-cyan-300" />
          <span className="pointer-events-none absolute top-4 right-4 h-4 w-4 rounded-tr-md border-t-2 border-r-2 border-fuchsia-400/40 transition-all duration-300 group-hover:top-5 group-hover:right-5 group-hover:border-fuchsia-300" />
          <span className="pointer-events-none absolute bottom-4 left-4 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-cyan-400/40 transition-all duration-300 group-hover:bottom-5 group-hover:left-5 group-hover:border-cyan-300" />
          <span className="pointer-events-none absolute right-4 bottom-4 h-4 w-4 rounded-br-md border-r-2 border-b-2 border-fuchsia-400/40 transition-all duration-300 group-hover:right-5 group-hover:bottom-5 group-hover:border-fuchsia-300" />

          <input
            ref={inputRef}
            type="file"
            accept="video/*,.mp4,.mov,.mkv,.webm"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] text-cyan-300 shadow-[0_0_40px_-10px_rgba(34,211,238,0.4)] transition-transform duration-300 group-hover:scale-105">
            {isProbing ? (
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-cyan-300 border-t-transparent" />
            ) : (
              <Upload className="h-7 w-7" />
            )}
          </div>

          <p className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {isProbing ? 'Reading video…' : 'Drop a video here'}
          </p>
          <p className="mt-2 font-mono text-xs text-zinc-500">MP4 · MOV · MKV · WebM</p>

          <div className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-zinc-950 shadow-lg shadow-white/10 transition duration-200 group-hover:bg-cyan-300">
            <span>Select Video</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-center text-sm text-red-200">
          {error}
        </div>
      )}
    </div>
  );
}
