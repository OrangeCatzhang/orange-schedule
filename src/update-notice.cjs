const fs = require('node:fs');
const path = require('node:path');
const { parseVersion, compareVersions } = require('./update-checker.cjs');

// One local receipt per profile. It is deliberately separate from plans.json
// so restoring a backup from another machine cannot silence this device.
function createUpdateNotice({ dataDir, currentVersion, Notification, icon, t, enabled, open }) {
  const receipt = path.join(dataDir, 'update-notice.json');
  let shown = null;
  let active = null;
  try {
    const saved = JSON.parse(fs.readFileSync(receipt, 'utf8'));
    if (parseVersion(saved?.version)) shown = saved.version;
  } catch { /* First launch or an unreadable local receipt. */ }

  function seen(version) {
    return shown && compareVersions(version, shown) <= 0;
  }

  function remember(version) {
    if (!parseVersion(version) || seen(version)) return;
    shown = version;
    try {
      fs.writeFileSync(receipt + '.tmp', JSON.stringify({ version }) + '\n', 'utf8');
      fs.renameSync(receipt + '.tmp', receipt);
    } catch {
      // A read-only directory must not break reminders or modify user data.
      // In-memory de-duplication still works until exit.
    }
  }

  function clear() {
    const previous = active;
    active = null;
    try { previous?.notice.close(); } catch { /* OS may have removed it already. */ }
  }

  function announce(version) {
    if (!parseVersion(version) || compareVersions(version, currentVersion) <= 0 ||
        seen(version) || (active && compareVersions(version, active.version) <= 0) || !enabled()) return;
    try {
      if (!Notification.isSupported()) return;
      clear();
      const notice = new Notification({
        title: t('橙子日程 {version} 可更新', { version }),
        body: t('点击查看更新说明，选择是否下载。'),
        silent: true,
        icon
      });
      active = { version, notice };
      const current = () => active?.notice === notice;
      notice.once('show', () => { if (current()) remember(version); });
      notice.once('click', () => {
        if (!current() || !enabled()) return;
        remember(version);
        open(version);
      });
      notice.once('failed', () => { if (current()) active = null; });
      // A Windows toast can time out and still be clickable in the notification
      // center. Retain just the latest instance until disabled or superseded.
      notice.once('close', () => { if (current()) remember(version); });
      notice.show();
    } catch {
      active = null;
      // No native notification service. The ordinary banner is still visible.
    }
  }

  function acknowledge(version) {
    remember(version);
    if (active && seen(active.version)) clear();
  }

  return { announce, clear, acknowledge };
}

module.exports = { createUpdateNotice };
