import { renderText } from '@inkstick/core';

const format = process.argv[2] === 'atxt' ? 'atxt' : 'utxt';
const { text } = await renderText(`
participant "積荷" as Cargo
participant Dispatch
Cargo -> Dispatch: Stage pallet
Dispatch --> Cargo: Bay assigned
`, { format });
process.stdout.write(text);
