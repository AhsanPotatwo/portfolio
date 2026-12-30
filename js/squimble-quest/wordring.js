// ---------- rings of words ----------
//
// a strip of lettering that goes round and round something that glows, like the slogan round the neon city's hologram.
// an object with a "ringImage" (objects.js), the strip laid out flat, has one: it's as wide as the strip bends round
// to, and its middle's "ringUp" px over the object's foot. like any circle lying flat it's half as deep as it's wide,
// so the near side goes across the front, lower down, and the far side's behind, back to front and dimmer.
//
// it's light, so it's only drawn with the object's glowImage (lightthings.js), which has to be there.

const WORD_RING = {
  // picture px a second the words go by
  speed: 22,
  // how much of the near and far sides' light there is, 0 to 1
  near: 0.95,
  far: 0.6,
};

const WordRings = {
  // by strip (art.js): { near, far (canvases), w, h, image, view, step (the px of the strip that's in the middle) }
  made: new Map(),

  // how far out a strip `wide` px long goes when it's bent all the way round
  radius(wide) {
    return Math.floor(wide / 2 / Math.PI);
  },

  // for each px of a ring round a strip `wide` px long, how far along the strip it is and how far down from the
  // ring's middle: { r, near: [{ u, down }], far: [...] }, both from the left
  bend(wide) {
    const r = this.radius(wide);
    const side = (far) => Array.from({ length: r * 2 + 1 }, (_, i) => {
      const round = Math.asin((i - r) / (r + 0.5));
      const u = Math.floor(((far ? Math.PI - round : round) / 2 / Math.PI) * wide);
      return { u: (u + wide) % wide, down: Math.round((Math.cos(round) * r) / 2) * (far ? -1 : 1) };
    });
    return { r, near: side(false), far: side(true) };
  },

  // how wide an object's ring is, px, or 0 if it hasn't one. the light map only keeps what's inside a thing's box, so
  // one wider than the object's picture has to be asked for, or its ends are cut off (lightthings.js)
  wide(type) {
    const art = type.ringImage ? getArt(type.ringImage, 'object', type.name) : null; // art.js
    return artLoaded(art) ? (this.radius(frameSize(art).w) * 2 + 1) * ART_SCALE : 0;
  },

  // the near or far side of an object's ring, its foot at x, y
  draw(type, side, x, y) {
    const art = getArt(type.ringImage, 'object', type.name); // art.js
    if (!artLoaded(art)) return;
    const ring = cached(this.made, art, () => { // looks.js
      const { px, w, h } = partPx(art.img);
      const { r, near, far } = this.bend(w);
      const half = (bent) => {
        const canvas = Object.assign(document.createElement('canvas'), { width: r * 2 + 1, height: (r >> 1) + h + 1, stamp: 0 });
        const image = new ImageData(canvas.width, canvas.height);
        return { bent, canvas, image, view: new Uint32Array(image.data.buffer), step: null };
      };
      return { px, w, h, r, near: half(near), far: half(far) };
    });
    const { px, w, h, r } = ring;
    const { bent, canvas, image, view } = ring[side];
    const step = Math.floor((millis() / 1000) * WORD_RING.speed) % w;
    if (ring[side].step !== step) {
      ring[side].step = step;
      view.fill(0);
      // from the top of its picture to the ring's middle. the far side bows up from it, and the near side down
      const from = side === 'far' ? r >> 1 : 0;
      bent.forEach(({ u, down }, i) => {
        const at = (u + step) % w;
        // where it bends away a column's a good bit higher than the next, and what sticks out is edge too
        const next = [bent[i - 1] ?? bent[i], bent[i + 1] ?? bent[i]].map((side) => down - side.down);
        for (let j = 0; j < h; j++) {
          const edge = next.some((off) => j + off < 0 || j + off >= h);
          view[(from + down + j) * canvas.width + i] = px[(edge ? 0 : j) * w + at];
        }
      });
      canvas.getContext('2d').putImageData(image, 0, 0);
      canvas.stamp++; // send it to the graphics card again (glcanvas.js)
    }
    const top = y - type.ringUp - (h / 2 + (side === 'far' ? r >> 1 : 0)) * ART_SCALE;
    const box = snapBox(onArtGrid(x) - r * ART_SCALE, onArtGrid(top), canvas.width * ART_SCALE, canvas.height * ART_SCALE); // art.js
    drawingContext.save();
    drawingContext.globalAlpha *= WORD_RING[side];
    drawingContext.drawImage(canvas, box.x, box.y, box.w, box.h);
    drawingContext.restore();
  },
};
