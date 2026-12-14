// Run with node --env-file=apps/server/.env.local scripts/evaluate-search.mjs
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import { embedMany, cosineSimilarity } from "ai"
import { MODEL } from "../convex/lib/embedding_config.ts"

const notes = {
  pricing:
    "Subscription pricing strategy\n\n## Plans\nFree for individuals. Monthly and annual fees for teams. Compare trial conversion and customer willingness to pay before choosing a price.",
  billing: "Stripe invoices\n\nRetry failed card payments after three days.",
  bread:
    "Sourdough starter\n\nFeed equal parts flour and water daily. Watch for bubbles and a doubling in volume.",
  running:
    "Half marathon preparation\n\nSunday long runs, easy recovery miles and a weekly tempo session.",
  plants:
    "Indoor herbs\n\nBasil needs sunlight and moist soil. Grow mint in a separate pot on the windowsill.",
  trip: "Kyoto itinerary\n\n## Day one\n- Bamboo grove\n- Golden Pavilion\n## Day two\nTake the early train to the shrine before the crowds.",
  hiring:
    "Engineering interview rubric\n\nEvaluate candidates on debugging, collaboration and code clarity.",
  database:
    "Postgres query optimization\n\nInspect slow SQL with EXPLAIN ANALYZE. Add indexes on frequently filtered columns.",
  music: "Piano practice schedule",
  coffee:
    "Espresso extraction\n\nIf shots taste sour and finish too fast, grind finer.",
  camera:
    "Night photography\n\nUse a tripod, low ISO and a long exposure to capture stars.",
  moving:
    "Apartment move checklist\n\nPack boxes by room, redirect mail and transfer utilities.",
  bike: "Bicycle maintenance\n\nRepair a punctured inner tube with a patch or replace it.",
  budget:
    "Household budget\n\nTrack groceries, rent and monthly expenses against take-home pay.",
  meeting:
    "Weekly team retrospective\n\nWhat went well? What blocked delivery? Assign follow-up tasks.",
  garden: "Planting tomatoes outdoors after the last frost",
  kitchen:
    "Vegetable soup\n\nSimmer carrots and celery with stock for twenty minutes.",
  pets: "Dog obedience training",
  design: "Accessible color contrast for dark mode",
  travel: "Packing list for a winter trip to Iceland",
  legal: "Lease renewal dates",
  sales: "Quarterly sales forecast",
  ocean: "Coral reef conservation",
  wood: "Building a walnut bookshelf",
  sleep: "Sleep diary and evening routine",
  weather: "How thunderstorms form",
  marketing: "Newsletter subject line experiments",
  laundry: "Removing ink stains from cotton",
  games: "Chess openings for beginners",
  art: "Watercolor landscape techniques",
}
const cases = [
  ["How should I charge customers?", "pricing"],
  ["unpaid card transactions", "billing"],
  ["how to feed sourdough", "bread"],
  ["training for a 13 mile race", "running"],
  ["growing basil inside", "plants"],
  ["temples to see in Japan", "trip"],
  ["assessing software developer applicants", "hiring"],
  ["speed up slow database queries", "database"],
  ["piano practice", "music"],
  ["why is my espresso sour", "coffee"],
  ["shooting stars with a camera", "camera"],
  ["changing address and packing boxes", "moving"],
  ["fix a flat tire on my bike", "bike"],
  ["monthly spending at home", "budget"],
  ["team retrospective action items", "meeting"],
  ["medieval heraldry"],
  ["volcanic eruptions"],
  ["French verb conjugation"],
  ["knitting wool socks"],
  ["Antarctic penguin migration"],
]
const model = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
}).textEmbeddingModel(MODEL)
const ids = Object.keys(notes)
const { embeddings } = await embedMany({
  model,
  values: [...Object.values(notes), ...cases.map(([q]) => q)],
  maxRetries: 0,
})
const ranked = cases.map(([, expected], i) => ({
  expected,
  hits: ids
    .map((id, j) => ({
      id,
      score: cosineSimilarity(embeddings[j], embeddings[i + ids.length]),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5),
}))
const rows = []
for (let i = 25; i <= 75; i += 5) {
  const threshold = i / 100
  let correct = 0,
    returned = 0,
    empty = 0,
    covered = 0
  for (const { expected, hits } of ranked) {
    const accepted = hits.filter((hit) => hit.score >= threshold)
    returned += accepted.length
    const relevant = accepted.filter((hit) => hit.id === expected).length
    correct += relevant
    if (relevant) covered++
    if (!expected && !accepted.length) empty++
  }
  rows.push({
    threshold,
    precision: correct / (returned || 1),
    coverage: covered / 15,
    empty,
  })
}
console.table(rows)
const best = rows
  .filter((r) => r.precision >= 0.8 && r.coverage >= 0.8 && r.empty >= 4)
  .sort((a, b) => b.coverage - a.coverage || b.precision - a.precision)[0]
console.log(best ?? "No qualifying threshold")
if (!best) process.exitCode = 1
