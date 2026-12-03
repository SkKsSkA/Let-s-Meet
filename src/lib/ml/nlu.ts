/**
 * Понимание запроса: язык → казахские буквы → разметка слов → поля с уверенностью.
 * Модели обучены в ml/train_nlu.py (логистическая регрессия + Viterbi).
 */
import diacriticsJson from "./models/diacritics.json";
import kindJson from "./models/kind.json";
import langJson from "./models/lang.json";
import taggerJson from "./models/tagger.json";
import { bagFeatures, charFeatures, stripKk, tokenFeatures, tokenize, type Token } from "./features";
import { argmax, predictProba, type LinearModel } from "./linear";

type Tagger = LinearModel & { transitions: { m: number[][]; start: number[] } };

const tagger = taggerJson as unknown as Tagger;
const kindModel = kindJson as unknown as LinearModel;
const langModel = langJson as unknown as LinearModel;
const diacritics = diacriticsJson as unknown as Record<string, LinearModel>;

export const SLOTS = ["TITLE", "DATE", "TIME", "PLACE", "GUESTS", "BUDGET", "DRESS"] as const;
export type Slot = (typeof SLOTS)[number];
export type Span = { slot: Slot; text: string; from: number; to: number; confidence: number };

export function detectLanguage(text: string): { lang: string; confidence: number } {
  const p = predictProba(langModel, bagFeatures(text));
  const k = argmax(p);
  return { lang: langModel.classes[k], confidence: p[k] };
}

/** «туган кун» → «туған күн»: для каждой неоднозначной буквы своя модель. */
export function restoreKazakhWord(word: string): string {
  const low = word.toLowerCase();
  const chars = Array.from(low);
  const out = chars.map((c, i) => {
    const model = diacritics[c];
    if (!model) return c;
    return model.classes[argmax(predictProba(model, charFeatures(low, i)))];
  });
  const original = Array.from(word);
  return out.map((c, i) => (original[i] !== original[i].toLowerCase() ? c.toUpperCase() : c)).join("");
}

export function restoreKazakh(text: string): string {
  return text.replace(/[Ѐ-ӿ]+/g, restoreKazakhWord);
}

const HAS_KK = /[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/u;

function viterbi(probs: number[][]): number[] {
  const K = tagger.classes.length;
  const lp = probs.map(row => row.map(p => Math.log(Math.max(p, 1e-9))));
  let score = lp[0].map((v, k) => v + tagger.transitions.start[k]);
  const back: number[][] = [];
  for (let t = 1; t < probs.length; t++) {
    const next: number[] = [];
    const ptr: number[] = [];
    for (let k = 0; k < K; k++) {
      let best = -Infinity, arg = 0;
      for (let j = 0; j < K; j++) {
        const v = score[j] + tagger.transitions.m[j][k];
        if (v > best) { best = v; arg = j; }
      }
      next.push(best + lp[t][k]);
      ptr.push(arg);
    }
    score = next;
    back.push(ptr);
  }
  let k = argmax(score);
  const path = [k];
  for (let t = back.length - 1; t >= 0; t--) {
    k = back[t][k];
    path.push(k);
  }
  return path.reverse();
}

export type Understanding = {
  text: string;
  restored: boolean;
  lang: string;
  tokens: Token[];
  tags: string[];
  spans: Span[];
  kind: { value: string; confidence: number; ranking: { kind: string; p: number }[] };
};

export function understand(input: string): Understanding {
  const { lang } = detectLanguage(input);
  // Восстанавливаем буквы, только если человек печатал по-казахски без казахских букв.
  const restored = lang === "kk" && !HAS_KK.test(input);
  const text = restored ? restoreKazakh(input) : input;
  const tokens = tokenize(text);
  const words = tokens.map(t => t.text);
  const probs = words.map((_, i) => predictProba(tagger, tokenFeatures(words, i)));
  const tags = words.length ? viterbi(probs).map(k => tagger.classes[k]) : [];

  const spans: Span[] = [];
  let cur: { slot: Slot; from: number; conf: number[] } | null = null;
  const close = (end: number) => {
    if (!cur) return;
    spans.push({
      slot: cur.slot,
      text: text.slice(tokens[cur.from].start, tokens[end - 1].end),
      from: cur.from,
      to: end,
      confidence: Math.min(...cur.conf),
    });
    cur = null;
  };
  tags.forEach((tag, i) => {
    const slot = tag.slice(2) as Slot;
    const k = tagger.classes.indexOf(tag);
    if (tag === "O" || tag.startsWith("B-") || (cur && cur.slot !== slot)) close(i);
    if (tag !== "O") {
      if (!cur) cur = { slot, from: i, conf: [] };
      cur.conf.push(probs[i][k]);
    }
  });
  close(tags.length);

  const kp = predictProba(kindModel, bagFeatures(text));
  const ranking = kindModel.classes.map((kind, i) => ({ kind, p: kp[i] })).sort((a, b) => b.p - a.p);
  return { text, restored, lang, tokens, tags, spans, kind: { value: ranking[0].kind, confidence: ranking[0].p, ranking: ranking.slice(0, 3) } };
}

export { stripKk };
