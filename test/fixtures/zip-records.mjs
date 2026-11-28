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

export function zip64Extra(values) {
  const body = [];
  for (const [value, bytes] of values) {
    const field = Buffer.alloc(bytes);
    if (bytes === 8) field.writeBigUInt64LE(BigInt(value));
    else field.writeUInt32LE(value);
    body.push(field);
  }
  const header = Buffer.alloc(4);
  header.writeUInt16LE(1);
  header.writeUInt16LE(body.reduce((length, field) => length + field.length, 0), 2);
  return Buffer.concat([header, ...body]);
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
    const crc = crc32(plain);
    const size = member.size ?? plain.length;
    const extra = member.extra ?? Buffer.alloc(0);
    const localExtra = member.localExtra ?? (member.local64
      ? Buffer.concat([extra, zip64Extra([[member.descriptor ? 0 : size, 8], [member.descriptor ? 0 : encoded.length, 8]])])
      : extra);
    const central64 = member.central64 ?? {};
    const wideSize = central64.size !== undefined;
    const wideCompressed = central64.compressed !== undefined;
    const wideOffset = central64.offset !== undefined;
    const wideDisk = central64.disk !== undefined;
    const fields = [];
    if (wideSize) fields.push([central64.size, 8]);
    if (wideCompressed) fields.push([central64.compressed, 8]);
    if (wideOffset) fields.push([central64.offset, 8]);
    if (wideDisk) fields.push([central64.disk, 4]);
    const centralExtra = fields.length && !member.omitZip64Extra
      ? Buffer.concat([extra, zip64Extra(fields)])
      : extra;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    if (!member.descriptor) local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(member.local64 ? 0xffffffff : member.descriptor ? 0 : encoded.length, 18);
    local.writeUInt32LE(member.local64 ? 0xffffffff : member.descriptor ? 0 : size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(localExtra.length, 28);
    const descriptorWidth = member.local64 ? 20 : 12;
    const descriptorSignature = member.descriptor === 'signed' ? 4 : 0;
    const descriptor = Buffer.alloc(member.descriptor ? descriptorWidth + descriptorSignature : 0);
    if (descriptor.length) {
      if (descriptorSignature) descriptor.writeUInt32LE(0x08074b50);
      descriptor.writeUInt32LE(member.descriptorCrc ?? crc, descriptorSignature);
      if (member.local64) {
        descriptor.writeBigUInt64LE(BigInt(encoded.length), descriptorSignature + 4);
        descriptor.writeBigUInt64LE(BigInt(size), descriptorSignature + 12);
      } else {
        descriptor.writeUInt32LE(encoded.length, descriptorSignature + 4);
        descriptor.writeUInt32LE(size, descriptorSignature + 8);
      }
    }

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(wideCompressed ? 0xffffffff : encoded.length, 20);
    central.writeUInt32LE(wideSize ? 0xffffffff : size, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(centralExtra.length, 30);
    central.writeUInt16LE(wideDisk ? 0xffff : member.disk ?? 0, 34);
    central.writeUInt32LE(wideOffset ? 0xffffffff : partOffset, 42);
    const contentAt = partOffset + local.length + name.length + localExtra.length;
    offsets.push({ local: partOffset, content: contentAt, descriptor: contentAt + encoded.length });
    partOffset = contentAt + encoded.length + descriptor.length;
    body.push(local, name, localExtra, encoded, descriptor);
    directory.push(central, name, centralExtra);
  }

  if (options.centralSignature) {
    const signature = Buffer.alloc(6);
    signature.writeUInt32LE(0x05054b50);
    const text = Buffer.from(options.centralSignature);
    signature.writeUInt16LE(text.length, 4);
    directory.push(signature, text);
  }

  const comment = Buffer.from(options.comment ?? '');
  const directorySize = directory.reduce((size, chunk) => size + chunk.length, 0);
  const count = options.count ?? members.length;
  const ending = Buffer.alloc(22);
  ending.writeUInt32LE(0x06054b50);
  ending.writeUInt16LE(options.disk ?? 0, 4);
  ending.writeUInt16LE(options.zip64 ? 0xffff : count, 8);
  ending.writeUInt16LE(options.zip64 ? 0xffff : count, 10);
  ending.writeUInt32LE(options.zip64 ? 0xffffffff : directorySize, 12);
  ending.writeUInt32LE(options.zip64 ? 0xffffffff : partOffset, 16);
  ending.writeUInt16LE(comment.length, 20);

  const records = [];
  if (options.zip64) {
    const extension = Buffer.from(options.zip64.extension ?? '');
    const footer = Buffer.alloc(56);
    const locator = Buffer.alloc(20);
    footer.writeUInt32LE(0x06064b50);
    footer.writeBigUInt64LE(BigInt(44 + extension.length), 4);
    footer.writeUInt16LE(45, 12);
    footer.writeUInt16LE(45, 14);
    footer.writeUInt32LE(options.zip64.disk ?? 0, 16);
    footer.writeBigUInt64LE(BigInt(count), 24);
    footer.writeBigUInt64LE(BigInt(count), 32);
    footer.writeBigUInt64LE(BigInt(directorySize), 40);
    footer.writeBigUInt64LE(BigInt(partOffset), 48);
    locator.writeUInt32LE(0x07064b50);
    locator.writeBigUInt64LE(options.zip64.reported ?? BigInt(partOffset + directorySize), 8);
    locator.writeUInt32LE(options.zip64.disks ?? 1, 16);
    records.push(footer, extension, locator);
  }
  return {
    bytes: Buffer.concat([Buffer.from(options.prefix ?? ''), ...body, ...directory, ...records, ending, comment]),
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
