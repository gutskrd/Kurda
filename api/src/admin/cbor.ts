/**
 * The small part of CBOR (RFC 8949) a passkey's answers are written in: integers, byte and text strings, arrays, maps,
 * and the simple values. Authenticators write definite lengths only, so indefinite lengths, tags and floats are refused
 * rather than guessed at. Every length is checked against the bytes actually there, and nesting is capped, so a
 * hostile answer can neither read past its end nor run the decoder out of stack.
 */

export type CborValue = number | bigint | Buffer | string | boolean | null | undefined | CborValue[] | Map<CborKey, CborValue>;
export type CborKey = number | string;

export class CborError extends Error {}

/** Deeper than any passkey answer goes; the cap is there for hostile input. */
const MAX_DEPTH = 16;

/** One value from the front of `bytes`, and where the next byte after it is. */
export function decodeCborPrefix(bytes: Uint8Array, start = 0): { value: CborValue; end: number } {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const reader = { at: start };
  const value = readValue(buf, reader, 0);
  return { value, end: reader.at };
}

/** Exactly one value filling `bytes`; anything left over is refused. */
export function decodeCbor(bytes: Uint8Array): CborValue {
  const { value, end } = decodeCborPrefix(bytes);
  if (end !== bytes.byteLength) throw new CborError('trailing bytes after the value');
  return value;
}

function need(buf: Buffer, reader: { at: number }, n: number): void {
  if (n < 0 || reader.at + n > buf.length) throw new CborError('value runs past the end of the input');
}

/** The argument after the initial byte: the value itself, a length, or a count. */
function readArgument(buf: Buffer, reader: { at: number }, info: number): number | bigint {
  if (info < 24) return info;
  if (info === 24) {
    need(buf, reader, 1);
    return buf.readUInt8(reader.at++);
  }
  if (info === 25) {
    need(buf, reader, 2);
    const v = buf.readUInt16BE(reader.at);
    reader.at += 2;
    return v;
  }
  if (info === 26) {
    need(buf, reader, 4);
    const v = buf.readUInt32BE(reader.at);
    reader.at += 4;
    return v;
  }
  if (info === 27) {
    need(buf, reader, 8);
    const v = buf.readBigUInt64BE(reader.at);
    reader.at += 8;
    return v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
  }
  throw new CborError(info === 31 ? 'indefinite lengths are not accepted' : 'reserved additional information');
}

/** A length or count, which must be a plain number that fits what is left. */
function readLength(buf: Buffer, reader: { at: number }, info: number): number {
  const n = readArgument(buf, reader, info);
  if (typeof n !== 'number' || n > buf.length) throw new CborError('length larger than the input');
  return n;
}

function readValue(buf: Buffer, reader: { at: number }, depth: number): CborValue {
  if (depth > MAX_DEPTH) throw new CborError('nested too deeply');
  need(buf, reader, 1);
  const initial = buf.readUInt8(reader.at++);
  const major = initial >> 5;
  const info = initial & 0x1f;
  switch (major) {
    case 0:
      return readArgument(buf, reader, info);
    case 1: {
      const n = readArgument(buf, reader, info);
      return typeof n === 'bigint' ? -1n - n : -1 - n;
    }
    case 2: {
      const len = readLength(buf, reader, info);
      need(buf, reader, len);
      const out = Buffer.from(buf.subarray(reader.at, reader.at + len));
      reader.at += len;
      return out;
    }
    case 3: {
      const len = readLength(buf, reader, info);
      need(buf, reader, len);
      const text = new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(reader.at, reader.at + len));
      reader.at += len;
      return text;
    }
    case 4: {
      const count = readLength(buf, reader, info);
      const items: CborValue[] = [];
      for (let i = 0; i < count; i++) items.push(readValue(buf, reader, depth + 1));
      return items;
    }
    case 5: {
      const count = readLength(buf, reader, info);
      const map = new Map<CborKey, CborValue>();
      for (let i = 0; i < count; i++) {
        const key = readValue(buf, reader, depth + 1);
        if (typeof key !== 'number' && typeof key !== 'string') throw new CborError('map keys must be integers or text');
        if (map.has(key)) throw new CborError('a map key appears twice');
        map.set(key, readValue(buf, reader, depth + 1));
      }
      return map;
    }
    case 6:
      throw new CborError('tags are not accepted');
    default: {
      if (info === 20) return false;
      if (info === 21) return true;
      if (info === 22) return null;
      if (info === 23) return undefined;
      throw new CborError('floats and other simple values are not accepted');
    }
  }
}
