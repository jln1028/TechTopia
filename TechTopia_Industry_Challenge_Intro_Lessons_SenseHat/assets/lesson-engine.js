/* TechTopia lesson engine (WP 2.1)
   The behaviour that Lesson 4 and Lesson 5 share: lesson list, editor, console,
   Run / Stop, and the Pyodide (Python in the browser) start-up.

   Plain script: load it with <script src="assets/lesson-engine.js">.
   No modules, no fetch(), so it works from https:// and from file://.

   What a page still owns (it passes these in through start()):
     - the lesson data (LESSONS)
     - the Python shim sources (TURTLE_SRC, SENSE_HAT_SRC, SETUP_SRC)
     - drawing code (turtle canvas, LED grid) and the window.* functions Python calls
     - input() handling (Lesson 4) and the sensor readout (Lesson 5)

   Usage, at the END of the page's own <script>:

     TechTopiaLesson.start({
       lessons:      LESSONS,
       awaitPatterns:[ /\b((?:time\.)?sleep)\(/g, /\b(input)\(/g ],
       shimFiles:    [ { path: '/turtle.py', source: TURTLE_SRC } ],
       setupSrc:     SETUP_SRC,
       consoleCap:   500,
       overlayDetail:'Text shown under "Couldn\'t start the Python engine."',
       overlayDetailColour: '#93a6c2',
       beforeRun:    (pyodide) => { ... },   // reset the drawing area
       onStop:       () => { ... },          // optional extra work on Stop
       bootExtras:   () => { ... },          // optional, runs once at page start
       progress:     { lesson:'lesson4', version:'v2.0', chipId:'progressChip' } // optional
     });

   Global functions this file creates for inline onclick="..." handlers in lesson text:
     selectLesson(i)
*/
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------
     Source transforms (no DOM, so they can be tested outside a browser)
     Student code is plain Python. We change it a little before running it
     so that sleep() and long loops let the page breathe and Stop works.
     ------------------------------------------------------------------ */

  // After every "while ...:" line, add "await __yield__()" as the first line of the loop body.
  // __yield__ lives in the page's SETUP_SRC (it waits a few milliseconds and checks Stop).
  function injectYields(code) {
    return code.replace(/while\s+[^\n:]*:\s*\n([ \t]+)/g, (m, indent) => m + 'await __yield__()\n' + indent);
  }

  // Put "await " in front of every match of pattern, unless the student already wrote it.
  // Works for patterns with or without capture groups.
  function awaitBefore(code, pattern) {
    return code.replace(pattern, function (match) {
      const offset = arguments[arguments.length - 2];
      const str = arguments[arguments.length - 1];
      const before = str.slice(Math.max(0, offset - 6), offset);
      if (/await\s*$/.test(before)) return match;
      return 'await ' + match;
    });
  }

  // Yields in loops, then an await before each pattern. Patterns default to the start() config.
  function transformCode(code, patterns) {
    const list = patterns || (cfg && cfg.awaitPatterns) || [];
    let out = injectYields(code);
    list.forEach((p) => { out = awaitBefore(out, p); });
    return out;
  }

  /* ------------------------------------------------------------------
     State (one lesson page per browser tab)
     ------------------------------------------------------------------ */
  let cfg = null;               // the config object given to start()
  let consoleEl = null;         // the <pre id="consoleOutput"> element
  let pyodide = null;           // set once Python has loaded
  let running = false;          // true while a program is running
  let activeLessonIndex = 0;
  let activeExampleIndex = 0;

  const byId = (id) => document.getElementById(id);

  // The progress ticks are optional. No assets/progress.js on the page means no ticks.
  function progress() {
    return root.TechTopiaProgress || null;
  }

  /* ------------------------------------------------------------------
     Nav + lesson rendering
     ------------------------------------------------------------------ */
  function renderNav() {
    const nav = byId('lessonNav');
    const prog = progress();
    nav.innerHTML = '<div class="navlabel">LESSON STEPS</div>';
    let stepNum = 0;
    cfg.lessons.forEach((lesson, i) => {
      const b = document.createElement('button');
      const isStep = lesson.examples && lesson.examples.length;
      b.className = 'navbtn' + (i === activeLessonIndex ? ' active' : '') +
        (isStep && prog && prog.isDone(lesson.id) ? ' done' : '');
      const label = isStep ? String(++stepNum) : (lesson.id === 'overview' ? '\u2605' : '\u2192');
      b.innerHTML = `<span class="n">${label}</span><span>${lesson.title}</span>`;
      b.addEventListener('click', () => selectLesson(i));
      nav.appendChild(b);
    });
  }

  function selectLesson(i) {
    activeLessonIndex = i;
    activeExampleIndex = 0;
    renderNav();
    renderLesson();
  }

  function renderLesson() {
    const lesson = cfg.lessons[activeLessonIndex];
    byId('lessonIntro').innerHTML = lesson.intro;

    const hasExamples = !!(lesson.examples && lesson.examples.length);
    byId('exampleBarCard').style.display = hasExamples ? '' : 'none';
    byId('editorCardEl').style.display = hasExamples ? '' : 'none';
    byId('consoleWrap').style.display = hasExamples ? '' : 'none';

    if (hasExamples) {
      const sel = byId('exampleSelect');
      sel.innerHTML = '';
      lesson.examples.forEach((ex, i) => {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = ex.name;
        sel.appendChild(opt);
      });
      sel.value = activeExampleIndex;
      sel.onchange = () => { activeExampleIndex = parseInt(sel.value, 10); loadExampleIntoEditor(); };
      loadExampleIntoEditor();
    }

    const hasIdeas = !!(lesson.ideas && lesson.ideas.length);
    byId('ideasBox').style.display = hasIdeas ? '' : 'none';
    if (hasIdeas) {
      // Both pages have exactly one <h3> inside #ideasBox.
      byId('ideasBox').querySelector('h3').innerHTML = '&#9733; ' + (lesson.ideasTitle || 'Try it yourself');
      const ul = byId('ideasList');
      ul.innerHTML = '';
      lesson.ideas.forEach((txt) => {
        const li = document.createElement('li');
        li.innerHTML = txt;
        ul.appendChild(li);
      });
    }

    renderStepCard();
    renderWorkbench();
  }

  // The step workbench (predict, blanks, check, hints, reflect). Optional: needs
  // assets/step-components.js, a #stepWorkbench element and a `step` on the lesson entry.
  function renderWorkbench() {
    const host = byId('stepWorkbench');
    if (!host) return;
    const lesson = cfg.lessons[activeLessonIndex];
    if (!root.TechTopiaSteps) { host.style.display = 'none'; return; }
    const prog = progress();
    root.TechTopiaSteps.render(host, lesson, {
      getPyodide: () => pyodide,
      selectExample: selectExampleByName,
      store: prog ? prog.store : null,
      lessonKey: cfg.progress ? cfg.progress.lesson : null,
      getGroup: () => (prog ? prog.store.getGroup() : null)
    });
  }

  function selectExampleByName(name) {
    const lesson = cfg.lessons[activeLessonIndex];
    const i = lesson.examples.findIndex((ex) => ex.name === name);
    if (i < 0) return;
    activeExampleIndex = i;
    byId('exampleSelect').value = i;
    loadExampleIntoEditor();
  }

  // The "Finish this step" card. Only when progress.js is loaded and the page has #stepCard.
  function renderStepCard() {
    const prog = progress();
    const host = byId('stepCard');
    if (!prog || !host) return;
    const lesson = cfg.lessons[activeLessonIndex];
    prog.renderStepCard(host, lesson.id, { mufile: lesson.mufile });
  }

  function loadExampleIntoEditor() {
    const lesson = cfg.lessons[activeLessonIndex];
    const ex = lesson.examples[activeExampleIndex];
    byId('codeEditor').value = ex.code;
    byId('fileName').textContent = lesson.id + '_' + (activeExampleIndex + 1) + '.py';
  }

  /* ------------------------------------------------------------------
     Console + status line
     ------------------------------------------------------------------ */
  function logToConsole(text, cls) {
    // Remove the grey "output will appear here" hint on the first message.
    if (consoleEl.querySelector('.sys') && consoleEl.children.length === 1 &&
        consoleEl.textContent.includes('will appear here')) {
      consoleEl.innerHTML = '';
    }
    const span = document.createElement('span');
    if (cls) span.className = cls;
    span.textContent = text + '\n';
    consoleEl.appendChild(span);
    consoleEl.scrollTop = consoleEl.scrollHeight;
    // Keep the console from growing without limit.
    const cap = cfg.consoleCap || 500;
    while (consoleEl.childNodes.length > cap) consoleEl.removeChild(consoleEl.firstChild);
  }

  function setStatus(text, cls) {
    const el = byId('status');
    el.textContent = text;
    el.className = cls || '';
  }

  /* ------------------------------------------------------------------
     Pyodide start-up, Run and Stop
     ------------------------------------------------------------------ */
  async function initPyodide() {
    try {
      pyodide = await loadPyodide();
      pyodide.setStdout({ batched: (s) => logToConsole(s) });
      pyodide.setStderr({ batched: (s) => logToConsole(s, 'err') });
      // Write the page's fake modules (turtle.py or sense_hat.py) so "import" finds them.
      (cfg.shimFiles || []).forEach((f) => pyodide.FS.writeFile(f.path, f.source));
      pyodide.runPython("import sys\nif '/' not in sys.path: sys.path.insert(0, '/')\n");
      await pyodide.runPythonAsync(cfg.setupSrc);
      byId('loadOverlay').classList.add('hidden');
      byId('runBtn').disabled = false;
      setStatus('ready', 'ok');
    } catch (err) {
      byId('loadOverlay').innerHTML =
        '<div style="color:#ff6b6b; font-family:IBM Plex Mono, monospace; max-width:420px; text-align:center;">' +
        'Couldn\'t start the Python engine.<br><br>' +
        '<small style="color:' + (cfg.overlayDetailColour || '#93a6c2') + ';">' + (cfg.overlayDetail || '') + '</small></div>';
      console.error(err);
    }
  }

  async function runCode() {
    if (!pyodide || running) return;
    running = true;
    root.stopRequested = false;
    byId('runBtn').disabled = true;
    byId('stopBtn').disabled = false;
    setStatus('running\u2026', 'busy');
    consoleEl.innerHTML = '';
    // The page clears its own drawing area here (turtle canvas or LED grid).
    if (cfg.beforeRun) cfg.beforeRun(pyodide);

    const raw = byId('codeEditor').value;
    const code = transformCode(raw);

    try {
      const ns = pyodide.globals.get('dict')();
      ns.set('__name__', '__main__');
      try {
        await pyodide.runPythonAsync(code, { globals: ns });
        setStatus('finished', 'ok');
        logToConsole('\u2713 Program finished.', 'ok');
      } finally {
        ns.destroy();
      }
    } catch (err) {
      const msg = (err && err.message) ? err.message : String(err);
      if (msg.includes('KeyboardInterrupt')) {
        setStatus('stopped', 'err');
        logToConsole('\u23f9 Stopped.', 'sys');
      } else {
        setStatus('error', 'err');
        logToConsole(msg, 'err');
        // Optional plain-language help (assets/error-helper.js).
        const help = root.TechTopiaErrors ? root.TechTopiaErrors.describe(msg) : '';
        if (help) logToConsole(help, 'errHelp');
      }
    } finally {
      running = false;
      byId('runBtn').disabled = false;
      byId('stopBtn').disabled = true;
    }
  }

  function stopCode() {
    root.stopRequested = true;
    // The page can add work here, for example cancelling a waiting input() box.
    if (cfg.onStop) cfg.onStop();
  }

  /* ------------------------------------------------------------------
     Editor keyboard use (WP 2.4)
     Tab puts 4 spaces in the editor. A keyboard user must be able to leave it, so:
     press Escape, then Tab, to move focus on. Any other key turns the spaces back on.
     ------------------------------------------------------------------ */
  function setupEditorAccessibility() {
    const ta = byId('codeEditor');
    ta.setAttribute('aria-label', 'Python code editor');
    ta.setAttribute('aria-describedby', 'editorHint');

    const hint = document.createElement('p');
    hint.id = 'editorHint';
    hint.className = 'kbdHint';
    hint.innerHTML = 'Keyboard: <kbd>Tab</kbd> adds spaces. To leave the editor, press <kbd>Esc</kbd> then <kbd>Tab</kbd>.';
    ta.insertAdjacentElement('afterend', hint);

    // The console is scrollable, so keyboard users must be able to focus it to scroll it.
    consoleEl.tabIndex = 0;
    consoleEl.setAttribute('role', 'log');
    consoleEl.setAttribute('aria-label', 'Program output');

    let tabMovesFocus = false;
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { tabMovesFocus = true; return; }
      if (e.key === 'Tab') {
        if (tabMovesFocus) { tabMovesFocus = false; return; }   // let the browser move focus
        e.preventDefault();
        const s = ta.selectionStart, end = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '    ' + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = s + 4;
        return;
      }
      if (e.key !== 'Shift') tabMovesFocus = false;
    });
    ta.addEventListener('blur', () => { tabMovesFocus = false; });
  }

  /* ------------------------------------------------------------------
     Start: wire the buttons, draw the first lesson, load Python
     ------------------------------------------------------------------ */
  function start(config) {
    cfg = config;
    consoleEl = byId('consoleOutput');

    byId('resetBtn').addEventListener('click', loadExampleIntoEditor);
    byId('clearConsoleBtn').addEventListener('click', () => { consoleEl.innerHTML = ''; });
    byId('runBtn').addEventListener('click', runCode);
    byId('stopBtn').addEventListener('click', stopCode);

    setupEditorAccessibility();

    renderNav();
    renderLesson();
    if (cfg.bootExtras) cfg.bootExtras();
    initPyodide();

    // Optional progress ticks (needs assets/progress.js and config.progress).
    const prog = progress();
    if (prog && cfg.progress) {
      prog.init({
        lesson: cfg.progress.lesson,
        steps: cfg.lessons.filter((l) => l.examples && l.examples.length).map((l) => l.id),
        version: cfg.progress.version,
        chip: byId(cfg.progress.chipId),
        onChange: () => { renderNav(); renderStepCard(); renderWorkbench(); },
        onStepChange: renderNav
      });
    }
  }

  const api = {
    start: start,
    selectLesson: selectLesson,
    renderNav: renderNav,
    renderLesson: renderLesson,
    renderStepCard: renderStepCard,
    loadExampleIntoEditor: loadExampleIntoEditor,
    logToConsole: logToConsole,
    setStatus: setStatus,
    runCode: runCode,
    stopCode: stopCode,
    injectYields: injectYields,
    awaitBefore: awaitBefore,
    transformCode: transformCode
  };

  root.TechTopiaLesson = api;
  // Lesson text contains onclick="selectLesson(1)" buttons, so this must be a global.
  root.selectLesson = selectLesson;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
