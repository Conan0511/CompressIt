import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  PlugZap,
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
      // ignore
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
        className="stage-enter relative w-full max-w-lg rounded-3xl border border-white/12 bg-[#0c0e14]/95 p-6 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)] backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >

        <div className="flex items-center justify-between gap-4">
          <h2 id="cloud-modal-title" className="font-display text-lg font-bold text-white">
            Cloud GPU Worker
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full border border-white/10 bg-white/[0.04] p-1.5 text-zinc-400 transition hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Google Colab 1-Click */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.06] p-4">
          <div>
            <div className="font-display text-sm font-semibold text-white">
              Google Colab · L4 / T4 GPU
            </div>
            <div className="mt-0.5 text-xs text-zinc-400">
              Colab Pro L4 (NVENC HQ + RIFE AI) or Free T4 → copy the printed{' '}
              <span className="font-mono text-cyan-200">https://</span> URL
            </div>
          </div>
          <a
            href={COLAB_NOTEBOOK_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-300 to-sky-300 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:brightness-110"
          >
            Open in Colab
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Connect Form */}
        <form onSubmit={handleConnect} className="mt-4 space-y-3">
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
              className={`rounded-2xl border p-3 text-xs ${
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
                      {checkResult.gpuName}
                      {checkResult.nvenc
                        ? checkResult.nvencTier === 'hq' || checkResult.nvencTier === 'hq-compat'
                          ? ' · NVENC HQ'
                          : ' · NVENC'
                        : ''}
                      {checkResult.rife ? ' · RIFE AI' : ''} ·{' '}
                      <span className="font-mono">{checkResult.latencyMs}ms</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-red-400/40 hover:text-red-200"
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

        {/* Collapsible Modal.com Option */}
        <details className="mt-4 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-xs">
          <summary className="cursor-pointer font-medium text-zinc-400 hover:text-zinc-200">
            Always-on option: Modal.com ($30/mo free)
          </summary>
          <div className="mt-3 space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCopyModal}
                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] text-zinc-300 hover:text-white"
              >
                <Copy className="h-3 w-3" />
                {copiedModal ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-white/[0.06] bg-black/60 p-3 font-mono text-[11px] text-cyan-200">
              {MODAL_COMMANDS}
            </pre>
          </div>
        </details>
      </div>
    </div>
  );
}
