// Placeholder pixel-art specs for every assetKey (owned by the client asset manifest).
// Simulation/catalog entries in shared/ carry only logical state and assetKeys.
export interface PlaceholderSpec {
  width: number;
  height: number;
  shape: 'rect' | 'circle' | 'rounded' | 'triangle';
  color: string;
  accentColor?: string;
  frames?: number;
}

export const PLACEHOLDER_SPECS: Readonly<Record<string, PlaceholderSpec>> = {
  "shrimp_neo_wild": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#8D7B68"
  },
  "shrimp_neo_red_cherry": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#E63946"
  },
  "shrimp_neo_yellow_neon": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#F4D35E",
    "accentColor": "#FFF3B0"
  },
  "shrimp_neo_orange_sunkist": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#FB8500"
  },
  "shrimp_neo_blue_dream": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#3A86FF"
  },
  "shrimp_neo_green_jade": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#2D6A4F"
  },
  "shrimp_neo_black_rose": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#2B2D42"
  },
  "shrimp_neo_oe_red_demon": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#C1121F",
    "accentColor": "#FF9F1C"
  },
  "shrimp_neo_oe_blue_dream": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#1D4ED8",
    "accentColor": "#FF9F1C"
  },
  "shrimp_neo_oe_green_jade": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#1B7F5A",
    "accentColor": "#FF9F1C"
  },
  "shrimp_neo_oe_yellow_neon": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#D4A017",
    "accentColor": "#FF9F1C"
  },
  "shrimp_neo_oe_black_rose": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#1B1B2F",
    "accentColor": "#FF9F1C"
  },
  "shrimp_car_tangerine_tiger": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#F77F00",
    "accentColor": "#370617"
  },
  "shrimp_car_crs": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#FF4D6D",
    "accentColor": "#FFFFFF"
  },
  "shrimp_car_cbs": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#1D1E22",
    "accentColor": "#FFFFFF"
  },
  "shrimp_car_mischling": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#FF6B81",
    "accentColor": "#F1FAEE"
  },
  "shrimp_car_blue_bolt": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#48CAE4",
    "accentColor": "#CAF0F8"
  },
  "shrimp_car_king_kong": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#111111",
    "accentColor": "#E5E5E5"
  },
  "shrimp_car_red_panda": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#9D0208",
    "accentColor": "#FFFFFF"
  },
  "shrimp_car_oebt": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#1D3557",
    "accentColor": "#FF9F1C"
  },
  "shrimp_car_tibee": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#8D99AE",
    "accentColor": "#EDF2F4"
  },
  "shrimp_car_pinto_zebra": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#1B1B1B",
    "accentColor": "#FFFFFF"
  },
  "shrimp_car_galaxy_pinto": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#22223B",
    "accentColor": "#F8F9FA"
  },
  "shrimp_car_metallic_boa": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#14213D",
    "accentColor": "#C0FDFF"
  },
  "shrimp_amano": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#A8DADC",
    "accentColor": "#457B9D"
  },
  "shrimp_opae_ula": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#FF6B6B"
  },
  "shrimp_sulawesi_cardinal": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#9B1D20",
    "accentColor": "#FFFFFF"
  },
  "shrimp_sulawesi_harlequin": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#590D22",
    "accentColor": "#FFD166"
  },
  "shrimp_whim_matcha": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#70A9A1",
    "accentColor": "#CFE1B9"
  },
  "shrimp_whim_starlight": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#9B5DE5",
    "accentColor": "#FEE440"
  },
  "shrimp_whim_boba": {
    "width": 12,
    "height": 8,
    "frames": 1,
    "shape": "rounded",
    "color": "#6F4E37",
    "accentColor": "#F3D5B5"
  },
  "equip_filter_sponge_sm": {
    "width": 16,
    "height": 24,
    "shape": "rect",
    "color": "#4A4E69",
    "accentColor": "#9A8C98"
  },
  "equip_filter_sponge_dual": {
    "width": 20,
    "height": 24,
    "shape": "rect",
    "color": "#3D405B",
    "accentColor": "#81B29A"
  },
  "equip_filter_hob": {
    "width": 18,
    "height": 24,
    "shape": "rect",
    "color": "#2B2D42",
    "accentColor": "#8D99AE"
  },
  "equip_addon_prefilter_sponge": {
    "width": 6,
    "height": 10,
    "shape": "rect",
    "color": "#5C677D",
    "accentColor": "#979DAC"
  },
  "equip_filter_ugf_box": {
    "width": 22,
    "height": 26,
    "shape": "rect",
    "color": "#335C67",
    "accentColor": "#E09F3E"
  },
  "equip_heater_mini": {
    "width": 6,
    "height": 22,
    "shape": "rect",
    "color": "#2B2D42",
    "accentColor": "#E63946"
  },
  "equip_cooler_fan": {
    "width": 14,
    "height": 8,
    "shape": "rect",
    "color": "#457B9D",
    "accentColor": "#A8DADC"
  },
  "equip_cooler_chiller": {
    "width": 18,
    "height": 16,
    "shape": "rect",
    "color": "#1D3557",
    "accentColor": "#48CAE4"
  },
  "equip_light_led_basic": {
    "width": 24,
    "height": 6,
    "shape": "rect",
    "color": "#ADB5BD",
    "accentColor": "#FFF3B0"
  },
  "equip_thermometer_glass": {
    "width": 4,
    "height": 16,
    "shape": "rect",
    "color": "#EDF2F4",
    "accentColor": "#EF233C"
  },
  "equip_dish_glass_feeder": {
    "width": 16,
    "height": 5,
    "shape": "rect",
    "color": "#CAF0F8",
    "accentColor": "#90E0EF"
  },
  "sub_inert_gravel": {
    "width": 32,
    "height": 12,
    "shape": "rect",
    "color": "#C9B79C",
    "accentColor": "#C9B79C"
  },
  "sub_lava_sand": {
    "width": 32,
    "height": 12,
    "shape": "rect",
    "color": "#D8CFC2",
    "accentColor": "#D8CFC2"
  },
  "sub_active_stratum": {
    "width": 32,
    "height": 12,
    "shape": "rect",
    "color": "#3B2F2F",
    "accentColor": "#7A7267"
  },
  "sub_active_amazonia": {
    "width": 32,
    "height": 12,
    "shape": "rect",
    "color": "#251E1B",
    "accentColor": "#6C645A"
  },
  "tool_liquid_test_kit": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#457B9D",
    "accentColor": "#E9C46A"
  },
  "tool_gh_kh_kit": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#2A9D8F",
    "accentColor": "#F4A261"
  },
  "tool_tds_pen": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#264653",
    "accentColor": "#A8DADC"
  },
  "tool_refractometer": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#1D3557",
    "accentColor": "#90E0EF"
  },
  "tool_shrimp_net": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#E9C46A",
    "accentColor": "#F4F1DE"
  },
  "tool_drip_kit": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#90E0EF",
    "accentColor": "#0077B6"
  },
  "equip_rodi_unit": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#EDF2F4",
    "accentColor": "#00B4D8"
  },
  "chem_dechlorinator": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#00B4D8",
    "accentColor": "#CAF0F8"
  },
  "chem_ammonia_bottle": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#E9C46A",
    "accentColor": "#2B2D42"
  },
  "chem_quick_start": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#2A9D8F",
    "accentColor": "#E9C46A"
  },
  "min_gh_kh_plus": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#52B788",
    "accentColor": "#FFFFFF"
  },
  "min_bee_gh_plus": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#48CAE4",
    "accentColor": "#FFFFFF"
  },
  "min_sulawesi_75": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#C1121F",
    "accentColor": "#F6F1E7"
  },
  "min_sulawesi_85": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#590D22",
    "accentColor": "#FFD166"
  },
  "min_brackish_salt": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#FF6B6B",
    "accentColor": "#FFF8F0"
  },
  "bot_catappa_leaf": {
    "width": 12,
    "height": 6,
    "shape": "rounded",
    "color": "#8D5524",
    "accentColor": "#C68642"
  },
  "bot_alder_cones": {
    "width": 12,
    "height": 6,
    "shape": "rounded",
    "color": "#4A2C2A",
    "accentColor": "#7F4F24"
  },
  "bot_cholla_wood": {
    "width": 12,
    "height": 6,
    "shape": "rounded",
    "color": "#B08968",
    "accentColor": "#7F5539"
  },
  "food_basic_pellet": {
    "width": 4,
    "height": 4,
    "shape": "rounded",
    "color": "#6C584C",
    "accentColor": "#A98467"
  },
  "food_snowflake": {
    "width": 4,
    "height": 4,
    "shape": "rounded",
    "color": "#F4F1DE",
    "accentColor": "#E9C46A"
  },
  "food_mineral_ball": {
    "width": 4,
    "height": 4,
    "shape": "rounded",
    "color": "#E5E5E5",
    "accentColor": "#A8DADC"
  },
  "food_bacter_ae": {
    "width": 4,
    "height": 4,
    "shape": "rounded",
    "color": "#D8F3DC",
    "accentColor": "#52B788"
  },
  "ship_pack": {
    "width": 12,
    "height": 8,
    "shape": "rounded",
    "color": "#D4A373",
    "accentColor": "#FAEDCD"
  },
  "decor_marimo_moss_ball": {
    "width": 12,
    "height": 12,
    "shape": "circle",
    "color": "#2D6A4F"
  },
  "decor_java_moss_clump": {
    "width": 16,
    "height": 12,
    "shape": "circle",
    "color": "#40916C"
  },
  "decor_anubias_nana": {
    "width": 14,
    "height": 16,
    "shape": "circle",
    "color": "#1B4332"
  },
  "decor_bucephalandra": {
    "width": 14,
    "height": 12,
    "shape": "circle",
    "color": "#264653"
  },
  "decor_floating_salvinia": {
    "width": 20,
    "height": 6,
    "shape": "circle",
    "color": "#74C69D"
  },
  "decor_spider_driftwood": {
    "width": 24,
    "height": 20,
    "shape": "rounded",
    "color": "#7F5539"
  },
  "decor_dragon_stone": {
    "width": 18,
    "height": 16,
    "shape": "rounded",
    "color": "#9C8973"
  },
  "decor_lava_rock": {
    "width": 16,
    "height": 14,
    "shape": "rounded",
    "color": "#4A4E69"
  },
  "decor_clay_shrimp_tubes": {
    "width": 14,
    "height": 10,
    "shape": "rounded",
    "color": "#B08968"
  },
  "decor_teacup_hide": {
    "width": 16,
    "height": 14,
    "shape": "rounded",
    "color": "#E0AFA0"
  },
  "decor_moon_pebble": {
    "width": 10,
    "height": 10,
    "shape": "rounded",
    "color": "#C77DFF"
  },
  "decor_mini_torii": {
    "width": 18,
    "height": 20,
    "shape": "rounded",
    "color": "#D62828"
  },
  "hat_leaf_sprout": {
    "width": 6,
    "height": 4,
    "shape": "rounded",
    "color": "#52B788",
    "accentColor": "#2D6A4F"
  },
  "hat_cozy_beanie": {
    "width": 6,
    "height": 4,
    "shape": "rounded",
    "color": "#E07A5F",
    "accentColor": "#F6F1E7"
  },
  "hat_straw_sunhat": {
    "width": 8,
    "height": 4,
    "shape": "rounded",
    "color": "#E9C46A",
    "accentColor": "#52796F"
  },
  "hat_berry_beret": {
    "width": 7,
    "height": 4,
    "shape": "rounded",
    "color": "#9D0208",
    "accentColor": "#370617"
  },
  "hat_top_hat": {
    "width": 7,
    "height": 5,
    "shape": "rounded",
    "color": "#2F3E46",
    "accentColor": "#F2CC8F"
  },
  "hat_wizard_cap": {
    "width": 8,
    "height": 6,
    "shape": "rounded",
    "color": "#3A0CA3",
    "accentColor": "#F2CC8F"
  },
  "hat_mini_crown": {
    "width": 6,
    "height": 4,
    "shape": "rounded",
    "color": "#F4A261",
    "accentColor": "#F8F9FA"
  },
  "vessel_tank_5gal": {
    "width": 224,
    "height": 150,
    "shape": "rect",
    "color": "#D8ECF2",
    "accentColor": "#2F3E46"
  },
  "vessel_tank_10gal": {
    "width": 256,
    "height": 156,
    "shape": "rect",
    "color": "#D8ECF2",
    "accentColor": "#2F3E46"
  },
  "vessel_tank_20gal": {
    "width": 284,
    "height": 150,
    "shape": "rect",
    "color": "#D8ECF2",
    "accentColor": "#2F3E46"
  },
  "vessel_brackish_jar": {
    "width": 148,
    "height": 152,
    "shape": "rect",
    "color": "#D8ECF2",
    "accentColor": "#2F3E46"
  },
  "cue_saddle": {
    "width": 2,
    "height": 1,
    "shape": "rect",
    "color": "#F4D35E"
  },
  "cue_berried": {
    "width": 5,
    "height": 2,
    "shape": "circle",
    "color": "#F4A261"
  },
  "cue_wrod": {
    "width": 1,
    "height": 6,
    "shape": "rect",
    "color": "#FFFFFF"
  },
  "cue_dead_shrimp": {
    "width": 12,
    "height": 8,
    "shape": "rect",
    "color": "#D8B4A0",
    "accentColor": "#B89B8C"
  },
  "cue_zoea_larva": {
    "width": 5,
    "height": 4,
    "shape": "rounded",
    "color": "#FFD6E0",
    "accentColor": "#FF9EB5"
  },
  "cue_exuvia": {
    "width": 10,
    "height": 4,
    "shape": "rounded",
    "color": "#E8D8C8",
    "accentColor": "#C9B79C"
  },
  "cue_drip_cup": {
    "width": 32,
    "height": 24,
    "shape": "rect",
    "color": "#CAF0F8",
    "accentColor": "#0077B6"
  }
};
