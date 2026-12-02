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
        </li>
      </component>
    </section>
  </nav>
</template>
