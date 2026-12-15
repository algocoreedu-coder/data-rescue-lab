(() => {
  'use strict';
  const model = window.RescueModel;
  const game = document.querySelector('#game');
  const nav = document.querySelector('.stations');
  const number = new Intl.NumberFormat('en', { maximumFractionDigits: 6 });
  const fmt = value => number.format(value);
  const stations = {
    pixel: { title: 'Pixel Scanner', subtitle: 'Follow the pixels. Rebuild the image.', missions: model.pixelMissions, render: renderPixel },
    bits: { title: 'Bit Repair', subtitle: 'Build the bit pattern and trace the circuit.', missions: model.bitMissions, render: renderBits },
    audio: { title: 'Audio Lab', subtitle: 'Sample the signal and fit the audio packet.', missions: model.audioMissions, render: renderAudio },
    video: { title: 'Video Budget', subtitle: 'Build a clip that fits the delivery brief.', missions: model.videoMissions, render: renderVideo }
  };
  const storageKey = 'data-rescue-lab-v1';
  const progress = readProgress();
  const selected = { pixel: 0, bits: 0, audio: 0, video: 0 };
  const attempts = new Map();
  let active = '';
  let redraw;

  function readProgress() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
    return Object.fromEntries(Object.entries(stations).map(([id, station]) => [
      id,
      Array.from({ length: station.missions.length }, (_, index) => saved?.[id]?.[index] === true)
    ]));
  }

  function finish(id, index) {
    progress[id][index] = true;
    try { localStorage.setItem(storageKey, JSON.stringify(progress)); } catch {}
    markProgress();
  }

  function markProgress() {
    for (const button of nav.querySelectorAll('[data-station]')) {
      const id = button.dataset.station;
      const complete = progress[id].every(Boolean);
      button.querySelector('.station-done').textContent = complete ? '✓' : '';
      button.setAttribute('aria-label', complete ? `${stations[id].title}, station complete` : stations[id].title);
      if (id === active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    for (const button of game.querySelectorAll('[data-mission]')) {
      const index = Number(button.dataset.mission);
      const mission = stations[active].missions[index];
      button.textContent = progress[active][index] ? `${index + 1} ✓` : String(index + 1);
      button.setAttribute('aria-label', `Mission ${index + 1}, ${mission.label}${progress[active][index] ? ', complete' : ''}`);
    }
    const values = Object.values(progress).flat();
    document.querySelector('#overall').textContent = `${values.filter(Boolean).length} / ${values.length} missions complete`;
  }

  const $ = (selector) => game.querySelector(selector);
  const status = (element, message, kind = '') => {
    element.textContent = message;
    element.className = `feedback ${kind}`;
  };
  const hint = text => `<details class="hint"><summary>Gợi ý tiếng Việt</summary><p lang="vi">${text}</p></details>`;
  const box = (heading, body) => `<section class="panel"><h3>${heading}</h3>${body}</section>`;
  const nextActions = (index) => `<div class="actions">
    <button class="btn outline" type="button" id="replay">Restart mission</button>
    ${index + 1 < stations[active].missions.length ? '<button class="btn primary" type="button" id="next-mission" disabled>Next mission →</button>' : ''}
  </div>`;

  function wireActions(id, index, state) {
    $('#replay').addEventListener('click', () => {
      attempts.delete(`${id}:${index}`);
      show(id, true, true);
    });
    const next = $('#next-mission');
    if (next) {
      next.disabled = !state.done;
      next.addEventListener('click', () => {
        selected[id] = index + 1;
        show(id, true, true);
      });
    }
  }

  function complete(id, index, state) {
    state.done = true;
    finish(id, index);
    const next = $('#next-mission');
    if (next) next.disabled = false;
  }

  function attempt(id, index, create) {
    const key = `${id}:${index}`;
    if (!attempts.has(key)) attempts.set(key, create());
    return attempts.get(key);
  }

  function show(id, force = false, focus = false) {
    if (!Object.hasOwn(stations, id)) id = 'pixel';
    if (active === id && !force) return;
    active = id;
    redraw = undefined;
    const station = stations[id];
    const index = selected[id];
    const mission = station.missions[index];
    game.innerHTML = `<div class="station-head">
      <div><h2 tabindex="-1">${station.title}</h2><p>${station.subtitle}</p></div>
      <div class="mission-switch" role="group" aria-label="Choose mission">
        <span>${mission.label}</span>
        ${station.missions.map((_, i) => `<button type="button" class="btn ${i === index ? 'is-current' : 'outline'}" data-mission="${i}" aria-pressed="${i === index}">${i + 1}</button>`).join('')}
      </div>
    </div><div class="game-layout"></div>`;
    for (const button of game.querySelectorAll('[data-mission]')) {
      button.addEventListener('click', () => {
        selected[id] = Number(button.dataset.mission);
        show(id, true, true);
      });
    }
    station.render(mission, index);
    markProgress();
    if (focus) $('h2').focus({ preventScroll: true });
  }

  nav.addEventListener('click', event => {
    const target = event.target.closest('[data-station]');
    if (!target) return;
    const id = target.dataset.station;
    if (location.hash !== `#${id}`) location.hash = id;
    show(id, false, true);
  });
  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  window.addEventListener('resize', () => redraw?.());

  function pixelGrid(data, { cursor = -1, from = -1, end = -1, peek = -1, name }) {
    return `<div class="pixel-grid" role="img" aria-label="${name}">
      ${Array.from({ length: 64 }, (_, i) => {
        const tone = data[i] === '1' ? 'white' : data[i] === '0' ? 'black' : 'unknown';
        return `<span aria-hidden="true" data-cell="${i}" class="pixel ${tone}${i === cursor ? ' current' : ''}${i >= from && i < end ? ' marked' : ''}${i >= cursor && i <= peek ? ' peek' : ''}"></span>`;
      }).join('')}
    </div>`;
  }

  function renderPixel(mission, index) {
    const pixels = mission.rows.join('');
    const solutions = model.encodeRle(mission.rows);
    const state = attempt('pixel', index, () => ({ runs: [], preview: false, done: false }));
    let peek = -1;
    $('.game-layout').innerHTML = `<section class="panel pixel-board" aria-label="Bitmap scanner">
      <div id="pixel-view" class="scanner"></div>
      <p id="scan-status" class="mini-help"></p>
    </section>
    <section class="panel">
      <h3>Run Builder</h3>
      <form id="run-form" class="run-form" novalidate>
        <label class="field">Count<input id="run-count" required type="number" min="1" max="64" step="1" inputmode="numeric" placeholder="e.g. 3"></label>
        <label class="field">Value<select id="run-value"><option value="">Choose</option><option value="1">1 · White</option><option value="0">0 · Black</option></select></label>
        <button class="btn primary" id="add-run" type="submit">Add run</button>
      </form>
      <p class="mini-help" style="margin:10px 0 20px">Click the last cell of a run or enter its count and value. Read continuously across rows.</p>
      <h3>RLE Stream</h3>
      <div id="stream" class="stream" aria-label="Stored run pairs"></div>
      <div class="actions"><button class="btn outline" id="undo-run" type="button">Undo</button><button class="btn primary" id="decode" type="button">Decode</button></div>
      <div id="pixel-feedback" class="feedback" role="status" aria-atomic="true"></div>
      ${hint('Quét từ trái sang phải. Hết hàng thì đọc tiếp từ đầu hàng kế. Chỉ kết thúc run khi màu đổi hoặc đã hết ảnh. Mã (count, value) ghi số ô trước, mã màu sau.')}
      ${nextActions(index)}
    </section>`;
    const view = $('#pixel-view');
    const count = $('#run-count');
    const value = $('#run-value');
    const feedback = $('#pixel-feedback');
    function draw() {
      const decoded = model.decodeRle(state.runs);
      const position = decoded.length;
      const tail = state.runs.at(-1)?.count ?? 0;
      const row = Math.floor(position / 8);
      const column = position % 8;
      const source = `<div class="scanner"><p class="scan-direction">${state.preview ? 'SOURCE BITMAP' : 'SCAN →'}</p>
        <div class="grid-view source-grid">${pixelGrid(pixels, { cursor: position, from: position - tail, end: position, peek,
          name: `8 by 8 bitmap. Rows: ${mission.rows.map(r => [...r].map(v => v === '1' ? 'W' : 'B').join(' ')).join('; ')}` })}</div></div>`;
      const restored = `<div class="scanner"><p class="scan-direction">DECODED BITMAP</p>
        <div class="grid-view">${pixelGrid(decoded, { name: `Decoded bitmap, ${position} of 64 pixels restored` })}</div></div>`;
      view.innerHTML = `${state.preview ? `<div class="pixel-duo">${source}${restored}</div>` : source}
        <div class="grid-legend"><span><i class="white"></i>White = 1</span><span><i class="black"></i>Black = 0</span></div>`;
      $('#scan-status').textContent = position === 64
        ? '64 of 64 pixels encoded'
        : `Next pixel: row ${row + 1}, column ${column + 1} · ${position} of 64 encoded`;
      $('#stream').innerHTML = state.runs.length ? state.runs.map(({ count, value }) => `<span>(${count}, ${value})</span>`).join('') : '<span>[ empty ]</span>';
      $('#undo-run').disabled = state.runs.length === 0;
      $('#add-run').disabled = position === 64;
      $('#decode').disabled = state.runs.length === 0;
    }
    view.addEventListener('click', event => {
      const cell = event.target.closest('.source-grid [data-cell]');
      if (!cell) return;
      const position = model.decodeRle(state.runs).length;
      const end = Number(cell.dataset.cell);
      if (end < position) {
        status(feedback, 'That pixel is already encoded. Begin at the outlined cursor.', 'bad');
        return;
      }
      peek = end;
      count.value = end - position + 1;
      value.value = pixels[position];
      draw();
    });
    $('#run-form').addEventListener('submit', event => {
      event.preventDefault();
      const expected = solutions[state.runs.length];
      if (!expected) return;
      const entered = Number(count.value);
      if (!Number.isInteger(entered) || entered < 1 || !value.value || entered > 64) {
        status(feedback, 'Enter a whole count between 1 and 64, then choose a pixel value.', 'bad');
        return;
      }
      if (Number(value.value) !== expected.value) {
        status(feedback, 'Look at the next pixel under the cursor. Its colour determines the value.', 'bad');
        return;
      }
      if (entered !== expected.count) {
        status(feedback, entered < expected.count
          ? 'This colour continues. Follow the next pixel, including the first cell of a new row.'
          : 'That run would cover a different colour or go past the end of the image.', 'bad');
        return;
      }
      state.runs.push({ count: entered, value: Number(value.value) });
      peek = -1;
      count.value = '';
      value.value = '';
      draw();
      status(feedback, state.runs.length === solutions.length
        ? 'The stream covers all 64 pixels. Decode to verify the image.'
        : `Stored (${entered}, ${expected.value}). Continue from the next pixel.`, 'good');
    });
    $('#undo-run').addEventListener('click', () => {
      state.runs.pop();
      count.value = '';
      value.value = '';
      peek = -1;
      draw();
      if ($('#undo-run').disabled) count.focus();
      status(feedback, 'Last run removed.');
    });
    $('#decode').addEventListener('click', () => {
      state.preview = true;
      const restored = model.decodeRle(state.runs);
      draw();
      if (restored === pixels) {
        complete('pixel', index, state);
        status(feedback, `Image restored. ${state.runs.length} runs × 2 B = ${state.runs.length * 2} B. Raw size: 64 B at one byte per pixel, or 8 B if the bits are packed.`, 'good');
      } else {
        status(feedback, `Decoded ${restored.length} pixels. Finish the remaining runs to restore the whole image.`);
      }
    });
    wireActions('pixel', index, state);
    draw();
    if (state.done) status(feedback, 'Mission complete. Restart to practice again.', 'good');
  }
\n
  function renderBits(mission, index) {
    const signed = mission.encoding === 'Two’s complement';
    const state = attempt('bits', index, () => ({ bits: Array(mission.length).fill('0'), done: false, verified: false, step: 0 }));
    const trace = mission.operands ? model.bitTrace(...mission.operands) : null;
    const description = signed
      ? 'Keep the sign bit at the left. Use the full 12-bit width.'
      : mission.encoding === 'Hexadecimal' ? 'Build one four-bit group per hexadecimal digit.'
        : mission.encoding === 'Packed BCD' ? 'Store each denary digit in its own four-bit group.'
          : 'Enter the ASCII code as an eight-bit byte.';
    const explanation = signed
      ? 'Bù hai: viết trị tuyệt đối đủ 12 bit, đảo từng bit rồi cộng 1. Bit trái cùng có trọng số −2048.'
      : mission.encoding === 'Hexadecimal' ? 'Bắt đầu từ chữ số hex bên trái. Mỗi chữ số tương ứng với một nhóm 4 bit.'
        : mission.encoding === 'Packed BCD' ? 'Đổi 4, 0 rồi 7 thành ba nhóm riêng. Giữ cả nhóm 0000 ở giữa.'
          : 'ASCII của A là 65. Dùng các trọng số nhị phân để viết 65 trong 8 bit.';
    $('.game-layout').innerHTML = box('Signal input', `<p class="note">${description}</p>
      <div class="encoding-label">${mission.target}</div>
      <div class="bit-board" style="--bits:${mission.length}" aria-label="Bit switches" role="group">
        ${state.bits.map((bit, i) => `<div class="bit-cell"><small aria-hidden="true">b${mission.length - i - 1}</small>
          <button type="button" class="btn" data-bit="${i}" aria-pressed="${bit === '1'}" aria-label="Bit ${mission.length - i - 1}">${bit}</button></div>`).join('')}
      </div>
      <div class="actions"><button class="btn primary" id="check-bits" type="button">Check encoding</button></div>
      <div class="feedback" id="bit-feedback" role="status" aria-atomic="true"></div>
      ${hint(explanation)}`) + box(trace ? 'Carry Trace' : 'Encoding Check', `
      ${trace ? `<p class="note">Add <strong>${mission.operands[0]}</strong> and <strong>${mission.operands[1]}</strong> using 8-bit two’s complement. Trace from b0 to b7.</p>
        <div class="trace-wrap"><table id="trace" class="trace"></table></div>
        <div class="actions"><button class="btn" type="button" id="trace-step">Step one column</button></div>
        <p id="trace-detail" class="mini-help" aria-live="polite"></p>
        <p class="note" style="margin-top:12px">Did signed overflow occur?</p>
        <div class="actions"><button class="btn" type="button" id="overflow-yes">Overflow</button><button class="btn" type="button" id="overflow-no">No overflow</button></div>
        <div id="trace-feedback" class="feedback" role="status"></div>`
        : `<p class="note">Target encoding: <strong>${mission.encoding}</strong>.</p>
           <p class="note" style="margin-top:12px">${mission.encoding === 'ASCII'
             ? 'ASCII assigns codes to characters. In UTF-8, ASCII characters use the same one-byte codes.'
             : mission.encoding === 'Packed BCD'
               ? 'BCD uses four bits per denary digit. A nibble greater than 1001 is invalid here.'
               : 'Hex groups binary into nibbles. Two hexadecimal digits make up one byte.'}</p>`}
      ${nextActions(index)}`);
    const traceFeedback = $('#trace-feedback');
    function traceDraw() {
      if (!trace) return;
      const columns = [...trace.columns].reverse();
      const k = state.step - 1;
      const row = (label, key, hide) => `<tr><th scope="row">${label}</th>${columns.map((c, i) => {
        const bit = 7 - i;
        return `<td class="${bit === k ? 'trace-focus' : ''}">${hide && bit > k ? '·' : c[key]}</td>`;
      }).join('')}</tr>`;
      $('#trace').innerHTML = `<thead><tr><th scope="col">Column</th>${columns.map((_, i) => `<th scope="col" class="${i === 0 ? 'trace-sign' : ''}">b${7 - i}</th>`).join('')}</tr></thead>
      <tbody>${row('A','first',false)}${row('B','second',false)}${row('Carry in','carryIn',true)}
      ${row('Result','result',true)}${row('Carry out','carryOut',true)}</tbody>`;
      const step = trace.columns[k];
      $('#trace-detail').textContent = step
        ? `b${k}: ${step.first} + ${step.second} + ${step.carryIn} gives result bit ${step.result} and carry out ${step.carryOut}.`
        : 'Step into b0, the rightmost bit.';
      $('#trace-step').disabled = state.step === 8;
    }
    for (const button of game.querySelectorAll('[data-bit]')) {
      button.addEventListener('click', () => {
        const i = Number(button.dataset.bit);
        state.bits[i] = state.bits[i] === '0' ? '1' : '0';
        state.verified = false;
        button.textContent = state.bits[i];
        button.setAttribute('aria-pressed', String(state.bits[i] === '1'));
        if (trace) status(traceFeedback, '');
        status($('#bit-feedback'), '');
      });
    }
    $('#check-bits').addEventListener('click', () => {
      if (state.bits.join('') !== mission.expected) {
        status($('#bit-feedback'), 'Check the bit values and leading zeros, then try again.', 'bad');
        return;
      }
      state.verified = true;
      status($('#bit-feedback'), `Encoding verified: ${mission.expected}.${trace ? ' Now complete the carry trace.' : ''}`, 'good');
      if (!trace) complete('bits', index, state);
    });
    if (trace) {
      $('#trace-step').addEventListener('click', () => {
        state.step = Math.min(8, state.step + 1);
        traceDraw();
        if ($('#trace-step').disabled) $('#overflow-yes').focus();
      });
      function judge(choice) {
        if (state.step < 8 || !state.verified) {
          status(traceFeedback, 'Check the 12-bit encoding and step through all eight columns first.', 'bad');
          return;
        }
        const sign = trace.columns.at(-1);
        if (trace.overflow !== choice) {
          status(traceFeedback, `Compare the carry into b7 (${sign.carryIn}) with the carry out (${sign.carryOut}). Signed overflow occurs when they differ.`, 'bad');
          return;
        }
        complete('bits', index, state);
        status(traceFeedback, `Carry out: ${trace.carry}. Signed overflow: ${trace.overflow ? 'yes' : 'no'}. Stored signed value: ${trace.signedResult}.`, 'good');
      }
      $('#overflow-yes').addEventListener('click', () => judge(true));
      $('#overflow-no').addEventListener('click', () => judge(false));
      traceDraw();
      if (state.done) status(traceFeedback, 'Mission complete. Restart to practice again.', 'good');
    } else if (state.done) status($('#bit-feedback'), 'Mission complete. Restart to practice again.', 'good');
    wireActions('bits', index, state);
  }

  function options(values, value, format = String) {
    return values.map(v => `<option value="${v}"${v === value ? ' selected' : ''}>${format(v)}</option>`).join('');
  }

  function renderAudio(mission, index) {
    const state = attempt('audio', index, () => ({ rate: mission.rate, depth: mission.depth, done: false }));
    $('.game-layout').innerHTML = box('Signal Monitor', `
      <canvas class="plot" id="wave" width="800" height="390" role="img" aria-label="Audio waveform with measured dots and quantized squares"></canvas>
      <div class="plot-legend" aria-hidden="true"><span class="point">Measured sample</span><span class="level">Quantized level</span><span>0–1 s</span></div>
      <div class="statline"><span>Samples<strong id="sample-count"></strong></span><span>Possible levels<strong id="level-count"></strong></span><span>Bits per sample<strong id="sample-depth"></strong></span></div>
      <p id="sample-example" class="mini-help" style="margin-top:12px"></p>`)
      + box('Audio controls', `<p class="note">Store a one-second mono signal using uncompressed PCM.</p>
      <ul class="rule-list">
        <li>At least ${mission.minRate} samples per second</li>
        <li>At least ${mission.minDepth} bits per sample</li>
        <li>Payload limit: ${mission.budget} B</li>
        ${mission.lock ? `<li>Keep ${mission.lock === 'depth' ? 'bit depth' : 'sampling rate'} fixed</li>` : ''}
      </ul>
      <form id="audio-form" class="form-grid" novalidate>
        <label class="field">Sampling rate<select id="sample-rate" ${mission.lock === 'rate' ? 'disabled' : ''}>${options(model.rates,state.rate,v => `${v} Hz`)}</select></label>
        <label class="field">Bit depth<select id="bit-depth" ${mission.lock === 'depth' ? 'disabled' : ''}>${options(model.depths,state.depth,v => `${v} bits`)}</select></label>
        <label class="field full">Predict the payload in bytes<input id="audio-guess" type="number" min="0" step="1" inputmode="numeric" placeholder="Type your calculation result"></label>
        <button class="btn primary full" type="submit">Check audio packet</button>
      </form>
      <div id="audio-feedback" class="feedback" role="status"></div>
      ${hint('Tần số lấy mẫu cho biết số lần đo mỗi giây. Độ sâu bit quyết định số mức biên độ. Dung lượng PCM mono bằng tần số × thời gian × độ sâu bit ÷ 8.')}
      ${nextActions(index)}`);
    const feedback = $('#audio-feedback');
    function draw() {
      const readings = model.samples(state.rate, state.depth);
      paintWave($('#wave'), readings, state.depth);
      $('#sample-count').textContent = state.rate;
      $('#level-count').textContent = 2 ** state.depth;
      $('#sample-depth').textContent = state.depth;
      const sample = readings[1];
      $('#sample-example').textContent = `Sample at ${fmt(sample.time)} s: measured ${sample.measured.toFixed(3)} → quantized ${sample.quantized.toFixed(3)} (code ${sample.code}).`;
      $('#wave').setAttribute('aria-label', `Original signal and ${state.rate} measured samples. ${$('#sample-example').textContent}`);
    }
    function change() {
      state.rate = Number($('#sample-rate').value);
      state.depth = Number($('#bit-depth').value);
      status(feedback, '');
      draw();
    }
    $('#sample-rate').addEventListener('change', change);
    $('#bit-depth').addEventListener('change', change);
    $('#audio-form').addEventListener('submit', event => {
      event.preventDefault();
      const bytes = model.audioBytes(state.rate, state.depth);
      const guess = $('#audio-guess').valueAsNumber;
      if (state.rate < mission.minRate || state.depth < mission.minDepth || bytes > mission.budget) {
        status(feedback, 'Adjust the settings to meet both minimums and the byte limit.', 'bad');
      } else if (guess !== bytes) {
        status(feedback, 'Multiply samples by bits per sample, then convert bits to bytes.', 'bad');
      } else {
        complete('audio', index, state);
        status(feedback, `Packet verified: ${state.rate} samples × ${state.depth} bits ÷ 8 = ${bytes} B. The signal has ${2 ** state.depth} possible quantization levels.`, 'good');
      }
    });
    wireActions('audio', index, state);
    redraw = draw;
    draw();
    if (state.done) status(feedback, 'Mission complete. Restart to practice again.', 'good');
  }

  function paintWave(canvas, readings, depth) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const relX = t => 58 + t * (w - 105);
    const relY = amplitude => h - 48 - amplitude * (h - 84);
    ctx.fillStyle = '#0d2238';
    ctx.fillRect(0, 0, w, h);
    const lastLevel = 2 ** depth - 1;\n    const majorStep = Math.ceil(lastLevel / 15);\n    const gridLevels = Array.from({ length: 1 + Math.floor((lastLevel - 1) / majorStep) }, (_, step) => step * majorStep);\n    gridLevels.push(lastLevel);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#355471';
    for (const level of gridLevels) {
      const y = relY(level / lastLevel);
      ctx.beginPath();
      ctx.moveTo(relX(0), y);
      ctx.lineTo(relX(1), y);
      ctx.stroke();
    }
    ctx.fillStyle = '#bfd5e0';
    ctx.font = '17px system-ui';
    ctx.fillText('1', 25, relY(1) + 6);
    ctx.fillText('0', 25, relY(0) + 6);
    ctx.fillText('0 s', relX(0), h - 13);
    ctx.fillText('1 s', relX(1) - 22, h - 13);
    ctx.beginPath();
    ctx.strokeStyle = '#85b3c6';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      ctx.lineTo(relX(t), relY(model.waveform(t)));
    }
    ctx.stroke();
    for (const { time, measured, quantized } of readings) {
      const x = relX(time);
      const y = relY(measured);
      const q = relY(quantized);
      ctx.strokeStyle = '#588b92';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, relY(0));
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 4.7, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#9cf3da';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 6, q - 6, 12, 12);
    }
  }
\n
  function renderVideo(mission, index) {
    const state = attempt('video', index, () => ({ resolution: mission.resolution, depth: mission.depth, fps: mission.fps, frame: 0, done: false }));
    const resolutionLabel = n => model.resolutions[n].join(' × ');
    $('.game-layout').innerHTML = box('Frame Monitor', `
      <div class="video-poster"><canvas id="frame" class="plot" width="720" height="380" role="img" aria-label="Preview of the current video frame"></canvas><span id="frame-count"></span></div>
      <div class="actions"><button id="step-frame" type="button" class="btn">Step frame</button></div>
      <div class="statline"><span>Pixels per frame<strong id="video-pixels"></strong></span><span>Frames in clip<strong id="video-frames"></strong></span><span>Clip duration<strong>${mission.seconds} s</strong></span></div>
      <p class="mini-help" style="margin-top:12px">The preview illustrates spatial detail and colour. Higher frame rates sample motion more often.</p>`)
      + box('Delivery brief', `<p class="note">Deliver a ${mission.seconds}-second clip. Count only uncompressed image data.</p>
      <ul class="rule-list"><li>Resolution: ${resolutionLabel(mission.minRes)} or higher</li>
        <li>At least ${mission.minDepth} bpp and ${mission.minFps} fps</li><li>Budget: ${mission.budget} MB</li>
      </ul>
      <form id="video-form" class="form-grid" novalidate>
        <div class="full select-stack">
          <label class="field">Resolution<select id="resolution">${options([0,1,2],state.resolution,resolutionLabel)}</select></label>
          <label class="field">Colour depth<select id="colour-depth">${options([8,16,24],state.depth,v => `${v} bpp`)}</select></label>
          <label class="field">Frame rate<select id="frame-rate">${options([15,25,30,60],state.fps,v => `${v} fps`)}</select></label>
        </div>
        <label class="field">Bytes per frame<input id="frame-guess" type="number" min="0" step="1" inputmode="numeric" placeholder="Bytes"></label>
        <label class="field">Clip size in decimal MB<input id="video-guess" type="number" min="0" step="any" inputmode="decimal" placeholder="MB"></label>
        <button class="btn primary full" type="submit">Check delivery</button>
      </form>
      <div id="video-feedback" class="feedback" role="status"></div>
      ${hint('Mỗi frame: rộng × cao × bit mỗi pixel ÷ 8. Nhân với fps và số giây để ra byte cả clip. Chia 1.000.000 để đổi sang MB.')}
      ${nextActions(index)}`);
    const feedback = $('#video-feedback');
    const size = () => model.videoSize(...model.resolutions[state.resolution], state.depth, state.fps, mission.seconds);
    function draw() {
      const [width, height] = model.resolutions[state.resolution];
      $('#video-pixels').textContent = fmt(width * height);
      $('#video-frames').textContent = fmt(size().frames);
      const seconds = state.frame / state.fps;
      $('#frame-count').textContent = `Frame ${state.frame + 1} · ${seconds.toFixed(3)} s`;
      const canvas = $('#frame');
      canvas.setAttribute('aria-label', `Frame ${state.frame + 1} of ${size().frames}; ${width} by ${height}, ${state.depth} bits per pixel.`);
      paintFrame(canvas, state.resolution, state.depth, seconds / mission.seconds);
    }
    function change() {
      state.resolution = Number($('#resolution').value);
      state.depth = Number($('#colour-depth').value);
      state.fps = Number($('#frame-rate').value);
      state.frame = 0;
      status(feedback, '');
      draw();
    }
    for (const id of ['#resolution', '#colour-depth', '#frame-rate']) $(id).addEventListener('change', change);
    $('#step-frame').addEventListener('click', () => {
      state.frame = (state.frame + 1) % size().frames;
      draw();
    });
    $('#video-form').addEventListener('submit', event => {
      event.preventDefault();
      const result = size();
      const guessedFrame = $('#frame-guess').valueAsNumber;
      const guessedMb = $('#video-guess').valueAsNumber;
      if (state.resolution < mission.minRes || state.depth < mission.minDepth || state.fps < mission.minFps) {
        status(feedback, 'One or more settings are below the delivery minimum. Check the brief.', 'bad');
      } else if (result.mb > mission.budget) {
        status(feedback, 'The clip exceeds the budget. Adjust its settings while meeting the minimums.', 'bad');
      } else if (guessedFrame !== result.frameBytes) {
        status(feedback, 'Check bytes per frame: width × height × bits per pixel ÷ 8.', 'bad');
      } else if (!Number.isFinite(guessedMb) || Math.abs(guessedMb - result.mb) > 0.000001) {
        status(feedback, 'Multiply bytes per frame by the number of frames, then divide by 1,000,000.', 'bad');
      } else {
        complete('video', index, state);
        status(feedback, `Delivery verified: ${fmt(result.frameBytes)} B × ${result.frames} frames = ${fmt(result.bytes)} B = ${fmt(result.mb)} MB.`, 'good');
      }
    });
    wireActions('video', index, state);
    draw();
    if (state.done) status(feedback, 'Mission complete. Restart to practice again.', 'good');
  }

  function paintFrame(canvas, resolution, depth, position) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const columns = [44, 74, 100][resolution];
    const rows = Math.round(columns * h / w);
    const shapeX = 0.08 + position * 0.82;
    const thresholds = depth === 8 ? [7,7,3] : depth === 16 ? [31,63,31] : [255,255,255];
    function colour(channels) {
      return `rgb(${channels.map((v,i) => Math.round(Math.round(v * thresholds[i] / 255) * 255 / thresholds[i])).join(',')})`;
    }
    for (let y = 0; y < rows; y++) {
      const v = y / rows;
      for (let x = 0; x < columns; x++) {
        const u = x / columns;
        const arch = 0.53 + Math.sin(u * 9) * 0.08;
        const ground = 0.70 + Math.cos(u * 11 + 0.7) * 0.055;
        const comet = (u - shapeX) ** 2 + ((v - 0.35) * 0.53) ** 2;
        const moon = (u - 0.74) ** 2 + ((v - 0.25) * 0.53) ** 2;
        let channels = [20 + 45 * v, 38 + 72 * v, 79 + 80 * v];
        if (v > arch) channels = [44 + u * 20, 75 + v * 22, 113 + v * 14];
        if (v > ground) channels = [20 + 50 * v, 60 + 75 * v, 78 + 78 * v];
        if (moon < 0.0075 && v <= arch) channels = [230 + 18 * u, 181 + 32 * v, 131 + 49 * v];
        if (comet < 0.00081) channels = [147, 252, 216];
        else if (v < 0.4 && (x * 67 + y * 43) % 53 === 0) channels = [160, 214, 225];
        ctx.fillStyle = colour(channels);
        const left = Math.floor(x * w / columns);
        const top = Math.floor(y * h / rows);
        ctx.fillRect(left, top, Math.floor((x + 1) * w / columns) - left, Math.floor((y + 1) * h / rows) - top);
      }
    }
  }

  show(location.hash.slice(1));
})();
\n\n
