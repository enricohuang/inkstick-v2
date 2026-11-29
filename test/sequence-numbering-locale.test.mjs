import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, extractDiagramMetadata, render, rendererNames, SequenceNumberFormatOptionsSchema, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/sequence-numbering-locale.json', import.meta.url), 'utf8'));
const message = { type: 'message', from: 'Desk', to: 'Tray', label: 'Record the receipt' };
const model = (numberingFormat, start, format) => ({
  version: 1, type: 'sequence', participants: [{ id: 'Desk' }, { id: 'Tray' }],
  ...(numberingFormat && { numberingFormat }),
  events: [{ type: 'numbering', action: 'start', start, ...(format !== undefined && { format }) }, message],
});
const messages = rendering => rendering.layout.rows.filter(row => row.event.type==='message');

for (const [options, start, format, expected] of [
  [undefined, 12, '¤ #,##0.00', '¤ 12.00'], [undefined, 12, '¤¤ 000', 'XXX 012'],
  [{locale:'de-DE'}, 12345678, '#,##0.00', '12.345.678,00'],
  [{locale:'fr-FR'}, 12345678, '#,##0.00', '12\u202f345\u202f678,00'],
  [{locale:'hi-IN-u-nu-deva'}, 12345678, '#,##0.00', '१२,३४५,६७८.००'],
  [{locale:'ar-EG'}, 12345678, '#,##0.00', '١٢٬٣٤٥٬٦٧٨٫٠٠'],
  [{locale:'ar-EG'}, 12, '0.00 %', '١٢٠٠٫٠٠ ٪\u061c'],
  [{locale:'fa-IR'}, 12, '0.00 ‰', '۱۲۰۰۰٫۰۰ ؉'],
  [{locale:'ar-EG'}, 12, "'ASCII 0.0%' 000", 'ASCII 0.0% ٠١٢'],
  [{locale:'ar-EG'}, 12, undefined, '١٢'],
  [{locale:'zh-CN-u-nu-hanidec'}, 1234, '#,##0.00', '1,234.00'],
  [{locale:'ar-EG'}, '01.05;07', undefined, '1.5;7'],
  [{locale:'de-DE'}, '900719925474099312345', '#,##0.00', '900.719.925.474.099.312.345,00'],
  [{locale:'de-DE',currency:'usd'}, 17, '¤ #,##0.00', '$ 17,00'],
  [{currency:'EUR'}, 17, '¤ #,##0.00', '€ 17.00'],
  [{locale:'en-US-u-cu-jpy',currency:'EUR'}, 17, '¤¤ 000', 'EUR 017'],
]) {
  test(`localized ${format ?? 'scalar'} numbering displays ${expected}`, async () => {
    const result = await render(model(options,start,format), {metadata:true});
    const actual = messages(result)[0];
    assert.equal(actual.numberLabel,expected);
    assert.equal(extractDiagramMetadata(result.svg).model.events[0].start,start);
  });
}

test('out-of-range language syntax gets a diagnostic on the locale option', () => {
  const result=validateModel(model({locale:'de_DE'},1,'000'));
  assert.equal(result.ok,false);
  assert.deepEqual(result.diagnostics.map(row=>[row.code,row.path]),[['numbering-locale','numberingFormat.locale']]);
});
test('currency options accept three-letter codes and reject invalid fields', () => {
  assert.ok(SequenceNumberFormatOptionsSchema.safeParse({locale:'de-DE',currency:'eur'}).success);
  assert.equal(SequenceNumberFormatOptionsSchema.safeParse({locale:'de-DE',currency:'euro'}).success,false);
  assert.equal(SequenceNumberFormatOptionsSchema.safeParse({locale:'',numberingSystem:'latn'}).success,false);
});
test('builder options retain locale and currency independently', async () => {
  const diagramModel = diagram('sequence',{numberingFormat:{locale:'de-DE',currency:'EUR'}})
    .participant('Desk').participant('Tray').numbering({start:17,format:'¤ #,##0.00'})
    .message('Desk','Tray','Attach the receipt').build();
  assert.deepEqual(diagramModel.numberingFormat,{locale:'de-DE',currency:'EUR'});
  assert.equal(messages(await render(diagramModel))[0].numberLabel,'€ 17,00');
});
test('localized scientific counters use the runtime exponent separator and exact mantissa', async () => {
  const sample = new Intl.NumberFormat('ar-EG',{notation:'scientific'}).formatToParts(1e5)
    .find(row=>row.type==='exponentSeparator').value;
  const result=await render(model({locale:'ar-EG'},12345678,'0.0E00'));
  assert.equal(messages(result)[0].numberLabel,'١٫٢'+sample+'٠٧');
});

for (const renderer of rendererNames) {
  test(`${renderer} resolves currency affixes and note substitutions in the runnable fixture`, async () => {
    const result=await render(fixture,{renderer,metadata:true});
    assert.deepEqual(messages(result).map(row=>row.numberLabel),['Beleg € 34.570,00','EUR 34.572,00']);
    const note=result.layout.rows.find(row=>row.event.type==='note');
    assert.equal(note.lines.join(' '),'Signed reference EUR 34.572,00');
    assert.deepEqual(extractDiagramMetadata(result.svg).model.numberingFormat,fixture.numberingFormat);
  });
}
