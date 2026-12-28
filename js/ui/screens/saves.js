/*
 * Save / Load screen (in-game): one save per dynasty, export/import JSON,
 * return to main menu.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const SaveManager = () => window.XCD.engine.SaveManager;

  async function render(container) {
    const game = UI.state.game;
    let slots = [];
    try {
      slots = await SaveManager().listSlots();
    } catch (err) {
      UI.toast('Could not read saves: ' + err.message, 'error');
    }

    container.innerHTML = `
      <div class="screen-header">
        ${UI.screenTitle('Save / Load', 'Autosaves every few weeks, each new season, and when you leave')}
        <div class="actions">
          <button class="btn primary" id="btn-save-now">💾 Save Game</button>
          <button class="btn" id="btn-export">📤 Export JSON</button>
          <button class="btn" id="btn-import">📥 Import JSON</button>
          <button class="btn danger" id="btn-quit">Main Menu</button>
          <input type="file" id="import-file" accept=".json,application/json" style="display:none">
        </div>
      </div>

      ${(() => {
        // This dynasty at a glance: where it is, and when it was last saved.
        const mine = game ? slots.find((s) => s.dynastyId === game.dynastyId) : null;
        const when = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        const behind = mine && game && (mine.year !== game.year || mine.week !== game.week);
        const tile = (label, value, sub) => `<div class="stat-tile"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
        return `
        <div class="grid cols-4" style="margin-bottom:16px;">
          ${tile('This Dynasty', `<span class="tile-text">${Utils.escapeHtml((game && game.dynastyName) || (mine && mine.dynastyName) || '—')}</span>`, game ? Utils.escapeHtml((game.getPlayerSchool() || game.focusSchool() || { name: game.isAthlete && game.isAthlete() ? 'Athlete Career' : '' }).name) : 'no dynasty loaded')}
          ${tile('Now', game ? `Wk ${game.week}, ${game.year}` : '—', game ? Utils.escapeHtml(game.seasonPhase || '') : '')}
          ${tile('Last Saved', mine ? `<span class="tile-text">${when(mine.savedAt)}</span>` : 'Never', mine ? `${mine.isAuto ? 'autosave' : 'manual save'} · Wk ${mine.week}, ${mine.year}${behind ? ' · behind the game' : ''}` : 'press Save Game to keep it')}
          ${tile('Dynasties', slots.length, 'saved on this device')}
        </div>`;
      })()}
      ${UI.sectionLabel('Dynasties')}
      <div class="card">
        ${slots.length ? `
          <div class="table-wrap"><table class="data">
            <thead><tr><th class="col-grow">Dynasty</th><th class="hide-mobile">School</th><th class="hide-mobile">Coach</th><th class="num hide-mobile">Team Wins</th><th>Season</th><th class="hide-mobile">Last Saved</th><th class="col-actions"></th></tr></thead>
            <tbody>
              ${slots.map((s) => `
                <tr>
                  <td class="col-grow"><strong>${Utils.escapeHtml(s.dynastyName)}</strong>${(game && s.dynastyId === game.dynastyId) ? ' <span style="color:var(--accent);font-size:11px;">(current)</span>' : ''}<div class="mobile-only cell-sub" style="color:var(--text-dim); font-size:12px; margin-top:2px;">${Utils.escapeHtml(s.schoolName)}</div></td>
                  <td class="hide-mobile">${Utils.escapeHtml(s.schoolName)}</td>
                  <td class="hide-mobile">${Utils.escapeHtml(s.coachName)}</td>
                  <td class="num hide-mobile">${s.teamWins != null ? s.teamWins : '—'}</td>
                  <td>Wk ${s.week}, ${s.year}</td>
                  <td class="hide-mobile">${new Date(s.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}<span style="color:var(--text-faint); font-size:11px;">${s.isAuto ? ' · auto' : ' · manual'}</span></td>
                  <td class="col-actions">
                    <button class="btn small" data-load="${s.dynastyId}">Load</button>
                    <button class="btn small" data-rename="${s.dynastyId}" title="Rename dynasty">Rename</button>
                    <button class="btn small danger" data-del="${s.dynastyId}">Delete</button>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table></div>`
        : '<div class="note-card">No dynasties saved yet. Your game saves itself every week.</div>'}
        <div class="foot-note">Each dynasty has one save. It updates automatically every week and whenever you press Save Game, whichever happened last. Export JSON makes a file you can keep or move to another device.</div>
      </div>`;

    container.querySelector('#btn-save-now').addEventListener('click', async () => {
      try {
        await SaveManager().manualSave(game);
        UI.toast('Game saved.', 'success');
        render(container);
      } catch (err) {
        UI.toast('Save failed: ' + err.message, 'error');
      }
    });

    container.querySelector('#btn-export').addEventListener('click', () => {
      SaveManager().exportToFile(game);
      UI.toast('Save file downloading...', 'success');
    });

    const fileInput = container.querySelector('#import-file');
    container.querySelector('#btn-import').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      try {
        UI.state.game = await SaveManager().importFromFile(file);
        UI.state.currentScreen = 'dashboard';
        UI.renderShell();
        UI.toast('Save imported.', 'success');
      } catch (err) {
        UI.toast('Import failed: ' + err.message, 'error');
      }
    });

    container.querySelector('#btn-quit').addEventListener('click', async () => {
      try { await SaveManager().autoSave(game, { force: true }); } catch (err) { /* best-effort */ }
      UI.state.game = null;
      UI.renderShell();
    });

    container.querySelectorAll('[data-load]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const loaded = await SaveManager().load(btn.dataset.load);
          if (!loaded) { UI.toast('That dynasty could not be loaded.', 'error'); return; }
          UI.state.game = loaded;
          UI.state.currentScreen = 'dashboard';
          UI.renderShell();
          UI.toast('Dynasty loaded.', 'success');
        } catch (err) {
          UI.toast('Load failed: ' + err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-rename]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const dynId = btn.dataset.rename;
        const current = slots.find((s) => s.dynastyId === dynId);
        const name = window.prompt('Rename dynasty:', (current && current.dynastyName) || '');
        if (name === null) return; // cancelled
        try {
          const ok = await SaveManager().renameDynasty(dynId, name);
          if (ok && game && dynId === game.dynastyId) {
            game.dynastyName = name.trim() || game.dynastyName;
          }
          UI.toast(ok ? 'Dynasty renamed.' : 'Rename failed.', ok ? 'success' : 'error');
          render(container);
        } catch (err) {
          UI.toast('Rename failed: ' + err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const dynId = btn.dataset.del;
        const current = slots.find((s) => s.dynastyId === dynId);
        const label = (current && current.dynastyName) || 'this dynasty';
        const isCurrent = !!(game && dynId === game.dynastyId);
        if (!window.confirm(isCurrent
          ? `Delete “${label}”? This is the dynasty you're playing — you'll return to the main menu. This cannot be undone.`
          : `Delete “${label}”? This cannot be undone.`)) return;
        try {
          await SaveManager().deleteDynasty(dynId, isCurrent ? game : null);
          UI.toast('Dynasty deleted.');
        } catch (err) {
          UI.toast('Delete failed: ' + err.message, 'error');
        }
        if (isCurrent) {
          // Nothing left to play or save: back to the main menu.
          UI.state.game = null;
          UI.renderShell();
          return;
        }
        render(container);
      });
    });
  }

  UI.screens.saves = { render };
})();
