"use strict";
// Puts files into one .zip file. An .xlsx file is such a file. Without compression, because the sheets are small.
globalThis.NavalWeb ??= {};

NavalWeb.makeZip = (() => {
  // Fixed by the zip format (PKWARE APPNOTE, sections 4.3.7, 4.3.12 and 4.3.16)
  const PART_MARK = 0x04034b50;
  const DIRECTORY_MARK = 0x02014b50;
  const END_MARK = 0x06054b50;
  const VERSION = 20;
  const NAMES_ARE_UTF8 = 0x0800;
  const NOT_COMPRESSED = 0;

  // The check sum of the format, a table for one byte at a time
  const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
    let value = i;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    return value;
  });
  function crc32(bytes) {
    let sum = 0xffffffff;
    for (const byte of bytes) sum = CRC_TABLE[(sum ^ byte) & 0xff] ^ (sum >>> 8);
    return (sum ^ 0xffffffff) >>> 0;
  }

  // The format has the lowest byte first.
  const bytes16 = (value) => [value & 0xff, (value >>> 8) & 0xff];
  const bytes32 = (value) => [...bytes16(value), ...bytes16(value >>> 16)];
  const dosTime = (time) => (time.getHours() << 11) | (time.getMinutes() << 5) | (time.getSeconds() >> 1);
  const dosDate = (time) => ((time.getFullYear() - 1980) << 9) | ((time.getMonth() + 1) << 5) | time.getDate();

  // parts: [{ name, content: Uint8Array }]. Gives the pieces of the file one after the other.
  return (parts, time) => {
    const pieces = [];
    const directory = [];
    let place = 0;
    const add = (piece) => {
      pieces.push(piece);
      place += piece.length;
    };
    for (const { name, content } of parts) {
      const nameBytes = [...new TextEncoder().encode(name)];
      // The same fields stand before the part and in the directory at the end.
      const fields = [
        ...bytes16(VERSION), ...bytes16(NAMES_ARE_UTF8), ...bytes16(NOT_COMPRESSED), ...bytes16(dosTime(time)), ...bytes16(dosDate(time)),
        ...bytes32(crc32(content)), ...bytes32(content.length), ...bytes32(content.length),
        ...bytes16(nameBytes.length), ...bytes16(0)];  // no extra field
      directory.push(...bytes32(DIRECTORY_MARK), ...bytes16(VERSION), ...fields,
        // No comment, the first disk, no kind of content, no attributes
        ...bytes16(0), ...bytes16(0), ...bytes16(0), ...bytes32(0), ...bytes32(place), ...nameBytes);
      add(Uint8Array.from([...bytes32(PART_MARK), ...fields, ...nameBytes]));
      add(content);
    }
    const directoryPlace = place;
    add(Uint8Array.from(directory));
    add(Uint8Array.from([
      ...bytes32(END_MARK), ...bytes16(0), ...bytes16(0), ...bytes16(parts.length), ...bytes16(parts.length),
      ...bytes32(directory.length), ...bytes32(directoryPlace), ...bytes16(0)]));
    return pieces;
  };
})();
