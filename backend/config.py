import os
from dotenv import load_dotenv

# Load .env from parent directory
load_dotenv(os.path.join(os.path.dirname(__file__), '..', '.env'))

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL environment variable is not set")

JWT_SECRET = os.getenv("JWT_SECRET", "")
if not JWT_SECRET or JWT_SECRET == "your-secret-key-change-in-production":
    import warnings
    warnings.warn(
        "JWT_SECRET is not set or using the default value. "
        "Set a strong JWT_SECRET environment variable for production.",
        stacklevel=2,
    )
    # Never fall back to a fixed value (it would be public in the repo): a random one means logins last until a restart.
    import secrets
    JWT_SECRET = secrets.token_urlsafe(48)

JWT_ALGORITHM = "HS256"
JWT_EXPIRES_HOURS = 24

PORT = int(os.getenv("PORT", 3000))

# Authenticator-app (TOTP) 2FA — label shown in Google Authenticator.
TOTP_ISSUER = os.getenv("TOTP_ISSUER", "LifeBook")

# Key for the Passwords section (backend/vault.py). Keep a copy somewhere safe: without it saved passwords can't be read.
VAULT_KEY = os.getenv("VAULT_KEY", "").strip()
# Usernames allowed to see the Passwords section, comma-separated (case doesn't matter). Empty = nobody.
VAULT_USERS = {u.strip().lower() for u in os.getenv("VAULT_USERS", "").split(",") if u.strip()}
