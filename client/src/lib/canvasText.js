// Text on the pictures members save: certificates, medals and the 2026 card.
export const SANS = '"DM Sans", system-ui, sans-serif';
export const HEAD = 'Manrope, "Segoe UI", system-ui, sans-serif';
export const MONO = 'ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace';

/** Loads the club's fonts before drawing, but never waits long (offline, app). */
export function fontsReady(text = '') {
  const load = [`800 40px ${HEAD}`, `500 20px ${SANS}`, `700 20px ${SANS}`].map((f) => document.fonts?.load(f, `${text}Ab1`));
  return Promise.race([Promise.allSettled(load), new Promise((resolve) => { setTimeout(resolve, 3000); })]);
}

export function wrap(ctx, text, width) {
  const lines = [''];
  text.split(/\s+/).forEach((word) => {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && ctx.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  });
  return lines;
}

/**
 * The largest heading size at which a name fits: on one line, or on two once
 * the size is down to `twoFrom`. Leaves the canvas font at that size.
 */
export function fitLines(ctx, text, width, { from, to, twoFrom }) {
  for (let size = from; size >= to; size -= 4) {
    ctx.font = `800 ${size}px ${HEAD}`;
    const lines = wrap(ctx, text, width);
    const fits = lines.every((line) => ctx.measureText(line).width <= width);
    if (fits && (lines.length === 1 || (size <= twoFrom && lines.length === 2))) return { size, lines };
  }
  return { size: to, lines: wrap(ctx, text, width).slice(0, 2) };
}
