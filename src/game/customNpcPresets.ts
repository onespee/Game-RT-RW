import { attachPresetAvatarToRig } from './charPresets';
import {
  CUSTOM_GLB_PRESET_ID,
  getAtlasCharacterKind,
  isNpcOnlyCustomChar,
  loadCustomGlbList,
  type CustomGlbMeta,
} from './customCharacterStore';
import type { CharacterRig } from './models';
import type { AnyNpcId, CustomGlbPartsConfig } from './types';

type AtlasKind = 'kakek' | 'nenek' | 'bapak' | 'ibu' | 'anak' | 'laki';
type PreferenceKind = AtlasKind | 'modular_male' | 'modular_female';

interface NpcCustomSpec {
  preferences: PreferenceKind[];
  partsByKind: Partial<Record<AtlasKind | 'modular', CustomGlbPartsConfig>>;
}

const NPC_CUSTOM_SPECS: Record<AnyNpcId, NpcCustomSpec> = {
  bu_loloh: {
    preferences: ['ibu', 'nenek', 'modular_female'],
    partsByKind: {
      ibu: {
        headwear: 'tanpa',
        hair: 'sanggul',
        top: 'daster',
        bottom: 'rok',
        shoes: 'jepit',
        accessories: ['rol', 'gelang'],
        shirtColor: '#7b2d5e',
        hairColor: '#241d1c',
        shoeColor: '#5c4033',
      },
      nenek: {
        blangkonColor: '#7b2d5e',
        surjanColor: '#7b2d5e',
        sarungColor: '#3e3e44',
      },
      modular: {
        hair: 'Hijab_Bergo',
        top: 'Baju_LenganPanjang',
        bottom: 'Celana_Longgar',
        hijabColor: '#be185d',
        shirtColor: '#7c3aed',
        pantsColor: '#334155',
      },
    },
  },
  bu_nora: {
    preferences: ['ibu', 'modular_female', 'nenek'],
    partsByKind: {
      ibu: {
        headwear: 'segiempat',
        hair: 'sanggul',
        top: 'tunik',
        bottom: 'kulot',
        shoes: 'flat',
        accessories: ['kacamata', 'tas'],
        shirtColor: '#0f766e',
        pantsColor: '#1f2937',
        hijabColor: '#d4a017',
        shoeColor: '#30343c',
      },
      modular: {
        hair: 'Hijab_Segiempat',
        top: 'Baju_Kemeja',
        bottom: 'Celana_Longgar',
        hijabColor: '#d4a017',
        shirtColor: '#0f766e',
        pantsColor: '#1e293b',
      },
      nenek: {
        blangkonColor: '#0f766e',
        surjanColor: '#2f6f8f',
        sarungColor: '#3e3e44',
      },
    },
  },
  mba_sri: {
    preferences: ['ibu', 'modular_female', 'anak'],
    partsByKind: {
      ibu: {
        headwear: 'bergo',
        hair: 'kuncir',
        top: 'kebaya',
        bottom: 'panjang',
        shoes: 'flat',
        accessories: ['tas'],
        shirtColor: '#2d6a4f',
        pantsColor: '#5c4033',
        hijabColor: '#e7d3bf',
        shoeColor: '#5c4033',
      },
      modular: {
        hair: 'Hijab_Bergo',
        top: 'Baju_LenganPanjang',
        bottom: 'Celana_Longgar',
        hijabColor: '#e7d3bf',
        shirtColor: '#16a34a',
        pantsColor: '#334155',
      },
      anak: {
        hair: 'ekorkuda',
        top: 'kemeja',
        bottom: 'panjang',
        shoes: 'pantofel',
        shirtColor: '#4caf93',
        pantsColor: '#3e3e44',
      },
    },
  },
  mbak_tika: {
    preferences: ['modular_female', 'ibu', 'anak'],
    partsByKind: {
      modular: {
        hair: 'Hijab_Segiempat',
        top: 'Baju_Hoodie',
        bottom: 'Celana_Jeans',
        hijabColor: '#be185d',
        shirtColor: '#db2777',
        pantsColor: '#385584',
      },
      ibu: {
        headwear: 'panjang',
        hair: 'kuncir',
        top: 'tunik',
        bottom: 'kulot',
        shoes: 'flat',
        accessories: ['tas'],
        shirtColor: '#bc2a30',
        pantsColor: '#1f3d5c',
        hijabColor: '#be185d',
        shoeColor: '#30343c',
      },
      anak: {
        hair: 'bob',
        top: 'kaos',
        bottom: 'rok',
        shoes: 'kets',
        shirtColor: '#ee8096',
        pantsColor: '#4660a0',
      },
    },
  },
  mak_sum: {
    preferences: ['nenek', 'ibu'],
    partsByKind: {
      nenek: {
        blangkonColor: '#92400e',
        surjanColor: '#7c2d12',
        sarungColor: '#3b2820',
        tongkatColor: '#5c4033',
      },
      ibu: {
        headwear: 'panjang',
        hair: 'sanggul',
        top: 'kebaya',
        bottom: 'rok',
        shoes: 'selop',
        accessories: ['kacamata'],
        shirtColor: '#92400e',
        pantsColor: '#5c4033',
        hijabColor: '#e7d3bf',
        shoeColor: '#5c4033',
      },
    },
  },
  pak_rt: {
    preferences: ['bapak', 'kakek', 'modular_male'],
    partsByKind: {
      bapak: {
        headwear: 'peci',
        hair: 'belah',
        top: 'batik',
        bottom: 'panjang',
        mustache: true,
        shirtColor: '#6b1f2a',
        pantsColor: '#1f2937',
        hairColor: '#3e3a38',
        tongkatColor: '#1b191b',
      },
      kakek: {
        blangkonColor: '#1b191b',
        surjanColor: '#1d3557',
        sarungColor: '#3e3e44',
        tongkatColor: '#5c4033',
      },
      modular: {
        hair: 'Rambut_Pendek',
        top: 'Baju_Kemeja',
        bottom: 'Celana_Jeans',
        shirtColor: '#7c3aed',
        pantsColor: '#1e293b',
      },
    },
  },
  pak_jai: {
    preferences: ['kakek', 'bapak', 'modular_male'],
    partsByKind: {
      kakek: {
        blangkonColor: '#5c4033',
        surjanColor: '#345c46',
        sarungColor: '#3e3e44',
        janggutColor: '#e5e7eb',
        tongkatColor: '#5c4033',
      },
      bapak: {
        headwear: 'peci',
        hair: 'botak',
        top: 'kemeja',
        bottom: 'sarung',
        mustache: true,
        shirtColor: '#2d6a4f',
        pantsColor: '#345c46',
        hairColor: '#9ca3af',
        tongkatColor: '#1b191b',
      },
      modular: {
        hair: 'Rambut_Cepak',
        top: 'Baju_Kemeja',
        bottom: 'Celana_Longgar',
        shirtColor: '#16a34a',
        pantsColor: '#334155',
      },
    },
  },
  pak_hasan: {
    preferences: ['bapak', 'kakek', 'modular_male'],
    partsByKind: {
      bapak: {
        headwear: 'tanpa',
        hair: 'belah',
        top: 'kemeja',
        bottom: 'panjang',
        mustache: true,
        shirtColor: '#4a6e96',
        pantsColor: '#3e3e44',
        hairColor: '#3e3a38',
      },
      kakek: {
        blangkonColor: '#1d3557',
        surjanColor: '#4a6e96',
        sarungColor: '#1f2937',
        tongkatColor: '#5c4033',
      },
      modular: {
        hair: 'Rambut_Pendek',
        top: 'Baju_Kemeja',
        bottom: 'Celana_Jeans',
        shirtColor: '#2563eb',
        pantsColor: '#334155',
      },
    },
  },
  cak_madura: {
    preferences: ['bapak', 'laki', 'modular_male'],
    partsByKind: {
      bapak: {
        headwear: 'peci',
        hair: 'pendek',
        top: 'kaos',
        bottom: 'sarung',
        mustache: true,
        shirtColor: '#7b2d26',
        pantsColor: '#1f3d5c',
        hairColor: '#1f1d1c',
        tongkatColor: '#1b191b',
      },
      laki: {
        headwear: 'peci',
        hair: 'cepak',
        top: 'koko',
        bottom: 'sarung',
        shoes: 'sandal',
        shirtColor: '#7b2d26',
        pantsColor: '#1f3d5c',
        tongkatColor: '#111111',
      },
      modular: {
        hair: 'Rambut_Cepak',
        top: 'Baju_Kaos',
        bottom: 'Celana_Longgar',
        shirtColor: '#bc2a30',
        pantsColor: '#1e293b',
      },
    },
  },
  sam_ndut: {
    preferences: ['bapak', 'modular_male', 'laki'],
    partsByKind: {
      bapak: {
        headwear: 'topi',
        hair: 'pendek',
        top: 'kaos',
        bottom: 'panjang',
        mustache: true,
        shirtColor: '#6b1f2a',
        pantsColor: '#1f2937',
        hairColor: '#1f1d1c',
        blangkonColor: '#263454',
      },
      modular: {
        hair: 'Rambut_Pendek',
        top: 'Baju_Kaos',
        bottom: 'Celana_Jeans',
        shirtColor: '#ea580c',
        pantsColor: '#1e293b',
      },
      laki: {
        headwear: 'topi',
        hair: 'jambul',
        top: 'kaos',
        bottom: 'pendek',
        shoes: 'kets',
        shirtColor: '#bc2a30',
        pantsColor: '#3e3e44',
        blangkonColor: '#263660',
      },
    },
  },
  sam_raka: {
    preferences: ['modular_male', 'laki', 'bapak'],
    partsByKind: {
      modular: {
        hair: 'Rambut_Cepak',
        top: 'Baju_KaosPendek',
        bottom: 'Celana_Jeans',
        shirtColor: '#0f766e',
        pantsColor: '#1e293b',
        shoeColor: '#30343c',
      },
      laki: {
        headwear: 'tanpa',
        hair: 'jambul',
        top: 'kaos',
        bottom: 'panjang',
        shoes: 'kets',
        shirtColor: '#468460',
        pantsColor: '#1f3d5c',
        shoeColor: '#2c2a30',
      },
      bapak: {
        headwear: 'topi',
        hair: 'pendek',
        top: 'kaos',
        bottom: 'panjang',
        mustache: false,
        shirtColor: '#2d6a4f',
        pantsColor: '#1f2937',
        blangkonColor: '#1f2937',
      },
    },
  },
};

function pickCustomGlbForNpc(
  npcId: AnyNpcId,
  list: CustomGlbMeta[]
): { meta: CustomGlbMeta; customParts?: CustomGlbPartsConfig } | null {
  const playable = list.filter((c) => !isNpcOnlyCustomChar(c));
  if (playable.length === 0) return null;

  const spec = NPC_CUSTOM_SPECS[npcId];
  const byAtlas = new Map<AtlasKind, CustomGlbMeta[]>();
  const modulars: CustomGlbMeta[] = [];

  for (const item of playable) {
    const kind = getAtlasCharacterKind(item);
    if (kind) {
      const arr = byAtlas.get(kind) ?? [];
      arr.push(item);
      byAtlas.set(kind, arr);
    } else {
      modulars.push(item);
    }
  }

  for (const pref of spec.preferences) {
    if (pref === 'modular_female') {
      const femaleMod = modulars.find((m) =>
        /pemudi|mbak|cewek|perempuan|wanita|gadis/i.test(`${m.label} ${m.fileName}`)
      );
      const chosen = femaleMod ?? modulars[0];
      if (chosen) {
        return { meta: chosen, customParts: spec.partsByKind.modular };
      }
      continue;
    }
    if (pref === 'modular_male') {
      const maleMod = modulars.find((m) =>
        /pemuda|cowok|laki|mas|sam/i.test(`${m.label} ${m.fileName}`)
      );
      const chosen = maleMod ?? modulars[0];
      if (chosen) {
        return { meta: chosen, customParts: spec.partsByKind.modular };
      }
      continue;
    }
    const candidates = byAtlas.get(pref);
    if (candidates && candidates.length > 0) {
      return { meta: candidates[0], customParts: spec.partsByKind[pref] };
    }
  }

  // Final fallback: pick any playable uploaded GLB
  const fallback = playable[0];
  const fbKind = getAtlasCharacterKind(fallback);
  return {
    meta: fallback,
    customParts: fbKind ? spec.partsByKind[fbKind] : spec.partsByKind.modular,
  };
}

/**
 * Replaces a neighborhood NPC's procedural body with the best-matching admin-uploaded
 * custom `.glb` character (never using NPC-only Preman/Maling models), with curated
 * outfits/colors tailored to that NPC's persona.
 */
export function attachCustomNpcAvatarToRig(
  npcId: AnyNpcId,
  rig: CharacterRig,
  isAlive: () => boolean,
  options?: { maxTexOverride?: number }
): void {
  void loadCustomGlbList()
    .then((list) => {
      if (!isAlive()) return;
      const picked = pickCustomGlbForNpc(npcId, list);
      if (!picked) return;
      attachPresetAvatarToRig(rig, CUSTOM_GLB_PRESET_ID, 0xffffff, isAlive, {
        isNpc: true,
        customGlbId: picked.meta.id,
        customParts: picked.customParts,
        maxTexOverride: options?.maxTexOverride,
      });
    })
    .catch(() => {
      // Keep procedural NPC rig as fallback if catalog fails to load
    });
}
