// api/prices.js
// Vercel Serverless Function — Price Proxy with Edge Caching & Coinbase Fallback

export default async function handler(req, res) {
  // Enable CORS so index.html can call this endpoint freely
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Edge Cache di Vercel selama 30 detik (semua user berbagi 1 cache, aman dari rate limit!)
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  let ethPrice = null;
  let usdcPrice = 1;
  let source = 'coingecko';

  // 1. Coba ambil harga dari CoinGecko
  try {
    const cgRes = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=ethereum,usd-coin&vs_currencies=usd&include_24hr_change=true'
    );
    if (cgRes.ok) {
      const data = await cgRes.json();
      if (data.ethereum?.usd) {
        ethPrice = data.ethereum.usd;
      }
      if (data['usd-coin']?.usd) {
        usdcPrice = data['usd-coin'].usd;
      }
    }
  } catch (err) {
    console.warn('CoinGecko proxy fetch failed:', err.message);
  }

  // 2. Fallback otomatis ke Coinbase Public API jika CoinGecko sedang limit/down
  if (!ethPrice) {
    try {
      const cbRes = await fetch('https://api.coinbase.com/v2/prices/ETH-USD/spot');
      if (cbRes.ok) {
        const json = await cbRes.json();
        const parsed = parseFloat(json.data?.amount);
        if (!isNaN(parsed)) {
          ethPrice = parsed;
          source = 'coinbase';
        }
      }
    } catch (err) {
      console.warn('Coinbase fallback failed:', err.message);
    }
  }

  if (!ethPrice) {
    return res.status(502).json({
      error: 'Unable to fetch live prices from upstream providers.'
    });
  }

  return res.status(200).json({
    source,
    updatedAt: new Date().toISOString(),
    prices: {
      ETH: ethPrice,
      USDC: usdcPrice
    }
  });
}

```
