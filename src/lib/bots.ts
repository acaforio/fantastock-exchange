import "server-only";
import bcrypt from "bcryptjs";
import { randomBytes, randomInt } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ANIMALS, BACKGROUNDS } from "./avatars";
import { equalWeights } from "./portfolio-rules";
import { getNow } from "./clock";

// Giocatori finti per le prove (solo con la macchina del tempo attiva). Nickname "bot.<nome>".
const POOL: [string, string, string][] = [
  ["AAPL", "Apple Inc.", "NasdaqGS"],
  ["MSFT", "Microsoft Corporation", "NasdaqGS"],
  ["NVDA", "NVIDIA Corporation", "NasdaqGS"],
  ["AMZN", "Amazon.com, Inc.", "NasdaqGS"],
  ["GOOGL", "Alphabet Inc.", "NasdaqGS"],
  ["META", "Meta Platforms, Inc.", "NasdaqGS"],
  ["TSLA", "Tesla, Inc.", "NasdaqGS"],
  ["JPM", "JPMorgan Chase & Co.", "NYSE"],
  ["KO", "The Coca-Cola Company", "NYSE"],
  ["DIS", "The Walt Disney Company", "NYSE"],
  ["NFLX", "Netflix, Inc.", "NasdaqGS"],
  ["XOM", "Exxon Mobil Corporation", "NYSE"],
  ["RACE.MI", "Ferrari N.V.", "Milan"],
  ["ENI.MI", "Eni S.p.A.", "Milan"],
  ["ISP.MI", "Intesa Sanpaolo S.p.A.", "Milan"],
  ["SAP.DE", "SAP SE", "XETRA"],
  ["MC.PA", "LVMH Moët Hennessy Louis Vuitton", "Paris"],
  ["7203.T", "Toyota Motor Corporation", "Tokyo"],
];

const NAMES = ["Toro", "Orso", "Lupo", "Squalo", "Balena", "Falco", "Volpe", "Gufo", "Tigre", "Leone", "Drago", "Bisonte"];

export async function createBots(sessionId: number, count: number, numStocks: number): Promise<string[]> {
  const db = await getDb();
  await db
    .insert(schema.stocks)
    .values(
      POOL.map(([symbol, name, exchange]) => ({
        symbol,
        name,
        exchange,
        currency: symbol.endsWith(".T") ? "JPY" : symbol.includes(".") ? "EUR" : "USD",
        logoUrl: `https://financialmodelingprep.com/image-stock/${symbol}.png`,
      })),
    )
    .onConflictDoNothing();
  const passwordHash = await bcrypt.hash(randomBytes(12).toString("hex"), 6);
  const bgs = Object.keys(BACKGROUNDS);
  const created: string[] = [];
  for (let i = 0; i < count; i++) {
    const nickname = `bot.${NAMES[randomInt(NAMES.length)]}${randomInt(10, 100)}`;
    const avatar = `a-${ANIMALS[randomInt(ANIMALS.length)].id}:${bgs[randomInt(bgs.length)]}`;
    const [user] = await db
      .insert(schema.users)
      .values({ nickname, nicknameLower: nickname.toLowerCase(), passwordHash, avatar })
      .onConflictDoNothing()
      .returning({ id: schema.users.id });
    if (!user) continue;
    // nelle stagioni con iscrizione i bot si iscrivono da soli (nelle altre non conta)
    const [session] = await db.select({ seasonId: schema.sessions.seasonId }).from(schema.sessions).where(eq(schema.sessions.id, sessionId));
    if (session) await db.insert(schema.seasonEntries).values({ seasonId: session.seasonId, userId: user.id, joinedAt: await getNow() }).onConflictDoNothing();
    const picks = [...POOL].sort(() => Math.random() - 0.5).slice(0, numStocks);
    const weights = equalWeights(picks.length);
    const [p] = await db
      .insert(schema.portfolios)
      .values({ sessionId, userId: user.id, name: `Strategia ${nickname.slice(4)}`, status: "draft" })
      .returning({ id: schema.portfolios.id });
    await db.insert(schema.portfolioItems).values(picks.map(([symbol], j) => ({ portfolioId: p.id, symbol, weight: weights[j] })));
    created.push(nickname);
  }
  return created;
}

export async function deleteBots(): Promise<number> {
  const db = await getDb();
  const removed = await db.delete(schema.users).where(like(schema.users.nicknameLower, "bot.%")).returning({ id: schema.users.id });
  return removed.length;
}
