// Placeholder pixel-art specs for every assetKey (owned by the client asset manifest).
// Simulation/catalog entries in shared/ carry only logical state and assetKeys.
//
// Each Placeholder Sprite is a tiny pixel mask (see docs/DESIGN.md):
//   '.' transparent     'b' base color        'a' accent color
//   's' shade(base)     'l' light(base)       'd' shade(accent)
//   'c' light(accent)   'e' eye (overridable) 'k' ink outline
//   'w' white           'h' translucent glass highlight
// Palette colors derive from `color` and `accentColor`, so one mask can recolor
// across every shrimp morph. PNG overrides in ASSET_OVERRIDES replace masks whole.
// Vessels are the one exception: they are full-tank glass frames drawn from their
// container bounds in the renderer rather than pixel masks.

export interface PlaceholderSpec {
  width: number;
  height: number;
  frames?: number;
  color: string;
  accentColor?: string;
  mask?: readonly string[];
}

// --- Shared 12x8 adult shrimp silhouettes (facing right) ---
const SHRIMP_SOLID_MASK: readonly string[] = [
  '.........a.a',
  '.......ll.a.',
  'lbbbbbbbbebb',
  'bbbbbbbbbbb.',
  'lbbbbbbbss..',
  '...s.s..s.s.',
  '....s...s...',
  '............',
];

const SHRIMP_BANDED_MASK: readonly string[] = [
  '.........a.a',
  '.......ll.a.',
  'lbbbaabbbebb',
  'bbbbaabbbbb.',
  'lbbbaabbss..',
  '...s.s..s.s.',
  '....s...s...',
  '............',
];

const SHRIMP_STRIPED_MASK: readonly string[] = [
  '.........a.a',
  '.......ll.a.',
  'lbbabbabbebb',
  'bbbabbabbbb.',
  'lbbabbabss..',
  '...s.s..s.s.',
  '....s...s...',
  '............',
];

const SHRIMP_SPOTTED_MASK: readonly string[] = [
  '.........a.a',
  '.......ll.a.',
  'lbbabbbabebb',
  'bbabbbbbabb.',
  'lbbbabbass..',
  '...s.s..s.s.',
  '....s...s...',
  '............',
];

const SHRIMP_METALLIC_MASK: readonly string[] = [
  '.........a.a',
  '.......ll.a.',
  'lbbbbbbccebb',
  'bbbbcbbbbbb.',
  'lbbbbbbbss..',
  '...s.s..s.s.',
  '....s...s...',
  '............',
];

// Dedicated 5x4 benthic shrimplet silhouette (used when no PNG override is present).
export const SHRIMPLET_PLACEHOLDER_MASK: readonly string[] = [
  '..a.a',
  '.bbeb',
  'bbbb.',
  '.s.s.',
];

const DEAD_SHRIMP_MASK: readonly string[] = [
  '.........a..',
  '.......ll...',
  'lbbbbbbbbkbb',
  'bbbbbbbbbbb.',
  'lbbbbbbbss..',
  '...s.s..s.s.',
  '....s...s...',
  '............',
];

const DRIP_CUP_RIM = '..aaaaaaaaaaaaaaaaaaaaaaaaaaaa..';
const dripCupRow = (inner: string) => `..a${inner}a..`;
const DRIP_CUP_GLASS = 'hhhhhhhhhhhhhhhhhhhhhhhhhh';
const DRIP_CUP_WATER = 'bbbbbbbbbbbbbbbbbbbbbbbbbb';
const DRIP_CUP_SURFACE = 'llllllllllllllllllllllllll';
const DRIP_CUP_BUBBLES_A = 'bbbbbbbhbbbbbbbbbbbbbbbbbb';
const DRIP_CUP_BUBBLES_B = 'bbbbbbbbbbbbhbbbbbbbbbbbbb';
const DRIP_CUP_BUBBLES_C = 'bbbbbbbbhbbbbbbbbbbbbhbbbb';
const DRIP_CUP_TUBE = '....a...........................';

export const PLACEHOLDER_SPECS: Readonly<Record<string, PlaceholderSpec>> = {
  // --- Neocaridina ---
  shrimp_neo_wild: {
    width: 12, height: 8, frames: 1, color: '#8D7B68',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_red_cherry: {
    width: 12, height: 8, frames: 1, color: '#E63946',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_yellow_neon: {
    width: 12, height: 8, frames: 1, color: '#F4D35E', accentColor: '#FFF3B0',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_orange_sunkist: {
    width: 12, height: 8, frames: 1, color: '#FB8500',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_blue_dream: {
    width: 12, height: 8, frames: 1, color: '#3A86FF',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_green_jade: {
    width: 12, height: 8, frames: 1, color: '#2D6A4F',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_black_rose: {
    width: 12, height: 8, frames: 1, color: '#2B2D42',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_oe_red_demon: {
    width: 12, height: 8, frames: 1, color: '#C1121F', accentColor: '#FF9F1C',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_oe_blue_dream: {
    width: 12, height: 8, frames: 1, color: '#1D4ED8', accentColor: '#FF9F1C',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_oe_green_jade: {
    width: 12, height: 8, frames: 1, color: '#1B7F5A', accentColor: '#FF9F1C',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_oe_yellow_neon: {
    width: 12, height: 8, frames: 1, color: '#D4A017', accentColor: '#FF9F1C',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_neo_oe_black_rose: {
    width: 12, height: 8, frames: 1, color: '#1B1B2F', accentColor: '#FF9F1C',
    mask: SHRIMP_SOLID_MASK,
  },

  // --- Caridina (Bee / Tiger / Pinto / Boa) ---
  shrimp_car_tangerine_tiger: {
    width: 12, height: 8, frames: 1, color: '#F77F00', accentColor: '#370617',
    mask: SHRIMP_STRIPED_MASK,
  },
  shrimp_car_crs: {
    width: 12, height: 8, frames: 1, color: '#FF4D6D', accentColor: '#FFFFFF',
    mask: SHRIMP_BANDED_MASK,
  },
  shrimp_car_cbs: {
    width: 12, height: 8, frames: 1, color: '#1D1E22', accentColor: '#FFFFFF',
    mask: SHRIMP_BANDED_MASK,
  },
  shrimp_car_mischling: {
    width: 12, height: 8, frames: 1, color: '#FF6B81', accentColor: '#F1FAEE',
    mask: SHRIMP_SPOTTED_MASK,
  },
  shrimp_car_blue_bolt: {
    width: 12, height: 8, frames: 1, color: '#48CAE4', accentColor: '#CAF0F8',
    mask: SHRIMP_BANDED_MASK,
  },
  shrimp_car_king_kong: {
    width: 12, height: 8, frames: 1, color: '#111111', accentColor: '#E5E5E5',
    mask: SHRIMP_BANDED_MASK,
  },
  shrimp_car_red_panda: {
    width: 12, height: 8, frames: 1, color: '#9D0208', accentColor: '#FFFFFF',
    mask: SHRIMP_BANDED_MASK,
  },
  shrimp_car_oebt: {
    width: 12, height: 8, frames: 1, color: '#1D3557', accentColor: '#FF9F1C',
    mask: SHRIMP_STRIPED_MASK,
  },
  shrimp_car_tibee: {
    width: 12, height: 8, frames: 1, color: '#8D99AE', accentColor: '#EDF2F4',
    mask: SHRIMP_BANDED_MASK,
  },
  shrimp_car_pinto_zebra: {
    width: 12, height: 8, frames: 1, color: '#1B1B1B', accentColor: '#FFFFFF',
    mask: SHRIMP_STRIPED_MASK,
  },
  shrimp_car_galaxy_pinto: {
    width: 12, height: 8, frames: 1, color: '#22223B', accentColor: '#F8F9FA',
    mask: SHRIMP_SPOTTED_MASK,
  },
  shrimp_car_metallic_boa: {
    width: 12, height: 8, frames: 1, color: '#14213D', accentColor: '#C0FDFF',
    mask: SHRIMP_METALLIC_MASK,
  },

  // --- Other species & whimsical morphs ---
  shrimp_amano: {
    width: 12, height: 8, frames: 1, color: '#A8DADC', accentColor: '#457B9D',
    mask: SHRIMP_SPOTTED_MASK,
  },
  shrimp_opae_ula: {
    width: 12, height: 8, frames: 1, color: '#FF6B6B',
    mask: SHRIMP_SOLID_MASK,
  },
  shrimp_sulawesi_cardinal: {
    width: 12, height: 8, frames: 1, color: '#9B1D20', accentColor: '#FFFFFF',
    mask: SHRIMP_SPOTTED_MASK,
  },
  shrimp_sulawesi_harlequin: {
    width: 12, height: 8, frames: 1, color: '#590D22', accentColor: '#FFD166',
    mask: SHRIMP_SPOTTED_MASK,
  },
  shrimp_whim_matcha: {
    width: 12, height: 8, frames: 1, color: '#70A9A1', accentColor: '#CFE1B9',
    mask: SHRIMP_BANDED_MASK,
  },
  shrimp_whim_starlight: {
    width: 12, height: 8, frames: 1, color: '#9B5DE5', accentColor: '#FEE440',
    mask: SHRIMP_SPOTTED_MASK,
  },
  shrimp_whim_boba: {
    width: 12, height: 8, frames: 1, color: '#6F4E37', accentColor: '#F3D5B5',
    mask: SHRIMP_SPOTTED_MASK,
  },

  // --- Equipment / hardware ---
  equip_filter_sponge_sm: {
    width: 16, height: 24, color: '#4A4E69', accentColor: '#9A8C98',
    mask: [
      '......aaaa......',
      '......abba......',
      '......abba......',
      '......abba......',
      '......abba......',
      '......abba......',
      '......abba......',
      '......abba......',
      '..bbbbbbbbbbbb..',
      '.bbbbbbbbbbbbbb.',
      '.bbsbbbbbsbbbbb.',
      '.bbbbsbbbbbsbbb.',
      '.bbbbbbbbbbbbbb.',
      '.bsbbbbbbbsbbbb.',
      '.bbbsbbbbbbbsbb.',
      '.bbbbbbbbbbbbbb.',
      '.bbsbbbbbsbbbbb.',
      '.bbbbsbbbbbsbbb.',
      '.bbbbbbbbbbbbbb.',
      '.bsbbbbbbbsbbbb.',
      '.bbbsbbbbbbbsbb.',
      '.bbbbbbbbbbbbbb.',
      '.bbbbbbbbbbbbbb.',
      '..bbbbbbbbbbbb..',
    ],
  },
  equip_filter_sponge_dual: {
    width: 20, height: 24, color: '#3D405B', accentColor: '#81B29A',
    mask: [
      '........aaaa........',
      '........abba........',
      '........abba........',
      '........abba........',
      '........abba........',
      '........abba........',
      '........abba........',
      '........abba........',
      '...aaaaaaaaaaaaaa...',
      '.bbbbb........bbbbb.',
      '.bbbbb........bbbbb.',
      'bsbbbbb......bsbbbbb',
      'bbbbsbb......bbbbsbb',
      'bbbbbbb......bbbbbbb',
      'bsbbbbb......bsbbbbb',
      'bbbbsbb......bbbbsbb',
      'bbbbbbb......bbbbbbb',
      'bsbbbbb......bsbbbbb',
      'bbbbsbb......bbbbsbb',
      'bbbbbbb......bbbbbbb',
      'bsbbbbb......bsbbbbb',
      'bbbbsbb......bbbbsbb',
      '.bbbbb........bbbbb.',
      '.bbbbb........bbbbb.',
    ],
  },
  equip_filter_hob: {
    width: 18, height: 24, color: '#2B2D42', accentColor: '#8D99AE',
    mask: [
      'aaaaaaaaaaaaaaaaaa',
      'abbbbbbbbbbbbbbbba',
      'acbbbbbbbbbbbbbbba',
      'acbbaabbbbaabbbbba',
      'acbbaabbbbaabbbbba',
      'acbbaabbbbaabbbbba',
      'acbbbbbbbbbbbbbbba',
      'acbbbbbbbbbbbbbbba',
      'aabbbbbbbbbbbbbbba',
      'aabbbbbbbbbbbbbbba',
      '.abbbbbbbbbbbbbba.',
      '.aaaaaaaaaaaaaaaa.',
      '..w....aaaa.......',
      '..w....acca.......',
      '..w....acca.......',
      '..w....acca.......',
      '.......acca.......',
      '.......acca.......',
      '.......acca.......',
      '.......acca.......',
      '.......aaaa.......',
      '......abbbba......',
      '......aaaaaa......',
      '.......aaaa.......',
    ],
  },
  equip_addon_prefilter_sponge: {
    width: 6, height: 10, color: '#5C677D', accentColor: '#979DAC',
    mask: [
      '.bbbb.',
      'bbbbbb',
      'bsbbbb',
      'bbbsbb',
      'bbbbbb',
      'bsbbbb',
      'bbbsbb',
      'bbbbbb',
      'bbsbbb',
      '.bbbb.',
    ],
  },
  equip_filter_ugf_box: {
    width: 22, height: 26, color: '#335C67', accentColor: '#E09F3E',
    mask: [
      '................acca..',
      '................acca..',
      '................acca..',
      '................acca..',
      '................acca..',
      '................acca..',
      '................acca..',
      '................acca..',
      '................acca..',
      '................acca..',
      '.aaaaaaaaaaaaaaaaaaaa.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.akbbkkbbkkbbkkbbkkba.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.akbbkkbbkkbbkkbbkkba.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.akbbkkbbkkbbkkbbkkba.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.akbbkkbbkkbbkkbbkkba.',
      '.abbbbbbbbbbbbbbbbbba.',
      '.aaaaaaaaaaaaaaaaaaaa.',
      '.dddddddddddddddddddd.',
    ],
  },
  equip_heater_mini: {
    width: 6, height: 22, color: '#2B2D42', accentColor: '#E63946',
    mask: [
      '.bbbb.',
      '.bllb.',
      '.blab.',
      '.balb.',
      '.blab.',
      '.balb.',
      '.blabk',
      '.balbk',
      '.blab.',
      '.balb.',
      '.blab.',
      '.balb.',
      '.blab.',
      '.balb.',
      '.blabk',
      '.balbk',
      '.blab.',
      '.balb.',
      '.bllb.',
      '.bllb.',
      '.bbbb.',
      '..bb..',
    ],
  },
  equip_cooler_fan: {
    width: 14, height: 8, color: '#457B9D', accentColor: '#A8DADC',
    mask: [
      '....bbbbbb....',
      '..bbkkkkkkbb..',
      '.bbkbbaabbkbb.',
      '.bbkbakkabkbb.',
      '.bbkbakkabkbb.',
      '.bbkbbaabbkbb.',
      '..bbkkkkkkbb..',
      '....kkkkkk....',
    ],
  },
  equip_cooler_chiller: {
    width: 18, height: 16, color: '#1D3557', accentColor: '#48CAE4',
    mask: [
      '...aa........aa...',
      '...aa........aa...',
      '..aaaaaaaaaaaaaa..',
      '..abbbbbbbbbbbba..',
      '..abbbbbbbbbbbba..',
      '..abbaaaaaaaabba..',
      '..abbbbbbbbbbbba..',
      '..abbbbbbbbbbbba..',
      '..abkkkkkkkkkkba..',
      '..abbbbbbbbbbbba..',
      '..abkkkkkkkkkkba..',
      '..abbbbbbbbbbbba..',
      '..abkkkkkkkkkkba..',
      '..abbbbbbbbbbbba..',
      '..aaaaaaaaaaaaaa..',
      '..dddddddddddddd..',
    ],
  },
  equip_light_led_basic: {
    width: 24, height: 6, color: '#ADB5BD', accentColor: '#FFF3B0',
    mask: [
      '..bb................bb..',
      '..bb................bb..',
      '.bbbbbbbbbbbbbbbbbbbbbb.',
      '.baaaaaaaaaaaaaaaaaaaaab',
      '.bbbbbbbbbbbbbbbbbbbbbb.',
      '..bb................bb..',
    ],
  },
  equip_thermometer_glass: {
    width: 4, height: 16, color: '#EDF2F4', accentColor: '#EF233C',
    mask: [
      '.ss.',
      'sbbs',
      'sbss',
      'sbbs',
      'sbss',
      'sbbs',
      'sbss',
      'sbbs',
      'sabs',
      'sabs',
      'sabs',
      'sabs',
      'sabs',
      'saas',
      'saas',
      '.aa.',
    ],
  },
  equip_dish_glass_feeder: {
    width: 16, height: 5, color: '#CAF0F8', accentColor: '#90E0EF',
    mask: [
      '..aaaaaaaaaaaa..',
      '.abbbbbbbbbbbba.',
      'abbbbbbbbbbbbbba',
      '.abbbbbbbbbbbba.',
      '..aaaaaaaaaaaa..',
    ],
  },
  equip_rodi_unit: {
    width: 12, height: 8, color: '#EDF2F4', accentColor: '#00B4D8',
    mask: [
      '.kkkkkkkkkk.',
      '.kssssssssk.',
      'sbs.sbs.sbs.',
      'sbs.sbs.sbs.',
      'sas.sas.sas.',
      'sbs.sbs.sbs.',
      'sbs.sbs.sbs.',
      '.ss..ss..ss.',
    ],
  },

  // --- Substrate tiles (32x12, tiled across the tank floor) ---
  sub_inert_gravel: {
    width: 32, height: 12, color: '#C9B79C', accentColor: '#E6D5B8',
    mask: [
      'sbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbs',
      'bbblbbbbbbbbbblbbbbbbbblbbbbbbbb',
      'bblllbbsbbbbblllbbsbbblllbbsbbbb',
      'bbblbbbbbbbbbblbbbbbbbblbbbbbbbb',
      'bbbbbbbbbbbbbbbbbbbblbbbbbbbbsbb',
      'bbbbbsbbbssbsbbbbbblllbbbbbbbbbb',
      'bsbbbbbbbssbbbbbbbbblbbbbbbbssbb',
      'bbbblbbbbbbbbbbbbbbbbbbbbbbbssbb',
      'bbblllbbbbbbbbbbbbbbbbbbslbbbbbb',
      'bbbblbbbbbbbbbbbssbbbbbblllbbbbb',
      'bbbbbbbbbbbssbbbssbbbbbbblbbbbbb',
      'sbbbbbbbbbbssbbbbbbsbbbbbbbbbbbs',
    ],
  },
  sub_lava_sand: {
    width: 32, height: 12, color: '#D8CFC2', accentColor: '#F0E8DC',
    mask: [
      'bbbbsbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bblbbbbbblbbsbbbbbbbbbbbblbbbbbb',
      'bbbbbbbbbbbbbbbbblbbsbbbbbbbbbbb',
      'bbbbbbbbsbbbbbbbbbbbbbbbbbbbsbbb',
      'bbbbbblbbbbbbblbsbbbbblbbbbbbbbb',
      'bsbbbbbbbbbbbbbbbbbbbbbbsbbbblbb',
      'bbbbbbbbbbsbbbbbbbsbbbbbbbsbbbbb',
      'bbblbbbbbbblbbbbbbbbbbbbbbblbbbb',
      'bbbbbsbbbbbbbbbbbbblbbbbbbbbbbbb',
      'bbbbbbbbbbbbbsbbbbbbbsbbbbbbbbsb',
      'bbbbbbblbbbbbbbblbbbbbbblbbbbbbb',
      'bbbbbbbbbsbbbbbbbsbbbbbbbsbbbbbb',
    ],
  },
  sub_active_stratum: {
    width: 32, height: 12, color: '#3B2F2F', accentColor: '#7A7267',
    mask: [
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbabb.bbbbbbabb.bbbbbbabb.bbbbbb',
      'bbbbbbbbbb.bbbbbbbbbb.bbbbbbbbbb',
      'bbbbabbbbbbbbbbabbbbbbbbbbabbbbb',
      'bbbbbbbbbb.bbbbbbbbbb.bbbbbbbbbb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bb.bbbbbbabb.bbbbbbabb.bbbbbbabb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbbbbbabb.bbbbbbabb.bbbbbbabb.bb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbbabb.bbbbbbabb.bbbbbbabb.bbbbb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    ],
  },
  sub_active_amazonia: {
    width: 32, height: 12, color: '#251E1B', accentColor: '#6C645A',
    mask: [
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbbabbbbbbbbbabbbbbbbbbbabbbbbbb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbbbbbbbabbbbbbbbbbabbbbbbbbbabb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbabbbbbbbbbabbbbbbbbbbabbbbbbbb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'bbbbbbbabbbbbbbbbabbbbbbbbbabbbb',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    ],
  },

  // --- Tools ---
  tool_liquid_test_kit: {
    width: 12, height: 8, color: '#457B9D', accentColor: '#E9C46A',
    mask: [
      'bb..bb..bb..',
      'ab..ab..ab..',
      'ab..ab..ab..',
      'ab..ab..ab..',
      'ab..ab..ab..',
      '.b...b...b..',
      '.bbbbbbbbbb.',
      '..bbbbbbbb..',
    ],
  },
  tool_gh_kh_kit: {
    width: 12, height: 8, color: '#2A9D8F', accentColor: '#F4A261',
    mask: [
      '..bb....bb..',
      '..bb....bb..',
      '.bbbb..bbbb.',
      '.baab..baab.',
      '.baab..baab.',
      '.baab..baab.',
      '.baab..baab.',
      '.bbbb..bbbb.',
    ],
  },
  tool_tds_pen: {
    width: 12, height: 8, color: '#264653', accentColor: '#A8DADC',
    mask: [
      '............',
      '.bbbbbbbbb..',
      '.baaaabbbbb.',
      '.baaaabbbbb.',
      '.bbbbbbbbbb.',
      '..bbbbbbbb..',
      '............',
      '............',
    ],
  },
  tool_refractometer: {
    width: 12, height: 8, color: '#1D3557', accentColor: '#90E0EF',
    mask: [
      '.......aaaa.',
      '......abbba.',
      '.....abbba..',
      '....abbba...',
      '...abbba....',
      '..abbba.....',
      '.abbba......',
      'aabba.......',
    ],
  },
  tool_shrimp_net: {
    width: 12, height: 8, color: '#E9C46A', accentColor: '#F4F1DE',
    mask: [
      '..bbbb......',
      '.baaaab.....',
      '.baadab.....',
      '.baaaabbb...',
      '..bbbb..bb..',
      '........bb..',
      '.........bb.',
      '..........bb',
    ],
  },
  tool_drip_kit: {
    width: 12, height: 8, color: '#90E0EF', accentColor: '#0077B6',
    mask: [
      '.aaaa.......',
      '.a..a.......',
      '.a..a.......',
      '.a...aaaaaa.',
      '.a...bbbbbb.',
      '.a...bbbbbb.',
      '.a...bbbbbb.',
      '.....abbbba.',
    ],
  },

  // --- Water chemistry & remineralizers ---
  chem_dechlorinator: {
    width: 12, height: 8, color: '#00B4D8', accentColor: '#CAF0F8',
    mask: [
      '.....bb.....',
      '.....bb.....',
      '....bbbb....',
      '...bbbbbb...',
      '..bbbbbbbb..',
      '..baaaaaab..',
      '..baaaaaab..',
      '...bbbbbb...',
    ],
  },
  chem_ammonia_bottle: {
    width: 12, height: 8, color: '#E9C46A', accentColor: '#2B2D42',
    mask: [
      '...bb.......',
      '...bb.......',
      '.bbbbbbbbbbb',
      '.baaaaaab.bb',
      '.baaaaaab.bb',
      '.bbbbbbbb.bb',
      '.bbbbbbbbbbb',
      '..bbbbbbbb..',
    ],
  },
  chem_quick_start: {
    width: 12, height: 8, color: '#2A9D8F', accentColor: '#E9C46A',
    mask: [
      '....bbbb....',
      '....bbbb....',
      '...bbbbbb...',
      '..bbbbbbbb..',
      '..babbbbbb..',
      '..bbabbbbb..',
      '..bbbbabbb..',
      '...bbbbbb...',
    ],
  },
  min_gh_kh_plus: {
    width: 12, height: 8, color: '#52B788', accentColor: '#FFFFFF',
    mask: [
      '...bbbbbb...',
      '...bbbbbb...',
      '..bbbbbbbb..',
      '..bwwwwwwb..',
      '..bwwwwwwb..',
      '..bwwwwwwb..',
      '..bbbbbbbb..',
      '...bbbbbb...',
    ],
  },
  min_bee_gh_plus: {
    width: 12, height: 8, color: '#48CAE4', accentColor: '#FFFFFF',
    mask: [
      '....bb......',
      '....bbbb....',
      '...bbbbbb...',
      '..bbbbbbbb..',
      '..bwwwwwwb..',
      '..bwwwwwwb..',
      '..bbbbbbbb..',
      '...bbbbbb...',
    ],
  },
  min_sulawesi_75: {
    width: 12, height: 8, color: '#C1121F', accentColor: '#F6F1E7',
    mask: [
      '.bbbb..bbbb.',
      '.bbbbbbbbbb.',
      '.bbbbbbbbbb.',
      '.baaaaaaaab.',
      '.baaaaaaaab.',
      '.bbbbbbbbbb.',
      '.bbbbbbbbbb.',
      '..bbbbbbbb..',
    ],
  },
  min_sulawesi_85: {
    width: 12, height: 8, color: '#590D22', accentColor: '#FFD166',
    mask: [
      '...aaaaaa...',
      '..aaaaaaaa..',
      '..bbbbbbbb..',
      '..baaaaaab..',
      '..baaaaaab..',
      '..bbbbbbbb..',
      '..bbbbbbbb..',
      '...bbbbbb...',
    ],
  },
  min_brackish_salt: {
    width: 12, height: 8, color: '#FF6B6B', accentColor: '#FFF8F0',
    mask: [
      '..bbbbbbbb..',
      '.bbbbbbbbbb.',
      '.baaaaaaaab.',
      '.baaaaaaaab.',
      '.bbbbbbbbbb.',
      '.bbbbbbbbbb.',
      '.bbbbbbbbbb.',
      '..bbbbbbbb..',
    ],
  },
  ship_pack: {
    width: 12, height: 8, color: '#D4A373', accentColor: '#FAEDCD',
    mask: [
      '..bbbaabbb..',
      '.bbbbaabbbb.',
      '.bbbbaabbbb.',
      '.bwwwaabbbb.',
      '.bwwwaabbbb.',
      '.bbbbaabbbb.',
      '.bbbbaabbbb.',
      '..bbbaabbb..',
    ],
  },

  // --- Botanicals (12x6) ---
  bot_catappa_leaf: {
    width: 12, height: 6, color: '#8D5524', accentColor: '#C68642',
    mask: [
      '....bbbb....',
      '..bbbbbbbb..',
      '.bbbbbbbbbb.',
      'abbbaaaabbba',
      '..bbbbbbbb..',
      '....bbbb....',
    ],
  },
  bot_alder_cones: {
    width: 12, height: 6, color: '#4A2C2A', accentColor: '#7F4F24',
    mask: [
      '......b.....',
      '..b...b...b.',
      '.bbb.bbb.bbb',
      '.bab.bab.bab',
      'baabbaabbaab',
      'babbbabbbabb',
    ],
  },
  bot_cholla_wood: {
    width: 12, height: 6, color: '#B08968', accentColor: '#7F5539',
    mask: [
      '..bbbbbbbb..',
      '.bbbbbbbbbb.',
      'baabbabbaabb',
      'bbbaabbbaabb',
      '.bbbbbbbbbb.',
      '..bbbbbbbb..',
    ],
  },

  // --- Foods (4x4) ---
  food_basic_pellet: {
    width: 4, height: 4, color: '#6C584C', accentColor: '#A98467',
    mask: [
      '.bb.',
      'babb',
      'bbbb',
      '.bb.',
    ],
  },
  food_snowflake: {
    width: 4, height: 4, color: '#F4F1DE', accentColor: '#E9C46A',
    mask: [
      'b..b',
      '.bb.',
      '.bb.',
      'b..b',
    ],
  },
  food_mineral_ball: {
    width: 4, height: 4, color: '#E5E5E5', accentColor: '#A8DADC',
    mask: [
      '.bb.',
      'babb',
      'bbab',
      '.bb.',
    ],
  },
  food_bacter_ae: {
    width: 4, height: 4, color: '#D8F3DC', accentColor: '#52B788',
    mask: [
      '.aa.',
      'aabb',
      'bbbb',
      'bbbb',
    ],
  },

  // --- Decor ---
  decor_marimo_moss_ball: {
    width: 12, height: 12, color: '#2D6A4F',
    mask: [
      '....bbbb....',
      '..bbbbbbbb..',
      '.bbbllbbbbb.',
      '.bbllbbbbbb.',
      'bbblbbbbbbbb',
      'bbllbbbbbbss',
      'bbbbbbbbbbss',
      'bbbbbbbbbbss',
      '.bbbbbbbbss.',
      '.bbbbbbssss.',
      '..bbbsssss..',
      '....ssss....',
    ],
  },
  decor_java_moss_clump: {
    width: 16, height: 12, color: '#40916C',
    mask: [
      '.....bbbbbb.....',
      '...bbbllbbbbb...',
      '..bbllbbbbbbbb..',
      '.bbllbbbbbbbbbb.',
      '.bbbbbbbbllbbbb.',
      'bbbbbbbbllbbbbbb',
      'bbblbbbbbbbbbbbb',
      'bbllbbbbbbbbbbss',
      '.bbbbbbbbbbbsss.',
      '.bbbbbbbbbbssss.',
      '...bbbbssssss...',
      '....sss..sss....',
    ],
  },
  decor_anubias_nana: {
    width: 14, height: 16, color: '#1B4332',
    mask: [
      '.....bbbb.....',
      '...bbllbbbb...',
      '..bllllbbbbb..',
      '.bbllbbbbbbbb.',
      '.bllbbbbbbbbb.',
      'bbbbbbllbbbbbb',
      'bbllbbbbbbbbbb',
      'bbbbbbbbbbllbb',
      'bbbbbbllbbbbbb',
      '.bbbbbbbbbbbb.',
      '..bb.bbbb.bb..',
      '..b...bb...b..',
      '.....bbbb.....',
      '....bbbbbb....',
      '...kkkkkkkk...',
      '....s.s.s.s...',
    ],
  },
  decor_bucephalandra: {
    width: 14, height: 12, color: '#264653',
    mask: [
      '....bb..bb....',
      '...bllbbllb...',
      '..blllbblllb..',
      '.bbllbbbbbllb.',
      '.bllbbbbbbbll.',
      'bblbbbbbbbbllb',
      'bbbbbbllbbbbbb',
      '.bbbbbbbbbbbb.',
      '.bbbb.bb.bbbb.',
      '..bb..bb..bb..',
      '.....bbbb.....',
      '...s..ss..s...',
    ],
  },
  decor_floating_salvinia: {
    width: 20, height: 6, color: '#74C69D',
    mask: [
      '.bbbb.bbbb.bbbb.bbbb',
      '.bllb.bllb.bllb.bllb',
      '.bbbb.bbbb.bbbb.bbbb',
      '..bb...bb...bb...bb.',
      '...s....s....s....s.',
      '..s......s......s...',
    ],
  },
  decor_spider_driftwood: {
    width: 24, height: 20, color: '#7F5539',
    mask: [
      '...........bb...........',
      '..........bllb..........',
      '.........bllbbbb........',
      '..bb....bblbbbbbb....bb.',
      '..bllb...bblbbbbbb..bllb',
      '...bllb...bblbbbb..bllb.',
      '....bllb..bblbbbb.bllb..',
      '.....bllb.bblbbbbbllb...',
      '......bllbbllbbbbbllb...',
      '.......bbllbbbbbbllb....',
      '........bllbbbbbbbl.....',
      '........bblbbbbbbbs.....',
      '.........bblbbbbbs......',
      '.........bblbbbbs.......',
      '..........bbbbbs........',
      '..........bbbbs.........',
      '.........bbbbbb.........',
      '........bb.bb.bb........',
      '.......bb..bb..bb.......',
      '......ss..ss....ss......',
    ],
  },
  decor_dragon_stone: {
    width: 18, height: 16, color: '#9C8973',
    mask: [
      '......bbbbbb......',
      '....bbllllbbbb....',
      '...bllllbbbbbbb...',
      '..bbllbbbbbbbbbb..',
      '.bbllbbbbbbbbbbbb.',
      '.bllbbbbbbbbbbbbb.',
      'bbbbbbbsbbbbbbbbbb',
      'bbllbbbsbbbbbbbsbb',
      'bbllbbbbbbbsbbbsbb',
      'bbbllbbbbbbbbbbsbb',
      'bbbllbbbbbbbbbbssb',
      '.bbbllbbbbbbbbbss.',
      '.bbbbllbbbbbbssss.',
      '..bbbbbbbbssssss..',
      '...bbbbssssssss...',
      '....ssssssssss....',
    ],
  },
  decor_lava_rock: {
    width: 16, height: 14, color: '#4A4E69', accentColor: '#A65F4A',
    mask: [
      '.....bbbbbb.....',
      '...bbbbbbbbbb...',
      '..bbbllbbbbbbb..',
      '.bbllbbbaabbbbb.',
      '.bllbbbbbbbbabb.',
      'bbllbbabbabbbbbb',
      'bllbbbbbbbbabbbb',
      'blbbbabbbbbbbbsb',
      'blbbbbbbbabbbsbb',
      'bbbabbabbbbbbbsb',
      '.bbbbbbbbbbbbss.',
      '.bbbbabbbbbbsss.',
      '..bbbbbbssssss..',
      '....ssssssss....',
    ],
  },
  decor_clay_shrimp_tubes: {
    width: 14, height: 10, color: '#B08968', accentColor: '#6F4E37',
    mask: [
      '...bbbbbbb....',
      '..bbbbbbbbb...',
      '..bbaaaaabb...',
      '..bbaaaaabb...',
      '..bbbbbbbbb...',
      'bbbbbbbbbbbbbb',
      'baaaabbbaaaabb',
      'baaaabbbaaaabb',
      'bbbbbbbbbbbbbb',
      '.bbbbb..bbbbb.',
    ],
  },
  decor_teacup_hide: {
    width: 16, height: 14, color: '#E0AFA0',
    mask: [
      '..bbbbbbbbbb....',
      '..bssssssssb....',
      '..bllllllllb....',
      '..bbbbbbbbbbbbbb',
      '..bbbbllllbbb..b',
      '..bbbbllllbbb..b',
      '..bbbbbbbbbbbbbb',
      '...bbbbbbbbbb...',
      '....bbbbbbbb....',
      '.....bbbbbb.....',
      '.....ssssss.....',
      '..llllllllllll..',
      '.bbbbbbbbbbbbbb.',
      '..ssssssssssss..',
    ],
  },
  decor_moon_pebble: {
    width: 10, height: 10, color: '#C77DFF',
    mask: [
      '...bbbb...',
      '..blllbb..',
      '.bllwbbbb.',
      '.blbbbbbb.',
      'bbbbbbbbbb',
      'bbbbssbbbb',
      'bbbsssbbbb',
      '.bbbsbbbb.',
      '..bbbbbss.',
      '...bbbb...',
    ],
  },
  decor_mini_torii: {
    width: 18, height: 20, color: '#D62828',
    mask: [
      '.bb............bb.',
      '.bbbbbbbbbbbbbbbb.',
      'bbbbbbbbbbbbbbbbbb',
      '..ss....bb....ss..',
      '........bb........',
      'bbbbbbbbbbbbbbbbbb',
      '.ssssssssssssssss.',
      '....bb......bb....',
      '....lb......lb....',
      '....lb......lb....',
      '....lb......lb....',
      '....lb......lb....',
      '....lb......lb....',
      '....lb......lb....',
      '....lb......lb....',
      '....lb......lb....',
      '....lb......lb....',
      '...kbbb....kbbb...',
      '..kkbbbb..kkbbbb..',
      '..kkkkkk..kkkkkk..',
    ],
  },

  // --- Shrimp hats ---
  hat_leaf_sprout: {
    width: 6, height: 4, color: '#52B788', accentColor: '#2D6A4F',
    mask: [
      '.bb.bb',
      'babbab',
      '..bb..',
      '..bb..',
    ],
  },
  hat_cozy_beanie: {
    width: 6, height: 4, color: '#E07A5F', accentColor: '#F6F1E7',
    mask: [
      '..bb..',
      '.bbbb.',
      'bbbbbb',
      'aaaaaa',
    ],
  },
  hat_straw_sunhat: {
    width: 8, height: 4, color: '#E9C46A', accentColor: '#52796F',
    mask: [
      '..bbbb..',
      '..baab..',
      'bbbbbbbb',
      '.ssssss.',
    ],
  },
  hat_berry_beret: {
    width: 7, height: 4, color: '#9D0208', accentColor: '#370617',
    mask: [
      '...a...',
      '..bbbb.',
      '.bbbbbb',
      '..aabb.',
    ],
  },
  hat_top_hat: {
    width: 7, height: 5, color: '#2F3E46', accentColor: '#F2CC8F',
    mask: [
      '.bbbbb.',
      '.bbbbb.',
      '.baaab.',
      '.bbbbb.',
      'bbbbbbb',
    ],
  },
  hat_wizard_cap: {
    width: 8, height: 6, color: '#3A0CA3', accentColor: '#F2CC8F',
    mask: [
      '.....bb.',
      '....bbb.',
      '...bbbb.',
      '..bbabb.',
      '.bbbbbb.',
      'bbbbbbbb',
    ],
  },
  hat_mini_crown: {
    width: 6, height: 4, color: '#F4A261', accentColor: '#F8F9FA',
    mask: [
      '.b.b.b',
      'bbbbbb',
      'babbab',
      'bbbbbb',
    ],
  },

  // --- Vessels (drawn as full glass frames in the renderer, no pixel mask) ---
  vessel_tank_5gal: {
    width: 224, height: 150, color: '#D8ECF2', accentColor: '#2F3E46',
  },
  vessel_tank_10gal: {
    width: 256, height: 156, color: '#D8ECF2', accentColor: '#2F3E46',
  },
  vessel_tank_20gal: {
    width: 284, height: 150, color: '#D8ECF2', accentColor: '#2F3E46',
  },
  vessel_brackish_jar: {
    width: 148, height: 152, color: '#D8ECF2', accentColor: '#2F3E46',
  },

  // --- Visual cues ---
  cue_saddle: {
    width: 2, height: 1, color: '#F4D35E',
    mask: ['aa'],
  },
  cue_berried: {
    width: 5, height: 2, color: '#F4A261',
    mask: [
      'a.a.a',
      '.s.s.',
    ],
  },
  cue_wrod: {
    width: 1, height: 6, color: '#FFFFFF',
    mask: ['w', 'w', 'w', 'w', 'w', 'w'],
  },
  cue_dead_shrimp: {
    width: 12, height: 8, color: '#D8B4A0', accentColor: '#B89B8C',
    mask: DEAD_SHRIMP_MASK,
  },
  cue_zoea_larva: {
    width: 5, height: 4, color: '#FFD6E0', accentColor: '#FF9EB5',
    mask: [
      '..a..',
      '.bbe.',
      '..bb.',
      'b.b..',
    ],
  },
  cue_exuvia: {
    width: 10, height: 4, color: '#E8D8C8', accentColor: '#B89F82',
    mask: [
      '.......a.a',
      '.....ll.a.',
      'lbbbbbbss.',
      'lbbssbbs..',
    ],
  },
  cue_drip_cup: {
    width: 32, height: 24, color: '#CAF0F8', accentColor: '#0077B6',
    mask: [
      DRIP_CUP_TUBE,
      DRIP_CUP_TUBE,
      DRIP_CUP_TUBE,
      DRIP_CUP_TUBE,
      DRIP_CUP_TUBE,
      DRIP_CUP_TUBE,
      DRIP_CUP_RIM,
      dripCupRow(DRIP_CUP_GLASS),
      dripCupRow(DRIP_CUP_WATER),
      dripCupRow(DRIP_CUP_WATER),
      dripCupRow(DRIP_CUP_SURFACE),
      dripCupRow(DRIP_CUP_BUBBLES_A),
      dripCupRow(DRIP_CUP_WATER),
      dripCupRow(DRIP_CUP_BUBBLES_B),
      dripCupRow(DRIP_CUP_WATER),
      dripCupRow(DRIP_CUP_BUBBLES_C),
      dripCupRow(DRIP_CUP_WATER),
      dripCupRow(DRIP_CUP_BUBBLES_A),
      dripCupRow(DRIP_CUP_WATER),
      dripCupRow(DRIP_CUP_BUBBLES_B),
      dripCupRow(DRIP_CUP_WATER),
      dripCupRow(DRIP_CUP_BUBBLES_C),
      dripCupRow(DRIP_CUP_WATER),
      DRIP_CUP_RIM,
    ],
  },
};
