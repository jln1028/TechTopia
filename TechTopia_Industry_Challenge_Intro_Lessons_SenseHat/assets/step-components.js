/* TechTopia step workbench (WP 2.2)
   The teaching blocks a step can show under the editor: "my file so far", Predict,
   Fill in the blanks, Check my code, hints, common mistakes and Reflect.

   Plain script: load it with <script src="assets/step-components.js">.
   No modules, no fetch(), so it works from https:// and from file://.
   Optional partners (each block simply does not appear without its partner):
     assets/step-checks.js    -> "Check my code"
     assets/progress.js       -> Reflect box is saved under the group's name
   It never stores code. Only the Reflect sentence is saved (through progress.js).

   A lesson entry describes a step with a `step` object. `examples:[{name,code}]` stays as it is.

     step: {
       version:  'v0.2',                      // the version the group's Mu file should be at
       goal:     'One sentence (HTML allowed).',
       contains: ['What the file should hold so far (HTML allowed)', ...],
       predict:  { example:'<name of an entry in examples>', question:'...', options:['..','..'],
                   answer:0, why:'...' },
       blanks:   { starter:'text with ___ blanks' },   // offered as a download for Mu
       check:    'variables',                 // step id known to assets/step-checks.js
       hints:    ['nudge', 'concept', 'near-solution'],
       mistakes: ['common mistake', ...],
       reflect:  { prompt:'I used a ___ because ___', placeholder:'...' }
     }

   Used by the engine (assets/lesson-engine.js), which calls:
     TechTopiaSteps.render(host, lesson, ctx)
       ctx = { getPyodide(), selectExample(name), store, lessonKey, getGroup() }
*/
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------
     Pure helpers (no DOM, so they can be tested in Node)
     ------------------------------------------------------------------ */

  // "station_monitor_v02.py" -> "v02"; null when the name has no version.
  function versionOf(file) {
    const m = /_v(\d+)\.py$/.exec(file || '');
    return m ? 'v' + m[1] : null;
  }

  // Count the ___ blanks outside comments.
  function countBlanks(text) {
    return String(text).split('\n').reduce(function (n, line) {
      const code = line.split('#')[0];
      return n + (code.match(/___/g) || []).length;
    }, 0);
  }

  // The sentence frame is "I used a ___ because ___". True when both blanks were filled in.
  function reflectionLooksDone(text) {
    const t = String(text || '').trim();
    return t.length >= 12 && !/___/.test(t);
  }

  /* ------------------------------------------------------------------
     DOM helpers
     ------------------------------------------------------------------ */
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function html(tag, cls, markup) {
    const e = el(tag, cls);
    e.innerHTML = markup;
    return e;
  }
  function button(label, cls, fn) {
    const b = el('button', cls || 'tt-btn small', label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }

  let uid = 0;
  function nextId(prefix) { uid += 1; return prefix + uid; }

  // Save text as a file the student can open in Mu.
  function downloadText(name, text) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function copyText(text) {
    if (root.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) resolve(); else reject(new Error('copy failed'));
    });
  }

  function block(title, cls) {
    const sec = el('section', 'tt-block' + (cls ? ' ' + cls : ''));
    const h = el('h4', null, title);
    sec.appendChild(h);
    return sec;
  }

  /* ------------------------------------------------------------------
     The blocks
     ------------------------------------------------------------------ */

  // "My file so far": which file, which version, what it holds.
  function fileCard(lesson, step, ctx) {
    const sec = block('My file so far');
    const group = ctx.getGroup ? ctx.getGroup() : null;
    const p = el('p');
    p.appendChild(document.createTextNode('After this step your Mu file is '));
    p.appendChild(el('code', null, lesson.mufile || 'your file'));
    if (step.version) {
      p.appendChild(document.createTextNode(' (version '));
      p.appendChild(el('strong', null, step.version));
      p.appendChild(document.createTextNode(')'));
    }
    p.appendChild(document.createTextNode(group ? ' in ' : '.'));
    if (group) {
      p.appendChild(el('code', null, '~/TechTopia/' + group + '/'));
      p.appendChild(document.createTextNode('.'));
    }
    sec.appendChild(p);
    if (step.goal) sec.appendChild(html('p', 'tt-goal', '<strong>Goal:</strong> ' + step.goal));
    if (step.contains && step.contains.length) {
      sec.appendChild(el('p', null, 'It should now contain:'));
      const ul = el('ul', 'tt-list');
      step.contains.forEach(function (c) { ul.appendChild(html('li', null, c)); });
      sec.appendChild(ul);
    }
    return sec;
  }

  // Predict, then run.
  function predictBlock(step, ctx) {
    const pr = step.predict;
    const sec = block('Predict first');
    sec.appendChild(html('p', null, pr.question));
    const fs = el('fieldset', 'tt-options');
    fs.appendChild(el('legend', 'tt-sr', 'Choose what you think will happen'));
    const name = nextId('tt-predict-');
    const inputs = [];
    pr.options.forEach(function (opt, i) {
      const row = el('div', 'tt-option');
      const id = name + '-' + i;
      const input = el('input'); input.type = 'radio'; input.name = name; input.id = id; input.value = String(i);
      const label = el('label'); label.setAttribute('for', id);
      const code = el('code', null, opt);
      label.appendChild(code);
      row.appendChild(input); row.appendChild(label);
      fs.appendChild(row);
      inputs.push(input);
    });
    sec.appendChild(fs);

    const msg = el('p', 'tt-msg'); msg.setAttribute('role', 'status');
    const actions = el('div', 'tt-actions-row');
    const lock = button('Lock in my prediction', 'tt-btn small primary', function () {
      const chosen = inputs.filter(function (x) { return x.checked; })[0];
      if (!chosen) { msg.textContent = 'Pick one answer first.'; return; }
      inputs.forEach(function (x) { x.disabled = true; });
      lock.disabled = true;
      if (pr.example && ctx.selectExample) ctx.selectExample(pr.example);
      msg.textContent = 'Prediction locked. The example "' + (pr.example || 'above') +
        '" is in the editor. Press Run and compare the output with your prediction.';
      reveal.hidden = false;
    });
    const reveal = button('Was I right?', 'tt-btn small', function () {
      const chosen = inputs.filter(function (x) { return x.checked; })[0];
      const right = chosen && parseInt(chosen.value, 10) === pr.answer;
      result.innerHTML = '';
      result.appendChild(el('strong', null, right ? 'Yes, you predicted it. ' : 'Not this time, and that is useful. '));
      result.appendChild(html('span', null, pr.why || ''));
      result.hidden = false;
      reveal.disabled = true;
    });
    reveal.hidden = true;
    const result = el('p', 'tt-msg'); result.setAttribute('role', 'status'); result.hidden = true;
    actions.appendChild(lock); actions.appendChild(reveal);
    sec.appendChild(actions); sec.appendChild(msg); sec.appendChild(result);
    return sec;
  }

  // Fill-in mode: a starter file with ___ blanks, downloaded or copied into Mu.
  function blanksBlock(lesson, step) {
    const sec = block('Fill in the blanks');
    const file = lesson.mufile || 'starter.py';
    const starter = step.blanks.starter;
    const n = countBlanks(starter);
    sec.appendChild(html('p', null,
      'Get the starter file, open it in Mu, and replace each <code>___</code> with a value of your own' +
      (n ? ' (' + n + ' blanks)' : '') + '. Then save it as <code>' + file + '</code>.'));
    const pre = el('pre', 'tt-starter');
    const code = el('code', null, starter);
    pre.appendChild(code);
    pre.tabIndex = 0;
    pre.setAttribute('aria-label', 'Starter file for ' + file);
    sec.appendChild(pre);
    const msg = el('span', 'tt-note'); msg.setAttribute('role', 'status');
    const row = el('div', 'tt-actions-row');
    row.appendChild(button('Download ' + file, 'tt-btn small primary', function () {
      downloadText(file, starter);
      msg.textContent = 'Downloaded. Open it in Mu.';
    }));
    row.appendChild(button('Copy to clipboard', 'tt-btn small', function () {
      copyText(starter).then(
        function () { msg.textContent = 'Copied. Paste it into a new Mu file.'; },
        function () { msg.textContent = "Couldn't copy. Select the text above and copy it by hand."; });
    }));
    row.appendChild(msg);
    sec.appendChild(row);
    return sec;
  }

  // Check my code: paste the Mu file, Pyodide runs the assertions.
  function checkBlock(lesson, step, ctx) {
    const sec = block('Check my code');
    sec.appendChild(html('p', null,
      'In Mu, select everything in your file (Ctrl+A) and copy it (Ctrl+C). Paste it below and press <b>Check</b>. ' +
      'Nothing is uploaded. The check runs in this page.'));
    const id = nextId('tt-paste-');
    const lab = el('label', 'tt-label', 'My Mu file');
    lab.setAttribute('for', id);
    const ta = el('textarea', 'tt-paste tt-codebox'); ta.id = id; ta.rows = 9; ta.spellcheck = false;
    ta.placeholder = '# paste your file here';
    const out = el('div', 'tt-results'); out.setAttribute('role', 'status'); out.setAttribute('aria-live', 'polite');
    const row = el('div', 'tt-actions-row');
    const go = button('Check', 'tt-btn small primary', function () {
      const py = ctx.getPyodide ? ctx.getPyodide() : null;
      out.textContent = '';
      if (!root.TechTopiaChecks) { out.appendChild(el('p', 'tt-msg', 'The checker did not load.')); return; }
      if (!py) { out.appendChild(el('p', 'tt-msg', 'The Python engine is still starting. Try again in a few seconds.')); return; }
      if (!ta.value.trim()) { out.appendChild(el('p', 'tt-msg', 'Paste your file first.')); return; }
      go.disabled = true;
      out.appendChild(el('p', 'tt-msg', 'Checking\u2026'));
      root.TechTopiaChecks.run(py, step.check, ta.value).then(function (res) {
        showResults(out, res);
      }).then(function () { go.disabled = false; }, function () { go.disabled = false; });
    });
    row.appendChild(go);
    sec.appendChild(lab); sec.appendChild(ta); sec.appendChild(row); sec.appendChild(out);

    // Fallback with no browser: the same checks as a file to run in Mu.
    const det = el('details', 'tt-fallback');
    det.appendChild(el('summary', null, 'No browser? Check from Mu instead'));
    det.appendChild(html('p', null,
      'Download <code>check_step.py</code> into the same folder as your file, open it in Mu and press Run. ' +
      'It looks for your newest <code>station_monitor_v&hellip;.py</code> and gives the same answers.'));
    const msg = el('span', 'tt-note'); msg.setAttribute('role', 'status');
    det.appendChild(button('Download check_step.py', 'tt-btn small', function () {
      if (!root.TechTopiaChecks || !root.TechTopiaChecks.PY_SOURCE) { msg.textContent = 'Not available.'; return; }
      downloadText('check_step.py', root.TechTopiaChecks.PY_SOURCE);
      msg.textContent = 'Downloaded.';
    }));
    det.appendChild(msg);
    sec.appendChild(det);
    return sec;
  }

  function showResults(out, res) {
    out.textContent = '';
    const results = (res && res.results) || [];
    const head = el('p', 'tt-summary ' + (res && res.ok ? 'tt-pass' : 'tt-fail'),
      res && res.ok ? 'All checks passed. Well done!' : 'Not quite yet. Read each line below.');
    out.appendChild(head);
    const ul = el('ul', 'tt-checks');
    results.forEach(function (r) {
      const li = el('li', r.ok ? 'tt-pass' : 'tt-fail');
      li.appendChild(el('span', 'tt-mark', r.ok ? 'Pass' : 'Fix'));
      li.appendChild(el('strong', null, ' ' + r.name + '. '));
      li.appendChild(document.createTextNode(r.message || ''));
      if (r.detail) {
        li.appendChild(el('code', 'tt-detail', r.detail));
        const E = root.TechTopiaErrors;
        const text = E && E.describe ? E.describe(r.detail) : '';
        if (text) li.appendChild(el('pre', 'tt-explain', text));
      }
      ul.appendChild(li);
    });
    out.appendChild(ul);
  }

  // Hint ladder: nudge, concept, near-solution. One more hint per press.
  function hintsBlock(step) {
    const sec = block('Need a hint?');
    const list = el('ol', 'tt-hints');
    const labels = ['Nudge', 'Concept', 'Nearly the answer'];
    let shown = 0;
    const msg = el('span', 'tt-note'); msg.setAttribute('role', 'status');
    const btn = button('Show a hint', 'tt-btn small', function () {
      if (shown >= step.hints.length) return;
      const li = el('li');
      li.appendChild(el('strong', null, (labels[shown] || 'Hint') + ': '));
      li.appendChild(html('span', null, step.hints[shown]));
      list.appendChild(li);
      shown += 1;
      if (shown >= step.hints.length) { btn.disabled = true; msg.textContent = 'That was the last hint.'; }
      else btn.textContent = 'Show another hint';
    });
    sec.appendChild(list);
    const row = el('div', 'tt-actions-row'); row.appendChild(btn); row.appendChild(msg);
    sec.appendChild(row);
    return sec;
  }

  function mistakesBlock(step) {
    const det = el('details', 'tt-block tt-mistakes');
    det.appendChild(el('summary', null, 'Common mistakes'));
    const ul = el('ul', 'tt-list');
    step.mistakes.forEach(function (m) { ul.appendChild(html('li', null, m)); });
    det.appendChild(ul);
    return det;
  }

  // Reflect: one sentence, saved under the group's name.
  function reflectBlock(lesson, step, ctx) {
    const sec = block('Reflect');
    const rf = step.reflect;
    sec.appendChild(html('p', null, 'Finish this sentence in your own words: <strong>' + rf.prompt + '</strong>'));
    const id = nextId('tt-reflect-');
    const lab = el('label', 'tt-label', 'My sentence'); lab.setAttribute('for', id);
    const ta = el('textarea', 'tt-paste'); ta.id = id; ta.rows = 2; ta.maxLength = 300;
    ta.placeholder = rf.placeholder || '';
    const store = ctx.store;
    const group = ctx.getGroup ? ctx.getGroup() : null;
    if (store && group) ta.value = store.getReflection(group, ctx.lessonKey, lesson.id);
    const msg = el('span', 'tt-note'); msg.setAttribute('role', 'status');
    const save = button('Save my sentence', 'tt-btn small primary', function () {
      const g = ctx.getGroup ? ctx.getGroup() : null;
      if (!store || !g) { msg.textContent = 'Pick your group first, then save.'; return; }
      if (!reflectionLooksDone(ta.value)) {
        msg.textContent = 'Fill in both blanks to make a whole sentence.';
        return;
      }
      store.setReflection(g, ctx.lessonKey, lesson.id, ta.value.trim());
      msg.textContent = 'Saved for ' + (root.TechTopiaProgress ? root.TechTopiaProgress.groupLabel(g) : g) + '.';
    });
    const row = el('div', 'tt-actions-row'); row.appendChild(save); row.appendChild(msg);
    sec.appendChild(lab); sec.appendChild(ta); sec.appendChild(row);
    return sec;
  }

  /* ------------------------------------------------------------------
     render: build the whole workbench for one lesson step into `host`
     ------------------------------------------------------------------ */
  function render(host, lesson, ctx) {
    host.textContent = '';
    const step = lesson && lesson.step;
    if (!step) { host.style.display = 'none'; return; }
    host.style.display = '';
    ctx = ctx || {};

    const h = el('h3', null, 'Step workbench');
    host.appendChild(h);
    host.appendChild(fileCard(lesson, step, ctx));
    if (step.predict) host.appendChild(predictBlock(step, ctx));
    if (step.blanks && step.blanks.starter) host.appendChild(blanksBlock(lesson, step));
    if (step.check && root.TechTopiaChecks) host.appendChild(checkBlock(lesson, step, ctx));
    if (step.hints && step.hints.length) host.appendChild(hintsBlock(step));
    if (step.mistakes && step.mistakes.length) host.appendChild(mistakesBlock(step));
    if (step.reflect) host.appendChild(reflectBlock(lesson, step, ctx));
  }

  const api = {
    render: render,
    versionOf: versionOf,
    countBlanks: countBlanks,
    reflectionLooksDone: reflectionLooksDone
  };
  root.TechTopiaSteps = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
