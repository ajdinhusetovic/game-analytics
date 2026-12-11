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
  heading: [title: string, description: string];
};

export const pages: PageInfo[] = [
  {
    id: 'overview',
    name: 'Overview',
    icon: 'overview',
    group: 'Your game',
    filters: 'environment+range',
    heading: ['Overview', 'How your game is doing now, and over the period you pick.'],
  },
  {
    id: 'activity',
    name: 'Live activity',
    icon: 'activity',
    filters: 'environment+range',
    heading: ['Live activity', 'Every visit as it arrives. Use it to check that collection works.'],
  },
  {
    id: 'connect',
    name: 'Connect your game',
    icon: 'setup',
    heading: ['Connect your game', 'Install one server script, then check that sessions arrive.'],
  },
  {
    id: 'journey',
    name: 'Player journey',
    icon: 'journey',
    group: 'Design previews',
    preview: true,
    filters: 'environment+range',
    heading: ['Player journey', 'Where new players make progress, and where they stop.'],
  },
  {
    id: 'releases',
    name: 'Releases',
    icon: 'releases',
    preview: true,
    filters: 'environment',
    heading: ['Releases', 'Compare updates and find the changes worth a closer look.'],
  },
  {
    id: 'retention',
    name: 'Retention',
    icon: 'retention',
    preview: true,
    filters: 'environment',
    heading: ['Retention', 'Which first-time players come back.'],
  },
  {
    id: 'sales',
    name: 'Purchases',
    icon: 'activity',
    preview: true,
    filters: 'environment',
    heading: ['Purchases', 'Recorded purchases and the steps that lead to them.'],
  },
  {
    id: 'alerts',
    name: 'Alerts',
    icon: 'bolt',
    preview: true,
    filters: 'environment',
    heading: ['Alerts and reports', 'Rules that watch your numbers, and a regular summary.'],
  },
  {
    id: 'games',
    name: 'Games',
    icon: 'releases',
    group: 'Workspace',
    heading: ['Games', 'Register Roblox experiences, manage their keys, or remove their data.'],
  },
  {
    id: 'project',
    name: 'Roadmap',
    icon: 'setup',
    heading: ['Project and roadmap', 'What works today, what is a preview, and what comes next.'],
  },
  {
    id: 'settings',
    name: 'Settings',
    icon: 'settings',
    heading: ['Settings', 'Your account, invites for friends, and how long data is kept.'],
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
