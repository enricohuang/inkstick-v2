import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { fontFace, fontFamily, parseText, rendererNames, renderSvg, validate } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const [ttf,mono] = await Promise.all(['../assets/fonts/Kalam-Regular.ttf','../assets/fonts/InkstickMono-Regular.ttf']
  .map(path=>readFile(new URL(path,import.meta.url))));
const editorial = fontExportName(fontFace(ttf));
const codes = fontExportName(fontFace(mono));
const fonts = {'Editorial Review':fontFamily([ttf]),Codeface:fontFamily([mono])};
const opts = {fonts,sourceName:'page-font.ink'};
const body = 'title TitleTag\nheader HeaderTag\nfooter FooterTag\ncaption CaptionTag\nlegend LegendTag\nclass Shelf';
const text = (prefix, suffix=body) => prefix+'\n'+suffix;
const css = declarations => '<style>\n'+declarations+'\n</style>';
const paint = async (prefix, renderer = 'inkstick', preprocess=opts, suffix=body) => {
  const svg = await renderSvg(text(prefix,suffix),{renderer,preprocess});
  const root = new DOMParser().parseFromString(svg,'image/svg+xml');
  return Object.fromEntries(Array.from(root.getElementsByTagName('text'))
    .filter(row=>row.textContent.endsWith('Tag')).map(row=>[row.textContent,row.getAttribute('font-family')]));
};
const cssTitle = css('title { FontName "Editorial Review" }');

test('lowers a captured flat titleFontName to its document text selector', async () => {
  const prefix = 'skinparam titleFontName "Editorial Review"';
  const model = parseText(text(prefix),opts);
  assert.equal(model.styleRules[0].selector.target,'title');
  assert.equal(model.styleRules[0].style.text.font,'Editorial Review');
  assert.equal((await paint(prefix)).TitleTag,editorial);
});

test('supports a named skinparam block for the title font', async () => {
  const rows = await paint('skinparam title {\n  FontName "Editorial Review"\n}');
  assert.equal(rows.TitleTag,editorial);
  assert.equal(rows.HeaderTag,'Kalam');
});

test('reads flat FontName properties within a global skinparam block', async () => {
  const rows = await paint('skinparam {\n  headerFontName Codeface\n  footerFontName "Editorial Review"\n}');
  assert.equal(rows.HeaderTag,codes);
  assert.equal(rows.FooterTag,editorial);
});

test('uses compact CSS FontName for individual metadata roles', async () => {
  const values = await paint(css('footer { FontName Codeface }\ncaption { FontName "Editorial Review" }\nlegend { FontName Codeface }'));
  assert.equal(values.FooterTag,codes);
  assert.equal(values.CaptionTag,editorial);
  assert.equal(values.LegendTag,codes);
  assert.equal(values.TitleTag,'Kalam');
});

test('applies a CSS root font to each metadata role in both styles', async () => {
  for (const renderer of rendererNames) {
    const values = await paint(css('root { FontName "Editorial Review" }'),renderer);
    assert.equal(Object.keys(values).length,5);
    assert.deepEqual([...new Set(Object.values(values))],[editorial]);
  }
});

test('applies a legacy defaultFontName to each metadata role', async () => {
  const values = await paint('skinparam defaultFontName Codeface');
  assert.equal(Object.keys(values).length,5);
  assert.deepEqual([...new Set(Object.values(values))],[codes]);
});

test('lets a later role font override the earlier default for that role', async () => {
  const values = await paint('skinparam defaultFontName Codeface\nskinparam TitleFontName "Editorial Review"');
  assert.equal(values.TitleTag,editorial);
  assert.equal(values.HeaderTag,codes);
});

test('lets a later global font replace an earlier ordinary role', async () => {
  const values = await paint('skinparam TitleFontName "Editorial Review"\nskinparam defaultFontName Codeface');
  assert.equal(values.TitleTag,codes);
});

test('preserves declaration order when metadata CSS and skinparam name the same role', async () => {
  assert.equal((await paint('skinparam TitleFontName Codeface\n'+cssTitle)).TitleTag,editorial);
  assert.equal((await paint(cssTitle+'\nskinparam TitleFontName Codeface')).TitleTag,codes);
});

test('keeps a qualified legacy font inactive for ordinary document captions', async () => {
  const values = await paint('skinparam titleFontName<<Shelf>> Codeface');
  assert.equal(values.TitleTag,'Kalam');
});

test('limits a diagram-scoped legend font to its metadata role', async () => {
  const values = await paint(css('classDiagram { legend { FontName Codeface } }'));
  assert.equal(values.LegendTag,codes);
  assert.equal(values.TitleTag,'Kalam');
});

test('uses family-scoped legend rules only in their diagram family', async () => {
  const values = await paint(css('sequenceDiagram { legend { FontName Codeface } }'));
  assert.equal(values.LegendTag,'Kalam');
});

test('retains the legacy bundled shorthand for a source document font', async () => {
  const prefix = 'skinparam TitleFontName Monospaced';
  assert.equal((await paint(prefix)).TitleTag,'Inkstick Mono');
  assert.equal(parseText(text(prefix)).styleRules[0].style.text.font,'mono');
});

test('prefers a captured family over a legacy font spelling', async () => {
  const values = await paint('skinparam TitleFontName Monospaced','inkstick',{fonts:{Monospaced:fonts.Codeface}});
  assert.equal(values.TitleTag,codes);
});

test('records one portable fallback and warning for a shared metadata default', () => {
  const result = validate(text('skinparam defaultFontName "Uncaptured face"'),{sourceName:'page-font.ink'});
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagram.fontAliases,{'Uncaptured face':'diagram'});
  const notices = result.diagnostics.filter(row=>row.code==='font-fallback');
  assert.equal(notices.length,1);
  assert.deepEqual(notices[0].location,{file:'page-font.ink',line:1,column:1});
});

test('keeps a named list as one authored font name and records its fallback', () => {
  const result = validate(text('skinparam titleFontName "Book Face, Text Face"'));
  assert.equal(result.ok,true);
  assert.deepEqual(result.diagram.fontAliases,{'Book Face, Text Face':'diagram'});
});

test('rejects an empty quoted name at its source declaration', () => {
  const result = validate(text('skinparam titleFontName ""'),opts);
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].code,'text-syntax');
  assert.deepEqual(result.diagnostics[0].location,{file:'page-font.ink',line:1,column:1});
});

test('rejects a missing FontName value in flat source form', () => {
  const result = validate(text('skinparam titleFontName'),opts);
  assert.equal(result.ok,false);
  assert.ok(result.diagnostics.some(row=>row.code==='text-syntax'&&row.location.line===1&&row.location.column===1));
});

test('locates a font fallback in the source style module that declared it', () => {
  const result=validate(text('!include document-style.ink'),{
    sourceName:'page-font.ink',include:()=>({id:'document-style.ink',source:'skinparam TitleFontName External'}),
  });
  assert.equal(result.ok,true);
  const warning = result.diagnostics.find(row=>row.code==='font-fallback');
  assert.equal(warning.location.file,'document-style.ink');
  assert.equal(warning.location.line,1);
});

test('keeps inline typography stronger than the surrounding document font style', async () => {
  const model='title <font:Codeface>TitleTag</font>\nclass Shelf';
  const values = await paint(cssTitle,'inkstick',opts,model);
  assert.equal(values.TitleTag,codes);
});
