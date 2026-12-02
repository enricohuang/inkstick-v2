import DefaultTheme from 'vitepress/theme-without-fonts';
import BookContents from './BookContents.vue';
import DiagramFigure from './DiagramFigure.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('BookContents', BookContents);
    app.component('DiagramFigure', DiagramFigure);
  },
};
