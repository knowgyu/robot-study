import test from 'node:test';
import assert from 'node:assert/strict';
import {bypass, chunkLengths, chunkRollout, chunkStudy, clearanceOf, clonedAction, cloneRollout, expertAction, guide, integrate,
  regression, spread, velocity} from './imitation-model.js';

test('the cloned policy matches the demonstrator only where demonstrations exist', () => {
  for (const x of [80, 200, 320]) {
    assert.ok(Math.abs(clonedAction('normal', x, guide(x)) - expertAction(x, guide(x))) < .35);
    const away = guide(x) + 40;
    assert.ok(Math.abs(clonedAction('normal', x, away) - expertAction(x, away)) > 5);
    assert.ok(Math.abs(clonedAction('recovery', x, away) - expertAction(x, away)) < 2.5);
  }
});
test('recovery demonstrations bound the drift that grows without them', () => {
  const growth = data => { const run = cloneRollout(data, 1.5); return run[50].deviation - run[25].deviation; };
  assert.ok(growth('normal') > 8);
  assert.ok(Math.abs(growth('recovery')) < 1);
});
test('the squared-error answer is the mean and beats every other constant', () => {
  for (const share of [.3, .5, .8]) {
    const {mean, meanError} = regression(share);
    const loss = a => share * (a - bypass) ** 2 + (1 - share) * (a + bypass) ** 2 + spread ** 2;
    assert.ok(Math.abs(loss(mean) - meanError) < 1e-9);
    for (const a of [-70, mean - 1, mean + 1, 70]) assert.ok(loss(a) > meanError);
  }
  assert.ok(regression(.5).clearance < 0 && clearanceOf(bypass) > 0);
});
test('flow velocity equals the Monte Carlo conditional mean and transports noise to the modes', () => {
  // Nearly all samples landing near a = .3 at tau = .5, weighted exactly by quadrature over the noise.
  const tau = .5, a = .3, sigma = spread / bypass;
  let top = 0, bottom = 0;
  for (const mu of [1, -1]) for (let i = -400; i <= 400; i++) {
    const action = mu + i / 100 * sigma, noise = (a - tau * action) / (1 - tau);
    const w = Math.exp(-((i / 100) ** 2) / 2 - noise ** 2 / 2);
    top += w * (action - noise); bottom += w;
  }
  assert.ok(Math.abs(velocity(a, tau) - top / bottom) < 1e-3);
  for (const noise of [-2, -.4, .7, 2]) {
    assert.ok(Math.abs(integrate(noise, 1).at(-1)[1]) < 1e-9, 'one Euler step lands on the mean');
    assert.ok(Math.abs(Math.abs(integrate(noise, 100).at(-1)[1]) - 1) < 4 * sigma);
  }
});
test('longer chunks switch sides less often and miss the goal more often', () => {
  assert.ok(chunkStudy[1].switches > 4 * chunkStudy[8].switches);
  assert.ok(chunkStudy[50].miss > chunkStudy[8].miss + 20);
  for (const length of chunkLengths) assert.deepEqual(chunkRollout(length, 4), chunkRollout(length, 4));
});
