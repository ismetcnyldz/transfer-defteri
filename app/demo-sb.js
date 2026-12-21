/* Transfer Defteri — "Demo'yu dene" modu.
   /app/?demo=1 ile açılınca gerçek sunucu yerine tarayıcı içinde çalışan sahte bir veri katmanı kullanılır.
   Hiçbir şey sunucuya gitmez ve kaydedilmez; sayfa yenilenince örnek veriler baştan gelir. */
(function () {
  if (!/[?&]demo=1\b/.test(location.search)) return;
  window.TD_DEMO = true;

  const pad = n => String(n).padStart(2, "0");
  const day = o => { const d = new Date(); d.setDate(d.getDate() + o); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const uid = () => "d" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const now = () => new Date().toISOString();
  const CID = "demo-company";

  const B = (o) => Object.assign({
    id: uid(), company_id: CID, time: null, flight: null, return_date: null, return_time: null, return_flight: null,
    phone: "", email: "", language: "en", adults: 2, children: 0, child_ages: [], infants: 0, baby_seat: false, booster: false, luggage: 2,
    area: "", from_place: "Antalya Havalimanı (AYT)", to_place: "", vehicle: "Mercedes Vito", plate: "07 TD 707",
    receive_amount: 0, receive_cur: "EUR", pay_amount: 0, pay_cur: "EUR", pay_to: null, received: false, paid: false,
    ret_receive_amount: 0, ret_receive_cur: "EUR", ret_received: false, ret_pay_amount: 0, ret_pay_cur: "EUR", ret_paid: false,
    status: "confirmed", reminder_min: 120, note: null, customer_note: null, photos: [], source: "link", passengers: [],
    driver_name: null, driver_phone: null, agent: null, bill_to: "customer", uetds_status: "", uetds_ref: null, uetds_msg: null,
    deleted_at: null, created_at: now(), updated_at: now()
  }, o);

  const T = {
    companies: [{ id: CID, name: "Örnek VIP Transfer", slug: "ornek-vip", plate: "07 TD 707", kind: "firma", whatsapp: "05000000000",
      meeting: {}, plan: "trial", status: "active", trial_ends_at: day(30), paid_until: null, username: "ornek", contact_name: "Demo Kullanıcı",
      owner_email: null, address: "Antalya", website: null }],
    settings: [{ company_id: CID,
      drivers: [{ name: "Mehmet Yılmaz", phone: "05000000001" }, { name: "Ali Kaya", phone: "05000000002" }, { name: "Hasan Demir", phone: "05000000003" }],
      agents: [{ name: "Sunny Tours", phone: "05000000010" }, { name: "Blue Holidays", phone: "05000000011" }],
      prices: [{ area: "Belek", vehicle: "", price: 55, cur: "EUR" }, { area: "Belek", vehicle: "Mercedes Sprinter", price: 80, cur: "EUR" }, { area: "Lara", vehicle: "", price: 45, cur: "EUR" }, { area: "Konyaaltı", vehicle: "", price: 40, cur: "EUR" }, { area: "Kemer", vehicle: "", price: 2200, cur: "TRY" }, { area: "Side", vehicle: "", price: 70, cur: "EUR" }] }],
    places: [], report_days: [], uetds_accounts: [],
    ledger: [
      { id: uid(), company_id: CID, date: day(-1), kind: "expense", category: "Yakıt", amount: 2400, currency: "TRY", note: "Vito depo", created_at: now() },
      { id: uid(), company_id: CID, date: day(-3), kind: "expense", category: "Yıkama", amount: 350, currency: "TRY", note: null, created_at: now() }
    ],
    bookings: [
      B({ date: day(0), time: "09:40", flight: "PC 1520", first_name: "Anna", last_name: "Müller", language: "de", hotel: "Rixos Downtown", area: "Konyaaltı", phone: "+49 151 0000000",
          adults: 2, children: 1, child_ages: [6], booster: true, receive_amount: 45, pay_amount: 15, driver_name: "Mehmet Yılmaz", driver_phone: "05000000001",
          agent: "Sunny Tours", bill_to: "agent", passengers: [{ type: "adult", name: "Anna Müller" }, { type: "adult", name: "Jonas Müller" }, { type: "child", name: "Lea Müller", age: 6 }] }),
      B({ date: day(0), time: "13:15", flight: "TK 2412", first_name: "Olga", last_name: "Ivanova", language: "ru", hotel: "Titanic Mardan Palace", area: "Lara",
          adults: 3, receive_amount: 50, pay_amount: 20, driver_name: "Ali Kaya", driver_phone: "05000000002", return_date: day(7), return_time: "11:00", return_flight: "TK 2413",
          ret_receive_amount: 50, ret_pay_amount: 20, agent: "Sunny Tours", bill_to: "agent" }),
      B({ date: day(0), time: "18:30", flight: "BA 2706", first_name: "James", last_name: "Wilson", hotel: "Regnum Carya", area: "Belek", status: "pending", source: "link",
          adults: 4, luggage: 5, vehicle: "Mercedes Sprinter", receive_amount: 70, customer_note: "Two golf bags." }),
      B({ date: day(1), time: "07:50", flight: "LH 1142", first_name: "Sophie", last_name: "Schmidt", language: "de", hotel: "Akra Hotel", area: "Muratpaşa",
          adults: 2, receive_amount: 40, pay_amount: 15, driver_name: "Hasan Demir", driver_phone: "05000000003" }),
      B({ date: day(1), time: "11:20", flight: "XQ 141", first_name: "Mehmet", last_name: "Arslan", language: "tr", hotel: "Kemer Barut Collection", area: "Kemer",
          adults: 2, infants: 1, baby_seat: true, receive_amount: 2200, receive_cur: "TRY", pay_amount: 900, pay_cur: "TRY", driver_name: "Mehmet Yılmaz", driver_phone: "05000000001" }),
      B({ date: day(1), time: "15:05", flight: "PC 1934", first_name: "Elena", last_name: "Petrova", language: "ru", hotel: "Delphin Imperial", area: "Lara",
          adults: 2, receive_amount: 45, agent: "Blue Holidays", bill_to: "agent", status: "pending" }),
      B({ date: day(2), time: "10:00", flight: "EW 9844", first_name: "Lukas", last_name: "Becker", language: "de", hotel: "Maxx Royal", area: "Belek",
          adults: 2, receive_amount: 55, pay_amount: 20, driver_name: "Ali Kaya", driver_phone: "05000000002", agent: "Blue Holidays", bill_to: "agent" }),
      B({ date: day(-1), time: "08:30", flight: "TK 2410", first_name: "Emma", last_name: "Johnson", hotel: "Rixos Premium", area: "Belek", status: "done",
          receive_amount: 55, received: true, pay_amount: 20, driver_name: "Hasan Demir", driver_phone: "05000000003" }),
      B({ date: day(-2), time: "21:40", flight: "PC 1012", first_name: "Dmitry", last_name: "Sokolov", language: "ru", hotel: "Calista Luxury", area: "Belek", status: "done",
          adults: 3, receive_amount: 60, pay_amount: 25, driver_name: "Mehmet Yılmaz", driver_phone: "05000000001", agent: "Sunny Tours", bill_to: "agent" }),
      B({ date: day(-4), time: "12:10", flight: "SU 2136", first_name: "Irina", last_name: "Volkova", language: "ru", hotel: "Lara Barut", area: "Lara", status: "done",
          receive_amount: 45, received: true, pay_amount: 15, paid: true, driver_name: "Ali Kaya", driver_phone: "05000000002" }),
      B({ date: day(-6), time: "16:45", flight: "BA 2704", first_name: "Oliver", last_name: "Brown", hotel: "Su & Aqualand", area: "Konyaaltı", status: "done",
          receive_amount: 35, received: true, pay_amount: 12, driver_name: "Hasan Demir", driver_phone: "05000000003" }),
      B({ date: day(5), time: "09:25", flight: "TK 2418", first_name: "Hans", last_name: "Weber", language: "de", hotel: "Gloria Serenity", area: "Belek",
          adults: 2, receive_amount: 55, return_date: day(12), return_time: "13:30", return_flight: "TK 2419", ret_receive_amount: 55 })
    ]
  };

  /* ---------------- sorgu kurucu ---------------- */
  function query(table) {
    const st = { op: "select", filters: [], orders: [], from: null, to: null, limit: null, single: false, maybe: false, payload: null, returning: false };
    const rows = () => (T[table] = T[table] || []);
    const match = r => st.filters.every(f => f(r));
    function run() {
      let out = [], err = null;
      if (st.op === "select") out = rows().filter(match);
      else if (st.op === "insert") {
        const arr = (Array.isArray(st.payload) ? st.payload : [st.payload]).map(o => Object.assign({ id: uid(), created_at: now(), updated_at: now() }, table === "bookings" ? B({}) : {}, o, table === "bookings" ? { id: o.id || uid() } : {}));
        rows().push(...arr); out = arr;
      } else if (st.op === "update") {
        out = rows().filter(match); out.forEach(r => Object.assign(r, st.payload, { updated_at: now() }));
      } else if (st.op === "delete") {
        out = rows().filter(match); T[table] = rows().filter(r => !out.includes(r));
      } else if (st.op === "upsert") {
        const arr = Array.isArray(st.payload) ? st.payload : [st.payload]; out = [];
        arr.forEach(o => {
          const key = table === "settings" ? "company_id" : (table === "report_days" ? "day" : "id");
          const ex = rows().find(r => r[key] === o[key]);
          if (ex) { Object.assign(ex, o); out.push(ex); } else { const n = Object.assign({ id: uid() }, o); rows().push(n); out.push(n); }
        });
      }
      out = out.map(r => JSON.parse(JSON.stringify(r)));
      st.orders.forEach(([c, asc]) => {}); // sıralama aşağıda topluca
      if (st.orders.length) out.sort((a, b) => { for (const [c, asc] of st.orders) { const x = a[c] ?? "", y = b[c] ?? ""; if (x < y) return asc ? -1 : 1; if (x > y) return asc ? 1 : -1; } return 0; });
      if (st.from != null) out = out.slice(st.from, st.to + 1);
      if (st.limit != null) out = out.slice(0, st.limit);
      if (st.single) { if (!out.length) return { data: null, error: { message: "Kayıt bulunamadı" } }; return { data: out[0], error: null }; }
      if (st.maybe) return { data: out[0] || null, error: null };
      return { data: (st.op === "select" || st.returning) ? out : null, error: err };
    }
    const api = {
      select() { if (st.op !== "select") st.returning = true; return api; },
      insert(p) { st.op = "insert"; st.payload = p; return api; },
      update(p) { st.op = "update"; st.payload = p; return api; },
      upsert(p) { st.op = "upsert"; st.payload = p; return api; },
      delete() { st.op = "delete"; return api; },
      eq(c, v) { st.filters.push(r => r[c] === v); return api; },
      neq(c, v) { st.filters.push(r => r[c] !== v); return api; },
      is(c, v) { st.filters.push(r => (r[c] ?? null) === v); return api; },
      not(c, op, v) { st.filters.push(r => op === "is" ? (r[c] ?? null) !== v : r[c] !== v); return api; },
      in(c, arr) { st.filters.push(r => arr.includes(r[c])); return api; },
      lt(c, v) { st.filters.push(r => r[c] != null && r[c] < v); return api; },
      gt(c, v) { st.filters.push(r => r[c] != null && r[c] > v); return api; },
      gte(c, v) { st.filters.push(r => r[c] != null && r[c] >= v); return api; },
      lte(c, v) { st.filters.push(r => r[c] != null && r[c] <= v); return api; },
      order(c, o) { st.orders.push([c, !(o && o.ascending === false)]); return api; },
      range(a, b) { st.from = a; st.to = b; return api; },
      limit(n) { st.limit = n; return api; },
      single() { st.single = true; return api; },
      maybeSingle() { st.maybe = true; return api; },
      then(res, rej) { return Promise.resolve().then(run).then(res, rej); }
    };
    return api;
  }

  const user = { id: "demo-user", email: "ornek@firma.transferdefteri.net", user_metadata: {} };
  const session = { user, access_token: "demo", expires_at: Math.floor(Date.now() / 1000) + 86400 };
  const chan = { on() { return chan; }, subscribe() { return chan; }, unsubscribe() {} };
  const notAllowed = { data: null, error: { message: "Demo modunda bu işlem yapılamaz. Ücretsiz hesap açarak deneyebilirsiniz." } };
  const rpcs = {
    my_access: () => ({ data: { access: true, plan: "trial", status: "active", is_admin: false, username: "ornek", price_monthly: 250, price_yearly: 3000 }, error: null }),
    uetds_save: () => notAllowed, change_username: () => notAllowed, public_signup: () => notAllowed
  };
  const bucket = { upload: async () => notAllowed, remove: async () => ({ data: null, error: null }), createSignedUrls: async () => ({ data: [], error: null }),
    createSignedUrl: async () => ({ data: null, error: null }), getPublicUrl: () => ({ data: { publicUrl: "" } }) };

  const client = {
    from: query,
    rpc: async (n, a) => (rpcs[n] ? rpcs[n](a) : notAllowed),
    channel: () => chan, removeChannel() {},
    storage: { from: () => bucket },
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      getUser: async () => ({ data: { user }, error: null }),
      refreshSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange(cb) { setTimeout(() => cb("SIGNED_IN", session), 0); return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => { location.href = "../"; return { error: null }; },
      signInWithPassword: async () => ({ data: { session }, error: null }),
      updateUser: async () => notAllowed, resetPasswordForEmail: async () => notAllowed
    }
  };
  window.supabase = { createClient: () => client };

  /* üstte demo şeridi */
  function bar() {
    if (document.getElementById("demoBar")) return;
    const d = document.createElement("div"); d.id = "demoBar";
    d.setAttribute("role", "note");
    d.style.cssText = "position:relative;z-index:1;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;padding:8px 12px;background:#ffb703;color:#2a1c00;font:600 14px/1.3 Figtree,system-ui,sans-serif;text-align:center";
    d.innerHTML = 'Demo: örnek verilerle geziyorsunuz, yaptıklarınız kaydedilmez. <a href="./#kayit" style="background:#0d1b3e;color:#fff;padding:6px 12px;border-radius:999px;text-decoration:none;font-weight:800">Ücretsiz hesap aç</a>';
    document.body.prepend(d);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bar); else bar();
})();
