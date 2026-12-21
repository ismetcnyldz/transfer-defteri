// Transfer Defteri — iyzico abonelik fonksiyonu (Supabase Edge Function, adı: billing)
// Gizli bilgiler yalnızca Supabase "Edge Function Secrets" içinde durur:
//   IYZICO_API_KEY, IYZICO_SECRET_KEY, IYZICO_BASE (https://sandbox-api.iyzipay.com ya da https://api.iyzipay.com)
// SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY Supabase tarafından otomatik verilir.
// "Verify JWT" kapalı olmalı: iyzico'nun dönüş ve bildirim çağrıları oturum taşımaz; oturum gereken işlemler aşağıda elle doğrulanır.
//
// İşlemler (?a=...):
//   start   (oturum)  {plan:"monthly"|"yearly", identity?, city?}  → iyzico ödeme formu içeriği
//   callback (iyzico) ödeme formundan dönüş → sonucu iyzico'dan doğrular, uygulamaya yönlendirir
//   webhook (iyzico)  abonelik ödemesi bildirimi → aboneliği iyzico'dan yeniden okur, süreyi uzatır
//   cancel  (oturum)  aboneliği iptal eder (ödenmiş süre sonuna kadar kullanım sürer)
//   card    (oturum)  kart güncelleme formu
//   sync    (oturum)  aboneliği iyzico'dan yeniden okur
//   setup   (platform yöneticisi) iyzico'da ürün + aylık/yıllık plan oluşturur

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const IYZ_KEY = Deno.env.get("IYZICO_API_KEY") ?? "";
const IYZ_SECRET = Deno.env.get("IYZICO_SECRET_KEY") ?? "";
const IYZ_BASE = (Deno.env.get("IYZICO_BASE") ?? "https://sandbox-api.iyzipay.com").replace(/\/$/, "");
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = Deno.env.get("SITE_URL") ?? "https://transferdefteri.net";
const ALLOWED_ORIGINS = [SITE, "https://www.transferdefteri.net", "http://127.0.0.1:8099", "http://localhost:8099"];

const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

function cors(req: Request) {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(o) ? o : SITE,
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

/* ---------- iyzico istemcisi (IYZWSv2 / HMAC-SHA256) ---------- */
const enc = new TextEncoder();
async function hmacHex(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const b64 = (s: string) => btoa(String.fromCharCode(...enc.encode(s)));
async function iyz(method: "GET" | "POST", path: string, body?: unknown) {
  if (!IYZ_KEY || !IYZ_SECRET) throw new Error("iyzico anahtarları tanımlı değil");
  const rnd = Date.now() + "" + Math.floor(Math.random() * 1e6);
  const payload = body === undefined ? "" : JSON.stringify(body);
  const sig = await hmacHex(IYZ_SECRET, rnd + path.split("?")[0] + payload);
  const auth = "IYZWSv2 " + b64(`apiKey:${IYZ_KEY}&randomKey:${rnd}&signature:${sig}`);
  const r = await fetch(IYZ_BASE + path, {
    method, headers: { Authorization: auth, "x-iyzi-rnd": rnd, "Content-Type": "application/json", Accept: "application/json" },
    body: method === "POST" ? payload : undefined,
  });
  const t = await r.text();
  let j: any; try { j = JSON.parse(t); } catch { throw new Error(`iyzico ${r.status}: ${t.slice(0, 200)}`); }
  if (j.status !== "success") throw new Error(j.errorMessage || j.errorCode || `iyzico hata (${r.status})`);
  return j;
}

/* ---------- yardımcılar ---------- */
async function setting(key: string) {
  const { data } = await admin.from("platform_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value ?? "").trim();
}
async function userFromReq(req: Request) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!tok) throw new Error("Oturum yok");
  const { data, error } = await admin.auth.getUser(tok);
  if (error || !data.user) throw new Error("Oturum geçersiz");
  return data.user;
}
async function companyOf(userId: string) {
  const { data: m } = await admin.from("members").select("company_id").eq("user_id", userId).limit(1).maybeSingle();
  if (!m) throw new Error("Firma bulunamadı");
  const { data: c } = await admin.from("companies").select("*").eq("id", m.company_id).single();
  return c;
}
async function isPlatformAdmin(userId: string) {
  const { data } = await admin.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  return !!data;
}
const digits = (s: string) => String(s ?? "").replace(/\D/g, "");
function gsm(s: string) {
  let d = digits(s);
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "90" + d.slice(1);
  if (d.length === 10 && d.startsWith("5")) d = "90" + d;
  return d ? "+" + d : "+905000000000";
}
function splitName(n: string) {
  const p = String(n || "").trim().split(/\s+/).filter(Boolean);
  if (p.length >= 2) return [p.slice(0, -1).join(" "), p[p.length - 1]];
  return [p[0] || "Firma", "Yetkilisi"];
}

/* Aboneliği iyzico'dan okuyup veritabanına uygular (güvenilen tek kaynak iyzico'nun kendi cevabı) */
async function syncSub(subRef: string, companyId?: string) {
  const d = await iyz("GET", `/v2/subscription/subscriptions/${encodeURIComponent(subRef)}`);
  const item = d.data?.items?.[0] ?? d.data;
  if (!item) throw new Error("Abonelik bulunamadı");
  let cid = companyId;
  if (!cid) {
    const { data: s } = await admin.from("subscriptions").select("company_id").eq("sub_ref", subRef).maybeSingle();
    cid = s?.company_id;
  }
  if (!cid) throw new Error("Aboneliğin firması bulunamadı");
  const monthly = await setting("iyzico_plan_monthly");
  const plan = item.pricingPlanReferenceCode === monthly ? "monthly" : "yearly";
  const orders: any[] = item.orders ?? [];
  const paid = orders.filter((o) => o.orderStatus === "SUCCESS").sort((a, b) => (b.endPeriod ?? 0) - (a.endPeriod ?? 0));
  const last = paid[0];
  const failed = orders.find((o) => o.orderStatus === "FAILED");
  const err = item.subscriptionStatus === "UNPAID" && failed
    ? (failed.paymentAttempts?.slice(-1)[0]?.errorMessage ?? "Ödeme alınamadı") : null;
  // Her başarılı sipariş ayrı işlenir; aynı sipariş ikinci kez sayılmaz
  let result: any = null;
  for (const o of paid.slice().reverse()) {
    result = await admin.rpc("sub_apply", {
      p_company: cid, p_plan: plan, p_status: "ACTIVE", p_sub_ref: item.referenceCode, p_customer_ref: item.customerReferenceCode,
      p_pricing_ref: item.pricingPlanReferenceCode, p_period_end: o.endPeriod ? new Date(o.endPeriod).toISOString() : null,
      p_order_ref: o.referenceCode, p_amount: o.price ?? null, p_error: null,
    });
    if (result.error) throw new Error(result.error.message);
  }
  // Durumu (iptal, ödenmedi…) kaydet
  const r2 = await admin.rpc("sub_apply", {
    p_company: cid, p_plan: plan, p_status: item.subscriptionStatus, p_sub_ref: item.referenceCode, p_customer_ref: item.customerReferenceCode,
    p_pricing_ref: item.pricingPlanReferenceCode, p_period_end: last?.endPeriod ? new Date(last.endPeriod).toISOString() : null,
    p_order_ref: null, p_amount: null, p_error: err,
  });
  if (r2.error) throw new Error(r2.error.message);
  return { status: item.subscriptionStatus, plan, periodEnd: last?.endPeriod ?? null };
}

/* ---------- istek yönlendirme ---------- */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  const url = new URL(req.url);
  const a = url.searchParams.get("a") ?? "";
  try {
    /* iyzico ödeme formundan dönüş (form POST: token) */
    if (a === "callback") {
      const cid = url.searchParams.get("c") ?? "";
      let token = url.searchParams.get("token") ?? "";
      if (req.method === "POST") {
        const ct = req.headers.get("content-type") ?? "";
        if (ct.includes("application/json")) token = (await req.json()).token ?? token;
        else token = (await req.formData()).get("token")?.toString() ?? token;
      }
      let ok = false;
      try {
        if (!token) throw new Error("token yok");
        const r = await iyz("GET", `/v2/subscription/checkoutform/${encodeURIComponent(token)}`);
        const sref = r.data?.referenceCode;
        if (!sref) throw new Error("abonelik oluşmadı");
        await admin.from("subscriptions").upsert({ company_id: cid, sub_ref: sref, customer_ref: r.data?.customerReferenceCode, pricing_ref: r.data?.pricingPlanReferenceCode, status: r.data?.subscriptionStatus, updated_at: new Date().toISOString() });
        await syncSub(sref, cid);
        ok = true;
      } catch (e) {
        console.error("callback", e);
      }
      return Response.redirect(`${SITE}/app/?abonelik=${ok ? "tamam" : "hata"}`, 303);
    }

    /* kart güncelleme formundan dönüş */
    if (a === "cardback") {
      const cid = url.searchParams.get("c") ?? "";
      try { const { data: s } = await admin.from("subscriptions").select("sub_ref").eq("company_id", cid).maybeSingle(); if (s?.sub_ref) await syncSub(s.sub_ref, cid); } catch (e) { console.error("cardback", e); }
      return Response.redirect(`${SITE}/app/?kart=tamam`, 303);
    }

    /* iyzico abonelik bildirimi — içeriğe güvenmeden aboneliği iyzico'dan yeniden okur */
    if (a === "webhook") {
      const b = await req.json().catch(() => ({}));
      const sref = b.subscriptionReferenceCode;
      if (sref) { try { await syncSub(sref); } catch (e) { console.error("webhook", e); } }
      return new Response("ok", { status: 200 });
    }

    if (req.method !== "POST") return json(req, { error: "POST bekleniyor" }, 405);
    const user = await userFromReq(req);
    const body = await req.json().catch(() => ({}));

    if (a === "setup") {
      if (!(await isPlatformAdmin(user.id))) return json(req, { error: "Yetki yok" }, 403);
      const pm = Number(await setting("price_monthly")) || 250, py = Number(await setting("price_yearly")) || 3000;
      let product = await setting("iyzico_product");
      if (!product) {
        const p = await iyz("POST", "/v2/subscription/products", { locale: "tr", name: "Transfer Defteri", description: "Transfer firmaları için rezervasyon defteri" });
        product = p.data.referenceCode;
        await admin.from("platform_settings").upsert({ key: "iyzico_product", value: product });
      }
      const mk = async (key: string, name: string, price: number, interval: string) => {
        let ref = await setting(key);
        if (!ref) {
          const r = await iyz("POST", `/v2/subscription/products/${product}/pricing-plans`, {
            locale: "tr", name, price, currencyCode: "TRY", paymentInterval: interval, paymentIntervalCount: 1, planPaymentType: "RECURRING",
          });
          ref = r.data.referenceCode;
          await admin.from("platform_settings").upsert({ key, value: ref });
        }
        return ref;
      };
      const monthly = await mk("iyzico_plan_monthly", "Aylık", pm, "MONTHLY");
      const yearly = await mk("iyzico_plan_yearly", "Yıllık", py, "YEARLY");
      return json(req, { ok: true, product, monthly, yearly, base: IYZ_BASE });
    }

    const co = await companyOf(user.id);

    if (a === "start") {
      const plan = body.plan === "yearly" ? "yearly" : "monthly";
      const ref = await setting(plan === "yearly" ? "iyzico_plan_yearly" : "iyzico_plan_monthly");
      if (!ref) return json(req, { error: "Abonelik planı henüz kurulmadı" }, 400);
      const [name, surname] = splitName(body.name || co.contact_name || co.name);
      const email = (body.email || co.owner_email || user.email || "").toString();
      const identity = digits(body.identity || "") || "11111111111";
      const city = (body.city || "").toString().trim() || "Antalya";
      const address = (co.address || city).toString().slice(0, 200);
      const r = await iyz("POST", "/v2/subscription/checkoutform/initialize", {
        locale: "tr", conversationId: co.id,
        callbackUrl: `${SB_URL}/functions/v1/billing?a=callback&c=${co.id}`,
        pricingPlanReferenceCode: ref, subscriptionInitialStatus: "ACTIVE",
        customer: {
          name, surname, identityNumber: identity, email: email.includes("@firma.transferdefteri.net") ? `${co.slug || "firma"}@transferdefteri.net` : email,
          gsmNumber: gsm(body.phone || co.whatsapp),
          billingAddress: { contactName: `${name} ${surname}`, city, country: "Turkey", address },
          shippingAddress: { contactName: `${name} ${surname}`, city, country: "Turkey", address },
        },
      });
      return json(req, { ok: true, content: r.checkoutFormContent, token: r.token });
    }

    const { data: sub } = await admin.from("subscriptions").select("*").eq("company_id", co.id).maybeSingle();

    if (a === "sync") {
      if (!sub?.sub_ref) return json(req, { ok: true, none: true });
      return json(req, { ok: true, ...(await syncSub(sub.sub_ref, co.id)) });
    }
    if (a === "cancel") {
      if (!sub?.sub_ref) return json(req, { error: "Aktif abonelik yok" }, 400);
      await iyz("POST", `/v2/subscription/subscriptions/${encodeURIComponent(sub.sub_ref)}/cancel`, { locale: "tr", subscriptionReferenceCode: sub.sub_ref });
      return json(req, { ok: true, ...(await syncSub(sub.sub_ref, co.id)) });
    }
    if (a === "card") {
      if (!sub?.customer_ref) return json(req, { error: "Abonelik bulunamadı" }, 400);
      const r = await iyz("POST", "/v2/subscription/card-update/checkoutform/initialize", {
        locale: "tr", callbackUrl: `${SB_URL}/functions/v1/billing?a=cardback&c=${co.id}`, customerReferenceCode: sub.customer_ref, subscriptionReferenceCode: sub.sub_ref,
      });
      return json(req, { ok: true, content: r.checkoutFormContent, token: r.token });
    }
    return json(req, { error: "Bilinmeyen işlem" }, 400);
  } catch (e) {
    return json(req, { error: String((e as Error).message || e) }, 400);
  }
});
