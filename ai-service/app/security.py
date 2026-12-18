from secrets import compare_digest
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.config import settings

bearer = HTTPBearer(auto_error=False)


def service_auth(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    token = settings.ai_service_token
    if not token or not credentials or not compare_digest(
        credentials.credentials.encode(), token.encode()
    ):
        raise HTTPException(401, "Unauthorized", headers={"WWW-Authenticate": "Bearer"})
