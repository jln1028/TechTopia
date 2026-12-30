/* TechTopia progress (WP 2.3)
   Saves PROGRESS ONLY (step ticks, reflections, checklists, the cheat-sheet) in localStorage.
   Student code lives in Mu files on the pi-top, never here.
   Progress belongs to a GROUP (team1 to team4), not to a person.

   Plain script: load it with <script src="assets/progress.js">. No modules, no fetch(),
   so it works from https:// and from file://.

   Keys (one JSON value each):
     techtopia:v1:group              the group chosen in this browser, e.g. "team2"
     techtopia:v1:<group>:<name>     e.g. techtopia:v1:team2:lesson4, techtopia:v1:team2:cheatsheet
*/
(function (root) {
  'use strict';

  var PREFIX = 'techtopia:v1:';
  var GROUPS = ['team1', 'team2', 'team3', 'team4'];
  var NAME_RE = /^[a-z0-9_-]{1,40}$/;
  var MAX_IMPORT_CHARS = 1000000;

  function groupLabel(g) { return 'Team ' + g.slice(4); }
  function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

  /* ------------------------------------------------------------------
     Storage logic (no DOM, so it can be tested outside a browser)
     ------------------------------------------------------------------ */
  function createStore(storage) {
    function groupKey() { return PREFIX + 'group'; }
    function key(group, name) { return PREFIX + group + ':' + name; }
    function checkGroup(g) {
      if (GROUPS.indexOf(g) < 0) throw new Error('Unknown group: ' + g);
    }
    function checkName(n) {
      if (!NAME_RE.test(n)) throw new Error('Bad name: ' + n);
    }

    function getGroup() {
      var g = storage.getItem(groupKey());
      return GROUPS.indexOf(g) >= 0 ? g : null;
    }
    function setGroup(g) {
      checkGroup(g);
      storage.setItem(groupKey(), g);
    }

    function load(group, name) {
      checkGroup(group); checkName(name);
      var raw = storage.getItem(key(group, name));
      if (raw === null) return null;
      try {
        var v = JSON.parse(raw);
        return isPlainObject(v) ? v : null;
      } catch (e) { return null; }
    }
    function save(group, name, data) {
      checkGroup(group); checkName(name);
      var copy = {};
      Object.keys(data).forEach(function (k) { copy[k] = data[k]; });
      copy.saved = new Date().toISOString();
      storage.setItem(key(group, name), JSON.stringify(copy));
      return copy;
    }

    function names(group) {
      checkGroup(group);
      var p = PREFIX + group + ':', out = [];
      for (var i = 0; i < storage.length; i++) {
        var k = storage.key(i);
        if (k && k.indexOf(p) === 0) out.push(k.slice(p.length));
      }
      return out.sort();
    }
    function clearGroup(group) {
      names(group).forEach(function (n) { storage.removeItem(key(group, n)); });
    }

    function lessonBlob(group, lesson) {
      var b = load(group, lesson) || {};
      if (!isPlainObject(b.steps)) b.steps = {};
      if (!isPlainObject(b.reflections)) b.reflections = {};
      b.v = 1;
      return b;
    }
    function isStepDone(group, lesson, stepId) {
      var s = lessonBlob(group, lesson).steps[stepId];
      return !!(s && s.done);
    }
    function setStepDone(group, lesson, stepId, done) {
      var b = lessonBlob(group, lesson);
      if (done) b.steps[stepId] = { done: true, at: new Date().toISOString() };
      else delete b.steps[stepId];
      return save(group, lesson, b);
    }
    function getReflection(group, lesson, stepId) {
      var r = lessonBlob(group, lesson).reflections[stepId];
      return typeof r === 'string' ? r : '';
    }
    function setReflection(group, lesson, stepId, text) {
      var b = lessonBlob(group, lesson);
      b.reflections[stepId] = String(text);
      return save(group, lesson, b);
    }
    function summary(group, lesson, stepIds) {
      var b = load(group, lesson);
      var done = 0;
      if (b && isPlainObject(b.steps)) {
        stepIds.forEach(function (id) { if (b.steps[id] && b.steps[id].done) done++; });
      }
      return { done: done, total: stepIds.length, saved: b && b.saved ? b.saved : null };
    }

    function exportGroup(group, version) {
      var data = {};
      names(group).forEach(function (n) { data[n] = load(group, n); });
      return {
        app: 'techtopia-progress', format: 1, group: group,
        version: version || '', exported: new Date().toISOString(), data: data
      };
    }
    function parseImport(text) {
      var bad = { error: "That doesn't look like a TechTopia progress file." };
      if (typeof text !== 'string' || !text.trim()) return { error: 'Nothing to load yet.' };
      if (text.length > MAX_IMPORT_CHARS) return { error: 'That file is too big to be a progress file.' };
      var obj;
      try { obj = JSON.parse(text); } catch (e) { return bad; }
      if (!isPlainObject(obj) || obj.app !== 'techtopia-progress' || obj.format !== 1) return bad;
      if (GROUPS.indexOf(obj.group) < 0 || !isPlainObject(obj.data)) return bad;
      var list = Object.keys(obj.data);
      for (var i = 0; i < list.length; i++) {
        if (!NAME_RE.test(list[i]) || !isPlainObject(obj.data[list[i]])) return bad;
      }
      return { group: obj.group, names: list.sort(), entries: obj.data, exported: obj.exported || null };
    }
    /* Replaces EVERYTHING saved for the file's group. The caller must ask first. */
    function applyImport(parsed) {
      clearGroup(parsed.group);
      parsed.names.forEach(function (n) {
        storage.setItem(key(parsed.group, n), JSON.stringify(parsed.entries[n]));
      });
      setGroup(parsed.group);
    }

    return {
      getGroup: getGroup, setGroup: setGroup, load: load, save: save, names: names,
      clearGroup: clearGroup, isStepDone: isStepDone, setStepDone: setStepDone,
      getReflection: getReflection, setReflection: setReflection, summary: summary,
      exportGroup: exportGroup, parseImport: parseImport, applyImport: applyImport
    };
  }

  /* A real localStorage if it works, otherwise memory only (the page then warns the group). */
  function pickStorage() {
    try {
      var s = root.localStorage;
      var probe = PREFIX + 'probe';
      s.setItem(probe, '1'); s.removeItem(probe);
      return { storage: s, persistent: true };
    } catch (e) {
      var m = {};
      return {
        persistent: false,
        storage: {
          get length() { return Object.keys(m).length; },
          key: function (i) { return Object.keys(m)[i] || null; },
          getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
          setItem: function (k, v) { m[k] = String(v); },
          removeItem: function (k) { delete m[k]; }
        }
      };
    }
  }

  var api = { createStore: createStore, GROUPS: GROUPS, groupLabel: groupLabel, PREFIX: PREFIX };

  /* ------------------------------------------------------------------
     Page UI (only in a browser)
     ------------------------------------------------------------------ */
  if (root.document) {
    var doc = root.document;
    var picked = pickStorage();
    var store = createStore(picked.storage);
    var ctx = null;          // set by init()
    var modalCount = 0;

    var el = function (tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };
    var niceDate = function (iso) {
      if (!iso) return '';
      var d = new Date(iso);
      return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    };

    /* One small dialog used for every question.
       opts: { title, body (string or Node), buttons: [{label, value, primary, action}], cancelValue }
       A button's action() may return false to keep the dialog open. Escape picks cancelValue, if set. */
    var modal = function (opts) {
      return new Promise(function (resolve) {
        var prev = doc.activeElement;
        var back = el('div', 'tt-backdrop');
        var box = el('div', 'tt-modal');
        var title = el('h2', 'tt-title', opts.title);
        title.id = 'tt-title-' + (++modalCount);
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-labelledby', title.id);
        box.appendChild(title);
        var body = el('div', 'tt-body');
        if (typeof opts.body === 'string') body.textContent = opts.body;
        else if (opts.body) body.appendChild(opts.body);
        box.appendChild(body);
        var row = el('div', 'tt-actions');
        var buttons = opts.buttons.map(function (b) {
          var btn = el('button', 'tt-btn' + (b.primary ? ' primary' : ''), b.label);
          btn.type = 'button';
          btn.addEventListener('click', function () {
            if (b.action && b.action() === false) return;
            close(b.value);
          });
          row.appendChild(btn);
          return btn;
        });
        box.appendChild(row);
        back.appendChild(box);
        doc.body.appendChild(back);

        function onKey(e) {
          if (e.key === 'Escape' && opts.cancelValue !== undefined) {
            e.preventDefault(); close(opts.cancelValue);
          } else if (e.key === 'Tab') {
            var f = box.querySelectorAll('button, input, textarea');
            if (!f.length) return;
            var first = f[0], last = f[f.length - 1];
            if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
          }
        }
        function close(v) {
          doc.removeEventListener('keydown', onKey, true);
          back.remove();
          if (prev && prev.focus) prev.focus();
          resolve(v);
        }
        doc.addEventListener('keydown', onKey, true);
        var firstField = box.querySelector('input, textarea');
        (firstField || buttons[0]).focus();
      });
    };

    var pickGroup = function (canCancel) {
      var buttons = GROUPS.map(function (g) { return { label: groupLabel(g), value: g, primary: true }; });
      if (canCancel) buttons.push({ label: 'Cancel', value: null });
      return modal({
        title: 'Which group are you?',
        body: 'Pick your group. Your progress is saved on this pi-top under your group name, so everyone in the group shares it.',
        buttons: buttons,
        cancelValue: canCancel ? null : undefined
      });
    };

    /* After a group is chosen: if it already has saved progress, ask before going on. */
    var chooseGroup = function (canCancel) {
      return pickGroup(canCancel).then(function (g) {
        if (g === null) return false;
        if (!store.names(g).length) { store.setGroup(g); return true; }
        var s = store.summary(g, ctx.lesson, ctx.steps);
        var when = niceDate(s.saved);
        var text = s.saved
          ? groupLabel(g) + ' has saved progress on this pi-top: ' + s.done + ' of ' + s.total +
            ' steps done in this lesson' + (when ? ', last saved ' + when : '') + '.'
          : groupLabel(g) + ' has saved progress on this pi-top (in other lessons).';
        return modal({
          title: groupLabel(g) + ' has saved progress',
          body: text,
          buttons: [
            { label: 'Continue', value: 'continue', primary: true },
            { label: 'Start over', value: 'reset' },
            { label: 'Pick another group', value: 'back' }
          ]
        }).then(function (choice) {
          if (choice === 'continue') { store.setGroup(g); return true; }
          if (choice === 'back') return chooseGroup(canCancel);
          return modal({
            title: 'Delete ' + groupLabel(g) + "'s progress?",
            body: 'This removes everything saved for ' + groupLabel(g) + ' on this pi-top. It cannot be undone. ' +
                  'Use "Save progress" first if you want a copy.',
            buttons: [
              { label: 'Keep my progress', value: 'keep', primary: true },
              { label: 'Delete and start over', value: 'delete' }
            ],
            cancelValue: 'keep'
          }).then(function (c) {
            if (c !== 'delete') return chooseGroup(canCancel);
            store.clearGroup(g); store.setGroup(g);
            return true;
          });
        });
      });
    };

    var changed = function () { if (ctx && ctx.onChange) ctx.onChange(); renderChip(); };

    var downloadProgress = function () {
      var g = store.getGroup();
      if (!g) return;
      var text = JSON.stringify(store.exportGroup(g, ctx.version), null, 2);
      var name = 'techtopia-' + g + '-progress.json';
      var url = root.URL.createObjectURL(new root.Blob([text], { type: 'application/json' }));
      var a = el('a'); a.href = url; a.download = name;
      doc.body.appendChild(a); a.click(); a.remove();
      root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 1000);
      setNote('Saved ' + name + ' (look in your Downloads folder).');
    };

    var loadProgress = function () {
      var wrap = el('div');
      var fileLabel = el('label', 'tt-label', 'Choose a progress file');
      fileLabel.setAttribute('for', 'tt-file');
      var file = el('input'); file.type = 'file'; file.id = 'tt-file'; file.accept = '.json,application/json';
      var areaLabel = el('label', 'tt-label', '...or paste what is inside it');
      areaLabel.setAttribute('for', 'tt-paste');
      var area = el('textarea', 'tt-paste'); area.id = 'tt-paste'; area.rows = 5; area.spellcheck = false;
      var err = el('p', 'tt-error'); err.setAttribute('role', 'alert');
      file.addEventListener('change', function () {
        var f = file.files && file.files[0];
        if (!f) return;
        var r = new root.FileReader();
        r.onload = function () { area.value = String(r.result); err.textContent = ''; };
        r.onerror = function () { err.textContent = 'Could not read that file.'; };
        r.readAsText(f);
      });
      [fileLabel, file, areaLabel, area, err].forEach(function (n) { wrap.appendChild(n); });
      var parsed = null;
      return modal({
        title: 'Load progress',
        body: wrap,
        buttons: [
          { label: 'Cancel', value: 'cancel' },
          { label: 'Load', value: 'load', primary: true, action: function () {
            parsed = store.parseImport(area.value);
            if (parsed.error) { err.textContent = parsed.error; return false; }
          } }
        ],
        cancelValue: 'cancel'
      }).then(function (v) {
        if (v !== 'load') return;
        var current = store.getGroup();
        var lines = 'This replaces everything saved for ' + groupLabel(parsed.group) + ' on this pi-top' +
          (parsed.names.length ? ' (' + parsed.names.join(', ') + ')' : '') + '.';
        if (parsed.group !== current) lines += ' This file is for ' + groupLabel(parsed.group) + ', so this page will switch to that group.';
        return modal({
          title: 'Replace saved progress?',
          body: lines,
          buttons: [
            { label: 'Cancel', value: 'cancel', primary: true },
            { label: 'Replace', value: 'replace' }
          ],
          cancelValue: 'cancel'
        }).then(function (c) {
          if (c !== 'replace') return;
          store.applyImport(parsed);
          setNote('Loaded progress for ' + groupLabel(parsed.group) + '.');
          changed();
        });
      });
    };

    var setNote = function (text) { if (ctx && ctx.noteEl) ctx.noteEl.textContent = text; };

    var renderChip = function () {
      if (!ctx || !ctx.chip) return;
      var g = store.getGroup();
      ctx.chip.textContent = '';
      ctx.chip.className = 'tt-chip';
      var lab = el('span', 'tt-chip-label');
      lab.appendChild(doc.createTextNode('Group: '));
      lab.appendChild(el('strong', null, g ? groupLabel(g) : 'not chosen'));
      ctx.chip.appendChild(lab);
      var add = function (label, fn) {
        var b = el('button', 'tt-btn small', label); b.type = 'button';
        b.addEventListener('click', fn); ctx.chip.appendChild(b);
      };
      add('Change group', function () { chooseGroup(true).then(function (ok) { if (ok) changed(); }); });
      add('Save progress', downloadProgress);
      add('Load progress', loadProgress);
      ctx.noteEl = el('span', 'tt-note'); ctx.noteEl.setAttribute('role', 'status');
      ctx.chip.appendChild(ctx.noteEl);
      if (!picked.persistent) {
        ctx.chip.appendChild(el('span', 'tt-warn',
          "This browser can't remember progress. Use Save progress to keep a file."));
      }
    };

    /* "OK, I have used Mu: open the last file, add this step, save as the next version." */
    var previousVersion = function (file) {
      var m = /^(.*_v)(\d+)(\.py)$/.exec(file);
      if (!m || parseInt(m[2], 10) <= 1) return null;
      var n = String(parseInt(m[2], 10) - 1);
      while (n.length < m[2].length) n = '0' + n;
      return m[1] + n + m[3];
    };

    var renderStepCard = function (host, stepId, opts) {
      host.textContent = '';
      var g = store.getGroup();
      if (!ctx || ctx.steps.indexOf(stepId) < 0) { host.style.display = 'none'; return; }
      host.style.display = '';
      host.appendChild(el('h3', null, 'Finish this step'));
      var file = opts && opts.mufile;
      if (file) {
        var folder = '~/TechTopia/' + (g || '<your-team>') + '/';
        var prev = previousVersion(file);
        var p = el('p');
        if (prev) {
          p.appendChild(doc.createTextNode('Open '));
          p.appendChild(el('code', null, prev));
          p.appendChild(doc.createTextNode(' in Mu, add the code for this step, then save it as a new file called '));
        } else {
          p.appendChild(doc.createTextNode('In Mu, save your file as '));
        }
        p.appendChild(el('code', null, file));
        p.appendChild(doc.createTextNode(' in the folder '));
        p.appendChild(el('code', null, folder));
        p.appendChild(doc.createTextNode('. Keep the old version; do not save over it.'));
        host.appendChild(p);
      }
      var row = el('div', 'tt-check');
      var box = el('input'); box.type = 'checkbox'; box.id = 'tt-step-done';
      box.disabled = !g;
      box.checked = !!g && store.isStepDone(g, ctx.lesson, stepId);
      var lab = el('label', null, file ? "I've added this step and saved my file" : "I've finished this step");
      lab.setAttribute('for', 'tt-step-done');
      var status = el('span', 'tt-note'); status.setAttribute('role', 'status');
      box.addEventListener('change', function () {
        var group = store.getGroup();
        if (!group) return;
        store.setStepDone(group, ctx.lesson, stepId, box.checked);
        status.textContent = box.checked ? 'Saved for ' + groupLabel(group) + '.' : 'Tick removed.';
        if (ctx.onStepChange) ctx.onStepChange();
      });
      row.appendChild(box); row.appendChild(lab); row.appendChild(status);
      host.appendChild(row);
    };

    /* opts: { lesson: 'lesson4', steps: [ids of steps that can be ticked], version, chip: element,
               onChange: fn (group changed or progress loaded), onStepChange: fn (one step ticked) } */
    api.init = function (opts) {
      ctx = { lesson: opts.lesson, steps: opts.steps, version: opts.version || '', chip: opts.chip,
              onChange: opts.onChange, onStepChange: opts.onStepChange };
      renderChip();
      if (store.getGroup()) { changed(); return Promise.resolve(); }
      return chooseGroup(false).then(changed);
    };
    api.isDone = function (stepId) {
      var g = store.getGroup();
      return !!g && !!ctx && store.isStepDone(g, ctx.lesson, stepId);
    };
    api.renderStepCard = renderStepCard;
    api.store = store;
  }

  root.TechTopiaProgress = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
