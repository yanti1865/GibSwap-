// api/quote.js
// Vercel Serverless Function for GibSwap DEX — Uniswap Trading API Proxy

export default async function handler(req, res) {
  // Enable CORS so index.html can call this endpoint
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use GET or POST.' });
  }

  try {
    // Support both GET query params and POST JSON body
    const params = req.method === 'POST' ? req.body : req.query;
    const {
      sellToken,
      buyToken,
      sellAmount,
      taker,
      chainId = '8453', // Default: Base Mainnet (8453)
      slippageBps = '50' // Default: 0.5% (50 basis points)
    } = params || {};

    if (!sellToken || !buyToken || !sellAmount) {
      return res.status(400).json({
        error: 'Missing required parameters: sellToken, buyToken, and sellAmount.'
      });
    }

    // Use Environment Variable in Vercel (recommended)
    // Add UNISWAP_API_KEY in Vercel -> Project Settings -> Environment Variables
    const UNISWAP_API_KEY = process.env.UNISWAP_API_KEY;

    if (!UNISWAP_API_KEY) {
      return res.status(503).json({
        error: 'UNISWAP_API_KEY is not configured in Vercel Environment Variables.'
      });
    }

    // Common token addresses on Base Mainnet (Chain ID: 8453)
    // Uniswap Trading API uses WETH address or native token conventions depending on route
    const BASE_TOKENS = {
      ETH: '0x0000000000000000000000000000000000000000',
      WETH: '0x4200000000000000000000000000000000000006',
      USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      USDT: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2'
    };

    const resolveToken = (token) => BASE_TOKENS[token.toUpperCase()] || token;

    const tokenIn = resolveToken(sellToken);
    const tokenOut = resolveToken(buyToken);

    const requestBody = {
      type: 'EXACT_INPUT',
      amount: String(sellAmount),
      tokenInChainId: Number(chainId),
      tokenOutChainId: Number(chainId),
      tokenIn,
      tokenOut,
      swapper: taker || '0x0000000000000000000000000000000000000000',
      slippageTolerance: Number(slippageBps) / 100
    };

    const uniResponse = await fetch('https://trade-api.gateway.uniswap.org/v1/quote', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': UNISWAP_API_KEY
      },
      body: JSON.stringify(requestBody)
    });

    const data = await uniResponse.json();

    if (!uniResponse.ok) {
      return res.status(uniResponse.status).json({
        error: 'Failed to fetch quote from Uniswap Trading API',
        details: data
      });
    }

    return res.status(200).json({
      provider: 'Uniswap Trading API',
      chainId: Number(chainId),
      buyAmount: data.quote?.output?.amount || '0',
      gasEstimate: data.quote?.gasUseEstimate || '0',
      gasFeeUSD: data.quote?.gasFeeUSD || null,
      routing: data.routing || 'CLASSIC',
      quote: data.quote,
      raw: data
    });

  } catch (err) {
    console.error('Uniswap Quote API Error:', err);
    return res.status(500).json({
      error: 'Internal server error while fetching quote.',
      details: err.message
    });
  }
}