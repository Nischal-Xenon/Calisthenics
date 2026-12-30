import { writeFileSync, mkdirSync } from 'fs';
import {
  BODY_PROFILES,
  computePropGeometry,
  computeViewBox,
  buildSkeletonFor,
  mirrorChain,
  offsetChain,
  computePlantAnchor,
  buildRearLeg,
  FLOOR_Y,
} from '../src/lib/mannequin';
import exercises from '../supabase/data/exercises.seed.json';

const list = exercises.exercises as any[];
const OUT = 'scripts/out';
mkdirSync(OUT, { recursive: true });

const BODY = '#7C8AA5';
const FAR = '#48546A';
const LIGHT = '#AAB7CD';
const ACCENT = '#22C55E';
const PROP = '#1D2739';
const PROPLINE = '#3A4761';
const WALL = '#18202E';

const W = 240;
const H = 260;

function seg(a: { x: number; y: number }, b: { x: number; y: number }, w: number, color: string) {
  return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${color}" stroke-width="${w.toFixed(2)}" stroke-linecap="round"/>`;
}

function chain(c: any, isArm: boolean, isFar = false): string {
  const base = isFar ? FAR : BODY;
  const tip = isFar ? FAR : isArm ? ACCENT : LIGHT;
  const s = isFar ? 0.82 : 1;
  return (
    seg(c.root, c.mid, (isArm ? 12 : 14) * s, base) +
    seg(c.mid, c.end, (isArm ? 10 : 12) * s, base) +
    seg(c.end, c.tip, (isArm ? 7 : 8) * s, tip)
  );
}

for (const ex of list) {
  const anim = ex.animation;
  const profile = BODY_PROFILES[ex.exercise_id];
  const isFront = anim.view === 'front';
  const plantAnchor =
    profile.plantFeet && !isFront ? computePlantAnchor(anim.keyframes) : null;
  const skels = anim.keyframes.map((k: any) =>
    buildSkeletonFor(k, profile, isFront, plantAnchor)
  );
  const geometry = computePropGeometry(anim.prop, skels, profile);
  const view = computeViewBox(skels, geometry, W / H);

  // Absolute pixel mapping (view -> cell), no SVG transforms.
  const scale = Math.min(W / view.width, H / view.height);
  const offX = (i: number) => (i % 3) * W;
  const offY = (i: number) => Math.floor(i / 3) * H;
  const map = (p: { x: number; y: number }, i: number) => ({
    x: offX(i) + (p.x - view.x) * scale + (W - view.width * scale) / 2,
    y: offY(i) + (p.y - view.y) * scale + (H - view.height * scale) / 2,
  });

  const parts: string[] = [];
  anim.keyframes.forEach((k: any, i: number) => {
    const sk = buildSkeletonFor(k, profile, isFront, plantAnchor);
    const farArm = isFront ? mirrorChain(sk.arm) : offsetChain(sk.arm, -7, 0);
    const farLeg = isFront
      ? mirrorChain(sk.leg)
      : profile.rearLeg && plantAnchor
        ? buildRearLeg(sk, plantAnchor.x - 52)
        : offsetChain(sk.leg, -7, 0);
    const m = (c: any) => ({
      root: map(c.root, i),
      mid: map(c.mid, i),
      end: map(c.end, i),
      tip: map(c.tip, i),
    });
    const chainM = (c: any, isArm: boolean, isFar = false) =>
      chain(m(c), isArm, isFar);

    let prop = '';
    if (geometry.kind === 'wall') {
      if (geometry.backdrop) {
        const a = map({ x: view.x, y: view.y }, i);
        const b = map({ x: view.x + view.width, y: FLOOR_Y }, i);
        prop = `<rect x="${a.x.toFixed(1)}" y="${a.y.toFixed(1)}" width="${(b.x - a.x).toFixed(1)}" height="${(b.y - a.y).toFixed(1)}" fill="${WALL}"/>`;
      } else {
        const a = map({ x: geometry.wallX! - 6, y: view.y }, i);
        const b = map({ x: geometry.wallX! + 6, y: FLOOR_Y }, i);
        prop = `<rect x="${a.x.toFixed(1)}" y="${a.y.toFixed(1)}" width="${(b.x - a.x).toFixed(1)}" height="${(b.y - a.y).toFixed(1)}" fill="${PROP}"/>`;
      }
    } else if (geometry.kind === 'box' && geometry.box) {
      const bx = geometry.box;
      const a = map({ x: bx.x, y: bx.y }, i);
      const b = map({ x: bx.x + bx.width, y: bx.y + bx.height }, i);
      prop = `<rect x="${a.x.toFixed(1)}" y="${a.y.toFixed(1)}" width="${(b.x - a.x).toFixed(1)}" height="${(b.y - a.y).toFixed(1)}" fill="${PROP}" stroke="${PROPLINE}" stroke-width="2"/>`;
    } else if (geometry.kind === 'bar' && geometry.barY !== undefined) {
      const a = map({ x: view.x, y: geometry.barY }, i);
      const b = map({ x: view.x + view.width, y: geometry.barY }, i);
      prop = `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${PROPLINE}" stroke-width="6" stroke-linecap="round"/>`;
      const l = map({ x: view.x + 12, y: FLOOR_Y }, i);
      const l2 = map({ x: view.x + 12, y: geometry.barY }, i);
      const r = map({ x: view.x + view.width - 12, y: FLOOR_Y }, i);
      const r2 = map({ x: view.x + view.width - 12, y: geometry.barY }, i);
      prop += seg(l, l2, 4, PROP) + seg(r, r2, 4, PROP);
    }
    const fl = map({ x: view.x, y: FLOOR_Y }, i);
    const fr = map({ x: view.x + view.width, y: FLOOR_Y }, i);

    const g = `${prop}
${seg(fl, fr, 3, PROPLINE)}
${chainM(farLeg, false, true)}
${seg(map(sk.pelvis, i), map(sk.chest, i), 22 * scale, BODY)}
${seg(map(sk.chest, i), map(sk.neck, i), 9 * scale, LIGHT)}
<circle cx="${map(sk.head, i).x.toFixed(1)}" cy="${map(sk.head, i).y.toFixed(1)}" r="${(12 * scale).toFixed(1)}" fill="${LIGHT}"/>
${chainM(farArm, true, true)}
${chainM(sk.leg, false)}
${chainM(sk.arm, true)}`;
    parts.push(g);
  });

  const cols = Math.min(3, parts.length);
  const rows = Math.ceil(parts.length / cols);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * W}" height="${rows * H}" viewBox="0 0 ${cols * W} ${rows * H}"><rect x="0" y="0" width="10000" height="10000" fill="#0B0F17"/>${parts.join('\n')}</svg>`;
  writeFileSync(`${OUT}/${ex.exercise_id}.svg`, svg);
}
console.log('wrote', list.length, 'svgs');
