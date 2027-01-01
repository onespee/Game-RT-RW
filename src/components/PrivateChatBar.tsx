import React, { useState } from 'react';
import { Send, X } from 'lucide-react';

interface PrivateChatBarProps {
  partnerName: string;
  lastLine?: { senderName: string; text: string; isSelf: boolean } | null;
  onSend: (text: string) => boolean;
  onClose: () => void;
}

export function PrivateChatBar({
  partnerName,
  lastLine,
  onSend,
  onClose,
}: PrivateChatBarProps) {
  const [text, setText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    if (onSend(clean)) {
      setText('');
    }
  };

  return (
    <div
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 p-3 pb-safe pl-safe pr-safe"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="mx-auto w-full max-w-[440px] sm:max-w-[500px] rounded-2xl border border-[#38bdf8]/40 bg-[#111a22]/96 p-3 text-[#f4f6f8] shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#e0f2fe]">
              Privat dengan {partnerName}
            </p>
            <p className="text-[10px] text-[#7dd3fc]/80">
              Hanya terlihat di layar kalian berdua · otomatis tutup jika menjauh
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup obrolan privat"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/75 hover:bg-white/10 active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {lastLine && (
          <p className="mt-2 truncate rounded-lg bg-white/5 px-2.5 py-1.5 text-[11.5px] text-white/90">
            <span className="font-semibold text-[#7dd3fc]">
              {lastLine.isSelf ? 'Kamu' : lastLine.senderName}:
            </span>{' '}
            {lastLine.text}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-2 flex items-center gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={220}
            autoFocus
            placeholder={`Tulis pesan ke ${partnerName}...`}
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0b1117] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#38bdf8]/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            aria-label="Kirim pesan privat"
            className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#38bdf8] px-3.5 text-xs font-bold text-[#082f49] transition hover:bg-[#7dd3fc] active:scale-95 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );
}
