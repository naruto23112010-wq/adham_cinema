(() => {
  const STATS_KEY = 'jc_stats_v1';
  const SESSION_KEY = 'jc_session_id_v1';

  // لو حبيت تربطه بـ Supabase لاحقًا، حط الرابط والمفتاح هنا وسيب الباقي شغال عادي
  const SUPABASE_URL = '';
  const SUPABASE_ANON_KEY = '';
  const PRESENCE_TABLE = 'jc_presence';
  const EVENTS_TABLE = 'jc_events';

  const sid =
    sessionStorage.getItem(SESSION_KEY) ||
    `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  sessionStorage.setItem(SESSION_KEY, sid);

  function readStats() {
    try {
      return (
        JSON.parse(localStorage.getItem(STATS_KEY) || 'null') || {
          uniqueVisitors: 0,
          pageViews: 0,
          sections: { home: 0, movies: 0, series: 0, cartoons: 0, anime: 0, tv: 0, watch: 0 },
          lastSeenBySession: {}
        }
      );
    } catch {
      return { uniqueVisitors: 0, pageViews: 0, sections: {}, lastSeenBySession: {} };
    }
  }

  function writeStats(s) {
    localStorage.setItem(STATS_KEY, JSON.stringify(s));
  }

  async function pushSupabase(table, row, upsert = false) {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          Prefer: upsert ? 'resolution=merge-duplicates' : 'return=minimal'
        },
        body: JSON.stringify(row),
        keepalive: true
      });
    } catch {}
  }

  function trackView(section = 'home') {
    const s = readStats();
    if (!localStorage.getItem('jc_seen_device_v1')) {
      localStorage.setItem('jc_seen_device_v1', '1');
      s.uniqueVisitors = (s.uniqueVisitors || 0) + 1;
    }
    s.pageViews = (s.pageViews || 0) + 1;
    s.sections[section] = (s.sections[section] || 0) + 1;
    s.lastSeenBySession[sid] = Date.now();
    writeStats(s);

    pushSupabase(EVENTS_TABLE, {
      session_id: sid,
      section,
      path: location.pathname,
      created_at: new Date().toISOString()
    });
    pushSupabase(
      PRESENCE_TABLE,
      { session_id: sid, section, last_seen: new Date().toISOString() },
      true
    );
  }

  function heartbeat() {
    const s = readStats();
    const now = Date.now();
    s.lastSeenBySession[sid] = now;
    const cutoff = now - 45000;
    for (const [k, t] of Object.entries(s.lastSeenBySession || {})) {
      if (t < cutoff) delete s.lastSeenBySession[k];
    }
    writeStats(s);

    pushSupabase(
      PRESENCE_TABLE,
      { session_id: sid, section: 'active', last_seen: new Date().toISOString() },
      true
    );
  }

  function getSnapshot() {
    const s = readStats();
    const now = Date.now();
    const cutoff = now - 45000;
    const activeNow = Object.values(s.lastSeenBySession || {}).filter((t) => t >= cutoff).length;
    const entries = Object.entries(s.sections || {}).sort((a, b) => b[1] - a[1]);
    return {
      uniqueVisitors: s.uniqueVisitors || 0,
      pageViews: s.pageViews || 0,
      activeNow: Math.max(activeNow, 1),
      topSection: entries[0]?.[0] || 'home',
      sections: s.sections || {}
    };
  }

  window.JCAnalytics = { trackView, getSnapshot };
  trackView(location.pathname.includes('watch') ? 'watch' : 'home');
  setInterval(heartbeat, 20000);
})();
