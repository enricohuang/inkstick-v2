---
layout: home
title: Handbook
hero:
  name: Inkstick
  text: The handbook
  tagline: Sketch how a system works. Learn to read a diagram and draw your own from text, JSON, or JavaScript.
  actions:
    - theme: brand
      text: Render your first diagram
      link: /quickstart
    - theme: alt
      text: Choose a diagram
      link: /coverage#follow-a-parcel-through-the-book
---

<script setup>
import lookupFigure from '../docs/previews/sequence.png';
import pickupFigure from '../docs/previews/sequence-parcel-pickup.png';
</script>

<div class="handbook-home">

<div class="opening-example">

<div>

## Which message comes first?

Reader asks Library to look up an item. Library sends back the result.
Start at the top and follow the two arrows downward in time. That is how
a [Sequence diagram](./sequence.md) answers a question about order.

</div>

<DiagramFigure :src="lookupFigure" :width="340"
  alt="Reader and Library have two vertical lines. Reader sends lookup to Library, followed by a dashed found reply."
  caption="Read the upper arrow first and the lower arrow second." />

</div>

## Contents

<BookContents />

## Follow a parcel pickup

A parcel locker has two possible responses to a scan. Follow the shared
messages first, then the branch for an approved or expired code. See how
the book builds from the short exchange above to the
[complete parcel pickup example](./sequence.md#model-a-parcel-pickup).

<DiagramFigure :src="pickupFigure" :width="644"
  alt="Four named columns and numbered arrows show a scan, parcel lookup, and approved and expired-code branches."
  caption="The upper block is shared. Follow the matching condition inside the frame." />

</div>
