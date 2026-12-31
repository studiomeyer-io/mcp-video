import { describe, expect, it } from 'vitest';
import { buildInterpolationExpr, type Keyframe } from './editing.js';

/** Evaluate an ffmpeg-style interpolation expression at a given frame. */
function evalExpr(expr: string, on: number): number {
  const js = expr.replace(/\bif\(/g, 'iff(');
  const fn = new Function(
    'on',
    'iff',
    'lt',
    'gt',
    `return (${js});`,
  ) as (
    on: number,
    iff: (cond: boolean, a: number, b: number) => number,
    lt: (a: number, b: number) => boolean,
    gt: (a: number, b: number) => boolean,
  ) => number;
  return fn(
    on,
    (cond, a, b) => (cond ? a : b),
    (a, b) => a < b,
    (a, b) => a > b,
  );
}

describe('buildInterpolationExpr', () => {
  const keyframes: Keyframe[] = [
    { time: 2, scale: 1 },
    { time: 4, scale: 2 },
  ];

  it('holds the first value before the first keyframe instead of extrapolating', () => {
    const expr = buildInterpolationExpr(keyframes, 'scale', 1, 60);
    // Frame 0 is 2s before the first keyframe; extrapolation would give 0.
    expect(evalExpr(expr, 0)).toBeCloseTo(1);
    expect(evalExpr(expr, 119)).toBeCloseTo(1);
  });

  it('interpolates between keyframes', () => {
    const expr = buildInterpolationExpr(keyframes, 'scale', 1, 60);
    expect(evalExpr(expr, 120)).toBeCloseTo(1);
    expect(evalExpr(expr, 180)).toBeCloseTo(1.5);
    expect(evalExpr(expr, 240)).toBeCloseTo(2);
  });

  it('holds the last value after the last keyframe instead of extrapolating', () => {
    const expr = buildInterpolationExpr(keyframes, 'scale', 1, 60);
    // Frame 600 is 6s after the last keyframe; extrapolation would give 5.
    expect(evalExpr(expr, 600)).toBeCloseTo(2);
  });

  it('holds values outside a multi-segment range', () => {
    const expr = buildInterpolationExpr(
      [
        { time: 1, panX: 10 },
        { time: 2, panX: 20 },
        { time: 3, panX: -10 },
      ],
      'panX',
      0,
      60,
    );
    expect(evalExpr(expr, 0)).toBeCloseTo(10);
    expect(evalExpr(expr, 90)).toBeCloseTo(15);
    expect(evalExpr(expr, 150)).toBeCloseTo(5);
    expect(evalExpr(expr, 600)).toBeCloseTo(-10);
  });

  it('produces a valid expression when the last keyframes share a time', () => {
    const expr = buildInterpolationExpr(
      [
        { time: 0, scale: 1 },
        { time: 1, scale: 2 },
        { time: 1, scale: 3 },
      ],
      'scale',
      1,
      60,
    );
    expect(evalExpr(expr, 0)).toBeCloseTo(1);
    expect(evalExpr(expr, 30)).toBeCloseTo(1.5);
    expect(evalExpr(expr, 120)).toBeCloseTo(3);
  });

  it('returns the last value when all keyframes share a time', () => {
    const expr = buildInterpolationExpr(
      [
        { time: 1, scale: 1 },
        { time: 1, scale: 2 },
      ],
      'scale',
      1,
      60,
    );
    expect(evalExpr(expr, 0)).toBeCloseTo(2);
    expect(evalExpr(expr, 600)).toBeCloseTo(2);
  });
});
