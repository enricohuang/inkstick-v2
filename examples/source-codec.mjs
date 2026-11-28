import { decodePlantUmlSource, encodePlantUmlSource, parseText } from '@inkstick/core';

const source = 'participant "Desk clerk" as desk\nparticipant "Locker" as locker\ndesk -> locker: résumé';
const token = encodePlantUmlSource(source, process.argv[2]);
const recovered = decodePlantUmlSource(token);
const diagram = parseText(recovered);
console.log(JSON.stringify({ token, recovered, diagram }, null, 2));
