/**
 * app.js — Main application controller for Intentional.
 *
 * Handles:
 *   • SPA routing (view switching)
 *   • All view renders (dashboard, habits, check-ins, journal, progress)
 *   • Modal open/close
 *   • Quick-action shortcuts
 *   • Toast notifications
 */

const App = (() => {
  /* ─── State ──────────────────────────────────────────────────────── */
  let currentView = 'dashboard';
  let currentJournalTab = 'no';
  let selectedFeeling = '';

  /* ─── Init ───────────────────────────────────────────────────────── */
  function init() {
    updateHeaderDate();
    updateGreeting();
    renderDashboard();
    scheduleSyncIfConfigured();
  }

  function updateHeaderDate() {
    const el = document.getElementById('headerDate');
    if (!el) return;
    const now = new Date();
    el.textContent = now.toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric',
    });
  }

  function updateGreeting() {
    const el = document.getElementById('greeting');
    if (!el) return;
    const h = new Date().getHours();
    const msg = h < 12 ? 'Good morning 🌅' : h < 17 ? 'Good afternoon ☀️' : 'Good evening 🌙';
    el.textContent = msg;
  }

  /* ─── Navigation ─────────────────────────────────────────────────── */
  function navigate(viewName, btnEl) {
    // Hide current view
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    // Show target view
    const view = document.getElementById(`view-${viewName}`);
    if (view) view.classList.add('active');

    // Highlight nav button
    if (btnEl) {
      btnEl.classList.add('active');
    } else {
      const navBtn = document.querySelector(`.nav-btn[data-view="${viewName}"]`);
      if (navBtn) navBtn.classList.add('active');
    }

    currentView = viewName;

    // Render the view
    switch (viewName) {
      case 'dashboard': renderDashboard(); break;
      case 'habits':    renderHabits();    break;
      case 'checkins':  renderCheckins();  break;
      case 'journal':   renderJournal();   break;
      case 'progress':  renderProgress();  break;
    }

    // Scroll to top
    document.querySelector('.app-main').scrollTop = 0;
    window.scrollTo(0, 0);
  }

  /* ─── Dashboard Render ────────────────────────────────────────────── */
  function renderDashboard() {
    const todayLog = DB.getTodayHabits();
    const doneCount = HABITS.filter(h => todayLog[h.id]).length;
    const totalCount = HABITS.length;
    const pct = Math.round((doneCount / totalCount) * 100);
    const streak = DB.getOverallStreak();

    // Ring
    const circumference = 314.16;
    const offset = circumference - (pct / 100) * circumference;
    const ring = document.getElementById('ringProgress');
    if (ring) ring.style.strokeDashoffset = offset;

    const percentEl = document.getElementById('ringPercent');
    if (percentEl) percentEl.textContent = `${pct}%`;

    // Stats
    setText('statDone', doneCount);
    setText('statTotal', totalCount);
    setText('statStreak', streak);

    // Habit summary
    const habitsEl = document.getElementById('dashboardHabits');
    if (habitsEl) {
      habitsEl.innerHTML = HABITS.map(h => {
        const done = todayLog[h.id];
        return `
          <div class="dash-habit ${done ? 'done' : ''}" onclick="App.toggleHabitFromDash('${h.id}')">
            <span class="dash-habit-icon">${h.icon}</span>
            <span class="dash-habit-name">${h.name}</span>
            <div class="dash-habit-check">${done ? '✓' : ''}</div>
          </div>
        `;
      }).join('');
    }

    // Recent journal
    const recentEl = document.getElementById('recentJournal');
    if (recentEl) {
      const entries = DB.getJournal().slice(0, 3);
      if (entries.length === 0) {
        recentEl.innerHTML = `
          <div class="empty-state">
            <div class="es-icon">📓</div>
            <div class="es-text">No journal entries yet.<br>Log your first "no" or boundary win!</div>
          </div>`;
      } else {
        recentEl.innerHTML = entries.map(e => {
          const badge = e.type === 'no' ? 'badge-no' : 'badge-ground';
          const label = e.type === 'no' ? 'Said No' : 'Stood Ground';
          return `
            <div class="recent-entry">
              <span class="re-badge ${badge}">${label}</span>
              <div>
                <div class="re-desc">${escHtml(e.desc)}</div>
                <div class="re-date">${formatDate(e.date)}</div>
              </div>
            </div>
          `;
        }).join('');
      }
    }
  }

  function toggleHabitFromDash(habitId) {
    DB.toggleHabit(habitId);
    renderDashboard();
  }

  /* ─── Habits View Render ──────────────────────────────────────────── */
  function renderHabits() {
    const todayLog = DB.getTodayHabits();

    const listEl = document.getElementById('habitsList');
    if (listEl) {
      listEl.innerHTML = HABITS.map(h => {
        const done = todayLog[h.id];
        const streak = DB.getStreak(h.id);
        return `
          <div class="habit-card ${done ? 'done' : ''}" onclick="App.toggleHabit('${h.id}')">
            <span class="habit-icon">${h.icon}</span>
            <div class="habit-body">
              <div class="habit-name">${h.name}</div>
              <div class="habit-desc">${h.desc}</div>
              <div class="habit-meta">
                ${streak > 0 ? `<span class="habit-streak">🔥 ${streak}-day streak</span>` : ''}
              </div>
            </div>
            <div class="habit-toggle">${done ? '✓' : ''}</div>
          </div>
        `;
      }).join('');
    }

    renderWeekGrid();
  }

  function renderWeekGrid() {
    const gridEl = document.getElementById('weekGrid');
    if (!gridEl) return;

    const today = new Date();
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      days.push(d);
    }

    gridEl.innerHTML = HABITS.map(h => {
      const dots = days.map((d, idx) => {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const log = DB.getHabitsForDate(key);
        const done = Boolean(log[h.id]);
        const isToday = idx === days.length - 1;
        const isFuture = d > today;
        const label = d.toLocaleDateString('en-US', { weekday: 'narrow' });
        let cls = 'wg-dot';
        if (done) cls += ' done';
        if (isToday) cls += ' today';
        if (isFuture) cls += ' future';
        return `<div class="${cls}" title="${d.toLocaleDateString()}">${label}</div>`;
      }).join('');
      return `
        <div class="wg-row">
          <span class="wg-label">${h.icon} ${h.name}</span>
          <div class="wg-dots">${dots}</div>
        </div>
      `;
    }).join('');
  }

  function toggleHabit(habitId) {
    DB.toggleHabit(habitId);
    renderHabits();
  }

  /* ─── Check-ins View Render ───────────────────────────────────────── */
  function renderCheckins() {
    const todayCheckins = DB.getTodayCheckins();
    setText('todayCheckinCount', todayCheckins.length);

    const allCheckins = DB.getCheckins();
    const listEl = document.getElementById('checkinsList');
    if (!listEl) return;

    if (allCheckins.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="es-icon">💬</div>
          <div class="es-text">No check-ins logged yet.<br>Start building that habit of connection.</div>
        </div>`;
      return;
    }

    // Group by date
    const groups = {};
    allCheckins.forEach(c => {
      const dateKey = c.date.slice(0, 10);
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(c);
    });

    const methodIcons = {
      text: '📱',
      call: '📞',
      'in-person': '🤝',
      other: '💬',
    };
    const methodLabels = {
      text: 'Sent a text',
      call: 'Called her',
      'in-person': 'In person',
      other: 'Reached out',
    };

    listEl.innerHTML = Object.entries(groups).map(([dateKey, items]) => {
      const label = formatDateLabel(dateKey);
      const itemsHtml = items.map(c => `
        <div class="checkin-item">
          <span class="ci-icon">${methodIcons[c.method] || '💬'}</span>
          <div class="ci-body">
            <div class="ci-time">${formatTime(c.date)}</div>
            <div class="ci-method">${methodLabels[c.method] || 'Reached out'}</div>
            ${c.notes ? `<div class="ci-notes">${escHtml(c.notes)}</div>` : ''}
          </div>
        </div>
      `).join('');
      return `<div class="section-header">${label}</div>${itemsHtml}`;
    }).join('');
  }

  /* ─── Journal View Render ─────────────────────────────────────────── */
  function renderJournal() {
    const entries = DB.getJournal(currentJournalTab);
    const listEl = document.getElementById('journalList');
    if (!listEl) return;

    if (entries.length === 0) {
      const typeLabel = currentJournalTab === 'no' ? '"no"' : '"stood my ground"';
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="es-icon">${currentJournalTab === 'no' ? '🛑' : '💪'}</div>
          <div class="es-text">No ${typeLabel} entries yet.<br>Every boundary you set matters — log it here.</div>
        </div>`;
      return;
    }

    const feelingLabels = {
      proud: 'Proud 💪',
      uncomfortable: 'Uncomfortable 😬',
      relieved: 'Relieved 😮‍💨',
      anxious: 'Anxious 😰',
    };

    listEl.innerHTML = entries.map(e => {
      const badgeCls = e.type === 'no' ? 'badge-no' : 'badge-ground';
      const badgeLabel = e.type === 'no' ? 'Said No' : 'Stood Ground';
      return `
        <div class="journal-entry type-${e.type}">
          <div class="je-header">
            <span class="je-badge ${badgeCls}">${badgeLabel}</span>
            <span class="je-date">${formatDate(e.date)}</span>
          </div>
          <div class="je-desc">${escHtml(e.desc)}</div>
          ${e.feeling ? `<span class="je-feeling">${feelingLabels[e.feeling] || e.feeling}</span>` : ''}
        </div>
      `;
    }).join('');
  }

  function switchJournalTab(tab, btnEl) {
    currentJournalTab = tab;
    document.querySelectorAll('.j-tab').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    renderJournal();
  }

  /* ─── Progress View Render ────────────────────────────────────────── */
  function renderProgress() {
    const el = document.getElementById('progressContent');
    if (!el) return;

    const stats30 = DB.getHabitStats(30);
    const perfectDays = DB.getPerfectDays(30);
    const totalCheckins = DB.getCheckins().length;
    const totalJournal = DB.getJournal().length;
    const totalNo = DB.getJournal('no').length;
    const totalGround = DB.getJournal('ground').length;
    const overallStreak = DB.getOverallStreak();

    const habitBarsHtml = HABITS.map(h => {
      const pct = Math.round((stats30[h.id] / 30) * 100);
      return `
        <div class="pc-habit-row">
          <span class="pc-habit-icon">${h.icon}</span>
          <span class="pc-habit-name">${h.name}</span>
          <div class="pc-bar-wrap">
            <div class="pc-bar-fill" style="width:${pct}%"></div>
          </div>
          <span class="pc-pct">${pct}%</span>
        </div>
      `;
    }).join('');

    el.innerHTML = `
      <div class="progress-card">
        <div class="pc-header">
          <span class="pc-title">Last 30 Days</span>
          <span class="pc-badge badge-blue">${perfectDays} perfect days</span>
        </div>
        <div class="pc-habit-rows">${habitBarsHtml}</div>
      </div>

      <div class="progress-card">
        <div class="pc-header">
          <span class="pc-title">Milestones</span>
        </div>
        <div class="summary-grid">
          <div class="summary-cell">
            <div class="sc-num">${overallStreak}</div>
            <div class="sc-label">Day Streak</div>
          </div>
          <div class="summary-cell">
            <div class="sc-num">${perfectDays}</div>
            <div class="sc-label">Perfect Days</div>
          </div>
          <div class="summary-cell">
            <div class="sc-num">${totalCheckins}</div>
            <div class="sc-label">Wife Check-ins</div>
          </div>
          <div class="summary-cell">
            <div class="sc-num">${totalNo + totalGround}</div>
            <div class="sc-label">Boundary Wins</div>
          </div>
        </div>
      </div>

      <div class="progress-card">
        <div class="pc-header">
          <span class="pc-title">Boundaries Journal</span>
          <span class="pc-badge badge-green">${totalJournal} entries</span>
        </div>
        <div class="summary-grid">
          <div class="summary-cell">
            <div class="sc-num">${totalNo}</div>
            <div class="sc-label">Said No</div>
          </div>
          <div class="summary-cell">
            <div class="sc-num">${totalGround}</div>
            <div class="sc-label">Stood Ground</div>
          </div>
        </div>
      </div>

      <div class="progress-card">
        <div class="pc-header">
          <span class="pc-title">Cloud Sync</span>
          <span class="pc-badge ${SyncAdapter.isConfigured ? 'badge-green' : 'badge-orange'}">
            ${SyncAdapter.isConfigured ? 'Configured' : 'Not configured'}
          </span>
        </div>
        <p style="font-size:.85rem;color:var(--text-muted);margin-bottom:12px;">
          ${SyncAdapter.isConfigured
            ? 'Your data is syncing to the cloud.'
            : 'Connect a REST backend to sync your data across devices.'}
        </p>
        ${!SyncAdapter.isConfigured ? `
          <div class="form-group">
            <label class="form-label">API URL</label>
            <input id="syncUrl" class="form-input" type="url" placeholder="https://your-api.example.com" />
          </div>
          <div class="form-group">
            <label class="form-label">Auth Token (optional)</label>
            <input id="syncToken" class="form-input" type="password" placeholder="Bearer token..." />
          </div>
          <button class="btn-primary" onclick="App.configureSyncFromUI()">Save & Sync</button>
        ` : `
          <button class="btn-primary" onclick="App.triggerSync()">Sync Now</button>
          <button class="btn-secondary" onclick="App.disconnectSync()" style="margin-left:8px;">Disconnect</button>
        `}
      </div>
    `;
  }

  /* ─── Quick Actions ───────────────────────────────────────────────── */
  function quickCheckin() {
    openCheckinModal();
  }

  function quickSaidNo() {
    // Pre-select type and open journal modal
    openJournalModal('no');
  }

  function quickStoodGround() {
    openJournalModal('ground');
  }

  /* ─── Check-in Modal ──────────────────────────────────────────────── */
  function openCheckinModal() {
    const modal = document.getElementById('checkinModal');
    if (!modal) return;
    document.getElementById('checkinNotes').value = '';
    document.getElementById('checkinMethod').value = 'text';
    modal.classList.remove('hidden');
  }

  function saveCheckin() {
    const method = document.getElementById('checkinMethod').value;
    const notes  = document.getElementById('checkinNotes').value.trim();
    DB.addCheckin(method, notes);
    closeModal('checkinModal');
    showToast('Check-in logged! 💬');
    if (currentView === 'dashboard') renderDashboard();
    if (currentView === 'checkins')  renderCheckins();
  }

  /* ─── Journal Modal ───────────────────────────────────────────────── */
  function openJournalModal(preType) {
    const modal = document.getElementById('journalModal');
    if (!modal) return;
    document.getElementById('journalDesc').value = '';
    selectedFeeling = '';
    document.querySelectorAll('.feeling-btn').forEach(b => b.classList.remove('selected'));
    if (preType) document.getElementById('journalType').value = preType;
    modal.classList.remove('hidden');
  }

  function selectFeeling(btnEl) {
    document.querySelectorAll('.feeling-btn').forEach(b => b.classList.remove('selected'));
    btnEl.classList.add('selected');
    selectedFeeling = btnEl.dataset.feeling;
  }

  function saveJournalEntry() {
    const type  = document.getElementById('journalType').value;
    const desc  = document.getElementById('journalDesc').value.trim();
    if (!desc) { showToast('Please describe what happened.'); return; }
    DB.addJournalEntry(type, desc, selectedFeeling);
    closeModal('journalModal');
    const msg = type === 'no' ? 'Said No logged! 🛑 Respect.' : 'Stood your ground! 💪 That takes courage.';
    showToast(msg);
    if (currentView === 'dashboard') renderDashboard();
    if (currentView === 'journal')   renderJournal();
  }

  /* ─── Modal helpers ───────────────────────────────────────────────── */
  function closeModal(id, event) {
    if (event && event.target !== event.currentTarget) return; // only close on overlay click
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  }

  /* ─── Sync ────────────────────────────────────────────────────────── */
  function configureSyncFromUI() {
    const url   = (document.getElementById('syncUrl')   || {}).value || '';
    const token = (document.getElementById('syncToken') || {}).value || '';
    if (!url) { showToast('Please enter an API URL.'); return; }
    SyncAdapter.configure(url, token);
    triggerSync();
  }

  async function triggerSync() {
    showToast('Syncing…');
    const result = await SyncAdapter.sync();
    showToast(result.success ? '✅ Synced!' : `⚠️ ${result.message}`);
    renderProgress();
  }

  function disconnectSync() {
    SyncAdapter.configure('', '');
    showToast('Sync disconnected.');
    renderProgress();
  }

  function scheduleSyncIfConfigured() {
    if (!SyncAdapter.isConfigured) return;
    // Sync on startup, then every 5 minutes
    SyncAdapter.sync().catch(() => {});
    setInterval(() => SyncAdapter.sync().catch(() => {}), 5 * 60 * 1000);
  }

  /* ─── Toast ───────────────────────────────────────────────────────── */
  let _toastTimer;
  function showToast(msg, duration = 2500) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
  }

  /* ─── Utils ───────────────────────────────────────────────────────── */
  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(isoStr) {
    const d = new Date(isoStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatDateLabel(dateKey) {
    const today = new Date();
    const d = new Date(dateKey + 'T00:00:00');
    const diffDays = Math.round((today - d) / 86400000);
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  }

  function formatTime(isoStr) {
    const d = new Date(isoStr);
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  }

  /* ─── Public API ──────────────────────────────────────────────────── */
  return {
    init,
    navigate,
    // Dashboard
    toggleHabitFromDash,
    // Habits
    toggleHabit,
    // Journal
    switchJournalTab,
    openJournalModal,
    saveJournalEntry,
    selectFeeling,
    // Check-ins
    openCheckinModal,
    saveCheckin,
    // Quick actions
    quickCheckin,
    quickSaidNo,
    quickStoodGround,
    // Modals
    closeModal,
    // Sync
    configureSyncFromUI,
    triggerSync,
    disconnectSync,
  };
})();

// Boot when DOM is ready
document.addEventListener('DOMContentLoaded', () => App.init());
