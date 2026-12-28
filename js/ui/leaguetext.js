/*
 * League Editor text swaps — the league name ("NCAA"), division names and
 * award names a dynasty's league renames, applied to everything on screen.
 *
 * These names are written all through the game's text (news already logged,
 * meet names, story events, tips), so instead of threading a label through
 * every string, the rendered page is rewritten: a MutationObserver swaps the
 * default wording in each new text node. That also renames past news and
 * history, which store plain text. Team and conference names are NOT handled
 * here — those are real data (school.name / school.conference), changed by
 * the LeagueEdits engine.
 *
 * Each swap is idempotent: text that already reads the new name (say a
 * division renamed "Division I-A", which contains "Division I") is left
 * alone, so a node processed twice never doubles up. The League Editor marks
 * its own screen with data-league-raw so its fields show the defaults.
 */
(function () {
  const UI = window.XCD.ui;
  const D = window.XCD.data;

  let rules = [];
  let observer = null;

  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function buildRules() {
    const L = D.LEAGUE_LABELS || {};
    const out = [];
    const add = (pattern, to) => { if (to) out.push({ re: new RegExp(pattern, 'g'), to }); };
    if (L.leagueName && L.leagueName !== 'NCAA') add('\\bNCAA\\b', L.leagueName);
    const defaults = { DI: 'Division I', DII: 'Division II', DIII: 'Division III' };
    Object.keys(defaults).forEach((k) => {
      const v = L.divisions && L.divisions[k];
      if (v && v !== defaults[k]) add(`\\b${esc(defaults[k])}\\b`, v);
    });
    const A = L.awards || {};
    if (A.runnerOfYear) add('\\bRunner of the Year\\b', A.runnerOfYear);
    if (A.freshmanOfYear) add('\\bFreshman of the Year\\b', A.freshmanOfYear);
    if (A.coachOfYear) add('\\bCoach of the Year\\b', A.coachOfYear);
    if (A.allConference) add('\\bAll-Conference\\b', A.allConference);
    if (A.allAmerican) out.push({ re: /\bAll-America(?:n(s)?)?\b/g, to: A.allAmerican, plural: true });
    return out;
  }

  // String.replace passes (match, ...groups, offset, whole); the offset and
  // whole string sit at the end whether or not the rule has a group.
  function replaceAll(text) {
    let s = text;
    for (const r of rules) {
      r.re.lastIndex = 0;
      if (!r.re.test(s)) continue;
      r.re.lastIndex = 0;
      s = s.replace(r.re, function (...args) {
        const m = args[0];
        const whole = args[args.length - 1];
        const offset = args[args.length - 2];
        const group = args.length > 3 ? args[1] : undefined;
        const to = r.plural && group === 's' ? r.to + 's' : r.to;
        return whole.startsWith(to, offset) ? m : to;
      });
    }
    return s;
  }

  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'CODE']);
  function skipped(node) {
    for (let el = node.nodeType === 1 ? node : node.parentElement; el; el = el.parentElement) {
      if (SKIP.has(el.tagName) || (el.dataset && el.dataset.leagueRaw !== undefined)) return true;
    }
    return false;
  }

  function fixTextNode(t) {
    const v = t.nodeValue;
    if (!v || v.length < 4) return;
    const next = replaceAll(v);
    if (next !== v) t.nodeValue = next;
  }
  function fixTitle(el) {
    const v = el.getAttribute('title');
    if (!v) return;
    const next = replaceAll(v);
    if (next !== v) el.setAttribute('title', next);
  }

  function walk(root) {
    if (!rules.length || !root) return;
    if (root.nodeType === 3) { if (!skipped(root)) fixTextNode(root); return; }
    if (root.nodeType !== 1 || skipped(root)) return;
    if (root.hasAttribute && root.hasAttribute('title')) fixTitle(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.nodeType === 1) {
          if (SKIP.has(n.tagName) || (n.dataset && n.dataset.leagueRaw !== undefined)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    root.querySelectorAll && root.querySelectorAll('[title]').forEach((el) => { if (!skipped(el)) fixTitle(el); });
    for (let n = tw.nextNode(); n; n = tw.nextNode()) fixTextNode(n);
  }

  function ensureObserver() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
    observer = new MutationObserver((records) => {
      if (!rules.length) return;
      for (const rec of records) rec.addedNodes.forEach((n) => walk(n));
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Rebuild the swaps from D.LEAGUE_LABELS and run them over the page.
  UI.refreshLeagueText = function () {
    rules = buildRules();
    if (!document.body) return;
    ensureObserver();
    walk(document.body);
  };

  // Exposed for tests and for code that builds strings outside the DOM.
  UI.leagueText = function (s) { return rules.length && typeof s === 'string' ? replaceAll(s) : s; };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => UI.refreshLeagueText());
  else UI.refreshLeagueText();
})();
