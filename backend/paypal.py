"""PayPal one-time purchase of Lifetime Premium (web and Android only)."""
import html
import logging
import os
from datetime import datetime, timezone
from typing import Optional

import httpx
from fastapi import Header, HTTPException, Request
from fastapi.responses import HTMLResponse

logger = logging.getLogger(__name__)

LIFETIME_PRICE = "300.00"
CURRENCY = "USD"


def _settings():
    client_id, secret = os.environ.get("PAYPAL_CLIENT_ID", "").strip(), os.environ.get("PAYPAL_SECRET", "").strip()
    if not client_id or not secret:
        return None
    live = os.environ.get("PAYPAL_MODE", "sandbox").strip().lower() == "live"
    return {"id": client_id, "secret": secret, "base": "https://api-m.paypal.com" if live else "https://api-m.sandbox.paypal.com"}


async def _token(client, cfg):
    resp = await client.post(f"{cfg['base']}/v1/oauth2/token", data={"grant_type": "client_credentials"}, auth=(cfg["id"], cfg["secret"]))
    if resp.status_code != 200:
        logger.warning("PayPal sign-in failed: %s", resp.status_code)
        raise HTTPException(502, "PayPal isn't available right now. Nothing was charged.")
    return resp.json()["access_token"]


def _page(title, message, link=None):
    button = f'<p><a href="{html.escape(link, quote=True)}">Return to BLKgrid</a></p>' if link else ""
    return HTMLResponse(f"<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><title>BLKgrid</title>"
                        f"<body style='font-family:-apple-system,system-ui,sans-serif;background:#1A1B1D;color:#ECE9E2;padding:48px 24px;text-align:center'>"
                        f"<h2>{html.escape(title)}</h2><p style='color:#ADADB2;line-height:1.5'>{html.escape(message)}</p>"
                        f"<style>a{{display:inline-block;margin-top:16px;padding:14px 28px;border-radius:28px;background:#26683E;color:#F4F2EC;text-decoration:none;font-weight:600}}</style>{button}</body>")


def register_paypal_routes(api, db, get_current_user):
    @api.get("/paypal/config")
    async def paypal_config():
        return {"enabled": _settings() is not None, "price": LIFETIME_PRICE, "currency": CURRENCY}

    @api.post("/paypal/order")
    async def create_order(request: Request, authorization: Optional[str] = Header(None)):
        user = await get_current_user(authorization)
        if user.get("auth_provider") == "guest":
            raise HTTPException(403, "Sign in with Apple or Google before buying.")
        if user.get("lifetime"):
            raise HTTPException(409, "This account already has Lifetime Premium.")
        cfg = _settings()
        if not cfg:
            raise HTTPException(503, "PayPal isn't set up yet.")
        host = request.headers.get("x-forwarded-host") or request.headers.get("host")
        base = f"https://{host}/api/paypal"
        async with httpx.AsyncClient(timeout=20) as client:
            token = await _token(client, cfg)
            # The price is fixed here on the server; the app never sends an amount.
            resp = await client.post(f"{cfg['base']}/v2/checkout/orders", headers={"Authorization": f"Bearer {token}"}, json={
                "intent": "CAPTURE",
                "purchase_units": [{"custom_id": user["user_id"], "description": "BLKgrid Premium Lifetime", "amount": {"currency_code": CURRENCY, "value": LIFETIME_PRICE}}],
                "application_context": {"brand_name": "BLKgrid", "user_action": "PAY_NOW", "shipping_preference": "NO_SHIPPING", "return_url": f"{base}/return", "cancel_url": f"{base}/cancel"},
            })
        if resp.status_code not in (200, 201):
            logger.warning("PayPal order failed: %s", resp.status_code)
            raise HTTPException(502, "PayPal couldn't start the payment. Nothing was charged.")
        order = resp.json()
        approve = next((link["href"] for link in order.get("links", []) if link.get("rel") in ("approve", "payer-action")), None)
        if not approve:
            raise HTTPException(502, "PayPal couldn't start the payment. Nothing was charged.")
        await db.paypal_orders.insert_one({"order_id": order["id"], "user_id": user["user_id"], "status": "created", "created_at": datetime.now(timezone.utc), "app_url": f"https://{host}/"})
        return {"approve_url": approve}

    @api.get("/paypal/return")
    async def paypal_return(token: str = ""):
        """PayPal sends the buyer here after approval. The payment is captured and checked on the server."""
        record = await db.paypal_orders.find_one({"order_id": token})
        cfg = _settings()
        if not record or not cfg:
            return _page("Payment not found", "We couldn't match this payment to a BLKgrid purchase. Nothing was charged.")
        if record["status"] == "completed":
            return _page("You're all set", "Lifetime Premium is already unlocked on your account.", record.get("app_url"))
        # Only one request may capture a given order.
        claimed = await db.paypal_orders.find_one_and_update({"order_id": token, "status": "created"}, {"$set": {"status": "capturing"}})
        if not claimed:
            return _page("Still processing", "This payment is being processed. Reopen BLKgrid in a moment.", record.get("app_url"))
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                access = await _token(client, cfg)
                resp = await client.post(f"{cfg['base']}/v2/checkout/orders/{token}/capture", headers={"Authorization": f"Bearer {access}", "Content-Type": "application/json", "PayPal-Request-Id": token})
            data = resp.json() if resp.status_code in (200, 201) else {}
            unit = (data.get("purchase_units") or [{}])[0]
            capture = ((unit.get("payments") or {}).get("captures") or [{}])[0]
            amount = capture.get("amount") or {}
            paid = (data.get("status") == "COMPLETED" and capture.get("status") == "COMPLETED" and amount.get("value") == LIFETIME_PRICE
                    and amount.get("currency_code") == CURRENCY and capture.get("custom_id", record["user_id"]) == record["user_id"])
        except Exception as exc:
            logger.warning("PayPal capture error: %s", type(exc).__name__)
            paid, capture = False, {}
        if not paid:
            await db.paypal_orders.update_one({"order_id": token}, {"$set": {"status": "created" if not capture else "failed"}})
            return _page("Payment not completed", "PayPal did not confirm this payment, so Premium was not unlocked. If you were charged, contact app@median-studios.com.", record.get("app_url"))
        await db.paypal_orders.update_one({"order_id": token}, {"$set": {"status": "completed", "capture_id": capture.get("id"), "completed_at": datetime.now(timezone.utc)}})
        await db.users.update_one({"user_id": record["user_id"]}, {"$set": {"lifetime": True, "lifetime_at": datetime.now(timezone.utc), "lifetime_source": "paypal"}})
        return _page("Payment complete", "Lifetime Premium is now unlocked on your BLKgrid account.", record.get("app_url"))

    @api.get("/paypal/cancel")
    async def paypal_cancel(token: str = ""):
        record = await db.paypal_orders.find_one_and_update({"order_id": token, "status": "created"}, {"$set": {"status": "cancelled"}})
        return _page("Payment cancelled", "Nothing was charged.", (record or {}).get("app_url"))
