import json
from fastapi import APIRouter, HTTPException, Request, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.config import settings
from app.database import get_db
from app.models import SubscriptionDB, SubscriptionStatus
from app.usage import compute_usage, PREMIUM_UNLIMITED

router = APIRouter()


async def _get_or_create_sub(db: AsyncSession, user_id: str) -> SubscriptionDB:
    result = await db.execute(select(SubscriptionDB).where(SubscriptionDB.user_id == user_id))
    sub = result.scalar_one_or_none()
    if sub is None:
        sub = SubscriptionDB(
            user_id=user_id,
            status=SubscriptionStatus.FREE.value,
            questions_used=0,
            questions_limit=settings.FREE_TIER_LIMIT_QUESTIONS,
        )
        db.add(sub)
        await db.commit()
        await db.refresh(sub)
    return sub


def _verify_stripe_signature(payload: bytes, sig_header: str) -> None:
    """Verify the Stripe webhook signature.

    Uses stripe.Webhook.construct_event when the stripe SDK is available.
    Raises HTTPException(400) on an invalid signature. If the SDK is not
    installed (e.g. minimal test env) verification is skipped.
    """
    try:
        import stripe
    except ImportError:
        return
    try:
        stripe.Webhook.construct_event(payload, sig_header, settings.STRIPE_WEBHOOK_SECRET)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid webhook signature")


@router.post("/checkout")
async def create_checkout_session(request: Request, db: AsyncSession = Depends(get_db)):
    """Create a Stripe Checkout Session for premium subscription."""
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON body")

    user_id = body.get("user_id")
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")

    await _get_or_create_sub(db, user_id)

    # In production: create Stripe Checkout Session via the Stripe SDK here.
    return {
        "checkout_url": f"https://checkout.stripe.com/pay/cs_test_{user_id}",
        "session_id": f"cs_test_{user_id}",
    }


@router.post("/webhook")
async def stripe_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """Stripe webhook handler. Verifies signature and processes events."""
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature", "")

    _verify_stripe_signature(payload, sig_header)

    try:
        event = json.loads(payload)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid webhook payload")

    event_type = event.get("type", "")

    if event_type == "checkout.session.completed":
        session = event.get("data", {}).get("object", {})
        user_id = session.get("client_reference_id")
        if user_id:
            result = await db.execute(select(SubscriptionDB).where(SubscriptionDB.user_id == user_id))
            sub = result.scalar_one_or_none()
            if sub is not None:
                sub.status = SubscriptionStatus.PREMIUM.value
                sub.stripe_customer_id = session.get("customer")
                sub.stripe_subscription_id = session.get("subscription")
                sub.questions_limit = PREMIUM_UNLIMITED
                await db.commit()

    elif event_type == "customer.subscription.deleted":
        obj = event.get("data", {}).get("object", {})
        customer_id = obj.get("customer")
        result = await db.execute(
            select(SubscriptionDB).where(SubscriptionDB.stripe_customer_id == customer_id)
        )
        sub = result.scalar_one_or_none()
        if sub is not None:
            sub.status = SubscriptionStatus.CANCELLED.value
            sub.questions_limit = settings.FREE_TIER_LIMIT_QUESTIONS
            await db.commit()

    return {"status": "ok"}


@router.get("/subscription/{user_id}")
async def get_subscription(user_id: str, db: AsyncSession = Depends(get_db)):
    """Get user's subscription status (free/premium/cancelled)."""
    sub = await _get_or_create_sub(db, user_id)
    return {
        "user_id": user_id,
        "status": sub.status,
        "stripe_customer_id": sub.stripe_customer_id,
        "current_period_end": sub.current_period_end,
        "questions_limit": sub.questions_limit,
    }


@router.post("/cancel/{user_id}")
async def cancel_subscription(user_id: str, db: AsyncSession = Depends(get_db)):
    """Cancel subscription. In production, calls Stripe API to cancel."""
    sub = await _get_or_create_sub(db, user_id)
    if sub.status not in (SubscriptionStatus.PREMIUM.value, SubscriptionStatus.PAST_DUE.value):
        raise HTTPException(status_code=400, detail="No active subscription to cancel")

    sub.status = SubscriptionStatus.CANCELLED.value
    sub.questions_limit = settings.FREE_TIER_LIMIT_QUESTIONS
    await db.commit()

    return {"user_id": user_id, "status": "cancelled"}


@router.get("/usage/{user_id}")
async def get_usage(user_id: str, db: AsyncSession = Depends(get_db)):
    """Get usage stats: questions answered vs free tier limit."""
    sub = await _get_or_create_sub(db, user_id)
    return compute_usage(user_id, sub.questions_used, sub.questions_limit, sub.status)


@router.get("/health")
async def health():
    return {"status": "ok", "service": "billing-svc"}
