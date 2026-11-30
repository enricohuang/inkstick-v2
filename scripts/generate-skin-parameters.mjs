import { readFileSync, writeFileSync } from 'node:fs';

const report = process.argv[2];
if (!report) throw new Error('Supply the PlantUML 1.2026.8 -language report path.');
const rows = readFileSync(report, 'utf8').split(/\r?\n/);
const start = rows.indexOf(';skinparameter');
const count = Number(rows[start + 1]?.slice(1));
const names = rows.slice(start + 2, start + 2 + count).map(row => row.trim().toLowerCase());
if (start < 0 || count !== 478 || names.length !== count || new Set(names).size !== count ||
    names.some(name => !/^[a-z][a-z0-9]*$/.test(name))) {
  throw new Error('The report needs all 478 distinct SkinParameter names from PlantUML 1.2026.8.');
}
const destination = new URL('../assets/plantuml-skin-parameters.json', import.meta.url);
writeFileSync(destination, JSON.stringify(names.sort(), null, 2) + '\n');
