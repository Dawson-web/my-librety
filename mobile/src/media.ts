/**
 * 从媒体数据中读取分辨率。
 * 多数点播源是单码率 m3u8，播放列表里没有 RESOLUTION，只能解析分片开头的
 * H.264 SPS 或 MP4 的画面描述；其中不少分片还经过 AES-128 加密，需要先解密。
 */

export interface VideoSize {
  width: number;
  height: number;
}

/**
 * 画质按短边命名；宽银幕影片裁掉了上下黑边（1920×800），按 16:9 折算回 1080。
 * 竖屏短剧（720×1280）取短边，不会被误认成 1280P。
 */
export function qualityHeight({ width, height }: VideoSize): number {
  if (height >= width) return width;
  return Math.max(height, Math.round((width * 9) / 16));
}

/**
 * 非凡等源会给不同片源统一写上 1080x608，与实际画面（多为 1280×720）不符，
 * 这种声明不能采用，要继续读取分片里的真实尺寸。
 */
export function isPlaceholderSize({ width, height }: VideoSize): boolean {
  return width === 1080 && height === 608;
}

// ——— H.264 ———

const HIGH_PROFILES = new Set([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135]);

function bitReader(data: Uint8Array) {
  let position = 0;
  const bits = (count: number): number => {
    let value = 0;
    for (let i = 0; i < count; i++) {
      const byte = data[position >> 3];
      if (byte === undefined) throw new Error('SPS 数据不完整');
      value = (value << 1) | ((byte >> (7 - (position & 7))) & 1);
      position++;
    }
    return value;
  };
  const ue = (): number => {
    let zeros = 0;
    while (bits(1) === 0) if (++zeros > 31) throw new Error('SPS 编码错误');
    return 2 ** zeros - 1 + (zeros ? bits(zeros) : 0);
  };
  const se = (): number => {
    const value = ue();
    return value % 2 ? (value + 1) / 2 : -value / 2;
  };
  return { bits, ue, se };
}

function skipScalingLists({ bits, se }: ReturnType<typeof bitReader>, count: number): void {
  for (let i = 0; i < count; i++) {
    if (!bits(1)) continue;
    let last = 8;
    let next = 8;
    for (let j = 0; j < (i < 6 ? 16 : 64); j++) {
      if (next !== 0) next = (last + se() + 256) % 256;
      if (next !== 0) last = next;
    }
  }
}

/** 去掉编码时插入的防竞争字节（00 00 03） */
function unescape(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  let zeros = 0;
  for (const byte of data) {
    if (zeros >= 2 && byte === 3) {
      zeros = 0;
      continue;
    }
    out.push(byte);
    zeros = byte === 0 ? zeros + 1 : 0;
  }
  return Uint8Array.from(out);
}

function parseSps(data: Uint8Array): VideoSize | undefined {
  try {
    const reader = bitReader(unescape(data));
    const { bits, ue, se } = reader;
    const profile = bits(8);
    bits(16);
    ue();
    let chroma = 1;
    if (HIGH_PROFILES.has(profile)) {
      chroma = ue();
      if (chroma === 3) bits(1);
      ue();
      ue();
      bits(1);
      if (bits(1)) skipScalingLists(reader, chroma === 3 ? 12 : 8);
    }
    ue();
    const orderType = ue();
    if (orderType === 0) ue();
    else if (orderType === 1) {
      bits(1);
      se();
      se();
      for (let count = ue(); count > 0; count--) se();
    }
    ue();
    bits(1);
    let width = (ue() + 1) * 16;
    const mapUnits = ue() + 1;
    const frameOnly = bits(1);
    let height = (2 - frameOnly) * mapUnits * 16;
    if (!frameOnly) bits(1);
    bits(1);
    if (bits(1)) {
      const unitX = chroma === 1 || chroma === 2 ? 2 : 1;
      const unitY = (chroma === 1 ? 2 : 1) * (2 - frameOnly);
      width -= (ue() + ue()) * unitX;
      height -= (ue() + ue()) * unitY;
    }
    return width > 0 && height > 0 ? { width, height } : undefined;
  } catch {
    return undefined;
  }
}

function findSps(stream: Uint8Array): VideoSize | undefined {
  for (let i = 0; i + 4 < stream.length; i++) {
    if (stream[i] !== 0 || stream[i + 1] !== 0 || stream[i + 2] !== 1) continue;
    if (((stream[i + 3] as number) & 0x1f) === 7) {
      const size = parseSps(stream.subarray(i + 4, i + 4 + 512));
      if (size) return size;
    }
  }
  return undefined;
}

// ——— MPEG-TS ———

const PACKET = 188;

function parseTs(data: Uint8Array): VideoSize | undefined {
  let start = 0;
  while (start < PACKET * 4 && !(data[start] === 0x47 && data[start + PACKET] === 0x47)) start++;
  if (start === PACKET * 4) return undefined;

  // 每个 PID 单独拼接，避免音频包夹在视频数据中间；无需依赖 PAT/PMT
  const streams = new Map<number, number[]>();
  for (let offset = start; offset + PACKET <= data.length; offset += PACKET) {
    const packet = data.subarray(offset, offset + PACKET) as Uint8Array;
    const [sync = 0, high = 0, low = 0, flags = 0, adaptation = 0] = packet;
    if (sync !== 0x47 || !(flags & 0x10)) continue;
    let from = 4 + (flags & 0x20 ? 1 + adaptation : 0);
    const isPes = high & 0x40 && packet[from] === 0 && packet[from + 1] === 0 && packet[from + 2] === 1;
    if (isPes) {
      // 只保留视频流（stream_id 0xE0–0xEF）
      if (((packet[from + 3] as number) & 0xf0) !== 0xe0) continue;
      from += 9 + (packet[from + 8] as number);
    }
    const pid = ((high & 0x1f) << 8) | low;
    const stream = streams.get(pid);
    if (stream) stream.push(...packet.subarray(from));
    else if (isPes) streams.set(pid, [...packet.subarray(from)]);
  }
  for (const stream of streams.values()) {
    const size = findSps(Uint8Array.from(stream));
    if (size) return size;
  }
  return undefined;
}

// ——— MP4 ———

const VISUAL_BOXES = new Set(['avc1', 'avc3', 'hvc1', 'hev1', 'mp4v', 'encv', 'dvh1', 'dvhe', 'av01']);
const CONTAINERS: Record<string, number> = { moov: 8, trak: 8, mdia: 8, minf: 8, stbl: 8, stsd: 16 };

function parseMp4(data: Uint8Array, from = 0, to = data.length): VideoSize | undefined {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let offset = from;
  while (offset + 8 <= to) {
    const size = view.getUint32(offset);
    const type = String.fromCharCode(...data.subarray(offset + 4, offset + 8));
    if (size < 8) return undefined;
    const end = Math.min(offset + size, to);
    if (VISUAL_BOXES.has(type) && offset + 36 <= to) {
      const box = { width: view.getUint16(offset + 32), height: view.getUint16(offset + 34) };
      if (box.width && box.height) return box;
    }
    const header = CONTAINERS[type];
    const found = header ? parseMp4(data, offset + header, end) : undefined;
    if (found) return found;
    offset += size;
  }
  return undefined;
}

export function parseVideoSize(data: Uint8Array): VideoSize | undefined {
  const type = String.fromCharCode(...data.subarray(4, 8));
  return ['ftyp', 'styp', 'moov', 'moof'].includes(type) ? parseMp4(data) : parseTs(data);
}

// ——— AES-128-CBC ———

const SBOX = new Uint8Array(256);
const INVERSE = new Uint8Array(256);
{
  let p = 1;
  let q = 1;
  do {
    p = (p ^ (p << 1) ^ (p & 0x80 ? 0x11b : 0)) & 0xff;
    q ^= q << 1;
    q ^= q << 2;
    q ^= q << 4;
    q &= 0xff;
    if (q & 0x80) q ^= 0x09;
    const rotated = q ^ (q << 1) ^ (q << 2) ^ (q << 3) ^ (q << 4);
    SBOX[p] = ((rotated ^ (rotated >> 8)) & 0xff) ^ 0x63;
  } while (p !== 1);
  SBOX[0] = 0x63;
  SBOX.forEach((value, index) => (INVERSE[value] = index));
}

const double = (value: number) => ((value << 1) ^ (value & 0x80 ? 0x1b : 0)) & 0xff;

function expandKey(key: Uint8Array): Uint8Array {
  const words = new Uint8Array(176);
  words.set(key.subarray(0, 16));
  let round = 1;
  for (let i = 16; i < 176; i += 4) {
    let word = [...words.subarray(i - 4, i)];
    if (i % 16 === 0) {
      word = [...word.slice(1), word[0] as number].map((byte) => SBOX[byte] as number);
      word[0] = (word[0] as number) ^ round;
      round = double(round);
    }
    for (let j = 0; j < 4; j++) words[i + j] = (words[i - 16 + j] as number) ^ (word[j] as number);
  }
  return words;
}

/** 解密开头的完整数据块；系统未提供原生 AES，而这里只需处理十几 KB */
export function decryptAes128(data: Uint8Array, key: Uint8Array, iv: Uint8Array): Uint8Array {
  const keys = expandKey(key);
  const out = new Uint8Array(data.length - (data.length % 16));
  let state = new Uint8Array(16);
  const addKey = (round: number) => {
    for (let i = 0; i < 16; i++) state[i] = (state[i] as number) ^ (keys[round * 16 + i] as number);
  };
  for (let offset = 0; offset < out.length; offset += 16) {
    state.set(data.subarray(offset, offset + 16));
    addKey(10);
    for (let round = 9; round >= 0; round--) {
      const shifted = new Uint8Array(16);
      for (let i = 0; i < 16; i++) shifted[(i + 4 * (i % 4)) % 16] = INVERSE[state[i] as number] as number;
      state = shifted;
      addKey(round);
      if (round === 0) break;
      for (let column = 0; column < 16; column += 4) {
        const [a, b, c, d] = state.subarray(column, column + 4) as unknown as [number, number, number, number];
        const u = double(double(a ^ c));
        const v = double(double(b ^ d));
        const [x, y, z, w] = [a ^ u, b ^ v, c ^ u, d ^ v];
        const all = x ^ y ^ z ^ w;
        state[column] = x ^ all ^ double(x ^ y);
        state[column + 1] = y ^ all ^ double(y ^ z);
        state[column + 2] = z ^ all ^ double(z ^ w);
        state[column + 3] = w ^ all ^ double(w ^ x);
      }
    }
    for (let i = 0; i < 16; i++) {
      const previous = offset === 0 ? iv[i] : data[offset - 16 + i];
      out[offset + i] = (state[i] as number) ^ (previous as number);
    }
  }
  return out;
}
