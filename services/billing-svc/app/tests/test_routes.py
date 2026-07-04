"""Integration tests via TestClient backed by in-memory SQLite.

Stripe signature verification is mocked so no network / real keys are needed.
"""
import json
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_checkout_creates_free_subscription_and_reads_back():
    r = client.post("/api/v1/billing/checkout", json={"user_id": "u-bill"})
    assert r.status_code == 200
    assert r.json()["session_id"] == "cs_test_u-bill"

    sub = client.get("/api/v1/billing/subscription/u-bill").json()
    assert sub["status"] == "free"
    assert sub["questions_limit"] == 50


def test_checkout_requires_user_id():
    r = client.post("/api/v1/billing/checkout", json={})
    assert r.status_code == 400


def test_webhook_activates_premium_with_mocked_signature():
    # Bootstrap a subscription for the user
    client.post("/api/v1/billing/checkout", json={"user_id": "u-premium"})

    event = {
        "type": "checkout.session.completed",
        "data": {"object": {
            "client_reference_id": "u-premium",
            "customer": "cus_123",
            "subscription": "sub_123",
        }},
    }
    with patch("stripe.Webhook.construct_event", return_value=event) as m:
        r = client.post(
            "/api/v1/billing/webhook",
            content=json.dumps(event),
            headers={"stripe-signature": "t=1,v1=deadbeef"},
        )
    assert r.status_code == 200
    m.assert_called_once()

    usage = client.get("/api/v1/billing/usage/u-premium").json()
    assert usage["subscription_status"] == "premium"
    assert usage["remaining"] is None  # unlimited
    assert usage["is_exceeded"] is False


def test_webhook_rejects_invalid_signature():
    import stripe

    event = {"type": "checkout.session.completed", "data": {"object": {}}}
    with patch("stripe.Webhook.construct_event", side_effect=stripe.error.SignatureVerificationError("bad", "sig")):
        r = client.post(
            "/api/v1/billing/webhook",
            content=json.dumps(event),
            headers={"stripe-signature": "bogus"},
        )
    assert r.status_code == 400


def test_webhook_cancellation_reverts_to_free_limit():
    client.post("/api/v1/billing/checkout", json={"user_id": "u-cancel"})
    completed = {
        "type": "checkout.session.completed",
        "data": {"object": {"client_reference_id": "u-cancel", "customer": "cus_cancel", "subscription": "sub_c"}},
    }
    with patch("stripe.Webhook.construct_event", return_value=completed):
        client.post("/api/v1/billing/webhook", content=json.dumps(completed),
                    headers={"stripe-signature": "x"})

    deleted = {"type": "customer.subscription.deleted", "data": {"object": {"customer": "cus_cancel"}}}
    with patch("stripe.Webhook.construct_event", return_value=deleted):
        r = client.post("/api/v1/billing/webhook", content=json.dumps(deleted),
                        headers={"stripe-signature": "x"})
    assert r.status_code == 200

    sub = client.get("/api/v1/billing/subscription/u-cancel").json()
    assert sub["status"] == "cancelled"
    assert sub["questions_limit"] == 50


def test_cancel_without_active_subscription_returns_400():
    client.post("/api/v1/billing/checkout", json={"user_id": "u-free"})
    r = client.post("/api/v1/billing/cancel/u-free")
    assert r.status_code == 400


def test_cancel_active_subscription():
    client.post("/api/v1/billing/checkout", json={"user_id": "u-active"})
    completed = {
        "type": "checkout.session.completed",
        "data": {"object": {"client_reference_id": "u-active", "customer": "cus_a", "subscription": "sub_a"}},
    }
    with patch("stripe.Webhook.construct_event", return_value=completed):
        client.post("/api/v1/billing/webhook", content=json.dumps(completed),
                    headers={"stripe-signature": "x"})
    r = client.post("/api/v1/billing/cancel/u-active")
    assert r.status_code == 200
    assert r.json()["status"] == "cancelled"


def test_usage_free_tier_defaults():
    u = client.get("/api/v1/billing/usage/u-usage").json()
    assert u["questions_limit"] == 50
    assert u["questions_used"] == 0
    assert u["remaining"] == 50
    assert u["is_exceeded"] is False
