import json
import re
import asyncio
import logging
import time
import http.cookiejar
import urllib.request
import urllib.parse
import urllib.error
from datetime import date as date_type, datetime, timezone
from decimal import Decimal, InvalidOperation
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from dependencies import get_current_user, log_activity
from database import query, query_one
import vault

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["crud"])

# Table configuration — mirrors the Node.js tableConfig exactly
TABLE_CONFIG = {
    "personal_info": {
        "columns": ["name", "father_name", "mother_name", "email", "phone", "aadhar", "gender", "blood_group", "date_of_birth", "designation", "current_address", "permanent_address", "is_self"],
        "required": ["name"],
    },
    "family_members": {
        "columns": ["name", "relationship", "gender", "date_of_birth", "phone", "email", "occupation", "address", "father_id", "mother_id", "is_alive"],
        "required": ["name", "relationship"],
    },
    "shareholdings": {
        "columns": ["family_member_id", "holder_name", "company_name", "entity_type", "share_holding_certificate_status", "loan_amount", "shareholding_percent", "equity_shares", "current_value", "remarks", "filter_name"],
        "required": ["holder_name"],
    },
    "properties": {
        "columns": ["family_member_id", "name", "owner_user", "property_holder_name", "property_type", "property_address", "state", "total_area", "rooms_count", "property_value", "registration_fees", "payment_type", "amount", "loan_on_property", "loan_from_bank", "loan_amount", "loan_tenure_years", "total_emi", "emi_amount", "total_emi_payment", "loan_start_date", "loan_end_date", "loan_status", "income_from_property", "tenant_name", "rent_agreement_start_date", "rent_agreement_end_date", "monthly_rent", "monthly_maintenance", "total_income", "registration_status", "mutation", "remark", "other_documents"],
        "required": ["name"],
    },
    "assets": {
        "columns": ["family_member_id", "name", "owner_user", "asset_type", "asset_category", "model", "brand", "purchase_date", "purchase_price", "current_value", "condition", "location", "serial_no", "has_insurance", "insurance_provider", "insurance_expiry_date", "has_warranty", "warranty_expiry_date", "remarks", "other_documents"],
        "required": ["name"],
    },
    "banking_details": {
        "columns": ["family_member_id", "name", "account_holder", "bank_name", "account_type", "account_number", "ifsc_code", "user_id_bank", "password", "branch", "branch_code", "contact_no", "mail_id", "card_type", "card_no", "card_expiry"],
        "required": ["name"],
    },
    "stocks": {
        "columns": ["family_member_id", "name", "stock_name", "investment_type", "entity_name", "value", "at_price", "quantity", "status", "profit_loss", "filter_name"],
        "required": ["name"],
    },
    "policies": {
        "columns": ["family_member_id", "name", "insured_person_name", "service_provider", "policy_name", "insurance_type", "login_id", "password", "policy_number", "nominees", "relation_with_nominees", "nominees_share_percent", "premium_mode", "policy_start_date", "policy_last_payment_date", "date_of_maturity", "policy_status", "maturity_status", "premium_paying_term", "premium_amount", "total_premium_amount", "death_sum_assured", "sum_insured", "bonus_or_additional", "other_documents"],
        "required": ["name"],
    },
    "loans": {
        "columns": ["family_member_id", "name", "borrower_name", "lender_name", "loan_type", "loan_amount", "interest_rate", "loan_term_years", "loan_term_months", "emi_amount", "loan_start_date", "loan_end_date", "next_payment_date", "loan_status", "collateral", "purpose", "guarantor", "account_number", "bank_branch", "contact_person", "contact_number", "email", "notes"],
        "required": ["name", "borrower_name", "lender_name", "loan_amount", "loan_start_date", "loan_status"],
    },
    "income_sheet": {
        "columns": ["family_member_id", "entry_date", "narration", "amount", "transaction_type", "category", "notes"],
        "required": ["entry_date", "narration", "amount", "transaction_type"],
    },
    "cards": {
        "columns": ["family_member_id", "card_type", "card_network", "bank_name", "card_holder_name", "card_number", "expiry_date", "cvv", "status", "daily_limit", "bill_generation_date", "payment_due_date", "notes"],
        "required": ["family_member_id", "card_type", "bank_name", "card_holder_name", "card_number", "expiry_date"],
    },
    "logins": {
        "columns": ["family_member_id", "name", "category", "url", "login_id", "customer_id", "password", "pin", "registered_mobile", "registered_email", "secret_notes"],
        "required": ["name"],
    },
    "reminders": {
        "columns": ["title", "description", "reminder_date", "reminder_type", "priority", "status", "related_table", "related_record_id", "repeat_type", "repeat_interval"],
        "required": ["title", "reminder_date"],
    },
}


def _is_valid_table(table: str) -> bool:
    return table in TABLE_CONFIG


# Column types loaded from information_schema on first write request.
# asyncpg needs exact Python types (int/Decimal/date/datetime) — deriving
# them from the live schema avoids hand-maintained lists drifting from it.
_COLUMN_TYPES: dict[str, dict[str, str]] = {}


async def ensure_column_types():
    if _COLUMN_TYPES:
        return
    rows = await query(
        """SELECT table_name, column_name, data_type
           FROM information_schema.columns
           WHERE table_schema = 'public'"""
    )
    for r in rows:
        _COLUMN_TYPES.setdefault(r["table_name"], {})[r["column_name"]] = r["data_type"]


def parse_timestamp(val) -> datetime:
    if isinstance(val, datetime):
        return val
    dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
    # reminders.reminder_date etc. are timestamp WITHOUT time zone —
    # asyncpg rejects tz-aware datetimes for those columns
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def coerce_value(table: str, col: str, val):
    """Cast JSON values to the Python type asyncpg expects for this column."""
    if val is None or val == "":
        return None
    dtype = _COLUMN_TYPES.get(table, {}).get(col)
    if dtype in ("integer", "bigint", "smallint"):
        return int(val)
    if dtype in ("numeric", "real", "double precision"):
        return Decimal(str(val))
    if dtype == "date":
        if isinstance(val, datetime):
            return val.date()
        if isinstance(val, date_type):
            return val
        return date_type.fromisoformat(str(val)[:10])
    if dtype in ("timestamp without time zone", "timestamp with time zone"):
        return parse_timestamp(val)
    if dtype == "boolean" and isinstance(val, str):
        return val.strip().lower() in ("true", "1", "yes", "on")
    return val


def _row_to_dict(row) -> dict:
    """Convert asyncpg Record to JSON-serialisable dict."""
    if row is None:
        return None
    d = dict(row)
    # Convert non-serialisable types
    for k, v in d.items():
        if hasattr(v, "isoformat"):
            d[k] = v.isoformat()
        elif isinstance(v, memoryview):
            d[k] = bytes(v).decode("utf-8", errors="replace")
    return d


def _rows_to_list(rows, table: str | None = None) -> list[dict]:
    return [vault.public_row(table, _row_to_dict(r)) for r in rows]


def _db_error(table: str, action: str, e: Exception) -> HTTPException:
    """asyncpg errors carry 'Failing row contains (...)', i.e. stored values: log and return only what failed."""
    col = getattr(e, "column_name", None)
    what = getattr(e, "constraint_name", None) or col
    logger.error("%s %s failed: %s%s", action, table, type(e).__name__, f" ({what})" if what else "")
    if type(e).__name__ == "NotNullViolationError" and col:
        return HTTPException(status_code=400, detail=f"Missing required field: {col}")
    return HTTPException(status_code=400, detail=f"Couldn't save: {type(e).__name__}{f' ({what})' if what else ''}")


def _check_url(table: str, data: dict):
    """A link must be a web address: no javascript: or other schemes."""
    url = str(data.get("url") or "").strip()
    if table == "logins" and url and re.match(r"^[a-z][a-z0-9+.-]*:", url, re.I) and not re.match(r"^https?://", url, re.I):
        raise HTTPException(status_code=400, detail="Link must start with http:// or https://")


async def _is_statement_line(table: str, record_id: int) -> bool:
    """Imported from a bank or card statement (scripts/import_cashflow.py): only its category may change."""
    if table != "income_sheet":
        return False
    return bool(await query_one(
        r"SELECT 1 FROM income_sheet WHERE id = $1 AND notes ~ '(^|\n)Ref: cf-[0-9a-f]{12}'", record_id
    ))


# ─── Dashboard Stats ───────────────────────────────────────────────
@router.get("/dashboard/stats")
async def dashboard_stats(user: dict = Depends(get_current_user)):
    # Single query to get all table counts at once (instead of 14+ sequential queries)
    count_parts = [f"(SELECT COUNT(*) FROM {t}) AS {t}" for t in TABLE_CONFIG]
    count_sql = f"SELECT {', '.join(count_parts)}"
    count_row = await query_one(count_sql)
    stats = {t: int(count_row[t]) for t in TABLE_CONFIG}
    if not await vault.can_see(user["id"]):
        for t in vault.SECRET_COLUMNS:
            stats.pop(t, None)

    # File counts — single query across all entity tables
    entity_tables = [
        "personal_info", "family_members", "shareholdings", "properties",
        "assets", "banking_details", "stocks", "policies",
        "loans", "income_sheet", "reminders",
    ]
    file_parts = [
        f"COALESCE((SELECT SUM(jsonb_array_length(files)) FROM {t} "
        f"WHERE files IS NOT NULL AND files != '[]'::jsonb), 0)"
        for t in entity_tables
    ]
    file_sql = f"SELECT ({' + '.join(file_parts)}) AS total_files"
    file_row = await query_one(file_sql)
    stats["files"] = int(file_row["total_files"])

    # Active reminders count + upcoming — single query with both
    row = await query_one(
        "SELECT COUNT(*) AS count FROM reminders WHERE status = 'Active' OR status = 'Pending'"
    )
    stats["activeReminders"] = int(row["count"])

    rows = await query(
        "SELECT * FROM reminders WHERE status = 'Active' OR status = 'Pending' ORDER BY reminder_date ASC LIMIT 5"
    )

    return {
        "success": True,
        "stats": stats,
        "upcomingReminders": _rows_to_list(rows),
    }


# ─── Activity Logs (must be before /{table} to avoid capture) ──────
@router.get("/activity-logs")
async def activity_logs(
    limit: int = Query(50, ge=1, le=500),
    user: dict = Depends(get_current_user),
):
    rows = await query(
        """SELECT al.id, al.action, al.table_name, al.record_id, al.details,
                  al.ip_address, al.created_at, u.username, u.full_name
           FROM activity_logs al
           LEFT JOIN users u ON al.user_id = u.id
           WHERE $2 OR NOT (al.table_name = ANY($3::text[]))
           ORDER BY al.created_at DESC
           LIMIT $1""",
        limit, await vault.can_see(user["id"]), list(vault.SECRET_COLUMNS),
    )
    return {"success": True, "data": _rows_to_list(rows)}


# ─── Live stock quotes (must be before /{table} to avoid capture) ──
# One crumb-authenticated Yahoo batch call for all symbols (fast), with a
# per-symbol chart fallback for anything the batch can't price, and a short
# result cache so repeated section opens / sorts don't refetch.
_YAHOO_CHART = "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval=1d&range=1d"
_QUOTE_TTL = 30.0
_quote_cache: dict[str, tuple[float, dict]] = {}
_yahoo: dict = {"opener": None, "crumb": None}


def _to_yahoo(symbol: str) -> str:
    return symbol if "." in symbol else f"{symbol}.NS"


def _yahoo_session(force: bool = False):
    """Cached (cookie, crumb) session needed by Yahoo's v7 batch endpoint."""
    if force or _yahoo["opener"] is None or not _yahoo["crumb"]:
        jar = http.cookiejar.CookieJar()
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        opener.addheaders = [("User-Agent", "Mozilla/5.0")]
        try:
            opener.open("https://fc.yahoo.com/", timeout=8).read()
        except Exception:
            pass  # request may 404 but still sets the consent cookie
        crumb = opener.open(
            "https://query1.finance.yahoo.com/v1/test/getcrumb", timeout=8
        ).read().decode("utf-8").strip()
        _yahoo["opener"], _yahoo["crumb"] = opener, crumb
    return _yahoo["opener"], _yahoo["crumb"]


def _batch_quotes_sync(yahoo_syms: list) -> dict:
    """One Yahoo v7 batch call. Returns {YAHOO_SYMBOL: quote}."""
    opener, crumb = _yahoo_session()
    q = urllib.parse.quote(",".join(yahoo_syms))

    def _call(cr):
        url = f"https://query1.finance.yahoo.com/v7/finance/quote?symbols={q}&crumb={urllib.parse.quote(cr)}"
        with opener.open(url, timeout=12) as resp:
            return json.loads(resp.read().decode("utf-8"))

    try:
        data = _call(crumb)
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):  # crumb expired — refresh once
            opener, crumb = _yahoo_session(force=True)
            data = _call(crumb)
        else:
            raise

    out = {}
    for x in data.get("quoteResponse", {}).get("result", []):
        out[str(x.get("symbol", "")).upper()] = {
            "price": x.get("regularMarketPrice"),
            "previousClose": x.get("regularMarketPreviousClose"),
            "change": x.get("regularMarketChange"),
            "changePercent": x.get("regularMarketChangePercent"),
            "currency": x.get("currency"),
        }
    return out


def _fetch_quote_sync(symbol: str) -> dict:
    """Per-symbol fallback via the v8 chart endpoint (no crumb needed)."""
    url = _YAHOO_CHART.format(sym=urllib.parse.quote(_to_yahoo(symbol)))
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=8) as resp:
        meta = json.loads(resp.read().decode("utf-8"))["chart"]["result"][0]["meta"]
    price = meta.get("regularMarketPrice")
    prev = meta.get("chartPreviousClose") or meta.get("previousClose")
    change = (price - prev) if (price is not None and prev is not None) else None
    pct = (change / prev * 100) if (change is not None and prev) else None
    return {"price": price, "previousClose": prev, "change": change, "changePercent": pct, "currency": meta.get("currency")}


@router.get("/stock-quotes")
async def stock_quotes(symbols: str = Query(...), user: dict = Depends(get_current_user)):
    """Live quotes for comma-separated symbols: cache -> batch -> per-symbol fallback."""
    wanted = [s.strip().upper() for s in symbols.split(",") if s.strip()][:120]
    now = time.time()

    quotes: dict = {}
    to_fetch = []
    for s in wanted:
        cached = _quote_cache.get(s)
        if cached and now - cached[0] < _QUOTE_TTL:
            quotes[s] = cached[1]
        else:
            to_fetch.append(s)

    if to_fetch:
        y2i = {_to_yahoo(s).upper(): s for s in to_fetch}  # yahoo symbol -> input
        got: dict = {}
        try:
            batch = await asyncio.to_thread(_batch_quotes_sync, list(y2i.keys()))
            for ysym, quote in batch.items():
                inp = y2i.get(ysym)
                if inp and quote.get("price") is not None:
                    got[inp] = {"symbol": inp, **quote}
        except Exception as e:
            logger.warning("Batch quote failed: %s", e)

        missing = [s for s in to_fetch if s not in got]

        async def one(sym: str):
            try:
                return sym, {"symbol": sym, **(await asyncio.to_thread(_fetch_quote_sync, sym))}
            except Exception as e:
                logger.warning("Quote fetch failed for %s: %s", sym, e)
                return sym, {"symbol": sym, "price": None, "error": str(e)}

        if missing:
            for sym, quote in await asyncio.gather(*[one(s) for s in missing]):
                got[sym] = quote

        for s, quote in got.items():
            if quote.get("price") is not None:
                _quote_cache[s] = (now, quote)
            quotes[s] = quote

    return {"success": True, "quotes": quotes}


# ─── LIST all records ──────────────────────────────────────────────
@router.get("/{table}")
async def list_records(
    table: str,
    search: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=500),
    user: dict = Depends(get_current_user),
):
    if not _is_valid_table(table):
        raise HTTPException(status_code=400, detail="Invalid table name")
    await vault.guard(table, user)

    params: list = []
    idx = 1
    sql = f"SELECT * FROM {table}"

    # Search filter
    if search:
        search_cols = [
            c for c in TABLE_CONFIG[table]["columns"]
            if c in ("name", "title", "business_name", "holder_name", "company_name")
        ]
        if search_cols:
            # All columns share the same $idx param
            conditions = [f"{col} ILIKE ${idx}" for col in search_cols]
            params.append(f"%{search}%")
            sql += f" WHERE ({' OR '.join(conditions)})"
            idx += 1

    # id breaks ties: rows from one import share created_at, and pages would otherwise repeat or miss some.
    sql += " ORDER BY created_at DESC, id DESC"

    offset = (page - 1) * limit
    sql += f" LIMIT ${idx} OFFSET ${idx + 1}"
    params.extend([limit, offset])

    # Run data + count queries in parallel
    rows, count_row = await asyncio.gather(
        query(sql, *params),
        query_one(f"SELECT COUNT(*) AS count FROM {table}"),
    )
    total = int(count_row["count"])

    return {
        "success": True,
        "data": _rows_to_list(rows, table),
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "totalPages": (total + limit - 1) // limit,
        },
    }


# ─── GET single record ─────────────────────────────────────────────
@router.get("/{table}/{record_id}")
async def get_record(table: str, record_id: int, user: dict = Depends(get_current_user)):
    if not _is_valid_table(table):
        raise HTTPException(status_code=400, detail="Invalid table name")
    await vault.guard(table, user)

    row = await query_one(f"SELECT * FROM {table} WHERE id = $1", record_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Record not found")

    return {"success": True, "data": vault.public_row(table, _row_to_dict(row))}


# ─── CREATE record ─────────────────────────────────────────────────
@router.post("/{table}", status_code=201)
async def create_record(table: str, request: Request, user: dict = Depends(get_current_user)):
    if not _is_valid_table(table):
        raise HTTPException(status_code=400, detail="Invalid table name")
    await vault.guard(table, user)

    data = await request.json()
    config = TABLE_CONFIG[table]

    # Validate required
    for field in config["required"]:
        if not data.get(field):
            raise HTTPException(status_code=400, detail=f"Missing required field: {field}")

    _check_url(table, data)
    secret_cols = vault.SECRET_COLUMNS.get(table, ())
    await ensure_column_types()

    # Build INSERT
    columns = ["user_id"]
    values = [user["id"]]
    placeholders = ["$1"]
    idx = 2

    for col in config["columns"]:
        if col in data and data[col] is not None:
            try:
                coerced = coerce_value(table, col, data[col])
            except (ValueError, TypeError, InvalidOperation):
                raise HTTPException(status_code=400, detail=f"Invalid value for {col}")
            if coerced is None:
                continue
            if col in secret_cols:
                coerced = vault.encrypt(coerced)
            columns.append(col)
            values.append(coerced)
            placeholders.append(f"${idx}")
            idx += 1

    sql = f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({', '.join(placeholders)}) RETURNING *"
    try:
        row = await query_one(sql, *values)
    except Exception as e:
        raise _db_error(table, "INSERT into", e)

    result = vault.public_row(table, _row_to_dict(row))

    # Log activity
    await log_activity(request, user, table, result.get("id"), result)

    return {"success": True, "data": result}


# ─── UPDATE record ─────────────────────────────────────────────────
@router.put("/{table}/{record_id}")
async def update_record(table: str, record_id: int, request: Request, user: dict = Depends(get_current_user)):
    if not _is_valid_table(table):
        raise HTTPException(status_code=400, detail="Invalid table name")
    await vault.guard(table, user)

    data = await request.json()
    config = TABLE_CONFIG[table]

    if set(data) - {"category"} and await _is_statement_line(table, record_id):
        raise HTTPException(status_code=403, detail="Statement entries can't be changed, only their category")

    _check_url(table, data)
    secret_cols = vault.SECRET_COLUMNS.get(table, ())
    await ensure_column_types()

    set_clauses = []
    values = []
    idx = 1

    for col in config["columns"]:
        if col in data:
            try:
                coerced = coerce_value(table, col, data[col])
            except (ValueError, TypeError, InvalidOperation):
                raise HTTPException(status_code=400, detail=f"Invalid value for {col}")
            if col in secret_cols:
                if coerced is None:
                    continue  # blank means "keep the saved one"
                coerced = vault.encrypt(coerced)
            set_clauses.append(f"{col} = ${idx}")
            values.append(coerced)
            idx += 1

    set_clauses.append("updated_at = CURRENT_TIMESTAMP")
    values.append(record_id)

    sql = f"UPDATE {table} SET {', '.join(set_clauses)} WHERE id = ${idx} RETURNING *"
    try:
        row = await query_one(sql, *values)
    except Exception as e:
        raise _db_error(table, "UPDATE", e)

    if row is None:
        raise HTTPException(status_code=404, detail="Record not found")

    result = vault.public_row(table, _row_to_dict(row))
    await log_activity(request, user, table, record_id, result)

    return {"success": True, "data": result}


# ─── DELETE record ──────────────────────────────────────────────────
@router.delete("/{table}/{record_id}")
async def delete_record(table: str, record_id: int, request: Request, user: dict = Depends(get_current_user)):
    if not _is_valid_table(table):
        raise HTTPException(status_code=400, detail="Invalid table name")
    await vault.guard(table, user)

    if await _is_statement_line(table, record_id):
        raise HTTPException(status_code=403, detail="Statement entries can't be deleted")

    row = await query_one(
        f"DELETE FROM {table} WHERE id = $1 RETURNING id", record_id
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Record not found")

    await log_activity(request, user, table, record_id, {"deleted": True})

    return {"success": True, "message": "Record deleted successfully"}


