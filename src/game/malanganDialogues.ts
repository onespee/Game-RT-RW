import type { PlayerPersonaKind } from './customCharacterStore';
import { AnyNpcId, DialogueChoice, DialogueNode, RoleId, WorldFacilities } from './types';

export interface MalanganArc {
  id: string;
  title: string;
  startNodeId: string;
  nodes: Record<string, DialogueNode>;
}

interface ArcContext {
  playerName: string;
  role: RoleId;
  personaKind?: PlayerPersonaKind | null;
  world: WorldFacilities;
}

const lastArcIndex = new Map<AnyNpcId, number>();

export function pickNextArc(npcId: AnyNpcId, arcs: MalanganArc[]): MalanganArc {
  if (arcs.length === 0) {
    throw new Error(`No arcs configured for ${npcId}`);
  }
  const prev = lastArcIndex.get(npcId);
  const next = prev === undefined ? Math.floor(Math.random() * arcs.length) : (prev + 1) % arcs.length;
  lastArcIndex.set(npcId, next);
  return arcs[next];
}

const GENERIC_PLAYER_NAMES = new Set([
  'bapak',
  'pak rt',
  'pak rt 01',
  'ibu',
  'mbak',
  'warga',
  'pemuda',
  'mahasiswa',
  'pemain',
  'player',
]);

const TITLE_PREFIX_RE = /^(mbah|nenek|eyang|simbah|pak|bapak|bu|buk|ibu|mbak|mas|sam|dik|adik|le|cak|mak)\b/i;

/**
 * Sapaan/awalan khas Malangan menyesuaikan karakter custom (.glb) yang sedang dipakai pemain,
 * atau peran jika memakai avatar standar:
 * - Nenek / Kakek (Eyang / Mbah): "Mbah"
 * - Ibu-ibu: "Buk"
 * - Bapak-bapak: "Bes" (dari kata Ebes)
 * - Anak perempuan / kecil: "Dik"
 * - Anak laki-laki: "Le"
 * - Pemudi: "Mbak"
 * - Pemuda: "Sam"
 */
export function getGreeting(role: RoleId, personaKind?: PlayerPersonaKind | null): string {
  if (personaKind === 'nenek' || personaKind === 'kakek') return 'Mbah';
  if (personaKind === 'ibu') return 'Buk';
  if (personaKind === 'bapak') return 'Bes';
  if (personaKind === 'anak') return 'Dik';
  if (personaKind === 'laki') return 'Le';
  if (personaKind === 'pemudi') return 'Mbak';
  if (personaKind === 'pemuda') return 'Sam';
  if (role === 'bapak' || role === 'pak_rt') return 'Bes';
  if (role === 'ibu') return 'Buk';
  if (role === 'mbak') return 'Mbak';
  return 'Sam';
}

export function formatPlayerAddress(
  role: RoleId,
  playerName: string,
  personaKind?: PlayerPersonaKind | null
): string {
  const clean = playerName.trim();
  const isGeneric = !clean || GENERIC_PLAYER_NAMES.has(clean.toLowerCase());
  const alreadyTitled = !isGeneric && TITLE_PREFIX_RE.test(clean);
  const sapaan = getGreeting(role, personaKind);

  if (sapaan === 'Bes') return 'Bes';
  if (alreadyTitled) return clean;
  if (isGeneric) return sapaan;
  if (sapaan === 'Le') return `Dik ${clean}`;
  return `${sapaan} ${clean}`;
}

function hubOption(label = 'Ngobrol topik liyane, yuk!', sapaan = ''): DialogueChoice {
  const greet = sapaan ? `Oyi ${sapaan}!` : 'Oyi!';
  return {
    id: `to_hub_${Math.random().toString(36).slice(2, 6)}`,
    tone: 'Tanya',
    label,
    playerLine: 'Eh, masih seru nih! Ngobrol topik liyane yuk?',
    responseLine: `${greet} Mumpung durung ladub, pilih topik berikutnya!`,
    npcMoodAfter: 'senang',
    delta: { guyub: 2 },
    nextNodeId: 'hub',
  };
}

function pamitOption(npcName: string, replyLine: string): DialogueChoice {
  return {
    id: `pamit_${Math.random().toString(36).slice(2, 6)}`,
    tone: 'Pamit',
    label: 'Oke sip, tak ngalup / lanjut muter dulu',
    playerLine: `Oke ${npcName}, maturnuwun obrolane! Tak lanjut muter sik ya.`,
    responseLine: replyLine,
    npcMoodAfter: 'senang',
    delta: { guyub: 2 },
  };
}

export function buildBuLolohArcs(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'loloh_oskab',
      title: 'Misteri Oskab Tanpa Pentol',
      startNodeId: 'l1_open',
      nodes: {
        l1_open: {
          id: 'l1_open',
          npcLine: `Oyi ${p}! Tahes? Sini-sini mendekat, tak kasih info hangat dari teras... Kemarin sore ada sing tuku oskab nang prapatan, pesennya aneh pol!`,
          choices: [
            {
              id: 'l1_c1',
              tone: 'Tanya',
              label: 'Pesen oskab kayak gimana emange Bu?',
              playerLine: 'Lho, pesen opo kok sampe heboh se-gang, Bu?',
              responseLine: 'Dia pesen oskab: gak pake mie, gak pake tahu, gak pake pentol! Cuma kuah sama bawang goreng tok!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 4 },
              nextNodeId: 'l1_mid',
            },
            {
              id: 'l1_c2',
              tone: 'Canda',
              label: '"Jangan-jangan pesenane Bu Loloh sendiri?"',
              playerLine: 'Hayo ngaku Bu... sing pesen itu Ibu dewe pas tanggal tua ya?',
              responseLine: 'Beh! Sembarangan ae nawak iki! *mesem malu* ...Ibu nek tanggal tua iku tuku pentol 2, kuah sak mangkok penuh, gak sampai tanpa pentol!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 8, ghibah: -6 },
              nextNodeId: 'l1_mid',
            },
          ],
        },
        l1_mid: {
          id: 'l1_mid',
          npcLine: 'Nah sing bikin aku penasaran sampe gak iso turu, bakul oskab-nya langsung bengong 10 detik, terus dia nanya balik: "Ini buat diminum atau buat nyiram tanaman?"',
          choices: [
            {
              id: 'l1_m1',
              tone: 'Canda',
              label: '"Itu kuah skincare alami Bu, lagi viral!"',
              playerLine: 'Bisa jadi itu tren baru Bu, kuah oskab buat uap muka biar glowing!',
              responseLine: 'Walah dalah! Pantesan pipine wong-wong kok seger, jebule bau kaldu sapi!',
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -5 },
              nextNodeId: 'l1_twist',
            },
            {
              id: 'l1_m2',
              tone: 'Sopan',
              label: '"Mungkin lagi pengen anget-anget tok Bu"',
              playerLine: 'Mungkin dia lagi flu atau pengen kuah anget tok Bu, kasian nek dirasani.',
              responseLine: `Hmph... bener juga sih ${p}. Kadang hawa Ngalam nek bengi adem pol, kuah tok wae wes kane!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -8 },
              nextNodeId: 'l1_twist',
            },
            {
              id: 'l1_m3',
              tone: 'Satir',
              label: '"Terus plat nomore sempet Ibu catat gak?"',
              playerLine: 'Hebat Bu! Terus laporan investigasi teras sudah sampe tahap plat nomor?',
              responseLine: 'Gak sempat rek, kesusu kucing lewat bawa kerupuk! Mata CCTV iki ya butuh istirahat to!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 9, ghibah: -6 },
              nextNodeId: 'l1_twist',
            },
          ],
        },
        l1_twist: {
          id: 'l1_twist',
          npcLine: `PLOT TWIST-E ${p}! Pas tak intip lagi dari balik pot kuping gajah... jebule dia tuku kuah tok buat ngasih makan kucing oren sing lagi demam! Aduh, ibu langsung merasa bersalah tipis-tipis.`,
          choices: [
            {
              id: 'l1_t1',
              tone: 'Sopan',
              label: 'Nah kan! Jangan suudzon dulu Bu',
              playerLine: 'Tuh kan Bu, untung gak langsung jadi headline grup WA!',
              responseLine: 'Iya rek, ampun! Besok-besok nek ada sing aneh, tak tanya langsung wae... sambil bawa gorengan!',
              npcMoodAfter: 'senang',
              delta: { guyub: 10, ghibah: -10 },
              nextNodeId: 'l1_end',
            },
            {
              id: 'l1_t2',
              tone: 'Canda',
              label: '"Kucingnya mbois pol, makanane oskab!"',
              playerLine: 'Waduh kucing kampung Dinoyo derajatnya naik, makane wes kuah oskab!',
              responseLine: `Oyi ${s}! Besok kucingku tak suruh antri nang prapatan juga ah, mbois tenan!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -5 },
              nextNodeId: 'l1_end',
            },
          ],
        },
        l1_end: {
          id: 'l1_end',
          npcLine: 'Wes ngono ae laporan investigasi teras hari ini. Ojo lali mampir lagi nek pengen update berita terhangat se-RT 01!',
          choices: [
            hubOption('Ada gosip konyol liyane gak Bu?', s),
            pamitOption('Bu Loloh', `Oyi ${s}, hati-hati di gang! Ojo sampe sandale kebalik maneh!`),
          ],
        },
      },
    },
    {
      id: 'loloh_sandal',
      title: 'Sidang Sandal Kebalik',
      startNodeId: 'l2_open',
      nodes: {
        l2_open: {
          id: 'l2_open',
          npcLine: `${p}, pernah gak sampeyan ngalami tragedi nasional versi teras? Pagi ini aku wes siap-siap mbois mau belanja... sampe prapatan baru sadar sandalku beda warna!`,
          choices: [
            {
              id: 'l2_c1',
              tone: 'Canda',
              label: '"Bilang aja itu limited edition Bu!"',
              playerLine: 'Santai Bu, bilang ae itu tren fashion Malang terbaru, kiri biru kanan ijo!',
              responseLine: 'Walah pinter juga kamu! Tadi tak jawab "iki style asimetris" nang Mba Sri, eh dia malah ngakak sampe sendok kopine nyemplung!',
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -5 },
              nextNodeId: 'l2_mid',
            },
            {
              id: 'l2_c2',
              tone: 'Tanya',
              label: 'Lho, terus Ibu balik lagi ke rumah?',
              playerLine: 'Terus Ibu balik ganti sandal, opo tetep gas belanja?',
              responseLine: 'Gak mungkin balik rek, gengsi! Wes terlanjur nyapa Pak Ja’i penuh wibawa!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 5 },
              nextNodeId: 'l2_mid',
            },
          ],
        },
        l2_mid: {
          id: 'l2_mid',
          npcLine: 'Sing paling kocak, pas aku jalan dengan gaya percaya diri... Pak Hasan malah nyamperin terus bilang: "Secara psikologi warna, kombinasi sandal Ibu mencerminkan semangat multitalenta!"',
          choices: [
            {
              id: 'l2_m1',
              tone: 'Canda',
              label: '"Pak Hasan emang nggak ada obatnya!"',
              playerLine: 'Wkwk sandal salah pasangan aja bisa jadi kuliah S3 kalau ketemu Pak Hasan!',
              responseLine: 'Lho iyo! Untung aku gak pake sandal jepit bolong, nanti bisa-bisa dibikin seminar soal sirkulasi udara telapak kaki!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -6 },
              nextNodeId: 'l2_end',
            },
            {
              id: 'l2_m2',
              tone: 'Sopan',
              label: '"Sing penting hati tetap kompak Bu"',
              playerLine: 'Wes gak opo-opo Bu, sandal boleh beda warna sing penting warga tetep akur.',
              responseLine: 'Aduh, kalimatmu kipa pol rek! Cocok iki tak pasang jadi status WA sore ini!',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -8 },
              nextNodeId: 'l2_end',
            },
          ],
        },
        l2_end: {
          id: 'l2_end',
          npcLine: `Besok nek kamu lihat aku pake sandal kembar lagi, tepuk tangan ya ${s} — itu berarti nyawaku wes ngumpul 100%!`,
          choices: [
            hubOption('Cerita lucu liyane dong Bu!', s),
            pamitOption('Bu Loloh', `Siap ${s}! Tahes ulales ya!`),
          ],
        },
      },
    },
    {
      id: 'loloh_tips',
      title: 'Tips Jadi Nawak Teladan',
      startNodeId: 'l3_open',
      nodes: {
        l3_open: {
          id: 'l3_open',
          npcLine: `${p}, menurut survei resmi ibu-ibu teras (responden: aku sama pot melati), ada 3 syarat biar kamu aman dari sorotan CCTV RT 01! Mau tau gak?`,
          choices: [
            {
              id: 'l3_c1',
              tone: 'Tanya',
              label: 'Mau banget! Apa tuh syaratnya Bu?',
              playerLine: 'Ajarin dong Bu, biar langkahku selalu mulus di gang ini!',
              responseLine: `Pertama: nek lewat teras wajib senyum 2 detik + sapa "oyi ${s}!". Ojo jalan nunduk kayak nyari koin seribuan!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 5, ghibah: -4 },
              nextNodeId: 'l3_step2',
            },
            {
              id: 'l3_c2',
              tone: 'Satir',
              label: '"Syarat keempat pasti bawa gorengan ya?"',
              playerLine: 'Jangan-jangan syarat utamanya bawa tahu isi hangat Bu?',
              responseLine: `SSST! Itu jalur VIP ${s}, gak ditulis di brosur resmi! Wkwk.`,
              npcMoodAfter: 'kaget',
              delta: { guyub: 9, ghibah: -6 },
              nextNodeId: 'l3_step2',
            },
          ],
        },
        l3_step2: {
          id: 'l3_step2',
          npcLine: 'Kedua: nek diajak ngobrol ibu-ibu, ojo langsung bilang "buru-buru". Bilang wae "siap Bu, habis ini ada rapat mendadak sama kulkas!". Lebih elegan!',
          choices: [
            {
              id: 'l3_s1',
              tone: 'Canda',
              label: '"Terus syarat ketiganya opo Bu?"',
              playerLine: 'Rapat sama kulkas itu cerdas pol! Syarat ketiganya opo nih?',
              responseLine: 'Ketiga: jaga kebersihan gang & bantuin Pak RT kalau ada kerja bakti. Soale nek gang resik, gosip juga ikut adem!',
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -7 },
              nextNodeId: 'l3_end',
            },
            {
              id: 'l3_s2',
              tone: 'Sopan',
              label: '"Siap dilaksanakan dengan sepenuh hati!"',
              playerLine: 'Noted Bu! Mulai sekarang tak praktekkan hebak!',
              responseLine: 'Mantap pol! Kamu langsung lulus predikat Nawak Teladan versi Teras!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -8 },
              nextNodeId: 'l3_end',
            },
          ],
        },
        l3_end: {
          id: 'l3_end',
          npcLine: 'Sertifikate besok tak cetak di kertas bungkus gorengan ya biar wangi! Wkwk.',
          choices: [
            hubOption('Balik ke obrolan tadi yuk Bu', s),
            pamitOption('Bu Loloh', `Oyi ${s}, semangat terus!`),
          ],
        },
      },
    },
  ];
}

export function buildBuNoraArcs(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'nora_ponakan',
      title: 'Ponakan Ibukota vs Dinoyo',
      startNodeId: 'n1_open',
      nodes: {
        n1_open: {
          id: 'n1_open',
          npcLine: `Oyi ${p}! Tampilanmu lumayan mbois hari ini... tapi ponakanku yang kerja nang ibukota kemarin baru beli gelas kopi yang bisa ngaduk sendiri lho!`,
          choices: [
            {
              id: 'n1_c1',
              tone: 'Canda',
              label: '"Di sini sendok juga bisa ngaduk sendiri Bu…"',
              playerLine: 'Hebat sih Bu, tapi di Dinoyo sendok kalau dipegang tangan ya muter sendiri kok!',
              responseLine: 'Beh! Kamu ini selalu punya jawaban konyol! *ngikik* Tapi iya juga sih, gak butuh ngecas USB segala.',
              npcMoodAfter: 'kaget',
              delta: { guyub: 8, ghibah: -6 },
              nextNodeId: 'n1_mid',
            },
            {
              id: 'n1_c2',
              tone: 'Tanya',
              label: 'Lho terus gelasnya gak pernah capek Bu?',
              playerLine: 'Wah canggih rek! Terus ponakan Ibu masih mau ngopi sasetan?',
              responseLine: 'Nah itu lucunya! Gelasnya mahal pol, tapi isinya tetep kopi sasetan dua ribuan yang digunting pake gigi!',
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -4 },
              nextNodeId: 'n1_mid',
            },
          ],
        },
        n1_mid: {
          id: 'n1_mid',
          npcLine: `Jujur ya ${s}, sebenernya ponakanku itu kangen berat sama suasana gang Dinoyo! Katanya di sana mau nyari udara adem & tetangga ramah itu susah, beda pol sama Ngalam.`,
          choices: [
            {
              id: 'n1_m1',
              tone: 'Sopan',
              label: 'Ajakin ngalup (pulang) ke Dinoyo Bu!',
              playerLine: 'Suruh ngalup ke Dinoyo aja Bu, di sini hawanya tahes & kopine kane!',
              responseLine: `Oyi ${s}! Katanya bulan depan mau pulang, aku sampai siapin kursi plastik paling estetik buat foto-foto!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -7 },
              nextNodeId: 'n1_twist',
            },
            {
              id: 'n1_m2',
              tone: 'Canda',
              label: '"Bilangin, di sini ada Bu Nora live streaming!"',
              playerLine: 'Kangen paling beratnya ya kangen diceritain Bu Nora tiap pagi to?',
              responseLine: 'Heh! Jangan salah, aku ini influencer resmi jalur RT 01! Followersku hebak warga satu gang!',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -4 },
              nextNodeId: 'n1_twist',
            },
          ],
        },
        n1_twist: {
          id: 'n1_twist',
          npcLine: 'Tapi ojo bilang siapa-siapa ya... kemarin aku nyoba bikin kopi pakai gelas estetik ponakanku, eh salah pencet tombol turbo! Busanya sampe nyiprat ke jilbab!',
          choices: [
            {
              id: 'n1_t1',
              tone: 'Canda',
              label: '"Jilbab rasa cappucino dong Bu!"',
              playerLine: 'Wkwk keren Bu, satu-satunya jilbab aroma latte se-Kecamatan Lowokwaru!',
              responseLine: 'Aduh ngakak sampe perut kram rek! Untung gak sempet upload story!',
              npcMoodAfter: 'senang',
              delta: { guyub: 10, ghibah: -6 },
              nextNodeId: 'n1_end',
            },
            {
              id: 'n1_t2',
              tone: 'Sopan',
              label: '"Yang penting Ibu tetep aman & hepi!"',
              playerLine: 'Walah hati-hati Bu, lain kali pake gelas plastik aja biar aman sentosa.',
              responseLine: 'Bener pol! Kipa tenan saranmu, gak bakal ada insiden busa melayang lagi.',
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -8 },
              nextNodeId: 'n1_end',
            },
          ],
        },
        n1_end: {
          id: 'n1_end',
          npcLine: 'Suer deh, ngobrol sama kamu bikin aku lupa mau flexing! Kipa ulales!',
          choices: [
            hubOption('Ada cerita ponakan / paket lagi gak Bu?', s),
            pamitOption('Bu Nora', `Monggo ${s}! Ojo lupa tetep mbois ya!`),
          ],
        },
      },
    },
    {
      id: 'nora_paket',
      title: 'Unboxing Paket Misteri',
      startNodeId: 'n2_open',
      nodes: {
        n2_open: {
          id: 'n2_open',
          npcLine: `${p}, tolong aku rek! Tadi pagi kurir nganter kardus guedhe banget ke depan rumahku. Aku udah deg-degan kirain dapat hadiah undian…`,
          choices: [
            {
              id: 'n2_c1',
              tone: 'Tanya',
              label: 'Lho terus isinya opo emange Bu?',
              playerLine: 'Wah seru nih! Isinya TV, blender, atau tas estetik Bu?',
              responseLine: 'Pas tak buka penuh semangat sambil rekaman unboxing... jebule cuma tutup panci sebiji yang bubble wrap-nya setebal kasur!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 6 },
              nextNodeId: 'n2_mid',
            },
            {
              id: 'n2_c2',
              tone: 'Canda',
              label: '"Jangan-jangan Ibu salah checkout pas ngantuk?"',
              playerLine: 'Hayo Bu, itu hasil scroll belanja tengah malem sambil merem ya?',
              responseLine: `Lho kok sampeyan tahu?! Jam 23:45 iku diskon-e menggoda pol ${s}, jariku jalan sendiri tanpa ijin otak!`,
              npcMoodAfter: 'kaget',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'n2_mid',
            },
          ],
        },
        n2_mid: {
          id: 'n2_mid',
          npcLine: 'Terus bubble wrap-nya aku simpen di ruang tamu. Eh pas siang, anak-anak gang lewat malah rebutan meletusin — bunyinya kayak mercon lebaran!',
          choices: [
            {
              id: 'n2_m1',
              tone: 'Canda',
              label: '"Buka wahana terapi anti-stres Bu!"',
              playerLine: 'Wah peluang usaha nih Bu: Rp 2.000 per meter bubble wrap buat hilangin stres!',
              responseLine: 'Genius! Bu Loloh pasti daftar paling depan tiap habis denger gosip meleset! Wkwk.',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'n2_end',
            },
            {
              id: 'n2_m2',
              tone: 'Sopan',
              label: '"Kardusnya bisa buat tempat mainan anak-anak"',
              playerLine: 'Lumayan kan Bu, gak rugi — kardus & bubble wrap-nya bikin anak-anak seneng.',
              responseLine: `Oyi ${s}! Hati adem, dompet tetap waras. Bulan depan aku janji puasa checkout tengah malem!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -7 },
              nextNodeId: 'n2_end',
            },
          ],
        },
        n2_end: {
          id: 'n2_end',
          npcLine: 'Kalau nanti kurir teriak "Pakeeet!", tolong tahan aku biar gak langsung lari bawa gunting ya!',
          choices: [
            hubOption('Ngobrol topik liyane yuk Bu!', s),
            pamitOption('Bu Nora', `Sip ${s}, salam mbois!`),
          ],
        },
      },
    },
    {
      id: 'nora_kafe',
      title: 'Kafe Impian Ala Dinoyo',
      startNodeId: 'n3_open',
      nodes: {
        n3_open: {
          id: 'n3_open',
          npcLine: `${p}, aku lagi punya ide brilian nih! Gimana kalau gang kita punya pojok kafe estetik… tapi menunya tetep gorengan sama wedang jahe?`,
          choices: [
            {
              id: 'n3_c1',
              tone: 'Canda',
              label: '"Nama menunya wajib dibikin mewah Bu!"',
              playerLine: 'Gas Bu! Tempe mendoan ganti nama jadi "Artisanal Crispy Soybean"!',
              responseLine: 'Wkwk keren pol! Terus es teh plastikan ganti nama jadi "Iced Amber Infusion in Eco-Pouch"! Harganya tetep Rp 3.000!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'n3_mid',
            },
            {
              id: 'n3_c2',
              tone: 'Tanya',
              label: 'Oskab sama kopi ireng dinamain opo Bu?',
              playerLine: 'Kira-kira kopi ireng Mba Sri dikasih nama bule apa ya?',
              responseLine: 'Kopi ireng tubruk jadi "Bold Javanese Midnight Shot"! Dijamin ponakanku langsung bangga!',
              npcMoodAfter: 'senang',
              delta: { guyub: 7 },
              nextNodeId: 'n3_mid',
            },
          ],
        },
        n3_mid: {
          id: 'n3_mid',
          npcLine: 'Eh tapi jangan bilang Mba Sri dulu ya, takutnya pas orang pesen "Crispy Tofu Filled With Botanical Greens" dia malah bingung nyari di dapur!',
          choices: [
            {
              id: 'n3_m1',
              tone: 'Canda',
              label: '"Mba Sri langsung balas: adanya tahu isi!"',
              playerLine: 'Bisa-bisa Mbak Sri jawab: "Tahu isi tok, botanical-nya masih di pasar Dinoyo!"',
              responseLine: 'Ngakak brutal aku! Bener pol, tetep bahasa khas Malang paling jujur & kane!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -6 },
              nextNodeId: 'n3_end',
            },
            {
              id: 'n3_m2',
              tone: 'Sopan',
              label: '"Yang penting nyaman buat kumpul warga"',
              playerLine: 'Mau nama mewah atau sederhana, sing penting warga bisa nongkrong guyub di sini.',
              responseLine: `Setuju pol ${s}! Itu esensi kafe sejati: murmer, adem, dan rame tawa!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -7 },
              nextNodeId: 'n3_end',
            },
          ],
        },
        n3_end: {
          id: 'n3_end',
          npcLine: 'Kapan-kapan kita grand opening pakai gunting pita rafia ya! Wkwk.',
          choices: [
            hubOption('Pilih topik obrolan liyane Bu!', s),
            pamitOption('Bu Nora', `Dadah ${s}, ojo lupa senyum estetik!`),
          ],
        },
      },
    },
  ];
}

export function buildPakJaiArcs(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'jai_kresek',
      title: 'Misteri Kresek Poskamling',
      startNodeId: 'j1_open',
      nodes: {
        j1_open: {
          id: 'j1_open',
          npcLine: `Oyi ${p}! Tahes? Bapak mau cerita pengalaman ronda paling bikin merinding sepanjang sejarah RT 01. Jam 01:30 malam, lampu agak kedip… tiba-tiba terdengar suara *kresek… kresek…*!`,
          choices: [
            {
              id: 'j1_c1',
              tone: 'Tanya',
              label: 'Waduh! Terus Bapak langsung bunyikan kentongan?',
              playerLine: 'Serem pol Bes! Langsung siap siaga bawa senter?',
              responseLine: 'Bapak langsung pegang senter, kuda-kuda silat tingkat 3, napas ditahan... tak sorot pelan ke bawah meja!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 5 },
              nextNodeId: 'j1_mid',
            },
            {
              id: 'j1_c2',
              tone: 'Canda',
              label: '"Palingan perut Bapak dewe laper jam segitu!"',
              playerLine: 'Jangan-jangan itu suara cacing perut Bapak minta mie goreng?',
              responseLine: `Heh! Perutku bunyinya "krucuk", gak "kresek" ${s}! Ini lebih misterius!`,
              npcMoodAfter: 'kaget',
              delta: { guyub: 7, ghibah: -4 },
              nextNodeId: 'j1_mid',
            },
          ],
        },
        j1_mid: {
          id: 'j1_mid',
          npcLine: 'Pas senter nyala... mata dua biji mengkilap! Aku wes siap teriak "Waspada!" — eh ternyata yang nongol kucing belang lagi sibuk ngeluarin tempe mendoan dari kresek!',
          choices: [
            {
              id: 'j1_m1',
              tone: 'Canda',
              label: '"Kucingnya maling gorengan profesional Bes!"',
              playerLine: 'Wkwk plot twist terbaik se-Ngalam! Terus tempenya berhasil diselamatkan?',
              responseLine: `Gak osi ${s}! Dia lari zig-zag kayak pemain bola, sempat noleh sekali seolah bilang "maturnuwun ya Bes, kane pol!".`,
              npcMoodAfter: 'senang',
              delta: { guyub: 10, ghibah: -6 },
              nextNodeId: 'j1_twist',
            },
            {
              id: 'j1_m2',
              tone: 'Sopan',
              label: '"Untung cuma kucing, kampung tetap aman"',
              playerLine: 'Syukurlah Bes, berarti keamanan Dinoyo masih terjaga 100%!',
              responseLine: `Oyi ${s}! Cuma gorengan Bapak doang yang jadi korban perjuangan.`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -7 },
              nextNodeId: 'j1_twist',
            },
          ],
        },
        j1_twist: {
          id: 'j1_twist',
          npcLine: 'Besok malemnya tak siapin piring kecil khusus di pojok pos. Eh sekarang kucing itu malah ikut duduk ronda sampe jam 2 pagi! Jadi satgas keamanan berbulu!',
          choices: [
            {
              id: 'j1_t1',
              tone: 'Canda',
              label: '"Jangan lupa didaftarin di grup WA RT Bes!"',
              playerLine: 'Mantap pol! Kasih jabatan Ketua Divisi Pengaman Tempe ya Bes!',
              responseLine: `Wkwk oyi ${s}! Namanya tak kasih "Si Oren Ongis"! Ulales setia di pos!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -6 },
              nextNodeId: 'j1_end',
            },
            {
              id: 'j1_t2',
              tone: 'Sopan',
              label: '"Mulai besok gorengannya dibungkus rapat"',
              playerLine: 'Sip Bes, berarti habis ini aman — kucing ikut jaga, warga makin tenang.',
              responseLine: 'Jos gandos! Nanti malem mampir ya, kopi ireng nunggu!',
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -6 },
              nextNodeId: 'j1_end',
            },
          ],
        },
        j1_end: {
          id: 'j1_end',
          npcLine: 'Begitulah kisah ronda Bapak. Seram di awal, bikin laper di akhir!',
          choices: [
            hubOption('Cerita poskamling liyane dong Bes!', s),
            pamitOption('Bes', `Oyi ${s}! Salam satu jiwa, jaga kesehatan!`),
          ],
        },
      },
    },
    {
      id: 'jai_catur',
      title: 'Taktik Catur Grandmaster Gang',
      startNodeId: 'j2_open',
      nodes: {
        j2_open: {
          id: 'j2_open',
          npcLine: `Eh ${p}, kamu tahu gak? Bapak ini sebenarnya punya rekor tak terkalahkan main catur di poskamling selama 3 minggu berturut-turut!`,
          choices: [
            {
              id: 'j2_c1',
              tone: 'Tanya',
              label: 'Wah keren! Lawannya siapa aja Pak?',
              playerLine: 'Mantap pol Pak! Siapa aja yang sudah takluk?',
              responseLine: '*batuk kecil* ...ya... itu... lawannya Bapak sendiri, tangan kanan lawan tangan kiri! Tangan kiri kadang lupa strategi!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 8, ghibah: -5 },
              nextNodeId: 'j2_mid',
            },
            {
              id: 'j2_c2',
              tone: 'Satir',
              label: '"Lah semalem bukannya kalah sama anak kost?"',
              playerLine: 'Kata Mbak Sri semalem skakmat gara-gara ngantuk, Bes?',
              responseLine: 'SSST! Ojo keras-keras! Itu namanya taktik mengalah demi mempererat persaudaraan dengan mahasiswa baru!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 10, ghibah: -6 },
              nextNodeId: 'j2_mid',
            },
          ],
        },
        j2_mid: {
          id: 'j2_mid',
          npcLine: 'Rahasia catur Bapak itu cuma satu: setiap kali langkah terancam, langsung tawarin lawan gorengan atau kopi panas. Konsentrasinya pasti langsung buyar!',
          choices: [
            {
              id: 'j2_m1',
              tone: 'Canda',
              label: '"Itu mah jurus pengalih perhatian Bes!"',
              playerLine: 'Wkwk bukan gambit menteri, itu namanya Gambit Tahu Isi!',
              responseLine: `Oyi ${s}! Di Balai RT kita, Gambit Tahu Isi selalu lebih ampuh daripada strategi Eropa!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'j2_end',
            },
            {
              id: 'j2_m2',
              tone: 'Sopan',
              label: '"Nanti tak tantang main di Balai RT Bes!"',
              playerLine: 'Kapan-kapan kita tanding sehat di Balai RT ya Bes, sambil ngopi!',
              responseLine: 'Siap ladub! Tapi ojo bawa tempe mendoan dulu, nanti Bapak malah fokus makan!',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -6 },
              nextNodeId: 'j2_end',
            },
          ],
        },
        j2_end: {
          id: 'j2_end',
          npcLine: 'Catur boleh kalah, sing penting kopi tetap penuh & nawak tetap guyub!',
          choices: [
            hubOption('Ngobrol topik liyane yuk Bes!', s),
            pamitOption('Bes', `Sip ${s}! Tahes selalu ya!`),
          ],
        },
      },
    },
    {
      id: 'jai_kentongan',
      title: 'Filosofi Kopi & Kentongan',
      startNodeId: 'j3_open',
      nodes: {
        j3_open: {
          id: 'j3_open',
          npcLine: `${p}, banyak anak muda ngira kentongan itu cuma buat ronda tok. Padahal di Dinoyo, irama pukulan kentongan itu punya arti dalam lho!`,
          choices: [
            {
              id: 'j3_c1',
              tone: 'Tanya',
              label: 'Ajarin kode kentongannya Pak!',
              playerLine: 'Opo aja artinya Pak? Biar gak salah pukul!',
              responseLine: 'Tek-tek-tek pelan: kampung aman, kopi wes panas. Tek-tek cepet: ada kucing lagi nginceng jemuran kerupuk!',
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -3 },
              nextNodeId: 'j3_mid',
            },
            {
              id: 'j3_c2',
              tone: 'Canda',
              label: '"Kalau bunyi dangdut artinya opo Pak?"',
              playerLine: 'Nek Bapak mukulnya pake irama koplo, itu tandanya opo?',
              responseLine: 'Itu tandanya Bapak wes mulai bosan nunggu warga gak nongol-nongol! Langsung bikin konser mini di poskamling!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'j3_mid',
            },
          ],
        },
        j3_mid: {
          id: 'j3_mid',
          npcLine: 'Terus filosofi kopi ireng poskamling: meski rasanya pahit, kalau diminum rame-rame sambil guyon, hidup langsung kerasa manis & kipa!',
          choices: [
            {
              id: 'j3_m1',
              tone: 'Sopan',
              label: '"Wah puitis pol Bapak malam ini!"',
              playerLine: 'Beh dalem tenan filosofine Pak! Layak ditulis nang gapura!',
              responseLine: `Wkwk bisa ae kamu ${s}! Itu efek minum dua gelas kopi sebelum jam sembilan!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -8 },
              nextNodeId: 'j3_end',
            },
            {
              id: 'j3_m2',
              tone: 'Canda',
              label: '"Atau gara-gara gulanya lupa dimasukin Bes?"',
              playerLine: 'Hayo jujur Bes, pahit itu karena filosofi atau Mbak Sri lupa ngasih gula?',
              responseLine: 'Aduh ketahuan! Tadi sore aku bilang "gula tipis", dikasih cuma tiga butir pasir doang!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 8, ghibah: -4 },
              nextNodeId: 'j3_end',
            },
          ],
        },
        j3_end: {
          id: 'j3_end',
          npcLine: 'Wes pokoke kampung aman, kopi kane, warga tahes! Mantap!',
          choices: [
            hubOption('Pilih topik liyane Bes!', s),
            pamitOption('Bes', `Oyi ${s}, ati-ati nang gang!`),
          ],
        },
      },
    },
  ];
}

export function buildPakHasanArcs(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'hasan_kerupuk',
      title: 'Disertasi Jemuran Kerupuk',
      startNodeId: 'h1_open',
      nodes: {
        h1_open: {
          id: 'h1_open',
          npcLine: `Kebetulan lewat ${p}! Saya baru menyelesaikan riset mikro tingkat RT: "Korelasi antara kecepatan angin sore Dinoyo dengan tingkat renyahnya kerupuk di tampah!"`,
          choices: [
            {
              id: 'h1_c1',
              tone: 'Tanya',
              label: 'Wih serius Pak? Gimana hasilnya?',
              playerLine: 'Hasil risetnya gimana nih Pak Profesor?',
              responseLine: 'Kesimpulan awal: kerupuk paling renyah pada jam 13:17… tapi potensi hilang dicomot anak lewat meningkat 84% pada jam 13:20!',
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -4 },
              nextNodeId: 'h1_mid',
            },
            {
              id: 'h1_c2',
              tone: 'Canda',
              label: '"Yang nyomot 84% itu Bapak sendiri kan?"',
              playerLine: 'Ngaku aja Pak, metode "sampling" Bapak pasti ngabisin setengah tampah!',
              responseLine: 'Ehem… dalam sains itu disebut *quality control*! Gak boleh langsung nuduh sebelum baca lampiran halaman 12!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'h1_mid',
            },
          ],
        },
        h1_mid: {
          id: 'h1_mid',
          npcLine: 'Masalah utamanya tinggal satu variabel eksternal: ayam tetangga sebelah! Dia gak bisa baca grafik pertumbuhan kerupuk dan langsung melakukan "audit lapangan".',
          choices: [
            {
              id: 'h1_m1',
              tone: 'Canda',
              label: '"Kasih tulisan DILARANG AUDIT Pak!"',
              playerLine: 'Pasang spanduk kecil di samping tampah: "Kerupuk Dalam Tahap Pengamatan Ilmiah"!',
              responseLine: 'Brilian! Tapi saya kuatir ayamnya malah ngira itu menu promo prasmanan!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'h1_end',
            },
            {
              id: 'h1_m2',
              tone: 'Sopan',
              label: '"Kalau gitu tak bantuin jagain tampah Pak"',
              playerLine: 'Tenang Pak, sambil keliling kampung nanti saya pantauin kerupuknya.',
              responseLine: 'Luar biasa! Itu namanya sinergi warga berbasis data & empati kerupuk!',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -7 },
              nextNodeId: 'h1_end',
            },
          ],
        },
        h1_end: {
          id: 'h1_end',
          npcLine: 'Besok kalau risetnya terbit di Jurnal Dinding Balai RT, kamu saya cantumkan sebagai kontributor kehormatan!',
          choices: [
            hubOption('Denger teori kocak lainnya Bes!', s),
            pamitOption('Bes', `Oyi ${s}! Tetap kritis dan tahes selalu!`),
          ],
        },
      },
    },
    {
      id: 'hasan_gorengan',
      title: 'Aerodinamika Gorengan',
      startNodeId: 'h2_open',
      nodes: {
        h2_open: {
          id: 'h2_open',
          npcLine: `${p}, pernah mikir gak kenapa gorengan Mba Sri yang baru diangkat dari wajan selalu terasa 3x lebih kane pas dimakan sambil berdiri di samping gerobak?`,
          choices: [
            {
              id: 'h2_c1',
              tone: 'Tanya',
              label: 'Pasti ada teori ilmiahnya nih Pak?',
              playerLine: 'Jelasin dong Pak, kenapa bisa beda rasanya?',
              responseLine: 'Karena faktor *heat-transfer* dan *social vibe*! Suhu optimal 62 derajat Celsius dikali suara ngobrol tetangga = kebahagiaan maksimal!',
              npcMoodAfter: 'senang',
              delta: { guyub: 6 },
              nextNodeId: 'h2_mid',
            },
            {
              id: 'h2_c2',
              tone: 'Canda',
              label: '"Itu karena makannya belum sempet dibayar Pak!"',
              playerLine: 'Atau jangan-jangan nikmat karena masih dihitung "nyicip" dulu?',
              responseLine: 'Astagfirullah! Fitnah ilmiah itu! Saya selalu bayar lunas — kecuali kemarin pas dompetnya lupa di saku celana satunya!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'h2_mid',
            },
          ],
        },
        h2_mid: {
          id: 'h2_mid',
          npcLine: 'Dan aturan emasnya: cabai rawit ijo gak boleh dipatahkan terlalu cepat. Harus ada jeda 2 gigitan demi keseimbangan rasa yang hakiki!',
          choices: [
            {
              id: 'h2_m1',
              tone: 'Canda',
              label: '"Bapak cocok jadi Menteri Pergorengan RI!"',
              playerLine: 'Fix Pak, disertasi Bapak ini paling berguna sepanjang sejarah Dinoyo!',
              responseLine: 'Hahaha maturnuwun! Kampanye saya simpel: gorengan renyah merata, cabai ijo melimpah untuk hebak warga!',
              npcMoodAfter: 'senang',
              delta: { guyub: 10, ghibah: -6 },
              nextNodeId: 'h2_end',
            },
            {
              id: 'h2_m2',
              tone: 'Sopan',
              label: '"Kapan-kapan praktik langsung di warung Pak!"',
              playerLine: 'Siap Pak, ilmunya langsung saya praktekkan waktu mampir warung Mba Sri!',
              responseLine: `Oyi ${s}! Praktik lapangan adalah inti dari pembelajaran sejati!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -6 },
              nextNodeId: 'h2_end',
            },
          ],
        },
        h2_end: {
          id: 'h2_end',
          npcLine: 'Ingat: ilmu boleh tinggi, tapi tempe mendoan tetap jangan sampai hangus!',
          choices: [
            hubOption('Ada analisa lucu liyane Bes?', s),
            pamitOption('Bes', `Sip ${s}! Selamat beraktivitas!`),
          ],
        },
      },
    },
    {
      id: 'hasan_parkir',
      title: 'Strategi Kampung Mbois Abad 21',
      startNodeId: 'h3_open',
      nodes: {
        h3_open: {
          id: 'h3_open',
          npcLine: `Menurut analisa tata ruang saya ${p}, satu-satunya hal yang bikin gang Dinoyo makin mbois abad 21 itu bukan gedung tinggi… tapi parkir motor yang gak bikin tetangga harus senam salto pas lewat!`,
          choices: [
            {
              id: 'h3_c1',
              tone: 'Canda',
              label: '"Emang ada yang salto lewat gang Pak?"',
              playerLine: 'Wkwk parah amat Pak sampai senam salto?',
              responseLine: 'Kemarin saya bawa galon air, mau lewat sela-sela dua motor malah harus jalan miring kayak kepiting! Pinggang saya langsung ngeluh!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'h3_mid',
            },
            {
              id: 'h3_c2',
              tone: 'Sopan',
              label: '"Bener Pak, saling pengertian itu kuncinya"',
              playerLine: 'Setuju banget Pak, kalau parkir rapi semua warga lewatnya nyaman.',
              responseLine: 'Nah itu dia! Kalau warga guyub & rapi, tanpa papan peringatan pun gang kita langsung kipa!',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -7 },
              nextNodeId: 'h3_mid',
            },
          ],
        },
        h3_mid: {
          id: 'h3_mid',
          npcLine: 'Oh iya, minggu depan saya juga siap memimpin rapat evaluasi pengecatan gapura… untuk bagian pegang kuas, pinggang saya masih tahap pemulihan pasca-insiden kepiting galon tadi!',
          choices: [
            {
              id: 'h3_m1',
              tone: 'Satir',
              label: '"Bapak jagonya rapat, bagian kuas menghilang!"',
              playerLine: 'Halah Pak, alasan kepiting galon itu taktik halus biar gak kena cipratan cat!',
              responseLine: 'Eh ketahuan! *garuk kepala* Baiklah, saya pegang ember cat sama kipas angin dulu deh biar adil!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 10, ghibah: -7 },
              nextNodeId: 'h3_end',
            },
            {
              id: 'h3_m2',
              tone: 'Sopan',
              label: '"Gak opo Pak, Bapak bagian semangat aja!"',
              playerLine: 'Aman Pak, Bapak bagian kasih instruksi & doa biar cepat beres!',
              responseLine: 'Wah kamu pengertian pol! Itu baru manajemen warga modern!',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -6 },
              nextNodeId: 'h3_end',
            },
          ],
        },
        h3_end: {
          id: 'h3_end',
          npcLine: 'Sinergi jalan terus, kampung makin kipa ulales!',
          choices: [
            hubOption('Ngobrol topik liyane Bes!', s),
            pamitOption('Bes', `Oyi ${s}, lanjut keliling ya!`),
          ],
        },
      },
    },
  ];
}

export function buildMbaSriBanterNodes(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'sri_pesanan',
      title: 'Curhat Pelanggan Ajaib',
      startNodeId: 's1_open',
      nodes: {
        s1_open: {
          id: 's1_open',
          npcLine: `Walah ${p}, sini tak ceritain pesanan paling ajaib hari ini! Tadi ada mahasiswa halokes baru mampir, pesen: "Mbak, es teh anget, gulanya dipisah, tapi jangan terlalu dingin ya!"`,
          choices: [
            {
              id: 's1_c1',
              tone: 'Canda',
              label: '"Itu pesen minuman apa teka-teki silang?"',
              playerLine: 'Wkwk "es teh anget" itu gimana cara bikinnya Mba?!',
              responseLine: 'Aku sampe mikir keras! Akhirnya tak kasih teh tawar biasa + es batu sebiji di tutup gelas! Dia malah bilang "makasih Mba, aesthetic!"',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -5 },
              nextNodeId: 's1_mid',
            },
            {
              id: 's1_c2',
              tone: 'Tanya',
              label: 'Ada pelanggan lain yang lebih konyol lagi?',
              playerLine: 'Waduh kocak pol! Masih ada lagi gak Mba?',
              responseLine: 'Ada! Pak Hasan pesen kopi ireng "yang gak terlalu item". Lah emang kopi dikasih tip-ex opo?!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 8, ghibah: -4 },
              nextNodeId: 's1_mid',
            },
          ],
        },
        s1_mid: {
          id: 's1_mid',
          npcLine: `Untung jualan di Dinoyo itu rame & seru ${s}! Mau secapek apa pun, denger lawakan warga pas sore langsung ilang pegelnya!`,
          choices: [
            {
              id: 's1_m1',
              tone: 'Sopan',
              label: '"Warung Mbak Sri memang paling kane!"',
              playerLine: 'Kopi enak, cerita seru, pantesan hebak warga betah di sini!',
              responseLine: 'Alhamdulillah, maturnuwun rek! Kamu emang nawak paling manis — gak usah nambah gula lagi!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -7 },
              nextNodeId: 's1_end',
            },
            {
              id: 's1_m2',
              tone: 'Canda',
              label: '"Bikin promo: pesan aneh bonus senyuman!"',
              playerLine: 'Pasang papan Mbak: "Pesanan nyeleneh bebas, harga tetap harga nawak!"',
              responseLine: `Wkwk oyi ${s}! Nanti tak tambah syarat: dilarang pesen es teh rasa nasi pecel!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -5 },
              nextNodeId: 's1_end',
            },
          ],
        },
        s1_end: {
          id: 's1_end',
          npcLine: 'Mau lanjut ngobrol atau sekalian pesen minum hangat dulu nih?',
          choices: [
            hubOption('Balik ke menu & obrolan warung!', s),
            pamitOption('Mbak Sri', `Oyi ${s}, mampir lagi nek haus atau bosen ya!`),
          ],
        },
      },
    },
    {
      id: 'sri_resep',
      title: 'Tebak Resep Kopi Kane',
      startNodeId: 's2_open',
      nodes: {
        s2_open: {
          id: 's2_open',
          npcLine: `Ssst ${p}, banyak yang nanya kenapa kopi irengku aromanya bisa bikin Pak Ja'i langsung melek dari ujung gang! Mau nebak bahan rahasianya?`,
          choices: [
            {
              id: 's2_c1',
              tone: 'Canda',
              label: '"Pasti dicampur doa ibu-ibu teras ya?"',
              playerLine: 'Rahasianya pasti diaduk pakai gosip hangat biar cepat larut!',
              responseLine: 'Wkwk gak sampai gosip rek, nanti pahit! Rahasianya simpel: airnya beneran mendidih + ngaduknya sambil bersiul lagu lawas!',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -5 },
              nextNodeId: 's2_mid',
            },
            {
              id: 's2_c2',
              tone: 'Tanya',
              label: 'Pake biji kopi khusus dari gunung ya Mba?',
              playerLine: 'Kopi pilihan khas Malang apa nih Mba?',
              responseLine: `Oyi ${s}, kopi lokal Malang asli! Ditambah sejumput garam tipis biar rasanya makin mantap & gak bikin eneg.`,
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -3 },
              nextNodeId: 's2_mid',
            },
          ],
        },
        s2_mid: {
          id: 's2_mid',
          npcLine: 'Eh kemarin aku nyoba eksperimen ngasih nama keren: "Kopi Cinta Dinoyo". Eh Bu Loloh langsung nyeletuk: "Sri, itu yang bikin pusing kopi opo cintane?"',
          choices: [
            {
              id: 's2_m1',
              tone: 'Canda',
              label: '"Dua-duanya kalau kurang gula ya pusing!"',
              playerLine: 'Jawab aja Mba: dua-duanya bikin melek sampe subuh!',
              responseLine: 'Hahaha pas banget! Kamu cocok jadi copywriter warungku nih!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 's2_end',
            },
            {
              id: 's2_m2',
              tone: 'Sopan',
              label: '"Yang penting rasanya juara se-RT 01!"',
              playerLine: 'Nama opo wae tetep laris Mba, warga wes hafal enaknya!',
              responseLine: `Aamiin, sehat selalu ya ${s}! Semoga rezekimu juga lancar!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -7 },
              nextNodeId: 's2_end',
            },
          ],
        },
        s2_end: {
          id: 's2_end',
          npcLine: 'Nah, balik ke obrolan warung atau mau pamit dulu?',
          choices: [
            hubOption('Balik ke menu & obrolan warung!', s),
            pamitOption('Mbak Sri', `Monggo ${s}, ati-ati nang gang!`),
          ],
        },
      },
    },
  ];
}

export function buildPakRtBanterNodes(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'rt_santai',
      title: 'Curhat Kocak Pak RT',
      startNodeId: 'r1_open',
      nodes: {
        r1_open: {
          id: 'r1_open',
          npcLine: `Oyi ${p}! Duduk bentar yuk, Pak RT mau curhat tipis. Pagi tadi di grup WA RT ada 147 pesan belum terbaca — kirain darurat… ternyata warga debat serius!`,
          choices: [
            {
              id: 'r1_c1',
              tone: 'Tanya',
              label: 'Debat serius soal apa emangnya Pak RT?',
              playerLine: 'Waduh 147 pesan! Debat soal lampu jalan atau jadwal ronda Pak?',
              responseLine: 'Bukan rek! Debat panas soal: "Bubur ayam enaknya diaduk apa gak diaduk, sama tahu isi enaknya dimakan dari ujung atau tengah!"',
              npcMoodAfter: 'kaget',
              delta: { guyub: 8, ghibah: -5 },
              nextNodeId: 'r1_mid',
            },
            {
              id: 'r1_c2',
              tone: 'Canda',
              label: '"Pasti ada yang ngirim stiker jempol 50 kali!"',
              playerLine: 'Biasanya Pak, yang 100 pesan itu stiker "Selamat Pagi" bunga mawar!',
              responseLine: 'Aduh tepat sasaran! Ditambah 47 pesan debat bubur diaduk! Aku sampai bingung harus keluarin surat edaran apa!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -6 },
              nextNodeId: 'r1_mid',
            },
          ],
        },
        r1_mid: {
          id: 'r1_mid',
          npcLine: 'Akhirnya saya bikin solusi diplomatis khas RT 01: "Diaduk atau nggak, sing penting bayar, dibagi tetangga kalau banyak, dan jangan lupa buang plastiknya di tempat sampah!"',
          choices: [
            {
              id: 'r1_m1',
              tone: 'Canda',
              label: '"Langsung kasih hadiah Nobel Perdamaian Bubur!"',
              playerLine: 'Beh bijak pol Pak RT! Layak jadi Walikota Jalur Kuliner!',
              responseLine: `Wkwk bisa ae kamu ${s}! Untung warga langsung kirim stiker jempol semua, grup kembali adem!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 10, ghibah: -8 },
              nextNodeId: 'r1_end',
            },
            {
              id: 'r1_m2',
              tone: 'Sopan',
              label: '"Pak RT memang sabar luar biasa!"',
              playerLine: 'Salute Pak RT, ngurus warga se-kocak ini tetap tenang & guyub!',
              responseLine: `Maturnuwun ${s}! Justru karena warga hebak ceria gini, jadi Pak RT gak pernah bosen!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -9 },
              nextNodeId: 'r1_end',
            },
          ],
        },
        r1_end: {
          id: 'r1_end',
          npcLine: `Gimana ${s}, mau cek tugas kampung atau lanjut jalan?`,
          choices: [
            hubOption('Balik ke menu Pak RT', s),
            pamitOption('Bes', `Oyi ${s}, tahes ulales ya! Kalau butuh tugas langsung sapa aku!`),
          ],
        },
      },
    },
  ];
}

export function buildSamNdutArcs(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'ndut_kuah',
      title: 'Rahasia Kuah Balungan',
      startNodeId: 'sn1_open',
      nodes: {
        sn1_open: {
          id: 'sn1_open',
          npcLine: `Oyi ${p}! Mampir sini ta, kuah bakso baru mendidih nih! Baunya sampe bikin kucing kampung antre rapi!`,
          choices: [
            {
              id: 'sn1_c1',
              tone: 'Tanya',
              label: 'Apa rahasia kuah bakso sampe harum pol?',
              playerLine: 'Wangi banget Sam Ndut! Rahasia bumbune apa sih?',
              responseLine: 'Balungan sapi direbus 4 jam, bawang putih goreng utuh, plus satu rahasia utama: ngudeknya sambil nyanyi biar kuahnya ikhlas!',
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -3 },
              nextNodeId: 'sn1_mid',
            },
            {
              id: 'sn1_c2',
              tone: 'Satir',
              label: '"Pantes panci sampe beruap kayak lokomotif!"',
              playerLine: 'Wkwk pantas uap gerobaknya kelihatan dari gang sebelah Sam!',
              responseLine: `Haha iya ${s}, iku tanda kuah seger & siap diserbu warga kelaparan!`,
              npcMoodAfter: 'kaget',
              delta: { guyub: 5, ghibah: -2 },
              nextNodeId: 'sn1_mid',
            },
          ],
        },
        sn1_mid: {
          id: 'sn1_mid',
          npcLine: `Eh ${s}, kemarin ada pembeli aneh minta mie, bihun, tahu, siomay, dan pentol semuanya dipisah 5 kantong. Kayak mau praktikum kimia!`,
          choices: [
            {
              id: 'sn1_m1',
              tone: 'Sopan',
              label: '"Sabar Sam, rejeki gak kemana!"',
              playerLine: 'Yang penting dibayar lunas kan Sam, bonus doa laris manis!',
              responseLine: `Bener pol ${s}! Gara-gara kamu nyemangati, nanti kalau lewat aku kasih bonus siomay goreng!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -4 },
              nextNodeId: 'sn1_end',
            },
            {
              id: 'sn1_m2',
              tone: 'Tanya',
              label: '"Enakan bakso kuah apa bakso bakar?"',
              playerLine: 'Kalau menurut juragannya sendiri, enakan bakso kuah apa bakar nih?',
              responseLine: 'Siang panas? Bakso kuah pedes! Sore mendung? Bakso bakar manis pedas! Dua-duanya wajib masuk perut!',
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -3 },
              nextNodeId: 'sn1_end',
            },
          ],
        },
        sn1_end: {
          id: 'sn1_end',
          npcLine: `Oke ${s}, monggo kalau mau ngobrol lagi atau lanjut keliling kampung!`,
          choices: [
            hubOption('Bahasa bakso liyane, Sam!', s),
            pamitOption('Sam Ndut', `Oyi ${s}, laris-manis & tahes terus ya!`),
          ],
        },
      },
    },
    {
      id: 'ndut_sambel',
      title: 'Tragedi Sambel 6 Sendok',
      startNodeId: 'sn2_open',
      nodes: {
        sn2_open: {
          id: 'sn2_open',
          npcLine: `Waduh ${p}, tadi pagi ada anak kost baru pesen bakso, sambelnya minta 6 sendok penuh! Aku sampe keringet dingin ngeliatnya!`,
          choices: [
            {
              id: 'sn2_c1',
              tone: 'Tanya',
              label: 'Terus habis dimakan gak Sam?',
              playerLine: 'Weh nekat pol! Habis dimakan tuh kuah lava?',
              responseLine: 'Habis setengah mangkok, mukanya merah kayak lampu rem, langsung beli es teh 3 gelas di Warung Mbak Sri!',
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -2 },
              nextNodeId: 'sn2_end',
            },
            {
              id: 'sn2_c2',
              tone: 'Sopan',
              label: '"Anak Malang memang tahan pedas, Sam!"',
              playerLine: 'Biasa Sam, kalau belum nangis makan bakso katanya belum mantap.',
              responseLine: `Wkwk bener ${s}! Tapi tetep aja lambung harus dijaga biar kuat bangun kampung!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -4 },
              nextNodeId: 'sn2_end',
            },
          ],
        },
        sn2_end: {
          id: 'sn2_end',
          npcLine: `Mau ngobrol lagi atau lanjut jalan ${s}?`,
          choices: [
            hubOption('Cek cerita gerobak lain', s),
            pamitOption('Sam Ndut', `Siap ${s}, ati-ati di jalan!`),
          ],
        },
      },
    },
  ];
}

export function buildMbakTikaArcs(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'tika_skripsi',
      title: 'Drama Skripsi & Dosen',
      startNodeId: 'mt1_open',
      nodes: {
        mt1_open: {
          id: 'mt1_open',
          npcLine: `Halo ${p}! Lagi jalan santai juga? Aku baru kelar revisi bab 4 nih, kepala rasanya kayak browser kebuka 47 tab!`,
          choices: [
            {
              id: 'mt1_c1',
              tone: 'Sopan',
              label: 'Semangati biar cepat lulus',
              playerLine: 'Semangat Mbak Tika! Sedikit lagi wisuda & bebas revisi!',
              responseLine: `Aamiin makasih banyak ${s}! Semoga dosen pembimbingku nggak tiba-tiba bilang "kurang satu lagi ya" pas udah mau ACC!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -4 },
              nextNodeId: 'mt1_mid',
            },
            {
              id: 'mt1_c2',
              tone: 'Satir',
              label: '"Revisi kok awet kayak cicilan?"',
              playerLine: 'Wkwk bab 4 itu emang plot twist terpanjang di kehidupan mahasiswa ya Mbak!',
              responseLine: 'Iya bener! Daftar pustaka aja rasanya udah bisa dijadiin novel 3 jilid!',
              npcMoodAfter: 'kaget',
              delta: { guyub: 6, ghibah: -2 },
              nextNodeId: 'mt1_mid',
            },
          ],
        },
        mt1_mid: {
          id: 'mt1_mid',
          npcLine: `Btw ${s}, pas aku lagi presentasi online tadi, WiFi kost tiba-tiba ngadat pas giliran ngomong kesimpulan. Malu banget tapi lucu!`,
          choices: [
            {
              id: 'mt1_m1',
              tone: 'Sopan',
              label: '"Klasik pol, langsung alasan jaringan!"',
              playerLine: 'Tenang Mbak, jurus "maaf suara saya terputus" selalu ampuh!',
              responseLine: `Haha iya ${s}! Untung dosennya baik, langsung ketawa dan minta dilanjut lewat chat!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -3 },
              nextNodeId: 'mt1_end',
            },
          ],
        },
        mt1_end: {
          id: 'mt1_end',
          npcLine: `Makasih udah dengerin curhatku ya ${s}! Mau bahas topik lain?`,
          choices: [
            hubOption('Ngobrol topik anak kost lain', s),
            pamitOption('Mbak Tika', `Dadah ${s}, semoga harimu menyenangkan ya!`),
          ],
        },
      },
    },
    {
      id: 'tika_senja',
      title: 'Kopi Susu & Langit Senja',
      startNodeId: 'mt2_open',
      nodes: {
        mt2_open: {
          id: 'mt2_open',
          npcLine: `Eh ${p}, lihat deh suasana kampung kita! Pohonnya makin rindang, kalau sore gini estetik banget buat foto-foto!`,
          choices: [
            {
              id: 'mt2_c1',
              tone: 'Sopan',
              label: 'Ajak jaga keindahan kampung bareng',
              playerLine: 'Iya Mbak, tinggal jaga kebersihan sama bantu warga biar makin nyaman!',
              responseLine: `Setuju banget ${s}! Kalau bersih dan rapi, anak kost pun betah dan ikut bangga tinggal di sini.`,
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -4 },
              nextNodeId: 'mt2_end',
            },
            {
              id: 'mt2_c2',
              tone: 'Tanya',
              label: '"Rekomendasi kopi paling enak sekitar sini?"',
              playerLine: 'Mbak Tika biasanya ngopi di mana biar tetep hemat tanggal tua?',
              responseLine: 'Paling mantap ya kopi itemnya Mbak Sri, harganya ramah kantong tapi semangatnya langsung naik 200%!',
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -3 },
              nextNodeId: 'mt2_end',
            },
          ],
        },
        mt2_end: {
          id: 'mt2_end',
          npcLine: `Yuk lanjut obrolan atau muter kampung lagi ${s}!`,
          choices: [
            hubOption('Ganti topik santai, Mbak', s),
            pamitOption('Mbak Tika', `Oke ${s}, hati-hati di jalan ya!`),
          ],
        },
      },
    },
  ];
}

export function buildSamRakaArcs(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'raka_ktek',
      title: 'Misteri Motor Bunyi Ktek-Ktek',
      startNodeId: 'sr1_open',
      nodes: {
        sr1_open: {
          id: 'sr1_open',
          npcLine: `Oyi ${p}! Sehat ta? Baru aja selesai bongkar motor matic tetangga, panik banget katanya mesinnya mau meledak gara-gara bunyi "ktek-ktek"!`,
          choices: [
            {
              id: 'sr1_c1',
              tone: 'Tanya',
              label: 'Ternyata rusak apa Sam?',
              playerLine: 'Waduh serem amat, terus yang rusak apanya Sam Raka?',
              responseLine: 'Ternyata cuma baut plat nomor kendor sama koin Rp 1.000 nyelip di bawah jok! Langsung aku kasih senyum manis aja!',
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -3 },
              nextNodeId: 'sr1_mid',
            },
            {
              id: 'sr1_c2',
              tone: 'Satir',
              label: '"Pasti langsung dibilang harus turun mesin ya?"',
              playerLine: 'Wkwk kalau ke bengkel nakal udah kena vonis turun mesin tuh!',
              responseLine: `Nggak lah ${s}, kita sesama warga harus jujur. Cukup kencengin baut, bayar kopi aja udah beres!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'sr1_mid',
            },
          ],
        },
        sr1_mid: {
          id: 'sr1_mid',
          npcLine: `Saran nih ${s}: jangan lupa rutin cek oli tiap 2.000 km biar motor nggak ngambek pas nanjak atau pas lagi ngejar paket!`,
          choices: [
            {
              id: 'sr1_m1',
              tone: 'Sopan',
              label: 'Terima kasih tips bengkelnya!',
              playerLine: 'Siap Sam Raka, ilmu mahal tapi gratis buat warga!',
              responseLine: `Oyi ${s}! Kalau kapan-kapan ban kempes atau lampu putus, langsung mampir sini!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 6, ghibah: -2 },
              nextNodeId: 'sr1_end',
            },
          ],
        },
        sr1_end: {
          id: 'sr1_end',
          npcLine: `Ada keluhan motor atau mau cerita lain ${s}?`,
          choices: [
            hubOption('Ngobrol otomotif lagi, Sam', s),
            pamitOption('Sam Raka', `Gas tipis-tipis ${s}, aman terkendali di jalan!`),
          ],
        },
      },
    },
    {
      id: 'raka_brong',
      title: 'Knalpot Brong di Gang Sempit',
      startNodeId: 'sr2_open',
      nodes: {
        sr2_open: {
          id: 'sr2_open',
          npcLine: `Beh ${p}, malam tadi ada motor knalpot brong lewat gang ngebut. Kucing kampung langsung loncat 1 meter, bayi tetangga ikut bangun!`,
          choices: [
            {
              id: 'sr2_c1',
              tone: 'Sopan',
              label: '"Mending standar biar kampung tenang"',
              playerLine: 'Setuju Sam, di dalam gang wajib pelan dan ramah telinga warga!',
              responseLine: `Sip pol ${s}! Keren itu nggak harus berisik. Motor rapi, lampu terang, taat aturan — baru mbois!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'sr2_end',
            },
            {
              id: 'sr2_c2',
              tone: 'Satir',
              label: '"Pasang klakson sholawat aja biar adem"',
              playerLine: 'Wkwk beneran Sam, daripada knalpot kayak mercon mending pelan sambil nyapa!',
              responseLine: `Haha ide bagus ${s}! Minimal kalau lewat depan teras bilang "permisi", ibu-ibu langsung adem!`,
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -4 },
              nextNodeId: 'sr2_end',
            },
          ],
        },
        sr2_end: {
          id: 'sr2_end',
          npcLine: `Gimana ${s}, lanjut muter atau bahas yang lain?`,
          choices: [
            hubOption('Topik lain lagi, Sam!', s),
            pamitOption('Sam Raka', `Oyi ${s}, hati-hati di tikungan!`),
          ],
        },
      },
    },
  ];
}

export function buildMakSumArcs(ctx: ArcContext): MalanganArc[] {
  const s = getGreeting(ctx.role, ctx.personaKind);
  const p = formatPlayerAddress(ctx.role, ctx.playerName, ctx.personaKind);
  return [
    {
      id: 'sum_jamu',
      title: 'Resep Jamu Kunyit Asem',
      startNodeId: 'ms1_open',
      nodes: {
        ms1_open: {
          id: 'ms1_open',
          npcLine: `Assalamualaikum ${p}... sudah minum air hangat pagi ini? Badan kalau capek muter kampung, paling cocok minum kunyit asem anget.`,
          choices: [
            {
              id: 'ms1_c1',
              tone: 'Sopan',
              label: 'Tanya resep jamu tradisional',
              playerLine: 'Waalaikumsalam Mak Sum, gimana caranya bikin jamu biar seger & nggak pahit?',
              responseLine: 'Kunyitnya dibakar sebentar biar harum, rebus bareng asam jawa sama gula aren asli. Minum pas hangat — badan langsung enteng!',
              npcMoodAfter: 'senang',
              delta: { guyub: 8, ghibah: -5 },
              nextNodeId: 'ms1_mid',
            },
            {
              id: 'ms1_c2',
              tone: 'Tanya',
              label: '"Kalau biar anti-ngantuk pas ronda?"',
              playerLine: 'Kalau buat ronda malam Mak, enaknya beras kencur apa jahe merah?',
              responseLine: 'Jahe merah dicampur sereh sama sedikit madu! Angin malam langsung lewat, mata melek sampe subuh!',
              npcMoodAfter: 'senang',
              delta: { guyub: 7, ghibah: -4 },
              nextNodeId: 'ms1_mid',
            },
          ],
        },
        ms1_mid: {
          id: 'ms1_mid',
          npcLine: `Mak seneng banget lihat anak-anak muda sekarang masih rajin nyapa dan saling bantu. Itu obat paling mujarab buat kampung kita.`,
          choices: [
            {
              id: 'ms1_m1',
              tone: 'Sopan',
              label: 'Doakan Mak Sum selalu sehat',
              playerLine: 'Matur nuwun wejangannya Mak, semoga Mak Sum sehat terus ya!',
              responseLine: `Aamiin, berkah selalu untuk kamu dan warga semua ya ${s}.`,
              npcMoodAfter: 'senang',
              delta: { guyub: 10, ghibah: -6 },
              nextNodeId: 'ms1_end',
            },
          ],
        },
        ms1_end: {
          id: 'ms1_end',
          npcLine: `Mau duduk ngobrol lagi sama Mak atau lanjut bertugas ${s}?`,
          choices: [
            hubOption('Denger cerita Dinoyo zaman dulu, Mak', s),
            pamitOption('Mak Sum', `Hati-hati di jalan ya ${s}, jangan lupa istirahat!`),
          ],
        },
      },
    },
    {
      id: 'sum_dulu',
      title: 'Kisah Kampung Zaman Dulu',
      startNodeId: 'ms2_open',
      nodes: {
        ms2_open: {
          id: 'ms2_open',
          npcLine: `Dulu sekitar sini masih banyak kebun dan suara jangkrik jelas banget lho ${p}. Sekarang makin ramai, tapi kerukunannya jangan sampai hilang.`,
          choices: [
            {
              id: 'ms2_c1',
              tone: 'Sopan',
              label: '"Kami jaga gotong royong terus Mak!"',
              playerLine: 'Insyaallah Mak, meski kampung makin rame, tradisi rukun tetangga tetap nomor satu.',
              responseLine: `Alhamdulillah... hati Mak ikut adem dengernya. Bangunan bisa dibangun cepat, tapi guyub warga itu yang bikin kampung hidup.`,
              npcMoodAfter: 'senang',
              delta: { guyub: 10, ghibah: -6 },
              nextNodeId: 'ms2_end',
            },
            {
              id: 'ms2_c2',
              tone: 'Tanya',
              label: '"Hal paling dikangenin dari dulu apa Mak?"',
              playerLine: 'Apa sih kenangan paling manis warga sini zaman dulu, Mak?',
              responseLine: 'Sore-sore semua duduk di teras bagi pisang goreng sambil cerita sampai magrib. Makanya seneng banget kalau sekarang masih mau ngobrol!',
              npcMoodAfter: 'senang',
              delta: { guyub: 9, ghibah: -5 },
              nextNodeId: 'ms2_end',
            },
          ],
        },
        ms2_end: {
          id: 'ms2_end',
          npcLine: `Ada lagi yang mau diobrolin sama Mak ${s}?`,
          choices: [
            hubOption('Balik ke cerita Mak Sum', s),
            pamitOption('Mak Sum', `Waalaikumsalam, sehat terus ya ${s}!`),
          ],
        },
      },
    },
  ];
}
