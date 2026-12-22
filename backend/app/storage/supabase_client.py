from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

from backend.app.core.config import settings


class SupabaseError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


class SupabaseClient:
    """
    Lightweight Supabase REST & Auth client forwarding the authenticated user's JWT.
    PostgreSQL Row Level Security (RLS) is enforced on every single query.
    No service-role key is required or exposed.
    """

    def __init__(self, access_token: Optional[str] = None):
        if not settings.SUPABASE_URL or not settings.SUPABASE_PUBLISHABLE_KEY:
            raise SupabaseError(
                503,
                "Supabase configuration missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
            )
        self.base_url = settings.SUPABASE_URL
        self.apikey = settings.SUPABASE_PUBLISHABLE_KEY
        self.access_token = access_token

    def _headers(self, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
        headers = {
            "apikey": self.apikey,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        if self.access_token:
            headers["Authorization"] = f"Bearer {self.access_token}"
        else:
            headers["Authorization"] = f"Bearer {self.apikey}"
        if extra:
            headers.update(extra)
        return headers

    def _request(
        self,
        method: str,
        path: str,
        *,
        params: Optional[Dict[str, str]] = None,
        body: Any = None,
        extra_headers: Optional[Dict[str, str]] = None,
        timeout: int = 20,
    ) -> Any:
        url = f"{self.base_url}{path}"
        if params:
            url = f"{url}?{urllib.parse.urlencode(params, safe='.,()*:')}"
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(
            url, data=data, headers=self._headers(extra_headers), method=method
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8")
                if not raw:
                    return None
                return json.loads(raw)
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            msg = err_body
            try:
                parsed = json.loads(err_body)
                msg = (
                    parsed.get("message")
                    or parsed.get("error_description")
                    or parsed.get("msg")
                    or parsed.get("error")
                    or err_body
                )
            except Exception:
                pass
            raise SupabaseError(exc.code, str(msg))
        except urllib.error.URLError as exc:
            raise SupabaseError(503, f"Supabase unreachable: {exc.reason}")

    def get_auth_user(self) -> Dict[str, Any]:
        if not self.access_token:
            raise SupabaseError(401, "Missing bearer token.")
        data = self._request("GET", "/auth/v1/user")
        if not isinstance(data, dict) or not data.get("id"):
            raise SupabaseError(401, "Invalid or expired Supabase session token.")
        return data

    def select(
        self,
        table: str,
        *,
        columns: str = "*",
        filters: Optional[Dict[str, str]] = None,
        order: Optional[str] = None,
        limit: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        params: Dict[str, str] = {"select": columns}
        if filters:
            params.update(filters)
        if order:
            params["order"] = order
        if limit is not None:
            params["limit"] = str(limit)
        res = self._request("GET", f"/rest/v1/{table}", params=params)
        return res if isinstance(res, list) else []

    def insert(
        self,
        table: str,
        payload: Any,
        *,
        upsert: bool = False,
        on_conflict: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        prefer = "return=representation"
        if upsert:
            prefer = "resolution=merge-duplicates,return=representation"
        params = {"on_conflict": on_conflict} if on_conflict else None
        res = self._request(
            "POST",
            f"/rest/v1/{table}",
            params=params,
            body=payload,
            extra_headers={"Prefer": prefer},
        )
        return res if isinstance(res, list) else ([res] if isinstance(res, dict) else [])

    def update(
        self, table: str, filters: Dict[str, str], payload: Dict[str, Any]
    ) -> List[Dict[str, Any]]:
        res = self._request(
            "PATCH",
            f"/rest/v1/{table}",
            params=filters,
            body=payload,
            extra_headers={"Prefer": "return=representation"},
        )
        return res if isinstance(res, list) else []

    def delete(self, table: str, filters: Dict[str, str]) -> None:
        self._request("DELETE", f"/rest/v1/{table}", params=filters)

    def create_signed_url(self, bucket: str, storage_path: str, expires_in: int = 300) -> str:
        encoded_path = urllib.parse.quote(storage_path, safe="/")
        res = self._request(
            "POST",
            f"/storage/v1/object/sign/{bucket}/{encoded_path}",
            body={"expiresIn": expires_in},
        )
        if isinstance(res, dict) and res.get("signedURL"):
            return f"{self.base_url}/storage/v1{res['signedURL']}"
        raise SupabaseError(400, "Could not generate signed URL.")
