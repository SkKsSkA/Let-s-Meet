"""
Синтетическая история встреч для обучения планировщика.

Пока на сайте мало встреч с отметкой «кто пришёл», историю генерируем по явно заданным
правилам поведения людей (ниже, в TRUE_*). Модель этих правил НЕ видит: она учится только
на получившихся числах «пригласили N — пришло M», как будет учиться на реальной базе.
Проверка: восстанавливает ли модель закономерности и насколько точно предсказывает явку
на отложенных встречах. Реальные данные: ml/export_history.sql → тот же формат CSV.

    python3 ml/generate_history.py → ml/data/history.csv
"""
import csv, math, pathlib, random, datetime as dt

HERE = pathlib.Path(__file__).resolve().parent
KINDS = ["День рождения", "Вечеринка", "Выезд на природу", "Книжный клуб", "Пробежка", "Настольные игры", "Тимбилдинг"]
VENUES = ["cafe", "restaurant", "bar", "loft", "anticafe", "library", "park", "nature", "coworking", "home"]

# ── «Истинное» поведение гостей (логит вероятности прийти) ──
TRUE_BASE = {"День рождения": 2.3, "Вечеринка": 1.6, "Выезд на природу": 1.4, "Книжный клуб": 1.5, "Пробежка": 1.2, "Настольные игры": 1.7, "Тимбилдинг": 2.0}
TRUE_DAY = {  # weekday / friday / weekend
    "День рождения": (-0.5, 0.2, 0.5), "Вечеринка": (-0.8, 0.5, 0.4), "Выезд на природу": (-1.2, -0.4, 0.7), "Книжный клуб": (0.2, -0.2, -0.1),
    "Пробежка": (0.0, -0.3, 0.4), "Настольные игры": (0.1, 0.4, 0.2), "Тимбилдинг": (0.4, 0.3, -0.9),
}
TRUE_HOUR = {  # morning / day / evening / late
    "День рождения": (-0.9, 0.0, 0.5, 0.1), "Вечеринка": (-1.5, -0.7, 0.3, 0.6), "Выезд на природу": (0.6, 0.3, -0.6, -1.5), "Книжный клуб": (-0.6, 0.0, 0.5, -0.5),
    "Пробежка": (0.7, -0.3, 0.2, -1.2), "Настольные игры": (-0.8, 0.0, 0.5, 0.2), "Тимбилдинг": (0.0, 0.5, 0.0, -1.0),
}
TRUE_VENUE = {
    "День рождения": {"cafe": 0.4, "restaurant": 0.5, "bar": 0.0, "loft": 0.3, "home": 0.2, "park": -0.2, "nature": -0.3, "anticafe": 0.0, "library": -1.2, "coworking": -1.0},
    "Вечеринка": {"bar": 0.5, "loft": 0.6, "home": 0.3, "cafe": 0.1, "restaurant": 0.0, "park": -0.6, "nature": -0.3, "anticafe": -0.3, "library": -1.5, "coworking": -1.0},
    "Выезд на природу": {"nature": 0.7, "park": 0.4, "home": -0.8, "cafe": -1.0, "restaurant": -1.0, "bar": -1.2, "loft": -1.0, "anticafe": -1.2, "library": -1.5, "coworking": -1.5},
    "Книжный клуб": {"library": 0.5, "anticafe": 0.4, "cafe": 0.3, "home": 0.1, "coworking": 0.0, "loft": -0.1, "restaurant": -0.3, "bar": -0.7, "park": -0.3, "nature": -0.8},
    "Пробежка": {"park": 0.6, "nature": 0.3, "home": -1.5, "cafe": -1.5, "restaurant": -1.5, "bar": -1.5, "loft": -1.5, "anticafe": -1.5, "library": -1.5, "coworking": -1.5},
    "Настольные игры": {"anticafe": 0.6, "home": 0.4, "cafe": 0.1, "loft": 0.2, "bar": -0.1, "library": -0.4, "coworking": 0.0, "restaurant": -0.4, "park": -0.8, "nature": -1.0},
    "Тимбилдинг": {"coworking": 0.4, "loft": 0.5, "nature": 0.3, "park": 0.2, "restaurant": 0.0, "cafe": -0.1, "anticafe": 0.0, "bar": -0.5, "library": -0.8, "home": -1.2},
}
TRUE_COMFORT_BUDGET = {"День рождения": 7000, "Вечеринка": 5000, "Выезд на природу": 4000, "Книжный клуб": 2000, "Пробежка": 1000, "Настольные игры": 3000, "Тимбилдинг": 8000}
OUTDOOR = {"park", "nature"}


def true_logit(kind, dow, hour, venue, budget, guests, lead, month):
    day_idx = 2 if dow in (0, 6) else 1 if dow == 5 else 0
    hour_idx = 0 if hour < 12 else 1 if hour < 17 else 2 if hour < 21 else 3
    x = TRUE_BASE[kind] + TRUE_DAY[kind][day_idx] + TRUE_HOUR[kind][hour_idx] + TRUE_VENUE[kind][venue]
    over = max(0.0, budget / TRUE_COMFORT_BUDGET[kind] - 1)
    x -= 0.9 * over                                   # дороже привычного — приходят реже
    x -= 0.25 * math.log(max(guests, 2) / 6)          # в большой толпе каждый «не обязателен»
    x += -0.7 if lead <= 1 else -0.1 if lead <= 6 else 0.15 if lead <= 20 else -0.3  # позвали в последний момент
    if venue in OUTDOOR:
        x += {12: -1.3, 1: -1.5, 2: -1.1, 3: -0.4, 11: -0.6}.get(month, 0.3 if month in (5, 6, 7, 8, 9) else 0.0)
    return x


def sample_event(rng, start):
    kind = rng.choice(KINDS)
    day = start + dt.timedelta(days=rng.randrange(0, 730))
    dow = (day.weekday() + 1) % 7                    # 0 = воскресенье
    hour = rng.choice([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 18, 19, 19, 19, 20, 20, 21, 22])
    venue = rng.choice(VENUES)
    budget = rng.choice([0, 1000, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 15000, 20000])
    guests = rng.choice([4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40])
    lead = rng.choice([0, 1, 2, 3, 5, 7, 10, 14, 21, 30])
    p = 1 / (1 + math.exp(-(true_logit(kind, dow, hour, venue, budget, guests, lead, day.month) + rng.gauss(0, 0.35))))
    came = sum(rng.random() < p for _ in range(guests))
    return {"kind": kind, "date": day.isoformat(), "dow": dow, "hour": hour, "venue": venue, "budget": budget,
            "invited": guests, "lead_days": lead, "month": day.month, "attended": came}


if __name__ == "__main__":
    rng = random.Random(7)
    rows = [sample_event(rng, dt.date(2024, 1, 1)) for _ in range(6000)]
    with open(HERE / "data/history.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    rate = sum(r["attended"] for r in rows) / sum(r["invited"] for r in rows)
    print(f"встреч: {len(rows)}, средняя явка {rate:.1%}")
