"""Passwords section: secrets are only ever sent one entry at a time, on request, and each request is logged."""
from fastapi import APIRouter, Depends, HTTPException, Request

import vault
from database import execute, query_one
from dependencies import get_current_user

router = APIRouter(prefix="/api", tags=["vault"])


@router.get("/{table}/{record_id}/secrets")
async def reveal_secrets(table: str, record_id: int, request: Request, user: dict = Depends(get_current_user)):
    cols = vault.SECRET_COLUMNS.get(table)
    if not cols:
        raise HTTPException(status_code=404, detail="Not found")
    await vault.guard(table, user)
    row = await query_one(f"SELECT {', '.join(cols)} FROM {table} WHERE id = $1", record_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Record not found")
    data = {k: vault.decrypt(row[k]) for k in cols}
    await execute(
        """INSERT INTO activity_logs (user_id, action, table_name, record_id, details, ip_address)
           VALUES ($1, 'VIEW_SECRET', $2, $3, '{}'::jsonb, $4::inet)""",
        user["id"], table, str(record_id), request.client.host if request.client else None,
    )
    return {"success": True, "data": data}
