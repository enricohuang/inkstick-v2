const standardAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export const plantUmlSixBitAlphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';

/** PlantUML Text Encoding, “Principle”. The source and sprite
 * formats share a six-bit alphabet and represent padding by zero.
 * https://plantuml.com/text-encoding */
export function encodePlantUmlSixBit(bytes: Buffer): string {
  return bytes.toString('base64').replace(/./g, digit =>
    plantUmlSixBitAlphabet[digit === '=' ? 0 : standardAlphabet.indexOf(digit)]!);
}

export function decodePlantUmlSixBit(token: string): Buffer {
  return Buffer.from(token.replace(/./g, digit => standardAlphabet[plantUmlSixBitAlphabet.indexOf(digit)]!), 'base64');
}
