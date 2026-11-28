import { renderExcalidraw } from '@inkstick/core';

const source = `title Dispatch review
<style>
title { BackgroundColor #edf5ff/#d8ece0; }
</style>
class Clerk
class Parcel
Clerk --> Parcel : labels`;
const result = await renderExcalidraw(source);
process.stdout.write(result.json);
