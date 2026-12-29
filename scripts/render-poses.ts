import { writeFileSync, mkdirSync } from 'fs';
import {
  BODY_PROFILES,
  buildSideSkeleton,
  buildFrontSkeleton,
  sampleKeyframes,
  seatSkeleton,
  applyMistake,
  mirrorChain,
  jointPoint,
  SupportMode,
  VIEW_W,
  VIEW_H,
  VIEW_X,
  VIEW_Y,
  FLOOR_Y,
  BAR_Y,
} from '../src/lib/mannequin';
import exercises from '../src/data/exercises.json';

const list = exercises.exercises as any[];
const OUT = 'scripts/out';
mkdirSync(OUT, { recursive: true });

const BODY = '#7C8AA5';
const LIGHT = '#AAB7CD';
const ACCENT = '#22C55E';
const PROP = '#232D40';
const PROPLINE = '#3A4761';

const p = (pt: { x: number; y: number }) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;

function seg(a: { x: number; y: number }, b: { x: number; y: number }, w: number, color: string) {
  return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
}

function chain(c: any, isArm: boolean): string {
  return (
    seg(c.root, c.mid, isArm ? 11 : 13, BODY) +
    seg(c.mid, c.end, isArm ? 9 : 11, BODY) +
    seg(c.end, c.tip, isArm ? 6 : 7, isArm ? ACCENT : LIGHT)
  );
}

function prop(anim: any, sk: any, profile: any): string {
  switch (anim.prop) {
    case 'floor':
      return `<line x1="${VIEW_X}" y1="${FLOOR_Y}" x2="${VIEW_X + VIEW_W}" y2="${FLOOR_Y}" stroke="${PROPLINE}" stroke-width="3"/>`;
    case 'wall': {
      const ax =
        profile.propAnchor === 'body' ? sk.chest.x + 34 : sk.arm.tip.x + 4;
      const wx = Math.max(ax, 78);
      return `<rect x="${wx - 7}" y="${VIEW_Y}" width="9" height="${FLOOR_Y - VIEW_Y}" fill="${PROP}"/><line x1="${wx}" y1="${VIEW_Y}" x2="${wx}" y2="${FLOOR_Y}" stroke="${PROPLINE}" stroke-width="2"/>`;
    }
    case 'box': {
      const top = sk.arm.tip.y - 4;
      const h = Math.max(14, FLOOR_Y - top);
      return `<rect x="${sk.arm.tip.x - 32}" y="${top}" width="64" height="${h}" rx="4" fill="${PROP}" stroke="${PROPLINE}" stroke-width="2"/>`;
    }
    case 'bar': {
      const by = Math.min(sk.arm.tip.y - 3, VIEW_Y + 34);
      return `<line x1="${VIEW_X}" y1="${by}" x2="${VIEW_X + VIEW_W}" y2="${by}" stroke="${PROPLINE}" stroke-width="5"/>
<line x1="${VIEW_X + 8}" y1="${VIEW_Y}" x2="${VIEW_X + 8}" y2="${by}" stroke="${PROP}" stroke-width="3"/>
<line x1="${VIEW_X + VIEW_W - 8}" y1="${VIEW_Y}" x2="${VIEW_X + VIEW_W - 8}" y2="${by}" stroke="${PROP}" stroke-width="3"/>`;
    }
    default:
      return '';
  }
}

for (const ex of list) {
  const anim = ex.animation;
  const profile = BODY_PROFILES[ex.exercise_id];
  const support: SupportMode = anim.view === 'front' ? 'auto' : profile.support ?? 'auto';
  const kf = anim.keyframes;
  const frames = kf.map((k: any) => k.t);
  const parts: string[] = [];

  frames.forEach((t: number, i: number) => {
    const angles = applyMistake(sampleKeyframes(kf, t), undefined);
    const base =
      anim.view === 'front'
        ? buildFrontSkeleton(angles, profile.frontShoulderOffset ?? 0)
        : buildSideSkeleton(angles, profile.torsoAxis);
    const sk = seatSkeleton(base, support, FLOOR_Y);
    const dx = (i % 3) * 240 - VIEW_X;
    const dy = Math.floor(i / 3) * 260 - VIEW_Y;
    const g = `<g transform="translate(${dx},${dy})">
${prop(anim, sk, profile)}
${chain(sk.leg, false)}
${anim.view === 'front' && profile.symmetrical ? chain(mirrorChain(sk.leg), false) : ''}
<line x1="${sk.pelvis.x.toFixed(1)}" y1="${sk.pelvis.y.toFixed(1)}" x2="${sk.chest.x.toFixed(1)}" y2="${sk.chest.y.toFixed(1)}" stroke="${BODY}" stroke-width="20" stroke-linecap="round"/>
<line x1="${sk.chest.x.toFixed(1)}" y1="${sk.chest.y.toFixed(1)}" x2="${sk.neck.x.toFixed(1)}" y2="${sk.neck.y.toFixed(1)}" stroke="${LIGHT}" stroke-width="8" stroke-linecap="round"/>
<circle cx="${sk.head.x}" cy="${sk.head.y}" r="10" fill="${LIGHT}"/>
${chain(sk.arm, true)}
${anim.view === 'front' && profile.symmetrical ? chain(mirrorChain(sk.arm), true) : ''}
<circle cx="${sk.arm.root.x}" cy="${sk.arm.root.y}" r="3" fill="${LIGHT}"/>
<circle cx="${sk.arm.mid.x}" cy="${sk.arm.mid.y}" r="2.6" fill="${LIGHT}"/>
<circle cx="${sk.leg.root.x}" cy="${sk.leg.root.y}" r="3" fill="${LIGHT}"/>
</g>`;
    parts.push(g);
  });

  const cols = Math.min(3, frames.length);
  const rows = Math.ceil(frames.length / cols);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * 240}" height="${rows * 260}" viewBox="0 0 ${cols * 240} ${rows * 260}"><rect x="0" y="0" width="10000" height="10000" fill="#0B0F17"/>${parts.join('\n')}</svg>`;
  writeFileSync(`${OUT}/${ex.exercise_id}.svg`, svg);
}
console.log('wrote', list.length, 'svgs');
