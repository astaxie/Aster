import { readFileSync } from 'node:fs';

import { Canvas, createCanvas, Image, ImageData, loadImage } from '@napi-rs/canvas';

import type { Rectangle } from './windows';

type Size = Pick<Rectangle, 'width' | 'height'>;
const MAX_PIXELS = 80_000_000;

function validateSize({ width, height }: Size): void {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width * height > MAX_PIXELS) {
    throw new RangeError('Invalid image dimensions');
  }
}

// Cowork image editing uses native BGRA byte order. Skia and the GPUI tray use RGBA.
function swapChannels(bytes: Buffer): Buffer {
  const result = Buffer.from(bytes);
  for (let offset = 0; offset < result.length; offset += 4) {
    result[offset] = bytes[offset + 2];
    result[offset + 2] = bytes[offset];
  }
  return result;
}

export class NativeImage {
  template = false;
  constructor(private readonly canvas?: Canvas) {}

  isEmpty(): boolean { return !this.canvas; }
  setTemplateImage(template: boolean): void { this.template = template; }
  getSize(_scaleFactor?: number): Size {
    return { width: this.canvas?.width ?? 0, height: this.canvas?.height ?? 0 };
  }

  toRGBA(): Buffer {
    if (!this.canvas) return Buffer.alloc(0);
    const { width, height } = this.canvas;
    return Buffer.from(this.canvas.getContext('2d').getImageData(0, 0, width, height).data);
  }
  toBitmap(_options?: { scaleFactor?: number }): Buffer { return swapChannels(this.toRGBA()); }
  toPNG(): Buffer { return this.canvas?.encodeSync('png') ?? Buffer.alloc(0); }
  toJPEG(quality: number): Buffer { return this.canvas?.encodeSync('jpeg', quality) ?? Buffer.alloc(0); }
  toDataURL(): string { return `data:image/png;base64,${this.toPNG().toString('base64')}`; }

  crop({ x, y, width, height }: Rectangle): NativeImage {
    if (!this.canvas) return this;
    validateSize({ width, height });
    const canvas = createCanvas(width, height);
    canvas.getContext('2d').drawImage(this.canvas, -x, -y);
    return new NativeImage(canvas);
  }

  resize(options: Partial<Size> & { quality?: string }): NativeImage {
    if (!this.canvas) return this;
    const ratio = this.canvas.width / this.canvas.height;
    const width = options.width ?? Math.max(1, Math.round((options.height ?? this.canvas.height) * ratio));
    const height = options.height ?? Math.max(1, Math.round(width / ratio));
    validateSize({ width, height });
    const canvas = createCanvas(width, height);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = options.quality === 'best' ? 'high' : 'medium';
    context.drawImage(this.canvas, 0, 0, width, height);
    return new NativeImage(canvas);
  }
}

function createFromBuffer(bytes: Buffer): NativeImage {
  try {
    const source = new Image();
    source.src = bytes;
    validateSize(source);
    const canvas = createCanvas(source.width, source.height);
    canvas.getContext('2d').drawImage(source, 0, 0);
    return new NativeImage(canvas);
  } catch {
    return new NativeImage();
  }
}

export const nativeImage = {
  createFromBuffer,
  createFromBitmap(bytes: Buffer, { width, height }: Size): NativeImage {
    validateSize({ width, height });
    if (bytes.length !== width * height * 4) throw new RangeError('Invalid bitmap length');
    const canvas = createCanvas(width, height);
    const pixels = new Uint8ClampedArray(swapChannels(bytes));
    canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
    return new NativeImage(canvas);
  },
  createFromPath(file: string): NativeImage {
    try { return createFromBuffer(readFileSync(file)); } catch { return new NativeImage(); }
  },
  createFromDataURL(url: string): NativeImage {
    const parts = /^data:image\/[\w.+-]+;base64,(.+)$/is.exec(url);
    return parts ? createFromBuffer(Buffer.from(parts[1], 'base64')) : new NativeImage();
  },
  async createThumbnailFromPath(file: string, size: Size): Promise<NativeImage> {
    validateSize(size);
    const image = await loadImage(file);
    const canvas = createCanvas(size.width, size.height);
    canvas.getContext('2d').drawImage(image, 0, 0, size.width, size.height);
    return new NativeImage(canvas);
  },
};
