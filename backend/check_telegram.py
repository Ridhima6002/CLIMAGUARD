"""Quick check — bot connection + token validity. Never prints the token."""
import asyncio
import httpx
from app.core.config import settings
from app.core.redaction import redact


async def main():
    if not settings.TELEGRAM_BOT_TOKEN:
        print("RESULT: TOKEN_MISSING")
        return

    url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/getMe"
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get(url)
            data = r.json()
        if data.get("ok"):
            bot = data["result"]
            print(f"RESULT: CONNECTED")
            print(f"BOT_NAME: {bot.get('first_name')}")
            print(f"BOT_USERNAME: @{bot.get('username')}")
            print(f"BOT_ID: {bot.get('id')}")
            print(f"CAN_JOIN_GROUPS: {bot.get('can_join_groups')}")
        else:
            print(f"RESULT: AUTH_FAILED")
            print(f"ERROR: {data.get('description')}")
    except Exception as e:
        print(f"RESULT: NETWORK_ERROR — {redact(e)}")


asyncio.run(main())
