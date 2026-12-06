import {
  CheckCircle2,
  Cloud,
  Copy,
  ExternalLink,
  Loader2,
  PlugZap,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  COLAB_NOTEBOOK_URL,
  checkCloudWorkerHealth,
  normalizeWorkerUrl,
  saveCloudWorkerUrl,
} from '../lib/cloudEngine';
import type { CloudWorkerHealth } from '../lib/types';

interface CloudWorkerModalProps {
  open: boolean;
  initialUrl: string;
  health: CloudWorkerHealth | null;
  onClose: () => void;
  onConnected: (url: string, health: CloudWorkerHealth) => void;
  onDisconnect: () => void;
}

const MODAL_COMMANDS = `pip install modal
modal setup
modal deploy worker/modal_app.py`;

export function CloudWorkerModal({
  open,
  initialUrl,
  health,
  onClose,
  onConnected,
  onDisconnect,
}: CloudWorkerModalProps) {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<CloudWorkerHealth | null>(health);
  const [copiedModal, setCopiedModal] = useState(false);

  if (!open) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeWorkerUrl(urlInput);
    if (!clean) return;
    setChecking(true);
    const res = await checkCloudWorkerHealth(clean);
    setCheckResult(res);
    setChecking(false);
    if (res.ok) {
      saveCloudWorkerUrl(res.url);
      onConnected(res.url, res);
    }
  };

  const handleDisconnect = () => {
    saveCloudWorkerUrl('');
    setUrlInput('');
    setCheckResult(null);
    onDisconnect();
  };

  const handleCopyModal = async () => {
    try {
      await navigator.clipboard.writeText(MODAL_COMMANDS);
      setCopiedModal(true);
      window.setTimeout(() => setCopiedModal(false), 1800);
    } catch {
      // ignore clipboard error
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-modal-title"
      onClick={onClose}
    >
      <div
        className="glass-panel relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/15 p-6 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-300/80 to-fuchsia-400/80" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-cyan-200 uppercase">
              <Cloud className="h-3 w-3" />
              100% Free Cloud GPU
            </div>
            <h2
              id="cloud-modal-title"
              className="font-display mt-2 text-xl font-bold text-white"
            >
              Connect Free Cloud GPU Worker
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Offload heavy 60 FPS, 4K → 1080p, and HDR → SDR encoding to a free NVIDIA T4 GPU.
              Lossless Silent-Tail patching still runs instantly in your browser.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full border border-white/10 bg-white/[0.04] p-2 text-zinc-400 transition hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step 1: Google Colab Zero-Card Launch */}
        <div className="mt-5 rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.06] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-display text-sm font-semibold text-white">
                Option 1 · Google Colab Free T4 GPU
              </div>
              <div className="mt-0.5 text-[11px] text-cyan-200/80">
                $0 forever · No credit card required · NVIDIA NVENC
              </div>
            </div>
            <a
              href={COLAB_NOTEBOOK_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-300 to-sky-300 px-4 py-2 text-xs font-bold text-zinc-950 shadow-md transition hover:brightness-110"
            >
              Open in Colab
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <ol className="mt-3 space-y-1.5 text-xs text-zinc-300">
            <li>
              <span className="font-mono text-cyan-300">1.</span> Click{' '}
              <strong className="text-white">Open in Colab</strong> and make sure{' '}
              <span className="font-mono text-[11px] text-zinc-200">Runtime → T4 GPU</span> is
              selected.
            </li>
            <li>
              <span className="font-mono text-cyan-300">2.</span> Press the{' '}
              <strong className="text-white">▶ Play</strong> button (~15 seconds to start).
            </li>
            <li>
              <span className="font-mono text-cyan-300">3.</span> Copy the printed{' '}
              <span className="font-mono text-[11px] text-cyan-200">
                https://...trycloudflare.com
              </span>{' '}
              URL and paste it below.
            </li>
          </ol>
        </div>

        {/* Connect Form */}
        <form onSubmit={handleConnect} className="mt-5 space-y-3">
          <label className="block text-xs font-semibold text-zinc-200">
            Cloud Worker URL (Colab, Modal.com, or self-hosted)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://your-tunnel.trycloudflare.com"
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={checking || !urlInput.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {checking ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking…
                </>
              ) : (
                <>
                  <PlugZap className="h-3.5 w-3.5" />
                  Connect
                </>
              )}
            </button>
          </div>

          {checkResult && (
            <div
              className={`rounded-2xl border p-3.5 text-xs ${
                checkResult.ok
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                  : 'border-red-400/30 bg-red-400/10 text-red-200'
              }`}
            >
              {checkResult.ok ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                    <span>
                      <strong>Connected:</strong> {checkResult.gpuName}
                      {checkResult.nvenc ? ' · NVIDIA NVENC' : ' · Native FFmpeg'} ·{' '}
                      <span className="font-mono">{checkResult.latencyMs}ms</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-red-400/40 hover:text-red-200"
                  >
                    <Trash2 className="h-3 w-3" />
                    Disconnect
                  </button>
                </div>
              ) : (
                <div>{checkResult.error || 'Could not reach Cloud Worker.'}</div>
              )}
            </div>
          )}
        </form>

        {/* Option 2: Modal.com $30/mo Free Always-On */}
        <div className="mt-5 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-fuchsia-300" />
              <span className="font-display text-xs font-semibold text-white">
                Option 2 · Always-On Free GPU (Modal.com · $30/mo Free Credits)
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyModal}
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-zinc-300 hover:text-white"
            >
              <Copy className="h-3 w-3" />
              {copiedModal ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-400">
            Want a permanent 24/7 URL without opening Colab? Deploy the included{' '}
            <span className="font-mono text-zinc-200">worker/modal_app.py</span> once and paste its
            URL above:
          </p>
          <pre className="mt-2.5 overflow-x-auto rounded-xl border border-white/[0.06] bg-black/60 p-3 font-mono text-[11px] text-cyan-200">
            {MODAL_COMMANDS}
          </pre>
        </div>

        <p className="mt-4 text-center text-[11px] text-zinc-500">
          Your worker URL is saved locally in this browser. Uploaded temp files are deleted right
          after download.
        </p>
      </div>
    </div>
  );
}
