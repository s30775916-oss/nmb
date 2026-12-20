/*
 * TEST · runs your method on a real example, without Elyra.
 * Run it with: npm test
 * This file now runs the agent on a few realistic requests and prints the results.
 */
import { run } from "./method.js";

async function main() {
  const requests = [
    "BTC 3 days",
    "ETH 5 days",
    "SOL 2 days",
  ];

  for (const req of requests) {
    try {
      console.log(`\nRequest: ${req}`);
      const result = await run(req);
      console.log(result);
    } catch (err) {
      console.error(`Error processing request '${req}':`, err);
    }
  }
}

main();
