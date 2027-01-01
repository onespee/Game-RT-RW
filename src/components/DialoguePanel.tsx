import { DialogueChoice, DialogueSession, MetricDelta, formatRupiah } from '../game/types';

interface DialoguePanelProps {
  session: DialogueSession;
  dompet: number;
  onSelect: (choice: DialogueChoice) => void;
  onClose: () => void;
}

function formatDeltaSummary(delta: MetricDelta): string {
  const parts: string[] = [];
  if (delta.guyub) parts.push(`Guyub ${delta.guyub > 0 ? '+' : ''}${delta.guyub}`);
  if (delta.ghibah) parts.push(`Ghibah ${delta.ghibah > 0 ? '+' : ''}${delta.ghibah}`);
  if (delta.dompet) {
    parts.push(
      delta.dompet > 0
        ? `Dompet +${formatRupiah(delta.dompet)}`
        : `${formatRupiah(delta.dompet)}`
    );
  }
  if (delta.kasRT01) parts.push(`Kas RT +${formatRupiah(delta.kasRT01)}`);
  if (delta.stamina) parts.push(`Stamina ${delta.stamina > 0 ? '+' : ''}${delta.stamina}`);
  return parts.join(' · ');
}

function toneClass(tone: DialogueChoice['tone']): string {
  switch (tone) {
    case 'Sopan':
      return 'text-[#15803d]';
    case 'Satir':
      return 'text-[#b91c1c]';
    case 'Canda':
      return 'text-[#be185d]';
    case 'Jajan':
      return 'text-[#b45309]';
    case 'Tanya':
      return 'text-[#0369a1]';
    default:
      return 'text-[#374151]';
  }
}

export function DialoguePanel({ session, dompet, onSelect, onClose }: DialoguePanelProps) {
  const currentNode = session.nodes[session.currentNodeId];
  const deltaText = formatDeltaSummary(session.totalDelta);

  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 px-2.5 pb-2.5 pb-safe pl-safe pr-safe">
      <div
        className="font-comic mx-auto w-full max-w-[344px] sm:max-w-[440px] rounded-2xl bg-[#fffdf4]/96 p-2 text-[#111827]"
        style={{
          border: '2.5px solid #111827',
          boxShadow: '4px 4px 0 #111827',
        }}
      >
        {/* Ultra-compact header row */}
        <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full border border-[#111827]"
              style={{ backgroundColor: session.accentColor }}
              aria-hidden="true"
            />
            <span className="truncate text-[11.5px] font-bold uppercase tracking-wide text-[#111827]">
              {session.npcName}
            </span>
            {deltaText && (
              <span className="hidden sm:inline truncate font-mono text-[9.5px] font-semibold text-[#15803d] tabular-nums">
                · {deltaText}
              </span>
            )}
          </div>
          {!session.finished && (
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg border-[1.5px] border-[#111827] bg-white px-2 py-0.5 text-[10px] font-bold text-[#111827] hover:bg-[#fef08a] active:scale-95"
            >
              Pamit
            </button>
          )}
        </div>

        {/* Compact choices so focus stays on the floating comic speech bubble */}
        {session.finished || !currentNode ? (
          <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
            <span className="truncate text-[11px] font-bold text-[#15803d]">
              {deltaText || 'Obrolan selesai'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] shrink-0 rounded-xl border-2 border-[#111827] bg-[#facc15] px-4 text-xs font-bold text-[#111827] shadow-[2px_2px_0_#111827] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            >
              Selesai
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {currentNode.choices.map((ch) => {
              const cannotAfford = ch.cost !== undefined && dompet < ch.cost;
              return (
                <button
                  key={ch.id}
                  type="button"
                  disabled={cannotAfford}
                  onClick={() => onSelect(ch)}
                  className={`flex min-h-[34px] items-center justify-between gap-2 rounded-xl border-[1.5px] px-2.5 py-1 text-left text-[11.5px] font-bold leading-tight transition-colors active:scale-[0.99] ${
                    cannotAfford
                      ? 'border-[#9ca3af] bg-[#f3f4f6] text-[#9ca3af] cursor-not-allowed'
                      : 'border-[#111827] bg-white text-[#111827] hover:bg-[#fef08a]'
                  }`}
                >
                  <span className="line-clamp-2">
                    <span className={`mr-1 ${toneClass(ch.tone)}`}>{ch.tone}:</span>
                    {ch.label}
                  </span>
                  {ch.openBuildTarget && (
                    <span className="shrink-0 text-[10px] font-bold text-[#15803d]">
                      Peta ›
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
