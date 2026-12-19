"use strict";
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const icon = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
const pad = (n) => String(n).padStart(2, "0");
const htmlText = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function get(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function set(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
let timeout;
function toast(text) {
  $("#toast").textContent = text;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($("#toast").textContent = ""), 3200);
}

// Navigation and saved theme
const menu = $("#menu"),
  nav = $("#nav"),
  theme = $("#theme"),
  palette = $("#palette");
function toggle(control, open) {
  control.setAttribute("aria-expanded", String(open));
  if (control === menu) nav.classList.toggle("open", open);
  else palette.hidden = !open;
}
function applyTheme(id) {
  document.documentElement.dataset.theme = id;
  $$("button", palette).forEach((b) => b.setAttribute("aria-pressed", b.dataset.theme === id));
}
applyTheme(document.documentElement.dataset.theme || "beige");
theme.onclick = () => {
  toggle(menu, false);
  toggle(theme, palette.hidden);
};
palette.onclick = (e) => {
  const id = e.target.closest("button")?.dataset.theme;
  if (!id) return;
  applyTheme(id);
  set("eb-theme", id);
  toggle(theme, false);
  theme.focus();
};
menu.onclick = () => {
  toggle(menu, !nav.classList.contains("open"));
  if (nav.classList.contains("open")) $("a", nav).focus({ preventScroll: true });
};
document.addEventListener("click", (e) => {
  if (!e.target.closest(".theme")) toggle(theme, false);
  if (!e.target.closest("#menu")) toggle(menu, false);
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest("header")) toggle(menu, false);
  if (!e.target.closest(".theme")) toggle(theme, false);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!palette.hidden) {
    toggle(theme, false);
    theme.focus();
  }
  if (nav.classList.contains("open")) {
    toggle(menu, false);
    menu.focus();
  }
});
matchMedia("(max-width:980px)").onchange = () => toggle(menu, false);
const navItems = $$("a", nav);
function currentSection() {
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const active = atEnd
    ? $('a[href="#kontakty"]', nav)
    : navItems.find((a) => {
        const rect = $(a.hash).getBoundingClientRect();
        return rect.top <= innerHeight * 0.35 && rect.bottom > innerHeight * 0.35;
      });
  for (const a of navItems) {
    if (a === active) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  }
}
window.addEventListener("scroll", currentSection, { passive: true });
currentSection();

// Photography
const categories = [
  "Роспись стен",
  "Барельефы",
  "Горельефы",
  "Декоративная отделка",
  "Индивидуальные проекты",
  "Каллиграфия",
];
const order = [13, 2, 6, 3, 19, 8, 10, 16, 0, 1, 7, 4, 5, 12, 20, 14, 11, 9, 17, 18, 15];
const feature = [6, 13, 2, 10];
const viewer = $("#viewer"),
  fm = $("#fm"),
  ready = $("#ready"),
  gallery = $("#gallery");
const stored = get("eb-favorites", []);
const saved = new Set(Array.isArray(stored) ? stored.filter((id) => order.includes(id)) : []);
const photo = (id, full = false) => {
  const w = works[id];
  return `<img class="pending" width="${w.width}" height="${w.height}" src="${full ? w.src : "thumb/" + id + ".webp"}" alt="${htmlText(w.title)}" decoding="async" loading="${full ? "eager" : "lazy"}">`;
};
function loaded(img) {
  if (!img.closest(".photo")) return;
  img.classList.remove("pending");
  const box = img.closest(".photo");
  if (!img.naturalWidth && img.src.includes("/thumb/")) {
    const id = parseInt(img.src.split("/").at(-1));
    if (works[id]) {
      img.src = works[id].src;
      return;
    }
  }
  box.classList.toggle("broken", !img.naturalWidth);
  img.hidden = !img.naturalWidth;
}
for (const type of ["load", "error"])
  document.addEventListener(
    type,
    (e) => {
      if (e.target instanceof HTMLImageElement) loaded(e.target);
    },
    true,
  );
if ($(".cover img").complete) loaded($(".cover img"));
document.addEventListener(
  "click",
  (e) => {
    const img = e.target.closest(".broken")?.querySelector("img");
    if (!img) return;
    e.stopPropagation();
    img.hidden = false;
    img.classList.add("pending");
    img.parentElement.classList.remove("broken");
    img.src = img.src;
  },
  true,
);
function swipe(element, step) {
  let start;
  element.addEventListener(
    "touchstart",
    (e) => {
      start = e.touches.length === 1 ? e.touches[0] : null;
    },
    { passive: true },
  );
  element.addEventListener(
    "touchend",
    (e) => {
      if (!start) return;
      const t = e.changedTouches[0],
        dx = t.clientX - start.clientX,
        dy = t.clientY - start.clientY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
      start = null;
    },
    { passive: true },
  );
}
let slide = 0;
function moveSlide(offset) {
  slide = (slide + offset + feature.length) % feature.length;
  const id = feature[slide];
  $(".cover").classList.remove("broken");
  $(".cover").innerHTML = photo(id, true);
  $(".cover").setAttribute("aria-label", "Увеличить работу — " + works[id].title);
  $("#num").textContent = pad(slide + 1);
  $("#slideName").textContent = works[id].title;
  $(".counter").style.setProperty("--progress", ((slide + 1) / feature.length) * 100 + "%");
}
$(".showcase .prev").onclick = () => moveSlide(-1);
$(".showcase .next").onclick = () => moveSlide(1);
$(".cover").onclick = () => openPhotos(feature, slide);
swipe($(".cover"), moveSlide);

let category = -1,
  limit = 6,
  selected = [];
const filters = $("#filters");
filters.innerHTML = [-1, 0, 1, 3, 5, 4]
  .map((i) => `<button data-filter="${i}" aria-controls="gallery">${categories[i] || "Все работы"}</button>`)
  .join("");
$("#total").textContent = order.length;
function render() {
  selected = order.filter(
    (id) => category === -1 || (category === -2 ? saved.has(id) : works[id].service === category),
  );
  const ids = selected.slice(0, limit);
  gallery.innerHTML = ids
    .map(
      (id) => `<article class="card">
    <button type="button" class="tile" aria-haspopup="dialog" data-show="${id}">
    <span class="photo">${photo(id)}</span>
    <strong>${htmlText(works[id].title)}</strong><small>${categories[works[id].service]}</small></button>
    <button class="icon save" data-save="${id}" aria-pressed="${saved.has(id)}" aria-label="В избранное — ${htmlText(works[id].title)}">${icon("heart")}</button></article>`,
    )
    .join("");
  $("#count").textContent = ids.length ? "Показано " + ids.length + " из " + selected.length : "";
  $("#empty").hidden = ids.length > 0;
  $("#more").hidden = ids.length === selected.length;
  $("#saved").setAttribute("aria-pressed", category === -2);
  $("#useSaved").hidden = category !== -2 || !ids.length;
  $$("button", filters).forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.filter) === category));
}
function switchTo(n) {
  category = n;
  limit = 6;
  render();
}
filters.onclick = (e) => {
  if (!e.target.closest("button")) return;
  switchTo(Number(e.target.dataset.filter));
  e.target.scrollIntoView({ block: "nearest", inline: "nearest" });
};
$("#saved").onclick = () => {
  switchTo(category === -2 ? -1 : -2);
  filters.scrollLeft = 0;
};
$("#all").onclick = () => {
  switchTo(-1);
  $("button", filters).focus();
};
$("#more").onclick = () => {
  const next = limit;
  limit += 6;
  render();
  $$(".tile")[next]?.focus({ preventScroll: true });
  $$(".tile")[next]?.scrollIntoView({ block: "nearest" });
};
function refreshSaved() {
  $("#savedCount").textContent = saved.size || "";
  $("#saved").setAttribute("aria-label", "Избранное, работ: " + saved.size);
  $("#examples").hidden = !saved.size;
  $("#chosen").innerHTML = [...saved]
    .map(
      (id) =>
        `<button type="button" data-remove="${id}" aria-label="Убрать из избранного — ${htmlText(works[id].title)}"><img loading="lazy" src="thumb/${id}.webp" alt="">${icon("cross")}</button>`,
    )
    .join("");
  $$(".save").forEach((b) => b.setAttribute("aria-pressed", saved.has(+b.dataset.save)));
  if (category === -2) render();
  set("eb-favorites", JSON.stringify([...saved]));
}
function toggleSaved(id) {
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  refreshSaved();
  if (!viewer.open) toast(saved.has(id) ? "Работа добавлена в избранное" : "Работа удалена из избранного");
}
gallery.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.show) openPhotos(selected, selected.indexOf(+b.dataset.show));
  else {
    const idx = $$(".save").indexOf(b);
    toggleSaved(+b.dataset.save);
    if (!b.isConnected) ($$(".save")[idx] || $(".save") || $("#all")).focus({ preventScroll: true });
  }
};
$("#chosen").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  toggleSaved(+b.dataset.remove);
  ($("#chosen button") || fm.elements.details).focus({ preventScroll: true });
};
render();
refreshSaved();

// Lightbox
let group = [],
  index = 0,
  service = null;
function showImage(delta = 0) {
  index = (index + delta + group.length) % group.length;
  const id = group[index],
    w = works[id];
  $("#picture").classList.remove("broken");
  $("#picture").innerHTML = photo(id, true);
  $("#position").textContent = pad(index + 1) + " / " + pad(group.length);
  $("#caption").textContent = w.title;
  $("#category").textContent = service == null ? categories[w.service] : services[service].title;
  $("#savePhoto").setAttribute("aria-pressed", saved.has(id));
  $$(".stage button").forEach((b) => (b.disabled = group.length < 2));
}
function openPhotos(ids, start, svc = null) {
  group = ids.slice();
  index = start;
  service = svc;
  showImage();
  viewer.showModal();
}
$("#savePhoto").onclick = () => {
  toggleSaved(group[index]);
  $("#savePhoto").setAttribute("aria-pressed", saved.has(group[index]));
};
$("#close").onclick = () => viewer.close();
viewer.onclick = (e) => {
  const r = viewer.getBoundingClientRect();
  if (
    e.target === viewer &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    viewer.close();
};
$(".stage .prev").onclick = () => showImage(-1);
$(".stage .next").onclick = () => showImage(1);
viewer.onkeydown = (e) => {
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    showImage(e.key === "ArrowRight" ? 1 : -1);
  }
};
swipe($("#picture"), showImage);
function edit() {
  fm.hidden = false;
  ready.hidden = true;
}
function requestProject(svc) {
  edit();
  if (svc != null) fm.elements.service.value = services[svc].option;
  location.hash = "zayavka";
  $("#zayavka").scrollIntoView();
}
$("#similar").onclick = () => {
  const id = group[index];
  viewer.close();
  saved.add(id);
  refreshSaved();
  fm.elements.include.checked = true;
  requestProject(service ?? works[id].service);
};
$("#useSaved").onclick = () => {
  edit();
  fm.elements.include.checked = true;
};

// Service list
$("#services").innerHTML = services
  .map((s, i) => {
    fm.elements.service.add(new Option(s.option));
    return `<details name="services" ${i === 0 ? "open" : ""}>
  <summary><small>${pad(i + 1)}</small><h3>${htmlText(s.title)}</h3><span class="price">${htmlText(s.price)}</span><span class="circle icon" aria-hidden="true"></span></summary>
  <div class="detail"><button class="example photo" aria-label="${s.photos.length > 1 ? s.photos.length + " фото" : "Увеличить"} — ${htmlText(s.title)}" aria-haspopup="dialog" data-example="${i}">${photo(s.photos[0])}<span>${s.photos.length > 1 ? s.photos.length + " фото" : "Увеличить"}</span></button>
  <div><p>${htmlText(s.description)}</p><button class="text-link under" data-order="${i}">Заказать ${icon("out")}</button></div></div></details>`;
  })
  .join("");
$("#services").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.example) {
    const i = +b.dataset.example;
    openPhotos(services[i].photos, 0, i);
  } else requestProject(+b.dataset.order);
};
$$("details").forEach((d) =>
  d.addEventListener("toggle", () => {
    if (
      d.open &&
      d.contains(document.activeElement) &&
      d.getBoundingClientRect().top < $("header").offsetHeight
    )
      d.scrollIntoView();
  }),
);

// Contact links and the two-step project form
const wa = "https://wa.me/" + CONFIG.whatsapp;
const formatPhone = (n) => "+" + n.replace(/^(\d)(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3-$4-$5");
const contacts = [
  ["WhatsApp", formatPhone(CONFIG.whatsapp), wa + "?text=" + encodeURIComponent(CONFIG.waText)],
  ["Instagram", "@" + CONFIG.instagram, CONFIG.instagramUrl],
  ["Почта", CONFIG.email, "mailto:" + CONFIG.email],
  ["Телефон", CONFIG.phone, "tel:" + CONFIG.phone],
];
$("#links").innerHTML = contacts
  .filter((c) => c[1])
  .map(
    ([label, value, href]) =>
      `<a href="${htmlText(href)}" ${href.startsWith("https") ? 'target="_blank" rel="noopener"' : ""}><small>${label}</small>${htmlText(value)}${icon("out")}</a>`,
  )
  .join("");
$("[data-wa]").href = contacts[0][2];
$("[data-wa]").target = "_blank";
$("[data-wa]").rel = "noopener";
$("[data-ig]").href = CONFIG.instagramUrl;
$("#year").textContent = new Date().getFullYear();
const msg = $("#message"),
  mail = $("#sendMail"),
  send = $("#sendWa"),
  statusLine = $("#status");
function updateLinks() {
  const t = msg.value.trim();
  const subject =
    "?subject=" +
    encodeURIComponent("Заявка с сайта ELIZA B. — " + fm.elements.namedItem("name").value.trim());
  const url = "mailto:" + CONFIG.email + subject + "&body=" + encodeURIComponent(t.replace(/\n/g, "\r\n"));
  mail.href = url.length > 7800 ? "mailto:" + CONFIG.email + subject : url;
  send.href = wa + "?text=" + encodeURIComponent(t);
  statusLine.textContent =
    url.length > 7800
      ? "Для письма скопируйте длинный текст и вставьте его вручную."
      : !t
        ? "Введите текст сообщения."
        : "";
  for (const a of [mail, send]) if (!t) a.removeAttribute("href");
}
msg.oninput = updateLinks;
$("#copy").onclick = async () => {
  if (!msg.value.trim()) return;
  let copied = false;
  try {
    await navigator.clipboard.writeText(msg.value);
    copied = true;
  } catch {
    msg.select();
    try {
      copied = document.execCommand("copy");
    } catch {}
  }
  statusLine.textContent = copied ? "Текст скопирован" : "Выделите текст и скопируйте вручную.";
};
$("#back").onclick = () => {
  edit();
  fm.elements.namedItem("name").focus();
};
function error(input, text) {
  const label = input.closest("label");
  label.querySelector(".error")?.remove();
  input.removeAttribute("aria-describedby");
  input.setAttribute("aria-invalid", String(!!text));
  if (!text) return;
  const node = document.createElement("span");
  node.className = "error";
  node.id = "error-" + input.name;
  node.setAttribute("role", "alert");
  node.textContent = text;
  label.append(node);
  input.setAttribute("aria-describedby", node.id);
}
fm.oninput = (e) => {
  if (e.target.getAttribute("aria-invalid") === "true") error(e.target, "");
  if (e.target.name === "via") {
    fm.elements.email.required = e.target.value === "Email";
    error(fm.elements.email, "");
  }
};
fm.onsubmit = (e) => {
  e.preventDefault();
  const data = new FormData(fm),
    v = (k) => String(data.get(k) || "").trim();
  const phone = v("phone"),
    email = v("email");
  error(fm.elements.namedItem("name"), v("name").length < 2 ? "Укажите имя" : "");
  error(
    fm.elements.phone,
    /^\+?[\d\s()-]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, ""))
      ? ""
      : "Проверьте номер телефона",
  );
  error(
    fm.elements.email,
    email
      ? !fm.elements.email.validity.valid || !/^\S+@\S+\.\S+$/.test(email)
        ? "Проверьте адрес почты"
        : ""
      : v("via") === "Email"
        ? "Укажите почту для ответа"
        : "",
  );
  error(fm.elements.agree, data.has("agree") ? "" : "Нужно согласие для связи по заявке");
  const first = $("[aria-invalid=true]", fm);
  if (first) {
    first.focus();
    first.scrollIntoView({ block: "center" });
    return;
  }
  const lines = [
    `Здравствуйте! Меня зовут ${v("name")}. Хочу обсудить оформление интерьера (ELIZA B.).`,
    "",
    "Услуга: " + v("service"),
    "Помещение: " + v("room"),
    "Площадь: " + v("area"),
  ];
  if (v("details")) lines.push("", "О проекте:", v("details"));
  if (saved.size && data.has("include"))
    lines.push(
      "",
      "Работы из портфолио, которые мне понравились:",
      ...[...saved].map((id) => "• " + works[id].title),
    );
  lines.push("", "Телефон: " + phone);
  if (email) lines.push("Email: " + email);
  lines.push("Удобнее связаться: " + v("via"));
  msg.value = lines.join("\n");
  updateLinks();
  fm.hidden = true;
  ready.hidden = false;
  ready.focus({ preventScroll: true });
  ready.scrollIntoView({ block: "start" });
};
