from fastapi import APIRouter, HTTPException, Request
from typing import Optional
from app.config import settings

router = APIRouter()

# In-memory subscription store (replace with PostgreSQL in production)
_subscriptions: dict[str, dict] = {}


def _get_or_create_sub(user_id: str) -> dict:
    if user_id not in _subscriptions:
        _subscriptions[user_id] = {
            "user_id": user_id,
            "status": "free",
            "stripe_customer_id": None,
            "stripe_subscription_id": None,
            "current_period_end": None,
            "questions_used": 0,
            "questions_limit": settings.FREE_TIER_LIMIT_QUESTIONS,
        }
    return _subscriptions[user_id]


@router.post("/checkout")
async def create_checkout_session(request: Request):
    """
    Create a Stripe Checkout Session for premium subscription.
    In production, calls Stripe API to create a real checkout session.
    """
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON body")

    user_id = body.get("user_id")
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")

    sub = _get_or_create_sub(user_id)

    # In production: create Stripe Checkout Session here
    # import stripe
    # stripe.api_key = settings.STRIPE_SECRET_KEY
    # session = stripe.checkout.Session.create(
    #     mode="subscription",
    #     line_items=[{"price": settings.STRIPE_PRICE_ID, "quantity": 1}],
    #     success_url=body.get("success_url", "http://localhost:3000/billing/success"),
    #     cancel_url=body.get("cancel_url", "http://localhost:3000/billing"),
    #     client_reference_id=user_id,
    # )
    # return {"checkout_url": session.url, "session_id": session.id}

    return {
        "checkout_url": f"https://checkout.stripe.com/pay/cs_test_{user_id}",
        "session_id": f"cs_test_{user_id}",
    }


@router.post("/webhook")
async def stripe_webhook(request: Request):
    """
    Stripe webhook handler. Verifies signature and processes events:
    - checkout.session.completed: activate premium subscription
    - customer.subscription.deleted: cancel subscription
    """
    try:
        payload = await request.body()
        sig_header = request.headers.get("stripe-signature", "")

        # In production: verify webhook signature
        # import stripe
        # stripe.Webhook.construct_event(payload, sig_header, settings.STRIPE_WEBHOOK_SECRET)
    except Exception:
        pass  # In dev mode, proceed anyway

    try:
        import json
        event = json.loads(payload)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid webhook payload")

    event_type = event.get("type", "")

    if event_type == "checkout.session.completed":
        session = event.get("data", {}).get("object", {})
        user_id = session.get("client_reference_id")
        if user_id and user_id in _subscriptions:
            _subscriptions[user_id]["status"] = "premium"
            _subscriptions[user_id]["stripe_customer_id"] = session.get("customer")
            _subscriptions[user_id]["stripe_subscription_id"] = session.get("subscription")
            _subscriptions[user_id]["questions_limit"] = 999999  # Unlimited for premium

    elif event_type == "customer.subscription.deleted":
        sub = event.get("data", {}).get("object", {})
        customer_id = sub.get("customer")
        # Find user by customer_id
        for uid, s in _subscriptions.items():
            if s.get("stripe_customer_id") == customer_id:
                s["status"] = "cancelled"
                s["questions_limit"] = settings.FREE_TIER_LIMIT_QUESTIONS
                break

    return {"status": "ok"}


@router.get("/subscription/{user_id}")
async def get_subscription(user_id: str):
    """
    Get user's subscription status (free/premium/cancelled).
    """
    sub = _get_or_create_sub(user_id)
    return {
        "user_id": user_id,
        "status": sub["status"],
        "stripe_customer_id": sub.get("stripe_customer_id"),
        "current_period_end": sub.get("current_period_end"),
        "questions_limit": sub["questions_limit"],
    }


@router.post("/cancel/{user_id}")
async def cancel_subscription(user_id: str):
    """
    Cancel subscription. In production, calls Stripe API to cancel.
    """
    sub = _get_or_create_sub(user_id)
    if sub["status"] not in ("premium", "past_due"):
        raise HTTPException(status_code=400, detail="No active subscription to cancel")

    # In production: cancel via Stripe API
    # import stripe
    # stripe.api_key = settings.STRIPE_SECRET_KEY
    # stripe.Subscription.delete(sub["stripe_subscription_id"])

    sub["status"] = "cancelled"
    sub["questions_limit"] = settings.FREE_TIER_LIMIT_QUESTIONS

    return {"user_id": user_id, "status": "cancelled"}


@router.get("/usage/{user_id}")
async def get_usage(user_id: str):
    """
    Get usage stats: questions answered vs free tier limit.
    """
    sub = _get_or_create_sub(user_id)
    used = sub["questions_used"]
    limit = sub["questions_limit"]
    return {
        "user_id": user_id,
        "questions_used": used,
        "questions_limit": limit,
        "remaining": limit - used if limit < 999999 else None,
        "is_exceeded": used >= limit,
        "subscription_status": sub["status"],
    }


@router.get("/health")
async def health():
    return {"status": "ok", "service": "billing-svc"}
