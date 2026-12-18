export interface TourStep {
  id: 'rack' | 'daybook' | 'tank' | 'water-log' | 'tool-dock';
  target: string;
  title: string;
  body: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'rack',
    target: '[data-tour="rack"]',
    title: 'Your Shrimp Rack',
    body: 'Each tab is its own independent tank with its own water and shrimp. Tap a tab to switch, or use + Add Tank to commission a new uncycled tank (up to 8).',
  },
  {
    id: 'daybook',
    target: '[data-tour="daybook"]',
    title: "Breeder's Day Book",
    body: "This checks your active tank and suggests up to 3 next steps. Press a step's button to jump straight to the right tool.",
  },
  {
    id: 'tank',
    target: '[data-tour="tank"]',
    title: 'Your Tank',
    body: 'Pick Net and click a shrimp to open its Grading Cup, or pick Feed and click the tank to drop food. Quick Feed/Scrape buttons and the colony roster sit just below.',
  },
  {
    id: 'water-log',
    target: '[data-tour="water-log"]',
    title: 'Water Log',
    body: 'Readings stay untested or stale until you test them. Run tests from the Test Kit to reveal exact values — toxic readings show up as warnings.',
  },
  {
    id: 'tool-dock',
    target: '[data-tour="tool-dock"]',
    title: 'Your Tools',
    body: 'Net inspects shrimp, Feed drops food, Test opens the Water Test Kit, Water handles water changes and cycling, and Tools (or Hardware & Scape on desktop) covers the Algae Scraper and equipment.',
  },
];
