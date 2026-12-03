"""Ручной тест: requests_manual.txt (разметка [МЕТКА текст]) → requests_manual.jsonl."""
import json, re, pathlib
from textproc import tokenize

HERE = pathlib.Path(__file__).resolve().parent
KINDS = ["День рождения", "Вечеринка", "Выезд на природу", "Книжный клуб", "Пробежка", "Настольные игры", "Тимбилдинг"]
# Формат встречи для каждой строки файла (индекс в KINDS), проставлен вручную.
KIND_OF_LINE = [1, 2, 3, 4, 0, 0, 0, 0, 4, 5, 5, 1, 6, 6, 3, 2, 2, 1, 0, 2, 5, 1, 0, 4, 1, 3, 5, 0, 4, 5, 1, 2, 2, 1, 4, 6, 0, 0, 3, 2]
LANG_OF_LINE = ["ru"] * 6 + ["kk", "kk", "kk", "ru", "ru", "ru", "ru", "kk", "kk", "kk", "ru", "ru", "ru", "ru", "ru", "kk", "kk", "ru", "ru", "ru", "kk", "ru", "kk", "kk", "ru", "ru", "kk", "kk", "ru", "ru", "kk", "ru", "kk", "ru"]

rows = []
for line in (HERE / "data/requests_manual.txt").read_text().splitlines():
    if not line.strip() or line.startswith("#"):
        continue
    text, spans = "", []
    for m in re.finditer(r"\[(\w+) ([^\]]+)\]|([^\[]+)", line.strip()):
        if m.group(1):
            start = len(text)
            text += m.group(2)
            spans.append((start, len(text), m.group(1)))
        else:
            text += m.group(3)
    toks = tokenize(text)
    tags = []
    for _, a, b in toks:
        label = "O"
        for s, e, l in spans:
            if a >= s and b <= e:
                label = ("B-" if a == s else "I-") + l
        tags.append(label)
    i = len(rows)
    rows.append({"text": text, "tokens": [t for t, _, _ in toks], "tags": tags, "kind": KINDS[KIND_OF_LINE[i]], "lang": LANG_OF_LINE[i]})
assert len(rows) == len(KIND_OF_LINE) == len(LANG_OF_LINE), (len(rows), len(KIND_OF_LINE), len(LANG_OF_LINE))
with open(HERE / "data/requests_manual.jsonl", "w") as f:
    for r in rows:
        f.write(json.dumps(r, ensure_ascii=False) + "\n")
print("ручной тест:", len(rows))
