"""Предсказания Python-моделей для проверки, что TypeScript на сайте считает то же самое."""
import json, math, pathlib, re
import numpy as np
from textproc import tokenize, token_features, bag_features, char_features
from train_nlu import predict_proba_sparse, viterbi

HERE = pathlib.Path(__file__).resolve().parent
M = HERE.parent / "src/lib/ml/models"
tagger, kind, lang, dia = (json.loads((M / f"{n}.json").read_text()) for n in ("tagger", "kind", "lang", "diacritics"))


def best(model, f):
    p = predict_proba_sparse(model["weights"], model["bias"], len(model["classes"]), f)
    return model["classes"][int(np.argmax(p))]


def restore(text):
    def word(w):
        low = w.lower()
        chars = [best(dia[c], char_features(low, i)) if c in dia else c for i, c in enumerate(low)]
        return "".join(r.upper() if o.isupper() else r for r, o in zip(chars, w))
    return re.sub(r"[Ѐ-ӿ]+", lambda m: word(m.group()), text)


rows = [json.loads(l) for name in ("requests_test.jsonl", "requests_manual.jsonl") for l in open(HERE / "data" / name)][:600]
out = []
for r in rows:
    text = r["text"]
    lg = best(lang, bag_features(text))
    if lg == "kk" and not re.search("[әғқңөұүһіӘҒҚҢӨҰҮҺІ]", text):
        text = restore(text)
    toks = [t for t, _, _ in tokenize(text)]
    probs = [predict_proba_sparse(tagger["weights"], tagger["bias"], len(tagger["classes"]), token_features(toks, i)) for i in range(len(toks))]
    tags = viterbi(probs, tagger["classes"], tagger["transitions"]) if toks else []
    out.append({"input": r["text"], "lang": lg, "text": text, "tags": tags, "kind": best(kind, bag_features(text))})
(HERE / "reports/python_predictions.json").write_text(json.dumps(out, ensure_ascii=False))
print("предсказаний:", len(out))
