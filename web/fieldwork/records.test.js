import test from 'node:test';
import assert from 'node:assert/strict';
import mechanics from './mechanics.js';
import motion from './motion.js';
import applied from './applied.js';
import learning from './learning.js';
import {cloneRollout} from '../lectures/imitation-model.js';
import {chunkStream} from '../lectures/policy-model.js';
import {inverse, shoulderHeight} from '../kinematics.js';
import {payloadGravity} from '../lectures/dynamics-model.js';
import {clearance, quinticPeaks} from '../lectures/path-model.js';
import {recordings} from '../lectures/servo-model.js';
import {calibrationData} from '../lectures/camera-model.js';
import {data as delay} from '../lectures/delay-model.js';
import pickPlace from '../lectures/data/six-task.json' with {type: 'json'};
import payload from '../lectures/data/payload.json' with {type: 'json'};

import {pegState} from '../lectures/contact-model.js';

const labs = [...mechanics, ...motion, ...applied, ...learning];
const rows = key => labs.find(lab => lab.key === key).record.rows;
const number = value => Number(value.replace('−', '-'));

function matchesReading(text, expected, precision) {
  assert.ok(Math.abs(number(text) - expected) <= precision / 2 + 1e-9,
    'Displayed ' + text + ', expected ' + expected + ' at resolution ' + precision);
}

test('each practical has distinct conditions and two independently gradable five-point questions', () => {
  assert.equal(labs.length, 15);
  assert.equal(new Set(labs.map(lab => lab.key)).size, 15);
  for (const lab of labs) {
    assert.ok(lab.reviewId && lab.equipment && lab.objective && lab.steps.length);
    assert.deepEqual(lab.questions.map(q => q.id), ['interpret', 'verify']);
    for (const q of lab.questions) {
      assert.equal(q.criteria.reduce((points, item) => points + item.points, 0), 5);
      assert.ok(q.prompt.trim() && q.focus.trim() && q.criteria.every(c => c.check.trim()));
    }
    const {columns, rows: readings} = lab.record;
    assert.equal(new Set(readings.map(row => row[0])).size, readings.length);
    assert.ok(readings.every(row => row.length === columns.length && row.every(value => typeof value === 'string')));
    assert.ok(columns.some((_, i) => i > 0 && readings.every(row => Number.isFinite(number(row[i])))));
  }
});

test('bench observations agree with the course kinematics, static torque, and trajectory models', () => {
  for (const [distance, shoulder, elbow] of rows('ik')) {
    const result = inverse({r: number(distance) / 1000, z: shoulderHeight}).solutions[0].angles;
    matchesReading(shoulder, result[1], .01);
    matchesReading(elbow, result[2], .01);
  }
  for (const [angle, shoulder, elbow] of rows('dynamics')) {
    const torque = payloadGravity(number(angle), 0, .5).compensation;
    matchesReading(shoulder, torque[0], .001);
    matchesReading(elbow, torque[1], .001);
  }
  for (const [duration, velocity, acceleration] of rows('trajectory')) {
    const peaks = quinticPeaks(number(duration), 60);
    matchesReading(velocity, peaks.velocity, .1);
    matchesReading(acceleration, peaks.acceleration, .1);
  }
  for (const [angle, gap, link] of rows('planning')) {
    const result = clearance([number(angle), 0]);
    matchesReading(gap, result.margin * 1000, .1);
    assert.equal(link, result.link + '번');
  }
});

test('bench logs and numerical grading references come from the matching controller and sensor cases', () => {
  for (const [gain, overshoot, settling, clipped] of rows('servo')) {
    const run = recordings.tuning['4/' + number(gain)].metrics;
    matchesReading(overshoot, run.overshoot, .001);
    matchesReading(settling, run.settlingTime, .001);
    matchesReading(clipped, run.clippedTime, .001);
  }
  const phases = {'상승': 'lift', '수평 이동': 'transfer', '하강': 'lower'};
  for (const [phase, arm, cargo] of rows('pick-place')) {
    const frames = pickPlace.scenarios.pickPlace.frames.filter(frame => frame.phase === phases[phase]);
    matchesReading(arm, 1000 * Math.min(...frames.map(f => f.actualArmClearanceM)), .1);
    matchesReading(cargo, 1000 * Math.min(...frames.map(f => f.cargoClearanceM)), .1);
  }
  for (const [condition, torque, error] of rows('payload')) {
    const massKg = Number.parseFloat(condition);
    const position = condition.includes('중앙') ? 'center' : 'offset';
    const run = payload.cases.find(c => c.massKg === massKg && c.id.endsWith(position)).metrics;
    matchesReading(torque, run.maxShoulderAppliedTorqueNm, .01);
    matchesReading(error, 1000 * run.maxPositionErrorM, .01);
  }
  for (const [height, rms, heldOut] of rows('camera')) {
    const {distances} = calibrationData(.24, number(height) / 1000, .003);
    matchesReading(rms, 1000 * Math.hypot(...distances.slice(0, 3)) / Math.sqrt(3), .01);
    matchesReading(heldOut, 1000 * distances[3], .01);
  }
  for (const [latency, overshoot, reverse] of rows('delay')) {
    const run = delay.traces[latency];
    matchesReading(overshoot, run.overshootDeg, .01);
    assert.equal(number(reverse), run.reverseAfterStepMs);
  }
});

test('insertion records come from the chamfer model', () => {
  for (const [stiffness, slid, force] of rows('contact')) {
    const state = pegState({stiffness: number(stiffness), offset: 1, push: 20});
    matchesReading(slid, state.slid, .01);
    matchesReading(force, state.force, .1);
  }
});

test('learned-policy records are recomputed from the lecture models', () => {
  for (const [condition, deviation, nearest] of rows('imitation')) {
    const run = cloneRollout(condition.startsWith('복구') ? 'recovery' : 'normal', Number.parseFloat(condition.split('· ')[1]));
    matchesReading(deviation, run.at(-1).deviation, .1);
    matchesReading(nearest, Math.max(...run.map(p => p.nearest)), .1);
  }
  const names = {'멈춤': 'wait', '바로 교체': 'swap', '앞 청크에 맞춤': 'rtc'};
  for (const [condition, jump, seconds] of rows('vla')) {
    const [name, latency] = condition.split(' · ');
    const run = chunkStream(names[name], Number.parseFloat(latency));
    matchesReading(jump, run.maxSeam, .1);
    matchesReading(seconds, run.durationMs / 1000, .01);
  }
});
