import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Loader2,
  MapPin,
  Megaphone,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Shirt,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { getOrCreatePlayerId } from '../game/multiplayer';
const HERO_DESKTOP_SRC = '/assets/aistudio/Gemini_Generated_Image_23325fd95014ab72_b5054412.jpeg';
const HERO_MOBILE_SRC = '/assets/aistudio/Gemini_Generated_Image_00fd07171dffdf64_5271dd78.jpeg';
import {
  AccessoryId,
  CharacterAppearance,
  CharacterGender,
  MapDataset,
  MayorAnnouncement,
  RoleId,
  RoomListItem,
  SavedProgress,
  formatRupiah,
} from '../game/types';
import { PLAYABLE_ROLES, ROLES_BY_ID } from '../game/roles';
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
import { clearCustomGlbCache } from '../game/charPresets';
import {
  ANAK_BOTTOM_OPTIONS,
  ANAK_COLOR_SLOTS,
  ANAK_HAIR_OPTIONS,
  ANAK_SHOES_OPTIONS,
  ANAK_TOP_OPTIONS,
  BAPAK_BOTTOM_OPTIONS,
  BAPAK_COLOR_SLOTS,
  BAPAK_HAIR_OPTIONS,
  BAPAK_HEADWEAR_OPTIONS,
  BAPAK_TOP_OPTIONS,
  CUSTOM_CHAR_DEFAULTS,
  CUSTOM_CHAR_HAIR_SWATCHES,
  CUSTOM_CHAR_HIJAB_SWATCHES,
  CUSTOM_CHAR_PANTS_SWATCHES,
  CUSTOM_CHAR_SHIRT_SWATCHES,
  CUSTOM_CHAR_SHOE_SWATCHES,
  CUSTOM_GLB_PRESET_ID,
  IBU_ACCESSORY_OPTIONS,
  IBU_BOTTOM_OPTIONS,
  IBU_COLOR_SLOTS,
  IBU_HAIR_OPTIONS,
  IBU_HIJAB_OPTIONS,
  IBU_SHOES_OPTIONS,
  IBU_TOP_OPTIONS,
  LAKI_BOTTOM_OPTIONS,
  LAKI_COLOR_SLOTS,
  LAKI_HAIR_OPTIONS,
  LAKI_HEADWEAR_OPTIONS,
  LAKI_SHOES_OPTIONS,
  LAKI_TOP_OPTIONS,
  addCustomGlbAsAdmin,
  deleteCustomGlbAsAdmin,
  findPemudaKampungOrFirst,
  formatCustomPartLabel,
  formatGlbSize,
  getAtlasCharacterKind,
  getAvailablePasangWarnaSlots,
  getCustomHeadOptions,
  getCustomNodeOptions,
  inferNpcRoleFromText,
  isCustomHijabNode,
  isCustomOpenOutfitNode,
  isNpcOnlyCustomChar,
  loadCustomGlbList,
  replaceCustomGlbFileAsAdmin,
  resolveAnakParts,
  resolveBapakParts,
  resolveCustomPartsForGlb,
  resolveIbuParts,
  resolveLakiParts,
  subscribeCustomGlbList,
  updateCustomGlbAsAdmin,
  type CustomCharNpcRole,
  type CustomGlbMeta,
  type CustomGlbRotDeg,
} from '../game/customCharacterStore';
import {
  AuthConfig,
  AuthUser,
  ensureGoogleIdentityInitialized,
  isSafeGoogleAvatarUrl,
  loadGoogleIdentityScript,
  setGoogleCredentialHandler,
} from '../game/auth';

interface TitleScreenProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  roomCode: string;
  rooms: RoomListItem[];
  onSelectRoom: (code: string) => void;
  onRefreshRooms: () => void;
  onOpenCreateLocation: () => void;
  onRequestDeleteRoom: (room: RoomListItem) => void;
  isAdmin: boolean;
  adminToken?: string | null;
  pendingRoomDeleteCount: number;
  latestAnnouncement?: MayorAnnouncement | null;
  onOpenAnnouncements: () => void;
  onOpenAdminPanel: () => void;
  onlineCount: number;
  selectedRole: RoleId;
  onSelectRole: (role: RoleId) => void;
  appearance: CharacterAppearance;
  onAppearanceChange: (next: CharacterAppearance) => void;
  onStartNew: () => void;
  onContinue: () => void;
  saved: SavedProgress | null;
  mapSource: MapDataset['source'];
  authConfig: AuthConfig;
  authConfigLoading?: boolean;
  authUser: AuthUser | null;
  authBusy: boolean;
  authError: string | null;
  onRetryAuthConfig?: () => void;
  onGoogleCredential: (credential: string) => void;
  onMenuOpenChange?: (open: boolean) => void;
  onPanelModeChange?: (mode: 'main' | 'char') => void;
  avatarLoadState?: { status: 'idle' | 'loading' | 'ready' | 'error'; presetId: string | null };
}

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
  onOpenCreateLocation,
  onRequestDeleteRoom,
  isAdmin,
  adminToken,
  pendingRoomDeleteCount,
  latestAnnouncement,
  onOpenAnnouncements,
  onOpenAdminPanel,
  onlineCount,
  selectedRole,
  onSelectRole,
  appearance,
  onAppearanceChange,
  onStartNew,
  onContinue,
  saved,
  mapSource,
  authConfig,
  authConfigLoading,
  authUser,
  authBusy,
  authError,
  onRetryAuthConfig,
  onGoogleCredential,
  onMenuOpenChange,
  onPanelModeChange,
  avatarLoadState,
}: TitleScreenProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [panelMode, setPanelMode] = useState<'main' | 'char'>('main');
  const [charTab, setCharTab] = useState<'karakter' | 'dasar' | 'baju' | 'rambut' | 'aksesori'>('karakter');
  const [nameError, setNameError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [gisState, setGisState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [gisRetryTick, setGisRetryTick] = useState(0);
  const [customGlbList, setCustomGlbList] = useState<CustomGlbMeta[]>([]);
  const [customGlbLoaded, setCustomGlbLoaded] = useState(false);
  const [customGlbLabelDraft, setCustomGlbLabelDraft] = useState('');
  const [newGlbLabelDraft, setNewGlbLabelDraft] = useState('');
  const [newGlbNpcRole, setNewGlbNpcRole] = useState<'player' | CustomCharNpcRole>('player');
  const [npcReplaceTargetId, setNpcReplaceTargetId] = useState<string | null>(null);
  const [npcRoleNotice, setNpcRoleNotice] = useState<string | null>(null);
  const [customGlbBusy, setCustomGlbBusy] = useState<'add' | 'replace' | 'npc-replace' | null>(null);
  const [customGlbError, setCustomGlbError] = useState<string | null>(null);
  const [customGlbSavedNote, setCustomGlbSavedNote] = useState(false);
  const glbAddInputRef = useRef<HTMLInputElement | null>(null);
  const glbReplaceInputRef = useRef<HTMLInputElement | null>(null);
  const glbNpcReplaceInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const playableCustomGlbList = customGlbList.filter((c) => !isNpcOnlyCustomChar(c));
  const npcCustomGlbList = customGlbList.filter(isNpcOnlyCustomChar);

  const selectedCustomGlb: CustomGlbMeta | null =
    appearance.modelPreset === CUSTOM_GLB_PRESET_ID
      ? (appearance.customGlbId
          ? playableCustomGlbList.find((c) => c.id === appearance.customGlbId) ??
            findPemudaKampungOrFirst(playableCustomGlbList)
          : findPemudaKampungOrFirst(playableCustomGlbList))
      : null;

  useEffect(() => {
    let active = true;
    loadCustomGlbList()
      .then((list) => {
        if (!active) return;
        setCustomGlbList(list);
        setCustomGlbLoaded(true);
      })
      .catch(() => {
        if (active) setCustomGlbLoaded(true);
      });
    const unsubscribe = subscribeCustomGlbList((list) => {
      if (!active) return;
      setCustomGlbList(list);
      setCustomGlbLoaded(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!customGlbLoaded || appearance.modelPreset !== CUSTOM_GLB_PRESET_ID) return;
    if (playableCustomGlbList.length === 0) {
      const {
        modelPreset: _drop,
        customGlbId: _dropId,
        customGlbRev: _dropRev,
        customParts: _dropParts,
        ...rest
      } = appearance;
      void _drop;
      void _dropId;
      void _dropRev;
      void _dropParts;
      onAppearanceChange(rest);
      return;
    }
    const hasMatch =
      Boolean(appearance.customGlbId) &&
      playableCustomGlbList.some((c) => c.id === appearance.customGlbId);
    if (!hasMatch) {
      const target = findPemudaKampungOrFirst(playableCustomGlbList);
      if (target) {
        onAppearanceChange({
          ...appearance,
          modelPreset: CUSTOM_GLB_PRESET_ID,
          customGlbId: target.id,
          customGlbRev: target.updatedAt,
          customParts: appearance.customParts ?? buildDefaultCustomParts(target),
        });
      }
    }
  }, [customGlbLoaded, customGlbList, appearance.modelPreset, appearance.customGlbId]);

  useEffect(() => {
    setCustomGlbLabelDraft(selectedCustomGlb?.label ?? '');
    setCustomGlbSavedNote(false);
  }, [selectedCustomGlb?.id, selectedCustomGlb?.label]);

  const canManageCustomGlb = Boolean(isAdmin && adminToken);

  const buildDefaultCustomParts = (meta: CustomGlbMeta) => {
    const kind = getAtlasCharacterKind(meta);
    if (kind === 'bapak') {
      return {
        headwear: 'tanpa',
        hair: 'pendek',
        top: 'kemeja',
        bottom: 'panjang',
        mustache: true,
      };
    }
    if (kind === 'ibu') {
      return {
        headwear: 'bergo',
        hair: 'sanggul',
        top: 'daster',
        bottom: 'panjang',
        shoes: 'jepit',
        accessories: [],
      };
    }
    if (kind === 'anak') {
      return {
        hair: 'kuncirdua',
        top: 'kaos',
        bottom: 'rok',
        shoes: 'kets',
      };
    }
    if (kind === 'laki') {
      return {
        headwear: 'tanpa',
        hair: 'cepak',
        top: 'kaos',
        bottom: 'pendek',
        shoes: 'kets',
      };
    }
    if (kind === 'kakek' || kind === 'nenek') {
      return {};
    }
    const resolved = resolveCustomPartsForGlb(meta.nodeNames);
    return {
      ...(resolved.hair ? { hair: resolved.hair } : {}),
      ...(resolved.top ? { top: resolved.top } : {}),
      ...(resolved.bottom ? { bottom: resolved.bottom } : {}),
      hairColor: CUSTOM_CHAR_DEFAULTS.hair,
      hijabColor: CUSTOM_CHAR_DEFAULTS.hijab,
      shirtColor: CUSTOM_CHAR_DEFAULTS.shirt,
      pantsColor: CUSTOM_CHAR_DEFAULTS.pants,
      shoeColor: CUSTOM_CHAR_DEFAULTS.shoe,
    };
  };

  const showNpcNotice = (msg: string) => {
    setNpcRoleNotice(msg);
    window.setTimeout(() => {
      setNpcRoleNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const fallbackFromPlayableList = (list: CustomGlbMeta[]) => {
    const fallback = findPemudaKampungOrFirst(list);
    if (fallback) {
      onAppearanceChange({
        ...appearance,
        modelPreset: CUSTOM_GLB_PRESET_ID,
        customGlbId: fallback.id,
        customGlbRev: fallback.updatedAt,
        customParts: buildDefaultCustomParts(fallback),
      });
    } else {
      const {
        modelPreset: _drop,
        customGlbId: _dropId,
        customGlbRev: _dropRev,
        customParts: _dropParts,
        ...rest
      } = appearance;
      void _drop;
      void _dropId;
      void _dropRev;
      void _dropParts;
      onAppearanceChange(rest);
    }
  };

  const handleAddCustomGlb = async (file: File | undefined) => {
    if (!file || !canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    setCustomGlbSavedNote(false);
    setCustomGlbBusy('add');
    try {
      const effectiveNpcRole: CustomCharNpcRole | null =
        newGlbNpcRole === 'player'
          ? inferNpcRoleFromText(file.name, newGlbLabelDraft)
          : newGlbNpcRole;
      const { character, characters } = await addCustomGlbAsAdmin(file, adminToken, {
        label: newGlbLabelDraft.trim() || undefined,
        npcRole: effectiveNpcRole,
      });
      clearCustomGlbCache();
      setCustomGlbList(characters);
      setNewGlbLabelDraft('');
      setNewGlbNpcRole('player');
      if (isNpcOnlyCustomChar(character)) {
        showNpcNotice(
          `"${character.label}" dipasang sebagai NPC ${character.npcRole === 'preman' ? 'Preman' : 'Maling'} (tidak bisa dipilih pemain).`
        );
      } else {
        setCustomGlbLabelDraft(character.label);
        onAppearanceChange({
          ...appearance,
          modelPreset: CUSTOM_GLB_PRESET_ID,
          customGlbId: character.id,
          customGlbRev: character.updatedAt,
          customParts: buildDefaultCustomParts(character),
        });
      }
    } catch (err) {
      setCustomGlbError(
        err instanceof Error ? err.message : 'Gagal menambahkan file .glb.'
      );
    } finally {
      setCustomGlbBusy(null);
      if (glbAddInputRef.current) glbAddInputRef.current.value = '';
    }
  };

  const handleReplaceCustomGlb = async (file: File | undefined) => {
    if (!file || !selectedCustomGlb || !canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    setCustomGlbSavedNote(false);
    setCustomGlbBusy('replace');
    try {
      const { character, characters } = await replaceCustomGlbFileAsAdmin(
        selectedCustomGlb.id,
        file,
        adminToken
      );
      clearCustomGlbCache();
      setCustomGlbList(characters);
      onAppearanceChange({
        ...appearance,
        modelPreset: CUSTOM_GLB_PRESET_ID,
        customGlbId: character.id,
        customGlbRev: character.updatedAt,
        customParts: buildDefaultCustomParts(character),
      });
    } catch (err) {
      setCustomGlbError(
        err instanceof Error ? err.message : 'Gagal mengganti file .glb.'
      );
    } finally {
      setCustomGlbBusy(null);
      if (glbReplaceInputRef.current) glbReplaceInputRef.current.value = '';
    }
  };

  const handleSaveCustomGlbLabel = async () => {
    if (!selectedCustomGlb || !canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    setCustomGlbSavedNote(false);
    try {
      const { character, characters } = await updateCustomGlbAsAdmin(
        selectedCustomGlb.id,
        adminToken,
        { label: customGlbLabelDraft.trim() || 'Model Upload' }
      );
      setCustomGlbList(characters);
      setCustomGlbLabelDraft(character.label);
      setCustomGlbSavedNote(true);
      window.setTimeout(() => setCustomGlbSavedNote(false), 1800);
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal menyimpan label.');
    }
  };

  const handleRotateCustomGlb = async () => {
    if (!selectedCustomGlb || !canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    try {
      const nextRot = (((selectedCustomGlb.rotDeg + 90) % 360) as CustomGlbRotDeg);
      const { character, characters } = await updateCustomGlbAsAdmin(
        selectedCustomGlb.id,
        adminToken,
        { rotDeg: nextRot }
      );
      setCustomGlbList(characters);
      onAppearanceChange({
        ...appearance,
        modelPreset: CUSTOM_GLB_PRESET_ID,
        customGlbId: character.id,
        customGlbRev: character.updatedAt,
      });
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal mengubah arah model.');
    }
  };

  const handleHeightCustomGlb = async (targetHeight: number) => {
    if (!selectedCustomGlb || !canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    try {
      const { character, characters } = await updateCustomGlbAsAdmin(
        selectedCustomGlb.id,
        adminToken,
        { targetHeight }
      );
      setCustomGlbList(characters);
      onAppearanceChange({
        ...appearance,
        modelPreset: CUSTOM_GLB_PRESET_ID,
        customGlbId: character.id,
        customGlbRev: character.updatedAt,
      });
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal mengubah tinggi model.');
    }
  };

  const handleDeleteCustomGlb = async () => {
    if (!selectedCustomGlb || !canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    try {
      const nextList = await deleteCustomGlbAsAdmin(selectedCustomGlb.id, adminToken);
      clearCustomGlbCache();
      setCustomGlbList(nextList);
      fallbackFromPlayableList(nextList);
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal menghapus model.');
    }
  };

  const handleChangeCustomGlbRole = async (
    item: CustomGlbMeta,
    nextRole: 'player' | CustomCharNpcRole
  ) => {
    if (!canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    try {
      const { character, characters } = await updateCustomGlbAsAdmin(item.id, adminToken, {
        npcRole: nextRole === 'player' ? null : nextRole,
      });
      clearCustomGlbCache();
      setCustomGlbList(characters);
      if (nextRole !== 'player') {
        if (appearance.modelPreset === CUSTOM_GLB_PRESET_ID && appearance.customGlbId === item.id) {
          fallbackFromPlayableList(characters);
        }
        showNpcNotice(
          `"${character.label}" dipindahkan ke NPC ${nextRole === 'preman' ? 'Preman' : 'Maling'}.`
        );
      } else {
        showNpcNotice(`"${character.label}" kini tersedia untuk dipilih pemain.`);
      }
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal mengubah peran karakter.');
    }
  };

  const handleReplaceNpcGlb = async (id: string | null, file: File | undefined) => {
    if (!id || !file || !canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    setCustomGlbBusy('npc-replace');
    try {
      const { character, characters } = await replaceCustomGlbFileAsAdmin(id, file, adminToken);
      clearCustomGlbCache();
      setCustomGlbList(characters);
      showNpcNotice(
        `File NPC "${character.label}" diperbarui (${character.fileName}).`
      );
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal mengganti file NPC .glb.');
    } finally {
      setCustomGlbBusy(null);
      setNpcReplaceTargetId(null);
      if (glbNpcReplaceInputRef.current) glbNpcReplaceInputRef.current.value = '';
    }
  };

  const handleRotateNpcGlb = async (item: CustomGlbMeta) => {
    if (!canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    try {
      const nextRot = ((item.rotDeg + 90) % 360) as CustomGlbRotDeg;
      const { characters } = await updateCustomGlbAsAdmin(item.id, adminToken, {
        rotDeg: nextRot,
      });
      setCustomGlbList(characters);
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal mengubah arah model NPC.');
    }
  };

  const handleHeightNpcGlb = async (item: CustomGlbMeta, targetHeight: number) => {
    if (!canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    try {
      const { characters } = await updateCustomGlbAsAdmin(item.id, adminToken, {
        targetHeight,
      });
      setCustomGlbList(characters);
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal mengubah tinggi model NPC.');
    }
  };

  const handleDeleteNpcGlb = async (item: CustomGlbMeta) => {
    if (!canManageCustomGlb || !adminToken) return;
    setCustomGlbError(null);
    try {
      const nextList = await deleteCustomGlbAsAdmin(item.id, adminToken);
      clearCustomGlbCache();
      setCustomGlbList(nextList);
      showNpcNotice(`Model NPC "${item.label}" dihapus. Sementara kembali ke model bawaan.`);
    } catch (err) {
      setCustomGlbError(err instanceof Error ? err.message : 'Gagal menghapus model NPC.');
    }
  };

  const updateCustomParts = (
    patch: Partial<{
      [K in keyof NonNullable<CharacterAppearance['customParts']>]:
        | NonNullable<CharacterAppearance['customParts']>[K]
        | null;
    }>
  ) => {
    const merged: NonNullable<CharacterAppearance['customParts']> = {
      ...appearance.customParts,
    };
    const mergedRecord = merged as Record<string, string | boolean | string[] | undefined>;
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined) {
        delete mergedRecord[k];
      } else {
        mergedRecord[k] = v;
      }
    }
    const nextParts =
      selectedCustomGlb && getAtlasCharacterKind(selectedCustomGlb) === null
        ? (() => {
            const resolved = resolveCustomPartsForGlb(selectedCustomGlb.nodeNames, merged);
            return {
              ...merged,
              ...(resolved.hair ? { hair: resolved.hair } : {}),
              ...(resolved.top ? { top: resolved.top } : {}),
              ...(resolved.bottom ? { bottom: resolved.bottom } : {}),
            };
          })()
        : merged;
    onAppearanceChange({
      ...appearance,
      modelPreset: CUSTOM_GLB_PRESET_ID,
      customGlbId: selectedCustomGlb?.id ?? appearance.customGlbId,
      customGlbRev: selectedCustomGlb?.updatedAt ?? appearance.customGlbRev ?? Date.now(),
      customParts: nextParts,
    });
  };

  useEffect(() => {
    setGoogleCredentialHandler(onGoogleCredential);
  }, [onGoogleCredential]);

  useEffect(() => {
    onPanelModeChange?.(menuOpen ? panelMode : 'main');
  }, [menuOpen, panelMode, onPanelModeChange]);

  useEffect(() => {
    if (
      !menuOpen ||
      panelMode !== 'main' ||
      authUser ||
      authConfigLoading ||
      !authConfig.configured ||
      !authConfig.clientId
    ) {
      return;
    }
    let cancelled = false;
    let rafId = 0;
    let verifyTimer = 0;
    setGisState('loading');
    loadGoogleIdentityScript().then((loaded) => {
      if (cancelled) return;
      if (!loaded || !window.google?.accounts?.id) {
        setGisState('error');
        return;
      }
      const clientId = authConfig.clientId!;
      let initialized = false;
      try {
        initialized = ensureGoogleIdentityInitialized(clientId);
      } catch {
        initialized = false;
      }
      if (!initialized) {
        setGisState('error');
        return;
      }
      rafId = window.requestAnimationFrame(() => {
        if (cancelled || !googleBtnRef.current || !window.google?.accounts?.id) return;
        const gsi = window.google.accounts.id;
        try {
          googleBtnRef.current.innerHTML = '';
          const btnWidth = Math.round(
            Math.min(280, Math.max(180, googleBtnRef.current.clientWidth || 240))
          );
          gsi.renderButton(googleBtnRef.current, {
            theme: 'filled_black',
            size: 'medium',
            shape: 'pill',
            text: 'signin_with',
            width: btnWidth,
            locale: 'id',
          });
          setGisState('ready');
          verifyTimer = window.setTimeout(() => {
            if (!cancelled && googleBtnRef.current && googleBtnRef.current.childElementCount === 0) {
              setGisState('error');
            }
          }, 1500);
        } catch {
          setGisState('error');
        }
      });
    });
    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (verifyTimer) window.clearTimeout(verifyTimer);
    };
  }, [menuOpen, panelMode, authUser, authConfigLoading, authConfig.configured, authConfig.clientId, gisRetryTick]);

  const safeAvatarUrl = isSafeGoogleAvatarUrl(authUser?.picture);
  const hasCharacter = Boolean(saved && (saved.playerName?.trim() || saved.role));
  const charDisplayName =
    saved?.playerName?.trim() ||
    playerName.trim() ||
    ROLES_BY_ID[saved?.role ?? selectedRole]?.label ||
    'Warga';
  const charRole = saved?.role ?? selectedRole;
  const previewApp = saved?.appearance ?? appearance;
  const charSkinCss = `#${(previewApp.skin & 0xffffff).toString(16).padStart(6, '0')}`;
  const charShirtCss = `#${(previewApp.shirtColor & 0xffffff).toString(16).padStart(6, '0')}`;
  const charHeadCss = `#${(
    (previewApp.hijabStyle !== 'none' ? previewApp.hijabColor : previewApp.hairColor) & 0xffffff
  )
    .toString(16)
    .padStart(6, '0')}`;

  const activeRole = PLAYABLE_ROLES.find((r) => r.id === selectedRole) ?? PLAYABLE_ROLES[0];
  const selectedRoomObj = rooms.find((r) => r.code === roomCode) ?? null;

  const requireNameThen = (action: () => void) => {
    const clean = playerName.trim();
    if (!clean) {
      setNameError('Nama panggilan wajib diisi sebelum masuk ke kampung.');
      setPanelMode('main');
      window.setTimeout(() => nameInputRef.current?.focus(), 20);
      return;
    }
    setNameError(null);
    if (!selectedRoomObj) {
      setRoomError('Pilih lokasi yang sudah ada atau klik + Buat Baru terlebih dahulu.');
      setPanelMode('main');
      return;
    }
    setRoomError(null);
    action();
  };

  const sortedRooms = rooms;

  // Stage 1: Final user-supplied Ngalam Suantai Sayang hero artwork (title baked into image)
  if (!menuOpen) {
    return (
      <div className="pointer-events-auto absolute inset-0 z-30 flex flex-col justify-between overflow-hidden bg-[#2b6cb0]">
        <h1 className="sr-only">Ngalam Suantai Sayang</h1>

        {/* Full-bleed responsive user hero artwork (landscape desktop / portrait mobile) */}
        {!heroImgFailed ? (
          <picture className="pointer-events-none absolute inset-0 block h-full w-full">
            <source media="(min-width: 640px) and (orientation: landscape)" srcSet={HERO_DESKTOP_SRC} />
            <img
              src={HERO_MOBILE_SRC}
              alt="Ngalam Suantai Sayang — Alun-Alun Tugu Malang, becak, angkot LDG, dan apel"
              referrerPolicy="no-referrer"
              decoding="async"
              fetchPriority="high"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover object-center"
            />
          </picture>
        ) : (
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#2f6fb5] via-[#6ca5d9] to-[#233248]"
            aria-hidden="true"
          />
        )}

        {/* Subtle bottom scrim so Ratakiri | 2027 & desktop CTA remain crisp */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 sm:h-40 bg-gradient-to-t from-[#0b1320]/70 via-[#0b1320]/20 to-transparent"
          aria-hidden="true"
        />

        {/* Mobile: compact Mulai button centered; Desktop: bottom CTA stack */}
        <div className="pointer-events-none relative z-10 flex flex-1 flex-col items-center justify-center px-6 sm:justify-end sm:pb-3">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(true);
              onMenuOpenChange?.(true);
            }}
            className="pointer-events-auto inline-flex h-10 min-w-[136px] items-center justify-center gap-2 rounded-xl bg-[#f2b705] px-5 text-sm font-bold text-[#12161c] shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-transform duration-150 hover:bg-[#fbbf24] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fde68a] cursor-pointer whitespace-nowrap sm:h-12 sm:min-w-[196px] sm:gap-2.5 sm:rounded-2xl sm:px-8 sm:text-base"
          >
            <Play className="h-4 w-4 fill-current sm:h-5 sm:w-5" aria-hidden="true" />
            <span>Mulai</span>
          </button>
        </div>

        {/* Bottom credit */}
        <footer className="relative z-10 flex shrink-0 flex-col items-center px-6 pb-safe pb-5 pt-1 landscape-short:pb-3 sm:pb-7 text-center">
          <p className="text-[11px] font-medium tracking-wide text-[#fde68a]/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            Ratakiri | 2027
          </p>
        </footer>
      </div>
    );
  }

  // Stage 2: Full setup menu (preserves live 3D preview when customizing character!)
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 landscape-short:p-2.5 pt-safe pb-safe pl-safe pr-safe">
      {/* Keep Ngalam Suantai Sayang artwork softly visible behind setup menu; reveal live 3D scene on Character tab */}
      {panelMode === 'main' && !heroImgFailed && (
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0c1422]">
          <picture className="block h-full w-full">
            <source media="(min-width: 640px) and (orientation: landscape)" srcSet={HERO_DESKTOP_SRC} />
            <img
              src={HERO_MOBILE_SRC}
              alt=""
              referrerPolicy="no-referrer"
              decoding="async"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full scale-105 object-cover object-center opacity-50"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b1220]/75 via-[#0b1220]/60 to-[#0b1220]/90" />
        </div>
      )}

      {/* Top bar: minimal floating pills in Character preview so head & face stay unobstructed */}
      {panelMode === 'char' ? (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPanelMode('main')}
            className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-[#151b23]/80 px-3 text-xs font-bold text-white backdrop-blur-sm transition-colors hover:bg-[#1e2733] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Identitas</span>
          </button>
          <span className="pointer-events-none truncate rounded-xl bg-[#12161c]/55 px-2.5 py-1 text-[10px] font-medium text-white/85 backdrop-blur-sm">
            Geser putar · Cubit zoom
          </span>
          <button
            type="button"
            onClick={() => setPanelMode('main')}
            className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-xl border border-[#f2b705] bg-[#f2b705] px-3 text-xs font-bold text-[#12161c] shadow-lg transition-transform active:scale-95 cursor-pointer"
          >
            <span>Selesai</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gradient-to-b from-[#12161c]/82 to-transparent px-2 py-2 sm:flex-nowrap sm:items-start">
          <button
            type="button"
            onClick={() => {
              setPanelMode('main');
              setMenuOpen(false);
              onMenuOpenChange?.(false);
            }}
            aria-label="Kembali ke tampilan awal"
            title="Kembali"
            className="pointer-events-auto order-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-[#151b23]/88 text-white/85 transition-colors hover:bg-[#1e2733] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="order-3 w-full px-1 pt-0.5 sm:order-2 sm:w-auto sm:flex-1 sm:min-w-0 sm:px-0 sm:pt-0">
            <h1 className="font-display text-lg font-bold leading-tight text-[#ffb300] lg:text-xl whitespace-normal">
              Ngalam Suantai Sayang
            </h1>
            <p className="mt-0.5 text-[11px] font-medium leading-snug text-[#fcd34d] whitespace-normal">
              Wayahe mbangun kampunge umak dewe!
            </p>
          </div>

          <div className="pointer-events-auto order-2 flex shrink-0 items-center gap-1.5 sm:order-3">
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className={`relative flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                isAdmin
                  ? 'border-[#25a366] bg-[#13291f] text-[#86efac]'
                  : 'border-white/20 bg-[#151b23]/88 text-white/85 hover:bg-[#1e2733]'
              }`}
              title="Panel Pak Wali (Walikota)"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Pak Wali</span>
              {pendingRoomDeleteCount > 0 && (
                <span className="ml-0.5 rounded-full bg-red-500 px-1.5 py-0.2 text-[9px] font-bold text-white">
                  {pendingRoomDeleteCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPanelMode('char')}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/20 bg-[#151b23]/88 px-2.5 text-xs font-bold text-white transition-colors hover:bg-[#1e2733]"
            >
              <Shirt className="h-3.5 w-3.5" />
              <span>Karakter</span>
            </button>
          </div>
        </div>
      )}

      {/* Latest Announcement Banner from Pak Wali */}
      {latestAnnouncement && panelMode === 'main' && (
        <button
          type="button"
          onClick={onOpenAnnouncements}
          className={`pointer-events-auto mt-2 flex w-full md:max-w-2xl lg:max-w-4xl md:self-center landscape-short:max-w-3xl landscape-short:self-center items-center gap-2.5 rounded-2xl border px-3 py-2 text-left shadow-lg backdrop-blur-sm transition-transform active:scale-[0.99] ${
            latestAnnouncement.priority === 'darurat'
              ? 'border-rose-400/70 bg-[#2f1319]/92 text-rose-100'
              : latestAnnouncement.priority === 'penting'
                ? 'border-[#f2b705]/65 bg-[#2a210f]/92 text-[#fef3c7]'
                : 'border-[#38bdf8]/55 bg-[#0f2230]/92 text-[#e0f2fe]'
          }`}
        >
          <Megaphone
            className={`h-4 w-4 shrink-0 ${
              latestAnnouncement.priority === 'darurat'
                ? 'text-rose-300'
                : latestAnnouncement.priority === 'penting'
                  ? 'text-[#fcd34d]'
                  : 'text-[#7dd3fc]'
            }`}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-extrabold uppercase tracking-wider opacity-80">
              Pengumuman Pak Wali
            </p>
            <p className="truncate text-xs font-bold">{latestAnnouncement.title}</p>
          </div>
          <span className="shrink-0 text-[10px] font-semibold opacity-75">Baca →</span>
        </button>
      )}

      {/* Main Card / Right-Docked Character Customizer */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        className={`pointer-events-auto w-full min-w-0 max-w-full rounded-2xl border border-white/15 text-[#f4f6f8] shadow-2xl ${
          panelMode === 'char'
            ? 'thin-scroll mt-auto max-h-[56dvh] overflow-y-auto bg-[#151b23]/86 p-2.5 backdrop-blur-md landscape-short:my-auto landscape-short:w-[300px] landscape-short:max-h-[calc(100dvh-76px)] landscape-short:self-end md:my-auto md:max-w-[360px] md:self-end lg:my-auto lg:w-[360px] lg:max-h-[calc(100dvh-108px)] lg:self-end lg:p-3.5'
            : 'mt-auto flex max-h-[calc(100dvh-86px)] flex-col overflow-hidden bg-[#151b23]/94 p-3 landscape-short:my-auto landscape-short:max-h-[calc(100dvh-68px)] landscape-short:max-w-3xl landscape-short:self-center landscape-short:p-2.5 md:my-auto md:max-w-2xl md:self-center md:p-5 lg:my-auto lg:max-w-4xl lg:self-center lg:p-6'
        }`}
      >
        {/* Top Mode Tabs (hidden in Character preview to save vertical space) */}
        {panelMode === 'main' && (
          <div className="mb-2.5 shrink-0 grid grid-cols-2 gap-1.5 rounded-xl bg-[#0e1319] p-1">
            <button
              type="button"
              onClick={() => setPanelMode('main')}
              className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#263140] text-xs font-bold text-white transition-colors"
            >
              <User className="h-3.5 w-3.5" />
              <span>Identitas & Kampung</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelMode('char')}
              className="flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold text-white/60 transition-colors hover:text-white/85"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Kustomisasi</span>
            </button>
          </div>
        )}

        {panelMode === 'main' ? (
          <div className="flex min-h-0 flex-1 flex-col">
          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto pr-0.5 md:grid md:grid-cols-2 md:gap-5 landscape-short:grid landscape-short:grid-cols-2 landscape-short:gap-3">
          <div className="min-w-0">
            {/* Optional Google (Gmail) Account Bar */}
            <div className="mb-2 w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-white/12 bg-[#0e1319]/85 px-2.5 py-2">
              {authUser ? (
                hasCharacter ? (
                  <button
                    type="button"
                    onClick={() => setPanelMode('char')}
                    title="Lihat / ubah model karakter"
                    className="flex w-full min-w-0 items-center gap-2.5 text-left transition-opacity hover:opacity-90"
                  >
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#f2b705]/60 bg-[#1b2430]"
                      aria-hidden="true"
                    >
                      <svg viewBox="0 0 32 32" className="h-8 w-8">
                        <rect width="32" height="32" fill="#1b2430" />
                        <path
                          d="M6 32 C6 23 26 23 26 32 Z"
                          fill={charShirtCss}
                        />
                        {previewApp.hijabStyle !== 'none' ? (
                          <circle cx="16" cy="14" r="9" fill={charHeadCss} />
                        ) : (
                          <path
                            d="M8.5 13 C8.5 7 23.5 7 23.5 13 L23.5 14 L8.5 14 Z"
                            fill={charHeadCss}
                          />
                        )}
                        <circle cx="16" cy="14.5" r="6" fill={charSkinCss} />
                        {previewApp.hijabStyle === 'none' && (
                          <path
                            d="M10 12.5 C10 8.5 22 8.5 22 12.5 C20 10.5 12 10.5 10 12.5 Z"
                            fill={charHeadCss}
                          />
                        )}
                        <circle cx="13.8" cy="14.4" r="0.9" fill="#1b1b1f" />
                        <circle cx="18.2" cy="14.4" r="0.9" fill="#1b1b1f" />
                        <path
                          d="M14 17 Q16 18.4 18 17"
                          fill="none"
                          stroke="#5b3424"
                          strokeWidth="1.1"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white">{charDisplayName}</p>
                      <p className="truncate text-[10px] font-medium text-[#fcd34d]">
                        {ROLES_BY_ID[charRole]?.label ?? 'Warga'}
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="flex min-w-0 items-center gap-2">
                    {safeAvatarUrl ? (
                      <img
                        src={safeAvatarUrl}
                        alt={authUser.email}
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 shrink-0 rounded-full border border-white/20 object-cover"
                      />
                    ) : (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f2b705]/25 text-xs font-bold text-[#fcd34d]">
                        {authUser.email.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-white">
                      {authUser.email}
                    </p>
                  </div>
                )
              ) : authConfigLoading ? (
                <div className="flex min-w-0 items-center justify-between gap-2 text-[10px] text-white/60">
                  <span className="min-w-0 truncate">Sek loading, woles...</span>
                  <span className="shrink-0 font-semibold text-white/55">Tunggu</span>
                </div>
              ) : authConfig.configured ? (
                <div className="flex w-full min-w-0 flex-col items-center gap-1">
                  <div
                    ref={googleBtnRef}
                    className="flex min-h-[36px] w-full max-w-full justify-center overflow-hidden"
                  />
                  {gisState === 'error' ? (
                    <div className="flex w-full flex-wrap items-center justify-center gap-2 text-center text-[10px] text-amber-200">
                      <span className="min-w-0">Tombol Google gagal dimuat (cek koneksi / pemblokir iklan).</span>
                      <button
                        type="button"
                        onClick={() => setGisRetryTick((v) => v + 1)}
                        className="shrink-0 rounded border border-amber-300/40 px-1.5 py-0.5 font-semibold text-amber-100 hover:bg-amber-300/15"
                      >
                        Coba lagi
                      </button>
                    </div>
                  ) : (
                    <p className="max-w-full text-center text-[10px] leading-snug text-white/50">
                      {authBusy
                        ? 'Sek loading, woles...'
                        : gisState === 'loading'
                          ? 'Sek loading, woles...'
                          : 'Masuk Gmail agar progres tersimpan, atau lanjut sebagai tamu.'}
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-[10px] text-white/60">
                  <span className="min-w-0 flex-1 truncate">
                    Login Gmail belum aktif di server (atur{' '}
                    <span className="font-mono text-[#fcd34d]">GOOGLE_CLIENT_ID</span>)
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {onRetryAuthConfig && (
                      <button
                        type="button"
                        onClick={onRetryAuthConfig}
                        className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white/80 hover:bg-white/10"
                      >
                        Cek ulang
                      </button>
                    )}
                    <span className="font-semibold text-white/75">Mode Tamu</span>
                  </div>
                </div>
              )}
              {authError && (
                <p className="mt-1 break-words text-center text-[10px] font-medium text-rose-300">
                  {authError}
                </p>
              )}
            </div>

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

            {/* Location Picker: choose existing OR create brand-new empty location */}
            <div className="mb-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[11px] font-semibold text-[#fcd34d]">
                  <MapPin className="h-3 w-3" />
                  <span>Pilih atau Buat Lokasi</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    className="flex items-center gap-1 text-[10px] font-medium text-white/60 hover:text-white"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Segarkan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomError(null);
                      onOpenCreateLocation();
                    }}
                    className="flex items-center gap-1 rounded-lg bg-[#f2b705] px-2 py-0.5 text-[10px] font-bold text-[#12161c]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Buat Baru</span>
                  </button>
                </div>
              </div>
              <div
                className={`thin-scroll flex max-h-[96px] md:max-h-[158px] lg:max-h-[196px] landscape-short:max-h-[92px] flex-col gap-1.5 overflow-y-auto rounded-xl pr-0.5 ${
                  roomError ? 'ring-1 ring-rose-400/70' : ''
                }`}
              >
                {sortedRooms.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRoomError(null);
                      onOpenCreateLocation();
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#f2b705]/50 bg-[#1a222d] px-3 py-3 text-center text-[11px] text-[#fcd34d]"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span>Belum ada lokasi. Klik untuk membuat lokasi pertamamu!</span>
                  </button>
                ) : (
                  sortedRooms.map((rm) => {
                    const active = rm.code === roomCode;
                    const summaryParts: string[] = [];
                    if (rm.buildingCount > 0) summaryParts.push(`${rm.buildingCount} bangunan`);
                    if (rm.roadCount > 0) summaryParts.push(`${rm.roadCount} gang`);
                    if (summaryParts.length === 0) summaryParts.push('Kondisi awal (kosong)');
                    if (rm.createdBy) summaryParts.push(`Pendiri: ${rm.createdBy}`);
                    const isMine = Boolean(rm.createdById && rm.createdById === getOrCreatePlayerId());
                    return (
                      <div
                        key={rm.code}
                        className={`flex w-full items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 transition-colors ${
                          active
                            ? 'border-[#f2b705] bg-[#f2b705]/18 text-white'
                            : 'border-white/12 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setRoomError(null);
                            onSelectRoom(rm.code);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="flex items-center gap-1 truncate text-xs font-bold leading-tight">
                            <span className="truncate">
                              {getRoomDisplayName(rm.code, rm.displayName)}
                            </span>
                            {isMine && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#f2b705]/60 bg-[#f2b705]/20 px-1.5 py-[1px] text-[9px] font-bold text-[#fde68a]">
                                <Award className="h-2.5 w-2.5" />
                                Pendiri
                              </span>
                            )}
                          </p>
                          <p className="truncate text-[10px] text-white/55">
                            {summaryParts.join(' · ')}
                          </p>
                        </button>
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-mono text-[#6ee7b7]">
                          <Users className="h-2.5 w-2.5" />
                          {rm.onlineCount}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRequestDeleteRoom(rm);
                          }}
                          title={
                            isAdmin
                              ? 'Hapus lokasi langsung (Pak Wali)'
                              : 'Ajukan hapus lokasi ke Pak Wali'
                          }
                          aria-label={isAdmin ? 'Hapus lokasi' : 'Ajukan hapus lokasi'}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                            isAdmin
                              ? 'border-red-400/50 bg-red-500/20 text-red-200 hover:bg-red-500/35'
                              : 'border-white/15 bg-black/25 text-white/60 hover:border-red-400/40 hover:text-red-200'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
              {roomError && (
                <p className="mt-1 text-[10px] font-medium text-rose-300">{roomError}</p>
              )}
            </div>
          </div>

          <div className="min-w-0 md:flex md:flex-col md:justify-between landscape-short:flex landscape-short:flex-col landscape-short:justify-between">
            <div>
            {/* Role Selector (Compact Grid) */}
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-white/85">
                Pilih peran ({PLAYABLE_ROLES.length})
              </span>
              <span className="truncate font-mono text-[10px] font-semibold text-[#6ee7b7] tabular-nums">
                Modal {formatRupiah(activeRole.startWallet)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {PLAYABLE_ROLES.map((role) => {
                const active = role.id === selectedRole;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => onSelectRole(role.id)}
                    title={`${role.label} · Modal ${formatRupiah(role.startWallet)}`}
                    className={`flex h-8 min-w-0 items-center justify-center rounded-lg border px-1.5 text-center transition-colors ${
                      active
                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                        : 'border-white/15 bg-[#1e2733] text-white/85 hover:bg-[#263140]'
                    }`}
                  >
                    <span className="truncate text-[10.5px] font-bold leading-none">
                      {role.label}
                    </span>
                  </button>
                );
              })}
            </div>
            </div>
          </div>
          </div>

          {/* Pinned Bottom Action Bar (always visible on Identitas screen, unmounted once in-game) */}
          <div className="mt-2.5 shrink-0 border-t border-white/10 pt-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => requireNameThen(onStartNew)}
                className="flex h-11 min-w-0 flex-1 items-center justify-center rounded-xl bg-[#f2b705] px-3 text-sm font-bold text-[#12161c] shadow-lg transition-transform active:scale-[0.98]"
              >
                <span className="truncate">Wayahe Tampil!</span>
              </button>
              {saved && selectedRoomObj && (
                <button
                  type="button"
                  onClick={() => requireNameThen(onContinue)}
                  className="flex h-11 items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  Hari {saved.day}
                </button>
              )}
            </div>
            <p className="mt-1.5 text-center text-[10px] text-white/45">
              Aset 3D:{' '}
              <a
                href="https://github.com/PandhuWibowo/asia-3d-assets"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-white/75"
              >
                Asia 3D Assets oleh PandhuWibowo
              </a>{' '}
              (CC BY 4.0) · Data cuaca: Open-Meteo.com. Elevasi: Mapzen Terrain Tiles (AWS Open Data)
            </p>
          </div>
          </div>
        ) : (
          /* Full Procedural Character Customizer */
          (() => {
            const isFemale = appearance.gender === 'wanita';
            const wearHijab = isFemale && appearance.hijabStyle !== 'none';
            const topOptions = TOP_STYLE_OPTIONS.filter((t) => !t.femaleOnly || isFemale);
            const accOptions = ACCESSORY_OPTIONS.filter((a) => !a.maleOnly || !isFemale);
            const handleGender = (gender: CharacterGender) => {
              const nextAcc =
                gender === 'wanita'
                  ? appearance.accessories.filter((a) => a !== 'kumis')
                  : appearance.accessories;
              const nextTop =
                gender === 'pria' &&
                (appearance.topStyle === 'daster' || appearance.topStyle === 'blus')
                  ? 'kaos'
                  : appearance.topStyle;
              onAppearanceChange({
                ...appearance,
                gender,
                topStyle: nextTop,
                hijabStyle: gender === 'wanita' ? appearance.hijabStyle : 'none',
                accessories: nextAcc,
              });
            };
            const toggleAccessory = (accId: AccessoryId) => {
              const exists = appearance.accessories.includes(accId);
              let next = exists
                ? appearance.accessories.filter((a) => a !== accId)
                : [...appearance.accessories, accId];
              // Keep headwear mutually exclusive so hats/peci never overlap
              if (!exists && (accId === 'peci' || accId === 'topi_depan' || accId === 'topi_balik')) {
                next = next.filter(
                  (a) => a === accId || (a !== 'peci' && a !== 'topi_depan' && a !== 'topi_balik')
                );
              }
              onAppearanceChange({
                ...appearance,
                accessories: next,
                ...(!exists &&
                (accId === 'peci' || accId === 'topi_depan' || accId === 'topi_balik') &&
                wearHijab
                  ? { hijabStyle: 'none' as const }
                  : {}),
              });
            };

            const isCustomAvatar = !appearance.modelPreset;
            const activeCharTab = isCustomAvatar ? charTab : 'karakter';
            const tabs = isCustomAvatar
              ? ([
                  { id: 'karakter', label: 'Karakter' },
                  { id: 'dasar', label: 'Kulit' },
                  { id: 'baju', label: 'Baju' },
                  { id: 'rambut', label: isFemale ? 'Hijab' : 'Rambut' },
                  { id: 'aksesori', label: 'Aksesori' },
                ] as const)
              : ([{ id: 'karakter', label: 'Karakter' }] as const);

            return (
              <div className="space-y-2">
                {/* Gender + Randomize + Reset (hanya untuk Karakter Saya) */}
                {isCustomAvatar && (
                  <div className="flex items-center gap-1.5">
                    <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-[#0e1319] p-1">
                      {(['pria', 'wanita'] as CharacterGender[]).map((g) => {
                        const active = appearance.gender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => handleGender(g)}
                            className={`rounded-lg py-1 text-[11px] font-bold transition-colors ${
                              active
                                ? 'bg-[#f2b705] text-[#12161c]'
                                : 'text-white/65 hover:text-white'
                            }`}
                          >
                            {g === 'pria' ? 'Pria' : 'Wanita'}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onAppearanceChange({
                          ...randomizeAppearance(appearance.gender),
                          modelPreset: undefined,
                        })
                      }
                      title="Acak tampilan"
                      className="flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] font-semibold text-white/85 hover:bg-[#2a3647]"
                    >
                      <Shuffle className="h-3 w-3" />
                      <span>Acak</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAppearanceChange({
                          ...getDefaultAppearanceForRole(selectedRole),
                          modelPreset: undefined,
                        })
                      }
                      className="flex h-8 items-center rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] font-semibold text-white/75 hover:bg-[#2a3647]"
                    >
                      Reset
                    </button>
                  </div>
                )}

                {/* Category Tabs */}
                <div
                  className={`grid gap-1 rounded-xl bg-[#0e1319] p-1 ${
                    isCustomAvatar ? 'grid-cols-5' : 'grid-cols-1'
                  }`}
                >
                  {tabs.map((tab) => {
                    const active = activeCharTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCharTab(tab.id)}
                        className={`rounded-lg py-1 text-[10px] font-bold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#263140] text-[#fcd34d]'
                            : 'text-white/60 hover:text-white/85'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Tab Body */}
                <div className="space-y-2.5 rounded-xl bg-[#0e1319]/65 p-2.5">
                  {activeCharTab === 'karakter' && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        <button
                          type="button"
                          onClick={() => {
                            const { modelPreset: _drop, ...rest } = appearance;
                            void _drop;
                            onAppearanceChange(rest);
                          }}
                          className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                            isCustomAvatar
                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                              : 'border-white/15 bg-[#1e2733] text-white/85 hover:bg-[#263140]'
                          }`}
                        >
                          <span className="block text-[11px] font-bold leading-tight">
                            Karakter Saya
                          </span>
                          <span
                            className={`mt-0.5 block text-[9px] leading-tight ${
                              isCustomAvatar ? 'text-[#12161c]/80' : 'text-white/55'
                            }`}
                          >
                            Kustom kulit &amp; baju
                          </span>
                        </button>

                        {playableCustomGlbList.map((item) => {
                          const active =
                            appearance.modelPreset === CUSTOM_GLB_PRESET_ID &&
                            selectedCustomGlb?.id === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                onAppearanceChange({
                                  ...appearance,
                                  modelPreset: CUSTOM_GLB_PRESET_ID,
                                  customGlbId: item.id,
                                  customGlbRev: item.updatedAt,
                                  customParts:
                                    appearance.customGlbId === item.id && appearance.customParts
                                      ? appearance.customParts
                                      : buildDefaultCustomParts(item),
                                })
                              }
                              className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                                active
                                  ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                  : 'border-[#f2b705]/45 bg-[#1e2733] text-white/90 hover:bg-[#263140]'
                              }`}
                            >
                              <span className="block truncate text-[11px] font-bold leading-tight">
                                {item.label || 'Model Upload'}
                              </span>
                              <span
                                className={`mt-0.5 block truncate text-[9px] leading-tight ${
                                  active ? 'text-[#12161c]/80' : 'text-[#fcd34d]/85'
                                }`}
                              >
                                {canManageCustomGlb ? item.fileName : 'Karakter kustom'}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Modular Model & Color Customizer (available to all players when custom GLB supports it) */}
                      {selectedCustomGlb && (() => {
                        const cp = appearance.customParts ?? {};
                        const atlasKind = getAtlasCharacterKind(selectedCustomGlb);
                        if (atlasKind === 'bapak') {
                          const bp = resolveBapakParts(cp);
                          const renderOptRow = <T extends string>(
                            label: string,
                            options: ReadonlyArray<{ id: T; label: string }>,
                            activeId: T,
                            onPick: (id: T) => void
                          ) => (
                            <div className="space-y-1">
                              <span className="text-[9.5px] font-semibold text-white/65">{label}</span>
                              <div className="flex flex-wrap gap-1">
                                {options.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => onPick(opt.id)}
                                    className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                      activeId === opt.id
                                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                        : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );

                          return (
                            <div className="space-y-2 rounded-xl border border-[#f2b705]/30 bg-[#141b24] p-2.5">
                              <div className="flex items-center justify-between">
                                <span className="truncate text-[10.5px] font-bold text-[#fcd34d]">
                                  Kustom {selectedCustomGlb.label || 'Bapak'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCustomParts({
                                      headwear: 'tanpa',
                                      hair: 'pendek',
                                      top: 'kemeja',
                                      bottom: 'panjang',
                                      mustache: true,
                                      shirtColor: null,
                                      pantsColor: null,
                                      hairColor: null,
                                      tongkatColor: null,
                                      blangkonColor: null,
                                    })
                                  }
                                  className="rounded border border-white/15 bg-[#1e2733] px-1.5 py-0.5 text-[9px] font-semibold text-white/75 hover:bg-[#263140]"
                                >
                                  Reset
                                </button>
                              </div>

                              {renderOptRow('Tutup kepala', BAPAK_HEADWEAR_OPTIONS, bp.kepala, (headwear) =>
                                updateCustomParts({ headwear })
                              )}
                              {renderOptRow('Model rambut', BAPAK_HAIR_OPTIONS, bp.rambut, (hair) =>
                                updateCustomParts({ hair })
                              )}
                              <div className="space-y-1">
                                <span className="text-[9.5px] font-semibold text-white/65">Kumis</span>
                                <div className="flex gap-1">
                                  {[
                                    { val: true, label: 'Ada' },
                                    { val: false, label: 'Tanpa' },
                                  ].map((opt) => (
                                    <button
                                      key={String(opt.val)}
                                      type="button"
                                      onClick={() => updateCustomParts({ mustache: opt.val })}
                                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold transition-colors ${
                                        bp.kumis === opt.val
                                          ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                          : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              {renderOptRow('Model baju', BAPAK_TOP_OPTIONS, bp.baju, (top) =>
                                updateCustomParts({ top })
                              )}
                              {renderOptRow('Model celana', BAPAK_BOTTOM_OPTIONS, bp.celana, (bottom) =>
                                updateCustomParts({ bottom })
                              )}

                              {BAPAK_COLOR_SLOTS.filter(
                                (slot) =>
                                  !('onlyWhenHeadwear' in slot) || slot.onlyWhenHeadwear === bp.kepala
                              ).map(({ field, label, swatches }) => {
                                const activeHex = cp[field];
                                return (
                                  <div key={field} className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[9.5px] font-semibold text-white/65">
                                        {label}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-mono text-[9px] text-white/45 uppercase">
                                          {activeHex ?? 'ASLI'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateCustomParts({ [field]: null })}
                                          className={`rounded border px-1.5 py-0.5 text-[8.5px] font-bold transition-colors ${
                                            !activeHex
                                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                              : 'border-white/15 bg-[#1e2733] text-white/75 hover:bg-[#263140]'
                                          }`}
                                        >
                                          Asli
                                        </button>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {swatches.map((hex) => {
                                        const selected = activeHex?.toLowerCase() === hex.toLowerCase();
                                        return (
                                          <button
                                            key={hex}
                                            type="button"
                                            onClick={() => updateCustomParts({ [field]: hex })}
                                            title={hex}
                                            className={`h-5 w-5 rounded-full border transition-transform ${
                                              selected
                                                ? 'scale-110 border-[#f2b705] ring-2 ring-[#f2b705]/45'
                                                : 'border-white/25 hover:scale-105'
                                            }`}
                                            style={{ backgroundColor: hex }}
                                          />
                                        );
                                      })}
                                      <label
                                        title={`Pilih ${label.toLowerCase()} bebas`}
                                        className="flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 bg-[#1e2733] text-[9px] font-bold text-white/80"
                                      >
                                        <input
                                          type="color"
                                          value={activeHex || swatches[0]}
                                          onChange={(e) => updateCustomParts({ [field]: e.target.value })}
                                          className="h-7 w-7 cursor-pointer border-0 bg-transparent p-0"
                                        />
                                      </label>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        }

                        if (atlasKind === 'ibu') {
                          const ip = resolveIbuParts(cp);
                          const renderOptRow = <T extends string>(
                            label: string,
                            options: ReadonlyArray<{ id: T; label: string }>,
                            activeId: T,
                            onPick: (id: T) => void
                          ) => (
                            <div className="space-y-1">
                              <span className="text-[9.5px] font-semibold text-white/65">{label}</span>
                              <div className="flex flex-wrap gap-1">
                                {options.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => onPick(opt.id)}
                                    className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                      activeId === opt.id
                                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                        : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );

                          const toggleAccessory = (accId: string) => {
                            const next = ip.aksesori.includes(accId)
                              ? ip.aksesori.filter((x) => x !== accId)
                              : [...ip.aksesori, accId];
                            updateCustomParts({ accessories: next });
                          };

                          return (
                            <div className="space-y-2 rounded-xl border border-[#f2b705]/30 bg-[#141b24] p-2.5">
                              <div className="flex items-center justify-between">
                                <span className="truncate text-[10.5px] font-bold text-[#fcd34d]">
                                  Kustom {selectedCustomGlb.label || 'Ibu'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCustomParts({
                                      headwear: 'bergo',
                                      hair: 'sanggul',
                                      top: 'daster',
                                      bottom: 'panjang',
                                      shoes: 'jepit',
                                      accessories: [],
                                      shirtColor: null,
                                      pantsColor: null,
                                      hijabColor: null,
                                      hairColor: null,
                                      shoeColor: null,
                                    })
                                  }
                                  className="rounded border border-white/15 bg-[#1e2733] px-1.5 py-0.5 text-[9px] font-semibold text-white/75 hover:bg-[#263140]"
                                >
                                  Reset
                                </button>
                              </div>

                              {renderOptRow('Hijab', IBU_HIJAB_OPTIONS, ip.hijab, (headwear) =>
                                updateCustomParts({ headwear })
                              )}
                              {!ip.tertutup &&
                                renderOptRow('Model rambut', IBU_HAIR_OPTIONS, ip.rambut, (hair) =>
                                  updateCustomParts({ hair })
                                )}
                              {renderOptRow('Model baju', IBU_TOP_OPTIONS, ip.baju, (top) =>
                                updateCustomParts({ top })
                              )}
                              {ip.baju !== 'daster' ? (
                                renderOptRow(
                                  'Model bawahan',
                                  IBU_BOTTOM_OPTIONS,
                                  ip.celana,
                                  (bottom) => updateCustomParts({ bottom })
                                )
                              ) : (
                                <p className="text-[9px] text-white/45">
                                  Celana/rok disembunyikan saat memakai daster.
                                </p>
                              )}
                              {renderOptRow('Sepatu', IBU_SHOES_OPTIONS, ip.sepatu, (shoes) =>
                                updateCustomParts({ shoes })
                              )}

                              <div className="space-y-1">
                                <span className="text-[9.5px] font-semibold text-white/65">
                                  Aksesori
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  {IBU_ACCESSORY_OPTIONS.map((opt) => {
                                    const blocked =
                                      ip.tertutup &&
                                      'hiddenWithHijab' in opt &&
                                      Boolean(opt.hiddenWithHijab);
                                    const active = ip.aksesori.includes(opt.id);
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        disabled={blocked}
                                        title={
                                          blocked
                                            ? 'Tidak tampil saat memakai hijab'
                                            : opt.label
                                        }
                                        onClick={() => toggleAccessory(opt.id)}
                                        className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                          blocked
                                            ? 'cursor-not-allowed border-white/10 bg-[#1a222c] text-white/30 line-through'
                                            : active
                                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                              : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                                {ip.tertutup && (
                                  <p className="text-[9px] text-white/45">
                                    Kalung dan rol disembunyikan saat berhijab.
                                  </p>
                                )}
                              </div>

                              {IBU_COLOR_SLOTS.filter((slot) => {
                                if ('hideWhenTop' in slot && slot.hideWhenTop === ip.baju) {
                                  return false;
                                }
                                if ('hideWhenHijab' in slot && slot.hideWhenHijab === ip.hijab) {
                                  return false;
                                }
                                if ('onlyWhenHijab' in slot && slot.onlyWhenHijab !== ip.hijab) {
                                  return false;
                                }
                                return true;
                              }).map(({ field, label, swatches }) => {
                                const activeHex = cp[field];
                                return (
                                  <div key={field} className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[9.5px] font-semibold text-white/65">
                                        {label}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-mono text-[9px] text-white/45 uppercase">
                                          {activeHex ?? 'ASLI'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateCustomParts({ [field]: null })}
                                          className={`rounded border px-1.5 py-0.5 text-[8.5px] font-bold transition-colors ${
                                            !activeHex
                                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                              : 'border-white/15 bg-[#1e2733] text-white/75 hover:bg-[#263140]'
                                          }`}
                                        >
                                          Asli
                                        </button>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {swatches.map((hex) => {
                                        const selected = activeHex?.toLowerCase() === hex.toLowerCase();
                                        return (
                                          <button
                                            key={hex}
                                            type="button"
                                            onClick={() => updateCustomParts({ [field]: hex })}
                                            title={hex}
                                            className={`h-5 w-5 rounded-full border transition-transform ${
                                              selected
                                                ? 'scale-110 border-[#f2b705] ring-2 ring-[#f2b705]/45'
                                                : 'border-white/25 hover:scale-105'
                                            }`}
                                            style={{ backgroundColor: hex }}
                                          />
                                        );
                                      })}
                                      <label
                                        title={`Pilih ${label.toLowerCase()} bebas`}
                                        className="flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 bg-[#1e2733] text-[9px] font-bold text-white/80"
                                      >
                                        <input
                                          type="color"
                                          value={activeHex || swatches[0]}
                                          onChange={(e) => updateCustomParts({ [field]: e.target.value })}
                                          className="h-7 w-7 cursor-pointer border-0 bg-transparent p-0"
                                        />
                                      </label>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        }

                        if (atlasKind === 'anak') {
                          const ap = resolveAnakParts(cp);
                          const renderOptRow = <T extends string>(
                            label: string,
                            options: ReadonlyArray<{ id: T; label: string }>,
                            activeId: T,
                            onPick: (id: T) => void
                          ) => (
                            <div className="space-y-1">
                              <span className="text-[9.5px] font-semibold text-white/65">{label}</span>
                              <div className="flex flex-wrap gap-1">
                                {options.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => onPick(opt.id)}
                                    className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                      activeId === opt.id
                                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                        : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );

                          return (
                            <div className="space-y-2 rounded-xl border border-[#f2b705]/30 bg-[#141b24] p-2.5">
                              <div className="flex items-center justify-between">
                                <span className="truncate text-[10.5px] font-bold text-[#fcd34d]">
                                  Kustom {selectedCustomGlb.label || 'Anak'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCustomParts({
                                      hair: 'kuncirdua',
                                      top: 'kaos',
                                      bottom: 'rok',
                                      shoes: 'kets',
                                      shirtColor: null,
                                      pantsColor: null,
                                      hairColor: null,
                                      shoeColor: null,
                                    })
                                  }
                                  className="rounded border border-white/15 bg-[#1e2733] px-1.5 py-0.5 text-[9px] font-semibold text-white/75 hover:bg-[#263140]"
                                >
                                  Reset
                                </button>
                              </div>

                              {renderOptRow('Model rambut', ANAK_HAIR_OPTIONS, ap.rambut, (hair) =>
                                updateCustomParts({ hair })
                              )}
                              {renderOptRow('Model baju', ANAK_TOP_OPTIONS, ap.baju, (top) =>
                                updateCustomParts({ top })
                              )}
                              {ap.baju !== 'terusan' ? (
                                renderOptRow(
                                  'Model bawahan',
                                  ANAK_BOTTOM_OPTIONS,
                                  ap.bawah,
                                  (bottom) => updateCustomParts({ bottom })
                                )
                              ) : (
                                <p className="text-[9px] text-white/45">
                                  Rok/celana disembunyikan saat memakai terusan.
                                </p>
                              )}
                              {renderOptRow('Sepatu', ANAK_SHOES_OPTIONS, ap.sepatu, (shoes) =>
                                updateCustomParts({ shoes })
                              )}

                              {ANAK_COLOR_SLOTS.filter(
                                (slot) => !('hideWhenTop' in slot) || slot.hideWhenTop !== ap.baju
                              ).map(({ field, label, swatches }) => {
                                const activeHex = cp[field];
                                return (
                                  <div key={field} className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[9.5px] font-semibold text-white/65">
                                        {label}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-mono text-[9px] text-white/45 uppercase">
                                          {activeHex ?? 'ASLI'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateCustomParts({ [field]: null })}
                                          className={`rounded border px-1.5 py-0.5 text-[8.5px] font-bold transition-colors ${
                                            !activeHex
                                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                              : 'border-white/15 bg-[#1e2733] text-white/75 hover:bg-[#263140]'
                                          }`}
                                        >
                                          Asli
                                        </button>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {swatches.map((hex) => {
                                        const selected = activeHex?.toLowerCase() === hex.toLowerCase();
                                        return (
                                          <button
                                            key={hex}
                                            type="button"
                                            onClick={() => updateCustomParts({ [field]: hex })}
                                            title={hex}
                                            className={`h-5 w-5 rounded-full border transition-transform ${
                                              selected
                                                ? 'scale-110 border-[#f2b705] ring-2 ring-[#f2b705]/45'
                                                : 'border-white/25 hover:scale-105'
                                            }`}
                                            style={{ backgroundColor: hex }}
                                          />
                                        );
                                      })}
                                      <label
                                        title={`Pilih ${label.toLowerCase()} bebas`}
                                        className="flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 bg-[#1e2733] text-[9px] font-bold text-white/80"
                                      >
                                        <input
                                          type="color"
                                          value={activeHex || swatches[0]}
                                          onChange={(e) => updateCustomParts({ [field]: e.target.value })}
                                          className="h-7 w-7 cursor-pointer border-0 bg-transparent p-0"
                                        />
                                      </label>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        }

                        if (atlasKind === 'laki') {
                          const lp = resolveLakiParts(cp);
                          const renderOptRow = <T extends string>(
                            label: string,
                            options: ReadonlyArray<{ id: T; label: string }>,
                            activeId: T,
                            onPick: (id: T) => void
                          ) => (
                            <div className="space-y-1">
                              <span className="text-[9.5px] font-semibold text-white/65">{label}</span>
                              <div className="flex flex-wrap gap-1">
                                {options.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => onPick(opt.id)}
                                    className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                      activeId === opt.id
                                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                        : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );

                          return (
                            <div className="space-y-2 rounded-xl border border-[#f2b705]/30 bg-[#141b24] p-2.5">
                              <div className="flex items-center justify-between">
                                <span className="truncate text-[10.5px] font-bold text-[#fcd34d]">
                                  Kustom {selectedCustomGlb.label || 'Anak Laki'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCustomParts({
                                      headwear: 'tanpa',
                                      hair: 'cepak',
                                      top: 'kaos',
                                      bottom: 'pendek',
                                      shoes: 'kets',
                                      shirtColor: null,
                                      pantsColor: null,
                                      hairColor: null,
                                      shoeColor: null,
                                      tongkatColor: null,
                                      blangkonColor: null,
                                    })
                                  }
                                  className="rounded border border-white/15 bg-[#1e2733] px-1.5 py-0.5 text-[9px] font-semibold text-white/75 hover:bg-[#263140]"
                                >
                                  Reset
                                </button>
                              </div>

                              {renderOptRow('Tutup kepala', LAKI_HEADWEAR_OPTIONS, lp.kepala, (headwear) =>
                                updateCustomParts({ headwear })
                              )}
                              {renderOptRow('Model rambut', LAKI_HAIR_OPTIONS, lp.rambut, (hair) =>
                                updateCustomParts({ hair })
                              )}
                              {renderOptRow('Model baju', LAKI_TOP_OPTIONS, lp.baju, (top) =>
                                updateCustomParts({ top })
                              )}
                              {renderOptRow('Model bawahan', LAKI_BOTTOM_OPTIONS, lp.bawah, (bottom) =>
                                updateCustomParts({ bottom })
                              )}
                              {renderOptRow('Sepatu', LAKI_SHOES_OPTIONS, lp.sepatu, (shoes) =>
                                updateCustomParts({ shoes })
                              )}

                              {LAKI_COLOR_SLOTS.filter(
                                (slot) =>
                                  !('onlyWhenHeadwear' in slot) || slot.onlyWhenHeadwear === lp.kepala
                              ).map(({ field, label, swatches }) => {
                                const activeHex = cp[field];
                                return (
                                  <div key={field} className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[9.5px] font-semibold text-white/65">
                                        {label}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-mono text-[9px] text-white/45 uppercase">
                                          {activeHex ?? 'ASLI'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateCustomParts({ [field]: null })}
                                          className={`rounded border px-1.5 py-0.5 text-[8.5px] font-bold transition-colors ${
                                            !activeHex
                                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                              : 'border-white/15 bg-[#1e2733] text-white/75 hover:bg-[#263140]'
                                          }`}
                                        >
                                          Asli
                                        </button>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {swatches.map((hex) => {
                                        const selected = activeHex?.toLowerCase() === hex.toLowerCase();
                                        return (
                                          <button
                                            key={hex}
                                            type="button"
                                            onClick={() => updateCustomParts({ [field]: hex })}
                                            title={hex}
                                            className={`h-5 w-5 rounded-full border transition-transform ${
                                              selected
                                                ? 'scale-110 border-[#f2b705] ring-2 ring-[#f2b705]/45'
                                                : 'border-white/25 hover:scale-105'
                                            }`}
                                            style={{ backgroundColor: hex }}
                                          />
                                        );
                                      })}
                                      <label
                                        title={`Pilih ${label.toLowerCase()} bebas`}
                                        className="flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 bg-[#1e2733] text-[9px] font-bold text-white/80"
                                      >
                                        <input
                                          type="color"
                                          value={activeHex || swatches[0]}
                                          onChange={(e) => updateCustomParts({ [field]: e.target.value })}
                                          className="h-7 w-7 cursor-pointer border-0 bg-transparent p-0"
                                        />
                                      </label>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        }

                        const hijabOpts = getCustomNodeOptions(selectedCustomGlb.nodeNames, 'Hijab_');
                        const hairOnlyOpts = getCustomNodeOptions(selectedCustomGlb.nodeNames, 'Rambut_');
                        const headOpts = getCustomHeadOptions(selectedCustomGlb.nodeNames);
                        const topOpts = getCustomNodeOptions(selectedCustomGlb.nodeNames, 'Baju_');
                        const bottomOpts = getCustomNodeOptions(selectedCustomGlb.nodeNames, 'Celana_');
                        const matSet = new Set(selectedCustomGlb.materialNames.map((m) => m.toLowerCase()));
                        const hasHairMat = matSet.has('rambut');
                        const hasHijabMat = matSet.has('hijab');
                        const hasShirtMat = matSet.has('baju');
                        const hasPantsMat = matSet.has('celana');
                        const hasShoeMat = matSet.has('sepatu');
                        const pasangWarnaSlots = getAvailablePasangWarnaSlots(
                          selectedCustomGlb.materialNames,
                          selectedCustomGlb.nodeNames,
                          selectedCustomGlb.label,
                          selectedCustomGlb.fileName
                        );
                        const hasAny =
                          headOpts.length > 0 ||
                          topOpts.length > 0 ||
                          bottomOpts.length > 0 ||
                          hasHairMat ||
                          hasHijabMat ||
                          hasShirtMat ||
                          hasPantsMat ||
                          hasShoeMat ||
                          pasangWarnaSlots.length > 0;
                        if (!hasAny) return null;
                        const resolvedParts = resolveCustomPartsForGlb(selectedCustomGlb.nodeNames, cp);
                        const activeHead = resolvedParts.hair;
                        const activeTop = resolvedParts.top;
                        const activeBottom = resolvedParts.bottom;
                        const wearingHijab = resolvedParts.isHijab;
                        const hasOpenOutfitOptions =
                          topOpts.some(isCustomOpenOutfitNode) ||
                          bottomOpts.some(isCustomOpenOutfitNode);

                        const renderHexRow = (
                          label: string,
                          swatches: readonly string[],
                          currentHex: string,
                          onPick: (hex: string) => void
                        ) => (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[9.5px] font-semibold text-white/65">{label}</span>
                              <span className="font-mono text-[9px] text-white/45 uppercase">
                                {currentHex}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {swatches.map((hex) => {
                                const selected = currentHex.toLowerCase() === hex.toLowerCase();
                                return (
                                  <button
                                    key={hex}
                                    type="button"
                                    onClick={() => onPick(hex)}
                                    title={hex}
                                    className={`h-5 w-5 rounded-full border transition-transform ${
                                      selected
                                        ? 'scale-110 border-[#f2b705] ring-2 ring-[#f2b705]/45'
                                        : 'border-white/25 hover:scale-105'
                                    }`}
                                    style={{ backgroundColor: hex }}
                                  />
                                );
                              })}
                              <label
                                title={`Pilih warna ${label.toLowerCase()} bebas`}
                                className="flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 bg-[#1e2733] text-[9px] font-bold text-white/80"
                              >
                                <input
                                  type="color"
                                  value={currentHex}
                                  onChange={(e) => onPick(e.target.value)}
                                  className="h-7 w-7 cursor-pointer border-0 bg-transparent p-0"
                                />
                              </label>
                            </div>
                          </div>
                        );

                        return (
                          <div className="space-y-2 rounded-xl border border-[#f2b705]/30 bg-[#141b24] p-2.5">
                            <div className="flex items-center justify-between">
                              <span className="truncate text-[10.5px] font-bold text-[#fcd34d]">
                                Kustom {selectedCustomGlb.label || 'Model Upload'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const defaults = buildDefaultCustomParts(selectedCustomGlb);
                                  updateCustomParts({
                                    ...defaults,
                                    blangkonColor: null,
                                    surjanColor: null,
                                    sarungColor: null,
                                    janggutColor: null,
                                    tongkatColor: null,
                                  });
                                }}
                                className="rounded border border-white/15 bg-[#1e2733] px-1.5 py-0.5 text-[9px] font-semibold text-white/75 hover:bg-[#263140]"
                              >
                                Reset
                              </button>
                            </div>

                            {hijabOpts.length > 0 && (
                              <div className="space-y-1">
                                <span className="text-[9.5px] font-semibold text-white/65">Model hijab</span>
                                <div className="flex flex-wrap gap-1">
                                  {hijabOpts.map((node) => (
                                    <button
                                      key={node}
                                      type="button"
                                      onClick={() => updateCustomParts({ hair: node })}
                                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                        activeHead === node
                                          ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                          : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                      }`}
                                    >
                                      {formatCustomPartLabel(node)}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {hairOnlyOpts.length > 0 && (
                              <div className="space-y-1">
                                <span className="text-[9.5px] font-semibold text-white/65">Model rambut</span>
                                <div className="flex flex-wrap gap-1">
                                  {hairOnlyOpts.map((node) => (
                                    <button
                                      key={node}
                                      type="button"
                                      onClick={() => updateCustomParts({ hair: node })}
                                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                        activeHead === node
                                          ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                          : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                      }`}
                                    >
                                      {formatCustomPartLabel(node)}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {wearingHijab && hasOpenOutfitOptions && (
                              <p className="rounded-lg border border-white/10 bg-[#1a232e] px-2 py-1 text-[9px] text-white/65">
                                Saat memakai hijab, baju dan celana otomatis kembali ke model panjang.
                              </p>
                            )}

                            {hasHijabMat &&
                              (hijabOpts.length === 0 || isCustomHijabNode(activeHead)) &&
                              renderHexRow(
                                'Warna hijab',
                                CUSTOM_CHAR_HIJAB_SWATCHES,
                                cp.hijabColor || CUSTOM_CHAR_DEFAULTS.hijab,
                                (hijabColor) => updateCustomParts({ hijabColor })
                              )}

                            {hasHairMat &&
                              (!wearingHijab || hijabOpts.length === 0) &&
                              renderHexRow(
                                'Warna rambut',
                                CUSTOM_CHAR_HAIR_SWATCHES,
                                cp.hairColor || CUSTOM_CHAR_DEFAULTS.hair,
                                (hairColor) => updateCustomParts({ hairColor })
                              )}

                            {topOpts.length > 0 && (
                              <div className="space-y-1">
                                <span className="text-[9.5px] font-semibold text-white/65">Model baju</span>
                                <div className="flex flex-wrap gap-1">
                                  {topOpts.map((node) => {
                                    const blocked = wearingHijab && isCustomOpenOutfitNode(node);
                                    return (
                                      <button
                                        key={node}
                                        type="button"
                                        disabled={blocked}
                                        title={
                                          blocked
                                            ? 'Lepas hijab (pilih rambut) untuk memakai baju ini'
                                            : undefined
                                        }
                                        onClick={() => updateCustomParts({ top: node })}
                                        className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                          blocked
                                            ? 'cursor-not-allowed border-white/10 bg-[#161e27] text-white/30'
                                            : activeTop === node
                                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                              : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                        }`}
                                      >
                                        {formatCustomPartLabel(node)}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            {hasShirtMat &&
                              renderHexRow(
                                'Warna baju',
                                CUSTOM_CHAR_SHIRT_SWATCHES,
                                cp.shirtColor || CUSTOM_CHAR_DEFAULTS.shirt,
                                (shirtColor) => updateCustomParts({ shirtColor })
                              )}

                            {bottomOpts.length > 0 && (
                              <div className="space-y-1">
                                <span className="text-[9.5px] font-semibold text-white/65">Model celana</span>
                                <div className="flex flex-wrap gap-1">
                                  {bottomOpts.map((node) => {
                                    const blocked = wearingHijab && isCustomOpenOutfitNode(node);
                                    return (
                                      <button
                                        key={node}
                                        type="button"
                                        disabled={blocked}
                                        title={
                                          blocked
                                            ? 'Lepas hijab (pilih rambut) untuk memakai celana ini'
                                            : undefined
                                        }
                                        onClick={() => updateCustomParts({ bottom: node })}
                                        className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                          blocked
                                            ? 'cursor-not-allowed border-white/10 bg-[#161e27] text-white/30'
                                            : activeBottom === node
                                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                              : 'border-white/15 bg-[#1e2733] text-white/80 hover:bg-[#263140]'
                                        }`}
                                      >
                                        {formatCustomPartLabel(node)}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            {hasPantsMat &&
                              renderHexRow(
                                'Warna celana',
                                CUSTOM_CHAR_PANTS_SWATCHES,
                                cp.pantsColor || CUSTOM_CHAR_DEFAULTS.pants,
                                (pantsColor) => updateCustomParts({ pantsColor })
                              )}

                            {hasShoeMat &&
                              renderHexRow(
                                'Warna sepatu',
                                CUSTOM_CHAR_SHOE_SWATCHES,
                                cp.shoeColor || CUSTOM_CHAR_DEFAULTS.shoe,
                                (shoeColor) => updateCustomParts({ shoeColor })
                              )}

                            {pasangWarnaSlots.map(({ field, label, swatches }) => {
                              const activeHex = cp[field];
                              return (
                                <div key={field} className="space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[9.5px] font-semibold text-white/65">
                                      {label}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-[9px] text-white/45 uppercase">
                                        {activeHex ?? 'ASLI'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => updateCustomParts({ [field]: null })}
                                        className={`rounded border px-1.5 py-0.5 text-[8.5px] font-bold transition-colors ${
                                          !activeHex
                                            ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                            : 'border-white/15 bg-[#1e2733] text-white/75 hover:bg-[#263140]'
                                        }`}
                                      >
                                        Asli
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {swatches.map((hex) => {
                                      const selected = activeHex?.toLowerCase() === hex.toLowerCase();
                                      return (
                                        <button
                                          key={hex}
                                          type="button"
                                          onClick={() => updateCustomParts({ [field]: hex })}
                                          title={hex}
                                          className={`h-5 w-5 rounded-full border transition-transform ${
                                            selected
                                              ? 'scale-110 border-[#f2b705] ring-2 ring-[#f2b705]/45'
                                              : 'border-white/25 hover:scale-105'
                                          }`}
                                          style={{ backgroundColor: hex }}
                                        />
                                      );
                                    })}
                                    <label
                                      title={`Pilih ${label.toLowerCase()} bebas`}
                                      className="flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 bg-[#1e2733] text-[9px] font-bold text-white/80"
                                    >
                                      <input
                                        type="color"
                                        value={activeHex || swatches[0]}
                                        onChange={(e) => updateCustomParts({ [field]: e.target.value })}
                                        className="h-7 w-7 cursor-pointer border-0 bg-transparent p-0"
                                      />
                                    </label>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}

                      {/* Admin-only Custom .glb Character Management (Add New + Edit Selected) */}
                      {canManageCustomGlb && (
                        <div className="space-y-2">
                          <input
                            ref={glbAddInputRef}
                            type="file"
                            accept=".glb,model/gltf-binary"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              void handleAddCustomGlb(file);
                            }}
                          />
                          <input
                            ref={glbReplaceInputRef}
                            type="file"
                            accept=".glb,model/gltf-binary"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              void handleReplaceCustomGlb(file);
                            }}
                          />
                          <input
                            ref={glbNpcReplaceInputRef}
                            type="file"
                            accept=".glb,model/gltf-binary"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              void handleReplaceNpcGlb(npcReplaceTargetId, file);
                            }}
                          />

                          {/* Edit Currently Selected Custom Character */}
                          {selectedCustomGlb && (
                            <div className="space-y-1.5 rounded-xl border border-white/15 bg-[#141b24] p-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-[10px] font-bold text-white/85">
                                  Kelola: {selectedCustomGlb.label}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCustomGlb()}
                                  title="Hapus karakter terpilih"
                                  aria-label="Hapus karakter terpilih"
                                  className="flex h-6 shrink-0 items-center gap-1 rounded-md border border-rose-400/35 bg-rose-500/15 px-2 text-[9px] font-bold text-rose-200 hover:bg-rose-500/25"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={customGlbLabelDraft}
                                  onChange={(e) => setCustomGlbLabelDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void handleSaveCustomGlbLabel();
                                    }
                                  }}
                                  placeholder="Label (mis. Pemuda Kampung)"
                                  className="h-7 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleSaveCustomGlbLabel()}
                                  className="h-7 shrink-0 rounded-lg border border-[#f2b705]/45 bg-[#f2b705]/20 px-2.5 text-[9.5px] font-bold text-[#fcd34d] hover:bg-[#f2b705]/30"
                                >
                                  {customGlbSavedNote ? 'Tersimpan' : 'Simpan'}
                                </button>
                              </div>
                              <p className="truncate text-[9.5px] text-white/70">
                                <span className="font-semibold text-white/90">
                                  {selectedCustomGlb.fileName}
                                </span>{' '}
                                · {formatGlbSize(selectedCustomGlb.sizeBytes)} ·{' '}
                                {selectedCustomGlb.clipNames.length > 0
                                  ? `Animasi: ${selectedCustomGlb.clipNames.slice(0, 4).join(', ')}${selectedCustomGlb.clipNames.length > 4 ? '...' : ''}`
                                  : 'Statis (tanpa animasi)'}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={customGlbBusy !== null}
                                  onClick={() => glbReplaceInputRef.current?.click()}
                                  className="flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-[#1e2733] px-2 text-[9.5px] font-semibold text-white/90 hover:bg-[#263140] disabled:opacity-50"
                                >
                                  {customGlbBusy === 'replace' ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Upload className="h-3 w-3 text-[#fcd34d]" />
                                  )}
                                  <span>{customGlbBusy === 'replace' ? 'Mengganti...' : 'Ganti File'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleRotateCustomGlb()}
                                  className="flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[9.5px] font-semibold text-white/85 hover:bg-[#263140]"
                                >
                                  <RotateCw className="h-3 w-3 text-[#fcd34d]" />
                                  <span>Arah {selectedCustomGlb.rotDeg}°</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleHeightCustomGlb(1.65)}
                                  className={`h-7 rounded-lg border px-2 text-[9.5px] font-semibold transition-colors ${
                                    selectedCustomGlb.targetHeight >= 1.5
                                      ? 'border-[#f2b705] bg-[#f2b705]/20 text-[#fcd34d]'
                                      : 'border-white/15 bg-[#1e2733] text-white/75 hover:bg-[#263140]'
                                  }`}
                                >
                                  Dewasa 1,65 m
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleHeightCustomGlb(1.3)}
                                  className={`h-7 rounded-lg border px-2 text-[9.5px] font-semibold transition-colors ${
                                    selectedCustomGlb.targetHeight < 1.5
                                      ? 'border-[#f2b705] bg-[#f2b705]/20 text-[#fcd34d]'
                                      : 'border-white/15 bg-[#1e2733] text-white/75 hover:bg-[#263140]'
                                  }`}
                                >
                                  Anak 1,3 m
                                </button>
                                <select
                                  aria-label="Peran karakter"
                                  value={selectedCustomGlb.npcRole ?? 'player'}
                                  onChange={(e) =>
                                    void handleChangeCustomGlbRole(
                                      selectedCustomGlb,
                                      e.target.value as 'player' | CustomCharNpcRole
                                    )
                                  }
                                  className="h-7 rounded-lg border border-white/15 bg-[#1e2733] px-1.5 text-[9.5px] font-semibold text-white/90 focus:border-[#f2b705] focus:outline-none"
                                >
                                  <option value="player">Peran: Pemain</option>
                                  <option value="preman">Jadikan NPC Preman</option>
                                  <option value="maling">Jadikan NPC Maling</option>
                                </select>
                              </div>
                            </div>
                          )}

                          {/* Dedicated NPC-only Troublemaker Models (Preman & Maling) */}
                          {npcCustomGlbList.length > 0 && (
                            <div className="space-y-1.5 rounded-xl border border-rose-400/35 bg-rose-950/20 p-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold text-rose-200">
                                  NPC Khusus (Preman &amp; Maling)
                                </span>
                                <span className="text-[9px] text-rose-200/75">
                                  Tidak tampil untuk pemain
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                {npcCustomGlbList.map((item) => (
                                  <div
                                    key={item.id}
                                    className="space-y-1 rounded-lg border border-white/10 bg-[#141b24]/90 p-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex min-w-0 items-center gap-1.5">
                                        <span
                                          className={`shrink-0 rounded px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wide ${
                                            item.npcRole === 'preman'
                                              ? 'bg-orange-500/25 text-orange-200'
                                              : 'bg-rose-500/25 text-rose-200'
                                          }`}
                                        >
                                          NPC {item.npcRole === 'preman' ? 'Preman' : 'Maling'}
                                        </span>
                                        <span className="truncate text-[10px] font-bold text-white/90">
                                          {item.label}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteNpcGlb(item)}
                                        title={`Hapus NPC ${item.label}`}
                                        className="flex h-5 shrink-0 items-center gap-1 rounded border border-rose-400/35 bg-rose-500/15 px-1.5 text-[8.5px] font-bold text-rose-200 hover:bg-rose-500/25"
                                      >
                                        <Trash2 className="h-2.5 w-2.5" />
                                        <span>Hapus</span>
                                      </button>
                                    </div>
                                    <p className="truncate text-[9px] text-white/65">
                                      {item.fileName} · {formatGlbSize(item.sizeBytes)} ·{' '}
                                      {item.clipNames.length > 0
                                        ? `Animasi: ${item.clipNames.slice(0, 3).join(', ')}${item.clipNames.length > 3 ? '...' : ''}`
                                        : 'Statis'}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={customGlbBusy !== null}
                                        onClick={() => {
                                          setNpcReplaceTargetId(item.id);
                                          glbNpcReplaceInputRef.current?.click();
                                        }}
                                        className="flex h-6 items-center gap-1 rounded border border-white/15 bg-[#1e2733] px-1.5 text-[9px] font-semibold text-white/90 hover:bg-[#263140] disabled:opacity-50"
                                      >
                                        <Upload className="h-2.5 w-2.5 text-[#fcd34d]" />
                                        <span>
                                          {customGlbBusy === 'npc-replace' && npcReplaceTargetId === item.id
                                            ? 'Mengganti...'
                                            : 'Ganti File'}
                                        </span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleRotateNpcGlb(item)}
                                        className="flex h-6 items-center gap-1 rounded border border-white/15 bg-[#1e2733] px-1.5 text-[9px] font-semibold text-white/85 hover:bg-[#263140]"
                                      >
                                        <RotateCw className="h-2.5 w-2.5 text-[#fcd34d]" />
                                        <span>{item.rotDeg}°</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleHeightNpcGlb(item, 1.65)}
                                        className={`h-6 rounded border px-1.5 text-[9px] font-semibold ${
                                          item.targetHeight >= 1.5
                                            ? 'border-[#f2b705] bg-[#f2b705]/20 text-[#fcd34d]'
                                            : 'border-white/15 bg-[#1e2733] text-white/75'
                                        }`}
                                      >
                                        1,65 m
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleHeightNpcGlb(item, 1.3)}
                                        className={`h-6 rounded border px-1.5 text-[9px] font-semibold ${
                                          item.targetHeight < 1.5
                                            ? 'border-[#f2b705] bg-[#f2b705]/20 text-[#fcd34d]'
                                            : 'border-white/15 bg-[#1e2733] text-white/75'
                                        }`}
                                      >
                                        1,3 m
                                      </button>
                                      <select
                                        aria-label={`Ubah peran ${item.label}`}
                                        value={item.npcRole ?? 'preman'}
                                        onChange={(e) =>
                                          void handleChangeCustomGlbRole(
                                            item,
                                            e.target.value as 'player' | CustomCharNpcRole
                                          )
                                        }
                                        className="h-6 rounded border border-white/15 bg-[#1e2733] px-1 text-[9px] font-semibold text-white/90 focus:border-[#f2b705] focus:outline-none"
                                      >
                                        <option value="preman">NPC Preman</option>
                                        <option value="maling">NPC Maling</option>
                                        <option value="player">Jadikan Pemain</option>
                                      </select>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Add Brand-New Custom Character (always visible to Admin) */}
                          <div className="space-y-1.5 rounded-xl border border-dashed border-[#f2b705]/40 bg-[#141b24] p-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                maxLength={40}
                                value={newGlbLabelDraft}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setNewGlbLabelDraft(val);
                                  const inferred = inferNpcRoleFromText(val);
                                  if (inferred) setNewGlbNpcRole(inferred);
                                }}
                                placeholder="Label baru (mis. Preman / Maling / Pemudi)"
                                className="h-8 min-w-[140px] flex-1 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
                              />
                              <select
                                aria-label="Peran model baru"
                                value={newGlbNpcRole}
                                onChange={(e) =>
                                  setNewGlbNpcRole(e.target.value as 'player' | CustomCharNpcRole)
                                }
                                className="h-8 shrink-0 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] font-semibold text-white/90 focus:border-[#f2b705] focus:outline-none"
                              >
                                <option value="player">Pemain</option>
                                <option value="preman">NPC Preman</option>
                                <option value="maling">NPC Maling</option>
                              </select>
                              <button
                                type="button"
                                disabled={customGlbBusy !== null}
                                onClick={() => glbAddInputRef.current?.click()}
                                className="flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#f2b705]/50 bg-[#f2b705]/18 px-2.5 text-[10px] font-bold text-[#fcd34d] transition-colors hover:bg-[#f2b705]/28 disabled:opacity-50"
                              >
                                {customGlbBusy === 'add' ? (
                                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                                ) : (
                                  <Plus className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span>{customGlbBusy === 'add' ? 'Mengunggah...' : 'Tambah .glb'}</span>
                              </button>
                            </div>
                            <p className="text-[9.5px] leading-snug text-white/50">
                              Khusus Admin ({customGlbList.length}/20): pilih peran <strong className="text-white/75">NPC Preman</strong> atau <strong className="text-white/75">NPC Maling</strong> agar otomatis menggantikan NPC di game dan tidak bisa dipilih pemain.
                            </p>
                          </div>

                          {npcRoleNotice && (
                            <p className="rounded-lg border border-emerald-400/35 bg-emerald-500/12 px-2 py-1 text-[9.5px] font-medium text-emerald-200">
                              {npcRoleNotice}
                            </p>
                          )}

                          {customGlbError && (
                            <p className="rounded-lg border border-rose-400/35 bg-rose-500/12 px-2 py-1 text-[9.5px] font-medium text-rose-200">
                              {customGlbError}
                            </p>
                          )}
                        </div>
                      )}

                      {avatarLoadState?.status === 'loading' && (
                        <div className="flex items-center gap-2 rounded-lg border border-[#f2b705]/35 bg-[#f2b705]/12 px-2.5 py-1.5 text-[10px] font-semibold text-[#fcd34d]">
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                          <span>Sek loading, woles...</span>
                        </div>
                      )}

                      {avatarLoadState?.status === 'error' && !isCustomAvatar && (
                        <p className="rounded-lg border border-rose-400/35 bg-rose-500/12 px-2.5 py-1.5 text-[10px] font-medium text-rose-200">
                          File .glb gagal dimuat atau belum diunggah admin. Sementara memakai avatar standar.
                        </p>
                      )}
                    </div>
                  )}

                  {isCustomAvatar && activeCharTab === 'dasar' && (
                    <>
                      <ColorSwatchRow
                        label="Warna kulit"
                        options={SKIN_TONE_OPTIONS}
                        value={appearance.skin}
                        onChange={(skin) => onAppearanceChange({ ...appearance, skin })}
                      />
                      <div>
                        <span className="text-[10px] font-semibold text-white/65">
                          Gaya atasan cepat
                        </span>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {topOptions.map((opt) => {
                            const active = appearance.topStyle === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  onAppearanceChange({ ...appearance, topStyle: opt.id })
                                }
                                className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                  active
                                    ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                    : 'border-white/15 bg-[#1e2733] text-white/80 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}

                  {isCustomAvatar && activeCharTab === 'baju' && (
                    <>
                      <div>
                        <span className="text-[10px] font-semibold text-white/65">Model atasan</span>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {topOptions.map((opt) => {
                            const active = appearance.topStyle === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  onAppearanceChange({ ...appearance, topStyle: opt.id })
                                }
                                className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                  active
                                    ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                    : 'border-white/15 bg-[#1e2733] text-white/80 hover:text-white'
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
                        onChange={(shirtColor) =>
                          onAppearanceChange({ ...appearance, shirtColor })
                        }
                      />
                      {appearance.topStyle !== 'daster' && (
                        <>
                          <div>
                            <span className="text-[10px] font-semibold text-white/65">
                              Model bawahan
                            </span>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {BOTTOM_STYLE_OPTIONS.map((opt) => {
                                const active = appearance.bottomStyle === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() =>
                                      onAppearanceChange({ ...appearance, bottomStyle: opt.id })
                                    }
                                    className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                      active
                                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                        : 'border-white/15 bg-[#1e2733] text-white/80 hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <ColorSwatchRow
                            label="Warna bawahan"
                            options={BOTTOM_COLOR_OPTIONS}
                            value={appearance.bottomColor}
                            onChange={(bottomColor) =>
                              onAppearanceChange({ ...appearance, bottomColor })
                            }
                          />
                        </>
                      )}
                    </>
                  )}

                  {isCustomAvatar && activeCharTab === 'rambut' && (
                    <>
                      {isFemale && (
                        <>
                          <div>
                            <span className="text-[10px] font-semibold text-white/65">
                              Model hijab
                            </span>
                            <div className="mt-1 flex flex-wrap gap-1.5">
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
                                        ...(opt.id !== 'none'
                                          ? {
                                              accessories: appearance.accessories.filter(
                                                (a) =>
                                                  a !== 'peci' &&
                                                  a !== 'topi_depan' &&
                                                  a !== 'topi_balik'
                                              ),
                                            }
                                          : {}),
                                      })
                                    }
                                    className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                      active
                                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                        : 'border-white/15 bg-[#1e2733] text-white/80 hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          {wearHijab && (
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

                      {!wearHijab && (
                        <>
                          <div>
                            <span className="text-[10px] font-semibold text-white/65">
                              Model rambut
                            </span>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {HAIR_STYLE_OPTIONS.map((opt) => {
                                const active = appearance.hairStyle === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() =>
                                      onAppearanceChange({ ...appearance, hairStyle: opt.id })
                                    }
                                    className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                                      active
                                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                        : 'border-white/15 bg-[#1e2733] text-white/80 hover:text-white'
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
                            onChange={(hairColor) =>
                              onAppearanceChange({ ...appearance, hairColor })
                            }
                          />
                        </>
                      )}
                    </>
                  )}

                  {isCustomAvatar && activeCharTab === 'aksesori' && (
                    <>
                      <div>
                        <span className="text-[10px] font-semibold text-white/65">
                          Pilih aksesori
                        </span>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {accOptions.map((opt) => {
                            const active = appearance.accessories.includes(opt.id);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => toggleAccessory(opt.id)}
                                className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition-colors ${
                                  active
                                    ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                    : 'border-white/15 bg-[#1e2733] text-white/80 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {wearHijab && (
                        <p className="text-[10px] leading-snug text-white/55">
                          Memilih peci atau topi akan otomatis melepas hijab agar tidak bertumpuk.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
}
