<script setup>
defineProps({
  src: { type: String, required: true },
  alt: { type: String, required: true },
  caption: { type: String, required: true },
  width: { type: Number, default: 720 },
});
</script>

<template>
  <figure class="diagram-figure" :style="{ maxWidth: width + 'px' }">
    <a :href="src" :aria-label="'Open full-size diagram. ' + alt">
      <img :src="src" :alt="alt" :width="width" decoding="async">
    </a>
    <figcaption>{{ caption }}</figcaption>
  </figure>
</template>
