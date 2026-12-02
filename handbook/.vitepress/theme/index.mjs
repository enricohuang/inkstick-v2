import DefaultTheme from 'vitepress/theme-without-fonts';
import DiagramFigure from './DiagramFigure.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('DiagramFigure', DiagramFigure);
  },
};
