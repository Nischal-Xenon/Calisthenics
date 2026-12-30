import {
  buildSideSkeleton,
  sampleKeyframes,
  legLevelRotation,
  lowestPoint,
  legContactPoint,
  FLOOR_Y,
} from '../src/lib/mannequin';
import exercises from '../supabase/data/exercises.seed.json';

const list = exercises.exercises as any[];
const id = process.argv[2];
const mode = process.argv[3] ?? 'hands-feet';
const ex = list.find((e) => e.exercise_id === id);
if (!ex) throw new Error('unknown ' + id);
const kf = ex.animation.keyframes;

const d = (p: { x: number; y: number }) => `(${p.x.toFixed(0)},${p.y.toFixed(0)})`;

for (const axis of [40, 50, 60, 70, 80, 90, 100, 110]) {
  const parts: string[] = [];
  for (const k of kf) {
    const sk = buildSideSkeleton(sampleKeyframes(kf, k.t), axis);
    const lvl = legLevelRotation(sk, mode as any);
    const c = legContactPoint(sk, mode as any);
    parts.push(
      `rot=${lvl.degrees.toFixed(0).padStart(4)} err=${lvl.error.toFixed(1).padStart(5)}` +
        ` hand=${d(sk.arm.tip)} contact=${c ? d(c) : '-'} pelvis=${d(sk.pelvis)} chest=${d(sk.chest)} head=${d(sk.head)}`
    );
  }
  console.log(`axis=${axis}`);
  parts.forEach((p) => console.log('   ' + p));
}
