// Личный чат: владелец <-> покупатель. Хранилище: Netlify Blobs. Пароль владельца: переменная ADMIN_PASSWORD.
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const err = (m, s = 400) => J({ error: m }, s);
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const eq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const sign = (p, pw) => crypto.createHmac("sha256", sha("eb-chat:" + pw)).update(p).digest("hex");
const clean = (s, n) => String(s || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, n);
const pub = (c) => ({ first: c.first, last: c.last, phone: c.phone });
const ID = /^[0-9a-f]{12}$/, MID = /^\d{13}-[0-9a-f]{4}$/;

const realStores = () => {
  const g = (name) => getStore({ name, consistency: "strong" });
  return { clients: g("chat-clients"), msgs: g("chat-msgs"), photos: g("chat-photos"), rl: g("chat-rl") };
};

export default (req, ctx) => handle(req, ctx, realStores());
export const config = { path: "/api/chat" };

export async function handle(req, ctx, S) {
  if (req.method !== "POST") return err("Только POST", 405);
  let b;
  try { b = await req.json(); } catch { return err("Неверный запрос"); }
  const pw = process.env.ADMIN_PASSWORD || "";
  const ip = ctx?.ip || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  const A = b.a;

  // ограничитель частоты запросов
  const hit = async (k, limit, ms) => {
    const key = k.replace(/[^\w:.-]/g, "_");
    const r = (await S.rl.get(key, { type: "json" })) || { n: 0, s: Date.now() };
    if (Date.now() - r.s > ms) { r.n = 0; r.s = Date.now(); }
    r.n++;
    await S.rl.setJSON(key, r);
    return r.n <= limit;
  };

  // --- публичные действия
  if (A === "register") {
    if (b.hp) return J({ ok: true });
    if (!(await hit("reg:" + ip, 10, 3600e3))) return err("Слишком много попыток. Попробуйте позже.", 429);
    const first = clean(b.first, 40), last = clean(b.last, 40), phone = String(b.phone || "").replace(/\D/g, "");
    if (first.length < 2 || last.length < 2) return err("Укажите имя и фамилию");
    if (phone.length < 7 || phone.length > 15) return err("Проверьте номер телефона");
    if (!b.agree) return err("Нужно согласие на обработку данных");
    const id = crypto.randomBytes(6).toString("hex"), secret = crypto.randomBytes(24).toString("hex");
    const c = { id, first, last, phone, h: sha(secret).toString("hex"), created: Date.now(), lt: 0, lf: "", lx: "", ra: 0, rc: 0, blocked: false };
    await S.clients.setJSON(id, c);
    return J({ id, secret, profile: pub(c) });
  }
  if (A === "adminLogin") {
    if (!pw) return err("На сайте не задан пароль владельца (переменная ADMIN_PASSWORD).", 503);
    if (!(await hit("adm:" + ip, 8, 900e3))) return err("Слишком много попыток входа. Подождите 15 минут.", 429);
    if (!eq(b.password || "", pw)) return err("Неверный пароль", 401);
    const exp = Date.now() + 30 * 864e5;
    return J({ token: `a.${exp}.${sign("a." + exp, pw)}` });
  }

  // --- авторизация
  const authz = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  let who = null;
  if (authz.startsWith("a.")) {
    const [, exp, sig] = authz.split(".");
    if (pw && Number(exp) > Date.now() && eq(sig || "", sign("a." + exp, pw))) who = { role: "a" };
  } else if (authz.startsWith("c.")) {
    const [, id, sec] = authz.split(".");
    if (ID.test(id || "")) {
      const c = await S.clients.get(id, { type: "json" });
      if (c && sec && eq(sha(sec).toString("hex"), c.h)) who = { role: "c", id, c };
    }
  }
  if (!who) return err("Нужен вход", 401);
  const admin = who.role === "a";

  // --- действия владельца без выбранного клиента
  if (A === "clients") {
    if (!admin) return err("Нет доступа", 403);
    const { blobs } = await S.clients.list();
    const all = (await Promise.all(blobs.slice(0, 500).map((x) => S.clients.get(x.key, { type: "json" })))).filter(Boolean);
    const list = all.map((c) => ({ id: c.id, first: c.first, last: c.last, phone: c.phone, lt: c.lt || c.created, lf: c.lf, lx: c.lx, unread: c.lf === "c" && c.lt > c.ra, blocked: !!c.blocked }))
      .sort((x, y) => y.lt - x.lt);
    return J({ list });
  }

  // --- действия с конкретным диалогом
  const cid = admin ? String(b.cid || "") : who.id;
  if (!ID.test(cid)) return err("Выберите диалог");
  const c = who.c || (await S.clients.get(cid, { type: "json" }));
  if (!c) return err("Диалог не найден", 404);
  if (!admin && c.blocked) return err("Доступ к чату ограничен", 403);
  const pre = cid + "/";

  if (A === "me") return J({ profile: pub(c), unread: c.lf === "a" && c.lt > c.rc });

  if (A === "poll") {
    const { blobs } = await S.msgs.list({ prefix: pre });
    const ids = blobs.map((x) => x.key.slice(pre.length)).sort();
    const after = String(b.after || "");
    const fresh = (after ? ids.filter((i) => i > after) : ids.slice(-150)).slice(0, 150);
    const msgs = (await Promise.all(fresh.map((i) => S.msgs.get(pre + i, { type: "json" })))).filter(Boolean);
    if (admin && c.lf === "c" && c.lt > c.ra) { c.ra = c.lt; await S.clients.setJSON(cid, c); }
    if (!admin && c.lf === "a" && c.lt > c.rc) { c.rc = c.lt; await S.clients.setJSON(cid, c); }
    return J({ msgs, ids });
  }

  if (A === "send") {
    if (!(await hit("snd:" + cid, 40, 60e3))) return err("Слишком часто. Подождите минуту.", 429);
    const isReq = b.kind === "request" && !admin;
    const t = String(b.t || "").replace(/\u0000/g, "").trim().slice(0, isReq ? 3000 : 2000);
    let buf = null;
    if (b.photo) {
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(b.photo);
      if (!m) return err("Фото должно быть в формате JPEG");
      buf = Buffer.from(m[1], "base64");
      if (buf.length > 4e6 || buf[0] !== 0xff || buf[1] !== 0xd8) return err("Фото слишком большое или повреждено");
    }
    if (!t && !buf) return err("Пустое сообщение");
    const ts = Date.now(), id = String(ts).padStart(13, "0") + "-" + crypto.randomBytes(2).toString("hex");
    const m = { id, from: who.role, t, ts, kind: isReq ? "request" : "text", img: !!buf };
    if (buf) await S.photos.set(pre + id, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    await S.msgs.setJSON(pre + id, m);
    const c2 = (await S.clients.get(cid, { type: "json" })) || c;
    Object.assign(c2, { lt: ts, lf: who.role, lx: (t || "[фото]").slice(0, 80) });
    if (admin) c2.ra = ts; else c2.rc = ts;
    await S.clients.setJSON(cid, c2);
    return J({ msg: m });
  }

  if (A === "img") {
    const id = String(b.id || "");
    if (!MID.test(id)) return err("Нет фото", 404);
    const d = await S.photos.get(pre + id, { type: "arrayBuffer" });
    if (!d) return err("Нет фото", 404);
    return new Response(d, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" } });
  }

  // --- только владелец
  if (!admin) return err("Нет доступа", 403);

  if (A === "delMsg") {
    const id = String(b.id || "");
    if (!MID.test(id)) return err("Неверное сообщение");
    await S.msgs.delete(pre + id);
    await S.photos.delete(pre + id);
    return J({ ok: true });
  }
  if (A === "delChat") {
    const { blobs } = await S.msgs.list({ prefix: pre });
    await Promise.all(blobs.flatMap((x) => [S.msgs.delete(x.key), S.photos.delete(x.key)]));
    await S.clients.delete(cid);
    return J({ ok: true });
  }
  if (A === "block") {
    c.blocked = !!b.blocked;
    await S.clients.setJSON(cid, c);
    return J({ ok: true, blocked: c.blocked });
  }
  return err("Неизвестное действие");
}
