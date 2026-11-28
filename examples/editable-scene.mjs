import { render, svgToExcalidraw } from '@inkstick/core';

const source = `title Dispatch review
<style>
title { BackgroundColor #edf5ff/#d8ece0; }
</style>
class Clerk
class Parcel
Clerk --> Parcel : labels`;
const rendered = await render(source, { renderer: 'excalidraw', metadata: true });
process.stdout.write(svgToExcalidraw(rendered.svg).json);
