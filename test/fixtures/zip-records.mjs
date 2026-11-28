import { deflateRawSync } from 'node:zlib';

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      const polynomial = crc & 1 ? 0xedb88320 : 0;
      crc = (crc >>> 1) ^ polynomial;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// APPNOTE 6.3.10 §§4.3.7, 4.3.9, 4.3.12 and 4.3.16. Emit small original
// records so tests can vary fields that general-purpose writers recompute.
export function zipRecords(members, options = {}) {
  const body = [];
  const directory = [];
  const offsets = [];
  let partOffset = 0;

  for (const member of members) {
    const name = Buffer.from(member.name);
    const plain = Buffer.from(member.source ?? '');
    const method = member.method ?? 0;
    const encoded = method === 8 ? deflateRawSync(plain) : plain;
    const flags = (member.flags ?? 0) | (member.descriptor ? 8 : 0);
    const extra = member.extra ?? Buffer.alloc(0);
    const localExtra = member.localExtra ?? extra;
    const crc = crc32(plain);
    const size = member.size ?? plain.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    if (!member.descriptor) {
      local.writeUInt32LE(crc, 14);
      local.writeUInt32LE(encoded.length, 18);
      local.writeUInt32LE(size, 22);
    }
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(localExtra.length, 28);
    const descriptor = Buffer.alloc(member.descriptor === 'signed' ? 16 : member.descriptor ? 12 : 0);
    if (descriptor.length) {
      const start = descriptor.length - 12;
      if (start) descriptor.writeUInt32LE(0x08074b50);
      descriptor.writeUInt32LE(member.descriptorCrc ?? crc, start);
      descriptor.writeUInt32LE(encoded.length, start + 4);
      descriptor.writeUInt32LE(size, start + 8);
    }

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(encoded.length, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(extra.length, 30);
    central.writeUInt16LE(member.disk ?? 0, 34);
    central.writeUInt32LE(partOffset, 42);
    const contentAt = partOffset + local.length + name.length + localExtra.length;
    offsets.push({ local: partOffset, content: contentAt, descriptor: contentAt + encoded.length });
    partOffset = contentAt + encoded.length + descriptor.length;
    body.push(local, name, localExtra, encoded, descriptor);
    directory.push(central, name, extra);
  }

  if (options.centralSignature) {
    const signature = Buffer.alloc(6);
    signature.writeUInt32LE(0x05054b50);
    const text = Buffer.from(options.centralSignature);
    signature.writeUInt16LE(text.length, 4);
    directory.push(signature, text);
  }

  const comment = Buffer.from(options.comment ?? '');
  const ending = Buffer.alloc(22);
  ending.writeUInt32LE(0x06054b50);
  ending.writeUInt16LE(options.disk ?? 0, 4);
  ending.writeUInt16LE(options.count ?? members.length, 8);
  ending.writeUInt16LE(options.count ?? members.length, 10);
  ending.writeUInt32LE(directory.reduce((size, chunk) => size + chunk.length, 0), 12);
  ending.writeUInt32LE(partOffset, 16);
  ending.writeUInt16LE(comment.length, 20);
  return {
    bytes: Buffer.concat([Buffer.from(options.prefix ?? ''), ...body, ...directory, ending, comment]),
    offsets,
    directory: partOffset,
  };
}

export function unicodePathExtra(name, alternate, check = crc32(Buffer.from(name))) {
  const utf8 = Buffer.from(alternate);
  const field = Buffer.alloc(9);
  field.writeUInt16LE(0x7075);
  field.writeUInt16LE(5 + utf8.length, 2);
  field[4] = 1;
  field.writeUInt32LE(check, 5);
  return Buffer.concat([field, utf8]);
}
