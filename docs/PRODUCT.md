# Product Specification — Shrimply Awesome (Hardcore Breeder Edition)

## 1. Vision

**Shrimply Awesome** is a hardcore, pixel-art dwarf shrimp keeping and selective breeding simulator for the web. Players build and manage a living **Multi-Tank Shrimp Rack** in compressed 24/7 real time—cycling new aquariums, testing and dialing in real water chemistry, installing specialized gear, selectively breeding and culling shrimp lines, and selling graded offspring to fund ever-rarer colonies.

The experience sits at the intersection of a **Tamagotchi-style living ecosystem** and a **deep hobbyist breeder simulator**:
- **Authentic Shrimp Husbandry:** Water chemistry (`TAN` / dynamic un-ionized `NH3`, `NO2`, `NO3`, `pH`, `GH`, `KH`, derived ionic `TDS`, brackish `SG`, `Temp`), AOA/comammox nitrogen cycling, biofilm maturation, active aquasoil CEC depletion, UGF hot-swapping, and drip acclimation all matter.
- **Meaningful Stakes (Fair, Not Cruel):** Shrimp can die from ammonia spikes, failed molts (White Ring of Death), osmotic shock, or temperature extremes—with visible warning cues, a grace window to intervene, and an **offline safety cap** so colonies never silently wipe while you sleep.
- **Deep Genetics & Selective Breeding:** Manage sexed colonies (`M/F`), prevent wild-type reversion and unlock recessive **Orange Eye *Neocaridina***, unlock recessive *Caridina* Taiwan Bees through Mischling projects, cull low-grade shrimp into a dedicated Cull Tank, and breed show-grade Pintos, Metallic Boas, and Sulawesi *Caridina*.
- **Hobbyist Charm Preserved:** While the core simulation is grounded in real aquarium science, pixel-art charm shines through with tactile tools, optional cosmetic **Shrimp Hats**, and rare whimsical easter-egg morphs.

---

## 2. Core Gameplay Loop

1. **Check In & Test (Compressed 24/7 Real-Time)**
   - Your Shrimp Rack evolves continuously in compressed real time between sessions (with offline mortality protection).
   - Exact water parameters are hidden/stale until you run tactile tests with your **Liquid Test Kit** (`TAN`, `NO2`, `NO3`, `pH`, `GH`, `KH`), dip your **Digital TDS Pen** (freshwater) or **Optical Refractometer** (brackish `SG`), or check the **Thermometer**.
2. **Maintain & Commission Tanks**
   - **Day 1 Onboarding:** Tank #1 starts as a **pre-cycled 5-gallon starter tank** (seeded by the Local Fish Store with inert gravel, a sponge filter, and 4 starter low-grade Red Cherry shrimp) plus a starter net, test-kit reagents, and starter food so you immediately feed, test, breed, and earn money.
   - **Expand the Rack:** Every new tank you buy (Tank #2 up to Tank #8) starts **uncycled**. Dose ammonia (or let heavy-leach Amazonia cycle itself!) and wait ~2–3 real days—or squeeze a pH-matched **mature sponge filter** from Tank #1 to seed AOA/nitrifiers and cut cycling time dramatically.
   - **Water Prep & Care:** Perform parameter-matched `10–25%` water changes (using dechlorinated tap water for *Neocaridina*, **RO/DI + GH+** for softwater *Caridina*, instant **Sulawesi 7.5** or CO₂-prepped **Sulawesi 8.5** for Sulawesi *Caridina*, and **Marine Salt + Aragonite** for brackish *Opae Ula*), top off evaporation with pure RO water, feed via glass dishes, and hot-swap UGF soil boxes without stressing colonies.
3. **Breed, Grade & Cull**
   - Watch females develop **saddles**, molt to trigger male **zoomies**, become **berried**, and hatch biofilm-grazing **shrimplets**.
   - Use your **Fine-Mesh Net & Grading Cup** to inspect each shrimp's sex, grade (`Wild` → `Painted Fire Red` or `C` → `SSS`), and lineage.
   - **Cull** pale or off-pattern males and females into a **Cull / Skittles Tank** (using **Drip Acclimation** when moving between tanks with different parameters) so your primary breeding lines climb in grade.
4. **Sell & Reinvest (`$` Breeder Economy)**
   - **Local Fish Store (LFS):** Instant bulk buyer for culls and Skittles mixes.
   - **Hobbyist Marketplace:** Sell graded packs at higher margins (requires shipping supplies like breather bags & insulated boxes, plus transparent water parameters).
   - **Specialty Breeder Orders & Conservation Grants:** High-value commissions for show-grade K14 PRL, Orange Eye *Neocaridina*, Metallic Boas, and endangered Sulawesi *Caridina* conservation grants.
   - Reinvest `$` into additional rack tanks, an **RO/DI Unit**, **Active Buffering Aquasoil**, **Heaters/Chillers**, **UGF Boxes**, and elite starter broodstock.

---

## 3. Design Pillars

| Pillar | What It Means in Practice |
| :--- | :--- |
| **Real Hobby Science** | Every mechanic (nitrogen cycle, 0-KH active soil, WROD molting failure, Mischling recessive genes, drip acclimation) mirrors real dwarf shrimp keeping. |
| **Fair Hardcore Stakes** | Mistakes have real consequences (mortality, dropped eggs, wild-type reversion), but clear visual/test warnings and an offline safety cap prevent cheap, unpreventable wipes. |
| **Tactile & Readable** | Testing water with color-matching vials, netting shrimp into a grading cup, dripping acclimation lines, and scraping glass algae all feel hands-on. |
| **Multi-Tank Mastery** | Incompatible species chemistry (*Neocaridina* vs. *Caridina* vs. *Sulawesi*) and culling naturally drive the classic hobbyist "Multiple Tank Syndrome" rack. |
| **Creator-Ready Pixel Art** | Built on a crisp `320 × 200` pixel grid with recognizable Placeholder Sprites and a swappable asset manifest so hand-drawn sprites drop in with zero simulation changes. |

---

## 4. Scope & Phased Overhaul

### Milestone 1: Hardcore Breeder Core
- Multi-tank **Shrimp Rack** (up to 8 independent tanks; Tank #1 pre-cycled starter, Tank #2+ uncycled).
- Full water chemistry (`NH3`, `NO2`, `NO3`, `pH`, `GH`, `KH`, `TDS`, `Temp`, `Biofilm`, Active Soil depletion) + tactile testing gear.
- Compressed 24/7 real-time simulation with mortality, grace windows, and offline safety cap.
- Dual-system genetics: sexed breeding, polygenic grading + wild-type reversion (*Neocaridina*), and Mendelian recessive lines (*Caridina* PRL/TB/Mischling/Pinto).
- Netting, culling, tank-to-tank transfers with **Drip Acclimation**.
- Full equipment & consumables shop (filters, substrates, RO/DI, remineralizers, heaters/chillers, botanicals, feeding dishes, test kits, shipping gear).
- Cash (`$`) economy across **LFS**, **Hobbyist Marketplace**, and **Specialty Breeder Orders** + anti-soft-lock safety net.
- Preserved whimsical easter eggs: cosmetic **Shrimp Hats** & rare whimsical side-collectible mutations.

### Milestone 2: Pests, Parasites & Environmental Hazards
- **Planaria** infestations (triangle-headed eyespotted flatworms vs. harmless *Rhabdocoela*) + Glass Planaria Traps & No-Planaria treatments (with multi-month residual snail toxicity).
- **Hydra** (stinging polyps on glass/decor) treated via tank-wide dewormer or fry-food starvation.
- ***Scutariella japonica*** rostrum flatworm + targeted 30–60s non-iodized salt dip + 21-day shed-molt removal.
- **Authentic Copper Hazards** (copper fish meds, copper plumbing, unquarantined nursery plants—not planted-tank fertilizers).
- **Seasonal Room Temperature Swings** (summer heatwaves threatening *Caridina* without cooling fans/chillers; winter cold snaps).
- **Biofilm Booster (Bacter AE) Overdose** risk (bacterial bloom & dissolved oxygen crash).

### Post-Overhaul Milestones
- Creator custom pixel-art sprite drop-in & soundscape polish.
- Friend Shrimp Room visits (`is_public` & `share_slug`) and player-to-player lineage trading.

---

## 5. Non-Goals

- **No pay-to-win or gacha monetization:** All tanks, gear, and broodstock are earned purely through skillful breeding and trading.
- **No unpreventable offline wipes:** Real-time stakes never punish players simply for sleeping or taking a weekend off.
- **No heavy 3D/WebGL pipeline:** Stay strictly on crisp 2D HTML5 Canvas pixel art.
