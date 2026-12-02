export const book = [
  {
    text: 'Part I. Get started',
    description: 'Draw a first diagram and learn what its boxes and arrows mean.',
    start: 1,
    items: [
      { text: 'Install and render a first diagram', link: '/quickstart' },
      { text: 'Core concepts', link: '/concepts' },
      { text: 'Text, JSON, and JavaScript', link: '/authoring' },
    ],
  },
  {
    text: 'Part II. Describe structure',
    description: 'Use those building blocks to name the parts of a system and show how they fit.',
    start: 4,
    items: [
      { text: 'Class diagrams', link: '/class' },
      { text: 'Object diagrams', link: '/object' },
      { text: 'Package diagrams', link: '/package' },
      { text: 'Component diagrams', link: '/component' },
      { text: 'Composite Structure diagrams', link: '/composite-structure' },
      { text: 'Deployment diagrams', link: '/deployment' },
      { text: 'Profile diagrams', link: '/profile' },
    ],
  },
  {
    text: 'Part III. Describe behavior',
    description: 'Follow what happens when someone uses the system and how its state changes.',
    start: 11,
    items: [
      { text: 'Use Case diagrams', link: '/use-case' },
      { text: 'Activity diagrams', link: '/activity' },
      { text: 'State diagrams', link: '/state' },
      { text: 'Flowcharts', link: '/flowchart' },
    ],
  },
  {
    text: 'Part IV. Describe interactions and time',
    description: 'Follow the messages behind that behavior and read when each change happens.',
    start: 15,
    items: [
      { text: 'Sequence diagrams', link: '/sequence' },
      { text: 'Communication diagrams', link: '/communication' },
      { text: 'Interaction Overview diagrams', link: '/interaction-overview' },
      { text: 'Timing diagrams', link: '/timing' },
    ],
  },
  {
    text: 'Part V. Publish and integrate diagrams',
    description: 'Share the drawing or render it as part of a repeatable workflow.',
    start: 19,
    items: [
      { text: 'Rendering and exports', link: '/exports' },
      { text: 'CLI, SDK, and MCP', link: '/tools' },
    ],
  },
  {
    text: 'Reference',
    items: [
      { text: 'Coverage and troubleshooting', link: '/coverage' },
    ],
  },
];
