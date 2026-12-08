# Product Specification — Shrimply Awesome

## 1. Vision

**Shrimply Awesome** is a cozy, pixel-art shrimp terrarium caretaking simulator for the web. Players tend a living glass jar in real time—scraping algae, refreshing water, pinching in food, arranging moss and decor, and raising a thriving colony of real and whimsical shrimp.

The experience sits at the intersection of a **Tamagotchi-style living pet** and a **cozy aquascaping diorama**:
- **Active, tactile caretaking** gives players a genuine reason to check in and interact with their tank.
- **Zero-stress, non-lethal design** guarantees shrimp never die. Instead, neglect makes the jar feel sleepy and overgrown, making the act of cleaning and restoring it deeply satisfying.
- **Discovery & collection** rewards consistent care with breeding, rare whimsical shrimp morphs, and new decor/jar upgrades.

---

## 2. Core Gameplay Loop

1. **Check In (24/7 Real-Time Evolution)**
   - The terrarium evolves continuously in real time, even while the browser is closed.
   - Returning after a few hours reveals freshly dropped molts/pearls, nibbled biofilm, and light algae specks.
   - Returning after days reveals thick algae on the glass, cloudy water, and sulking shrimp tucked into the moss—ready to be nursed back to peak shimmer.
2. **Tend the Tank (4 Caretaking Pillars)**
   - **Refresh Water** (top-off / gentle water change) to restore clarity.
   - **Feed Shrimp** (drop sinking pellets for hungry shrimp without leaving uneaten leftovers to spoil).
   - **Manage Algae** (scrape glass with a tactile scraper; leave a little biofilm for grazing).
   - **Curate Comfort** (place moss, stones, driftwood, and cozy trinkets to boost hiding spots and happiness).
3. **Thrive & Earn**
   - Happy, well-tended shrimp display vibrant colors, swim and graze actively, molt into collectible **Pearls / Molts** (soft currency), and occasionally become **berried** (carrying eggs) to hatch tiny shrimplets.
4. **Expand & Collect**
   - Spend currency in the **Shrimp Shop** on new shrimp morphs, plants, hardscape, whimsical decor, and jar size upgrades.
   - Unlock rare **whimsical shrimp variants** (e.g., Matcha, Sakura, Starlight) by meeting cozy tank conditions or placing themed decor.
   - Record every discovered morph in the **Shrimp Journal**.

---

## 3. Design Pillars

| Pillar | What It Means in Practice |
| :--- | :--- |
| **Cozy, Never Punishing** | No death states, no permanent loss, no harsh red warning alarms. Bad conditions look *overgrown and sleepy*, not gruesome. |
| **Meaningful Care Incentive** | Caretaking visibly transforms the tank: dull, hiding shrimp perk up, shimmer, graze, breed, and drop currency once tended. |
| **Tactile & Playful** | Tools feel good to use (scraping algae off the glass, dropping sinking pellets that shrimp swarm, tapping the glass gently). |
| **Real + Whimsical Charm** | Grounded in lovable real shrimp behavior (molting, grazing, berried eggs, moss balls) spiced with charming fantasy variants. |
| **Creator-Ready Pixel Art** | Built from day one on a crisp pixel grid with clean placeholder shapes so the owner can drop in hand-drawn pixel art seamlessly. |

---

## 4. MVP Scope vs. Future Milestones

### In Scope for MVP (v1)
- User authentication (sign up / sign in) and cloud-synced tank state in PostgreSQL.
- **One upgradable terrarium** per player (starts as a small starter jar; can upgrade vessel capacity).
- Full 24/7 real-time simulation engine for the 4 caretaking pillars.
- Tactile tool bar: **Water Pitcher**, **Food Pinch**, **Algae Scraper**, **Decor Placement / Edit Mode**, and **Collect Molts/Pearls**.
- Starter + unlockable catalog of **real & whimsical shrimp** and **plants/decor**.
- Breeding (berried state -> shrimplets) and **Shrimp Journal** discovery log.
- Placeholder-first pixel-art renderer with swappable asset manifest.

### Implemented Post-MVP Polish (Milestone 5+)
- **Toggleable cozy soundscape:** Optional gentle water, scraping, feed plop, and pearl chimes.
- **Cosmetic Shrimp Hats:** Purchasable hats in the shop that can be equipped, swapped, and stored in Inspect mode.

### Out of Scope for MVP (Planned for Post-MVP)
- **Multiple tanks per user** (DB schema supports it from day one; UI comes in a later milestone).
- **Visiting friends' tanks** (read-only/treat-dropping social visits via shareable link; `is_public` & `share_slug` reserved in DB).
- Trading/gifting shrimp between players.
- Native mobile apps (web-first, responsive layout).

---

## 5. Non-Goals

- **No realistic aquarium failure simulation:** We are not modeling fatal ammonia spikes, pH crashes, or shrimp mortality.
- **No aggressive monetization or gacha paywalls:** All shrimp morphs and decor are earnable through cozy play.
- **No heavy 3D/WebGL pipeline:** Stay strictly on crisp 2D HTML5 Canvas pixel art.
