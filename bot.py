import json
import logging
import os
import threading
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

import telebot
from telebot import types

# ==================== Логування ====================
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("UTeamISPBot")

BOT_TOKEN = os.environ.get("BOT_TOKEN", "").strip()
WEBAPP_URL = os.environ.get("WEBAPP_URL", "").strip()
PORT = int(os.environ.get("PORT", "10000"))
ENGINEER_PASS = os.environ.get("ENGINEER_PASS", "uteam2026")
ORDERS_FILE = "orders_data.json"

if not BOT_TOKEN:
    raise RuntimeError("Не задано змінну середовища BOT_TOKEN! Отримайте токен у @BotFather.")

bot = telebot.TeleBot(BOT_TOKEN, parse_mode="HTML")

# ==================== Дані, синхронізовані з вебпорталом UTeam ====================
TARIFFS = [
    {
        "id": "b2c-100",
        "category": "B2C (Квартири FTTB)",
        "title": "Базовий 100",
        "speed": "100 Мбіт/с",
        "price": 220,
        "desc": "Симетричний канал, безлімітний трафік, IPv4/IPv6, підтримка NOC 24/7.",
    },
    {
        "id": "b2c-300",
        "category": "B2C (Популярний вибір)",
        "title": "Оптимальний 300",
        "speed": "300 Мбіт/с",
        "price": 290,
        "desc": "Оптимально для 4K-відео та ігор, допомога з Wi-Fi 5/6, резерв вузлів.",
    },
    {
        "id": "b2c-1000",
        "category": "B2C (Приватний сектор GPON)",
        "title": "Гігабіт GPON",
        "speed": "1000 Мбіт/с",
        "price": 390,
        "desc": "Оптоволокно у дім (FTTH), енергонезалежний інтернет, термінал ONU Gigabit.",
    },
    {
        "id": "b2b-500",
        "category": "B2B (Юридичні особи / ФОП)",
        "title": "Бізнес Офіс 500",
        "speed": "500 Мбіт/с",
        "price": 750,
        "desc": "Виділена статична IPv4, гарантований канал (SLA), налаштування VLAN Wi-Fi.",
    },
]

COVERAGE_STREETS = [
    {"key": "незалежності", "name": "вул. Незалежності", "tech": "GPON + FTTB (до 1 Гбіт/с)", "olt": "OLT-Center-01 (резерв АКБ 72 год)"},
    {"key": "галицька", "name": "вул. Галицька", "tech": "GPON + FTTB (до 1 Гбіт/с)", "olt": "OLT-Pasichna-02 (резерв АКБ 48 год)"},
    {"key": "мазепи", "name": "вул. Гетьмана Мазепи", "tech": "GPON + FTTB (до 1 Гбіт/с)", "olt": "OLT-BAM-01 (резерв АКБ 72 год)"},
    {"key": "крихівці", "name": "с. Крихівці (приватний сектор)", "tech": "FTTH GPON (до 1 Гбіт/с)", "olt": "OLT-Krykhivtsi-01 (резерв генератор)"},
    {"key": "вовчинець", "name": "с. Вовчинець (приватний сектор)", "tech": "FTTH GPON (до 1 Гбіт/с)", "olt": "OLT-Vovchynets-01 (резерв генератор)"},
    {"key": "івасюка", "name": "вул. Володимира Івасюка", "tech": "GPON + FTTB (до 1 Гбіт/с)", "olt": "OLT-Kaskad-03 (резерв АКБ 48 год)"},
    {"key": "чорновола", "name": "вул. В’ячеслава Чорновола", "tech": "GPON + FTTB (до 1 Гбіт/с)", "olt": "OLT-Center-02 (резерв АКБ 72 год)"},
]

NETWORK_NODES = [
    {"name": "Core-Router MikroTik CCR2116", "latency": "1.2 мс", "status": "Online"},
    {"name": "GPON OLT-Center-01 (Івано-Франківськ)", "latency": "2.4 мс", "status": "Online"},
    {"name": "GPON OLT-Pasichna-02 (Пасічна)", "latency": "3.1 мс", "status": "Online"},
    {"name": "GPON OLT-Krykhivtsi-01 (Приватний сектор)", "latency": "3.8 мс", "status": "Online"},
    {"name": "Billing & RADIUS Server «ЮТім»", "latency": "1.5 мс", "status": "Online"},
]

INITIAL_ORDERS = [
    {
        "id": "UT-2026-101",
        "date": "2026-11-26",
        "clientCategory": "Юридична особа / ФОП",
        "name": "ТОВ «Прикарпаття-Логістик»",
        "phone": "+380 (67) 412-88-10",
        "address": "вул. Незалежності, 48, оф. 304",
        "tariff": "Бізнес B2B 500 Мбіт/с + Static IP (750 грн/міс)",
        "status": "Виконано",
    },
    {
        "id": "UT-2026-102",
        "date": "2026-12-03",
        "clientCategory": "Фізична особа",
        "name": "Мельник Тарас Ігорович",
        "phone": "+380 (50) 934-21-05",
        "address": "с. Крихівці, вул. Вербова, 19",
        "tariff": "Гігабіт GPON 1000 Мбіт/с (390 грн/міс)",
        "status": "Виконано",
    },
    {
        "id": "UT-2026-103",
        "date": "2026-12-11",
        "clientCategory": "Юридична особа / ФОП",
        "name": "Кав’ярня «Франко Кава» (ФОП Дем’янчук)",
        "phone": "+380 (97) 551-09-33",
        "address": "вул. Гетьмана Мазепи, 164",
        "tariff": "Бізнес B2B 500 Мбіт/с + Static IP (750 грн/міс)",
        "status": "В роботі",
    },
    {
        "id": "UT-2026-104",
        "date": "2026-12-14",
        "clientCategory": "Фізична особа",
        "name": "Савчук Олена Петрівна",
        "phone": "+380 (63) 208-77-41",
        "address": "вул. Галицька, 118, кв. 54",
        "tariff": "Оптимальний 300 Мбіт/с (290 грн/міс)",
        "status": "Нова",
    },
]

orders_lock = threading.Lock()
engineer_chats = set()
calc_state = {}


def load_orders():
    if not os.path.exists(ORDERS_FILE):
        save_orders(INITIAL_ORDERS)
        return list(INITIAL_ORDERS)
    try:
        with open(ORDERS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return list(INITIAL_ORDERS)


def save_orders(data):
    with open(ORDERS_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


orders_db = load_orders()


def main_keyboard():
    kb = types.ReplyKeyboardMarkup(resize_keyboard=True)
    kb.row("📡 Тарифи B2C/B2B", "🧮 Калькулятор")
    kb.row("🗺 Покриття GPON", "📶 Діагностика OPM")
    kb.row("📝 Подати заявку", "📋 Наряди CRM")
    kb.row("🖥 Вузли мережі", "🌐 Портал ЮТім")
    return kb


def portal_inline_markup():
    if not WEBAPP_URL:
        return None
    mk = types.InlineKeyboardMarkup()
    mk.add(types.InlineKeyboardButton("🌐 Відкрити вебпортал UTeam ISP", url=WEBAPP_URL))
    return mk


# ==================== Обробники команд ====================
@bot.message_handler(commands=["start", "help"])
def cmd_start(message):
    text = (
        "👋 <b>Вітаємо в офіційному Telegram-боті інтернет-провайдера «ЮТім» (UTeam ISP)!</b>\n"
        "Бот інтегрований із вебпорталом <i>UTeam ISP Portal &amp; CRM</i> (м. Івано-Франківськ).\n\n"
        "<b>Доступні команди:</b>\n"
        "• /tariffs — каталог тарифів B2C та B2B\n"
        "• /calc — калькулятор вартості підключення\n"
        "• /coverage <code>вулиця</code> — перевірка покриття GPON (напр. <code>/coverage Незалежності</code>)\n"
        "• /opm <code>дБм</code> — оцінка рівня оптичного сигналу (напр. <code>/opm -17.4</code>)\n"
        "• /order <code>ПІБ; телефон; адреса; тариф</code> — оформити заявку на підключення\n"
        "• /orders — перегляд реєстру нарядів (<code>UT-2026-XXX</code>)\n"
        "• /nodes — моніторинг магістральних вузлів мережі\n"
        "• /engineer <code>пароль</code> — режим інженера для зміни статусів нарядів"
    )
    bot.send_message(message.chat.id, text, reply_markup=main_keyboard())
    if WEBAPP_URL:
        bot.send_message(
            message.chat.id,
            "🔗 Перейти до повної вебверсії порталу та CRM:",
            reply_markup=portal_inline_markup(),
        )


@bot.message_handler(commands=["tariffs"])
@bot.message_handler(func=lambda m: m.text == "📡 Тарифи B2C/B2B")
def cmd_tariffs(message):
    lines = ["📡 <b>Актуальні тарифні плани «ЮТім» (Івано-Франківськ):</b>\n"]
    for t in TARIFFS:
        lines.append(
            f"🔹 <b>{t['title']}</b> — <b>{t['speed']}</b> ({t['price']} грн/міс)\n"
            f"   <i>{t['category']}</i>\n"
            f"   {t['desc']}\n"
        )
    lines.append("Для швидкого оформлення натисніть <b>«📝 Подати заявку»</b> або введіть /order.")
    bot.send_message(message.chat.id, "\n".join(lines), reply_markup=portal_inline_markup())


def get_calc_state(chat_id):
    if chat_id not in calc_state:
        calc_state[chat_id] = {"type": "flat", "speed": "300", "router": False, "ip": False}
    return calc_state[chat_id]


def render_calc(chat_id):
    st = get_calc_state(chat_id)
    monthly_map = {"100": 220, "300": 290, "1000": 390, "b2b_500": 750}
    once_map = {"flat": 100, "private": 500, "b2b": 600}
    type_names = {"flat": "Квартира (FTTB/GPON)", "private": "Приватний сектор (GPON)", "b2b": "Офіс / Бізнес (B2B)"}
    speed_names = {"100": "100 Мбіт/с", "300": "300 Мбіт/с", "1000": "1000 Мбіт/с", "b2b_500": "Бізнес 500 Мбіт/с"}

    monthly = monthly_map[st["speed"]] + (60 if st["ip"] else 0)
    once = once_map[st["type"]] + (1250 if st["router"] else 0)

    text = (
        "🧮 <b>Калькулятор підключення «ЮТім»:</b>\n\n"
        f"• Тип об’єкта: <b>{type_names[st['type']]}</b>\n"
        f"• Тариф / швидкість: <b>{speed_names[st['speed']]}</b>\n"
        f"• Роутер Wi-Fi 6 (+1250 грн): <b>{'Так' if st['router'] else 'Ні'}</b>\n"
        f"• Статична IPv4 (+60 грн/міс): <b>{'Так' if st['ip'] else 'Ні'}</b>\n\n"
        f"💳 Щомісячна абонплата: <b>{monthly} грн/міс</b>\n"
        f"🛠 Разове підключення та обладнання: <b>{once} грн</b>"
    )
    mk = types.InlineKeyboardMarkup()
    mk.row(
        types.InlineKeyboardButton("Квартира", callback_data="calc_type:flat"),
        types.InlineKeyboardButton("Приват. дім", callback_data="calc_type:private"),
        types.InlineKeyboardButton("Офіс B2B", callback_data="calc_type:b2b"),
    )
    mk.row(
        types.InlineKeyboardButton("100 Мбіт", callback_data="calc_spd:100"),
        types.InlineKeyboardButton("300 Мбіт", callback_data="calc_spd:300"),
        types.InlineKeyboardButton("1 Гбіт", callback_data="calc_spd:1000"),
        types.InlineKeyboardButton("B2B 500", callback_data="calc_spd:b2b_500"),
    )
    mk.row(
        types.InlineKeyboardButton(f"{'✅' if st['router'] else '⬜'} Роутер Wi-Fi 6", callback_data="calc_tog:router"),
        types.InlineKeyboardButton(f"{'✅' if st['ip'] else '⬜'} Статична IP", callback_data="calc_tog:ip"),
    )
    return text, mk


@bot.message_handler(commands=["calc"])
@bot.message_handler(func=lambda m: m.text == "🧮 Калькулятор")
def cmd_calc(message):
    text, mk = render_calc(message.chat.id)
    bot.send_message(message.chat.id, text, reply_markup=mk)


@bot.callback_query_handler(func=lambda c: c.data.startswith("calc_"))
def cb_calc(call):
    st = get_calc_state(call.message.chat.id)
    action, val = call.data.split(":", 1)
    if action == "calc_type":
        st["type"] = val
    elif action == "calc_spd":
        st["speed"] = val
    elif action == "calc_tog":
        st[val] = not st[val]
    text, mk = render_calc(call.message.chat.id)
    bot.edit_message_text(text, call.message.chat.id, call.message.message_id, reply_markup=mk)
    bot.answer_callback_query(call.id)


@bot.message_handler(commands=["coverage"])
def cmd_coverage(message):
    parts = message.text.split(maxsplit=1)
    if len(parts) < 2:
        bot.send_message(
            message.chat.id,
            "🗺 Вкажіть назву вулиці після команди, наприклад:\n<code>/coverage Незалежності</code> або <code>/coverage Крихівці</code>",
        )
        return
    check_street_coverage(message.chat.id, parts[1].strip())


@bot.message_handler(func=lambda m: m.text == "🗺 Покриття GPON")
def btn_coverage(message):
    msg = bot.send_message(
        message.chat.id,
        "🗺 Введіть назву вулиці або села в Івано-Франківську (напр. <i>Незалежності</i>, <i>Галицька</i>, <i>Крихівці</i>):",
    )
    bot.register_next_step_handler(msg, lambda m: check_street_coverage(m.chat.id, (m.text or "").strip()))


def check_street_coverage(chat_id, query):
    q = query.lower()
    found = next((s for s in COVERAGE_STREETS if s["key"] in q or q in s["name"].lower()), None)
    if found:
        bot.send_message(
            chat_id,
            f"✅ <b>Адреса в зоні покриття «ЮТім»: {found['name']}</b>\n"
            f"• Доступна технологія: <b>{found['tech']}</b>\n"
            f"• Вузол підключення: <code>{found['olt']}</code>",
        )
    else:
        bot.send_message(
            chat_id,
            f"ℹ️ <b>Уточнення покриття для «{query}»:</b>\n"
            "Магістральна мережа проходить поруч. Оформіть заявку (/order) — інженер перевірить найближчу оптичну муфту GPON.",
        )


@bot.message_handler(commands=["opm"])
def cmd_opm(message):
    parts = message.text.split(maxsplit=1)
    if len(parts) < 2:
        bot.send_message(
            message.chat.id,
            "📶 Введіть виміряний рівень оптичного сигналу в дБм, наприклад:\n<code>/opm -17.4</code>",
        )
        return
    evaluate_opm(message.chat.id, parts[1].strip())


@bot.message_handler(func=lambda m: m.text == "📶 Діагностика OPM")
def btn_opm(message):
    msg = bot.send_message(message.chat.id, "📶 Введіть показник оптичного вимірювача потужності OPM у дБм (напр. <code>-17.4</code>):")
    bot.register_next_step_handler(msg, lambda m: evaluate_opm(m.chat.id, (m.text or "").strip()))


def evaluate_opm(chat_id, raw_val):
    try:
        val = float(raw_val.replace(",", "."))
    except ValueError:
        bot.send_message(chat_id, "⚠️ Некоректне число. Введіть значення у форматі <code>-17.4</code>.")
        return

    if -22.0 <= val <= -8.0:
        status = f"🟢 <b>Показник: {val} дБм — НОРМА (Оптимальний рівень)</b>\nСигнал відповідає стандарту ITU-T G.984. Лінія готова до 1 Гбіт/с."
    elif -25.5 <= val < -22.0:
        status = f"🟡 <b>Показник: {val} дБм — ДОПУСТИМО (Межовий рівень)</b>\nРекомендується очистити оптичний конектор SC/UPC або перевірити вигин патчкорду."
    else:
        status = f"🔴 <b>Показник: {val} дБм — КРИТИЧНИЙ РІВЕНЬ СИГНАЛУ</b>\nВисоке загасання або надмірна потужність. Необхідна перевірка зварного з’єднання чи сплітера."
    bot.send_message(chat_id, status)


@bot.message_handler(commands=["nodes"])
@bot.message_handler(func=lambda m: m.text == "🖥 Вузли мережі")
def cmd_nodes(message):
    lines = ["🖥 <b>Моніторинг вузлів мережі провайдера «ЮТім»:</b>\n"]
    for n in NETWORK_NODES:
        lines.append(f"🟢 <b>{n['name']}</b> — RTT: <code>{n['latency']}</code> ({n['status']})")
    bot.send_message(message.chat.id, "\n".join(lines))


@bot.message_handler(commands=["order"])
def cmd_order(message):
    parts = message.text.split(maxsplit=1)
    if len(parts) < 2 or ";" not in parts[1]:
        bot.send_message(
            message.chat.id,
            "📝 <b>Формат швидкого оформлення заявки:</b>\n"
            "<code>/order ПІБ або Назва; Телефон; Адреса; Тариф</code>\n\n"
            "Приклад:\n<code>/order Коваль Андрій; +380671234567; вул. Незалежності, 25; Гігабіт GPON</code>",
        )
        return
    create_order_from_text(message.chat.id, parts[1])


@bot.message_handler(func=lambda m: m.text == "📝 Подати заявку")
def btn_order(message):
    msg = bot.send_message(
        message.chat.id,
        "📝 Введіть дані заявки через крапку з комою (<code>;</code>):\n"
        "<b>ПІБ; Телефон; Адреса; Тариф</b>\n\n"
        "<i>Наприклад: Бондар Ірина; +380501112233; вул. Галицька, 45; Оптимальний 300</i>",
    )
    bot.register_next_step_handler(msg, lambda m: create_order_from_text(m.chat.id, m.text or ""))


def create_order_from_text(chat_id, raw):
    items = [x.strip() for x in raw.split(";")]
    if len(items) < 3:
        bot.send_message(chat_id, "⚠️ Вкажіть щонайменше: <b>ПІБ; Телефон; Адреса</b> (через <code>;</code>).")
        return
    name = items[0]
    phone = items[1]
    address = items[2]
    tariff = items[3] if len(items) > 3 and items[3] else "Оптимальний 300 Мбіт/с (290 грн/міс)"
    cat = "Юридична особа / ФОП" if any(w in name.lower() for w in ["тов", "фоп", "пп", "офіс"]) else "Фізична особа"

    with orders_lock:
        next_num = 100 + len(orders_db) + 1
        new_order = {
            "id": f"UT-2026-{next_num}",
            "date": datetime.now().strftime("%Y-%m-%d"),
            "clientCategory": cat,
            "name": name,
            "phone": phone,
            "address": address,
            "tariff": tariff,
            "status": "Нова",
        }
        orders_db.insert(0, new_order)
        save_orders(orders_db)

    logger.info("Створено новий наряд %s для %s", new_order["id"], name)
    bot.send_message(
        chat_id,
        f"✅ <b>Заявку № <code>{new_order['id']}</code> успішно зареєстровано!</b>\n"
        f"• Клієнт: {new_order['name']} ({new_order['clientCategory']})\n"
        f"• Телефон: {new_order['phone']}\n"
        f"• Адреса: {new_order['address']}\n"
        f"• Тариф: {new_order['tariff']}\n"
        f"• Статус: <b>{new_order['status']}</b>",
    )


@bot.message_handler(commands=["orders"])
@bot.message_handler(func=lambda m: m.text == "📋 Наряди CRM")
def cmd_orders(message):
    with orders_lock:
        total = len(orders_db)
        c_new = sum(1 for o in orders_db if o["status"] == "Нова")
        c_work = sum(1 for o in orders_db if o["status"] == "В роботі")
        c_done = sum(1 for o in orders_db if o["status"] == "Виконано")
        recent = list(orders_db[:8])

    lines = [
        f"📋 <b>Реєстр нарядів UTeam CRM</b> (Усього: {total} | Нові: {c_new} | В роботі: {c_work} | Виконано: {c_done})\n"
    ]
    for o in recent:
        icon = "✅" if o["status"] == "Виконано" else ("🔧" if o["status"] == "В роботі" else "🆕")
        lines.append(
            f"{icon} <b>{o['id']}</b> [{o['status']}] — {o['name']}\n"
            f"   📍 {o['address']} | {o['tariff']}"
        )
    lines.append("\nДля зміни статусу інженером: <code>/engineer uteam2026</code>, далі <code>/status UT-2026-104 Виконано</code>")
    bot.send_message(message.chat.id, "\n".join(lines))


@bot.message_handler(commands=["engineer"])
def cmd_engineer(message):
    parts = message.text.split(maxsplit=1)
    if len(parts) == 2 and parts[1].strip() == ENGINEER_PASS:
        engineer_chats.add(message.chat.id)
        bot.send_message(
            message.chat.id,
            "🔓 <b>Авторизацію інженера «ЮТім» підтверджено!</b>\n"
            "Тепер ви можете змінювати статуси нарядів командою:\n"
            "<code>/status UT-2026-104 В роботі</code> або <code>/status UT-2026-104 Виконано</code>",
        )
    else:
        bot.send_message(message.chat.id, "🔒 Невірний пароль інженера. Спробуйте: <code>/engineer uteam2026</code>")


@bot.message_handler(commands=["status"])
def cmd_status(message):
    if message.chat.id not in engineer_chats:
        bot.send_message(message.chat.id, "🔒 Доступ лише для інженера. Спочатку виконайте: <code>/engineer uteam2026</code>")
        return
    parts = message.text.split(maxsplit=2)
    if len(parts) < 3:
        bot.send_message(message.chat.id, "Формат: <code>/status UT-2026-104 Виконано</code>")
        return
    order_id = parts[1].strip().upper()
    new_status = parts[2].strip()
    with orders_lock:
        target = next((o for o in orders_db if o["id"].upper() == order_id), None)
        if not target:
            bot.send_message(message.chat.id, f"⚠️ Наряд <code>{order_id}</code> не знайдено.")
            return
        target["status"] = new_status
        save_orders(orders_db)
    logger.info("Інженер змінив статус наряду %s на %s", order_id, new_status)
    bot.send_message(message.chat.id, f"✅ Статус наряду <b>{order_id}</b> змінено на «<b>{new_status}</b>».")


@bot.message_handler(func=lambda m: m.text == "🌐 Портал ЮТім")
def btn_portal(message):
    if WEBAPP_URL:
        bot.send_message(message.chat.id, "🌐 Відкрити вебдодаток «UTeam ISP Portal & CRM»:", reply_markup=portal_inline_markup())
    else:
        bot.send_message(
            message.chat.id,
            "🌐 Вебдодаток <b>UTeam ISP Portal &amp; CRM</b> працює у зв’язці з цим сервісом (ендпоінт <code>/api/orders</code> активний).",
        )


# ==================== Вбудований HTTP-сервер для Render Web Service + API ====================
class UTeamHttpHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            self._send_json(200, {"status": "ok", "service": "uteam-isp-telegram-bot"})
            return
        if parsed.path == "/api/orders":
            with orders_lock:
                self._send_json(200, orders_db)
            return
        if parsed.path == "/" and not os.path.exists(os.path.join("web", "index.html")):
            html = (
                "<!doctype html><html lang='uk'><head><meta charset='utf-8'>"
                "<title>UTeam ISP Bot & API</title></head><body style='font-family:sans-serif;padding:2rem'>"
                "<h1>UTeam ISP Telegram Bot &amp; CRM API</h1>"
                "<p>Статус сервісу: <b style='color:green'>ACTIVE (Render Web Service)</b></p>"
                "<p>JSON API активних нарядів: <a href='/api/orders'>/api/orders</a></p>"
                "</body></html>"
            ).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return
        super().do_GET()

    def _send_json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        return


def start_http_server():
    web_dir = "web" if os.path.isdir("web") else "."
    handler = partial(UTeamHttpHandler, directory=web_dir)
    server = ThreadingHTTPServer(("0.0.0.0", PORT), handler)
    logger.info("HTTP-сервер для Render запущено на порту %s", PORT)
    server.serve_forever()


if __name__ == "__main__":
    threading.Thread(target=start_http_server, daemon=True).start()
    logger.info("Запуск Telegram-бота UTeam ISP (Long Polling)...")
    bot.infinity_polling(timeout=30, long_polling_timeout=25)