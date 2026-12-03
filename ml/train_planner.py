"""
Обучение планировщика: модель предсказывает, какая доля приглашённых придёт,
по формату, дню недели, времени, площадке, бюджету, размеру компании, сроку
приглашения и сезону. Сайт перебирает варианты и выбирает план с наибольшей
ожидаемой явкой.

Проверка честная: обучение на ранних встречах, тест на поздних (разделение по времени).
Так как история синтетическая, мы знаем «истинную» вероятность и можем проверить,
насколько хорошие планы выбирает модель (regret).

    python3 ml/train_planner.py
"""
import csv, json, math, pathlib, random, datetime as dt
import numpy as np
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression

from textproc import planner_features, VENUES
from train_nlu import export_linear, predict_proba_sparse
from generate_history import true_logit, KINDS

HERE = pathlib.Path(__file__).resolve().parent
MODELS = HERE.parent / "src/lib/ml/models"
HOURS = [8, 10, 12, 15, 18, 19, 20]


def feats(r):
    return planner_features(r["kind"], int(r["dow"]), int(r["hour"]), r["venue"], int(r["budget"]), int(r["invited"]), int(r["lead_days"]), int(r["month"]))


def main():
    rows = list(csv.DictReader(open(HERE / "data/history.csv")))
    rows.sort(key=lambda r: r["date"])
    cut = int(len(rows) * 0.8)
    train, test = rows[:cut], rows[cut:]

    X, y, w = [], [], []
    for r in train:
        f, n, m = feats(r), int(r["invited"]), int(r["attended"])
        if m:
            X.append(f); y.append(1); w.append(m)
        if n - m:
            X.append(f); y.append(0); w.append(n - m)
    vec = DictVectorizer()
    model = LogisticRegression(C=1.0, max_iter=1000)
    model.fit(vec.fit_transform(X), y, sample_weight=w)
    nfeat, size = export_linear(model, vec, MODELS / "planner.json", prune=0.005, extra={
        "venues": VENUES, "hours": HOURS, "horizon": [2, 14],
        "trainedOn": {"events": len(train), "source": "synthetic", "from": train[0]["date"], "to": train[-1]["date"]},
    })
    exported = json.loads((MODELS / "planner.json").read_text())

    def rate(f):
        return predict_proba_sparse(exported["weights"], exported["bias"], 2, f)[1]

    # ── Точность прогноза явки на отложенных (более поздних) встречах ──
    kind_rate = {k: sum(int(r["attended"]) for r in train if r["kind"] == k) / sum(int(r["invited"]) for r in train if r["kind"] == k) for k in KINDS}
    global_rate = sum(int(r["attended"]) for r in train) / sum(int(r["invited"]) for r in train)
    err = {"model": [], "per_kind_average": [], "global_average": []}
    calib = [[0, 0.0, 0.0] for _ in range(10)]
    ll = {"model": 0.0, "per_kind_average": 0.0}
    guests_total = 0
    for r in test:
        n, m = int(r["invited"]), int(r["attended"])
        p = rate(feats(r))
        err["model"].append(abs(p * n - m))
        err["per_kind_average"].append(abs(kind_rate[r["kind"]] * n - m))
        err["global_average"].append(abs(global_rate * n - m))
        b = min(9, int(p * 10))
        calib[b][0] += n; calib[b][1] += p * n; calib[b][2] += m
        for name, q in (("model", p), ("per_kind_average", kind_rate[r["kind"]])):
            ll[name] += -(m * math.log(q) + (n - m) * math.log(1 - q))
        guests_total += n
    report = {
        "train_events": len(train), "test_events": len(test), "features": nfeat, "model_kb": round(size / 1024),
        "mae_people": {k: round(float(np.mean(v)), 2) for k, v in err.items()},
        "logloss_per_guest": {k: round(v / guests_total, 4) for k, v in ll.items()},
        "calibration": [{"bin": f"{i/10:.1f}-{(i+1)/10:.1f}", "guests": c[0], "predicted": round(c[1] / c[0], 3) if c[0] else None, "actual": round(c[2] / c[0], 3) if c[0] else None} for i, c in enumerate(calib)],
    }

    # ── Хорошие ли планы выбирает модель? Сравниваем с «истинным» поведением ──
    rng = random.Random(11)
    picked, typical, rand_plan, best = [], [], [], []
    for _ in range(400):
        kind = rng.choice(KINDS)
        guests = rng.choice([6, 10, 15, 25])
        today = dt.date(2026, 1, 1) + dt.timedelta(days=rng.randrange(365))
        budget = {"День рождения": 6000, "Вечеринка": 4000, "Выезд на природу": 3000, "Книжный клуб": 2000, "Пробежка": 1000, "Настольные игры": 2500, "Тимбилдинг": 5000}[kind]
        cands = []
        for d in range(2, 15):
            day = today + dt.timedelta(days=d)
            dow = (day.weekday() + 1) % 7
            for h in HOURS:
                for v in VENUES:
                    cands.append((dow, h, v, d, day.month))
        def true_rate(c):
            return 1 / (1 + math.exp(-true_logit(kind, c[0], c[1], c[2], budget, guests, c[3], c[4])))
        model_best = max(cands, key=lambda c: rate(planner_features(kind, c[0], c[1], c[2], budget, guests, c[3], c[4])))
        sat = next(c for c in cands if c[0] == 6 and c[1] == 19 and c[2] == "cafe")
        picked.append(true_rate(model_best) * guests)
        typical.append(true_rate(sat) * guests)
        rand_plan.append(float(np.mean([true_rate(c) for c in rng.sample(cands, 50)])) * guests)
        best.append(max(true_rate(c) for c in cands) * guests)
    report["plan_quality"] = {
        "scenarios": 400,
        "expected_guests_model_plan": round(float(np.mean(picked)), 2),
        "expected_guests_oracle_best": round(float(np.mean(best)), 2),
        "expected_guests_saturday_19_cafe": round(float(np.mean(typical)), 2),
        "expected_guests_random_plan": round(float(np.mean(rand_plan)), 2),
        "share_of_oracle": round(float(np.mean(picked) / np.mean(best)), 3),
    }
    (HERE / "reports/planner_metrics.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps({k: v for k, v in report.items() if k != "calibration"}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
