export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "https://paulissales.com");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Method not allowed"
    });
  }

  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const priceId = process.env.STRIPE_PLAN_PRICE_ID;

    if (!secretKey || !priceId) {
      return res.status(500).json({
        ok: false,
        error: "Payment configuration missing"
      });
    }

    const sessionId = req.body?.session_id;

    if (
      typeof sessionId !== "string" ||
      !/^cs_(live|test)_[a-zA-Z0-9]+$/.test(sessionId) ||
      sessionId.length > 255
    ) {
      return res.status(400).json({
        ok: false,
        error: "Invalid checkout session"
      });
    }

    const response = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=line_items`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`
        }
      }
    );

    const session = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        ok: false,
        error: "Unable to verify payment"
      });
    }

    const items = session.line_items?.data || [];

    const validProduct =
      items.length === 1 &&
      items[0].price?.id === priceId &&
      items[0].quantity === 1 &&
      session.metadata?.product === "30-day-customer-plan";

    if (
      session.payment_status !== "paid" ||
      session.status !== "complete" ||
      session.mode !== "payment" ||
      session.livemode !== true ||
      !validProduct
    ) {
      return res.status(403).json({
        ok: false,
        paid: false,
        error: "Payment not confirmed"
      });
    }

    return res.status(200).json({
      ok: true,
      paid: true
    });

  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "Payment verification failed"
    });
  }
}
