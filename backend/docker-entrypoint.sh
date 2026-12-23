#!/bin/sh
set -e

echo "Waiting for MySQL..."
python - <<'PY'
import asyncio
import os
import sys
import time

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

url = os.environ.get("DATABASE_URL", "")
deadline = time.time() + 90
last_err = None
while time.time() < deadline:
    try:
        async def ping():
            eng = create_async_engine(url, poolclass=NullPool)
            async with eng.connect() as conn:
                await conn.execute(text("SELECT 1"))
            await eng.dispose()
        asyncio.run(ping())
        print("MySQL is ready")
        sys.exit(0)
    except Exception as exc:  # noqa: BLE001
        last_err = exc
        time.sleep(2)
print("MySQL not ready:", last_err, file=sys.stderr)
sys.exit(1)
PY

echo "Running alembic migrations..."
alembic upgrade head

exec "$@"
