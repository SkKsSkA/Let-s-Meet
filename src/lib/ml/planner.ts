/**
 * Планировщик: модель (ml/train_planner.py) предсказывает долю приглашённых, которые придут,
 * для варианта «день · время · площадка». Перебираем варианты и берём лучший.
 * То, что человек указал сам (дата, время, место), не меняем — подбираем только остальное.
 */
import plannerJson from "./models/planner.json";
import { plannerFeatures, VENUES, type Venue } from "./features";
import { predictProba, type LinearModel } from "./linear";
import { addDays, type Clock } from "./normalize";

type PlannerModel = LinearModel & { hours: number[]; horizon: [number, number]; trainedOn: { events: number; source: string } };
const model = plannerJson as unknown as PlannerModel;

export const DEFAULT_GUESTS = 10;

const VENUE_WORDS: [RegExp, Venue][] = [
  [/антикафе/u, "anticafe"],
  [/кофейн|кофехан|кафе|coffee|caf[eé]/u, "cafe"],
  [/ресторан|мейрамхана|restaurant/u, "restaurant"],
  [/(?<!\p{L})бар|клуб|караоке|(?<!\p{L})bar(?!\p{L})|pub|паб/u, "bar"],
  [/лофт|loft/u, "loft"],
  [/библиотек|кітапхана|library/u, "library"],
  [/парк|саябақ|набережн|жағалау|бағ|сад(?!\p{L})|ботани|park/u, "park"],
  [/озер|көл|гор|тау|медеу|кок-тобе|көктөбе|дач|саяжай|природ|табиғат|капчагай|nature|lake|mountain/u, "nature"],
  [/офис|кеңсе|коворкинг|студи|office|coworking/u, "coworking"],
  [/дома|үйде|үйім|квартир|home/u, "home"],
];

export function venueOf(place: string): Venue | null {
  const s = place.toLowerCase();
  return VENUE_WORDS.find(([re]) => re.test(s))?.[1] ?? null;
}

export type PlanOption = { date: string; hour: number; venue: Venue; rate: number; expected: number };
export type Plan = {
  best: PlanOption;
  alternatives: (PlanOption & { change: "day" | "time" | "venue" })[];
  guests: number;
  guestsKnown: boolean;
  fixed: { date: boolean; time: boolean; venue: boolean };
  trainedOn: { events: number; source: string };
};

export function rate(kind: string, date: string, hour: number, venue: string, budget: number, guests: number, now: Clock): number {
  const d = new Date(`${date}T00:00:00Z`);
  const lead = Math.max(0, Math.round((d.getTime() - new Date(`${now.date}T00:00:00Z`).getTime()) / 86_400_000));
  return predictProba(model, plannerFeatures(kind, d.getUTCDay(), hour, venue, budget, guests, lead, d.getUTCMonth() + 1))[1];
}

export function plan(input: { kind: string; now: Clock; guests: number | null; budget: number; date: string | null; hour: number | null; venue: Venue | null }): Plan {
  const guests = input.guests ?? DEFAULT_GUESTS;
  const [from, to] = model.horizon;
  const dates = input.date ? [input.date] : Array.from({ length: to - from + 1 }, (_, i) => addDays(input.now.date, from + i));
  const hours = input.hour !== null ? [input.hour] : model.hours;
  const venues: readonly Venue[] = input.venue ? [input.venue] : VENUES;

  const options: PlanOption[] = [];
  for (const date of dates) for (const hour of hours) for (const venue of venues) {
    const r = rate(input.kind, date, hour, venue, input.budget, guests, input.now);
    options.push({ date, hour, venue, rate: r, expected: r * guests });
  }
  // При равенстве — более ранняя дата: чем раньше, тем меньше ждать.
  options.sort((a, b) => b.rate - a.rate || a.date.localeCompare(b.date) || a.hour - b.hour);
  const best = options[0];
  const alternatives: Plan["alternatives"] = [];
  const dayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
  const altDay = options.find(o => dayOf(o.date) !== dayOf(best.date) && o.hour === best.hour && o.venue === best.venue);
  const altTime = options.find(o => o.date === best.date && o.hour !== best.hour && o.venue === best.venue);
  const altVenue = options.find(o => o.date === best.date && o.hour === best.hour && o.venue !== best.venue);
  if (altDay) alternatives.push({ ...altDay, change: "day" });
  if (altTime) alternatives.push({ ...altTime, change: "time" });
  if (altVenue) alternatives.push({ ...altVenue, change: "venue" });
  return {
    best, alternatives, guests, guestsKnown: input.guests !== null,
    fixed: { date: Boolean(input.date), time: input.hour !== null, venue: Boolean(input.venue) },
    trainedOn: model.trainedOn,
  };
}
