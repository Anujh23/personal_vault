import ssl
import asyncpg
import logging
from config import DATABASE_URL

logger = logging.getLogger(__name__)

pool: asyncpg.Pool | None = None


async def get_pool() -> asyncpg.Pool:
    global pool
    if pool is None:
        await init_pool()
    return pool


async def init_pool():
    global pool

    kwargs = dict(
        dsn=DATABASE_URL,
        min_size=1,
        max_size=5,
        command_timeout=30,
    )

    # SSL for Render
    if "render.com" in DATABASE_URL:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        kwargs["ssl"] = ctx

    retries = 5
    for attempt in range(1, retries + 1):
        try:
            pool = await asyncpg.create_pool(**kwargs)
            async with pool.acquire() as conn:
                row = await conn.fetchrow(
                    "SELECT current_database(), current_user"
                )
                logger.info("Connected to PostgreSQL: %s", dict(row))
            return
        except Exception as e:
            logger.error("Connection attempt %d failed: %s", attempt, e)
            if attempt == retries:
                raise
            import asyncio
            await asyncio.sleep(5)


async def ensure_schema():
    """Idempotent schema tweaks this app owns (safe to run on every startup)."""
    p = await get_pool()
    async with p.acquire() as conn:
        # # Shares for the stocks portfolio view.
        await conn.execute("ALTER TABLE stocks ADD COLUMN IF NOT EXISTS quantity NUMERIC")
        # Authenticator-app (TOTP) 2FA.
        await conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret TEXT")
        await conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE")
        # Passwords section: password, pin and secret_notes hold ciphertext only (backend/vault.py).
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS logins (
                id SERIAL PRIMARY KEY,
                user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                family_member_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,
                name VARCHAR(200) NOT NULL,
                category VARCHAR(50),
                url TEXT,
                login_id TEXT,
                customer_id VARCHAR(100),
                password TEXT,
                pin TEXT,
                registered_mobile VARCHAR(30),
                registered_email VARCHAR(200),
                secret_notes TEXT,
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                files JSONB DEFAULT '[]'::jsonb
            )""")
    logger.info("Schema ensured (stocks.quantity, users.totp_*, logins)")


async def close_pool():
    global pool
    if pool:
        await pool.close()
        pool = None
        logger.info("PostgreSQL pool closed")


async def query(sql: str, *args):
    """Execute a query and return list of Record objects."""
    p = await get_pool()
    async with p.acquire() as conn:
        return await conn.fetch(sql, *args)


async def query_one(sql: str, *args):
    """Execute a query and return a single Record or None."""
    p = await get_pool()
    async with p.acquire() as conn:
        return await conn.fetchrow(sql, *args)


async def execute(sql: str, *args):
    """Execute a statement (INSERT/UPDATE/DELETE) without returning rows."""
    p = await get_pool()
    async with p.acquire() as conn:
        return await conn.execute(sql, *args)
