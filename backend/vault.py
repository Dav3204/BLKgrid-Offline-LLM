"""Encryption at rest for conversation text stored in the database."""
import base64
import os

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

PREFIX = "enc:v1:"
_cipher = None


def cipher():
    global _cipher
    if _cipher is None:
        secret = os.getenv("JWT_SECRET", "")
        if len(secret) < 32:
            raise RuntimeError("Secure storage is not configured")
        key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"blkgrid/conversation-text/v1").derive(secret.encode())
        _cipher = Fernet(base64.urlsafe_b64encode(key))
    return _cipher


def seal(text):
    if not text or text.startswith(PREFIX):
        return text
    return PREFIX + cipher().encrypt(text.encode()).decode()


def unseal(text):
    # Rows written before encryption was introduced are returned as they are.
    if not isinstance(text, str) or not text.startswith(PREFIX):
        return text
    try:
        return cipher().decrypt(text[len(PREFIX):].encode()).decode()
    except InvalidToken:
        return ""


def seal_fields(doc, fields):
    return {**doc, **{f: seal(doc[f]) for f in fields if doc.get(f)}}


def unseal_fields(doc, fields):
    return {**doc, **{f: unseal(doc[f]) for f in fields if f in doc}}


CONV_FIELDS = ("title", "last_preview")
MSG_FIELDS = ("content",)
