"""Графики для отчёта docs/ML.md."""
import json, pathlib, re
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = pathlib.Path(__file__).resolve().parent
DOCS = HERE.parent / "docs/ml"
DOCS.mkdir(parents=True, exist_ok=True)
INK, MINT, CORAL, SUN, VIOLET = "#120b35", "#3fd3a2", "#ff5a3c", "#ffd43b", "#8f74ff"
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 12, "axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": INK})

# 1. Было / стало по полям (ручной тест).
md = (HERE / "reports/end_to_end.md").read_text().split("### ")[2]
rows = re.findall(r"\| (\w+) \| (\d+)/(\d+) \(\d+%\) \| (\d+)/(\d+) \(\d+%\) \|", md)
names = {"type": "формат", "title": "название", "date": "дата", "time": "время", "place": "место", "dress": "дресс-код"}
labels = [names[r[0]] for r in rows]
before = [int(r[1]) / int(r[2]) * 100 for r in rows]
after = [int(r[3]) / int(r[4]) * 100 for r in rows]
fig, ax = plt.subplots(figsize=(9, 4.2))
x = range(len(labels))
ax.bar([i - 0.2 for i in x], before, 0.4, label="правила (было)", color=CORAL, edgecolor=INK)
ax.bar([i + 0.2 for i in x], after, 0.4, label="ML (стало)", color=MINT, edgecolor=INK)
for i, (a, b) in enumerate(zip(before, after)):
    ax.text(i - 0.2, a + 1.5, f"{a:.0f}", ha="center", fontsize=10)
    ax.text(i + 0.2, b + 1.5, f"{b:.0f}", ha="center", fontsize=10, fontweight="bold")
ax.set_xticks(list(x), labels)
ax.set_ylim(0, 125)
ax.set_ylabel("верно распознано, %")
ax.set_title("Понимание запроса: 40 фраз на русском и казахском", loc="left", fontweight="bold")
ax.legend(frameon=False, loc="upper left", ncol=2)
fig.tight_layout()
fig.savefig(DOCS / "before_after.png", dpi=160)

# 2. Калибровка прогноза явки.
pm = json.loads((HERE / "reports/planner_metrics.json").read_text())
cal = [c for c in pm["calibration"] if c["guests"] > 50]
fig, ax = plt.subplots(figsize=(5.2, 4.6))
ax.plot([0, 1], [0, 1], color="#999", linestyle="--", label="идеально")
ax.plot([c["predicted"] for c in cal], [c["actual"] for c in cal], marker="o", color=VIOLET, linewidth=2.5, label="модель")
ax.set_xlabel("предсказанная явка")
ax.set_ylabel("фактическая явка")
ax.set_title("Калибровка прогноза явки\n(1 200 встреч, не участвовавших в обучении)", loc="left", fontweight="bold", fontsize=11)
ax.legend(frameon=False)
fig.tight_layout()
fig.savefig(DOCS / "calibration.png", dpi=160)

# 3. Качество выбранного плана.
q = pm["plan_quality"]
bars = [("случайный\nвариант", q["expected_guests_random_plan"], CORAL), ("суббота 19:00,\nкафе", q["expected_guests_saturday_19_cafe"], SUN),
        ("выбор\nML-модели", q["expected_guests_model_plan"], MINT), ("лучший\nвозможный", q["expected_guests_oracle_best"], "#cfcfe0")]
fig, ax = plt.subplots(figsize=(8, 4.2))
ax.bar([b[0] for b in bars], [b[1] for b in bars], color=[b[2] for b in bars], edgecolor=INK)
for i, b in enumerate(bars):
    ax.text(i, b[1] + 0.2, f"{b[1]:.1f}", ha="center", fontweight="bold")
ax.set_ylabel("сколько гостей придёт (в среднем)")
ax.set_title(f"Какой план выбирает модель: {q['scenarios']} сценариев", loc="left", fontweight="bold")
fig.tight_layout()
fig.savefig(DOCS / "plan_quality.png", dpi=160)

# 4. MAE прогноза явки против простых способов.
m = pm["mae_people"]
fig, ax = plt.subplots(figsize=(7, 3.4))
items = [("средняя явка\nпо сайту", m["global_average"], CORAL), ("средняя явка\nпо формату", m["per_kind_average"], SUN), ("ML-модель", m["model"], MINT)]
ax.barh([i[0] for i in items], [i[1] for i in items], color=[i[2] for i in items], edgecolor=INK)
for i, it in enumerate(items):
    ax.text(it[1] + 0.05, i, f"{it[1]:.2f}", va="center", fontweight="bold")
ax.set_xlabel("средняя ошибка, человек (меньше — лучше)")
ax.set_title("Ошибка прогноза числа пришедших", loc="left", fontweight="bold")
fig.tight_layout()
fig.savefig(DOCS / "mae.png", dpi=160)
print("графики:", sorted(p.name for p in DOCS.glob("*.png")))
