/**
 * Вебдодаток інтернет-провайдера «ЮТім» (UTeam ISP Portal & CRM)
 * Функціонал:
 * - Навігація між екранами (SPA-маршрутизація без перезавантаження сторінки + підтримка URL-хешів)
 * - Каталог тарифних планів B2C/B2B та інтерактивний калькулятор підключення
 * - Реєстрація абонентських та корпоративних заявок із валідацією та збереженням у localStorage
 * - Перевірка покриття вулиць м. Івано-Франківськ, live-статус вузлів та аналізатор оптичного сигналу GPON (OPM)
 * - Авторизація користувачів (Абонент / Інженер ЮТім), фільтрація, зміна статусів та експорт у JSON/CSV
 */

const STORAGE_KEY = "uteam_isp_orders_v1";
const AUTH_KEY = "uteam_isp_auth_v1";

const TARIFFS = [
  {
    id: "b2c-100",
    category: "b2c",
    badge: "Для квартир (FTTB)",
    title: "Базовий 100",
    speed: "100 Мбіт/с",
    price: "220 грн/міс",
    featured: false,
    features: [
      "Симетричний канал 100 Мбіт/с",
      "Безлімітний трафік без обмежень",
      "Підтримка IPv4 та IPv6",
      "Цілодобова підтримка NOC 24/7"
    ]
  },
  {
    id: "b2c-300",
    category: "b2c",
    badge: "Популярний вибір",
    title: "Оптимальний 300",
    speed: "300 Мбіт/с",
    price: "290 грн/міс",
    featured: true,
    features: [
      "Швидкість до 300 Мбіт/с",
      "Оптимально для 4K-відео та онлайн-ігор",
      "Допомога у налаштуванні Wi-Fi 5/6",
      "Резервне живлення вузлів зв’язку"
    ]
  },
  {
    id: "b2c-1000",
    category: "b2c",
    badge: "Приватний сектор / GPON",
    title: "Гігабіт GPON",
    speed: "1000 Мбіт/с",
    price: "390 грн/міс",
    featured: false,
    features: [
      "Оптоволокно безпосередньо у дім (FTTH)",
      "Енергонезалежний інтернет при живленні ONU",
      "Термінал ONU Gigabit у комплекті",
      "Пріоритетне сервісне обслуговування"
    ]
  },
  {
    id: "b2b-500",
    category: "b2b",
    badge: "Для юридичних осіб (B2B)",
    title: "Бізнес Офіс 500",
    speed: "500 Мбіт/с",
    price: "750 грн/міс",
    featured: false,
    features: [
      "Виділена статична IPv4-адреса включена",
      "Гарантована смуга пропускання (SLA)",
      "Налаштування корпоративного Wi-Fi (VLAN)",
      "Офіційні акти виконаних робіт та ПДВ"
    ]
  }
];

const INITIAL_ORDERS = [
  {
    id: "UT-2026-101",
    date: "2026-11-26",
    clientCategory: "Юридична особа / ФОП",
    name: "ТОВ «Прикарпаття-Логістик»",
    phone: "+380 (67) 412-88-10",
    district: "Центр (вул. Незалежності / Галицька)",
    address: "вул. Незалежності, 48, оф. 304",
    type: "Підключення юридичної особи (B2B + Wi-Fi)",
    tariff: "Бізнес B2B 500 Мбіт/с + Static IP (750 грн/міс)",
    status: "Виконано",
    comment: "Встановлено MikroTik hAP ax3, налаштовано VLAN 10 (офіс) та VLAN 20 (гості)."
  },
  {
    id: "UT-2026-102",
    date: "2026-12-03",
    clientCategory: "Фізична особа",
    name: "Мельник Тарас Ігорович",
    phone: "+380 (50) 934-21-05",
    district: "Приватний сектор (Крихівці / Вовчинець / Угорники)",
    address: "с. Крихівці, вул. Вербова, 19",
    type: "Підключення GPON (Приватний сектор)",
    tariff: "Гігабіт GPON 1000 Мбіт/с (390 грн/міс)",
    status: "Виконано",
    comment: "Прокладено оптичний дроп-кабель FTTH, сигнал на ONU: -17.4 дБм."
  },
  {
    id: "UT-2026-103",
    date: "2026-12-11",
    clientCategory: "Юридична особа / ФОП",
    name: "Кав’ярня «Франко Кава» (ФОП Дем’янчук)",
    phone: "+380 (97) 551-09-33",
    district: "БАМ (вул. Мазепи / Довженка)",
    address: "вул. Гетьмана Мазепи, 164",
    type: "Підключення юридичної особи (B2B + Wi-Fi)",
    tariff: "Бізнес B2B 500 Мбіт/с + Static IP (750 грн/міс)",
    status: "В роботі",
    comment: "Потрібна статична IP для терміналу оплати, відеореєстратора та гостьовий Wi-Fi."
  },
  {
    id: "UT-2026-104",
    date: "2026-12-14",
    clientCategory: "Фізична особа",
    name: "Савчук Олена Петрівна",
    phone: "+380 (63) 208-77-41",
    district: "Пасічна",
    address: "вул. Галицька, 118, кв. 54",
    type: "Налаштування Wi-Fi мережі",
    tariff: "Оптимальний 300 Мбіт/с (290 грн/міс)",
    status: "Нова",
    comment: "Заміна старого роутера на дводіапазонний Wi-Fi 6."
  }
];

const COVERAGE_STREETS = [
  { key: "незалежності", name: "вул. Незалежності", tech: "GPON + FTTB (до 1 Гбіт/с)", olt: "OLT-Center-01 (резерв АКБ 72 год)" },
  { key: "галицька", name: "вул. Галицька", tech: "GPON + FTTB (до 1 Гбіт/с)", olt: "OLT-Pasichna-02 (резерв АКБ 48 год)" },
  { key: "мазепи", name: "вул. Гетьмана Мазепи", tech: "GPON + FTTB (до 1 Гбіт/с)", olt: "OLT-BAM-01 (резерв АКБ 72 год)" },
  { key: "крихівці", name: "с. Крихівці (приватний сектор)", tech: "FTTH GPON (до 1 Гбіт/с)", olt: "OLT-Krykhivtsi-01 (резерв генератор)" },
  { key: "вовчинець", name: "с. Вовчинець (приватний сектор)", tech: "FTTH GPON (до 1 Гбіт/с)", olt: "OLT-Vovchynets-01 (резерв генератор)" },
  { key: "івасюка", name: "вул. Володимира Івасюка", tech: "GPON + FTTB (до 1 Гбіт/с)", olt: "OLT-Kaskad-03 (резерв АКБ 48 год)" },
  { key: "чорновола", name: "вул. В’ячеслава Чорновола", tech: "GPON + FTTB (до 1 Гбіт/с)", olt: "OLT-Center-02 (резерв АКБ 72 год)" }
];

const NETWORK_NODES = [
  { name: "Core-Router MikroTik CCR2116", latency: "1.2 мс", status: "Online" },
  { name: "GPON OLT-Center-01 (Івано-Франківськ)", latency: "2.4 мс", status: "Online" },
  { name: "GPON OLT-Pasichna-02 (Пасічна)", latency: "3.1 мс", status: "Online" },
  { name: "GPON OLT-Krykhivtsi-01 (Приватний сектор)", latency: "3.8 мс", status: "Online" },
  { name: "Billing & RADIUS Server «ЮТім»", latency: "1.5 мс", status: "Online" }
];

// ==================== Стан додатку ====================
let orders = loadOrders();
let authState = loadAuth();

function loadOrders() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_ORDERS));
      return [...INITIAL_ORDERS];
    }
    return JSON.parse(raw);
  } catch (e) {
    return [...INITIAL_ORDERS];
  }
}

function saveOrders() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
  } catch (e) {
    // Ігноруємо помилку квоти у приватному режимі браузера
  }
}

function loadAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? JSON.parse(raw) : { loggedIn: false, role: "guest", login: "" };
  } catch (e) {
    return { loggedIn: false, role: "guest", login: "" };
  }
}

function saveAuth() {
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify(authState));
  } catch (e) {
    // Ігноруємо помилку доступу до localStorage
  }
}

function showToast(message) {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

// ==================== Навігація між екранами ====================
function switchView(viewName, updateHash = true) {
  const allowedViews = ["home", "request", "diagnostics", "cabinet"];
  const safeView = allowedViews.includes(viewName) ? viewName : "home";

  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const target = document.getElementById(`view-${safeView}`);
  if (target) {
    target.classList.add("active");
  }

  document.querySelectorAll(".nav__link").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === safeView);
  });

  const mainNav = document.getElementById("mainNav");
  if (mainNav) {
    mainNav.classList.remove("open");
  }

  if (updateHash && window.location.hash !== `#${safeView}`) {
    history.replaceState(null, "", `#${safeView}`);
  }

  window.scrollTo({ top: 0, behavior: "smooth" });

  if (safeView === "cabinet") {
    renderCrm();
  }
}

document.querySelectorAll("[data-view]").forEach(btn => {
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    switchView(btn.dataset.view);
  });
});

window.addEventListener("hashchange", () => {
  const hashView = window.location.hash.replace("#", "");
  if (hashView) {
    switchView(hashView, false);
  }
});

const burgerBtn = document.getElementById("burgerBtn");
if (burgerBtn) {
  burgerBtn.addEventListener("click", () => {
    const nav = document.getElementById("mainNav");
    const isOpen = nav.classList.toggle("open");
    burgerBtn.setAttribute("aria-expanded", String(isOpen));
  });
}

// Темна / світла тема
const themeToggleBtn = document.getElementById("themeToggle");
if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    document.body.classList.toggle("dark-theme");
    const isDark = document.body.classList.contains("dark-theme");
    try {
      localStorage.setItem("uteam_theme", isDark ? "dark" : "light");
    } catch (e) {}
  });
}

try {
  if (localStorage.getItem("uteam_theme") === "dark") {
    document.body.classList.add("dark-theme");
  }
} catch (e) {}

// ==================== Рендер тарифів та калькулятор ====================
function renderTariffs(filter = "all") {
  const grid = document.getElementById("tariffsGrid");
  if (!grid) return;
  const filtered = filter === "all" ? TARIFFS : TARIFFS.filter(t => t.category === filter);
  grid.innerHTML = filtered.map(t => `
    <article class="tariff-card ${t.featured ? "tariff-card--featured" : ""}">
      <div>
        <span class="badge badge--blue">${t.badge}</span>
        <div class="tariff-card__speed">${t.speed}</div>
        <h3>${t.title}</h3>
        <div class="tariff-card__price">${t.price}</div>
        <ul>
          ${t.features.map(f => `<li>${f}</li>`).join("")}
        </ul>
      </div>
      <button type="button" class="btn btn--primary btn--full" onclick="selectTariffForOrder('${t.title} ${t.speed} (${t.price})', '${t.category}')">
        Підключити тариф
      </button>
    </article>
  `).join("");
}

window.selectTariffForOrder = function(tariffLabel, category) {
  switchView("request");
  const catSelect = document.getElementById("reqClientCategory");
  const typeSelect = document.getElementById("reqType");
  if (category === "b2b") {
    catSelect.value = "Юридична особа / ФОП";
    typeSelect.value = "Підключення юридичної особи (B2B + Wi-Fi)";
  } else {
    catSelect.value = "Фізична особа";
  }
  showToast(`Обрано тариф: ${tariffLabel}`);
};

document.querySelectorAll("#tariffFilter .pill").forEach(pill => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#tariffFilter .pill").forEach(p => p.classList.remove("active"));
    pill.classList.add("active");
    renderTariffs(pill.dataset.filter);
  });
});

function updateCalculator() {
  const clientType = document.getElementById("calcClientType").value;
  const speed = document.getElementById("calcSpeed").value;
  const addRouter = document.getElementById("calcRouter").checked;
  const addStaticIp = document.getElementById("calcStaticIp").checked;

  const monthlyMap = { "100": 220, "300": 290, "1000": 390, "b2b_500": 750 };
  let monthly = monthlyMap[speed] || 290;
  if (addStaticIp) monthly += 60;

  let once = clientType === "b2c_private" ? 500 : (clientType === "b2b_office" ? 600 : 100);
  if (addRouter) once += 1250;

  document.getElementById("calcMonthly").textContent = `${monthly} грн/міс`;
  document.getElementById("calcOnce").textContent = `${once} грн`;
}

["calcClientType", "calcSpeed", "calcRouter", "calcStaticIp"].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("change", updateCalculator);
});

const applyCalcBtn = document.getElementById("applyCalcBtn");
if (applyCalcBtn) {
  applyCalcBtn.addEventListener("click", () => {
    const clientType = document.getElementById("calcClientType").value;
    const addRouter = document.getElementById("calcRouter").checked;
    const addStaticIp = document.getElementById("calcStaticIp").checked;

    switchView("request");
    if (clientType === "b2b_office") {
      document.getElementById("reqClientCategory").value = "Юридична особа / ФОП";
      document.getElementById("reqType").value = "Підключення юридичної особи (B2B + Wi-Fi)";
    } else if (clientType === "b2c_private") {
      document.getElementById("reqClientCategory").value = "Фізична особа";
      document.getElementById("reqType").value = "Підключення GPON (Приватний сектор)";
    } else {
      document.getElementById("reqClientCategory").value = "Фізична особа";
      document.getElementById("reqType").value = "Підключення квартири (FTTB / GPON)";
    }

    const notes = [];
    if (addRouter) notes.push("Потрібен Wi-Fi 6 роутер з налаштуванням");
    if (addStaticIp) notes.push("Підключити статичну IPv4-адресу");
    document.getElementById("reqComment").value = notes.join("; ");
    showToast("Параметри з калькулятора перенесено у форму заявки");
  });
}

// ==================== Реєстрація нової заявки ====================
const reqDateInput = document.getElementById("reqDate");
if (reqDateInput) {
  reqDateInput.value = new Date().toISOString().split("T")[0];
}

const orderForm = document.getElementById("orderForm");
if (orderForm) {
  orderForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("reqName").value.trim();
    const phone = document.getElementById("reqPhone").value.trim();
    const address = document.getElementById("reqAddress").value.trim();
    const date = document.getElementById("reqDate").value;

    if (!name || !phone || !address || !date) {
      showToast("Будь ласка, заповніть усі обов’язкові поля (*)");
      return;
    }

    const nextNum = 100 + orders.length + 1;
    const newOrder = {
      id: `UT-2026-${nextNum}`,
      date,
      clientCategory: document.getElementById("reqClientCategory").value,
      name,
      phone,
      district: document.getElementById("reqDistrict").value,
      address,
      type: document.getElementById("reqType").value,
      tariff: document.getElementById("reqTariff").value,
      status: "Нова",
      comment: document.getElementById("reqComment").value.trim() || "Без додаткових приміток"
    };

    orders.unshift(newOrder);
    saveOrders();

    document.getElementById("lastOrderPreview").innerHTML = `
      <strong>Заявку № ${newOrder.id} успішно створено!</strong><br />
      Клієнт: ${newOrder.name} (${newOrder.address}). Наряд передано в обробку монтажній бригаді.
    `;
    showToast(`Заявку ${newOrder.id} зареєстровано!`);
    e.target.reset();
    if (reqDateInput) {
      reqDateInput.value = new Date().toISOString().split("T")[0];
    }
  });
}

// ==================== Діагностика та перевірка покриття ====================
function renderNodesStatus() {
  const list = document.getElementById("nodesStatusList");
  if (!list) return;
  list.innerHTML = NETWORK_NODES.map(n => `
    <div class="node-item">
      <div>
        <strong>${n.name}</strong>
        <div class="muted" style="font-size:0.8rem;">Затримка RTT: ${n.latency}</div>
      </div>
      <span class="badge badge--green">${n.status}</span>
    </div>
  `).join("");
}

const checkCoverageBtn = document.getElementById("checkCoverageBtn");
if (checkCoverageBtn) {
  checkCoverageBtn.addEventListener("click", () => {
    const q = document.getElementById("streetSearchInput").value.trim().toLowerCase();
    const resBox = document.getElementById("coverageResult");
    if (!q) {
      resBox.innerHTML = "Введіть назву вулиці для пошуку в базі покриття «ЮТім».";
      return;
    }
    const found = COVERAGE_STREETS.find(s => q.includes(s.key) || s.name.toLowerCase().includes(q));
    if (found) {
      resBox.innerHTML = `
        <strong>✓ Адреса в зоні покриття «ЮТім»: ${found.name}</strong><br />
        Доступна технологія: <b>${found.tech}</b><br />
        Вузол підключення: ${found.olt}
      `;
    } else {
      resBox.innerHTML = `
        <strong>Уточнення технічної можливості для «${q}»:</strong><br />
        Магістральна мережа проходить поруч. Залиште заявку на сайті — інженер перевірить найближчу оптичну муфту GPON.
      `;
    }
  });
}

const analyzeOpmBtn = document.getElementById("analyzeOpmBtn");
if (analyzeOpmBtn) {
  analyzeOpmBtn.addEventListener("click", () => {
    const val = parseFloat(document.getElementById("opmInput").value);
    const box = document.getElementById("opmResult");
    if (isNaN(val)) return;

    box.className = "opm-box";
    if (val >= -22.0 && val <= -8.0) {
      box.classList.add("opm-ok");
      box.innerHTML = `<strong>Показник: ${val} дБм — НОРМА (Оптимальний рівень)</strong><br />Сигнал відповідає стандарту ITU-T G.984. Лінія готова до роботи на швидкості 1 Гбіт/с.`;
    } else if (val >= -25.5 && val < -22.0) {
      box.classList.add("opm-warn");
      box.innerHTML = `<strong>Показник: ${val} дБм — ДОПУСТИМО (Межовий рівень)</strong><br />Рекомендується очистити оптичний конектор SC/UPC або перевірити радіус вигину патчкорду.`;
    } else {
      box.classList.add("opm-bad");
      box.innerHTML = `<strong>Показник: ${val} дБм — КРИТИЧНИЙ РІВЕНЬ СИГНАЛУ</strong><br />Високе загасання або надмірна потужність. Необхідна перевірка зварного з’єднання або оптичного сплітера.`;
    }
  });
}

// ==================== Авторизація та CRM ====================
const authModal = document.getElementById("authModal");
const authHeaderBtn = document.getElementById("authHeaderBtn");

function updateAuthUI() {
  const roleDesc = document.getElementById("roleDescription");
  if (!authHeaderBtn || !roleDesc) return;
  if (authState.loggedIn) {
    const roleLabel = authState.role === "engineer" ? "Інженер ЮТім" : "Абонент";
    authHeaderBtn.textContent = `${roleLabel} (Вийти)`;
    roleDesc.textContent = authState.role === "engineer"
      ? `Авторизовано: ${authState.login} (Роль: Інженер монтажної бригади — повний доступ до зміни статусів нарядів).`
      : `Авторизовано: ${authState.login} (Роль: Абонент — режим перегляду статусу власних заявок).`;
  } else {
    authHeaderBtn.textContent = "Увійти";
    roleDesc.textContent = "Режим перегляду: Гість. Увійдіть як «Інженер ЮТім» для зміни статусів заявок та керування нарядами.";
  }
}

if (authHeaderBtn) {
  authHeaderBtn.addEventListener("click", () => {
    if (authState.loggedIn) {
      authState = { loggedIn: false, role: "guest", login: "" };
      saveAuth();
      updateAuthUI();
      renderCrm();
      showToast("Ви вийшли з облікового запису");
    } else {
      authModal.classList.add("open");
    }
  });
}

const closeAuthModalBtn = document.getElementById("closeAuthModal");
if (closeAuthModalBtn) {
  closeAuthModalBtn.addEventListener("click", () => {
    authModal.classList.remove("open");
  });
}

if (authModal) {
  authModal.addEventListener("click", (e) => {
    if (e.target === authModal) {
      authModal.classList.remove("open");
    }
  });
}

const authForm = document.getElementById("authForm");
if (authForm) {
  authForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const role = document.getElementById("authRole").value;
    const login = document.getElementById("authLogin").value.trim() || "user";
    authState = { loggedIn: true, role, login };
    saveAuth();
    authModal.classList.remove("open");
    updateAuthUI();
    renderCrm();
    showToast(`Вхід виконано (${role === "engineer" ? "Інженер ЮТім" : "Абонент"})`);
  });
}

function renderCrm() {
  const searchEl = document.getElementById("crmSearchInput");
  const statusEl = document.getElementById("crmStatusFilter");
  const catEl = document.getElementById("crmCategoryFilter");
  const kpiGrid = document.getElementById("crmKpiGrid");
  const tbody = document.getElementById("ordersTableBody");
  if (!searchEl || !statusEl || !catEl || !kpiGrid || !tbody) return;

  const search = searchEl.value.trim().toLowerCase();
  const statusFilter = statusEl.value;
  const catFilter = catEl.value;

  const total = orders.length;
  const countNew = orders.filter(o => o.status === "Нова").length;
  const countWork = orders.filter(o => o.status === "В роботі").length;
  const countDone = orders.filter(o => o.status === "Виконано").length;

  kpiGrid.innerHTML = `
    <div class="kpi-card"><span>Усього нарядів</span><strong>${total}</strong></div>
    <div class="kpi-card"><span>Нові заявки</span><strong>${countNew}</strong></div>
    <div class="kpi-card"><span>У роботі бригад</span><strong>${countWork}</strong></div>
    <div class="kpi-card"><span>Виконано включень</span><strong>${countDone}</strong></div>
  `;

  const filtered = orders.filter(o => {
    const matchStatus = statusFilter === "all" || o.status === statusFilter;
    const matchCat = catFilter === "all" || o.clientCategory === catFilter;
    const hay = `${o.id} ${o.name} ${o.address} ${o.phone} ${o.type}`.toLowerCase();
    const matchSearch = !search || hay.includes(search);
    return matchStatus && matchCat && matchSearch;
  });

  const isEngineer = authState.loggedIn && authState.role === "engineer";

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:20px;">Заявок за вказаними критеріями не знайдено.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(o => {
    const badgeClass = o.status === "Виконано" ? "badge--green" : (o.status === "В роботі" ? "badge--yellow" : "badge--blue");
    const actionsHtml = isEngineer
      ? `
        <div class="action-group">
          <button type="button" class="btn btn--ghost btn--sm" onclick="changeOrderStatus('${o.id}', 'В роботі')">В роботу</button>
          <button type="button" class="btn btn--outline btn--sm" onclick="changeOrderStatus('${o.id}', 'Виконано')">Виконано</button>
        </div>
      `
      : `<span class="muted" style="font-size:0.8rem;">Потрібен вхід інженера</span>`;

    return `
      <tr>
        <td><strong>${o.id}</strong></td>
        <td>${o.date}</td>
        <td>
          <strong>${o.name}</strong><br />
          <span class="muted" style="font-size:0.8rem;">${o.clientCategory} • ${o.phone}</span>
        </td>
        <td>
          <div>${o.type}</div>
          <span class="muted" style="font-size:0.8rem;">${o.tariff}</span>
        </td>
        <td>
          <div>${o.address}</div>
          <span class="muted" style="font-size:0.8rem;">${o.comment}</span>
        </td>
        <td><span class="badge ${badgeClass}">${o.status}</span></td>
        <td>${actionsHtml}</td>
      </tr>
    `;
  }).join("");
}

window.changeOrderStatus = function(orderId, newStatus) {
  const target = orders.find(o => o.id === orderId);
  if (!target) return;
  target.status = newStatus;
  saveOrders();
  renderCrm();
  showToast(`Статус наряду ${orderId} змінено на «${newStatus}»`);
};

["crmSearchInput", "crmStatusFilter", "crmCategoryFilter"].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener("input", renderCrm);
    el.addEventListener("change", renderCrm);
  }
});

// Експорт даних
const exportJsonBtn = document.getElementById("exportJsonBtn");
if (exportJsonBtn) {
  exportJsonBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(orders, null, 2)], { type: "application/json;charset=utf-8" });
    downloadBlob(blob, "uteam_orders_export.json");
    showToast("Реєстр заявок експортовано у JSON");
  });
}

const exportCsvBtn = document.getElementById("exportCsvBtn");
if (exportCsvBtn) {
  exportCsvBtn.addEventListener("click", () => {
    const headers = ["ID", "Дата", "Категорія", "Клієнт", "Телефон", "Район", "Адреса", "Тип робіт", "Тариф", "Статус"];
    const rows = orders.map(o => [
      o.id, o.date, o.clientCategory, o.name, o.phone, o.district, o.address, o.type, o.tariff, o.status
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(";"));
    const csvContent = "\uFEFF" + [headers.join(";"), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
    downloadBlob(blob, "uteam_orders_export.csv");
    showToast("Реєстр заявок експортовано у CSV");
  });
}

const resetDemoBtn = document.getElementById("resetDemoBtn");
if (resetDemoBtn) {
  resetDemoBtn.addEventListener("click", () => {
    orders = [...INITIAL_ORDERS];
    saveOrders();
    renderCrm();
    showToast("Демо-дані заявок відновлено");
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Ініціалізація
renderTariffs("all");
updateCalculator();
renderNodesStatus();
updateAuthUI();
renderCrm();

if (window.location.hash) {
  const initialHash = window.location.hash.replace("#", "");
  switchView(initialHash, false);
}
