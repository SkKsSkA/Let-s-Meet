import type { Features } from "./features";

/** Экспорт sklearn LogisticRegression: только значимые веса, по признаку — пары [класс, вес]. */
export type LinearModel = {
  classes: string[];
  bias: number[];
  weights: Record<string, [number, number][]>;
};

export function predictProba(model: LinearModel, features: Features): number[] {
  const scores = [...model.bias];
  for (const [name, value] of Object.entries(features)) {
    const pairs = model.weights[name];
    if (!pairs) continue;
    for (const [k, w] of pairs) scores[k] += w * value;
  }
  const max = Math.max(...scores);
  const exp = scores.map(s => Math.exp(s - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map(e => e / sum);
}

export function argmax(values: number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i;
  return best;
}
