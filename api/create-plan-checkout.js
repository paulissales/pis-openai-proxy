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

    if (!secretKey || !priceId) {
      return res.status(500).json({
        error: "Payment configuration missing"
      });
    }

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

    if (!response.ok || !session.url) {
      return res.status(502).json({
        error: "Unable to create checkout session"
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
