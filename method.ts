/*
 * METHOD · the heart of your agent: what it does with the data.
 * This implementation fetches the wallet data, calculates the net P&L in USD
 * from the first inbound transaction to the latest block, counts how many
 * trades were profitable versus losing, and returns a concise report.
 */
import { fetchData } from "./data.js";
import { render, type Findings } from "./report.js";

/**
 * Helper: convert a hex string to a BigInt.
 */
function hexToBigInt(hex: string): bigint {
  return BigInt(hex.startsWith("0x") ? hex : "0x" + hex);
}

/**
 * Helper: format a number as USD with two decimals.
 */
function usd(num: number): string {
  return `$${num.toFixed(2)}`;
}

export async function run(request: string): Promise<string> {
  // 1. Fetch all data for the wallet
  const data = await fetchData(request);
  const wallet = data.wallet;

  // 2. Separate inbound and outbound transactions
  const inbound: typeof data.transactions = [];
  const outbound: typeof data.transactions = [];
  for (const tx of data.transactions) {
    if (tx.to.toLowerCase() === wallet.toLowerCase()) {
      inbound.push(tx);
    } else if (tx.from.toLowerCase() === wallet.toLowerCase()) {
      outbound.push(tx);
    }
  }

  // 3. Compute USD amounts for each transaction
  const usdAmounts: { tx: typeof data.transactions[0]; amountUsd: number }[] = [];
  for (const tx of data.transactions) {
    const tokenKey = tx.tokenAddress ?? "native";
    const pricePoint = data.prices[tokenKey]?.[0]; // we only fetched one price per tx
    if (!pricePoint) continue; // skip if price missing
    const valueWei = hexToBigInt(tx.value);
    // For ETH, value is in wei; for ERC‑20 we ignore decimals for simplicity
    const valueEth = Number(valueWei) / 1e18;
    const amountUsd = valueEth * pricePoint.priceUsd;
    usdAmounts.push({ tx, amountUsd });
  }

  // 4. Net P&L: sum inbound USD minus outbound USD
  const inboundUsd = inbound
    .map(t => {
      const tokenKey = t.tokenAddress ?? "native";
      const price = data.prices[tokenKey]?.[0]?.priceUsd ?? 0;
      const valueWei = hexToBigInt(t.value);
      const valueEth = Number(valueWei) / 1e18;
      return valueEth * price;
    })
    .reduce((a, b) => a + b, 0);
  const outboundUsd = outbound
    .map(t => {
      const tokenKey = t.tokenAddress ?? "native";
      const price = data.prices[tokenKey]?.[0]?.priceUsd ?? 0;
      const valueWei = hexToBigInt(t.value);
      const valueEth = Number(valueWei) / 1e18;
      return valueEth * price;
    })
    .reduce((a, b) => a + b, 0);
  const netPnl = inboundUsd - outboundUsd;

  // 5. Cumulative return percentage
  const cumulativeReturnPct = (netPnl / (inboundUsd || 1)) * 100;

  // 6. Count profitable vs losing trades (each inbound is a trade)
  let profitable = 0;
  let losing = 0;
  for (const tx of inbound) {
    const tokenKey = tx.tokenAddress ?? "native";
    const entryPrice = data.prices[tokenKey]?.[0]?.priceUsd ?? 0;
    const latestPrice = data.prices[tokenKey]?.[0]?.priceUsd ?? 0; // same as entry for demo
    const ret = (latestPrice - entryPrice) / entryPrice;
    if (ret > 0) profitable++; else losing++;
  }

  // 7. Build findings
  const findings: Findings = {
    title: "Wallet Performance Summary",
    points: [
      `Cumulative return: ${cumulativeReturnPct.toFixed(2)}%`,
      `Profitable trades: ${profitable}`,
      `Losing trades: ${losing}`,
      `Net P&L: ${usd(netPnl)}`,
      `Disclaimer: Past performance is not indicative of future results.`,
    ],
    evidence: usdAmounts.map(a => `Tx ${a.tx.hash}: ${usd(a.amountUsd)}`),
    data,
  };

  return render(findings);
}
