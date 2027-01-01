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
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 px-2.5 pb-2.5 pb-safe pl-safe pr-safe"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className="font-comic mx-auto w-full max-w-[380px] sm:max-w-[460px] rounded-2xl bg-[#e0f2fe]/97 p-2.5 text-[#0c4a6e]"
        style={{
          border: '2.5px solid #0c4a6e',
          boxShadow: '4px 4px 0 #0c4a6e',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[11.5px] font-bold uppercase tracking-wide text-[#0c4a6e]">
              Privat · {partnerName}
            </p>
            <p className="text-[10px] font-bold text-[#0369a1]/80">
              Hanya terlihat kalian berdua
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup obrolan privat"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#0c4a6e] bg-white text-[#0c4a6e] hover:bg-[#bae6fd] active:scale-95"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {lastLine && (
          <p className="mt-1.5 truncate rounded-lg border border-[#0c4a6e]/20 bg-white/70 px-2 py-1 text-[11px] font-bold text-[#0c4a6e]">
            <span className="text-[#0369a1]">
              {lastLine.isSelf ? 'Kamu' : lastLine.senderName}:
            </span>{' '}
            {lastLine.text}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-1.5 flex items-center gap-1.5">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={220}
            autoFocus
            placeholder={`Tulis ke ${partnerName}...`}
            className="min-w-0 flex-1 rounded-xl border-2 border-[#0c4a6e] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0c4a6e] placeholder:text-[#0369a1]/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            aria-label="Kirim pesan privat"
            className="flex h-8 shrink-0 items-center justify-center gap-1 rounded-xl border-2 border-[#0c4a6e] bg-[#38bdf8] px-3 text-xs font-bold text-[#0c4a6e] shadow-[2px_2px_0_#0c4a6e] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );
}
