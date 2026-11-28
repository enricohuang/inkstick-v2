import type { DiagramMetadata } from '../image-metadata.js';
import type { Box, Point } from './svg-scene.js';

/** Excalidraw JSON Schema v2, “Excalidraw files”, and
 * packages/element/src/types.ts at ed10ac7dca7e40f3f4a31269b4bfba980d0db41e.
 * This file describes the interoperable subset emitted by Inkstick.
 * https://plus.excalidraw.com/docs/sdk/codebase/json-schema */
export interface ExcalidrawElement extends Box {
  id: string;
  type: 'rectangle' | 'ellipse' | 'line' | 'text' | 'image';
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: 'solid';
  strokeWidth: number;
  strokeStyle: 'solid';
  roughness: number;
  opacity: number;
  roundness: null | { type: 3; value: number };
  seed: number;
  version: 1;
  versionNonce: number;
  index: null;
  isDeleted: false;
  groupIds: string[];
  frameId: null;
  boundElements: null;
  updated: 0;
  created: null;
  link: string | null;
  locked: boolean;
  customData: { inkstick: Record<string, unknown> };
  points?: Point[];
  polygon?: boolean;
  startBinding?: null;
  endBinding?: null;
  startArrowhead?: null;
  endArrowhead?: null;
  fontSize?: number;
  fontFamily?: 5;
  baseFontSize?: null;
  text?: string;
  originalText?: string;
  textAlign?: 'left';
  verticalAlign?: 'top';
  containerId?: null;
  autoResize?: true;
  lineHeight?: 1.25;
  fileId?: string;
  status?: 'saved';
  scale?: [1, 1];
  crop?: null;
}

export interface ExcalidrawFile {
  id: string;
  mimeType: 'image/png';
  dataURL: string;
  created: 0;
  lastRetrieved: 0;
}

export interface ExcalidrawScene {
  type: 'excalidraw';
  version: 2;
  source: 'urn:inkstick:export';
  elements: ExcalidrawElement[];
  appState: { viewBackgroundColor: string; gridSize: null; exportBackground: true; exportWithDarkMode: false };
  files: Record<string, ExcalidrawFile>;
}

export interface SceneFallback {
  elementId: string;
  reason: string;
  owner: Record<string, string>;
  text?: string;
}

export interface ExcalidrawSidecar {
  version: 1;
  kind: 'document';
  viewport: Box;
  metadata?: DiagramMetadata;
  fallbacks: SceneFallback[];
  notices: { attributes: Record<string, string>; text: string }[];
}

export interface ExcalidrawOptions {
  /** Pixel scale for appearance-preserving media islands. Defaults to 2. */
  rasterScale?: number;
}

export interface ExcalidrawResult {
  scene: ExcalidrawScene;
  json: string;
  sidecar: ExcalidrawSidecar;
  width: number;
  height: number;
}

export const excalidrawMimeType = 'application/vnd.excalidraw+json';
export const maxSceneElements = 100_000;
export const maxScenePoints = 2_000_000;
export const maxSceneBytes = 128_000_000;
