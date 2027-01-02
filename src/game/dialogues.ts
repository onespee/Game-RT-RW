import {
  AnyNpcId,
  DayPhase,
  DialogueChoice,
  DialogueNode,
  DialogueSession,
  FacilityLevels,
  HijabStyleId,
  JulidNpcId,
  JulidTier,
  PhoneMessage,
  RoleId,
  WorldFacilities,
  getJulidTier,
  getJulidTierLabel,
} from './types';
import type { PlayerPersonaKind } from './customCharacterStore';
import {
  MalanganArc,
  buildBuLolohArcs,
  buildBuNoraArcs,
  buildMakSumArcs,
  buildMbaSriBanterNodes,
  buildMbakTikaArcs,
  buildPakHasanArcs,
  buildPakJaiArcs,
  buildPakRtBanterNodes,
  buildSamNdutArcs,
  buildSamRakaArcs,
  formatPlayerAddress,
  getGreeting,
  pickNextArc,
} from './malanganDialogues';

export interface NpcProfile {
  id: AnyNpcId;
  name: string;
  title: string;
  x: number;
  z: number;
  rotY: number;
  accentColor: string;
  skin: number;
  shirt: number;
  lower: number;
  hair: number;
  isFemale: boolean;
  hasPeci?: boolean;
  hasMustache?: boolean;
  hasHijab?: boolean;
  hijabStyle?: HijabStyleId;
  hijabColor?: number;
  hasBroom?: boolean;
  hasApron?: boolean;
}

export const NPC_PROFILES: NpcProfile[] = [
  {
    id: 'bu_loloh',
    name: 'Bu Loloh',
    title: 'Ketua Majelis Gosip Teras',
    x: 6.8,
    z: -1.8,
    rotY: -0.7,
    accentColor: '#D94E4E',
    skin: 0xdfb18a,
    shirt: 0x8f3a5b,
    lower: 0x4a2c38,
    hair: 0x241d1c,
    isFemale: true,
    hasBroom: true,
  },
  {
    id: 'bu_nora',
    name: 'Bu Nora',
    title: 'Pengamat Gaya & Belanjaan',
    x: -7.5,
    z: 10.6,
    rotY: 1.1,
    accentColor: '#C97C16',
    skin: 0xe3b896,
    shirt: 0x2a7b88,
    lower: 0x28434a,
    hair: 0x2a201e,
    isFemale: true,
    hasHijab: true,
  },
  {
    id: 'pak_jai',
    name: "Pak Ja'i",
    title: 'Komentator Poskamling',
    x: 12.2,
    z: -8.6,
    rotY: -0.9,
    accentColor: '#5B7A43',
    skin: 0xcf9b70,
    shirt: 0xe3e7eb,
    lower: 0x3b4d34,
    hair: 0x48484c,
    isFemale: false,
    hasPeci: true,
    hasMustache: true,
  },
  {
    id: 'pak_hasan',
    name: 'Pak Hasan',
    title: 'Ahli Segala Bidang RT 01',
    x: 2.2,
    z: -12.6,
    rotY: 0.4,
    accentColor: '#4A6FA5',
    skin: 0xd4a373,
    shirt: 0x5c7c99,
    lower: 0x333942,
    hair: 0x3a3a40,
    isFemale: false,
    hasMustache: true,
  },
  {
    id: 'mba_sri',
    name: 'Mba Sri',
    title: 'Pemilik Warung Kopi & LPG',
    x: -13.2,
    z: 11.4,
    rotY: Math.PI / 2,
    accentColor: '#2E9E6B',
    skin: 0xe0b58e,
    shirt: 0x2e7d5f,
    lower: 0x3c434d,
    hair: 0x221d1c,
    isFemale: true,
    hasApron: true,
  },
  {
    id: 'cak_madura',
    name: 'Cak Mat',
    title: 'Penjaga Warung Madura 24 Jam',
    x: -2.0,
    z: 18.0,
    rotY: 0,
    accentColor: '#E11D48',
    skin: 0xc99364,
    shirt: 0xdc2626,
    lower: 0x1e293b,
    hair: 0x1c1917,
    isFemale: false,
    hasPeci: true,
    hasMustache: true,
  },
  {
    id: 'pak_rt',
    name: 'Pak RT 01',
    title: 'Ketua RT & Pemberi Tugas',
    x: 3.0,
    z: 2.2,
    rotY: -0.65,
    accentColor: '#F2B705',
    skin: 0xd5a276,
    shirt: 0x6c4ab6,
    lower: 0x2b2d42,
    hair: 0x3b3b42,
    isFemale: false,
    hasPeci: true,
    hasMustache: true,
  },
  {
    id: 'sam_ndut',
    name: 'Sam Ndut',
    title: 'Juragan Bakso & Pentol Malang',
    x: -10.2,
    z: 13.8,
    rotY: 0.7,
    accentColor: '#EF4444',
    skin: 0xd9a679,
    shirt: 0xb91c1c,
    lower: 0x26292f,
    hair: 0x1e1a18,
    isFemale: false,
    hasPeci: true,
    hasMustache: true,
    hasApron: true,
  },
  {
    id: 'mbak_tika',
    name: 'Mbak Tika',
    title: 'Mahasiswi Kost & Anak Senja',
    x: -4.2,
    z: 3.4,
    rotY: 0.9,
    accentColor: '#F472B6',
    skin: 0xe6be9e,
    shirt: 0xd98a9f,
    lower: 0x3b4252,
    hair: 0x261d1a,
    isFemale: true,
    hasHijab: true,
    hijabStyle: 'pashmina',
    hijabColor: 0xf4d6dc,
  },
  {
    id: 'sam_raka',
    name: 'Sam Raka',
    title: 'Mekanik Bengkel & Modif Motor',
    x: 10.6,
    z: 6.4,
    rotY: -1.8,
    accentColor: '#0EA5E9',
    skin: 0xd4a173,
    shirt: 0x0f766e,
    lower: 0x1f2937,
    hair: 0x1c1c1e,
    isFemale: false,
  },
  {
    id: 'mak_sum',
    name: 'Mak Sum',
    title: 'Sesepuh Jamu & Herbal Kampung',
    x: -5.4,
    z: -9.8,
    rotY: 0.35,
    accentColor: '#A16207',
    skin: 0xd2a078,
    shirt: 0x7c4a2d,
    lower: 0x3f2e22,
    hair: 0x4b4642,
    isFemale: true,
    hasHijab: true,
    hijabStyle: 'syari',
    hijabColor: 0x9a6b4c,
    hasApron: true,
  },
];

export const NPC_MAP: Record<AnyNpcId, NpcProfile> = Object.fromEntries(
  NPC_PROFILES.map((n) => [n.id, n])
) as Record<AnyNpcId, NpcProfile>;

interface ContextArgs {
  playerName: string;
  role: RoleId;
  personaKind?: PlayerPersonaKind | null;
  phase: DayPhase;
  gotDone: boolean;
  ghibah: number;
  dompet: number;
  world?: WorldFacilities;
  facilityLevels?: FacilityLevels;
}

const EMPTY_WORLD: WorldFacilities = {
  roadCount: 0,
  buildingCount: 0,
  hasHouse: false,
  hasPlayerHome: false,
  hasWarung: false,
  hasPoskamling: false,
  hasMusala: false,
  hasBalaiRt: false,
  hasGapura: false,
  hasMinimarket: false,
  hasBillboard: false,
  hasRuko: false,
};

function makeSession(
  npc: NpcProfile,
  nodes: Record<string, DialogueNode>,
  ghibah: number,
  startNodeId = 'root',
  topicTitle?: string
): DialogueSession {
  const root = nodes[startNodeId];
  const tier = getJulidTier(ghibah);
  return {
    npcId: npc.id,
    npcName: npc.name,
    npcRole: npc.title,
    accentColor: npc.accentColor,
    openingLine: root.npcLine,
    choices: root.choices,
    nodes,
    currentNodeId: startNodeId,
    history: [{ speaker: 'npc', text: root.npcLine }],
    finished: false,
    totalDelta: {},
    julidTier: tier,
    julidTierLabel: getJulidTierLabel(ghibah),
    ...(topicTitle ? { topicTitle } : {}),
  };
}

function mergeArcNodes(
  baseNodes: Record<string, DialogueNode>,
  arcs: MalanganArc[]
): Record<string, DialogueNode> {
  const merged: Record<string, DialogueNode> = { ...baseNodes };
  for (const arc of arcs) {
    Object.assign(merged, arc.nodes);
  }
  return merged;
}

function makeCounterJulidChoice(npcName: string, tier: JulidTier): DialogueChoice | null {
  if (tier !== 'julid') return null;
  return {
    id: `klarifikasi_${npcName.toLowerCase().replace(/\W+/g, '_')}`,
    tone: 'Sopan',
    label: 'Klarifikasi tenang biar gosip mereda',
    playerLine: `Begini ${npcName}, jangan langsung percaya gosip grup WA ya. Yuk fokus bangun kampung biar guyub.`,
    responseLine: `Eh... iya juga sih. Maaf ya tadi kebawa panas omongan warga. Mulai sekarang kita saling dukung aja deh.`,
    npcMoodAfter: 'senang',
    delta: { guyub: 12, ghibah: -14 },
  };
}

function getNextBuildSuggestion(w: WorldFacilities): string {
  if (w.roadCount === 0 && w.buildingCount === 0) {
    return 'Mulai gambar Gang Masjid atau Gang 18 dulu lewat Peta, biar kampung nggak kosong terus.';
  }
  if (!w.hasPoskamling) return 'Bangun Poskamling RT dulu biar warga punya tempat kumpul & ronda malam.';
  if (!w.hasWarung) return 'Bangun Warung warga dulu biar bisa beli gas LPG, kecap manis, sama ngopi.';
  if (!w.hasMusala) return 'Bangun Masjid/Musala di sisi Gang Masjid biar kegiatan warga makin adem.';
  if (!w.hasGapura) return 'Pasang Gapura merah-putih di pintu gang biar Dinoyo RT 1 makin gagah.';
  if (!w.hasMinimarket) return 'Keren nih kampungnya, kalau mau makin modern bisa tambah Indomaret juga.';
  return 'Kampung kita sudah lengkap banget! Tinggal dijaga guyub & kebersihannya bareng.';
}

export function buildDialogueForNpc(npcId: AnyNpcId, ctx: ContextArgs): DialogueSession {
  const npc = NPC_MAP[npcId];
  const rawName = ctx.playerName.trim();
  const personaKind = ctx.personaKind ?? null;
  const pAddr = formatPlayerAddress(ctx.role, rawName, personaKind);
  const sapaan = getGreeting(ctx.role, personaKind);
  const isElderPersona = personaKind === 'nenek' || personaKind === 'kakek';
  const isChildPersona = personaKind === 'anak' || personaKind === 'laki';
  const tier = getJulidTier(ctx.ghibah);
  const w = ctx.world ?? EMPTY_WORLD;
  const isEmpty = w.roadCount === 0 && w.buildingCount === 0;
  const nextSuggestion = getNextBuildSuggestion(w);
  const counterChoice = makeCounterJulidChoice(npc.name, tier);

  if (npcId === 'pak_rt') {
    const nextBuildTarget:
      | { target: 'road' | 'poskamling' | 'warung' | 'musala' | 'rumah_pemain' | 'gapura' | 'minimarket'; label: string; reward: string }
      | null =
      w.roadCount === 0
        ? { target: 'road', label: 'Jalan Gang', reward: 'Rp 10rb' }
        : !w.hasPoskamling
          ? { target: 'poskamling', label: 'Poskamling RT', reward: 'Rp 25rb' }
          : !w.hasWarung
            ? { target: 'warung', label: 'Warung Warga', reward: 'Rp 25rb' }
            : !w.hasMusala
              ? { target: 'musala', label: 'Masjid / Musala', reward: 'Rp 40rb' }
              : !w.hasPlayerHome
                ? { target: 'rumah_pemain', label: 'Rumah Anda', reward: 'Rp 20rb' }
                : !w.hasGapura
                  ? { target: 'gapura', label: 'Gapura Merah-Putih', reward: 'Rp 30rb' }
                  : !w.hasMinimarket
                    ? { target: 'minimarket', label: 'Indomaret', reward: 'Rp 75rb' }
                    : null;

    const opening =
      tier === 'julid'
        ? `Assalamualaikum ${pAddr}! Kebetulan ketemu — grup WA kita lagi agak panas gosipnya nih. Yuk kita rapikan kampung biar warga kembali guyub!`
        : isEmpty
          ? `Assalamualaikum ${pAddr}! Selamat datang di Dinoyo RT 1 / RW 5. Saya Pak RT — semua tugas pembangunan & ronda saya atur dari sini. Kita mulai dari mana dulu?`
          : `Assalamualaikum ${pAddr}! Gimana perkembangan kampung kita hari ini? Butuh tugas pembangunan baru atau cek jadwal ronda?`;

    const rtArcs = buildPakRtBanterNodes({
      playerName: rawName,
      role: ctx.role,
      personaKind,
      world: w,
    });
    const pickedRtArc = rtArcs[0];
    const rtRootChoices: DialogueChoice[] = [
          {
            id: 'rt_banter',
            tone: 'Canda',
            label: 'Curhat santai & obrolan kocak Pak RT',
            playerLine: 'Pak RT lagi santai gak? Mau denger cerita lucu grup WA nih!',
            responseLine: `Wah pas banget! Duduk sik ${sapaan}, tak ceritain.`,
            npcMoodAfter: 'senang',
            delta: { guyub: 4, ghibah: -3 },
            nextNodeId: pickedRtArc.startNodeId,
          },
          {
            id: 'rt_tugas_bangun',
            tone: 'Tanya',
            label: 'Minta tugas pembangunan berikutnya',
            playerLine: 'Pak RT, sekarang kita perlu bangun apa dulu?',
            responseLine: nextSuggestion,
            npcMoodAfter: 'senang',
            delta: { guyub: 4 },
            nextNodeId: 'bangun_branch',
          },
          {
            id: 'rt_ronda',
            tone: 'Tanya',
            label: 'Cek jadwal ronda malam & keamanan',
            playerLine: 'Jadwal ronda malam ini gimana, Pak RT?',
            responseLine: w.hasPoskamling
              ? ctx.phase === 'malam'
                ? 'Sekarang waktunya ronda! Langsung ke Poskamling dan pukul kentongan 3x sebagai tanda aman.'
                : 'Ronda malam dimulai jam 17:00 ke atas di Poskamling. Nanti Pak Ja’i siap nemenin ngopi di sana.'
              : 'Ronda belum bisa jalan karena Poskamling RT belum berdiri! Tolong bangun Poskamling dulu ya.',
            npcMoodAfter: 'senang',
            delta: { guyub: 3 },
            nextNodeId: 'ronda_branch',
          },
          {
            id: 'rt_fasilitas',
            tone: 'Tanya',
            label: 'Status level fasilitas umum & Kas RT',
            playerLine: 'Pak RT, level fasilitas umum kampung kita sekarang sampai mana?',
            responseLine: (() => {
              const fl = ctx.facilityLevels ?? {
                musala: 1,
                poskamling: 1,
                jalan: 1,
                penerangan: 1,
                gapura: 1,
              };
              return `Status RT 01 sekarang: Masjid Lv ${fl.musala}, Balai RT Lv ${fl.poskamling}, Jalan Lv ${fl.jalan}, Penerangan Lv ${fl.penerangan}, Gapura Lv ${fl.gapura}. Warga bisa urunan ke Kas RT & langsung upgrade lewat tab Tugas di HP!`;
            })(),
            npcMoodAfter: 'senang',
            delta: { guyub: 4 },
          },
          {
            id: 'rt_kas',
            tone: 'Sopan',
            label: 'Tanya soal Kas RT & iuran 10% bulanan',
            playerLine: 'Iuran kas RT 10% setiap bulan dipakainya untuk apa, Pak?',
            responseLine:
              'Setiap akhir bulan (hari ke-30), 10% uang saku warga otomatis masuk Kas RT 01 untuk upgrade Masjid, Balai RT, jalan, lampu, & gapura. Warga juga bisa urunan langsung lewat tab Tugas di HP.',
            npcMoodAfter: 'senang',
            delta: { guyub: 5, ghibah: -4 },
          },
          ...(tier !== 'ramah'
            ? [
                {
                  id: 'rt_redam',
                  tone: 'Sopan' as const,
                  label: 'Minta Pak RT redam gosip grup WA',
                  playerLine: 'Pak RT, omongan di grup WA lagi agak panas nih. Bisa dibantu tenangkan?',
                  responseLine:
                    'Siap! Nanti saya kirim imbauan resmi di Grup WA RT 01 biar warga berhenti nyinyir dan fokus guyub lagi.',
                  npcMoodAfter: 'senang' as const,
                  delta: { guyub: 10, ghibah: -12 },
                },
              ]
            : []),
    ];
    const baseNodes: Record<string, DialogueNode> = {
      root: {
        id: 'root',
        npcLine: opening,
        choices: rtRootChoices,
      },
      hub: {
        id: 'hub',
        npcLine: `Oyi ${sapaan}! Masih ada urusan atau mau lanjut ngobrol sama Pak RT?`,
        choices: rtRootChoices,
      },
      bangun_branch: {
        id: 'bangun_branch',
        npcLine: nextBuildTarget
          ? `Prioritas terdekat dari RT: ${nextBuildTarget.label}. Upah uang sakunya +${nextBuildTarget.reward}! Mau langsung buka Peta dan taruh posisinya?`
          : 'Semua fasilitas inti kampung sudah lengkap! Kamu bebas tambah Rumah Warga, Ruko, atau Billboard sesuai kreativitas.',
        choices: [
          ...(nextBuildTarget
            ? [
                {
                  id: 'rt_open_build',
                  tone: 'Sopan' as const,
                  label: `Siap bangun ${nextBuildTarget.label} (+${nextBuildTarget.reward})`,
                  playerLine: `Siap Pak RT, saya langsung buka Peta untuk bangun ${nextBuildTarget.label}!`,
                  responseLine: 'Mantap! Taruh di posisi yang pas dekat jalan asli ya.',
                  npcMoodAfter: 'senang' as const,
                  delta: { guyub: 5 },
                  openBuildTarget: nextBuildTarget.target,
                },
              ]
            : [
                {
                  id: 'rt_open_house',
                  tone: 'Sopan' as const,
                  label: 'Bangun Rumah Warga tambahan (+Rp 15rb)',
                  playerLine: 'Saya bantu tambah rumah warga aja biar makin ramai!',
                  responseLine: 'Bagus! Langsung pilih kavling kosong di Peta ya.',
                  npcMoodAfter: 'senang' as const,
                  delta: { guyub: 4 },
                  openBuildTarget: 'house' as const,
                },
              ]),
          {
            id: 'rt_later',
            tone: 'Pamit',
            label: 'Nanti dulu Pak, saya cek kampung',
            playerLine: 'Siap Pak RT, nanti saya kerjakan habis keliling.',
            responseLine: 'Oke, terima kasih sudah peduli sama Dinoyo RT 1 / RW 5!',
            npcMoodAfter: 'senang',
            delta: { guyub: 1 },
          },
        ],
      },
      ronda_branch: {
        id: 'ronda_branch',
        npcLine: w.hasPoskamling
          ? 'Kalau kamu sempat patroli malam ini, hadiah kas RT & guyub lumayan besar lho!'
          : 'Begitu Poskamling berdiri, jadwal ronda malam & kentongan otomatis aktif untuk semua warga.',
        choices: [
          ...(w.hasPoskamling
            ? [
                {
                  id: 'rt_ok_ronda',
                  tone: 'Sopan' as const,
                  label: 'Siap laksanakan ronda malam!',
                  playerLine: 'Aman Pak RT, nanti saya ikut jaga.',
                  responseLine: 'Jos! Warga teladan memang selalu siap jaga kampung.',
                  npcMoodAfter: 'senang' as const,
                  delta: { guyub: 6, ghibah: -3 },
                },
              ]
            : [
                {
                  id: 'rt_build_pos',
                  tone: 'Sopan' as const,
                  label: 'Bangun Poskamling RT sekarang (+Rp 25rb)',
                  playerLine: 'Siap Pak, saya buka Peta untuk bangun Poskamling dulu!',
                  responseLine: 'Mantap! Taruh di dekat pertigaan gang ya.',
                  npcMoodAfter: 'senang' as const,
                  delta: { guyub: 6 },
                  openBuildTarget: 'poskamling' as const,
                },
              ]),
          {
            id: 'rt_pamit_ronda',
            tone: 'Pamit',
            label: 'Sip infonya Pak RT',
            playerLine: 'Terima kasih arahannya Pak RT!',
            responseLine: 'Sama-sama, sehat selalu ya!',
            npcMoodAfter: 'senang',
            delta: { guyub: 1 },
          },
        ],
      },
    };
    return makeSession(
      npc,
      mergeArcNodes(baseNodes, rtArcs),
      ctx.ghibah,
      'root',
      'Balai & Tugas Kampung'
    );
  }

  if (npcId === 'mba_sri') {
    const opening = isEmpty
      ? tier === 'julid'
        ? `Waduh ${pAddr}, gosipnya lahan kita masih kosong melompong nih. Saya sampai jualan kopi pakai termos doang di tengah lapangan!`
        : tier === 'nyinyir'
          ? `Eh ${pAddr}, kopinya masih di termos ya soalnya warungnya belum dibangun-bangun nih hehe.`
          : `Halo ${pAddr}! Lahan RT kita masih kosong nih, sementara saya bawa termos kopi dulu. Yuk bangun warung bareng!`
      : !w.hasWarung
        ? tier === 'julid'
          ? `Itu lho ${pAddr}, di grup WA katanya mau bangun warung buat LPG sama kecap, tapi sampai sekarang belum berdiri juga!`
          : `Belum ada warung nih ${pAddr}, makanya stok gas LPG & kecap manis belum bisa saya pajang. Dibangun dulu yuk!`
        : tier === 'julid'
          ? `Sini ${pAddr}, duduk bentar. Tadi nama kamu rame banget lho disebut di warung gara-gara gosip grup WA!`
          : tier === 'nyinyir'
            ? `Monggo ${pAddr}! Tumben mampir, tadi Bu Loloh sempat nyebut-nyebut nama kamu lho.`
            : ctx.phase === 'malam'
              ? `Malem-malem masih muter gang aja ${pAddr}? Kopi item sama gorengan hangat masih ada nih!`
              : `Monggo ${pAddr}! Mau ngopi, beli gorengan, atau denger kabar terbaru sekitar gang kita?`;

    const rootChoices: DialogueChoice[] = w.hasWarung
      ? [
          {
            id: 'menu',
            tone: 'Jajan',
            label: 'Lihat menu warung & kopi',
            playerLine: 'Ada apa aja yang masih hangat, Mba Sri?',
            responseLine: 'Komplit! Kopi item, es teh manis, sama tahu isi baru diangkat. Pilih aja!',
            npcMoodAfter: 'senang',
            delta: { guyub: 2 },
            nextNodeId: 'menu_branch',
          },
          {
            id: 'kabar',
            tone: 'Tanya',
            label: 'Tanya gosip & kabar warga RT',
            playerLine: 'Ada kabar seru apa hari ini di kampung, Mba?',
            responseLine: w.hasMinimarket
              ? 'Warga lagi heboh bahas Indomaret baru kita! Katanya jadi makin gampang belanja sore.'
              : w.hasBillboard
                ? 'Tuh semua pada ngeliatin billboard baru di pinggir jalan!'
                : `Ssst, sini agak dekat... ${nextSuggestion}`,
            npcMoodAfter: 'kaget',
            delta: { guyub: 3 },
            nextNodeId: 'gosip_branch',
          },
          {
            id: 'traktir_rt',
            tone: 'Sopan',
            label: 'Titip iuran kopi ronda (Rp 10.000)',
            playerLine: 'Ini titip buat kopi ronda poskamling ya Mba.',
            cost: 10000,
            responseLine: w.hasPoskamling
              ? 'Wah baik banget! Nanti saya bilangin Pak Ja’i biar namamu harum di poskamling.'
              : 'Makasih banyak! Begitu Poskamling berdiri langsung saya antar kopinya!',
            npcMoodAfter: 'senang',
            delta: { dompet: -10000, kasRT01: 10000, guyub: 10, ghibah: -8 },
            nextNodeId: 'closing_happy',
          },
        ]
      : [
          {
            id: 'rencana_warung',
            tone: 'Tanya',
            label: 'Tanya lokasi pas buat Warung',
            playerLine: 'Bagusnya Warung Mba Sri dibangun di sisi mana ya?',
            responseLine: 'Dekat Gang 18 atau depan pertigaan gang paling ramai! Kalau sudah jadi, warga langsung bisa beli gas LPG & kecap di sini.',
            npcMoodAfter: 'senang',
            delta: { guyub: 5, ghibah: -4 },
            nextNodeId: 'gosip_branch',
          },
          {
            id: 'kabar_kosong',
            tone: 'Sopan',
            label: 'Dengar saran pembangunan kampung',
            playerLine: 'Menurut Mba Sri kita butuh bangun apa lagi nih?',
            responseLine: nextSuggestion,
            npcMoodAfter: 'senang',
            delta: { guyub: 4, ghibah: -3 },
            nextNodeId: 'gosip_branch',
          },
        ];

    const sriArcs = buildMbaSriBanterNodes({
      playerName: rawName,
      role: ctx.role,
      personaKind,
      world: w,
    });
    const pickedSriArc = pickNextArc('mba_sri', sriArcs);
    rootChoices.push({
      id: 'sri_ngobrol_lucu',
      tone: 'Canda',
      label: `Ngobrol kocak: ${pickedSriArc.title}`,
      playerLine: 'Sambil nunggu, cerita lucu warung dong Mbak Sri!',
      responseLine: `Siap ${sapaan}! Duduk sik, tak ceritain sing paling kocak!`,
      npcMoodAfter: 'senang',
      delta: { guyub: 4, ghibah: -3 },
      nextNodeId: pickedSriArc.startNodeId,
    });
    if (counterChoice) rootChoices.unshift(counterChoice);

    const nodes: Record<string, DialogueNode> = {
      root: {
        id: 'root',
        npcLine: opening,
        choices: rootChoices,
      },
      hub: {
        id: 'hub',
        npcLine: `Oyi ${sapaan}! Masih betah nang warung? Mau pesen atau denger cerita liyane?`,
        choices: [
          ...rootChoices.filter((c) => c.id !== 'sri_ngobrol_lucu'),
          ...sriArcs.map((arc) => ({
            id: `sri_arc_${arc.id}`,
            tone: 'Canda' as const,
            label: arc.title,
            playerLine: `Ceritain "${arc.title}" dong Mbak!`,
            responseLine: `Wkwk oyi ${sapaan}, siap tak ceritain!`,
            npcMoodAfter: 'senang' as const,
            delta: { guyub: 2 },
            nextNodeId: arc.startNodeId,
          })),
        ],
      },
      menu_branch: {
        id: 'menu_branch',
        npcLine: 'Mau pesan yang mana? Semua harga warga sendiri kok!',
        choices: [
          {
            id: 'kopi_gorengan',
            tone: 'Jajan',
            label: 'Kopi item + gorengan (Rp 5.000)',
            playerLine: 'Kopi item sama tahu isi satu ya Mba.',
            cost: 5000,
            responseLine: 'Siap! Nih bonus tempe mendoan satu. Stamina langsung naik!',
            npcMoodAfter: 'senang',
            delta: { dompet: -5000, stamina: 45, ghibah: -4, guyub: 3 },
            nextNodeId: 'after_order',
          },
          {
            id: 'es_teh',
            tone: 'Jajan',
            label: 'Es teh manis jumbo (Rp 3.000)',
            playerLine: 'Es teh manis aja Mba, panas banget.',
            cost: 3000,
            responseLine: w.hasGapura
              ? 'Seger nih! Cocok diminum sambil foto-foto depan gapura baru.'
              : 'Seger nih! Cocok diminum sambil muter ngecek rencana gapura baru.',
            npcMoodAfter: 'senang',
            delta: { dompet: -3000, stamina: 25, guyub: 2 },
            nextNodeId: 'after_order',
          },
          {
            id: 'ngutang',
            tone: 'Satir',
            label: '"Boleh catat buku dulu nggak Mba?"',
            playerLine: 'Anu Mba... masukin buku dulu ya?',
            responseLine:
              tier === 'julid'
                ? 'Waduh jangan sekarang deh, nanti langsung jadi headline grup WA Bu Loloh!'
                : 'Waduh kalau ditulis buku nanti Bu Loloh langsung hafal jumlahnya lho! Bercanda kok hehe.',
            npcMoodAfter: 'kaget',
            delta: { ghibah: 6, guyub: 3 },
            nextNodeId: 'gosip_branch',
          },
        ],
      },
      gosip_branch: {
        id: 'gosip_branch',
        npcLine:
          tier === 'julid'
            ? `Jujur aja ya, obrolan warga lagi agak panas. Biar adem: ${nextSuggestion}`
            : w.hasGapura
              ? 'Warga pada bangga banget sama gapura merah-putih kita! Katanya kampung jadi kelihatan hidup.'
              : 'Katanya sih warga lagi nungguin gapura merah-putih & fasilitas kampung berdiri biar makin rame.',
        choices: [
          {
            id: 'ikut_bantu',
            tone: 'Sopan',
            label: 'Siap bantu bangun & rapikan!',
            playerLine: 'Sip Mba, nanti saya bantu tata lewat Peta kampung.',
            responseLine: 'Mantap! Kalau kamu yang turun tangan pasti warga langsung senang.',
            npcMoodAfter: 'senang',
            delta: { guyub: 8, ghibah: -6 },
            nextNodeId: 'closing_happy',
          },
          {
            id: 'nanya_loloh',
            tone: 'Tanya',
            label: 'Bu Loloh ikut komentar nggak?',
            playerLine: 'Terus Bu Loloh bilang apa soal itu?',
            responseLine:
              tier === 'julid'
                ? 'Dia lagi kenceng banget nyinyirnya hari ini! Coba kamu ajak ngobrol baik-baik biar adem.'
                : 'Dia bilang warnanya jangan terlalu ngejreng biar nggak kalah sama daster barunya!',
            npcMoodAfter: 'kaget',
            delta: { guyub: 4, ghibah: tier === 'ramah' ? 2 : 4 },
            nextNodeId: 'closing_happy',
          },
          {
            id: 'pamit_sri',
            tone: 'Pamit',
            label: 'Oke Mba, lanjut muter dulu',
            playerLine: 'Sip infonya Mba Sri, saya jalan dulu ya.',
            responseLine: 'Monggo, hati-hati di gang!',
            npcMoodAfter: 'senang',
            delta: { guyub: 1 },
          },
        ],
      },
      after_order: {
        id: 'after_order',
        npcLine: 'Gimana rasanya? Pas kan gulanya? Mau ngobrol bentar atau langsung lanjut?',
        choices: [
          {
            id: 'puji',
            tone: 'Sopan',
            label: 'Mantap banget Mba!',
            playerLine: 'Pas banget Mba, warung paling juara sedinoyo!',
            responseLine: 'Alhamdulillah, terima kasih ya! Sering-sering mampir.',
            npcMoodAfter: 'senang',
            delta: { guyub: 5, ghibah: -3 },
          },
          {
            id: 'tanya_gosip2',
            tone: 'Tanya',
            label: 'Sambil nanya kabar RT dong',
            playerLine: 'Ngomong-ngomong ada gosip apa lagi hari ini?',
            responseLine: w.hasPoskamling
              ? 'Denger-denger Pak Ja’i semalem kalah main catur sama mahasiswa kost di Poskamling!'
              : 'Pak Ja’i udah gemas pengen main catur, nunggu Poskamlingnya berdiri dulu!',
            npcMoodAfter: 'kaget',
            delta: { guyub: 4, ghibah: 2 },
            nextNodeId: 'gosip_branch',
          },
        ],
      },
      closing_happy: {
        id: 'closing_happy',
        npcLine: w.hasWarung
          ? 'Kalau butuh kopi, LPG, atau info warga paling valid, langsung balik ke sini aja ya!'
          : 'Kalau Warung sudah berdiri di peta, nanti langsung sedia kopi, LPG, sama kecap manis!',
        choices: [
          {
            id: 'selesai_sri',
            tone: 'Pamit',
            label: 'Siap Mba Sri, pamit dulu!',
            playerLine: 'Oke Mba, lanjut dulu ya!',
            responseLine: 'Dadah, sehat selalu warga Dinoyo!',
            npcMoodAfter: 'senang',
            delta: { guyub: 2 },
          },
          ...(w.hasWarung
            ? [
                {
                  id: 'balik_menu',
                  tone: 'Jajan' as const,
                  label: 'Sekalian pesan minum dulu',
                  playerLine: 'Eh sekalian bungkus kopi/es teh deh.',
                  responseLine: 'Oke siap, pilih lagi!',
                  npcMoodAfter: 'senang' as const,
                  delta: {},
                  nextNodeId: 'menu_branch',
                },
              ]
            : []),
        ],
      },
    };
    return makeSession(
      npc,
      mergeArcNodes(nodes, sriArcs),
      ctx.ghibah,
      'root',
      'Obrolan Warung Mba Sri'
    );
  }

  if (npcId === 'cak_madura') {
    const opening =
      ctx.phase === 'malam'
        ? `Arapah malem-malem masih muter, ${pAddr}? Monggo masuk! Warung Madura buka 24 jam nonstop, tutup cuma setengah hari pas kiamat hehe!`
        : ctx.phase === 'pagi'
          ? `Assalamualaikum ${pAddr}! Masih pagi sudah bangun, mau cari bensin, kopi sachet, apa mie instan? Lengkap semua nang sini!`
          : `Monggo ${pAddr}, tak usah sungkan! Mau belanja apa hari ini? Bensin, gas melon, galon, pulsa, sembako, kopi, semuanya sedia 24 jam!`;

    const nodes: Record<string, DialogueNode> = {
      root: {
        id: 'root',
        npcLine: opening,
        choices: [
          {
            id: 'cm_jajan',
            tone: 'Jajan',
            label: 'Beli kopi, mie instan & minuman dingin',
            playerLine: 'Cak Mat, lagi lapar & haus nih, ada apa aja?',
            responseLine:
              `Wah pas sekali, ${pAddr}! Kopi sachet, es teh dingin, sama mie kuah telur siap dimasakkan sekarang!`,
            npcMoodAfter: 'senang',
            delta: { guyub: 2 },
            nextNodeId: 'jajan_branch',
          },
          {
            id: 'cm_kebutuhan',
            tone: 'Jajan',
            label: 'Beli bensin, gas LPG, galon, pulsa & sembako',
            playerLine: 'Mau belanja kebutuhan rumah dulu ya Cak.',
            responseLine:
              'Siap, tretan! Dari Pertamini sampai beras & minyak goreng ada semua, harga bersahabat kok!',
            npcMoodAfter: 'senang',
            delta: { guyub: 2 },
            nextNodeId: 'kebutuhan_branch',
          },
          {
            id: 'cm_ngobrol',
            tone: 'Canda',
            label: 'Ngobrol santai soal Warung Madura 24 jam',
            playerLine: 'Kok kuat banget sih Cak buka 24 jam terus?',
            responseLine:
              'Haha itu sudah prinsip dari kampung halaman! Gantian jaga sama keponakan, yang penting warga tidak pernah kehabisan!',
            npcMoodAfter: 'senang',
            delta: { guyub: 5, ghibah: -4 },
            nextNodeId: 'ngobrol_branch',
          },
          {
            id: 'cm_ngutang',
            tone: 'Satir',
            label: '"Boleh ngutang dulu nggak, Cak?"',
            playerLine: 'Anu Cak... dompet ketinggalan, boleh nyatet dulu?',
            responseLine:
              'Waduh kalau ngutang tak tulis gede-gede di papan depan ya biar satu RT ikut baca haha! Bercanda kok, yang penting jujur ya tretan.',
            npcMoodAfter: 'kaget',
            delta: { ghibah: 4, guyub: 3 },
            nextNodeId: 'ngobrol_branch',
          },
        ],
      },
      jajan_branch: {
        id: 'jajan_branch',
        npcLine: 'Mau yang panas apa yang dingin? Tinggal tunjuk aja, langsung tak layani!',
        choices: [
          {
            id: 'cm_kopi_roti',
            tone: 'Jajan',
            label: 'Kopi sachet + roti / gorengan (Rp 5.000)',
            playerLine: 'Kopi hitam sachet seduh panas sama roti satu ya Cak.',
            cost: 5000,
            responseLine:
              'Siap tretan! Air termos masih ngebul ini, diminum pelan-pelan biar melek dan semangat lagi!',
            npcMoodAfter: 'senang',
            delta: { dompet: -5000, stamina: 45, guyub: 3, ghibah: -3 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_mie_telur',
            tone: 'Jajan',
            label: 'Mie instan kuah + telur & cabai rawit (Rp 10.000)',
            playerLine: 'Masakin mie kuah pakai telur satu ya Cak, pedas dikit!',
            cost: 10000,
            responseLine:
              'Mantap selera! Tak kasih sawi sama bawang goreng biar sedap. Stamina langsung penuh lagi nih!',
            npcMoodAfter: 'senang',
            delta: { dompet: -10000, stamina: 75, guyub: 5, ghibah: -4 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_es_dingin',
            tone: 'Jajan',
            label: 'Es teh / minuman dingin dari kulkas (Rp 4.000)',
            playerLine: 'Ambil satu minuman dingin dong Cak, gerah banget.',
            cost: 4000,
            responseLine:
              'Ini paling dingin dari rak belakang! Langsung nyess di tenggorokan kan?',
            npcMoodAfter: 'senang',
            delta: { dompet: -4000, stamina: 30, guyub: 2 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_to_kebutuhan',
            tone: 'Tanya',
            label: 'Lihat rak kebutuhan harian juga',
            playerLine: 'Sekalian mau lihat bensin / gas / sembako dong Cak.',
            responseLine: 'Monggo, pindah ke rak sebelah kanan ini lengkap!',
            npcMoodAfter: 'senang',
            delta: {},
            nextNodeId: 'kebutuhan_branch',
          },
        ],
      },
      kebutuhan_branch: {
        id: 'kebutuhan_branch',
        npcLine: 'Barang apa yang lagi habis di rumah? Cak Mat selalu stok cadangan kok!',
        choices: [
          {
            id: 'cm_bensin',
            tone: 'Jajan',
            label: 'Bensin eceran Pertamini 1L (Rp 12.000)',
            playerLine: 'Isi bensin eceran satu liter ya Cak, takut mogok di jalan.',
            cost: 12000,
            responseLine:
              'Oyi beres! Jam 2 pagi pun bensin di sini tak pernah kosong. Hati-hati di jalan ya tretan!',
            npcMoodAfter: 'senang',
            delta: { dompet: -12000, stamina: 20, guyub: 4 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_gas',
            tone: 'Jajan',
            label: 'Gas LPG 3kg Melon (Rp 20.000)',
            playerLine: 'Tukar tabung gas melon satu ya Cak.',
            cost: 20000,
            responseLine:
              'Ini yang paling baru dan segel rapi! Tak bantu bawain sampai depan kalau berat.',
            npcMoodAfter: 'senang',
            delta: { dompet: -20000, guyub: 8, ghibah: -4 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_galon',
            tone: 'Jajan',
            label: 'Galon air mineral isi ulang (Rp 18.000)',
            playerLine: 'Beli galon air satu ya Cak.',
            cost: 18000,
            responseLine:
              'Segar dan tersegel! Lumayan biar satu rumah tidak kehausan.',
            npcMoodAfter: 'senang',
            delta: { dompet: -18000, stamina: 15, guyub: 6 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_pulsa',
            tone: 'Jajan',
            label: 'Pulsa & paket data darurat (Rp 15.000)',
            playerLine: 'Isiin pulsa dong Cak, kuota hampir habis.',
            cost: 15000,
            responseLine:
              'Sudah masuk ya bunyi notifnya? Sekarang bisa lancar lagi baca grup WA RT!',
            npcMoodAfter: 'senang',
            delta: { dompet: -15000, guyub: 5, ghibah: -3 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_sembako',
            tone: 'Jajan',
            label: 'Paket beras 1kg + minyak goreng (Rp 25.000)',
            playerLine: 'Bungkus beras sama minyak goreng buat masak di rumah ya Cak.',
            cost: 25000,
            responseLine:
              'Wah ini beras pulen pilihan! Makasih banyak sudah belanja di Warung Madura, lancar terus rezekinya!',
            npcMoodAfter: 'senang',
            delta: { dompet: -25000, guyub: 10, ghibah: -5 },
            nextNodeId: 'after_order',
          },
        ],
      },
      ngobrol_branch: {
        id: 'ngobrol_branch',
        npcLine:
          'Banyak orang tanya rahasianya Warung Madura selalu ramai. Rahasianya cuma tiga: senyum, lengkap, sama jangan pernah tidur duluan sebelum pembeli pulang!',
        choices: [
          {
            id: 'cm_tanya_kabar',
            tone: 'Tanya',
            label: 'Tanya kabar kampung & jam ramai pembeli',
            playerLine: 'Kalau jam segini biasanya yang paling sering beli apa Cak?',
            responseLine: w.hasMinimarket
              ? 'Mahasiswa sama bapak ronda tetap paling sering ke sini malam-malam! Kata mereka di sini bisa sambil ngobrol hangat.'
              : 'Jam 11 malam ke atas rame anak muda beli mie sama kopi! Sekalian jaga-jaga kampung biar terasa hidup.',
            npcMoodAfter: 'senang',
            delta: { guyub: 4, ghibah: -2 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_puji_warung',
            tone: 'Sopan',
            label: 'Doakan warung Cak Mat makin laris',
            playerLine: 'Warung Cak Mat ini pahlawan warga Dinoyo banget! Semoga laris terus.',
            responseLine:
              'Aamiin, sakalangkong banyak tretan! Kalau butuh apa-apa kapan pun tinggal mampir ya.',
            npcMoodAfter: 'senang',
            delta: { guyub: 7, ghibah: -5 },
            nextNodeId: 'after_order',
          },
          {
            id: 'cm_sambil_belanja',
            tone: 'Jajan',
            label: 'Sekalian mau belanja deh',
            playerLine: 'Jadi pengen beli sesuatu nih Cak.',
            responseLine: 'Monggo pilih! Mau jajan apa kebutuhan rumah?',
            npcMoodAfter: 'senang',
            delta: {},
            nextNodeId: 'jajan_branch',
          },
        ],
      },
      after_order: {
        id: 'after_order',
        npcLine: 'Sakalangkong tretan! Ada lagi yang kurang atau mau ngobrol sebentar?',
        choices: [
          {
            id: 'cm_beli_jajan_lagi',
            tone: 'Jajan',
            label: 'Beli minuman / mie instan lagi',
            playerLine: 'Sekalian tambah minum atau mie dong Cak.',
            responseLine: 'Siap, monggo pilih lagi!',
            npcMoodAfter: 'senang',
            delta: {},
            nextNodeId: 'jajan_branch',
          },
          {
            id: 'cm_beli_kebutuhan_lagi',
            tone: 'Jajan',
            label: 'Beli bensin / gas / sembako lainnya',
            playerLine: 'Oh iya sekalian cek kebutuhan rumah juga deh.',
            responseLine: 'Monggo, masih lengkap semua stoknya!',
            npcMoodAfter: 'senang',
            delta: {},
            nextNodeId: 'kebutuhan_branch',
          },
          {
            id: 'cm_pamit',
            tone: 'Pamit',
            label: 'Makasih Cak Mat, pamit dulu!',
            playerLine: 'Sudah cukup Cak, makasih banyak ya!',
            responseLine:
              'Sakalangkong! Hati-hati di jalan, jangan lupa mampir lagi — pintu selalu buka 24 jam!',
            npcMoodAfter: 'senang',
            delta: { guyub: 2 },
          },
        ],
      },
    };
    return makeSession(
      npc,
      nodes,
      ctx.ghibah,
      'root',
      'Warung Madura 24 Jam · Cak Mat'
    );
  }

  if (
    npcId === 'sam_ndut' ||
    npcId === 'mbak_tika' ||
    npcId === 'sam_raka' ||
    npcId === 'mak_sum'
  ) {
    const arcCtx = { playerName: rawName, role: ctx.role, personaKind, world: w };
    const arcs =
      npcId === 'sam_ndut'
        ? buildSamNdutArcs(arcCtx)
        : npcId === 'mbak_tika'
          ? buildMbakTikaArcs(arcCtx)
          : npcId === 'sam_raka'
            ? buildSamRakaArcs(arcCtx)
            : buildMakSumArcs(arcCtx);
    const picked = pickNextArc(npcId, arcs);
    const introLine =
      npcId === 'sam_ndut'
        ? `Oyi ${pAddr}! Mau ngobrol santai sambil nyium wangi kuah bakso?`
        : npcId === 'mbak_tika'
          ? `Halo ${pAddr}! Sini ngobrol sebentar, mumpung angin sore lagi adem!`
          : npcId === 'sam_raka'
            ? `Oyi ${pAddr}! Motor aman? Yuk ngobrol santai bareng di sini.`
            : `Assalamualaikum ${pAddr}... sini mampir dulu ngobrol sama Mak.`;
    const nodes: Record<string, DialogueNode> = {
      root: {
        id: 'root',
        npcLine: introLine,
        choices: [
          {
            id: `${npcId}_start_arc`,
            tone: 'Tanya',
            label: `Ngobrol: ${picked.title}`,
            playerLine: `Ceritain soal "${picked.title}" dong, ${npc.name}!`,
            responseLine: `Oyi ${sapaan}! Sini tak ceritain lengkap.`,
            npcMoodAfter: 'senang',
            delta: { guyub: 4 },
            nextNodeId: picked.startNodeId,
          },
          {
            id: `${npcId}_sapa`,
            tone: 'Sopan',
            label: 'Sapa ramah & lanjut keliling',
            playerLine: `Halo ${npc.name}, sehat terus ya! Saya lanjut keliling kampung dulu.`,
            responseLine: `Siap ${sapaan}, matur nuwun sudah mampir nyapa!`,
            npcMoodAfter: 'senang',
            delta: { guyub: 3, ghibah: -2 },
          },
        ],
      },
      hub: {
        id: 'hub',
        npcLine: `Mau bahas cerita yang mana lagi nih ${sapaan}?`,
        choices: arcs.map((a) => ({
          id: `hub_${a.id}`,
          tone: 'Tanya' as const,
          label: a.title,
          playerLine: `Ceritain soal "${a.title}" yuk!`,
          responseLine: `Siap ${sapaan}!`,
          npcMoodAfter: 'senang' as const,
          delta: { guyub: 2 },
          nextNodeId: a.startNodeId,
        })),
      },
    };
    return makeSession(npc, mergeArcNodes(nodes, arcs), ctx.ghibah, 'root', picked.title);
  }

  const julidId = npcId as JulidNpcId;

  if (julidId === 'bu_loloh') {
    const opening =
      tier === 'julid'
        ? isEmpty
          ? `Astaga ${pAddr}! Di grup WA katanya kamu semangat banget mau bangun kampung, kok lahannya masih rumput doang gini?`
          : `Wah ini nih artis grup WA RT 01! ${pAddr}, udah siap denger komentar ibu-ibu soal gerak-gerik kamu hari ini?`
        : tier === 'nyinyir'
          ? isEmpty
            ? `Eh ${pAddr}, ini gangnya masih rencana doang ya? Ibu sampai bingung mau nyapu sebelah mana.`
            : ctx.role === 'mbak' && !isElderPersona && !isChildPersona && personaKind !== 'ibu'
              ? `Lho ${pAddr}, lewat terus nih! Paketnya udah nyampai? Ngomong-ngomong kapan nyusul nikah?`
              : `Lho ${pAddr}, tumben kelihatan santai! Tadi ibu-ibu sempat bahas kamu lho di teras.`
          : isEmpty
            ? `Assalamualaikum ${pAddr}! Wah seru ya kita mulai dari nol. Nanti jangan lupa sisain lahan buat teras ibu ya!`
            : ctx.role === 'mahasiswa' && !isElderPersona && !isChildPersona
              ? `Eh anak kost ${pAddr}, jangan lupa senyum & lapor Pak RT biar makin akrab ya!`
              : isElderPersona
                ? `Assalamualaikum ${pAddr}, sugeng rawuh! Sehat terus nggih, monggo mampir teras kalau capek.`
                : ctx.role === 'pak_rt'
                  ? `Assalamualaikum ${pAddr}! Senang lihat kampung kita pelan-pelan tertata rapi.`
                  : `Assalamualaikum ${pAddr}! Adem banget hari ini lihat warga kompak bangun Dinoyo.`;

    const rootChoices: DialogueChoice[] = [
      {
        id: 'sopan',
        tone: 'Sopan',
        label: 'Sapa halus & ajak ngobrol santai',
        playerLine: 'Iya Bu Loloh, saya lagi cek situasi gang & dengar masukan warga.',
        responseLine:
          tier === 'julid'
            ? 'Hmph, ya baguslah kalau masih mau denger suara warga. Bukan cuma jalan sendiri!'
            : 'Oh gitu... ya syukur deh. Warga sini kan seneng kalau diajak rembukan.',
        npcMoodAfter: tier === 'julid' ? 'nyinyir' : 'senang',
        delta: { guyub: tier === 'julid' ? 6 : 4, ghibah: tier === 'julid' ? -5 : -2 },
        nextNodeId: 'rumor_branch',
      },
      {
        id: 'satir',
        tone: 'Satir',
        label:
          tier === 'julid'
            ? '"CCTV RT 01 lagi lembur ya Bu?"'
            : ctx.role === 'mbak'
              ? '"Nunggu Bu Loloh jadi WO-nya dulu!"'
              : '"Ibu sendiri lagi patroli berita ya?"',
        playerLine: 'Waduh Bu, saya baru lewat kok langsung masuk sidang.',
        responseLine:
          tier === 'julid'
            ? 'Eh berani juga kamu nyautin ibu! *terdiam sebentar* ...ya udah deh, lucu juga kamu.'
            : 'Eh kok gitu omongannya! *diem sebentar* ...ya udah sih bercanda aja biar akrab.',
        npcMoodAfter: 'kaget',
        delta: { guyub: 8, ghibah: -9 },
        nextNodeId: 'defused_branch',
      },
      {
        id: 'jajan',
        tone: 'Jajan',
        label: 'Kasih gorengan hangat (Rp 5.000)',
        playerLine: 'Nih Bu, buat nemenin santai di teras.',
        cost: 5000,
        responseLine: 'Aduh repot-repot amat sih! Kamu memang paling pengertian di gang ini!',
        npcMoodAfter: 'senang',
        delta: { dompet: -5000, guyub: 11, ghibah: -13 },
        nextNodeId: 'happy_branch',
      },
    ];
    if (counterChoice) rootChoices.unshift(counterChoice);

    const lolohArcs = buildBuLolohArcs({
      playerName: rawName,
      role: ctx.role,
      personaKind,
      world: w,
    });
    const pickedLoloh = pickNextArc('bu_loloh', lolohArcs);
    const lolohExtraChoices: DialogueChoice[] = [
      ...rootChoices,
      {
        id: `loloh_arc_${pickedLoloh.id}`,
        tone: 'Canda',
        label: `Cerita kocak: ${pickedLoloh.title}`,
        playerLine: `Ada cerita seru soal "${pickedLoloh.title}" ya Bu?`,
        responseLine: `Wah kupingmu tajem pol ${sapaan}! Sini tak ceritain dari awal!`,
        npcMoodAfter: 'senang',
        delta: { guyub: 4, ghibah: -3 },
        nextNodeId: pickedLoloh.startNodeId,
      },
    ];
    const lolohHubChoices: DialogueChoice[] = [
      ...lolohArcs.map((arc) => ({
        id: `loloh_hub_${arc.id}`,
        tone: 'Canda' as const,
        label: arc.title,
        playerLine: `Bu, ceritain "${arc.title}" dong!`,
        responseLine: `Oyi ${sapaan}! Siapkan gorengan, iki ceritane!`,
        npcMoodAfter: 'senang' as const,
        delta: { guyub: 2 },
        nextNodeId: arc.startNodeId,
      })),
      rootChoices[rootChoices.length - 1],
    ];

    const nodes: Record<string, DialogueNode> = {
      root: {
        id: 'root',
        npcLine: opening,
        choices: lolohExtraChoices,
      },
      hub: {
        id: 'hub',
        npcLine: `Mau lanjut ngobrol cerita teras sing mana maneh ${sapaan}?`,
        choices: lolohHubChoices,
      },
      rumor_branch: {
        id: 'rumor_branch',
        npcLine: !w.hasWarung
          ? 'Katanya sih mau ada warung baru juga! Menurut kamu bagusnya deket masjid atau depan gapura?'
          : !w.hasMusala
            ? 'Alhamdulillah warung sudah ada, sekarang ibu-ibu nungguin Masjid/Musala biar pengajian bisa mulai!'
            : w.hasMinimarket
              ? 'Wah ada Indomaret segala sekarang! Menurut kamu ibu-ibu tetap belanja ke Mba Sri nggak?'
              : 'Menurut kamu sisi mana lagi yang perlu kita rapikan bareng warga?',
        choices: [
          {
            id: 'deket_gapura',
            tone: 'Sopan',
            label: 'Tata sesuai kebutuhan warga',
            playerLine: 'Kita rapikan pelan-pelan biar semua kebagian akses nyaman Bu.',
            responseLine: 'Bener banget! Nanti saya usulin di grup WA RT biar cepet disetujui.',
            npcMoodAfter: 'senang',
            delta: { guyub: 6, ghibah: -4 },
          },
          {
            id: 'deket_bu_loloh',
            tone: 'Satir',
            label: '"Taruh deket teras Bu Loloh biar rame!"',
            playerLine: 'Dekat teras Ibu aja, pusat informasi kampung!',
            responseLine: 'Heh bisa aja kamu ini! Nanti gorengannya habis duluan sama saya wkwk.',
            npcMoodAfter: 'senang',
            delta: { guyub: 9, ghibah: -6 },
          },
        ],
      },
      defused_branch: {
        id: 'defused_branch',
        npcLine: `Sebenernya ibu cuma senang lihat gang kita rame lagi. Saran ibu: ${nextSuggestion}`,
        choices: [
          {
            id: 'tambah_rumah',
            tone: 'Tanya',
            label: 'Siap rapikan lewat Peta kampung',
            playerLine: 'Siap Bu, saya tata pelan-pelan biar makin nyaman.',
            responseLine: 'Wah mantap! Jangan lupa rumah ibu kasih label paling jelas ya!',
            npcMoodAfter: 'senang',
            delta: { guyub: 8, ghibah: -5 },
          },
          {
            id: 'pamit_loloh',
            tone: 'Pamit',
            label: 'Pamit lanjut jalan dulu',
            playerLine: 'Nanti ngobrol lagi ya Bu Loloh!',
            responseLine: 'Iya hati-hati, jangan lupa senyum!',
            npcMoodAfter: 'senang',
            delta: { guyub: 3 },
          },
        ],
      },
      happy_branch: {
        id: 'happy_branch',
        npcLine:
          tier === 'ramah'
            ? 'Kalau warga pada rukun kayak gini, grup WA isinya doa & kabar baik semua!'
            : 'Eh mumpung lagi enak ngobrol, mau denger rahasia kecil soal Pak Hasan nggak?',
        choices: [
          {
            id: 'denger_rahasia',
            tone: 'Tanya',
            label: tier === 'ramah' ? 'Amin Bu, semoga makin guyub!' : 'Penasaran nih, cerita Bu!',
            playerLine: tier === 'ramah' ? 'Aamiin, itu tujuan kita semua Bu.' : 'Ada apa emangnya dengan Pak Hasan?',
            responseLine:
              tier === 'ramah'
                ? 'Aamiin! Sehat selalu ya nak!'
                : 'Kemarin dia ceramah soal kemiringan got sejam penuh, eh ternyata pas disapu malah pakai sandal sebelah kiri doang!',
            npcMoodAfter: tier === 'ramah' ? 'senang' : 'kaget',
            delta: tier === 'ramah' ? { guyub: 8, ghibah: -6 } : { guyub: 6, ghibah: 5 },
          },
          {
            id: 'tutup_gosip',
            tone: 'Sopan',
            label: 'Jangan gosip ah Bu, kita doain aja',
            playerLine: 'Waduh jangan gosipin dulu Bu, yang penting guyub!',
            responseLine: 'Subhanallah... jadi malu sendiri ibu. Salut sama kamu!',
            npcMoodAfter: 'senang',
            delta: { guyub: 10, ghibah: -10 },
          },
        ],
      },
    };
    return makeSession(
      npc,
      mergeArcNodes(nodes, lolohArcs),
      ctx.ghibah,
      'root',
      pickedLoloh.title
    );
  }

  if (julidId === 'bu_nora') {
    const opening =
      tier === 'julid'
        ? `Eh ${pAddr}, denger-denger di grup sebelah lagi heboh banget soal kamu. Kok tampilannya kurang estetik sih dibanding ponakan saya?`
        : tier === 'nyinyir'
          ? isEmpty
            ? `Halo ${pAddr}, kapan nih lahan ini jadi estetik? Ponakan saya nanya kok belum ada kafe atau minimarket.`
            : ctx.role === 'kurir'
              ? 'Sam Kurir, paket tetangga sebelah kok datang terus ya? Isinya mahal-mahal nggak tuh?'
              : `${pAddr}, lumayan rapi sih... tapi ponakan saya kemarin baru beli mobil baru lho.`
          : w.hasBillboard
            ? `Halo ${pAddr}! Keren banget itu billboard di pinggir jalan, berasa tinggal di kota besar!`
            : w.hasMinimarket
              ? `Halo ${pAddr}! Seneng banget ada Indomaret di kampung, jadi rapi & estetik!`
              : `Halo ${pAddr}! Yuk pelan-pelan kita bikin Dinoyo RT 1 nggak kalah rapi sama perumahan estetik sebelah.`;

    const rootChoices: DialogueChoice[] = [
      {
        id: 'tanya_ponakan',
        tone: 'Tanya',
        label: 'Tanya ide estetik dari Bu Nora',
        playerLine: 'Menurut Bu Nora, spot apa yang bikin gang kita makin keren?',
        responseLine: w.hasGapura
          ? 'Gapura sudah kece! Coba tambah billboard foto warga atau Indomaret biar makin hits!'
          : 'Mulai dari Gapura merah-putih di pintu gang dulu, pasti langsung estetik buat status WA!',
        npcMoodAfter: 'senang',
        delta: { guyub: 5 },
        nextNodeId: 'spot_branch',
      },
      {
        id: 'satir_nora',
        tone: 'Satir',
        label:
          tier === 'julid'
            ? '"Ponakannya nggak ikut nyumbang semen Bu?"'
            : '"Parkir mobilnya muat di gang sini Bu?"',
        playerLine: 'Hebat sih Bu... tapi tetap warga RT sendiri yang paling kompak kan?',
        responseLine:
          tier === 'julid'
            ? 'Waduh skakmat ibu... iya deh, uang nggak gantiin guyubnya tetangga.'
            : 'Lho... ya makanya gang kita harus dibuat lebar biar nyaman dilewati dong!',
        npcMoodAfter: 'kaget',
        delta: { guyub: 8, ghibah: -9 },
        nextNodeId: 'spot_branch',
      },
      {
        id: 'traktir_nora',
        tone: 'Jajan',
        label: 'Traktir es teh manis (Rp 5.000)',
        playerLine: 'Minum dulu Bu biar adem.',
        cost: 5000,
        responseLine: 'Duh seger banget! Kamu memang warga paling estetik & dermawan.',
        npcMoodAfter: 'senang',
        delta: { dompet: -5000, guyub: 10, ghibah: -12 },
      },
    ];
    if (counterChoice) rootChoices.unshift(counterChoice);

    const noraArcs = buildBuNoraArcs({
      playerName: rawName,
      role: ctx.role,
      personaKind,
      world: w,
    });
    const pickedNora = pickNextArc('bu_nora', noraArcs);
    const noraExtraChoices: DialogueChoice[] = [
      ...rootChoices,
      {
        id: `nora_arc_${pickedNora.id}`,
        tone: 'Canda',
        label: `Obrolan kocak: ${pickedNora.title}`,
        playerLine: `Ceritain "${pickedNora.title}" dong Bu Nora!`,
        responseLine: `Oyi ${sapaan}, duduk manis dulu biar estetik!`,
        npcMoodAfter: 'senang',
        delta: { guyub: 4, ghibah: -3 },
        nextNodeId: pickedNora.startNodeId,
      },
    ];
    const noraHubChoices: DialogueChoice[] = [
      ...noraArcs.map((arc) => ({
        id: `nora_hub_${arc.id}`,
        tone: 'Canda' as const,
        label: arc.title,
        playerLine: `Bu Nora, lanjut cerita "${arc.title}" yuk!`,
        responseLine: `Siap ${sapaan}, iki episode terbarune!`,
        npcMoodAfter: 'senang' as const,
        delta: { guyub: 2 },
        nextNodeId: arc.startNodeId,
      })),
      rootChoices[rootChoices.length - 1],
    ];

    const nodes: Record<string, DialogueNode> = {
      root: {
        id: 'root',
        npcLine: opening,
        choices: noraExtraChoices,
      },
      hub: {
        id: 'hub',
        npcLine: 'Oyi nawak! Mau lanjut cerita estetik sing mana lagi?',
        choices: noraHubChoices,
      },
      spot_branch: {
        id: 'spot_branch',
        npcLine: `Kalau buat sekarang: ${nextSuggestion}`,
        choices: [
          {
            id: 'setuju_nora',
            tone: 'Sopan',
            label: 'Setuju banget Bu Nora!',
            playerLine: 'Siap Bu, pelan-pelan kita bangun bareng lewat peta.',
            responseLine: 'Mantap! Kalau sudah jadi nanti saya fotoin buat status WA.',
            npcMoodAfter: 'senang',
            delta: { guyub: 7, ghibah: -4 },
          },
          {
            id: 'canda_nora',
            tone: 'Satir',
            label: '"Jangan lupa tag warga RT ya Bu!"',
            playerLine: 'Boleh Bu, tapi jangan lupa ajak warga lain biar makin rame.',
            responseLine: 'Pasti dong! Warga kita kan nomor satu.',
            npcMoodAfter: 'senang',
            delta: { guyub: 8, ghibah: -6 },
          },
        ],
      },
    };
    return makeSession(
      npc,
      mergeArcNodes(nodes, noraArcs),
      ctx.ghibah,
      'root',
      pickedNora.title
    );
  }

  if (julidId === 'pak_jai') {
    const opening =
      !w.hasPoskamling
        ? tier === 'julid'
          ? `Hadeh ${pAddr}, warga pada rame di grup WA bahas ronda, tapi Poskamlingnya aja belum ada! Bapak mau nyantolin kentongan di pohon pisang?`
          : `Wah ${pAddr}, kita butuh Poskamling nih! Tanpa pos, ronda malam nggak punya tempat kumpul & kopi.`
        : tier === 'julid'
          ? `Akhirnya muncul juga ${pAddr}! Katanya di grup WA kamu cuma absen doang ya pas jadwal ronda?`
          : tier === 'nyinyir'
            ? `Eh ${pAddr}, muka masih seger nih. Jangan sampai pas malam ronda malah ngilang duluan ya.`
            : ctx.phase === 'malam'
              ? `Mantap ${pAddr}, semangat ronda malam! Dulu zaman bapak ronda cuma pakai senter sama kopi item.`
              : `Mantap ${pAddr}, udah lihat poskamling gang kita? Guyub warga itu kunci keamanan kampung!`;

    const rootChoices: DialogueChoice[] = [
      {
        id: 'cerita_dulu',
        tone: 'Tanya',
        label: 'Tanya cerita Dinoyo zaman dulu',
        playerLine: 'Dulu Dinoyo kayak gimana sih Pak?',
        responseLine: 'Wah dulu depan jalan masih sepi banget, suara jangkrik kedengeran sampai gang belakang. Tapi guyubnya tetap nomor satu!',
        npcMoodAfter: 'senang',
        delta: { guyub: 6 },
        nextNodeId: 'ronda_branch',
      },
      {
        id: 'satir_jai',
        tone: 'Satir',
        label: '"Zaman dulu Bapak ronda juga ngantuk kan?"',
        playerLine: 'Ngaku aja Pak, dulu pasti pernah ketiduran di pos juga?',
        responseLine: 'Wkwk kurang ajar tapi bener! Makanya kopi Mba Sri wajib ada tiap malam.',
        npcMoodAfter: 'kaget',
        delta: { guyub: 9, ghibah: -8 },
        nextNodeId: 'ronda_branch',
      },
      {
        id: 'kopi_jai',
        tone: 'Jajan',
        label: 'Beliin kopi item (Rp 5.000)',
        playerLine: 'Nih Pak Ja’i, biar makin semangat jaga pos.',
        cost: 5000,
        responseLine: 'Nah ini baru warga paham adat poskamling! Terima kasih banyak!',
        npcMoodAfter: 'senang',
        delta: { dompet: -5000, guyub: 12, ghibah: -12, kasRT01: 2000 },
      },
    ];
    if (counterChoice) rootChoices.unshift(counterChoice);

    const jaiArcs = buildPakJaiArcs({
      playerName: rawName,
      role: ctx.role,
      personaKind,
      world: w,
    });
    const pickedJai = pickNextArc('pak_jai', jaiArcs);
    const jaiExtraChoices: DialogueChoice[] = [
      ...rootChoices,
      {
        id: `jai_arc_${pickedJai.id}`,
        tone: 'Canda',
        label: `Kisah ronda: ${pickedJai.title}`,
        playerLine: `Bes, ceritain "${pickedJai.title}" dong!`,
        responseLine: `Oyi ${sapaan}! Sruput kopi dulu, iki cerita legendaris!`,
        npcMoodAfter: 'senang',
        delta: { guyub: 4, ghibah: -3 },
        nextNodeId: pickedJai.startNodeId,
      },
    ];
    const jaiHubChoices: DialogueChoice[] = [
      ...jaiArcs.map((arc) => ({
        id: `jai_hub_${arc.id}`,
        tone: 'Canda' as const,
        label: arc.title,
        playerLine: `Ceritain "${arc.title}" dong Bes!`,
        responseLine: `Siap ${sapaan}! Dengerke baik-baik!`,
        npcMoodAfter: 'senang' as const,
        delta: { guyub: 2 },
        nextNodeId: arc.startNodeId,
      })),
      rootChoices[rootChoices.length - 1],
    ];

    const nodes: Record<string, DialogueNode> = {
      root: {
        id: 'root',
        npcLine: opening,
        choices: jaiExtraChoices,
      },
      hub: {
        id: 'hub',
        npcLine: `Masih betah nongkrong ${sapaan}? Pilih cerita poskamling liyane!`,
        choices: jaiHubChoices,
      },
      ronda_branch: {
        id: 'ronda_branch',
        npcLine: w.hasPoskamling
          ? 'Kalau nanti malam ada jadwal ronda, jangan lupa cek ujung gang sama bunyikan kentongan 3 kali!'
          : 'Minta tolong bangun Poskamling RT dulu lewat Peta ya, habis itu jadwal ronda langsung kita gas!',
        choices: [
          {
            id: 'siap_ronda',
            tone: 'Sopan',
            label: w.hasPoskamling ? 'Siap Pak, laksanakan!' : 'Siap bangun Poskamling!',
            playerLine: 'Aman Pak Ja’i, saya siap bantu jaga kampung.',
            responseLine: 'Jos gandos! Warga kayak kamu yang bikin kampung aman.',
            npcMoodAfter: 'senang',
            delta: { guyub: 8, ghibah: -5 },
          },
          {
            id: 'kode_kentongan',
            tone: 'Tanya',
            label: 'Tanya kode pukulan kentongan',
            playerLine: 'Kalau 3 kali itu tandanya aman atau apa Pak?',
            responseLine: 'Tiga kali pelan itu tanda aman & waktunya ngopi. Kalau cepat terus berarti ada kucing nyolong ikan!',
            npcMoodAfter: 'senang',
            delta: { guyub: 7, ghibah: -3 },
          },
        ],
      },
    };
    return makeSession(
      npc,
      mergeArcNodes(nodes, jaiArcs),
      ctx.ghibah,
      'root',
      pickedJai.title
    );
  }

  // pak_hasan
  const opening =
    tier === 'julid'
      ? `Secara statistik, tingkat ghibah grup WA kita sudah kritis lho ${pAddr}! Dan nama kamu muncul di urutan tiga besar.`
      : isEmpty
        ? `Nah kebetulan ketemu! Menurut analisa teknis saya, lahan kosong ini paling ideal dimulai dari Gang Masjid atau Gang 18 dulu.`
        : `Nah kebetulan lewat! Menurut analisa tata ruang saya, kondisi RT 1 sekarang sudah bagus — tinggal sedikit sentuhan lagi.`;

  const rootChoices: DialogueChoice[] = [
    {
      id: 'denger_teori',
      tone: 'Tanya',
      label: 'Minta saran prioritas bangunan berikutnya',
      playerLine: 'Menurut Pak Hasan, kita bangun sisi mana dulu nih?',
      responseLine: nextSuggestion,
      npcMoodAfter: 'senang',
      delta: { guyub: 6, ghibah: -3 },
      nextNodeId: 'teori_branch',
    },
    {
      id: 'satir_hasan',
      tone: 'Satir',
      label: '"Bapak sendiri kapan ikut ngecat?"',
      playerLine: 'Wah mantap teorinya! Bapak siap pegang kuas juga berarti?',
      responseLine: 'Eh... anu... pinggang saya sedang jadwal konsolidasi minggu ini!',
      npcMoodAfter: 'kaget',
      delta: { guyub: 10, ghibah: -8 },
      nextNodeId: 'teori_branch',
    },
    {
      id: 'urun_kas',
      tone: 'Jajan',
      label: 'Ajak ngopi sambil urun kas (Rp 5.000)',
      playerLine: 'Mari ngopi sambil urun dikit buat kampung, Pak.',
      cost: 5000,
      responseLine: 'Sinergi luar biasa! Saya sumbang analisa, kamu sumbang energi & kopi.',
      npcMoodAfter: 'senang',
      delta: { dompet: -5000, guyub: 9, ghibah: -10, kasRT01: 5000 },
    },
  ];
  if (counterChoice) rootChoices.unshift(counterChoice);

  const hasanArcs = buildPakHasanArcs({
    playerName: rawName,
    role: ctx.role,
    personaKind,
    world: w,
  });
  const pickedHasan = pickNextArc('pak_hasan', hasanArcs);
  const hasanExtraChoices: DialogueChoice[] = [
    ...rootChoices,
    {
      id: `hasan_arc_${pickedHasan.id}`,
      tone: 'Canda',
      label: `Teori kocak: ${pickedHasan.title}`,
      playerLine: `Bes, bahas "${pickedHasan.title}" dong!`,
      responseLine: 'Ah, pertanyaan cerdas! Mari kita bedah secara ilmiah ala Dinoyo!',
      npcMoodAfter: 'senang',
      delta: { guyub: 4, ghibah: -3 },
      nextNodeId: pickedHasan.startNodeId,
    },
  ];
  const hasanHubChoices: DialogueChoice[] = [
    ...hasanArcs.map((arc) => ({
      id: `hasan_hub_${arc.id}`,
      tone: 'Canda' as const,
      label: arc.title,
      playerLine: `Bes, presentasiin "${arc.title}" dong!`,
      responseLine: `Oyi ${sapaan}! Slide imajiner sudah siap!`,
      npcMoodAfter: 'senang' as const,
      delta: { guyub: 2 },
      nextNodeId: arc.startNodeId,
    })),
    rootChoices[rootChoices.length - 1],
  ];

  const nodes: Record<string, DialogueNode> = {
    root: {
      id: 'root',
      npcLine: opening,
      choices: hasanExtraChoices,
    },
    hub: {
      id: 'hub',
      npcLine: `Mau dengar hasil riset kocak yang mana lagi ${sapaan}?`,
      choices: hasanHubChoices,
    },
    teori_branch: {
      id: 'teori_branch',
      npcLine: 'Satu lagi: jangan lupa ajak teman-teman masuk pakai Kode Ruang RT yang sama biar bisa bangun bareng!',
      choices: [
        {
          id: 'oke_hasan',
          tone: 'Sopan',
          label: 'Siap Pak, nanti saya bagikan kodenya',
          playerLine: 'Ide bagus Pak Hasan, makin rame makin seru!',
          responseLine: 'Betul sekali! Itu baru manajemen warga modern.',
          npcMoodAfter: 'senang',
          delta: { guyub: 8, ghibah: -4 },
        },
        {
          id: 'pamit_hasan',
          tone: 'Pamit',
          label: 'Oke Pak, lanjut keliling dulu',
          playerLine: 'Makasih wejangannya Pak Hasan!',
          responseLine: 'Sama-sama, kalau bingung arah lihat peta kampung aja.',
          npcMoodAfter: 'senang',
          delta: { guyub: 2 },
        },
      ],
    },
  };
  return makeSession(
    npc,
    mergeArcNodes(nodes, hasanArcs),
    ctx.ghibah,
    'root',
    pickedHasan.title
  );
}

export function createInitialGroupWa(timeText: string): PhoneMessage[] {
  return [
    {
      id: 'grp_init_1',
      sender: 'Pak RT 01',
      senderRole: 'Grup WA RT 01',
      channel: 'grup_rt',
      text: 'Oyi rek, warga Dinoyo RT 1 / RW 5! Tahes hebak? Ajak ngobrol tetangga di gang — obrolannya seru & kocak pol!',
      timeText,
      unread: false,
    },
    {
      id: 'grp_init_2',
      sender: 'Pak Hasan',
      senderRole: 'Grup WA RT 01',
      channel: 'grup_rt',
      text: 'Secara statistik, mampir warung Mba Sri sambil ngopi ireng meningkatkan guyub warga 127%!',
      timeText,
      unread: false,
    },
  ];
}

export function createAfternoonGossipWa(
  role: RoleId,
  gotDone: boolean,
  timeText: string,
  world?: WorldFacilities,
  ghibah = 15
): PhoneMessage {
  const tier = getJulidTier(ghibah);
  const w = world ?? EMPTY_WORLD;
  let line: string;
  if (w.roadCount === 0 && w.buildingCount === 0) {
    line =
      tier === 'julid'
        ? `Beh rek, warga wes nunggu dari pagi, kok lahannya masih rumput doang nih? Ayo buka Peta!`
        : `Sore gini masih nyantai nang lahan kosong rek, yuk tentuin kita bangun sisi mana dulu.`;
  } else if (!w.hasWarung) {
    line = `Sore-sore pengen oskab sama gorengan tapi Warung belum dibangun nih... ono sing siap buka Warung?`;
  } else if (tier === 'julid') {
    line = `Rame pol di grup! Ada nawak (${role}) lewat gang gak nyapa blas, langsung dicatet Bu Loloh tuh!`;
  } else if (!gotDone) {
    line = `Tadi ada nawak (${role}) lewat gang gak mampir ngopi dulu rek, ditunggu Mba Sri!`;
  } else {
    line = w.hasGapura
      ? `Alhamdulillah gang makin mbois, gapura merah-putih kelihatan kipa pol sore ini!`
      : `Alhamdulillah makin rame rek, tinggal pasang gapura biar pintu gang makin gagah.`;
  }

  return {
    id: `grp_sore_${Date.now()}`,
    sender: tier === 'julid' ? 'Bu Loloh' : 'Bu Nora',
    senderRole: 'Grup WA RT 01',
    channel: 'grup_rt',
    text: line,
    timeText,
    unread: true,
  };
}

export function createNightRondaWa(
  timeText: string,
  world?: WorldFacilities
): PhoneMessage {
  const hasPos = world?.hasPoskamling ?? false;
  const hasWarung = world?.hasWarung ?? false;
  const text = hasPos
    ? hasWarung
      ? 'Ronda malam sudah mulai! Kopi item Mba Sri siap di Poskamling. Jangan lupa bunyikan kentongan 3x.'
      : 'Ronda malam sudah mulai di Poskamling! Jangan lupa bunyikan kentongan 3x ya.'
    : 'Sudah malam nih, tapi kita belum punya Poskamling buat ronda! Besok yuk bangun Poskamling RT dulu.';
  return {
    id: `grp_malam_${Date.now()}`,
    sender: "Pak Ja'i",
    senderRole: 'Grup WA RT 01',
    channel: 'grup_rt',
    text,
    timeText,
    unread: true,
  };
}
