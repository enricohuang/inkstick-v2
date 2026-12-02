import { defineConfig } from 'vitepress';
import { book } from './book.mjs';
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
    sidebar: book,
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
