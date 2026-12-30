import {
  BODY_PROFILES,
  buildSideSkeleton,
  buildFrontSkeleton,
  sampleKeyframes,
  seatSkeleton,
  legLevelRotation,
  lowestPoint,
  solveTorsoAxis,
  FLOOR_Y,
  SupportMode,
} from '../src/lib/mannequin';
import exercises from '../supabase/data/exercises.seed.json';

const list = exercises.exercises as any[];
const mode = (process.argv[2] ?? 'all') as string;

for (const ex of list) {
  if (mode !== 'all' && mode !== ex.exercise_id) continue;
  const anim = ex.animation;
  const profile = BODY_PROFILES[ex.exercise_id];
  if (!profile) {
    console.log('NO PROFILE', ex.exercise_id);
    continue;
  }
  const support: SupportMode = anim.view === 'front' ? 'auto' : profile.support ?? 'auto';
  const axis = profile.autoAxis
    ? solveTorsoAxis(anim.keyframes, support)
    : profile.torsoAxis;
  const kf = anim.keyframes;
  for (const k of kf) {
    const angles = sampleKeyframes(kf, k.t);
    const base =
      anim.view === 'front'
        ? buildFrontSkeleton(angles, profile.frontShoulderOffset ?? 0)
        : buildSideSkeleton(angles, axis);
    const sk = seatSkeleton(base, support, FLOOR_Y);
    const lvl = support === 'hands-feet' || support === 'hands-knees'
      ? legLevelRotation(base, support)
      : { degrees: 0, error: 0 };
    const fmt = (p: { x: number; y: number }) => `(${p.x.toFixed(0)},${p.y.toFixed(0)})`;
    console.log(
      ex.exercise_id.padEnd(26),
      't=' + String(k.t).padEnd(5),
      'axis=' + String(axis).padEnd(4),
      'rot=' + lvl.degrees.toFixed(0).padEnd(5),
      'err=' + lvl.error.toFixed(1).padEnd(6),
      'hand=' + fmt(sk.arm.tip),
      'elbow=' + fmt(sk.arm.mid),
      'toe=' + fmt(sk.leg.tip),
      'knee=' + fmt(sk.leg.mid),
      'pelvis=' + fmt(sk.pelvis),
      'chest=' + fmt(sk.chest),
      'head=' + fmt(sk.head),
      'low=' + lowestPoint(sk).toFixed(0)
    );
  }
}
