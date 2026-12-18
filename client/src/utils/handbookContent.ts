export type HandbookTabId =
  | 'start'
  | 'tools'
  | 'water'
  | 'breeding'
  | 'species'
  | 'safety';

export interface HandbookTerm {
  term: string;
  description: string;
}

export interface HandbookSection {
  heading: string;
  paragraphs?: readonly string[];
  bullets?: readonly string[];
  terms?: readonly HandbookTerm[];
  callout?: string;
}

export interface HandbookTab {
  id: HandbookTabId;
  label: string;
  sections: readonly HandbookSection[];
}

export const HANDBOOK_TABS: readonly HandbookTab[] = [
  {
    id: 'start',
    label: 'Start Here',
    sections: [
      {
        heading: 'The Core Loop',
        bullets: [
          'Check in & test — The room runs in compressed real time. Test the water to reveal exact parameters; readings go stale after 24 hours.',
          'Maintain — Top off evaporation with pure RO water and do small partial water changes when chemistry drifts or toxins show up.',
          'Feed — Drop food into the tank. Shrimp graze biofilm between meals, so a little goes a long way.',
          'Inspect & breed — Use the Net & Grading Cup to check sex, grade, and lineage. Females saddle, molt, and become berried to raise shrimplets.',
          'Sell & expand — Sell graded shrimp and culls in the Market, then reinvest in more tanks, gear, and broodstock.',
        ],
      },
      {
        heading: 'Your First Tank',
        paragraphs: [
          'Tank #1 is a pre-cycled 5-gallon starter with 4 Red Cherry shrimp, so you can feed, test, breed, and earn right away. Tanks you add later start uncycled and need time before shrimp can live there.',
        ],
        bullets: [
          'Open the Water Test Kit and run a test to reveal your first readings.',
          'Select Feed, choose a food, and click inside the tank to drop it.',
          'Select Net and click a shrimp (or pick one from the roster) to meet it in the Grading Cup.',
        ],
      },
      {
        heading: "Let the Day Book Guide You",
        paragraphs: [
          "The Breeder's Day Book checks your active tank and shows up to 3 suggested next steps. It prioritizes urgent issues like toxic readings, dead shrimp, or White Ring of Death warnings, then reminds you about stale tests, hungry shrimp, breeding stock, and surplus sales. Press a step's button to jump straight to the right tool.",
        ],
        callout:
          "You can't get permanently stuck: free basic tap water, sponge rinsing, and a free LFS Starter Rescue in the Market keep recovery possible even after a setback.",
      },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    sections: [
      {
        heading: 'What Each Tool Does',
        terms: [
          {
            term: 'Net & Grading Cup',
            description:
              'Select Net, then click a shrimp in the tank (or pick one from the roster). The Grading Cup shows sex, grade, lineage, health, stress, and food level — and lets you move the shrimp, send it to a Cull Tank, remove a dead shrimp, queue it for sale, or equip a cosmetic Shrimp Hat.',
          },
          {
            term: 'Water Test Kit',
            description:
              'Run a Master Liquid Test for TAN, NO2, NO3, and pH, or a GH/KH Drop Test for hardness. Owned TDS Pens and Optical Refractometers appear here for free checks. Each Master or GH/KH test uses one matching reagent and refreshes those readings.',
          },
          {
            term: 'Water Prep & Cycle',
            description:
              'Top off evaporation, perform partial water changes with the right source water, dose bottled bacteria or ammonia for uncycled tanks, seed a mature sponge from another tank, rinse sponges, hot-swap UGF soil boxes, and prepare Sulawesi 8.5 water.',
          },
          {
            term: 'Feed',
            description:
              'Select Feed in the dock, choose a food from the selector, then click the tank to drop it. Aim for a glass feeding dish if you have one. Leftover pellets spoil and pollute the water, so avoid overfeeding.',
          },
          {
            term: 'Algae Scraper',
            description:
              'On desktop select Algae Scraper in the dock and drag across the viewing glass. On mobile open Tools and choose Algae Scraper. Scraping clears green algae cells from the glass.',
          },
          {
            term: 'Hardware & Scape',
            description:
              'Install filters, heaters, coolers, and lights; place botanicals, plants, and decor. Equipment only takes effect once it is installed on that tank.',
          },
        ],
      },
    ],
  },
  {
    id: 'water',
    label: 'Water Chemistry',
    sections: [
      {
        heading: 'Readings Are Stale Until Tested',
        paragraphs: [
          'The Water Log shows your last tested values and when they were measured. Values older than 24 hours become stale, and untested parameters stay hidden until you run a test. The tank always has true chemistry — the open test reveals it.',
        ],
      },
      {
        heading: 'Plain-English Jargon Buster',
        terms: [
          {
            term: 'TAN / NH3 (Ammonia)',
            description:
              'Toxic waste from food and shrimp. Total Ammonia Nitrogen (TAN) should read 0 ppm. High pH and temperature convert more of it into toxic un-ionized NH3, which the clipboard computes for you.',
          },
          {
            term: 'NO2 (Nitrite)',
            description:
              'The middle step of the nitrogen cycle and still toxic. Target 0 ppm. The Day Book flags TAN or NO2 at 0.25 ppm or higher and suggests a partial water change.',
          },
          {
            term: 'NO3 (Nitrate)',
            description:
              'The end product of the cycle — much less toxic, but still a pollutant. Keep it low and do a water change when it climbs; the Day Book flags 40 ppm or higher.',
          },
          {
            term: 'pH',
            description:
              'Acidity on a 0–14 scale. Neocaridina prefer 6.5–7.8, softwater Caridina prefer acidic 5.4–6.5, and Sulawesi Caridina need alkaline 7.4–8.6 water.',
          },
          {
            term: 'GH (General Hardness)',
            description:
              'Dissolved minerals such as calcium and magnesium — crucial for healthy molts. Too low or too unstable can lead to White Ring of Death. Match each species’ target range.',
          },
          {
            term: 'KH (Carbonate Hardness)',
            description:
              'Buffs pH and supports nitrifying bacteria. Active aquasoil strips KH, which is why softwater Caridina are kept on active soil with RO/DI water and GH+ remineralizer.',
          },
          {
            term: 'TDS (Total Dissolved Solids)',
            description:
              'A quick overall check that your source water matches the tank. Use RO/DI plus remineralizer for softwater Caridina; Neocaridina do well around 150–260 ppm.',
          },
          {
            term: 'Salinity (SG)',
            description:
              'Specific gravity for brackish Opae Ula tanks, read with an optical refractometer. Aim for 1.008–1.016 SG mixed with marine salt and aragonite.',
          },
          {
            term: 'Temp',
            description:
              'Species have different temperature bands: Neocaridina 18–26°C, Bee Caridina 20–23°C, and Sulawesi Caridina 27–29.5°C. Extremes stress shrimp and make ammonia more toxic.',
          },
          {
            term: 'Biofilm',
            description:
              'The microbial layer shrimp graze on. It matures over time and feeds shrimplets. Avoid overfeeding as a substitute for a healthy biofilm.',
          },
          {
            term: 'Soil Buffer',
            description:
              'How much pH/KH buffering remains in active aquasoil. It depletes over time; when it runs low, water changes and substrate care matter more.',
          },
        ],
      },
      {
        heading: 'Common Fixes',
        bullets: [
          'Toxins high (TAN, NO2, or NO3): do a partial water change and remove dead shrimp or spoiled pellets.',
          'Evaporation lowers the water level: top off with pure RO water instead of tap, which leaves minerals behind.',
          'White Ring of Death warning: test GH/KH and temperature, stabilize the water, and check that hardness matches the species.',
          'Cloudy water or heavy algae: scrape the glass, cut back feeding, and test for an ammonia or nitrite spike.',
        ],
      },
    ],
  },
  {
    id: 'breeding',
    label: 'Breeding & Grading',
    sections: [
      {
        heading: 'From Saddle to Shrimplets',
        bullets: [
          'Sexing: females usually have a fuller, rounder body and develop a yellow-gold saddle behind the head; males are slimmer and smaller.',
          'Molting & zoomies: a mature female molts, and the molt triggers breeding zoomies in males. She then becomes berried with eggs tucked under her tail.',
          'Shrimplets: berried females carry eggs until they hatch into tiny shrimplets that graze biofilm. Provide cover and avoid sudden parameter swings.',
          'Drip acclimation: moving shrimp between tanks with different water? Use drip acclimation to avoid osmotic shock.',
        ],
      },
      {
        heading: 'Grades, Genetics & Culling',
        bullets: [
          'Grades: every shrimp has a grade score and tier, from Wild up to Painted Fire Red for Neocaridina and C up to SSS for Caridina. Color and pattern drive both grade and sale value.',
          'Genetics: Neocaridina traits are polygenic and can revert toward wild-type if low-grade shrimp breed together. Caridina lines such as PRL, Taiwan Bee, Mischling, Tiger, and Pinto follow recessive Mendelian traits — keep lines separated.',
          'Culling: move pale, off-pattern, or surplus shrimp into a dedicated Cull / Skittles Tank so your main line keeps improving. Culls can still be sold to the LFS.',
          'Breeder Journal: open the Journal from the header or Room menu to track discovered species, best grades, and hints for undiscovered morphs.',
        ],
        callout:
          'Shrimp Hats are purely cosmetic fun — equip or swap them from the Grading Cup whenever you like.',
      },
    ],
  },
  {
    id: 'species',
    label: 'Species & Racks',
    sections: [
      {
        heading: 'Species Need Different Water',
        terms: [
          {
            term: 'Neocaridina (Red Cherry, Pumpkin, etc.)',
            description:
              'Hardy and forgiving — dechlorinated tap water, inert gravel, pH 6.5–7.8, GH 6–8, and KH 2–5 suit them. Tank #1 starts with Red Cherry shrimp.',
          },
          {
            term: 'Caridina — Bee, Taiwan Bee, Tiger, Pinto & Mischling',
            description:
              'Soft, acidic water with very low KH (0–1 dKH for Bees) and stable GH. Usually kept on active aquasoil with RO/DI water and GH+ remineralizer. Selective breeding unlocks PRL, Taiwan Bees, Mischlings, and show-grade Pintos.',
          },
          {
            term: 'Sulawesi Caridina (C. dennerli, C. woltereckae)',
            description:
              'Need warm, alkaline water around pH 7.4–8.6 and 27–29.5°C. Use instant Sulawesi 7.5 or CO2-prepped Sulawesi 8.5 and keep them separate from softwater species.',
          },
          {
            term: 'Opae Ula (Halocaridina rubra)',
            description:
              'Brackish shrimp from Hawaiian anchialine pools. Mix marine salt with aragonite and hold 1.008–1.016 SG with a refractometer.',
          },
          {
            term: 'Multi-Tank Rack',
            description:
              'Every rack tab is completely independent: its own chemistry, substrate, hardware, and shrimp. Run up to 8 tanks to separate species, breeding lines, and cull tanks.',
          },
        ],
      },
      {
        heading: 'Commissioning a New Tank',
        bullets: [
          'Press + Add Tank in the rack strip, choose a vessel and substrate, and name it. New tanks always start uncycled.',
          'Install a filter, then dose bottled bacteria (and ammonia if needed) or seed a mature sponge from an established tank to speed up cycling.',
          'Wait for TAN and NO2 to clear before adding shrimp. Test regularly — the Day Book reminds you while the tank is still cycling.',
          'Plan separate tanks for incompatible chemistry: Neocaridina, softwater Caridina, Sulawesi Caridina, and brackish Opae Ula do not share one set of water parameters.',
        ],
      },
    ],
  },
  {
    id: 'safety',
    label: 'Safety & FAQ',
    sections: [
      {
        heading: 'Stakes Without Unfair Wipes',
        terms: [
          {
            term: 'Offline safety cap',
            description:
              "Shrimp can die from toxins, failed molts, osmotic shock, or temperature extremes while you play. While you are away or idle, harsh values clamp at a critical warning threshold instead of rolling lethal outcomes, so you never return to a silent wipe.",
          },
          {
            term: 'Login grace banner',
            description:
              'When you return to an active hazard, the amber grace banner gives you a fair window to test and fix the water before live lethal rolls resume.',
          },
          {
            term: 'White Ring of Death (WROD)',
            description:
              'A bright white ring behind the carapace warns that a molt failed, usually from unstable GH/KH. Test hardness, stabilize the water, and act quickly.',
          },
          {
            term: 'Starter Rescue',
            description:
              'If you ever have no living shrimp and low cash, open Market to claim a free LFS Starter Rescue colony. Free tap water and sponge rinsing mean you can always recover.',
          },
          {
            term: 'Osmotic shock & temperature',
            description:
              'Match new water temperature, GH/KH, and TDS to the tank before a water change. Use drip acclimation when moving shrimp between tanks, and install a heater or cooler if room temperature swings.',
          },
        ],
      },
      {
        heading: 'Quick Answers',
        bullets: [
          'A shrimp died — what now? Use the Net & Grading Cup to remove dead shrimp promptly; they release ammonia fast.',
          'Food is piling up? Pellets spoil over time and foul the water. Feed less and remove dead shrimp if readings rise.',
          'How do I get better shrimp? Buy broodstock in the Shop, breed your best pair in a suitable tank, grade the offspring, and cull off-pattern shrimp into a Cull Tank.',
          'Where do I buy tanks and gear? Open Shop from the top bar or Room menu. Tank #2 through #8 are commissioned from the rack strip or the Vessels shop tab.',
          'Where do I sell? Open Market from the top bar or Room menu to sell culls to the LFS or graded packs to hobbyists and specialty orders.',
        ],
      },
    ],
  },
];
