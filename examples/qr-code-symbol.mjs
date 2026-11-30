import { compileQrCode } from '@inkstick/core';

const payload = process.argv[2] ?? 'https://example.org/dispatch/parcel-42';
process.stdout.write(compileQrCode(payload).svg + '\n');
