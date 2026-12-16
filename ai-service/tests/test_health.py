import asyncio

from httpx import ASGITransport, AsyncClient

from app.main import app


def get(path):
    async def request():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            return await client.get(path)

    return asyncio.run(request())


def test_health():
    response = get("/health")
    assert response.status_code == 200
    assert response.json() == {"service": app.title, "status": "ok"}


def test_info():
    assert get("/").json()["service"] == app.title
    assert get("/docs").status_code == 200
