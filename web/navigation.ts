export type PageId =
  | 'overview'
  | 'activity'
  | 'connect'
  | 'journey'
  | 'releases'
  | 'retention'
  | 'sales'
  | 'alerts'
  | 'games'
  | 'project'
  | 'settings';

type PageInfo = {
  id: PageId;
  name: string;
  icon: string;
  group?: string;
  /** Fictional design preview without a working backend. */
  preview?: boolean;
  /** Uses the environment and date filters. */
  filters?: 'environment' | 'environment+range';
  heading: [eyebrow: string, title: string, description: string];
};

export const pages: PageInfo[] = [
  {
    id: 'overview',
    name: 'Overview',
    icon: 'overview',
    group: 'YOUR GAME',
    filters: 'environment+range',
    heading: [
      'YOUR GAME. IN FOCUS.',
      'Mission control.',
      'Your players have a story. Find the next chapter worth improving.',
    ],
  },
  {
    id: 'activity',
    name: 'Live activity',
    icon: 'activity',
    filters: 'environment+range',
    heading: [
      'A DIRECT LINE TO YOUR GAME',
      'Watch the signal.',
      'Inspect recent sessions and verify your collection is working.',
    ],
  },
  {
    id: 'connect',
    name: 'Connect your game',
    icon: 'setup',
    heading: [
      'YOUR FIRST SIGNAL STARTS HERE',
      'Connect. Play. Learn.',
      'Install one server script and verify that your game is sending sessions.',
    ],
  },
  {
    id: 'journey',
    name: 'Player journey',
    icon: 'journey',
    group: 'DESIGN PREVIEWS',
    preview: true,
    filters: 'environment+range',
    heading: [
      'FROM FIRST JOIN TO FIRST WIN',
      'Every step matters.',
      'Understand where new players make progress—and where they stop.',
    ],
  },
  {
    id: 'releases',
    name: 'Releases',
    icon: 'releases',
    preview: true,
    filters: 'environment',
    heading: [
      'SHIP. MEASURE. ITERATE.',
      'Make every update count.',
      'Compare releases and find the changes worth investigating.',
    ],
  },
  {
    id: 'retention',
    name: 'Retention',
    icon: 'retention',
    preview: true,
    filters: 'environment',
    heading: [
      'GIVE THEM A REASON TO RETURN',
      'The next visit matters.',
      'See which first-time players come back to your game.',
    ],
  },
  {
    id: 'sales',
    name: 'Purchases',
    icon: 'activity',
    preview: true,
    filters: 'environment',
    heading: [
      'FROM OFFER TO PURCHASE',
      'Your game’s purchases.',
      'Track recorded purchases and understand the steps that lead to them.',
    ],
  },
  {
    id: 'alerts',
    name: 'Alerts & reports',
    icon: 'bolt',
    preview: true,
    filters: 'environment',
    heading: [
      'LET YOUR GAME KEEP YOU INFORMED',
      'Stay in the loop.',
      'Monitor the metrics that matter and get a regular briefing.',
    ],
  },
  {
    id: 'games',
    name: 'Games',
    icon: 'releases',
    group: 'WORKSPACE',
    heading: [
      'EVERY GAME, ITS OWN KEY',
      'Your games.',
      'Register Roblox experiences, manage their ingestion keys and remove their data.',
    ],
  },
  {
    id: 'project',
    name: 'Project & roadmap',
    icon: 'setup',
    heading: [
      'BUILT. MEASURED. UNDERSTOOD.',
      'A personal game observatory.',
      'A working collection pipeline, honest examples, and a focused engineering roadmap.',
    ],
  },
  {
    id: 'settings',
    name: 'Settings',
    icon: 'settings',
    heading: [
      'MAKE IT YOUR WORKSPACE',
      'Behind the scenes.',
      'Your account, invitations for friends, and how long data is kept.',
    ],
  },
];

export const pageInfo = (id: PageId) => pages.find((page) => page.id === id)!;

/** Reads the page from the URL hash, e.g. `#activity`. */
export function currentPage(): PageId {
  const hash = location.hash.slice(1);
  const legacy: Record<string, PageId> = { setup: 'connect', pro: 'project' };
  const id = legacy[hash] ?? hash;
  return pages.some((page) => page.id === id) ? (id as PageId) : 'overview';
}

export const navigate = (page: PageId) => {
  location.hash = page;
};
