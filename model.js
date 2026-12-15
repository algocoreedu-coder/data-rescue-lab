(function () {
  'use strict';

  const bitMissions = [
    { label: 'Signed calibration', encoding: 'Two’s complement', length: 12, target: -109, expected: (-109 + 4096).toString(2), operands: [82, 69] },
    { label: 'Carry check', encoding: 'Two’s complement', length: 12, target: -2048, expected: '100000000000', operands: [-1, 1] },
    { label: 'Read an address', encoding: 'Hexadecimal', length: 12, target: '7A3₁₆', expected: parseInt('7A3', 16).toString(2).padStart(12, '0') },
    { label: 'Repair a display', encoding: 'Packed BCD', length: 12, target: '407₁₀', expected: '010000000111' },
    { label: 'Recover a character', encoding: 'ASCII', length: 8, target: 'A (65₁₀)', expected: '01000001' }
  ];

  const pixelMissions = [
    { label: 'Cross the row', rows: ['11111111','10000001','10111111','10111111','10000011','10111111','10111111','10111111'] },
    { label: 'Spot the gaps', rows: ['00000000','00111111','00111111','00011111','00011111','00111111','00111111','00000000'] },
    { label: 'Count both colours', rows: ['11111111','11100001','11011101','10111101','10111101','11011101','11100001','11111111'] }
  ];

  const audioMissions = [
    { label: 'Recover the timing', rate: 4, depth: 4, minRate: 16, minDepth: 4, budget: 8, lock: 'depth' },
    { label: 'Recover the detail', rate: 8, depth: 2, minRate: 8, minDepth: 6, budget: 6, lock: 'rate' },
    { label: 'Fit the audio packet', rate: 4, depth: 2, minRate: 8, minDepth: 4, budget: 10 }
  ];

  const videoMissions = [
    { label: 'Rescue two seconds', seconds: 2, resolution: 1, depth: 24, fps: 25, minRes: 1, minDepth: 24, minFps: 25, budget: 216 },
    { label: 'Send the preview', seconds: 3, resolution: 2, depth: 24, fps: 30, minRes: 0, minDepth: 16, minFps: 25, budget: 48 },
    { label: 'Keep the motion smooth', seconds: 2, resolution: 1, depth: 24, fps: 60, minRes: 1, minDepth: 16, minFps: 30, budget: 180 }
  ];
  const resolutions = [[640, 360], [1600, 900], [1920, 1080]];
  const rates = [4, 8, 16, 32];
  const depths = [2, 4, 6, 8];

  function bitTrace(a, b, width = 8) {
    const limit = 2 ** width;
    const left = (a + limit) % limit;
    const right = (b + limit) % limit;
    const columns = [];
    let carry = 0;
    for (let bit = 0; bit < width; bit++) {
      const first = Math.floor(left / 2 ** bit) % 2;
      const second = Math.floor(right / 2 ** bit) % 2;
      const total = first + second + carry;
      columns.push({ first, second, carryIn: carry, result: total % 2, carryOut: Math.floor(total / 2) });
      carry = Math.floor(total / 2);
    }
    const result = (left + right) % limit;
    const sign = limit / 2;
    const last = columns.at(-1);
    return { columns, carry, result, signedResult: result >= sign ? result - limit : result, overflow: last.carryIn !== last.carryOut };
  }

  function encodeRle(rows) {
    const runs = [];
    for (const value of rows.join('')) {
      const last = runs.at(-1);
      if (last?.value === Number(value)) last.count++;
      else runs.push({ count: 1, value: Number(value) });
    }
    return runs;
  }

  function decodeRle(runs) {
    return runs.map(({ count, value }) => String(value).repeat(count)).join('');
  }

  function waveform(time) {
    return 0.5 + 0.36 * Math.sin(2 * Math.PI * time)
      + 0.1 * Math.sin(6 * Math.PI * time + 0.35);
  }

  function samples(rate, depth) {
    const lastCode = 2 ** depth - 1;
    return Array.from({ length: rate }, (_, index) => {
      const time = index / rate;
      const measured = waveform(time);
      const code = Math.round(measured * lastCode);
      return { time, measured, code, quantized: code / lastCode };
    });
  }

  function audioBytes(rate, depth) {
    return rate * depth / 8;
  }

  function videoSize(width, height, depth, fps, seconds) {
    const frameBytes = width * height * depth / 8;
    const frames = fps * seconds;
    return { frameBytes, frames, bytes: frameBytes * frames, mb: frameBytes * frames / 1_000_000 };
  }

  const model = { bitMissions, pixelMissions, audioMissions, videoMissions, resolutions, rates, depths,
    bitTrace, encodeRle, decodeRle, waveform, samples, audioBytes, videoSize };
  if (typeof module !== 'undefined') module.exports = model;
  else window.RescueModel = model;
}());\n
