import { readFile } from 'node:fs/promises';
import { imageToSprite, spriteSource } from '@inkstick/core';

const artwork = await readFile(new URL('./image-assets/dock-mark.svg', import.meta.url));
const sprite = imageToSprite(artwork, 8);
const declaration = spriteSource(sprite, { name: 'dock_mark', compressed: true });
process.stdout.write('@startuml\n' + declaration + 'title Gate ready <$dock_mark>\nclass Dispatch\n@enduml\n');
