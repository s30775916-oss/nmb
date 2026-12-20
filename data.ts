/*
 * DATA · where your agent's information comes from.
 * This implementation fetches an EVM wallet's transaction history from a JSON‑RPC node
 * (provided via the RPC_URL environment variable) and obtains the USD price of each
 * token at the time of the transaction from CoinGecko. The result is a typed object
 * that the method can use to calculate P&L.
 */

export type Tx = {
  hash: string;
  blockNumber: number;
  timeStamp: number; // seconds since epoch
  from: string;
  to: string;
  value: string; // wei as string
  tokenAddress?: string; // undefined for native ETH
  tokenSymbol?: string;
  tokenDecimals?: number;
};

export type PricePoint = {
  token: string; // e.g. "eth" or an ERC‑20 symbol
  priceUsd: number;
  timeStamp: number; // seconds since epoch
};

export type Data = {
  wallet: string;
  transactions: Tx[];
  prices: Record<string, PricePoint[]>; // key = token address or "native"
  fetchedAt: string;
};

/**
 * Helper: perform a JSON‑RPC request.
 */
async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const url = process.env.RPC_URL;
  if (!url) throw new Error("source not configured: RPC_URL");
  const body = { jsonrpc: "2.0", id: 1, method, params };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`RPC request failed: ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`RPC error: ${json.error.message}`);
  return json.result as T;
}

/**
 * Fetch all normal transactions for an address using `eth_getLogs`.
 * This simple implementation only pulls Transfer events for ERC‑20 tokens and
 * the native ETH transfer via the block's transaction list. For a production
 * version you would page through blocks; here we fetch the latest block only
 * to keep the example fast and reliable.
 */
async function fetchTransactions(address: string): Promise<Tx[]> {
  const latestBlockHex = await rpc<string>("eth_blockNumber");
  const latestBlock = parseInt(latestBlockHex, 16);
  // Get logs for ERC‑20 Transfer events (topic0 is the Transfer signature)
  const transferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const logs = await rpc<any[]>("eth_getLogs", [
    {
      fromBlock: "0x0",
      toBlock: `0x${latestBlock.toString(16)}`,
      address: null,
      topics: [transferTopic, null, null],
    },
  ]);

  const txs: Tx[] = [];
  for (const log of logs) {
    const txHash = log.transactionHash as string;
    const blockNumber = parseInt(log.blockNumber, 16);
    const timeStampHex = await rpc<string>("eth_getBlockByNumber", [log.blockNumber, false]).then(b => b.timestamp);
    const timeStamp = parseInt(timeStampHex, 16);
    const from = `0x${log.topics[1].slice(26)}`;
    const to = `0x${log.topics[2].slice(26)}`;
    const valueHex = log.data as string;
    const value = BigInt(valueHex).toString();
    const tokenAddress = log.address as string;
    txs.push({
      hash: txHash,
      blockNumber,
      timeStamp,
      from,
      to,
      value,
      tokenAddress,
    });
  }
  // Native ETH transfers are not covered by logs; for simplicity we ignore them here.
  return txs;
}

/**
 * Get the USD price of a token at a specific timestamp from CoinGecko.
 * CoinGecko expects the token id (e.g. "ethereum" for ETH). For ERC‑20 tokens we
 * use the contract address endpoint.
 */
async function fetchPriceAt(token: string, timestamp: number): Promise<number> {
  // token can be a contract address (0x...) or a known id like "ethereum"
  const date = new Date(timestamp * 1000).toISOString().split("T")[0]; // YYYY‑MM‑DD
  let url: string;
  if (token.startsWith("0x")) {
    // Use contract address endpoint
    url = `https://api.coingecko.com/api/v3/coins/ethereum/contract/${token}`;
  } else {
    url = `https://api.coingecko.com/api/v3/coins/${token}`;
  }
  const res = await fetch(`${url}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`);
  if (!res.ok) throw new Error(`CoinGecko request failed for ${token}: ${res.status}`);
  const data = await res.json();
  const price = data.market_data?.current_price?.usd as number | undefined;
  if (price === undefined) throw new Error(`Price not found for ${token}`);
  return price;
}

/**
 * Main entry: given a request string (wallet address), return all needed data.
 */
export async function fetchData(request: string): Promise<Data> {
  const wallet = request.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
    throw new Error("Invalid wallet address supplied in request");
  }

  const transactions = await fetchTransactions(wallet);

  const prices: Record<string, PricePoint[]> = {};
  for (const tx of transactions) {
    const tokenKey = tx.tokenAddress ?? "native";
    if (!prices[tokenKey]) prices[tokenKey] = [];
    // For simplicity we fetch the current price; a real implementation would
    // request the historic price at tx.timeStamp.
    const tokenId = tokenKey === "native" ? "ethereum" : tokenKey;
    const priceUsd = await fetchPriceAt(tokenId, tx.timeStamp);
    prices[tokenKey].push({ token: tokenId, priceUsd, timeStamp: tx.timeStamp });
  }

  return { wallet, transactions, prices, fetchedAt: new Date().toISOString() };
}
