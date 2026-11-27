"""Account deletion: erases everything stored for the signed-in account."""
import logging
import os
import re
import time
from typing import Optional

import httpx
import jwt
from fastapi import Header, HTTPException
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)
APPLE_ID = "https://appleid.apple.com"


class DeleteBody(BaseModel):
    # Sent by the iPhone app after the person confirms with Apple, so their Apple sign-in can be revoked.
    apple_identity_token: Optional[str] = Field(default=None, max_length=20000)
    apple_authorization_code: Optional[str] = Field(default=None, max_length=4000)


def apple_client_secret(client_id):
    team, key_id, key = os.getenv("APPLE_TEAM_ID"), os.getenv("APPLE_KEY_ID"), os.getenv("APPLE_PRIVATE_KEY")
    if not (team and key_id and key):
        return None
    issued = int(time.time())
    # The key is often pasted without its header lines or with its line breaks lost; rebuild the standard form.
    body = re.sub(r"-----[A-Z ]+-----|\\n|\s", "", key)
    pem = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(body[i:i + 64] for i in range(0, len(body), 64)) + "\n-----END PRIVATE KEY-----\n"
    return jwt.encode({"iss": team, "iat": issued, "exp": issued + 300, "aud": APPLE_ID, "sub": client_id}, pem, algorithm="ES256", headers={"kid": key_id})


async def revoke_apple(client_id, code):
    """Swaps the one-time code for a refresh token, then asks Apple to revoke it. True only when Apple confirms."""
    try:
        secret = apple_client_secret(client_id)
        if not secret:
            logger.warning("Apple sign-in was not revoked: APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY are not set")
            return False
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.post(f"{APPLE_ID}/auth/token", data={"client_id": client_id, "client_secret": secret, "code": code, "grant_type": "authorization_code"})
            token = res.json().get("refresh_token") if res.status_code == 200 else None
            if not token:
                logger.warning("Apple sign-in was not revoked: token exchange returned %s", res.status_code)
                return False
            res = await client.post(f"{APPLE_ID}/auth/revoke", data={"client_id": client_id, "client_secret": secret, "token": token, "token_type_hint": "refresh_token"})
        if res.status_code != 200:
            logger.warning("Apple sign-in was not revoked: revoke returned %s", res.status_code)
        return res.status_code == 200
    except Exception as exc:
        logger.warning("Apple sign-in was not revoked: %s", type(exc).__name__)
        return False


def register_account_routes(api, db, get_current_user, verify_apple):
    @api.post("/account/delete")
    async def delete_account(body: DeleteBody, authorization: Optional[str] = Header(None)):
        user = await get_current_user(authorization)
        user_id = user["user_id"]
        apple_revoked = None
        if user.get("auth_provider") == "apple":
            apple_revoked = False
            if body.apple_identity_token and body.apple_authorization_code:
                identity = await verify_apple(body.apple_identity_token)
                if identity["sub"] != user.get("apple_sub"):
                    raise HTTPException(400, "Confirm with the same Apple account you signed in with.")
                audience = identity["aud"] if isinstance(identity["aud"], str) else identity["aud"][0]
                apple_revoked = await revoke_apple(audience, body.apple_authorization_code)
        conversations = [c["id"] async for c in db.conversations.find({"user_id": user_id}, {"id": 1})]
        await db.messages.delete_many({"conversation_id": {"$in": conversations}})
        await db.conversations.delete_many({"user_id": user_id})
        await db.media.delete_many({"owner_id": user_id})
        for collection in ("usage", "key_attempts", "code_attempts"):
            await db[collection].delete_many({"user_id": user_id})
        await db.invites.delete_many({"creator": user_id})
        await db.invites.update_many({"used_by": user_id}, {"$pull": {"used_by": user_id}})
        await db.sessions.delete_many({"user_id": user_id})
        await db.users.delete_one({"user_id": user_id})
        return {"deleted": True, "apple_revoked": apple_revoked}
