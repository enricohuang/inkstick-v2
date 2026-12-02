import { defineConfig } from 'vitepress';
import inkGrammar from './ink.tmLanguage.json' with { type: 'json' };

const pagesPath = process.env.PAGES_BASE_PATH?.replace(/\/$/, '') ?? '';
const repository = 'https://github.com/enricohuang/inkstick-v2';

export default defineConfig({
  title: 'Inkstick',
  description: 'Learn to author, validate, and render UML diagrams and flowcharts with Inkstick.',
  base: `${pagesPath}/`,
  lastUpdated: true,
  markdown: {
    languages: [inkGrammar],
  },
  themeConfig: {
    nav: [
      { text: 'Quickstart', link: '/quickstart' },
      { text: 'Diagram coverage', link: '/coverage' },
    ],
    sidebar: [
      {
        text: 'Get started',
        items: [
          { text: 'Handbook', link: '/' },
          { text: 'Quickstart', link: '/quickstart' },
          { text: 'Core concepts', link: '/concepts' },
          { text: 'Text, JSON, and JavaScript', link: '/authoring' },
        ],
      },
      {
        text: 'Structure',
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
        text: 'Behavior',
        items: [
          { text: 'Use Case diagrams', link: '/use-case' },
          { text: 'Activity diagrams', link: '/activity' },
          { text: 'State diagrams', link: '/state' },
          { text: 'Flowcharts', link: '/flowchart' },
        ],
      },
      {
        text: 'Interactions',
        items: [
          { text: 'Sequence diagrams', link: '/sequence' },
          { text: 'Communication diagrams', link: '/communication' },
          { text: 'Interaction Overview diagrams', link: '/interaction-overview' },
          { text: 'Timing diagrams', link: '/timing' },
        ],
      },
      {
        text: 'Use diagrams',
        items: [
          { text: 'Rendering and exports', link: '/exports' },
          { text: 'CLI, SDK, and MCP', link: '/tools' },
          { text: 'Diagram coverage', link: '/coverage' },
        ],
      },
    ],
    outline: [2, 3],
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: repository }],
    editLink: {
      pattern: `${repository}/edit/main/handbook/:path`,
      text: 'Edit this page on GitHub',
    },
    footer: {
      message: `<a href="${repository}/blob/main/docs/attribution.md">Attribution</a>
        · <a href="${repository}/blob/main/THIRD_PARTY_NOTICES.md">Third-party notices</a>
        · <a href="${pagesPath}/site-licenses.txt">Handbook site licenses</a>`,
    },
  },
});
