export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "https://paulissales.com");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const priceId = process.env.STRIPE_PLAN_PRICE_ID;
    const kvUrl = process.env.UPSTASH2_KV_REST_API_URL;
    const kvToken = process.env.UPSTASH2_KV_REST_API_TOKEN;

    if (!secretKey || !priceId || !kvUrl || !kvToken) {
      return res.status(500).json({
        error: "Payment or storage configuration missing"
      });
    }

    const body = req.body || {};

    const limits = {
      product: 500,
      customer: 500,
      offer: 12000,
      score: 20,
      location: 500,
      resources: 2000,
      budget: 500
    };

    const customerData = {};

    for (const [key, limit] of Object.entries(limits)) {
      customerData[key] = String(body[key] ?? "")
        .trim()
        .slice(0, limit);
    }

    if (!customerData.product ||
        !customerData.customer ||
        !customerData.offer) {
      return res.status(400).json({
        error: "Missing customer or offer information"
      });
    }

    customerData.createdAt = new Date().toISOString();

    const params = new URLSearchParams();

    params.append("mode", "payment");
    params.append("line_items[0][price]", priceId);
    params.append("line_items[0][quantity]", "1");

    params.append(
      "success_url",
      "https://paulissales.com/30-day-plan/?session_id={CHECKOUT_SESSION_ID}"
    );

    params.append(
      "cancel_url",
      "https://paulissales.com/"
    );

    params.append(
      "metadata[product]",
      "30-day-customer-plan"
    );

    const response = await fetch(
      "https://api.stripe.com/v1/checkout/sessions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: params.toString()
      }
    );

    const session = await response.json();

    if (!response.ok || !session.url || !session.id) {
      return res.status(502).json({
        error: "Unable to create checkout session"
      });
    }

    const storageResponse = await fetch(kvUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kvToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify([
        "SET",
        `customerplan:${session.id}`,
        JSON.stringify(customerData),
        "EX",
        604800
      ])
    });

    const storageResult = await storageResponse.json();

    if (!storageResponse.ok || storageResult.result !== "OK") {
      return res.status(502).json({
        error: "Unable to save customer information"
      });
    }

    return res.status(200).json({
      ok: true,
      url: session.url
    });

  } catch (error) {
    return res.status(500).json({
      error: "Unable to start checkout"
    });
  }
}
