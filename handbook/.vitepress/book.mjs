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
      diagramChapter('Class diagrams', 'class'),
      diagramChapter('Object diagrams', 'object'),
      diagramChapter('Package diagrams', 'package'),
      diagramChapter('Component diagrams', 'component'),
      diagramChapter('Composite Structure diagrams', 'composite-structure', 'JSON reference'),
      diagramChapter('Deployment diagrams', 'deployment'),
      diagramChapter('Profile diagrams', 'profile', 'JSON reference'),
    ],
  },
  {
    text: 'Part III. Describe behavior',
    description: 'Follow what happens when someone uses the system and how its state changes.',
    start: 14,
    items: [
      diagramChapter('Use Case diagrams', 'use-case'),
      diagramChapter('Activity diagrams', 'activity'),
      diagramChapter('State diagrams', 'state'),
      diagramChapter('Flowcharts', 'flowchart'),
    ],
  },
  {
    text: 'Part IV. Describe interactions and time',
    description: 'Follow the messages behind that behavior and read when each change happens.',
    start: 18,
    items: [
      diagramChapter('Sequence diagrams', 'sequence'),
      diagramChapter('Communication diagrams', 'communication', 'JSON reference'),
      diagramChapter('Interaction Overview diagrams', 'interaction-overview', 'JSON reference'),
      diagramChapter('Timing diagrams', 'timing'),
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

function diagramChapter(text, slug, reference = 'Syntax reference') {
  return {
    text,
    link: '/' + slug,
    collapsed: true,
    items: [
      { text: reference, link: '/diagrams/' + slug + '/syntax' },
      { text: 'Examples and use cases', link: '/diagrams/' + slug + '/examples' },
    ],
  };
}
