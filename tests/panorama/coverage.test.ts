import { describe, expect, it } from 'vitest';
import { fitCoverage, type PanoramaCoverage } from '@/lib/panorama/engine';
import { unprojectPoint } from '@/lib/panorama/projection';
import { DEG, directionFromAngles } from '@/lib/panorama/mat4';

/**
 * A partial panorama has nothing outside its coverage, so every pixel of the
 * view must land inside it. Sampled along the screen's border, which is where
 * the view reaches furthest in yaw and pitch.
 */

const COVERAGES: PanoramaCoverage[] = [
  { haov: 140, vaov: 65, vcenter: -4, flat: false },
  { haov: 72, vaov: 57, vcenter: -28, flat: false },
  { haov: 106, vaov: 90, vcenter: -25, flat: false },
  { haov: 57, vaov: 72, vcenter: 5, flat: false },
];
const FLAT: PanoramaCoverage[] = [
  { haov: 72, vaov: 57, vcenter: -28, flat: true },
  { haov: 106, vaov: 90, vcenter: -28, flat: true },
  { haov: 57, vaov: 72, vcenter: 5, flat: true },
];
const SIZES = [
  [1280, 760],
  [390, 844],
  [1920, 600],
];
const REQUESTS = [
  { yaw: 0, pitch: 0, fov: 100 },
  { yaw: 170, pitch: -80, fov: 90 },
  { yaw: -170, pitch: 80, fov: 40 },
  { yaw: 30, pitch: -20, fov: 60 },
];

describe('fitCoverage', () => {
  for (const coverage of COVERAGES) {
    for (const [width, height] of SIZES) {
      for (const request of REQUESTS) {
        it(`keeps ${coverage.haov}x${coverage.vaov} in view at ${width}x${height} for ${JSON.stringify(request)}`, () => {
          const camera = fitCoverage(request, coverage, width! / height!);
          const top = coverage.vcenter + coverage.vaov / 2;
          const bottom = coverage.vcenter - coverage.vaov / 2;
          for (let i = 0; i <= 20; i += 1) {
            const t = i / 20;
            for (const [x, y] of [
              [t * width!, 0],
              [t * width!, height!],
              [0, t * height!],
              [width!, t * height!],
            ]) {
              const { yaw, pitch } = unprojectPoint(camera, x!, y!, width!, height!);
              expect(Math.abs(yaw)).toBeLessThanOrEqual(coverage.haov / 2 + 0.01);
              expect(pitch).toBeLessThanOrEqual(top + 0.01);
              expect(pitch).toBeGreaterThanOrEqual(bottom - 0.01);
            }
          }
        });
      }
    }
  }

  // A flat photo's frame is a pyramid: inside it, a direction's offsets over
  // its forward distance stay within the tangents of the half angles.
  for (const coverage of FLAT) {
    for (const [width, height] of SIZES) {
      for (const request of REQUESTS) {
        it(`keeps flat ${coverage.haov}x${coverage.vaov} in frame at ${width}x${height} for ${JSON.stringify(request)}`, () => {
          const camera = fitCoverage(request, coverage, width! / height!);
          const c = coverage.vcenter * DEG;
          for (let i = 0; i <= 20; i += 1) {
            const t = i / 20;
            for (const [x, y] of [
              [t * width!, 0],
              [t * width!, height!],
              [0, t * height!],
              [width!, t * height!],
            ]) {
              const { yaw, pitch } = unprojectPoint(camera, x!, y!, width!, height!);
              const [dx, dy, dz] = directionFromAngles(yaw * DEG, pitch * DEG);
              const ahead = dy * Math.sin(c) - dz * Math.cos(c);
              const up = dy * Math.cos(c) + dz * Math.sin(c);
              expect(ahead).toBeGreaterThan(0);
              expect(Math.abs(dx / ahead)).toBeLessThanOrEqual(Math.tan((coverage.haov / 2) * DEG) + 1e-6);
              expect(Math.abs(up / ahead)).toBeLessThanOrEqual(Math.tan((coverage.vaov / 2) * DEG) + 1e-6);
            }
          }
        });
      }
    }
  }

  it('lets a flat view reach the photo edge it is pushed against', () => {
    const coverage = FLAT[1]!;
    const camera = fitCoverage({ yaw: 90, pitch: coverage.vcenter, fov: 30 }, coverage, 16 / 9);
    expect(camera.yaw).toBeGreaterThan(20);
    expect(camera.pitch).toBeCloseTo(coverage.vcenter, 3);
  });

  it('leaves a full sphere alone', () => {
    const camera = { yaw: 170, pitch: -40, fov: 90 };
    expect(fitCoverage(camera, { haov: 360, vaov: 180, vcenter: 0, flat: false }, 16 / 9)).toEqual(camera);
  });
});
