
(() => {
  const STATS_KEY = 'jc_stats_v1';
  const SESSION_KEY = 'jc_session_id_v1';

  const SUPABASE_URL = 'https://mgdsdwtqidkfpugjigrg.supabase.co';
  const SUPABASE_KEY = 'ضع_المفتاح_العام_هنا';

  const EVENTS_TABLE = 'jc_events';
  const PRESENCE_TABLE = 'jc_presence';

  const sid =
    sessionStorage.getItem(SESSION_KEY) ||
    crypto.randomUUID();

  sessionStorage.setItem(SESSION_KEY, sid);

  const now = () => new Date().toISOString();

  function readStats() {
    try {
      return JSON.parse(localStorage.getItem(STATS_KEY)) || {
        uniqueVisitors: 0,
        pageViews: 0,
        sections: {},
        lastSeenBySession: {}
      };
    } catch {
      return {
        uniqueVisitors: 0,
        pageViews: 0,
        sections: {},
        lastSeenBySession: {}
      };
    }
  }

  function writeStats(stats) {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  }

  async function send(table, row, upsert = false) {
    if (!SUPABASE_KEY || SUPABASE_KEY === 'ضع_المفتاح_العام_هنا') return;

    try {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/${table}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            Prefer: upsert
              ? 'resolution=merge-duplicates,return=minimal'
              : 'return=minimal'
          },
          body: JSON.stringify(row),
          keepalive: true
        }
      );

      if (!response.ok) {
        console.error('JC Analytics error:', table, response.status);
      }
    } catch (error) {
      console.error('JC Analytics connection error:', error);
    }
  }

  function trackView(section = 'home') {
    const stats = readStats();

    if (!localStorage.getItem('jc_seen_device_v1')) {
      localStorage.setItem('jc_seen_device_v1', '1');
      stats.uniqueVisitors++;
    }

    stats.pageViews++;
    stats.sections[section] = (stats.sections[section] || 0) + 1;
    stats.lastSeenBySession[sid] = Date.now();

    writeStats(stats);

    send(EVENTS_TABLE, {
      session_id: sid,
      section,
      path: location.pathname,
      created_at: now()
    });

    heartbeat(section);
  }

  function heartbeat(section = 'active') {
    const stats = readStats();
    const time = Date.now();

    stats.lastSeenBySession[sid] = time;

    for (const [key, lastSeen] of Object.entries(stats.lastSeenBySession)) {
      if (lastSeen < time - 45000) {
        delete stats.lastSeenBySession[key];
      }
    }

    writeStats(stats);

    send(PRESENCE_TABLE, {
      session_id: sid,
      section,
      last_seen: now()
    }, true);
  }

  function getSnapshot() {
    const stats = readStats();
    const cutoff = Date.now() - 45000;

    const activeNow = Object.values(stats.lastSeenBySession || {})
      .filter(time => time >= cutoff).length;

    const sections = stats.sections || {};
    const entries = Object.entries(sections)
      .sort((a, b) => b[1] - a[1]);

    return {
      uniqueVisitors: stats.uniqueVisitors || 0,
      pageViews: stats.pageViews || 0,
      activeNow,
      topSection: entries[0]?.[0] || 'home',
      sections
    };
  }

  window.JCAnalytics = {
    trackView,
    heartbeat,
    getSnapshot
  };

  const section = location.pathname.includes('watch')
    ? 'watch'
    : 'home';

  trackView(section);

  setInterval(() => heartbeat(), 20000);
  window.addEventListener('pagehide', () => heartbeat());
})();
