import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { AnyNpcId, DialogueChoice, DialogueNode, MetricDelta, WorldFacilities } from './types';
import {
  NPC_PROFILES,
  buildDialogueForNpc,
  createAfternoonGossipWa,
  createInitialGroupWa,
  createNightRondaWa,
} from './dialogues';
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
} from './malanganDialogues';

const PLACEHOLDER_NAME = '[Nama]';
const SAMPLE_ROLE = 'pemuda' as const;

const FULL_WORLD: WorldFacilities = {
  roadCount: 8,
  buildingCount: 24,
  hasHouse: true,
  hasPlayerHome: true,
  hasWarung: true,
  hasPoskamling: true,
  hasMusala: true,
  hasBalaiRt: true,
  hasGapura: true,
  hasMinimarket: true,
  hasBillboard: true,
  hasRuko: true,
};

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

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
};

function formatDelta(delta?: MetricDelta): string {
  if (!delta) return '-';
  const parts: string[] = [];
  if (delta.guyub) parts.push(`Guyub ${delta.guyub > 0 ? '+' : ''}${delta.guyub}`);
  if (delta.ghibah) parts.push(`Gosip ${delta.ghibah > 0 ? '+' : ''}${delta.ghibah}`);
  if (delta.dompet) parts.push(`Dompet ${delta.dompet > 0 ? '+' : ''}${delta.dompet}`);
  if (delta.kasRT01) parts.push(`Kas RT ${delta.kasRT01 > 0 ? '+' : ''}${delta.kasRT01}`);
  return parts.length > 0 ? parts.join(', ') : '-';
}

function getArcsForNpc(npcId: AnyNpcId): MalanganArc[] {
  const ctx = { playerName: PLACEHOLDER_NAME, role: SAMPLE_ROLE, world: FULL_WORLD };
  switch (npcId) {
    case 'bu_loloh':
      return buildBuLolohArcs(ctx);
    case 'bu_nora':
      return buildBuNoraArcs(ctx);
    case 'pak_jai':
      return buildPakJaiArcs(ctx);
    case 'pak_hasan':
      return buildPakHasanArcs(ctx);
    case 'mba_sri':
      return buildMbaSriBanterNodes(ctx);
    case 'pak_rt':
      return buildPakRtBanterNodes(ctx);
    case 'sam_ndut':
      return buildSamNdutArcs(ctx);
    case 'mbak_tika':
      return buildMbakTikaArcs(ctx);
    case 'sam_raka':
      return buildSamRakaArcs(ctx);
    case 'mak_sum':
      return buildMakSumArcs(ctx);
    case 'cak_madura':
    default:
      return [];
  }
}

function makeCell(
  runs: TextRun[],
  options?: { widthPct?: number; shade?: string; bold?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }
): TableCell {
  return new TableCell({
    width: options?.widthPct ? { size: options.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: options?.shade ? { type: ShadingType.CLEAR, color: 'auto', fill: options.shade } : undefined,
    margins: { top: 70, bottom: 70, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: options?.align ?? AlignmentType.LEFT,
        spacing: { before: 20, after: 20 },
        children: runs,
      }),
    ],
  });
}

function choiceRow(choice: DialogueChoice): TableRow {
  const meta: string[] = [];
  if (choice.nextNodeId) meta.push(`-> ${choice.nextNodeId}`);
  const fx = formatDelta(choice.delta);
  if (fx !== '-') meta.push(fx);
  if (choice.npcMoodAfter) meta.push(`Mood: ${choice.npcMoodAfter}`);
  if (choice.cost && choice.cost > 0) meta.push(`Biaya: Rp ${choice.cost.toLocaleString('id-ID')}`);
  if (choice.openBuildTarget) meta.push(`Bangun: ${choice.openBuildTarget}`);
  if (choice.setFlag) meta.push(`Flag: ${choice.setFlag}`);

  return new TableRow({
    children: [
      makeCell(
        [
          new TextRun({ text: choice.label, bold: true, size: 19, color: '0F172A' }),
          new TextRun({ text: `\n[${choice.id}] · Nada: ${choice.tone}`, size: 16, color: '64748B', italics: true }),
        ],
        { widthPct: 24 }
      ),
      makeCell([new TextRun({ text: choice.playerLine || '-', size: 19, color: '1E293B' })], { widthPct: 26 }),
      makeCell([new TextRun({ text: choice.responseLine || '-', size: 19, color: '1E293B' })], { widthPct: 32 }),
      makeCell([new TextRun({ text: meta.join('\n') || '-', size: 16, color: '475569' })], { widthPct: 18 }),
    ],
  });
}

function renderNodeBlocks(node: DialogueNode, titlePrefix?: string): Array<Paragraph | Table> {
  const out: Array<Paragraph | Table> = [
    new Paragraph({
      spacing: { before: 140, after: 60 },
      children: [
        new TextRun({
          text: `${titlePrefix ? `${titlePrefix} · ` : ''}Node [${node.id}]`,
          bold: true,
          size: 20,
          color: '0369A1',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 20, after: 80 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
      indent: { left: 160, right: 120 },
      children: [
        new TextRun({ text: 'NPC: ', bold: true, size: 20, color: '334155' }),
        new TextRun({ text: node.npcLine, size: 20, color: '0F172A' }),
      ],
    }),
  ];

  if (node.choices.length > 0) {
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: TABLE_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              makeCell([new TextRun({ text: 'Pilihan / ID', bold: true, size: 17, color: 'FFFFFF' })], {
                widthPct: 24,
                shade: '1E293B',
              }),
              makeCell([new TextRun({ text: 'Ucapan Pemain', bold: true, size: 17, color: 'FFFFFF' })], {
                widthPct: 26,
                shade: '1E293B',
              }),
              makeCell([new TextRun({ text: 'Balasan NPC', bold: true, size: 17, color: 'FFFFFF' })], {
                widthPct: 32,
                shade: '1E293B',
              }),
              makeCell([new TextRun({ text: 'Alur & Efek', bold: true, size: 17, color: 'FFFFFF' })], {
                widthPct: 18,
                shade: '1E293B',
              }),
            ],
          }),
          ...node.choices.map((c) => choiceRow(c)),
        ],
      })
    );
  }
  return out;
}

function choiceSignature(c: DialogueChoice): string {
  return `${c.label}|${c.playerLine}|${c.responseLine}|${c.nextNodeId ?? ''}`;
}

export async function buildAllDialoguesDocxBlob(): Promise<{
  blob: Blob;
  filename: string;
  npcCount: number;
  nodeCount: number;
  arcCount: number;
}> {
  const children: Array<Paragraph | Table> = [];
  const exportedDate = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // Cover / Header
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 120 },
      children: [
        new TextRun({
          text: 'Naskah Obrolan Warga — Dinoyo RT 01',
          bold: true,
          size: 38,
          color: '0F172A',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 280 },
      children: [
        new TextRun({
          text: `Diekspor dari menu Admin pada ${exportedDate}`,
          size: 20,
          color: '64748B',
          italics: true,
        }),
      ],
    })
  );

  // Editing guide
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 120, after: 100 },
      children: [new TextRun({ text: '1. Panduan Mengedit & Sapaan', bold: true, color: '0F172A' })],
    }),
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: '• Pertahankan kode di dalam tanda kurung siku seperti [bu_loloh], [l1_open], atau [l1_c1] agar revisi Anda mudah dimasukkan kembali ke game.',
          size: 20,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: '• Teks "Sam [Nama]" otomatis berubah mengikuti peran pemain saat bermain: Bapak/Pak RT -> "Bes", Ibu -> "Buk [Nama]", Mbak -> "Mbak [Nama]", Pemuda/lainnya -> "Sam [Nama]".',
          size: 20,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 160 },
      children: [
        new TextRun({
          text: '• Anda bebas mengubah kata, nada bercanda, istilah Malangan, maupun menambah pilihan jawaban baru. Tandai dengan warna/stabilo bila ingin perubahan khusus.',
          size: 20,
        }),
      ],
    })
  );

  // NPC summary table
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 120, after: 80 },
      children: [new TextRun({ text: 'Daftar Tokoh (NPC)', bold: true, color: '1E293B' })],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            makeCell([new TextRun({ text: 'ID Tokoh', bold: true, size: 18, color: 'FFFFFF' })], {
              widthPct: 22,
              shade: '1E293B',
            }),
            makeCell([new TextRun({ text: 'Nama', bold: true, size: 18, color: 'FFFFFF' })], {
              widthPct: 24,
              shade: '1E293B',
            }),
            makeCell([new TextRun({ text: 'Peran / Julukan', bold: true, size: 18, color: 'FFFFFF' })], {
              widthPct: 54,
              shade: '1E293B',
            }),
          ],
        }),
        ...NPC_PROFILES.map(
          (n) =>
            new TableRow({
              children: [
                makeCell([new TextRun({ text: `[${n.id}]`, size: 18, color: '0369A1', bold: true })], { widthPct: 22 }),
                makeCell([new TextRun({ text: n.name, size: 18, bold: true, color: '0F172A' })], { widthPct: 24 }),
                makeCell([new TextRun({ text: n.title, size: 18, color: '334155' })], { widthPct: 54 }),
              ],
            })
        ),
      ],
    })
  );

  // Section 2: Dialogues per NPC
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 320, after: 100 },
      children: [new TextRun({ text: '2. Dialog & Alur Obrolan per Tokoh', bold: true, color: '0F172A' })],
    })
  );

  let totalNodes = 0;
  let totalArcs = 0;

  for (const npc of NPC_PROFILES) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 280, after: 80 },
        children: [
          new TextRun({
            text: `${npc.name} — ${npc.title} [${npc.id}]`,
            bold: true,
            color: '0F172A',
          }),
        ],
      })
    );

    const arcs = getArcsForNpc(npc.id);
    const arcNodeIds = new Set<string>();
    for (const arc of arcs) {
      for (const nid of Object.keys(arc.nodes)) arcNodeIds.add(nid);
    }

    // Main/contextual nodes collected across 3 representative game states
    const scenarios: Array<{ label: string; world: WorldFacilities; ghibah: number; gotDone: boolean; phase: 'pagi' | 'sore' | 'malam' }> = [
      { label: 'Kondisi Normal (Kampung Lengkap)', world: FULL_WORLD, ghibah: 15, gotDone: true, phase: 'pagi' },
      { label: 'Mode Julid / Gosip Panas', world: FULL_WORLD, ghibah: 85, gotDone: false, phase: 'sore' },
      { label: 'Lahan Kosong (Awal Bangun)', world: EMPTY_WORLD, ghibah: 15, gotDone: false, phase: 'pagi' },
    ];

    const seenMainNodes = new Map<string, { npcLine: string; choiceSigs: Set<string>; node: DialogueNode; scenarioLabel: string }>();

    for (const sc of scenarios) {
      const session = buildDialogueForNpc(npc.id, {
        playerName: PLACEHOLDER_NAME,
        role: SAMPLE_ROLE,
        phase: sc.phase,
        gotDone: sc.gotDone,
        ghibah: sc.ghibah,
        dompet: 500000,
        world: sc.world,
        facilityLevels: { musala: 2, poskamling: 2, jalan: 2, penerangan: 2, gapura: 2 },
      });

      for (const [nid, node] of Object.entries(session.nodes)) {
        if (arcNodeIds.has(nid)) continue;
        const key = `${nid}::${node.npcLine}`;
        const existing = seenMainNodes.get(key);
        if (!existing) {
          seenMainNodes.set(key, {
            npcLine: node.npcLine,
            choiceSigs: new Set(node.choices.map(choiceSignature)),
            node: { ...node, choices: [...node.choices] },
            scenarioLabel: sc.label,
          });
        } else {
          // Append any unique extra choices (e.g. klarifikasi julid)
          for (const c of node.choices) {
            const sig = choiceSignature(c);
            if (!existing.choiceSigs.has(sig)) {
              existing.choiceSigs.add(sig);
              existing.node.choices.push(c);
            }
          }
        }
      }
    }

    if (seenMainNodes.size > 0) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 160, after: 40 },
          children: [new TextRun({ text: 'A. Dialog Utama & Sapaan Situasional', bold: true, color: '334155' })],
        })
      );
      for (const entry of seenMainNodes.values()) {
        totalNodes += 1;
        children.push(...renderNodeBlocks(entry.node, entry.scenarioLabel));
      }
    }

    if (arcs.length > 0) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 200, after: 40 },
          children: [
            new TextRun({
              text: `B. Alur Obrolan Malangan (${arcs.length} topik)`,
              bold: true,
              color: '334155',
            }),
          ],
        })
      );
      for (const arc of arcs) {
        totalArcs += 1;
        children.push(
          new Paragraph({
            spacing: { before: 160, after: 40 },
            children: [
              new TextRun({
                text: `Topik: ${arc.title} `,
                bold: true,
                size: 22,
                color: 'B45309',
              }),
              new TextRun({
                text: `[${arc.id}] · mulai: ${arc.startNodeId}`,
                size: 18,
                color: '78350F',
                italics: true,
              }),
            ],
          })
        );
        for (const node of Object.values(arc.nodes)) {
          totalNodes += 1;
          children.push(...renderNodeBlocks(node));
        }
      }
    }
  }

  // Section 3: WA Group Messages
  const waInit = createInitialGroupWa('08:00');
  const waSamples: Array<{ label: string; sender: string; text: string }> = [
    ...waInit.map((m, i) => ({ label: `Awal Masuk #${i + 1} [${m.id}]`, sender: m.sender, text: m.text })),
  ];

  const afternoonVariants = [
    { label: 'Sore · Lahan Kosong (Julid)', msg: createAfternoonGossipWa(SAMPLE_ROLE, false, '16:00', EMPTY_WORLD, 85) },
    { label: 'Sore · Lahan Kosong (Santai)', msg: createAfternoonGossipWa(SAMPLE_ROLE, false, '16:00', EMPTY_WORLD, 15) },
    { label: 'Sore · Belum Ada Warung', msg: createAfternoonGossipWa(SAMPLE_ROLE, false, '16:00', { ...EMPTY_WORLD, roadCount: 2, buildingCount: 2 }, 15) },
    { label: 'Sore · Gosip Panas (Julid)', msg: createAfternoonGossipWa(SAMPLE_ROLE, false, '16:00', FULL_WORLD, 85) },
    { label: 'Sore · Belum Mampir Ngopi', msg: createAfternoonGossipWa(SAMPLE_ROLE, false, '16:00', FULL_WORLD, 15) },
    { label: 'Sore · Ada Gapura', msg: createAfternoonGossipWa(SAMPLE_ROLE, true, '16:00', FULL_WORLD, 15) },
    { label: 'Sore · Belum Ada Gapura', msg: createAfternoonGossipWa(SAMPLE_ROLE, true, '16:00', { ...FULL_WORLD, hasGapura: false }, 15) },
  ];
  for (const v of afternoonVariants) {
    waSamples.push({ label: v.label, sender: v.msg.sender, text: v.msg.text });
  }

  const nightVariants = [
    { label: 'Malam · Poskamling + Warung', msg: createNightRondaWa('21:00', FULL_WORLD) },
    { label: 'Malam · Poskamling Saja', msg: createNightRondaWa('21:00', { ...FULL_WORLD, hasWarung: false }) },
    { label: 'Malam · Belum Ada Poskamling', msg: createNightRondaWa('21:00', EMPTY_WORLD) },
  ];
  for (const v of nightVariants) {
    waSamples.push({ label: v.label, sender: v.msg.sender, text: v.msg.text });
  }

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 320, after: 100 },
      children: [new TextRun({ text: '3. Pesan Otomatis Grup WA RT 01', bold: true, color: '0F172A' })],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            makeCell([new TextRun({ text: 'Momen / Kondisi', bold: true, size: 18, color: 'FFFFFF' })], {
              widthPct: 28,
              shade: '1E293B',
            }),
            makeCell([new TextRun({ text: 'Pengirim', bold: true, size: 18, color: 'FFFFFF' })], {
              widthPct: 16,
              shade: '1E293B',
            }),
            makeCell([new TextRun({ text: 'Isi Pesan', bold: true, size: 18, color: 'FFFFFF' })], {
              widthPct: 56,
              shade: '1E293B',
            }),
          ],
        }),
        ...waSamples.map(
          (w) =>
            new TableRow({
              children: [
                makeCell([new TextRun({ text: w.label, size: 18, color: '0369A1', bold: true })], { widthPct: 28 }),
                makeCell([new TextRun({ text: w.sender, size: 18, bold: true, color: '0F172A' })], { widthPct: 16 }),
                makeCell([new TextRun({ text: w.text, size: 18, color: '1E293B' })], { widthPct: 56 }),
              ],
            })
        ),
      ],
    })
  );

  const doc = new Document({
    creator: 'Kampung Dinoyo RT 01',
    title: 'Naskah Obrolan Warga — Dinoyo RT 01',
    description: 'Ekspor seluruh dialog NPC, alur obrolan Malangan, dan pesan grup WA RT 01 untuk diedit.',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  return {
    blob,
    filename: 'obrolan-warga-dinoyo.docx',
    npcCount: NPC_PROFILES.length,
    nodeCount: totalNodes,
    arcCount: totalArcs,
  };
}

export async function downloadAllDialoguesDocx(): Promise<{
  filename: string;
  npcCount: number;
  nodeCount: number;
  arcCount: number;
}> {
  const result = await buildAllDialoguesDocxBlob();
  const url = URL.createObjectURL(result.blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return {
    filename: result.filename,
    npcCount: result.npcCount,
    nodeCount: result.nodeCount,
    arcCount: result.arcCount,
  };
}
