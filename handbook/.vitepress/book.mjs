export const book = [
  {
    text: 'Part I. Get started',
    description: 'Draw a first diagram, learn to read its marks, and choose a view for your question.',
    start: 1,
    items: [
      { text: 'Install and render a first diagram', link: '/quickstart' },
      { text: 'How to read a diagram', link: '/read-a-diagram' },
      { text: 'Tour the diagrams Inkstick supports', link: '/diagram-tour' },
      { text: 'One system, several diagrams', link: '/one-system-several-diagrams' },
      { text: 'From source to drawing', link: '/concepts' },
      { text: 'Text, JSON, and JavaScript', link: '/authoring' },
    ],
  },
  {
    text: 'Part II. Describe structure',
    description: 'Use those building blocks to name the parts of a system and show how they fit.',
    start: 7,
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
    start: 14,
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
    start: 18,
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
    start: 22,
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
