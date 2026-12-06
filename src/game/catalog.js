// Single source of truth for Andre's profile, contact links, 7 featured projects,
// and the actions offered at each of the 5 island docks. No Three.js or DOM imports.

import { hasSketchbook } from './sketchbooks.js';

export const PROFILE = {
  name: 'Andre Sudi',
  fullName: 'Andre Sudi Yudatama',
  role: 'Software engineer',
  headline: 'Software Engineer · Distributed Systems · Fintech · Inventory Management Systems',
  location: 'Jakarta, Indonesia',
  email: 'andresudiy@gmail.com',
  linkedin: 'https://www.linkedin.com/in/andresudi/',
  github: 'https://github.com/andresudi',
};

export const CORE_STRENGTHS = [
  'Backend services',
  'Financial reconciliation',
  'Distributed systems',
  'Concurrency-safe workflows',
  'Inventory and costing engines',
  'Production incident debugging',
];

export const TECHNICAL_SKILLS = [
  { label: 'Languages', items: 'Golang, Ruby, JavaScript, TypeScript, Java' },
  { label: 'Backend', items: 'Distributed Systems, Microservices, API Design, Event-driven Architecture' },
  { label: 'Infrastructure', items: 'Docker, Kubernetes, Redis, Sidekiq' },
  { label: 'Databases', items: 'MySQL, PostgreSQL, MongoDB' },
  { label: 'Observability', items: 'Datadog, Grafana' },
  { label: 'Cloud', items: 'AWS, GCP, AliCloud' },
];

export const EXPERIENCE = [
  {
    company: 'Mekari (Jurnal)',
    role: 'Software Engineer',
    period: 'Mar 2022 – Present',
    location: 'Jakarta, Indonesia',
    bullets: [
      'Designed and optimized inventory systems handling high-volume stock and financial transactions across multiple warehouses.',
      'Built Golang and Ruby services for stock movements, costing, warehouse operations, and financial reconciliation pipelines.',
      'Developed concurrency-safe workflows using Redis and Sidekiq, preventing race conditions in financial updates.',
      'Resolved data inconsistencies, migration failures, and financial discrepancies; built tools for large-scale correction and validation.',
    ],
  },
  {
    company: 'Warung Pintar',
    role: 'Backend Engineer',
    period: 'Aug 2021 – Mar 2022',
    location: 'Jakarta, Indonesia',
    bullets: [
      'Built high-performance backend services in Golang for a high-traffic sales platform.',
      'Optimized database queries, API latency, and real-time interaction APIs supporting gamification features.',
    ],
  },
  {
    company: 'Bizzy Marketplace',
    role: 'Fullstack Engineer',
    period: 'Aug 2019 – Aug 2021',
    location: 'Jakarta, Indonesia',
    bullets: [
      'Designed and developed the Tokosmart application and CMS for supply chain operations.',
      'Improved user engagement by 25% through notification enhancements while maintaining digital goods platform reliability.',
    ],
  },
  {
    company: 'KlikCair',
    role: 'Fullstack Developer',
    period: 'Dec 2018 – Jul 2019',
    location: 'Jakarta, Indonesia',
    bullets: [
      'Built fintech application features used by 100,000+ users and integrated third-party financial APIs.',
      'Designed database schemas and backend services for core product features.',
    ],
  },
];

export const EDUCATION = {
  institution: 'Swiss German University',
  program: 'Mechatronics Engineering',
  note: 'Double Degree Program: FH Südwestfalen, Germany',
};

export const PROJECT_GROUPS = [
  { id: 'tools', label: 'Developer Tools' },
  { id: 'worlds', label: '3D & Apps' },
  { id: 'blockchain', label: 'Blockchain' },
];

export const PROJECTS = [
  {
    id: 'repo-qa-mcp',
    title: 'Repo Q&A MCP',
    group: 'tools',
    place: 'workshop',
    exhibit: 'workshop',
    actionLabel: 'Enter workshop',
    menuSummary: 'Trace an event across repositories.',
    summary: 'A local tool that helps developers trace questions across repositories.',
    paragraphs: [
      'A local tool that helps developers trace questions across repositories.',
      'New engineers ask “Where is this handled?”, “Who owns this?” and “Which service consumes this event?” again and again. Repo Q&A MCP lets an AI client such as Claude or Cursor answer them straight from your code, across several repositories at once.',
    ],
    note: 'The radio scene is an example trace with made-up services.',
    sourceUrl: 'https://github.com/andresudi/repo-qa-mcp',
  },
  {
    id: 'mysql-mcp-go',
    title: 'MySQL MCP Go',
    group: 'tools',
    place: 'workshop',
    exhibit: 'cargo-ledger',
    actionLabel: 'Cargo ledger',
    menuSummary: 'Find waiting cargo with a read-only query.',
    summary: 'A read-only Model Context Protocol server in Go for querying MySQL safely.',
    paragraphs: [
      'A read-only Model Context Protocol server in Go for querying MySQL safely.',
      'It lets AI assistants inspect schemas and run safe read-only queries against MySQL databases without write access.',
    ],
    note: 'The cargo ledger is a local read-only demo in your browser.',
    sourceUrl: 'https://github.com/andresudi/mysql-mcp-go',
  },
  {
    id: 'palembang-3d',
    title: 'Palembang 3D',
    group: 'worlds',
    place: 'ampera',
    exhibit: 'ampera',
    actionLabel: 'Palembang 3D',
    menuSummary: 'Raise the Ampera Bridge for a pinisi.',
    summary: 'Explore Palembang through a satellite map and a miniature 3D diorama.',
    paragraphs: [
      'Raise the Ampera Bridge’s central span to let a pinisi sail through. Then explore the city in Palembang 3D.',
      'A procedural Three.js diorama of Palembang featuring the Musi River, Ampera Bridge, Benteng Kuto Besak, and Pulau Kemaro.',
    ],
    demoUrl: 'https://andresudi.github.io/palembang-3d/',
    demoLabel: 'Explore Palembang 3D',
    sourceUrl: 'https://github.com/andresudi/palembang-3d',
  },
  {
    id: 'wilwatikta',
    title: 'Wilwatikta',
    group: 'worlds',
    place: 'gate',
    exhibit: 'wilwatikta',
    actionLabel: 'Wilwatikta',
    menuSummary: 'Step through a Majapahit-inspired gate.',
    summary: 'Walk through a fictional East Javanese village inspired by the Majapahit era.',
    paragraphs: [
      'Step through a red-brick candi bentar into a quiet Majapahit-era village courtyard. Then explore the walking world in Wilwatikta.',
    ],
    sourceUrl: 'https://github.com/andresudi/wilwatikta',
  },
  {
    id: 'yoga-fieldbook',
    title: 'Yoga Fieldbook',
    group: 'worlds',
    place: 'house',
    exhibit: 'pose-study',
    actionLabel: 'Pose study',
    menuSummary: 'Explore alignment with a 3D yoga pose.',
    summary: 'An interactive visual fieldbook for studying yoga poses and alignment.',
    paragraphs: [
      'Study alignment and angles in your browser with an interactive pose library designed for visual learning.',
    ],
    demoUrl: 'https://yoga-fieldbook.netlify.app/poses',
    demoLabel: 'Open Fieldbook',
    sourceUrl: 'https://github.com/andresudi/your-practice',
  },
  {
    id: 'voting-smart-contract',
    title: 'Voting Smart Contract',
    group: 'blockchain',
    place: 'lighthouse',
    exhibit: 'voting-contract',
    actionLabel: 'Voting contract',
    menuSummary: 'Cast a vote in a simulated election.',
    summary: 'A Solidity smart contract for transparent electronic elections with one vote per address.',
    paragraphs: [
      'A Solidity smart contract for transparent, publicly verifiable elections: the contract owner opens a voting window, grants voting rights, enforces one vote per address, and exposes the live tally on-chain.',
    ],
    note: 'The ballot box is a local simulated contract with no wallet connection.',
    sourceUrl: 'https://github.com/andresudi/Voting-Smart-Contract',
  },
  {
    id: 'dindie-music',
    title: 'DIndieMusicStreaming',
    group: 'blockchain',
    place: 'lighthouse',
    exhibit: 'music-stream',
    actionLabel: 'Music stream',
    menuSummary: 'See how a music payment is split.',
    summary: 'An ERC20 smart contract for peer-to-peer indie music streaming with 90/10 artist payouts.',
    paragraphs: [
      'A decentralized music streaming smart contract using ERC20 tokens: fans pay indie artists directly with an instant 90% artist / 10% platform split, review cashback, and no middlemen.',
    ],
    note: 'The jukebox is a local simulated contract with no wallet connection.',
    sourceUrl: 'https://github.com/andresudi/DIndieMusicStreaming',
  },
];

export const PLACE_DOCKS = {
  workshop: {
    caption: 'Workshop pier. Enter the workshop or check the cargo ledger.',
    actions: [
      { id: 'enter-workshop', label: 'Enter workshop', kind: 'exhibit', target: 'workshop', projectId: 'repo-qa-mcp' },
      { id: 'cargo-ledger', label: 'Cargo ledger', kind: 'exhibit', target: 'cargo-ledger', projectId: 'mysql-mcp-go' },
    ],
  },
  ampera: {
    caption: 'Ampera pier. Inspect the miniature Palembang 3D bridge.',
    actions: [
      { id: 'open-ampera', label: 'Palembang 3D', kind: 'exhibit', target: 'ampera', projectId: 'palembang-3d' },
    ],
  },
  house: {
    caption: 'Andre’s house. Read About or open the Yoga Fieldbook pose study.',
    actions: [
      { id: 'open-about', label: 'About', kind: 'panel', target: 'about' },
      { id: 'pose-study', label: 'Pose study', kind: 'exhibit', target: 'pose-study', projectId: 'yoga-fieldbook' },
    ],
  },
  gate: {
    caption: 'Wilwatikta gate. Step through the red-brick candi bentar.',
    actions: [
      { id: 'open-wilwatikta', label: 'Wilwatikta', kind: 'exhibit', target: 'wilwatikta', projectId: 'wilwatikta' },
    ],
  },
  lighthouse: {
    caption: 'Lighthouse cape. Get in touch or try the smart contract demos.',
    actions: [
      { id: 'open-contact', label: 'Contact', kind: 'panel', target: 'contact' },
      { id: 'voting-contract', label: 'Voting contract', kind: 'exhibit', target: 'voting-contract', projectId: 'voting-smart-contract' },
      { id: 'music-stream', label: 'Music stream', kind: 'exhibit', target: 'music-stream', projectId: 'dindie-music' },
    ],
  },
  lookout: {
    caption: 'Lookout islet. A lantern marks the pier.',
    actions: [
      { id: 'open-lookout-note', label: 'Read the lookout note', kind: 'panel', target: 'lookout-note' },
    ],
  },
};

/** The exhibits a visitor can enter from a pier, in button order. The workshop is not one of them. */
export function exhibitsAt(placeId) {
  return (PLACE_DOCKS[placeId]?.actions ?? [])
    .filter((action) => action.kind === 'exhibit' && action.target !== 'workshop')
    .map((action) => action.target);
}

export function getProject(id) {
  return PROJECTS.find((project) => project.id === id) ?? null;
}

export function getProjectsByGroup() {
  return PROJECT_GROUPS.map((group) => ({
    ...group,
    projects: PROJECTS.filter((project) => project.group === group.id),
  }));
}

export function getPanelContent(panelId) {
  if (panelId === 'about') {
    return {
      id: 'about',
      kicker: 'About',
      title: 'About Andre',
      paragraphs: [
        'Software Engineer with 7+ years of experience building scalable, high-reliability systems across fintech and SaaS — specialized in Golang and Ruby, distributed systems, financial data integrity, inventory & costing engines, and concurrency-safe workflows.',
      ],
      highlights: [
        ...EXPERIENCE.map((item) => `${item.company} (${item.period}) — ${item.role}`),
        `${EDUCATION.institution} / FH Südwestfalen — ${EDUCATION.program}`,
      ],
      note: '',
      resumeAction: true,
      sketchbookId: 'harbor',
      links: [
        { id: 'panel-linkedin', label: 'LinkedIn ↗', href: PROFILE.linkedin },
        { id: 'panel-github', label: 'GitHub ↗', href: PROFILE.github },
      ],
    };
  }
  if (panelId === 'lookout-note') {
    return {
      id: 'lookout-note',
      kicker: 'Lookout islet',
      title: 'Lookout note',
      paragraphs: [
        'Look for the whale and her calves on the west side of the harbor entrance. Sail a little closer and you may see her tail before she dives.',
      ],
      note: '',
      links: [],
    };
  }
  if (panelId === 'contact') {
    return {
      id: 'contact',
      kicker: 'Contact',
      title: 'Get in touch',
      paragraphs: [
        'Reach out directly by email, connect on LinkedIn, or explore what I’m building on GitHub.',
      ],
      note: '',
      copyEmail: PROFILE.email,
      links: [
        { id: 'panel-email', label: `${PROFILE.email} ↗`, href: `mailto:${PROFILE.email}` },
        { id: 'panel-linkedin', label: 'LinkedIn ↗', href: PROFILE.linkedin },
        { id: 'panel-github', label: 'GitHub ↗', href: PROFILE.github },
      ],
    };
  }
  const project = getProject(panelId) ?? PROJECTS[0];
  const links = [];
  if (project.demoUrl) {
    links.push({ id: 'open-demo', label: `${project.demoLabel ?? 'Open demo'} ↗`, href: project.demoUrl });
  }
  links.push({ id: 'view-source', label: 'View source ↗', href: project.sourceUrl });
  return {
    id: project.id,
    kicker: 'Project',
    title: project.title,
    paragraphs: project.paragraphs,
    note: project.note ?? '',
    sketchbookId: hasSketchbook(project.id) ? project.id : null,
    links,
  };
}
