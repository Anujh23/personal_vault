"""Encryption for the Passwords section (logins table).

Secrets are encrypted with Fernet (AES-128-CBC + HMAC-SHA256) using VAULT_KEY from the
environment. The key never goes into the database, so a database copy or backup alone
can't reveal a password. Losing VAULT_KEY means the saved passwords can't be read back.
"""
import logging

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from config import VAULT_KEY, VAULT_USERS

logger = logging.getLogger(__name__)

# Columns of each table that are stored encrypted and never sent in lists.
SECRET_COLUMNS: dict[str, tuple[str, ...]] = {
    "logins": ("password", "pin", "secret_notes"),
}

_PREFIX = "v1:"

try:
    _fernet = Fernet(VAULT_KEY.encode()) if VAULT_KEY else None
except (ValueError, TypeError):
    logger.error("VAULT_KEY is not a valid key: the Passwords section can't save or show secrets")
    _fernet = None


def _need_key():
    if _fernet is None:
        raise HTTPException(status_code=503, detail="Passwords can't be saved or shown: VAULT_KEY isn't set on the server")


def encrypt(value) -> str | None:
    if value is None or str(value) == "":
        return None
    _need_key()
    return _PREFIX + _fernet.encrypt(str(value).encode("utf-8")).decode("ascii")


def decrypt(value) -> str | None:
    if not value:
        return None
    _need_key()
    if not str(value).startswith(_PREFIX):
        raise HTTPException(status_code=500, detail="A saved secret isn't in the expected format")
    try:
        return _fernet.decrypt(str(value)[len(_PREFIX):].encode("ascii")).decode("utf-8")
    except InvalidToken:
        raise HTTPException(status_code=500, detail="A saved secret can't be read with this VAULT_KEY")


async def can_see(user_id) -> bool:
    """Only active accounts listed in VAULT_USERS may see the Passwords section. Checked against the DB, not the token."""
    from database import query_one
    row = await query_one("SELECT username, is_active FROM users WHERE id = $1", user_id)
    return bool(row) and row["is_active"] is not False and str(row["username"]).lower() in VAULT_USERS


async def guard(table: str, user: dict):
    """404 for anyone not allowed, so the section looks absent rather than forbidden."""
    if table in SECRET_COLUMNS and not await can_see(user["id"]):
        raise HTTPException(status_code=404, detail="Not found")


def public_row(table: str, row: dict | None) -> dict | None:
    """Replace secret columns with None and list which ones are set, in `_secret`."""
    cols = SECRET_COLUMNS.get(table)
    if not cols or row is None:
        return row
    row["_secret"] = [c for c in cols if row.get(c)]
    for c in cols:
        row[c] = None
    return row
