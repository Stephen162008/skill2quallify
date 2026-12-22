from __future__ import annotations

import time
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Deque, Dict

from fastapi import Depends, Header, HTTPException

from backend.app.storage.supabase_client import SupabaseClient, SupabaseError


@dataclass
class AuthenticatedUser:
    id: str
    email: str
    role: str
    full_name: str
    assessor_approved: bool
    account_status: str
    access_token: str
    sb: SupabaseClient


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int = 12, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        bucket = self._buckets[key]
        while bucket and now - bucket[0] > self.window_seconds:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please wait a moment before trying again.",
            )
        bucket.append(now)


ai_rate_limiter = SlidingWindowRateLimiter(max_requests=12, window_seconds=60)


def get_current_user(
    authorization: str | None = Header(default=None),
) -> AuthenticatedUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Authorization bearer token.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty bearer token.")

    try:
        sb = SupabaseClient(access_token=token)
        auth_user = sb.get_auth_user()
        user_id = auth_user["id"]
        rows = sb.select("profiles", filters={"id": f"eq.{user_id}"}, limit=1)
        if not rows:
            raise HTTPException(status_code=403, detail="User profile not found.")
        prof = rows[0]
        if prof.get("account_status") == "disabled":
            raise HTTPException(status_code=403, detail="Account is disabled.")
        return AuthenticatedUser(
            id=user_id,
            email=prof.get("email") or auth_user.get("email") or "",
            role=prof.get("role") or "candidate",
            full_name=prof.get("full_name") or "",
            assessor_approved=bool(prof.get("assessor_approved")),
            account_status=prof.get("account_status") or "active",
            access_token=token,
            sb=sb,
        )
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


def require_candidate(
    user: AuthenticatedUser = Depends(get_current_user),
) -> AuthenticatedUser:
    if user.role != "candidate":
        raise HTTPException(status_code=403, detail="Candidate role required.")
    return user


def require_assessor(
    user: AuthenticatedUser = Depends(get_current_user),
) -> AuthenticatedUser:
    if user.role != "assessor" or not user.assessor_approved or user.account_status != "active":
        raise HTTPException(
            status_code=403,
            detail="Approved active assessor account required.",
        )
    return user


def require_admin(
    user: AuthenticatedUser = Depends(get_current_user),
) -> AuthenticatedUser:
    if user.role != "admin" or user.account_status != "active":
        raise HTTPException(status_code=403, detail="Platform Administrator role required.")
    return user
