declare module 'jce' {
  export class Nested {
    constructor (data: Buffer);
    data: Buffer;
  }

  export type JceValue = number | bigint | string | Buffer | Uint8Array | Nested | JceValue[] | Record<string, JceValue>;

  export function decode (data: Buffer): Record<number, unknown>;
  export function encode (data: Array<JceValue | null | undefined> | Record<number, JceValue>): Buffer;
  export function encodeNested (data: Array<JceValue | null | undefined> | Record<number, JceValue>): Nested;

  const jce: {
    decode: typeof decode;
    encode: typeof encode;
    encodeNested: typeof encodeNested;
  };
  export default jce;
}
