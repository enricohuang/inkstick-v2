<script setup>
import { withBase } from 'vitepress';
import { book } from '../book.mjs';
</script>

<template>
  <nav class="book-contents" aria-label="Book contents">
    <section v-for="part in book" :key="part.text">
      <h3>{{ part.text }}</h3>
      <p v-if="part.description">{{ part.description }}</p>
      <component :is="part.start ? 'ol' : 'ul'" :start="part.start">
        <li v-for="chapter in part.items" :key="chapter.link">
          <a :href="withBase(chapter.link + '.html')">{{ chapter.text }}</a>
          <ul v-if="chapter.items" class="chapter-guides">
            <li v-for="guide in chapter.items" :key="guide.link">
              <a :href="withBase(guide.link + '.html')" :aria-label="chapter.text + ' — ' + guide.text">{{ guide.text }}</a>
            </li>
          </ul>
        </li>
      </component>
    </section>
  </nav>
</template>
