"""Общая предобработка: токенизация и признаки. Зеркало src/lib/ml/features.ts — менять синхронно."""
import json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
LEX = json.loads((ROOT / "src/lib/ml/models/lexicon.json").read_text())
LEX_SETS = {k: set(v) for k, v in LEX.items() if k != "perperson"}

TOKEN_RE = re.compile(r"\d{1,2}[:.]\d{2}(?:-[^\W\d_]+)?|\d{1,3}(?:[  ]\d{3})+(?:-[^\W\d_]+)?|\d+(?:-[^\W\d_]+)?|[^\W\d_]+(?:-[^\W\d_]+)*|[^\s\w]", re.U)
KK_LETTERS = set("әғқңөұүһіӘҒҚҢӨҰҮҺІ")


def tokenize(text):
    return [(m.group(), m.start(), m.end()) for m in TOKEN_RE.finditer(text)]


def shape(w):
    s = re.sub(r"[^\W\d_]", lambda m: "X" if m.group().isupper() else "x", w)
    s = re.sub(r"\d", "d", s)
    return re.sub(r"(.)\1+", r"\1\1", s)


def script(w):
    if any("Ѐ" <= c <= "ӿ" for c in w):
        return "cyr"
    if any("a" <= c.lower() <= "z" for c in w):
        return "lat"
    if any(c.isdigit() for c in w):
        return "num"
    return "sym"


def lex_tags(w):
    lw = w.lower()
    base = lw.split("-")[0]
    return [k for k, s in LEX_SETS.items() if lw in s or base in s]


def token_features(words, i):
    w = words[i]
    lw = w.lower()
    f = {
        "b": 1,
        "w=" + lw: 1,
        "sh=" + shape(w): 1,
        "sc=" + script(w): 1,
        "p3=" + lw[:3]: 1,
        "s2=" + lw[-2:]: 1,
        "s3=" + lw[-3:]: 1,
        "s4=" + lw[-4:]: 1,
    }
    if w[:1].isupper():
        f["title"] = 1
    if any(c in KK_LETTERS for c in w):
        f["kk"] = 1
    if "-" in w:
        f["hy=" + lw.split("-")[-1]] = 1
    for t in lex_tags(w):
        f["lex=" + t] = 1
    if re.fullmatch(r"\d+", w):
        n = int(w)
        f["num=" + ("h" if n <= 24 else "s" if n < 1000 else "b")] = 1
    for d in (-2, -1, 1, 2):
        j = i + d
        if 0 <= j < len(words):
            o = words[j].lower()
            f[f"w{d:+d}=" + o] = 1
            f[f"s3{d:+d}=" + o[-3:]] = 1
            f[f"sh{d:+d}=" + shape(words[j])] = 1
            for t in lex_tags(words[j]):
                f[f"lex{d:+d}=" + t] = 1
        else:
            f[f"w{d:+d}=<pad>"] = 1
    if i > 0:
        f["bg-=" + words[i - 1].lower() + "|" + lw] = 1
    if i + 1 < len(words):
        f["bg+=" + lw + "|" + words[i + 1].lower()] = 1
    return f


# ── Классификатор формата и определитель языка: мешок слов и символьных n-грамм ──
def bag_features(text, chars=(3, 5)):
    words = [w.lower() for w, _, _ in tokenize(text) if re.search(r"[^\W\d_]", w)]
    f = {}
    for w in words:
        f["w=" + w] = 1
        padded = f"<{w}>"
        for n in range(chars[0], chars[1] + 1):
            for k in range(len(padded) - n + 1):
                f["c=" + padded[k:k + n]] = 1
    for a, b in zip(words, words[1:]):
        f["bg=" + a + "|" + b] = 1
    norm = len(f) ** 0.5 or 1.0
    return {k: v / norm for k, v in f.items()}


# ── Восстановление казахских букв ──
STRIP = {"ә": "а", "ғ": "г", "қ": "к", "ң": "н", "ө": "о", "ұ": "у", "ү": "у", "һ": "х", "і": "и"}
BASES = sorted(set(STRIP.values()))


def strip_kk(text):
    out = []
    for c in text:
        low = c.lower()
        if low in STRIP:
            r = STRIP[low]
            out.append(r.upper() if c != low else r)
        else:
            out.append(c)
    return "".join(out)


def char_features(word, i):
    """word — слово без казахских букв, в нижнем регистре; i — позиция символа."""
    p = "^^" + word + "$$"
    k = i + 2
    f = {"b": 1, "w=" + word: 1, "pos=" + ("0" if i == 0 else "e" if i == len(word) - 1 else "m"): 1}
    for d in range(-3, 4):
        if d:
            f[f"c{d:+d}=" + p[k + d] if 0 <= k + d < len(p) else f"c{d:+d}=#"] = 1
    f["l2=" + p[k - 2:k]] = 1
    f["r2=" + p[k + 1:k + 3]] = 1
    f["l3=" + p[max(0, k - 3):k]] = 1
    f["r3=" + p[k + 1:k + 4]] = 1
    f["pre=" + word[:i]] = 1
    f["suf=" + word[i + 1:]] = 1
    vowels = [c for c in word if c in "аеиоуыэюяё"]
    f["v=" + "".join(vowels)[:6]] = 1
    if "е" in word:
        f["front_e"] = 1
    if "ы" in word:
        f["back_y"] = 1
    return f


# ── Планировщик: признаки варианта встречи. Зеркало plannerFeatures() в src/lib/ml/planner.ts ──
VENUES = ["cafe", "restaurant", "bar", "loft", "anticafe", "library", "park", "nature", "coworking", "home"]


def hour_slot(h):
    return "morning" if h < 12 else "day" if h < 17 else "evening" if h < 21 else "late"


def day_type(dow):
    """dow: 0 = воскресенье … 6 = суббота (как getUTCDay)."""
    return "weekend" if dow in (0, 6) else "friday" if dow == 5 else "weekday"


def budget_bin(b):
    return "0" if b <= 0 else "le3k" if b <= 3000 else "le6k" if b <= 6000 else "le10k" if b <= 10000 else "gt10k"


def size_bin(n):
    return "le6" if n <= 6 else "le12" if n <= 12 else "le25" if n <= 25 else "gt25"


def lead_bin(d):
    return "0-1" if d <= 1 else "2-6" if d <= 6 else "7-20" if d <= 20 else "21+"


def season(month):
    return "winter" if month in (12, 1, 2) else "spring" if month in (3, 4, 5) else "summer" if month in (6, 7, 8) else "autumn"


def planner_features(kind, dow, hour, venue, budget, guests, lead_days, month):
    k = "k=" + kind
    d, h, v, b, s, z = day_type(dow), hour_slot(hour), venue, budget_bin(budget), season(month), size_bin(guests)
    return {
        "b": 1, k: 1, "dow=" + str(dow): 1, "day=" + d: 1, "h=" + h: 1, "v=" + v: 1, "bud=" + b: 1,
        "size=" + z: 1, "lead=" + lead_bin(lead_days): 1, "season=" + s: 1,
        k + "|day=" + d: 1, k + "|h=" + h: 1, k + "|v=" + v: 1, k + "|season=" + s: 1, k + "|bud=" + b: 1,
        "v=" + v + "|season=" + s: 1, "day=" + d + "|h=" + h: 1,
    }
