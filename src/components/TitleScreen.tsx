import { useRef, useState } from 'react';
import {
  MapPin,
  RefreshCw,
  Shirt,
  Shuffle,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import {
  AccessoryId,
  BuildStartChoice,
  CharacterAppearance,
  CharacterGender,
  MapDataset,
  RoleId,
  RoomListItem,
  SavedProgress,
  formatRupiah,
} from '../game/types';
import { BUILD_START_OPTIONS, PLAYABLE_ROLES } from '../game/roles';
import {
  ACCESSORY_OPTIONS,
  BOTTOM_COLOR_OPTIONS,
  BOTTOM_STYLE_OPTIONS,
  ColorOption,
  HAIR_COLOR_OPTIONS,
  HAIR_STYLE_OPTIONS,
  HIJAB_COLOR_OPTIONS,
  HIJAB_STYLE_OPTIONS,
  SHIRT_COLOR_OPTIONS,
  SKIN_TONE_OPTIONS,
  TOP_STYLE_OPTIONS,
  getDefaultAppearanceForRole,
  getRoomDisplayName,
  randomizeAppearance,
} from '../game/appearance';

interface TitleScreenProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  roomCode: string;
  rooms: RoomListItem[];
  onSelectRoom: (code: string) => void;
  onRefreshRooms: () => void;
  onlineCount: number;
  selectedRole: RoleId;
  onSelectRole: (role: RoleId) => void;
  appearance: CharacterAppearance;
  onAppearanceChange: (next: CharacterAppearance) => void;
  startBuildChoice: BuildStartChoice;
  onSelectStartBuild: (choice: BuildStartChoice) => void;
  onStartNew: () => void;
  onContinue: () => void;
  saved: SavedProgress | null;
  mapSource: MapDataset['source'];
}

type CustomizeTab = 'dasar' | 'baju' | 'celana' | 'rambut' | 'hijab' | 'aksesoris';

function ColorSwatchRow({
  options,
  value,
  onChange,
  label,
}: {
  options: ColorOption[];
  value: number;
  onChange: (hex: number) => void;
  label: string;
}) {
  return (
    <div>
      <span className="text-[10px] font-semibold text-white/65">{label}</span>
      <div className="thin-scroll mt-1 flex gap-1.5 overflow-x-auto pb-1">
        {options.map((opt) => {
          const active = opt.hex === value;
          return (
            <button
              key={opt.hex}
              type="button"
              title={opt.label}
              aria-label={opt.label}
              onClick={() => onChange(opt.hex)}
              className={`h-7 w-7 shrink-0 rounded-full border-2 transition-transform active:scale-95 ${
                active
                  ? 'scale-110 border-[#f2b705] ring-2 ring-[#f2b705]/40'
                  : 'border-white/25 hover:border-white/60'
              }`}
              style={{ backgroundColor: opt.css }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function TitleScreen({
  playerName,
  onPlayerNameChange,
  roomCode,
  rooms,
  onSelectRoom,
  onRefreshRooms,
  onlineCount,
  selectedRole,
  onSelectRole,
  appearance,
  onAppearanceChange,
  startBuildChoice,
  onSelectStartBuild,
  onStartNew,
  onContinue,
  saved,
  mapSource,
}: TitleScreenProps) {
  const [panelMode, setPanelMode] = useState<'main' | 'char'>('main');
  const [charTab, setCharTab] = useState<CustomizeTab>('dasar');
  const [nameError, setNameError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const activeRole = PLAYABLE_ROLES.find((r) => r.id === selectedRole) ?? PLAYABLE_ROLES[0];
  const activeBuild =
    BUILD_START_OPTIONS.find((b) => b.id === startBuildChoice) ?? BUILD_START_OPTIONS[0];

  const requireNameThen = (action: () => void) => {
    const clean = playerName.trim();
    if (!clean) {
      setNameError('Nama panggilan wajib diisi sebelum masuk ke kampung.');
      setPanelMode('main');
      window.setTimeout(() => nameInputRef.current?.focus(), 20);
      return;
    }
    setNameError(null);
    action();
  };

  const setGender = (gender: CharacterGender) => {
    const nextHijab = gender === 'pria' ? 'none' : appearance.hijabStyle;
    const nextAcc =
      gender === 'wanita'
        ? appearance.accessories.filter((a) => a !== 'kumis')
        : appearance.accessories;
    const nextTop =
      gender === 'pria' && (appearance.topStyle === 'daster' || appearance.topStyle === 'blus')
        ? 'kaos'
        : appearance.topStyle;
    onAppearanceChange({
      ...appearance,
      gender,
      topStyle: nextTop,
      hijabStyle: nextHijab,
      accessories: nextAcc,
    });
    if (gender === 'pria' && charTab === 'hijab') {
      setCharTab('rambut');
    }
  };

  const toggleAccessory = (id: AccessoryId) => {
    const exists = appearance.accessories.includes(id);
    let next = exists
      ? appearance.accessories.filter((a) => a !== id)
      : [...appearance.accessories, id];

    // Keep headgear mutually exclusive (peci / topi_depan / topi_balik)
    if (!exists && (id === 'peci' || id === 'topi_depan' || id === 'topi_balik')) {
      next = next.filter(
        (a) => a === id || (a !== 'peci' && a !== 'topi_depan' && a !== 'topi_balik')
      );
      // Turning on hat/peci turns off hijab automatically
      onAppearanceChange({
        ...appearance,
        hijabStyle: 'none',
        accessories: next,
      });
      return;
    }
    onAppearanceChange({ ...appearance, accessories: next });
  };

  const visibleTops = TOP_STYLE_OPTIONS.filter(
    (t) => appearance.gender === 'wanita' || !t.femaleOnly
  );
  const visibleAccessories = ACCESSORY_OPTIONS.filter(
    (a) => appearance.gender === 'pria' || !a.maleOnly
  );

  const customTabs: Array<{ id: CustomizeTab; label: string }> = [
    { id: 'dasar', label: 'Dasar' },
    { id: 'baju', label: 'Baju' },
    { id: 'celana', label: 'Celana' },
    { id: 'rambut', label: 'Rambut' },
    ...(appearance.gender === 'wanita' ? [{ id: 'hijab' as const, label: 'Hijab' }] : []),
    { id: 'aksesoris', label: 'Aksesoris' },
  ];

  const sortedRooms =
    rooms.length > 0
      ? rooms
      : [
          {
            code: 'DINOYO-RT01',
            onlineCount: Math.max(0, onlineCount - 1),
            roadCount: 0,
            buildingCount: 0,
            center: { lat: -7.93765, lon: 112.60615 },
            updatedAt: Date.now(),
          },
        ];

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 pt-safe pb-safe">
      {/* Top Title over soft scrim */}
      <div className="flex items-start justify-between gap-2 rounded-2xl bg-gradient-to-b from-[#12161c]/82 to-transparent px-2 py-2">
        <div>
          <p className="text-xs font-medium text-[#fcd34d]">
            {getRoomDisplayName(roomCode)} · Kel. Dinoyo, Malang
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold leading-tight text-white [text-wrap:balance]">
            OYI, KER!
          </h1>
          <p className="mt-1 text-xs text-white/80">
            {mapSource === 'custom_empty'
              ? `${onlineCount} warga online · Putar kamera lihat karaktermu`
              : `Peta kampung Dinoyo · ${onlineCount} warga online`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPanelMode((m) => (m === 'main' ? 'char' : 'main'))}
          className={`pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
            panelMode === 'char'
              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
              : 'border-white/20 bg-[#151b23]/88 text-white hover:bg-[#1e2733]'
          }`}
        >
          <Shirt className="h-3.5 w-3.5" />
          <span>{panelMode === 'char' ? 'Selesai' : 'Atur Karakter'}</span>
        </button>
      </div>

      {/* Bottom Card */}
      <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[#151b23]/94 p-3.5 text-[#f4f6f8] shadow-2xl">
        {/* Top Mode Tabs */}
        <div className="mb-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-[#0e1319] p-1">
          <button
            type="button"
            onClick={() => setPanelMode('main')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
              panelMode === 'main'
                ? 'bg-[#263140] text-white'
                : 'text-white/60 hover:text-white/85'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Identitas & Kampung</span>
          </button>
          <button
            type="button"
            onClick={() => setPanelMode('char')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
              panelMode === 'char'
                ? 'bg-[#f2b705] text-[#12161c]'
                : 'text-white/60 hover:text-white/85'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Model Karakter</span>
          </button>
        </div>

        {panelMode === 'main' ? (
          <>
            {/* Required Name Field */}
            <label className="mb-2 block">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-white/90">
                  Nama panggilan <span className="text-rose-400">*</span>
                </span>
                <span className="text-[10px] text-white/50">Wajib diisi</span>
              </div>
              <input
                ref={nameInputRef}
                type="text"
                maxLength={24}
                required
                value={playerName}
                onChange={(e) => {
                  onPlayerNameChange(e.target.value);
                  if (nameError && e.target.value.trim()) setNameError(null);
                }}
                placeholder="Contoh: Mas Budi, Mbak Rina..."
                className={`mt-1 h-10 w-full rounded-xl border bg-[#1e2733] px-3 text-xs text-white placeholder-white/40 focus:outline-none ${
                  nameError
                    ? 'border-rose-400 focus:border-rose-400'
                    : 'border-white/15 focus:border-[#f2b705]'
                }`}
              />
              {nameError && (
                <p className="mt-1 text-[10px] font-medium text-rose-300">{nameError}</p>
              )}
            </label>

            {/* Area Picker (replaces manual room code input) */}
            <div className="mb-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[11px] font-semibold text-[#fcd34d]">
                  <MapPin className="h-3 w-3" />
                  <span>Pilih Kampung RT/RW</span>
                </span>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  className="flex items-center gap-1 text-[10px] font-medium text-white/60 hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Segarkan</span>
                </button>
              </div>
              <div className="thin-scroll flex max-h-[76px] flex-col gap-1.5 overflow-y-auto pr-0.5">
                {sortedRooms.map((rm) => {
                  const active = rm.code === roomCode;
                  const summaryParts: string[] = [];
                  if (rm.buildingCount > 0) summaryParts.push(`${rm.buildingCount} bangunan`);
                  if (rm.roadCount > 0) summaryParts.push(`${rm.roadCount} gang`);
                  if (summaryParts.length === 0) summaryParts.push('Lahan siap bangun');
                  return (
                    <button
                      key={rm.code}
                      type="button"
                      onClick={() => onSelectRoom(rm.code)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left transition-colors ${
                        active
                          ? 'border-[#f2b705] bg-[#f2b705]/18 text-white'
                          : 'border-white/12 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold leading-tight">
                          {getRoomDisplayName(rm.code)}
                        </p>
                        <p className="truncate text-[10px] text-white/55">
                          {summaryParts.join(' · ')}
                        </p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-mono text-[#6ee7b7]">
                        <Users className="h-2.5 w-2.5" />
                        {rm.onlineCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Role Selector */}
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-white/85">
                Pilih peran ({PLAYABLE_ROLES.length} warga)
              </span>
              <span className="truncate font-mono text-[10px] font-semibold text-[#6ee7b7] tabular-nums">
                Modal {formatRupiah(activeRole.startWallet)}
              </span>
            </div>

            <div className="thin-scroll flex gap-1.5 overflow-x-auto pb-1.5">
              {PLAYABLE_ROLES.map((role) => {
                const active = role.id === selectedRole;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => onSelectRole(role.id)}
                    className={`flex min-h-[42px] shrink-0 flex-col items-start rounded-xl border px-2.5 py-1.5 text-left transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                        : 'border-white/15 bg-[#1e2733] text-white/85 hover:bg-[#263140]'
                    }`}
                  >
                    <span className="text-[11px] font-bold leading-tight">{role.label}</span>
                    <span
                      className={`mt-0.5 font-mono text-[9px] leading-tight tabular-nums ${
                        active ? 'font-semibold text-[#12161c]/80' : 'text-[#6ee7b7]'
                      }`}
                    >
                      {formatRupiah(role.startWallet)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* First Build Choice */}
            <div className="mt-1 mb-1 flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-white/85">Mau bangun apa dulu?</span>
              <span className="truncate text-[10px] text-white/55">
                {activeBuild.reward > 0
                  ? `Upah +${formatRupiah(activeBuild.reward)}`
                  : 'Langsung masuk ke kampung'}
              </span>
            </div>

            <div className="thin-scroll flex gap-1.5 overflow-x-auto pb-1">
              {BUILD_START_OPTIONS.map((opt) => {
                const active = opt.id === startBuildChoice;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectStartBuild(opt.id)}
                    className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-left transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                        : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                    }`}
                  >
                    <span className="block text-[11px] font-bold leading-tight">{opt.label}</span>
                    {opt.reward > 0 && (
                      <span
                        className={`block font-mono text-[9px] leading-tight tabular-nums ${
                          active ? 'font-semibold text-[#0c1a12]/80' : 'text-[#fcd34d]'
                        }`}
                      >
                        +{formatRupiah(opt.reward)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          /* Character Customization Panel */
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="thin-scroll flex gap-1 overflow-x-auto pb-0.5">
                {customTabs.map((tab) => {
                  const active = charTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCharTab(tab.id)}
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#f2b705] bg-[#f2b705]/20 text-[#fcd34d]'
                          : 'border-white/10 bg-[#1e2733] text-white/65 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  title="Acak tampilan"
                  onClick={() => onAppearanceChange(randomizeAppearance(appearance.gender))}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#2a3647]"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAppearanceChange(getDefaultAppearanceForRole(selectedRole))}
                  className="h-7 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] font-semibold text-white/75 hover:bg-[#2a3647]"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="min-h-[128px] space-y-2.5 rounded-xl bg-[#0e1319]/70 p-2.5">
              {charTab === 'dasar' && (
                <>
                  <div>
                    <span className="text-[10px] font-semibold text-white/65">Jenis karakter</span>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      {(['pria', 'wanita'] as CharacterGender[]).map((g) => {
                        const active = appearance.gender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setGender(g)}
                            className={`h-9 rounded-xl border text-xs font-bold transition-colors ${
                              active
                                ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                            }`}
                          >
                            {g === 'pria' ? 'Laki-laki' : 'Perempuan'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <ColorSwatchRow
                    label="Warna kulit"
                    options={SKIN_TONE_OPTIONS}
                    value={appearance.skin}
                    onChange={(skin) => onAppearanceChange({ ...appearance, skin })}
                  />
                </>
              )}

              {charTab === 'baju' && (
                <>
                  <div>
                    <span className="text-[10px] font-semibold text-white/65">Model baju</span>
                    <div className="thin-scroll mt-1 flex gap-1.5 overflow-x-auto pb-1">
                      {visibleTops.map((opt) => {
                        const active = appearance.topStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onAppearanceChange({
                                ...appearance,
                                topStyle: opt.id,
                                ...(opt.id === 'daster' ? { bottomStyle: 'rok' } : {}),
                              })
                            }
                            className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                              active
                                ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                : 'border-white/15 bg-[#1e2733] text-white/80'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <ColorSwatchRow
                    label="Warna baju"
                    options={SHIRT_COLOR_OPTIONS}
                    value={appearance.shirtColor}
                    onChange={(shirtColor) => onAppearanceChange({ ...appearance, shirtColor })}
                  />
                </>
              )}

              {charTab === 'celana' && (
                <>
                  <div>
                    <span className="text-[10px] font-semibold text-white/65">
                      Model bawahan {appearance.topStyle === 'daster' ? '(ikut daster)' : ''}
                    </span>
                    <div className="thin-scroll mt-1 flex gap-1.5 overflow-x-auto pb-1">
                      {BOTTOM_STYLE_OPTIONS.map((opt) => {
                        const active = appearance.bottomStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onAppearanceChange({
                                ...appearance,
                                bottomStyle: opt.id,
                                ...(appearance.topStyle === 'daster' && opt.id !== 'rok'
                                  ? { topStyle: 'kaos' }
                                  : {}),
                              })
                            }
                            className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                              active
                                ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                : 'border-white/15 bg-[#1e2733] text-white/80'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <ColorSwatchRow
                    label="Warna celana / bawahan"
                    options={BOTTOM_COLOR_OPTIONS}
                    value={appearance.bottomColor}
                    onChange={(bottomColor) =>
                      onAppearanceChange({ ...appearance, bottomColor })
                    }
                  />
                </>
              )}

              {charTab === 'rambut' && (
                <>
                  {appearance.gender === 'wanita' && appearance.hijabStyle !== 'none' ? (
                    <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                      Karakter sedang memakai hijab. Lepas hijab di tab <strong>Hijab</strong> untuk
                      mengganti model rambut.
                    </div>
                  ) : (
                    <>
                      <div>
                        <span className="text-[10px] font-semibold text-white/65">
                          Model rambut
                        </span>
                        <div className="thin-scroll mt-1 flex gap-1.5 overflow-x-auto pb-1">
                          {HAIR_STYLE_OPTIONS.map((opt) => {
                            const active = appearance.hairStyle === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  onAppearanceChange({ ...appearance, hairStyle: opt.id })
                                }
                                className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                                  active
                                    ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                    : 'border-white/15 bg-[#1e2733] text-white/80'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <ColorSwatchRow
                        label="Warna rambut"
                        options={HAIR_COLOR_OPTIONS}
                        value={appearance.hairColor}
                        onChange={(hairColor) => onAppearanceChange({ ...appearance, hairColor })}
                      />
                    </>
                  )}
                </>
              )}

              {charTab === 'hijab' && appearance.gender === 'wanita' && (
                <>
                  <div>
                    <span className="text-[10px] font-semibold text-white/65">Model hijab</span>
                    <div className="thin-scroll mt-1 flex gap-1.5 overflow-x-auto pb-1">
                      {HIJAB_STYLE_OPTIONS.map((opt) => {
                        const active = appearance.hijabStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onAppearanceChange({
                                ...appearance,
                                hijabStyle: opt.id,
                                accessories:
                                  opt.id !== 'none'
                                    ? appearance.accessories.filter(
                                        (a) =>
                                          a !== 'peci' &&
                                          a !== 'topi_depan' &&
                                          a !== 'topi_balik'
                                      )
                                    : appearance.accessories,
                              })
                            }
                            className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                              active
                                ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                : 'border-white/15 bg-[#1e2733] text-white/80'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {appearance.hijabStyle !== 'none' && (
                    <ColorSwatchRow
                      label="Warna hijab"
                      options={HIJAB_COLOR_OPTIONS}
                      value={appearance.hijabColor}
                      onChange={(hijabColor) =>
                        onAppearanceChange({ ...appearance, hijabColor })
                      }
                    />
                  )}
                </>
              )}

              {charTab === 'aksesoris' && (
                <>
                  <div>
                    <span className="text-[10px] font-semibold text-white/65">
                      Pilih aksesoris (bisa lebih dari satu)
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {visibleAccessories.map((acc) => {
                        const active = appearance.accessories.includes(acc.id);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => toggleAccessory(acc.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                              active
                                ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                                : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                            }`}
                          >
                            {acc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <ColorSwatchRow
                    label="Warna aksen (topi / tas / ikat)"
                    options={HIJAB_COLOR_OPTIONS}
                    value={appearance.accentColor}
                    onChange={(accentColor) =>
                      onAppearanceChange({ ...appearance, accentColor })
                    }
                  />
                </>
              )}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={() => requireNameThen(onStartNew)}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-[#f2b705] px-3 text-sm font-bold text-[#12161c] transition-transform active:scale-[0.98] whitespace-nowrap"
          >
            {startBuildChoice === 'explore'
              ? 'Mulai Main'
              : `Masuk & Bangun ${activeBuild.label}`}
          </button>
          {saved && (
            <button
              type="button"
              onClick={() => requireNameThen(onContinue)}
              className="flex h-12 items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98] whitespace-nowrap"
            >
              Hari {saved.day}
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-[10px] text-white/45">
          Aset 3D:{' '}
          <a
            href="https://github.com/PandhuWibowo/asia-3d-assets"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-white/75"
          >
            Asia 3D Assets by PandhuWibowo
          </a>{' '}
          (CC BY 4.0)
        </p>
      </div>
    </div>
  );
}
