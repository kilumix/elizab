/* Личный чат на сайте. Покупатель: имя, фамилия, телефон. Владелец: вход по паролю (ADMIN_PASSWORD на Netlify). */
(() => {
  "use strict";
  const API = "/api/chat",
    LSK = "eb-chat-v1",
    $ = (q, r = document) => r.querySelector(q);
  let auth = null,
    isOpen = false,
    cur = null,
    after = "",
    pend = null,
    busy = false,
    timer = 0,
    tickN = 0,
    list = [];
  const blobs = new Map();
  try {
    auth = JSON.parse(localStorage.getItem(LSK) || "null");
  } catch {}
  const save = () => {
    try {
      auth ? localStorage.setItem(LSK, JSON.stringify(auth)) : localStorage.removeItem(LSK);
    } catch {}
  };
  const opt = (n) => {
    const s = document.querySelector(`#fm [name=${n}]`);
    return s ? s.innerHTML : "<option>—</option>";
  };
  const root = document.createElement("div");
  root.innerHTML = `
<div class="cp" id="cp" hidden role="dialog" aria-label="Чат с мастером">
<div class="chd"><button class="cl" id="cback" type="button" hidden aria-label="К списку диалогов">←</button><b id="chT">Чат с ELIZA B.</b><button class="cl" id="cOutA" type="button" hidden>Выйти</button><button class="cl" id="cclose" type="button" aria-label="Закрыть">×</button></div>
<form class="cv" id="vReg" novalidate hidden>
 <h3>Напишите мастеру</h3><p class="mu">Личный чат только между вами и мастером. Регистрация — только имя, фамилия и телефон, пароль не нужен.</p>
 <label class="cf"><span>Имя</span><input name="first" autocomplete="given-name"></label>
 <label class="cf"><span>Фамилия</span><input name="last" autocomplete="family-name"></label>
 <label class="cf"><span>Телефон</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 900 000-00-00"></label>
 <input class="vh" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
 <label class="cck"><input type="checkbox" name="agree"><span>Согласен на обработку персональных данных для связи со мной</span></label>
 <p class="ce" id="cRegE" role="alert"></p>
 <button class="b" type="submit">Начать чат</button>
 <button class="linkb" id="toLogin" type="button">Вход для владельца</button>
</form>
<form class="cv" id="vLogin" novalidate hidden>
 <h3>Вход для владельца</h3>
 <label class="cf"><span>Пароль</span><input name="password" type="password" autocomplete="current-password"></label>
 <p class="ce" id="cLogE" role="alert"></p>
 <button class="b" type="submit">Войти</button>
 <button class="linkb" id="toReg" type="button">← Назад</button>
</form>
<div class="cmain" id="vMain" hidden>
 <aside class="cls" id="cls" aria-label="Диалоги"></aside>
 <div class="cth" id="cth">
  <div class="ctop" id="ctop"></div>
  <form class="creq" id="cReq" hidden>
   <label><span>Услуга</span><select name="service">${opt("service")}</select></label>
   <label><span>Тип помещения</span><select name="room">${opt("room")}</select></label>
   <label><span>Размеры поверхности</span><select name="area">${opt("area")}</select></label>
   <label><span>Описание проекта</span><textarea name="details" maxlength="2000" placeholder="Расскажите о вашей идее"></textarea></label>
   <button class="b" type="submit">Отправить заявку</button>
  </form>
  <div class="cm" id="cm" role="log" aria-live="polite"></div>
  <p class="ce" id="cE" role="alert"></p>
  <div class="cpv" id="cPv" hidden><img alt="Выбранное фото"><button class="cl" id="cPx" type="button">Убрать</button></div>
  <form class="cc" id="cc"><label class="cl cat">Фото<input class="vh" type="file" id="cF" accept="image/*"></label><textarea id="cT" rows="1" placeholder="Сообщение" maxlength="2000"></textarea><button class="b" type="submit">Отправить</button></form>
 </div>
</div></div>`;
  document.body.append(root);
  const trigger = $("#cbtn");
  trigger.insertAdjacentHTML("beforeend", '<i class="cdot" id="cdot" hidden></i>');
  document.querySelectorAll("[data-chat]").forEach((b) => (b.onclick = () => openP(true)));
  $("#cT").setAttribute("aria-label", "Сообщение");
  const help = document.createElement("a");
  help.className = "text-link";
  help.textContent = "Написать в WhatsApp ↗";
  help.href = "https://wa.me/" + CONFIG.whatsapp;
  help.target = "_blank";
  help.rel = "noopener";
  $("#vReg p").after(help);
  const local = location.protocol === "file:";
  if (local) {
    $("#vReg p").textContent =
      "Чат работает на Netlify. В локальной копии можно написать в WhatsApp или подготовить заявку.";
    for (const el of $("#vReg").children) if (!el.matches("p,h3,a")) el.hidden = true;
    $("#adminLink").hidden = true;
    const request = document.createElement("a");
    request.href = "#zayavka";
    request.className = "text-link";
    request.textContent = "Подготовить заявку";
    request.onclick = () => openP(false);
    help.after(request);
    document.getElementById("cp").classList.add("offline");
    auth = null;
  }

  const cp = $("#cp"),
    cm = $("#cm"),
    cT = $("#cT");
  const show = (...ids) => ["vReg", "vLogin", "vMain"].forEach((i) => ($("#" + i).hidden = !ids.includes(i)));
  const fmt = (ts) =>
    new Date(ts).toLocaleString("ru", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  const showE = (m) => {
    $("#cE").textContent = m || "";
  };

  async function api(a, body = {}, raw) {
    const h = { "Content-Type": "application/json" };
    if (auth) h.Authorization = "Bearer " + (auth.role === "a" ? auth.token : `c.${auth.id}.${auth.secret}`);
    const r = await fetch(API, { method: "POST", headers: h, body: JSON.stringify({ a, ...body }) }).catch(
      () => {
        throw new Error("Нет связи с сервером. Проверьте Интернет или напишите в WhatsApp.");
      },
    );
    if (raw && r.ok) return r.blob();
    let j;
    try {
      j = await r.json();
    } catch {
      throw new Error("Чат недоступен. Попробуйте позже или напишите в WhatsApp.");
    }
    if (!r.ok) {
      const e = new Error(j.error || "Нет связи с сервером");
      e.status = r.status;
      throw e;
    }
    return j;
  }
  function fail(e) {
    if (e.status === 401 || (e.status === 404 && auth && auth.role === "c")) {
      logout();
      $("#cRegE").textContent = auth ? "" : "Сессия закончилась — войдите снова.";
    } else showE(e.message);
  }
  function logout() {
    for (const url of blobs.values()) URL.revokeObjectURL(url);
    blobs.clear();
    clearPhoto();
    cT.value = "";
    $("#cReq").reset();
    $("#cReq").hidden = true;
    $("#vReg").reset();
    $("#vLogin").reset();
    $("#cls").replaceChildren();
    $("#ctop").replaceChildren();
    $("#cback").hidden = true;
    list = [];
    $("#cOutA").hidden = true;
    auth = null;
    save();
    cur = null;
    after = "";
    cm.textContent = "";
    clearTimeout(timer);
    cp.classList.remove("adm", "th");
    $("#cdot").hidden = true;
    show("vReg");
    $("#chT").textContent = "Чат с ELIZA B.";
  }

  /* ---- сообщения ---- */
  function msgEl(m) {
    const d = document.createElement("div");
    d.className = "m " + (m.from === auth.role ? "me" : "") + (m.kind === "request" ? " rq" : "");
    d.dataset.id = m.id;
    if (m.kind === "request") {
      const h = document.createElement("b");
      h.textContent = "Заявка";
      d.append(h);
    }
    if (m.img) {
      const im = new Image();
      im.className = "mi";
      im.alt = "Фото";
      im.tabIndex = 0;
      im.onclick = () => im.src && window.open(im.src, "_blank", "noopener");
      im.onkeydown = (e) => {
        if (e.key === "Enter") im.click();
      };
      loadImg(m.id, im);
      d.append(im);
    }
    if (m.t) {
      const p = document.createElement("p");
      p.textContent = m.t;
      d.append(p);
    }
    const t = document.createElement("time");
    t.textContent = fmt(m.ts);
    d.append(t);
    if (auth.role === "a") {
      const x = document.createElement("button");
      x.type = "button";
      x.className = "mdel";
      x.textContent = "×";
      x.setAttribute("aria-label", "Удалить сообщение");
      x.onclick = async () => {
        if (!confirm("Удалить это сообщение?")) return;
        try {
          await api("delMsg", { cid: cur, id: m.id });
          d.remove();
        } catch (e) {
          fail(e);
        }
      };
      d.append(x);
    }
    return d;
  }
  async function loadImg(id, im) {
    const k = cur + "/" + id;
    try {
      if (!blobs.has(k)) blobs.set(k, URL.createObjectURL(await api("img", { cid: cur, id }, true)));
      im.src = blobs.get(k);
    } catch {
      im.alt = "Фото недоступно";
    }
  }
  function sync(r) {
    const near = cm.scrollHeight - cm.scrollTop - cm.clientHeight < 90,
      first = !after;
    let added = false;
    if (r.ids) {
      const keep = new Set(r.ids);
      [...cm.querySelectorAll(".m")].forEach((n) => {
        if (!keep.has(n.dataset.id)) n.remove();
      });
    }
    for (const m of r.msgs || []) {
      if (cm.querySelector(`[data-id="${m.id}"]`)) continue;
      cm.querySelector(".empty")?.remove();
      cm.append(msgEl(m));
      added = true;
      if (m.id > after) after = m.id;
    }
    if (!cm.children.length) cm.innerHTML = '<p class="empty">Сообщений пока нет. Напишите первым.</p>';
    if (added && (first || near)) cm.scrollTop = cm.scrollHeight;
  }

  /* ---- цикл обновления ---- */
  function loop() {
    clearTimeout(timer);
    const generation = ++loop.version;
    const go = async () => {
      if (!auth || generation !== loop.version) return;
      try {
        if (isOpen) {
          if (auth.role === "c" || cur) {
            const chat = cur,
              session = auth,
              r = await api("poll", { cid: cur, after });
            if (session !== auth || chat !== cur) return;
            sync(r);
          }
          if (auth?.role === "a" && tickN++ % 3 === 0) await loadList();
        } else if (auth.role === "a") await loadList();
        else $("#cdot").hidden = !(await api("me")).unread;
      } catch (e) {
        fail(e);
      }
      if (auth && generation === loop.version)
        timer = setTimeout(go, isOpen ? (document.hidden ? 8000 : 3000) : 20000);
    };
    go();
  }
  loop.version = 0;

  /* ---- владелец ---- */
  async function loadList() {
    list = (await api("clients")).list;
    $("#cdot").hidden = !list.some((c) => c.unread);
    const box = $("#cls");
    box.textContent = "";
    if (!list.length) {
      box.innerHTML = '<p class="mu" style="padding:1rem">Пока никто не написал.</p>';
      return;
    }
    for (const c of list) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cli" + (c.unread ? " un" : "") + (c.blocked ? " bl" : "") + (c.id === cur ? " on" : "");
      b.dataset.id = c.id;
      const n = document.createElement("b");
      n.textContent = c.first + " " + c.last;
      const p = document.createElement("small");
      p.textContent = "+" + c.phone;
      const l = document.createElement("small");
      l.textContent = (c.lf === "a" ? "Вы: " : "") + (c.lx || "нет сообщений");
      b.append(n, p, l);
      b.onclick = () => openChat(c.id);
      box.append(b);
    }
  }
  function openChat(id) {
    if (cur !== id) {
      cT.value = "";
      clearPhoto();
    }
    cur = id;
    after = "";
    cm.textContent = "";
    showE("");
    cp.classList.add("th");
    $("#cback").hidden = false;
    const c = list.find((x) => x.id === id) || {};
    const top = $("#ctop");
    top.textContent = "";
    const d = document.createElement("div"),
      nm = document.createElement("b"),
      a = document.createElement("a");
    nm.textContent = c.first + " " + c.last;
    a.href = "tel:+" + c.phone;
    a.textContent = "+" + c.phone;
    const sm = document.createElement("small");
    sm.append(a, " · ");
    const w = document.createElement("a");
    w.href = "https://wa.me/" + c.phone;
    w.target = "_blank";
    w.rel = "noopener";
    w.textContent = "WhatsApp";
    sm.append(w);
    d.append(nm, sm);
    const act = document.createElement("div"),
      bl = document.createElement("button"),
      dl = document.createElement("button");
    bl.type = dl.type = "button";
    bl.className = "cl";
    dl.className = "cl dg";
    bl.id = "cBlock";
    dl.id = "cDel";
    bl.textContent = c.blocked ? "Разблокировать" : "Заблокировать";
    dl.textContent = "Удалить чат";
    bl.onclick = async () => {
      try {
        const r = await api("block", { cid: cur, blocked: !c.blocked });
        c.blocked = r.blocked;
        bl.textContent = c.blocked ? "Разблокировать" : "Заблокировать";
        loadList();
      } catch (e) {
        fail(e);
      }
    };
    dl.onclick = async () => {
      if (!confirm("Удалить весь чат и профиль этого покупателя? Это нельзя отменить.")) return;
      try {
        await api("delChat", { cid: cur });
        backToList();
        loadList();
      } catch (e) {
        fail(e);
      }
    };
    act.append(bl, dl);
    top.append(d, act);
    tickN = 0;
    loop();
  }
  function backToList() {
    cur = null;
    after = "";
    cm.textContent = "";
    cp.classList.remove("th");
    $("#cback").hidden = true;
    clearPhoto();
    cT.value = "";
    $("#ctop").textContent = "";
    loadList().catch(() => {});
  }

  /* ---- вход ---- */
  function enter() {
    cm.textContent = "";
    after = "";
    cur = null;
    showE("");
    if (auth.role === "a") {
      cp.classList.add("adm");
      $("#chT").textContent = "Панель владельца";
      $("#cReq").hidden = true;
      $("#ctop").textContent = "";
      cm.innerHTML = '<p class="empty">Выберите диалог слева</p>';
      show("vMain");
      $("#cOutA").hidden = false;
    } else {
      $("#cOutA").hidden = true;
      cp.classList.remove("adm", "th");
      $("#chT").textContent = "Чат с ELIZA B.";
      const p = auth.profile || {};
      $("#ctop").innerHTML = "";
      const d = document.createElement("div"),
        b = document.createElement("b"),
        s = document.createElement("small");
      b.textContent = (p.first || "") + " " + (p.last || "");
      s.textContent = p.phone ? "+" + p.phone : "";
      d.append(b, s);
      const act = document.createElement("div"),
        rq = document.createElement("button"),
        ou = document.createElement("button");
      rq.type = ou.type = "button";
      rq.className = ou.className = "cl";
      rq.id = "cReqB";
      ou.id = "cOut";
      rq.textContent = "Заявка";
      ou.textContent = "Выйти";
      rq.onclick = () => {
        $("#cReq").hidden = !$("#cReq").hidden;
        if (!$("#cReq").hidden && !$("#cReq").dataset.edited) {
          for (const field of ["room", "area", "service"]) {
            $("#cReq").elements[field].value = $("#fm").elements[field].value;
          }
          $("#cReq").elements.details.value = $("#fm").elements.details.value.slice(0, 2000);
        }
      };
      ou.onclick = () => {
        if (confirm("Выйти из чата? Доступ к переписке с этого устройства будет утерян.")) logout();
      };
      act.append(rq, ou);
      $("#ctop").append(d, act);
      show("vMain");
    }
    loop();
  }

  /* ---- события ---- */
  function openP(o) {
    isOpen = o;
    cp.hidden = !o;
    if (o) {
      openP.opener = document.activeElement;
      $("#cclose").focus();
    } else (openP.opener || trigger).focus({ preventScroll: true });
    $("#cbtn").setAttribute("aria-expanded", o);
    if (o) {
      if (!auth) show("vReg");
      else if ($("#vMain").hidden) enter();
      else loop();
    } else if (auth) loop();
  }
  $("#cbtn").onclick = () => openP(!isOpen);
  $("#cclose").onclick = () => openP(false);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen) openP(false);
  });
  const al = $("#adminLink");
  if (al)
    al.onclick = (e) => {
      e.preventDefault();
      if (
        auth?.role === "c" &&
        !confirm("Выйти из чата клиента? После выхода доступ к переписке с этого устройства будет утерян.")
      )
        return;
      openP(true);
      if (auth && auth.role === "a") enter();
      else {
        if (auth) logout();
        show("vLogin");
      }
    };
  $("#toLogin").onclick = () => show("vLogin");
  $("#toReg").onclick = () => show("vReg");
  $("#cback").onclick = backToList;
  $("#cOutA").onclick = logout;
  $("#vReg").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target,
      v = (n) => f.elements[n].value.trim(),
      E = $("#cRegE");
    E.textContent = "";
    if (v("first").length < 2 || v("last").length < 2) {
      E.textContent = "Укажите имя и фамилию";
      return;
    }
    if (!/^\+?[\d ()-]+$/.test(v("phone")) || !/^\d{7,15}$/.test(v("phone").replace(/\D/g, ""))) {
      E.textContent = "Проверьте номер телефона";
      return;
    }
    if (!f.elements.agree.checked) {
      E.textContent = "Нужно согласие на обработку данных";
      return;
    }
    try {
      const r = await api("register", {
        first: v("first"),
        last: v("last"),
        phone: v("phone"),
        agree: true,
        hp: v("hp"),
      });
      auth = { role: "c", id: r.id, secret: r.secret, profile: r.profile };
      save();
      enter();
    } catch (x) {
      E.textContent = x.message;
    }
  };
  $("#vLogin").onsubmit = async (e) => {
    e.preventDefault();
    const E = $("#cLogE");
    E.textContent = "";
    try {
      const r = await api("adminLogin", { password: e.target.elements.password.value });
      auth = { role: "a", token: r.token };
      save();
      e.target.reset();
      enter();
    } catch (x) {
      E.textContent = x.message;
    }
  };
  $("#cReq").oninput = (e) => {
    e.currentTarget.dataset.edited = "true";
  };
  $("#cReq").onsubmit = async (e) => {
    e.preventDefault();
    showE("");
    const f = e.target.elements,
      sel = (n) => (f[n].selectedIndex ? f[n].value : "пока не определено");
    const L = [
      "Новая заявка",
      "Услуга: " + sel("service"),
      "Помещение: " + f.room.value,
      "Размеры поверхности: " + sel("area"),
    ];
    if (f.details.value.trim()) L.push("", "О проекте:", f.details.value.trim());
    try {
      const session = auth;
      const r = await api("send", { cid: cur, t: L.join("\n"), kind: "request" });
      if (session !== auth) return;
      sync({ msgs: [r.msg] });
      e.target.reset();
      delete e.target.dataset.edited;
      e.target.hidden = true;
    } catch (x) {
      fail(x);
    }
  };
  $("#cc").onsubmit = async (e) => {
    e.preventDefault();
    const t = cT.value.trim();
    if ((!t && !pend) || busy || (auth.role === "a" && !cur)) return;
    busy = true;
    showE("");
    try {
      const chat = cur,
        session = auth,
        r = await api("send", { cid: cur, t, photo: pend });
      if (session !== auth || chat !== cur) {
        busy = false;
        return;
      }
      cT.value = "";
      clearPhoto();
      sync({ msgs: [r.msg] });
      cm.scrollTop = cm.scrollHeight;
      if (auth.role === "a") loadList();
    } catch (x) {
      fail(x);
    }
    busy = false;
    cT.focus();
  };
  cT.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $("#cc").requestSubmit();
    }
  });
  /* фото: сжимаем до 1600px JPEG прямо в браузере */
  function clearPhoto() {
    pend = null;
    $("#cPv").hidden = true;
    $("#cF").value = "";
  }
  $("#cPx").onclick = clearPhoto;
  $("#cF").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    showE("");
    try {
      const bm = await createImageBitmap(f),
        k = Math.min(1, 1600 / Math.max(bm.width, bm.height)),
        c = document.createElement("canvas");
      c.width = Math.round(bm.width * k);
      c.height = Math.round(bm.height * k);
      c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
      pend = c.toDataURL("image/jpeg", 0.82);
      $("#cPv img").src = pend;
      $("#cPv").hidden = false;
    } catch {
      clearPhoto();
      showE("Не удалось обработать фото. Выберите файл JPG, PNG или WebP.");
    }
  };
  if (auth) loop();

  cp.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const items = [...cp.querySelectorAll("button,input,select,textarea,a[href]")].filter(
      (el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length,
    );
    if (e.shiftKey && document.activeElement === items[0]) {
      e.preventDefault();
      items.at(-1)?.focus();
    }
    if (!e.shiftKey && document.activeElement === items.at(-1)) {
      e.preventDefault();
      items[0]?.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (isOpen && !cp.contains(e.target) && !e.target.closest("#cbtn,#adminLink,[data-chat]")) openP(false);
  });
  for (const id of ["vReg", "vLogin", "cc", "cReq"]) {
    const f = $("#" + id),
      original = f.onsubmit;
    f.onsubmit = async (e) => {
      const b = f.querySelector("[type=submit]");
      e.preventDefault();
      if (b.disabled) return;
      const text = b.textContent;
      b.disabled = true;
      b.textContent = "Подождите…";
      try {
        await original(e);
      } finally {
        b.disabled = false;
        b.textContent = text;
      }
    };
  }
})();
