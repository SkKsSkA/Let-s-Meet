"""
Обучение моделей понимания запроса:
  1. tagger    — какое слово что означает (название, дата, время, место, гости, бюджет, дресс-код)
  2. kind      — формат встречи (7 классов)
  3. lang      — язык фразы (ru / kk), чтобы восстанавливать казахские буквы только в казахском тексте
  4. diacritics — восстановление казахских букв: «туган кун» → «туған күн»

Все модели — многоклассовая логистическая регрессия (scikit-learn). Веса экспортируются
в src/lib/ml/models/*.json, а сайт считает те же формулы на TypeScript (src/lib/ml/*.ts).

    python3 ml/train_nlu.py
"""
import json, math, pathlib, re, time
import numpy as np
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression

from textproc import tokenize, token_features, bag_features, char_features, strip_kk, STRIP, BASES

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
MODELS = ROOT / "src/lib/ml/models"
REPORTS = HERE / "reports"
LABELS = ["TITLE", "DATE", "TIME", "PLACE", "GUESTS", "BUDGET", "DRESS"]


def load(name):
    return [json.loads(l) for l in open(HERE / "data" / name)]


def export_linear(model, vec, path, prune=0.01, extra=None):
    """Экспорт: { classes, bias, weights: { признак: [[класс, вес], ...] } } — только значимые веса."""
    names = vec.get_feature_names_out()
    coef = model.coef_
    if coef.shape[0] == 1:  # бинарный случай: превращаем в два класса
        coef = np.vstack([-coef[0] / 2, coef[0] / 2])
        bias = [-model.intercept_[0] / 2, model.intercept_[0] / 2]
    else:
        bias = list(model.intercept_)
    weights = {}
    for j, name in enumerate(names):
        col = coef[:, j]
        pairs = [[int(k), round(float(w), 3)] for k, w in enumerate(col) if abs(w) >= prune]
        if pairs:
            weights[name] = pairs
    data = {"classes": [str(c) for c in model.classes_] if len(model.classes_) > 2 or extra is None else [str(c) for c in model.classes_],
            "bias": [round(float(b), 4) for b in bias], "weights": weights}
    if extra:
        data.update(extra)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    return len(weights), path.stat().st_size


def predict_proba_sparse(weights, bias, n, feats):
    """То же, что сделает TypeScript: сумма весов + softmax (нужно для проверки экспорта)."""
    s = list(bias)
    for f, v in feats.items():
        for k, w in weights.get(f, ()):
            s[k] += w * v
    m = max(s)
    e = [math.exp(x - m) for x in s]
    z = sum(e)
    return [x / z for x in e]


# ───────────────────────────── 1. Разметка слов ─────────────────────────────
def viterbi(probs, classes, trans):
    """probs: [T][K] вероятности меток; trans: [K][K] лог-вероятности переходов (+ старт в trans[-1])."""
    T, K = len(probs), len(classes)
    lp = [[math.log(max(p, 1e-9)) for p in row] for row in probs]
    score = [lp[0][k] + trans["start"][k] for k in range(K)]
    back = []
    for t in range(1, T):
        new, ptr = [], []
        for k in range(K):
            best, arg = -1e18, 0
            for j in range(K):
                v = score[j] + trans["m"][j][k]
                if v > best:
                    best, arg = v, j
            new.append(best + lp[t][k])
            ptr.append(arg)
        score, back = new, back + [ptr]
    k = int(np.argmax(score))
    path = [k]
    for ptr in reversed(back):
        k = ptr[k]
        path.append(k)
    return [classes[k] for k in reversed(path)]


def spans(tags):
    out, cur = [], None
    for i, t in enumerate(tags + ["O"]):
        if t == "O" or t.startswith("B-") or (cur and t[2:] != cur[0]):
            if cur:
                out.append((cur[0], cur[1], i))
                cur = None
            if t.startswith("B-") or t.startswith("I-"):
                cur = (t[2:], i)
    return out


def entity_scores(gold_rows, pred_rows):
    stats = {l: [0, 0, 0] for l in LABELS}  # tp, fp, fn
    for g, p in zip(gold_rows, pred_rows):
        gs, ps = set(spans(g)), set(spans(p))
        for l in LABELS:
            gl = {s for s in gs if s[0] == l}
            pl = {s for s in ps if s[0] == l}
            stats[l][0] += len(gl & pl)
            stats[l][1] += len(pl - gl)
            stats[l][2] += len(gl - pl)
    res = {}
    for l, (tp, fp, fn) in stats.items():
        p = tp / (tp + fp) if tp + fp else 0.0
        r = tp / (tp + fn) if tp + fn else 0.0
        res[l] = {"precision": round(p, 3), "recall": round(r, 3), "f1": round(2 * p * r / (p + r), 3) if p + r else 0.0, "support": tp + fn}
    tp = sum(s[0] for s in stats.values()); fp = sum(s[1] for s in stats.values()); fn = sum(s[2] for s in stats.values())
    p, r = tp / (tp + fp), tp / (tp + fn)
    res["ALL"] = {"precision": round(p, 3), "recall": round(r, 3), "f1": round(2 * p * r / (p + r), 3), "support": tp + fn}
    return res


def train_tagger(train, tests):
    t0 = time.time()
    X, y = [], []
    for r in train:
        for i in range(len(r["tokens"])):
            X.append(token_features(r["tokens"], i))
            y.append(r["tags"][i])
    vec = DictVectorizer()
    Xm = vec.fit_transform(X)
    model = LogisticRegression(C=2.0, max_iter=400)
    model.fit(Xm, y)
    classes = list(model.classes_)
    K = len(classes)
    idx = {c: k for k, c in enumerate(classes)}
    # Переходы между метками: частоты из обучения + запрет I-X без B-X/I-X перед ним.
    counts = np.ones((K, K))
    start = np.ones(K)
    for r in train:
        start[idx[r["tags"][0]]] += 1
        for a, b in zip(r["tags"], r["tags"][1:]):
            counts[idx[a], idx[b]] += 1
    m = np.log(counts / counts.sum(axis=1, keepdims=True))
    st = np.log(start / start.sum())
    for j, a in enumerate(classes):
        for k, b in enumerate(classes):
            if b.startswith("I-") and a[2:] != b[2:]:
                m[j, k] = -1e4
    for k, b in enumerate(classes):
        if b.startswith("I-"):
            st[k] = -1e4
    trans = {"m": [[round(float(x), 3) for x in row] for row in m], "start": [round(float(x), 3) for x in st]}
    nfeat, size = export_linear(model, vec, MODELS / "tagger.json", prune=0.02, extra={"transitions": trans})
    exported = json.loads((MODELS / "tagger.json").read_text())

    def tag(tokens):
        probs = [predict_proba_sparse(exported["weights"], exported["bias"], K, token_features(tokens, i)) for i in range(len(tokens))]
        return viterbi(probs, exported["classes"], exported["transitions"]), probs

    report = {"train_sentences": len(train), "features": nfeat, "model_kb": round(size / 1024), "seconds": round(time.time() - t0, 1)}
    preds = {}
    for name, rows in tests.items():
        out = [tag(r["tokens"]) for r in rows]
        preds[name] = out
        report[name] = entity_scores([r["tags"] for r in rows], [o[0] for o in out])
    return report, tag, preds


# ─────────────────── 2–3. Формат встречи и язык: мешок признаков ───────────────────
def train_bag(train_texts, train_labels, name, C=4.0):
    vec = DictVectorizer()
    Xm = vec.fit_transform([bag_features(t) for t in train_texts])
    model = LogisticRegression(C=C, max_iter=500)
    model.fit(Xm, train_labels)
    nfeat, size = export_linear(model, vec, MODELS / f"{name}.json", prune=0.02)
    exported = json.loads((MODELS / f"{name}.json").read_text())

    def predict(text):
        p = predict_proba_sparse(exported["weights"], exported["bias"], len(exported["classes"]), bag_features(text))
        k = int(np.argmax(p))
        return exported["classes"][k], p[k]
    return predict, {"features": nfeat, "model_kb": round(size / 1024)}


# ─────────────────────────── 4. Казахские буквы ───────────────────────────
def kk_corpus(train):
    texts = [r["text"] for r in train if r["lang"] == "kk" and not r["stripped"]]
    # Плюс тексты сайта на казахском — другой стиль, чем шаблоны запросов.
    kk = (ROOT / "src/lib/i18n/kk.ts").read_text()
    texts += re.findall(r':\s*"((?:[^"\\]|\\.)*)"', kk)
    gl = (ROOT / "src/lib/qazlingua/glossary.ts").read_text()
    texts += re.findall(r'term\("[a-z]+", "[^"]*", "([^"]*)"', gl)
    return texts


def word_samples(texts):
    X, y, base_of = [], [], []
    for text in texts:
        for w, _, _ in tokenize(text):
            lw = w.lower()
            if not re.search(r"[Ѐ-ӿ]", lw):
                continue
            stripped = strip_kk(lw)
            for i, c in enumerate(stripped):
                if c in BASES:
                    X.append(char_features(stripped, i))
                    y.append(lw[i])
                    base_of.append(c)
    return X, y, base_of


def train_diacritics(train_texts, test_texts):
    X, y, bases = word_samples(train_texts)
    models = {}
    for b in BASES:
        idx = [i for i, bb in enumerate(bases) if bb == b]
        labels = [y[i] for i in idx]
        if len(set(labels)) < 2:
            continue
        vec = DictVectorizer()
        Xm = vec.fit_transform([X[i] for i in idx])
        model = LogisticRegression(C=3.0, max_iter=500)
        model.fit(Xm, labels)
        models[b] = (model, vec)
    # Экспорт: одна JSON-модель на каждую неоднозначную букву.
    out = {}
    for b, (model, vec) in models.items():
        p = MODELS / f"_kk_{b}.json"
        export_linear(model, vec, p, prune=0.02)
        out[b] = json.loads(p.read_text())
        p.unlink()
    (MODELS / "diacritics.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))

    def restore_word(word):
        low = word.lower()
        chars = list(low)
        for i, c in enumerate(low):
            m = out.get(c)
            if m:
                p = predict_proba_sparse(m["weights"], m["bias"], len(m["classes"]), char_features(low, i))
                chars[i] = m["classes"][int(np.argmax(p))]
        res = "".join(chars)
        return "".join(r.upper() if o.isupper() else r for r, o in zip(res, word))

    def restore(text):
        return re.sub(r"[Ѐ-ӿ]+", lambda m: restore_word(m.group()), text)

    # Оценка: портим правильный текст и восстанавливаем.
    amb_ok = amb_n = word_ok = word_n = 0
    base_ok = 0
    vocab = {}
    for t in train_texts:
        for w, _, _ in tokenize(t):
            vocab.setdefault(strip_kk(w.lower()), {}).setdefault(w.lower(), 0)
            vocab[strip_kk(w.lower())][w.lower()] += 1
    dict_ok = 0
    for text in test_texts:
        for w, _, _ in tokenize(text):
            lw = w.lower()
            if not re.search(r"[Ѐ-ӿ]", lw):
                continue
            s = strip_kk(lw)
            r = restore_word(s)
            word_n += 1
            word_ok += r == lw
            base_ok += s == lw
            guess = max(vocab[s].items(), key=lambda kv: kv[1])[0] if s in vocab else s
            dict_ok += guess == lw
            for a, b, c in zip(s, r, lw):
                if a in BASES:
                    amb_n += 1
                    amb_ok += b == c
    rep = {
        "train_words": len(X), "letters": list(models),
        "model_kb": round((MODELS / "diacritics.json").stat().st_size / 1024),
        "word_accuracy": round(word_ok / word_n, 4),
        "ambiguous_letter_accuracy": round(amb_ok / amb_n, 4),
        "baseline_no_change_word_accuracy": round(base_ok / word_n, 4),
        "baseline_dictionary_word_accuracy": round(dict_ok / word_n, 4),
        "test_words": word_n,
    }
    return restore, rep


if __name__ == "__main__":
    train, test, manual = load("requests_train.jsonl"), load("requests_test.jsonl"), load("requests_manual.jsonl")
    report = {}

    # Язык фразы.
    lang_pred, rep = train_bag([r["text"] for r in train], [r["lang"] for r in train], "lang")
    rep["test_accuracy"] = round(np.mean([lang_pred(r["text"])[0] == r["lang"] for r in test]), 4)
    rep["manual_accuracy"] = round(np.mean([lang_pred(r["text"])[0] == r["lang"] for r in manual]), 4)
    rep["test_accuracy_stripped_kk"] = round(np.mean([lang_pred(r["text"])[0] == "kk" for r in test if r["stripped"]]), 4)
    report["lang"] = rep
    print("lang", rep)

    # Казахские буквы.
    test_kk = [r["text"] for r in test if r["lang"] == "kk" and not r["stripped"]]
    manual_kk = [r["text"] for r in manual if r["lang"] == "kk" and re.search("[әғқңөұүһі]", r["text"].lower())]
    restore, rep = train_diacritics(kk_corpus(train), test_kk)
    # Ручной тест: портим и восстанавливаем.
    ok = n = 0
    for t in manual_kk:
        for w, _, _ in tokenize(t):
            if re.search(r"[Ѐ-ӿ]", w):
                n += 1
                ok += restore(strip_kk(w)).lower() == w.lower()
    rep["manual_word_accuracy"] = round(ok / n, 4)
    rep["manual_words"] = n
    report["diacritics"] = rep
    print("diacritics", rep)

    # Формат встречи.
    kind_pred, rep = train_bag([r["text"] for r in train], [r["kind"] for r in train], "kind")
    rep["test_accuracy"] = round(np.mean([kind_pred(r["text"])[0] == r["kind"] for r in test]), 4)
    rep["manual_accuracy"] = round(np.mean([kind_pred(r["text"])[0] == r["kind"] for r in manual]), 4)
    rep["manual_errors"] = [(r["text"][:60], r["kind"], kind_pred(r["text"])[0]) for r in manual if kind_pred(r["text"])[0] != r["kind"]]
    report["kind"] = rep
    print("kind", {k: v for k, v in rep.items() if k != "manual_errors"}, rep["manual_errors"])

    # Разметка слов. Перед разметкой казахский текст без казахских букв восстанавливается (как на сайте).
    def prepare(r):
        text = r["text"]
        # Только если казахских букв в тексте нет совсем: значит, человек печатал на русской раскладке.
        if lang_pred(text)[0] == "kk" and not re.search("[әғқңөұүһіӘҒҚҢӨҰҮҺІ]", text):
            text = restore(text)
        return {**r, "tokens": [t for t, _, _ in tokenize(text)]}
    rep, tag, preds = train_tagger(train, {"test": [prepare(r) for r in test], "manual": [prepare(r) for r in manual]})
    report["tagger"] = rep
    print("tagger", json.dumps({k: rep[k]["ALL"] if isinstance(rep[k], dict) and "ALL" in rep[k] else rep[k] for k in rep}, ensure_ascii=False))
    for name in ("manual",):
        for r, (p, _) in zip([prepare(x) for x in manual], preds[name]):
            if p != r["tags"]:
                print("  ✗", " ".join(f"{t}/{g[2:] if g!='O' else '·'}" + ("" if g == q else f"→{q[2:] or '·'}") for t, g, q in zip(r["tokens"], r["tags"], p)))

    # Калибровка уверенности: вероятность выбранной метки против факта, по словам внутри найденных полей.
    bins = [[0, 0] for _ in range(10)]
    for r, (p, probs) in zip([prepare(x) for x in test], preds["test"]):
        for t, (gold, pred, pr) in enumerate(zip(r["tags"], p, probs)):
            if pred == "O":
                continue
            conf = max(pr)
            b = min(9, int(conf * 10))
            bins[b][0] += 1
            bins[b][1] += gold == pred
    report["tagger"]["calibration"] = [{"bin": f"{i/10:.1f}-{(i+1)/10:.1f}", "n": n, "accuracy": round(ok / n, 3) if n else None} for i, (n, ok) in enumerate(bins)]
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / "nlu_metrics.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print("сохранено:", REPORTS / "nlu_metrics.json")
