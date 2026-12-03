"""
src/api/main.py
-----------------
DSSE FastAPI Application — Real-Time Inference Engine

Endpoints:
  GET /api/health              → system status & loaded models
  GET /api/cities              → available cities & bounding boxes
  GET /api/score               → score a (lat, lon) in <20ms
  GET /api/heatmap/{city}      → pre-cached H3 GeoJSON layer
  GET /api/divergence/{city}   → SFDS + feature weight comparison
  GET /api/compare             → side-by-side scoring of two locations
  GET /api/stations/{city}     → lightweight cached station markers list
  GET /api/parse-location      → parse coords / Google Maps links (+ DoH fallback)
  GET /api/top-sites/{city}    → top ranked hexagon centroids by category
  GET /api/figures/{filename}  → allowlisted research figure PNGs

Usage:
  uvicorn src.api.main:app --reload --port 8000
"""

from __future__ import annotations

import html
import ipaddress
import json
import logging
import math
import re
import socket
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qs, unquote, urljoin, urlparse

import httpx
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from src.models.predictor import Predictor
from src.models.recommender import QUADRANT_LABELS

# ── City configuration ─────────────────────────────────────────────────────────
CITIES = {
    "pune": {
        "name":  "Pune",
        "bbox":  {"south": 18.40, "west": 73.75, "north": 18.63, "east": 73.98},
        "state": "Maharashtra",
    },
    "bengaluru": {
        "name":  "Bengaluru",
        "bbox":  {"south": 12.83, "west": 77.48, "north": 13.14, "east": 77.78},
        "state": "Karnataka",
    },
    "mumbai": {
        "name":  "Mumbai",
        "bbox":  {"south": 18.89, "west": 72.77, "north": 19.27, "east": 73.01},
        "state": "Maharashtra",
    },
    "delhi": {
        "name":  "Delhi",
        "bbox":  {"south": 28.40, "west": 76.84, "north": 28.88, "east": 77.35},
        "state": "NCT",
    },
}

MODELS_DIR    = Path("models")
PROCESSED_DIR = Path("data/processed")
HEATMAP_DIR   = PROCESSED_DIR / "heatmaps"
FIGURES_DIR   = Path("figures")
_ALLOWED_FIGURES = {"umap_feature_space_pune.png", "sfds_weights_pune.png"}

# ── Caches (loaded once & reused across requests) ──────────────────────────────
_predictors: dict[str, Predictor]       = {}
_heatmap_cache: dict[str, dict]         = {}
_sfds_cache: dict[str, dict]            = {}
_stations_cache: dict[str, list[dict]]  = {}
_top_sites_cache: dict[str, list[dict]] = {}
_cache_lock = threading.Lock()

logger = logging.getLogger("dsse.api")

_BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)
_SHORT_MAPS_HOSTS = {"maps.app.goo.gl", "goo.gl", "g.co"}
_GOOGLE_MAPS_HOST_RE = re.compile(r"^(?:www\.|maps\.)?google\.[a-z.]+$")
_ALLOWED_REDIRECT_HOST_RE = re.compile(
    r"^(?:maps\.app\.goo\.gl|goo\.gl|g\.co|(?:[a-z0-9-]+\.)*google\.com|maps\.google\.[a-z.]+)$"
)
_MAX_REDIRECT_HOPS = 5
_RAW_COORDS_RE = re.compile(
    r"^\(?\s*([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)\s*\)?$"
)


def _opt_str(val) -> str | None:
    """Return stripped string or None for missing/NaN values."""
    if val is None or pd.isna(val):
        return None
    s = str(val).strip()
    return s if s and s.lower() != "nan" else None


def _opt_float(val, digits: int | None = None) -> float | None:
    """Return finite float (optionally rounded) or None for NaN/Inf."""
    if val is None or pd.isna(val):
        return None
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(f):
        return None
    return round(f, digits) if digits is not None else f


def _opt_int(val) -> int | None:
    """Return integer count or None for NaN/Inf."""
    f = _opt_float(val)
    return int(round(f)) if f is not None else None


def _valid_lat_lon(lat_s: str, lon_s: str) -> tuple[float, float] | None:
    """Parse and range-check geographic latitude/longitude strings."""
    try:
        lat, lon = float(lat_s), float(lon_s)
    except ValueError:
        return None
    if math.isfinite(lat) and math.isfinite(lon) and -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0:
        return lat, lon
    return None


def _extract_coords_from_url(url: str) -> tuple[float, float] | None:
    """Extract (lat, lon) from a Google Maps URL (!3d!4d, q=, ll=, @lat,lon, or path)."""
    decoded = unquote(url)

    # 1. Exact place pin coordinates (!3d<lat>!4d<lon>)
    pin_matches = re.findall(r"!3d([+-]?\d+(?:\.\d+)?)!4d([+-]?\d+(?:\.\d+)?)", decoded)
    if pin_matches:
        coords = _valid_lat_lon(*pin_matches[-1])
        if coords:
            return coords

    # 2. Query parameters (q=, ll=, query=, center=, sll=)
    qs = parse_qs(urlparse(url).query)
    for key in ("q", "ll", "query", "center", "sll", "destination", "origin"):
        for val in qs.get(key, []):
            cleaned = re.sub(r"^loc:", "", val.strip(), flags=re.IGNORECASE).strip()
            exact = re.match(
                r"^([+-]?\d+(?:\.\d+)?)\s*[, ]\s*\+?\s*([+-]?\d+(?:\.\d+)?)$",
                cleaned,
            )
            if exact:
                coords = _valid_lat_lon(exact.group(1), exact.group(2))
                if coords:
                    return coords
            embedded = re.search(r"([+-]?\d+\.\d+)\s*,\s*\+?\s*([+-]?\d+\.\d+)", cleaned)
            if embedded:
                coords = _valid_lat_lon(embedded.group(1), embedded.group(2))
                if coords:
                    return coords

    # 3. Viewport center (@lat,lon)
    at_match = re.search(r"@([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)", decoded)
    if at_match:
        coords = _valid_lat_lon(at_match.group(1), at_match.group(2))
        if coords:
            return coords

    # 4. Path coords (/search/lat,lon or /place/lat,lon)
    path_match = re.search(
        r"/(?:search|place|dir)/[^?@]*?([+-]?\d+\.\d+)\s*,\s*\+?\s*([+-]?\d+\.\d+)",
        decoded,
    )
    if path_match:
        coords = _valid_lat_lon(path_match.group(1), path_match.group(2))
        if coords:
            return coords

    return None


def _extract_coords_from_html(body_text: str) -> tuple[float, float] | None:
    """Fallback HTML parser for og:image static map center=, !3d!4d, or /@lat,lon."""
    snippet = body_text[:200_000]
    normalized = html.unescape(
        snippet.replace("\\u003d", "=").replace("\\u0026", "&").replace("\\u002f", "/")
    )

    # 1. Static map / og:image center=<lat>%2C<lon> or center=<lat>,<lon>
    center_match = re.search(
        r"center=([+-]?\d+\.\d+)\s*(?:,|%2C)\s*([+-]?\d+\.\d+)",
        normalized,
        re.IGNORECASE,
    )
    if center_match:
        coords = _valid_lat_lon(center_match.group(1), center_match.group(2))
        if coords:
            return coords

    # 2. Exact place pin !3d<lat>!4d<lon>
    pin_matches = re.findall(r"!3d([+-]?\d+\.\d+)!4d([+-]?\d+\.\d+)", normalized)
    if pin_matches:
        coords = _valid_lat_lon(*pin_matches[-1])
        if coords:
            return coords

    # 3. Embedded /@<lat>,<lon>, path
    at_match = re.search(r"/@([+-]?\d+\.\d+),([+-]?\d+\.\d+),", normalized)
    if at_match:
        coords = _valid_lat_lon(at_match.group(1), at_match.group(2))
        if coords:
            return coords

    # 4. Any embedded full Google Maps URL
    for candidate in re.findall(
        r"https?://(?:www\.|maps\.)?google\.[a-z.]+/maps[^\s\"'<>\\]+",
        normalized,
    ):
        coords = _extract_coords_from_url(candidate)
        if coords:
            return coords

    return _extract_coords_from_url(normalized)


def _coords_from_response_chain(resp: httpx.Response) -> tuple[float, float] | None:
    """Check final URL and all intermediate redirect URLs in response.history."""
    urls_to_check = [str(resp.url)] + [str(h.url) for h in reversed(resp.history)]
    for candidate_url in urls_to_check:
        coords = _extract_coords_from_url(candidate_url)
        if coords:
            return coords
    return None


def _is_global_public_ip(ip_str: str) -> bool:
    """Return True only when ip_str is a publicly routable global IP."""
    try:
        ip_obj = ipaddress.ip_address(ip_str.strip())
    except ValueError:
        return False
    return bool(
        ip_obj.is_global
        and not ip_obj.is_private
        and not ip_obj.is_loopback
        and not ip_obj.is_link_local
        and not ip_obj.is_reserved
        and not ip_obj.is_multicast
        and not ip_obj.is_unspecified
    )


def _validate_google_redirect_url(url: str) -> tuple[str, int]:
    """
    Validate a redirect target URL strictly against allowed Google / Maps domains
    and ensure any system-resolved IP addresses are publicly routable (SSRF guard).
    Returns (lowercase hostname, port).
    """
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme not in ("http", "https") or not host:
        raise HTTPException(status_code=400, detail="Blocked invalid redirect scheme or host.")

    # Explicitly reject IP literals (e.g. 127.0.0.1, 169.254.169.254, [::1])
    try:
        ipaddress.ip_address(host)
        raise HTTPException(status_code=400, detail="Blocked direct IP redirect target.")
    except ValueError:
        pass

    if not _ALLOWED_REDIRECT_HOST_RE.match(host):
        raise HTTPException(
            status_code=400,
            detail=f"Blocked redirect to untrusted external host: {host}",
        )

    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError:
        # DNS resolution failure will be safely handled via DoH global-IP check
        return host, port

    for _, _, _, _, sockaddr in infos:
        resolved_ip = sockaddr[0]
        if not _is_global_public_ip(resolved_ip):
            raise HTTPException(
                status_code=400,
                detail="Blocked redirect resolving to non-public IP address.",
            )
    return host, port


def _resolve_host_via_doh(hostname: str) -> str | None:
    """Resolve an A-record IPv4 address via Google DoH with Cloudflare DoH fallback."""
    doh_endpoints = [
        ("https://dns.google/resolve", {"Accept": "application/json"}),
        ("https://cloudflare-dns.com/dns-query", {"Accept": "application/dns-json"}),
    ]
    for endpoint, req_headers in doh_endpoints:
        try:
            r = httpx.get(
                endpoint,
                params={"name": hostname, "type": "A"},
                headers=req_headers,
                timeout=4.0,
            )
            if r.status_code != 200:
                continue
            data = r.json()
            for ans in data.get("Answer", []):
                if ans.get("type") == 1 and isinstance(ans.get("data"), str):
                    candidate_ip = ans["data"].strip()
                    ip_obj = ipaddress.ip_address(candidate_ip)
                    if ip_obj.version == 4 and _is_global_public_ip(candidate_ip):
                        return str(ip_obj)
        except Exception:
            continue
    return None


def _send_hop_with_doh_fallback(
    client: httpx.Client,
    url: str,
    headers: dict[str, str],
) -> httpx.Response:
    """Perform a single non-redirecting GET with global-IP DoH+SNI fallback on DNS/connect drop."""
    host, _ = _validate_google_redirect_url(url)
    try:
        return client.get(url)
    except (httpx.ConnectTimeout, httpx.ConnectError) as first_exc:
        resolved_ip = _resolve_host_via_doh(host)
        if not resolved_ip or not _is_global_public_ip(resolved_ip):
            raise HTTPException(
                status_code=502,
                detail=f"Failed to resolve shortened Google Maps link: {first_exc}",
            ) from first_exc

        parsed_in = urlparse(url)
        path_q = parsed_in.path or "/"
        if parsed_in.query:
            path_q = f"{path_q}?{parsed_in.query}"

        req = client.build_request(
            "GET",
            f"https://{resolved_ip}{path_q}",
            headers={**headers, "Host": host},
            extensions={"sni_hostname": host},
        )
        return client.send(req, follow_redirects=False)


def _resolve_short_maps_url(url: str) -> tuple[float, float]:
    """
    Manually follow up to _MAX_REDIRECT_HOPS on a shortened Google Maps link,
    validating every redirect host & resolved IP against SSRF before connecting.
    """
    headers = {
        "User-Agent": _BROWSER_UA,
        "Accept-Language": "en-US,en;q=0.9",
    }
    timeout = httpx.Timeout(8.0, connect=3.5)

    try:
        with httpx.Client(follow_redirects=False, timeout=timeout, headers=headers) as client:
            current_url = url
            last_resp: httpx.Response | None = None

            for _ in range(_MAX_REDIRECT_HOPS):
                coords = _extract_coords_from_url(current_url)
                if coords:
                    return coords

                resp = _send_hop_with_doh_fallback(client, current_url, headers)
                last_resp = resp

                coords = _extract_coords_from_url(str(resp.url))
                if coords:
                    return coords

                location = resp.headers.get("location")
                if resp.is_redirect and location:
                    next_url = urljoin(current_url, location)
                    coords = _extract_coords_from_url(next_url)
                    if coords:
                        return coords
                    current_url = next_url
                    continue

                parsed_final = urlparse(str(resp.url))
                if parsed_final.hostname and "consent.google" in parsed_final.hostname.lower():
                    cont_list = parse_qs(parsed_final.query).get("continue", [])
                    if cont_list:
                        cont_url = unquote(cont_list[0])
                        coords = _extract_coords_from_url(cont_url)
                        if coords:
                            return coords
                        current_url = cont_url
                        continue

                coords = _extract_coords_from_html(resp.text)
                if coords:
                    return coords
                break

            if last_resp is not None:
                coords = _extract_coords_from_html(last_resp.text)
                if coords:
                    return coords

            raise HTTPException(
                status_code=400,
                detail="Could not extract coordinates from the resolved Google Maps link.",
            )
    except HTTPException:
        raise
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to resolve shortened Google Maps link: {exc}",
        ) from exc


def _load_heatmap(city: str) -> dict:
    """Load and cache pre-computed H3 GeoJSON for a city."""
    if city not in CITIES:
        raise HTTPException(status_code=404, detail=f"Unknown city: {city}")

    with _cache_lock:
        if city in _heatmap_cache:
            return _heatmap_cache[city]

        geojson_path = HEATMAP_DIR / f"heatmap_{city}.geojson"
        if not geojson_path.exists():
            raise HTTPException(
                status_code=503,
                detail=f"Heatmap not yet generated for {city}. "
                       f"Run: python scripts/06_cache_heatmap.py --city {city}",
            )

        with open(geojson_path, encoding="utf-8") as f:
            data = json.load(f)

        _heatmap_cache[city] = data
        return data


def _load_stations(city: str) -> list[dict]:
    """Load and cache lightweight station records from stations_master.csv."""
    if city not in CITIES:
        raise HTTPException(status_code=404, detail=f"Unknown city: {city}")

    with _cache_lock:
        if city in _stations_cache:
            return _stations_cache[city]

        stations_path = PROCESSED_DIR / city / "stations_master.csv"
        if not stations_path.exists():
            raise HTTPException(
                status_code=503,
                detail=f"Stations dataset not found for {city}.",
            )

        df = pd.read_csv(stations_path)
        stations: list[dict] = []
        for _, row in df.iterrows():
            lat = _opt_float(row.get("lat"))
            lon = _opt_float(row.get("lon"))
            if lat is None or lon is None:
                continue

            st_type = _opt_str(row.get("infra_type"))
            if not st_type:
                ev_label = (_opt_str(row.get("ev_label")) or "").lower()
                st_type = "petrol" if ev_label == "petrol" else "ev" if ev_label else "unknown"

            stations.append({
                "lat":                lat,
                "lon":                lon,
                "type":               st_type.lower(),
                "name":               _opt_str(row.get("name")),
                "rating":             _opt_float(row.get("rating"), digits=1),
                "user_ratings_total": _opt_int(row.get("user_ratings_total")),
            })

        _stations_cache[city] = stations
        return stations


def _extract_hex_centroids(city: str) -> list[dict]:
    """Compute and cache hexagon centroids + scores from heatmap GeoJSON."""
    if city not in CITIES:
        raise HTTPException(status_code=404, detail=f"Unknown city: {city}")

    with _cache_lock:
        if city in _top_sites_cache:
            return _top_sites_cache[city]

    geojson = _load_heatmap(city)
    sites: list[dict] = []
    for feat in geojson.get("features", []):
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        if not coords or not coords[0]:
            continue

        ring = coords[0]
        pts = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring
        if not pts:
            continue

        lon = round(sum(p[0] for p in pts) / len(pts), 6)
        lat = round(sum(p[1] for p in pts) / len(pts), 6)
        ev_score = _opt_float(props.get("ev_score"), digits=1) or 0.0
        petrol_score = _opt_float(props.get("petrol_score"), digits=1) or 0.0

        sites.append({
            "lat":          lat,
            "lon":          lon,
            "ev_score":     ev_score,
            "petrol_score": petrol_score,
            "quadrant":     props.get("quadrant", "POOR_BOTH"),
        })

    with _cache_lock:
        _top_sites_cache[city] = sites
        return sites


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load all available city models at startup."""
    for city in CITIES:
        model_path = MODELS_DIR / city / f"{city}_pu_petrol.pkl"
        if model_path.exists():
            try:
                _predictors[city] = Predictor(
                    city=city,
                    models_dir=MODELS_DIR,
                    processed_dir=PROCESSED_DIR / city,
                )
                logger.info("Loaded models for city: %s", city)
            except Exception as e:
                logger.exception("Failed to load models for %s: %s", city, e)

        # Cache SFDS results
        sfds_path = PROCESSED_DIR / city / f"sfds_results_{city}.json"
        if sfds_path.exists():
            with open(sfds_path) as f:
                _sfds_cache[city] = json.load(f)

    logger.info("API ready. Loaded cities: %s", list(_predictors.keys()))
    yield
    # Cleanup
    with _cache_lock:
        _predictors.clear()
        _heatmap_cache.clear()
        _stations_cache.clear()
        _top_sites_cache.clear()


app = FastAPI(
    title="DSSE — Dynamic Site Suitability Engine",
    description="Real-time EV & petrol station siting intelligence for Indian cities",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["*"],
)


# ── Routes ─────────────────────────────────────────────────────────────────────

@app.get("/api/health")
def health():
    return {
        "status":         "ok",
        "loaded_cities":  list(_predictors.keys()),
        "total_cities":   len(CITIES),
        "model_version":  "1.0.0",
    }


@app.get("/api/cities")
def get_cities():
    result = []
    for city_id, info in CITIES.items():
        result.append({
            "id":       city_id,
            "name":     info["name"],
            "state":    info["state"],
            "bbox":     info["bbox"],
            "ready":    city_id in _predictors,
            "heatmap":  (HEATMAP_DIR / f"heatmap_{city_id}.geojson").exists(),
        })
    return {"cities": result}


def _score_city_point(city: str, lat: float, lon: float) -> dict:
    """Validate city, model availability, and bounding box, then run inference."""
    if city not in CITIES:
        raise HTTPException(status_code=404, detail=f"Unknown city: {city}")
    if city not in _predictors:
        raise HTTPException(
            status_code=503,
            detail=f"Models for '{city}' not loaded. Available: {list(_predictors.keys())}",
        )

    bbox = CITIES[city]["bbox"]
    if not (bbox["south"] <= lat <= bbox["north"] and bbox["west"] <= lon <= bbox["east"]):
        raise HTTPException(
            status_code=400,
            detail=f"Coordinates ({lat}, {lon}) are outside {city} bounding box",
        )

    result = _predictors[city].score(lat, lon)
    if not result.get("quadrant_label"):
        result["quadrant_label"] = QUADRANT_LABELS.get(result["quadrant"], "")
    return result


@app.get("/api/score")
def score_location(
    lat:  float = Query(..., ge=6.0,  le=38.0,  description="Latitude (India range)"),
    lon:  float = Query(..., ge=68.0, le=97.0,  description="Longitude (India range)"),
    city: str   = Query("pune", description="Target city"),
):
    return _score_city_point(city, lat, lon)


@app.get("/api/heatmap/{city}")
def get_heatmap(city: str):
    data = _load_heatmap(city)
    return JSONResponse(
        content=data,
        media_type="application/geo+json",
        headers={"Cache-Control": "public, max-age=3600"},
    )


@app.get("/api/divergence/{city}")
def get_divergence(city: str):
    if city not in CITIES:
        raise HTTPException(status_code=404, detail=f"Unknown city: {city}")
    if city not in _sfds_cache:
        raise HTTPException(
            status_code=503,
            detail=f"SFDS not yet computed for {city}. Run training first."
        )
    raw = _sfds_cache[city]
    sfds_val = raw.get("sfds", 0.0)
    if sfds_val < 0.20:
        archetype = "Co-Location Archetype"
    elif sfds_val < 0.45:
        archetype = "Partial Decoupling"
    else:
        archetype = "Decoupled Archetype"
    return {
        **raw,
        "archetype": archetype,
        "sensitivity_low":  raw.get("ci_low"),
        "sensitivity_high": raw.get("ci_high"),
    }


@app.get("/api/compare")
def compare_locations(
    lat1: float = Query(..., ge=-90.0,  le=90.0,  description="Site A latitude"),
    lon1: float = Query(..., ge=-180.0, le=180.0, description="Site A longitude"),
    lat2: float = Query(..., ge=-90.0,  le=90.0,  description="Site B latitude"),
    lon2: float = Query(..., ge=-180.0, le=180.0, description="Site B longitude"),
    city: str   = Query("pune", description="Target city"),
):
    """Score two locations and return side-by-side comparison."""
    r1 = _score_city_point(city, lat1, lon1)
    r2 = _score_city_point(city, lat2, lon2)
    return {
        "location_a": r1,
        "location_b": r2,
        "winner_petrol": "A" if r1["petrol"]["composite"] >= r2["petrol"]["composite"] else "B",
        "winner_ev":     "A" if r1["ev"]["composite"]     >= r2["ev"]["composite"]     else "B",
    }


@app.get("/api/stations/{city}")
def get_stations(city: str):
    """Return cached lightweight list of stations for map markers."""
    stations = _load_stations(city)
    return JSONResponse(
        content={"city": city, "count": len(stations), "stations": stations},
        headers={"Cache-Control": "public, max-age=3600"},
    )


@app.get("/api/parse-location")
def parse_location(
    q: str = Query(..., min_length=1, description="Coordinates ('lat, lon') or Google Maps URL"),
):
    """Parse coordinates, full Google Maps URLs, or shortened Google Maps links."""
    text = q.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Empty location input.")

    lat: float | None = None
    lon: float | None = None
    source: str

    raw_match = _RAW_COORDS_RE.match(text)
    if raw_match:
        coords = _valid_lat_lon(raw_match.group(1), raw_match.group(2))
        if not coords:
            raise HTTPException(
                status_code=400,
                detail="Coordinates out of valid latitude [-90, 90] or longitude [-180, 180] range.",
            )
        lat, lon = coords
        source = "coordinates"
    else:
        candidate = text
        if not re.match(r"^https?://", candidate, re.IGNORECASE) and any(
            hint in candidate.lower()
            for hint in ("maps.app.goo.gl", "goo.gl/maps", "google.com/maps", "maps.google.")
        ):
            candidate = f"https://{candidate}"

        parsed = urlparse(candidate)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            raise HTTPException(
                status_code=400,
                detail="Could not parse input as 'lat, lon' coordinates or a Google Maps URL.",
            )

        host = parsed.hostname.lower()
        if host in _SHORT_MAPS_HOSTS:
            if host in {"goo.gl", "g.co"} and not parsed.path.startswith("/maps"):
                raise HTTPException(
                    status_code=400,
                    detail="Only shortened Google Maps links (maps.app.goo.gl or goo.gl/maps) are supported.",
                )
            lat, lon = _resolve_short_maps_url(candidate)
            source = "google_maps_short_url"
        elif _GOOGLE_MAPS_HOST_RE.match(host) and (
            host.startswith("maps.") or "/maps" in parsed.path.lower()
        ):
            coords = _extract_coords_from_url(candidate)
            if not coords:
                raise HTTPException(
                    status_code=400,
                    detail="Could not find coordinates in Google Maps URL. "
                           "Use a link with @lat,lon, !3dlat!4dlon, q=lat,lon, or ll=lat,lon.",
                )
            lat, lon = coords
            source = "google_maps_url"
        else:
            raise HTTPException(
                status_code=400,
                detail="Unsupported URL host. Enter 'lat, lon' coordinates or a Google Maps link.",
            )

    bbox = CITIES["pune"]["bbox"]
    in_pune_bounds = (
        bbox["south"] <= lat <= bbox["north"]
        and bbox["west"] <= lon <= bbox["east"]
    )
    warning = (
        None
        if in_pune_bounds
        else (
            f"Location ({lat:.4f}, {lon:.4f}) is outside Pune bounds "
            f"(lat {bbox['south']:.2f}-{bbox['north']:.2f}, lon {bbox['west']:.2f}-{bbox['east']:.2f})."
        )
    )

    return {
        "lat": round(lat, 6),
        "lon": round(lon, 6),
        "source": source,
        "in_pune_bounds": in_pune_bounds,
        "warning": warning,
    }


@app.get("/api/top-sites/{city}")
def get_top_sites(
    city: str,
    category: Literal["ev", "petrol", "both"] = Query("ev", description="Ranking score category"),
    limit: int = Query(10, ge=1, le=100, description="Maximum number of ranked sites"),
):
    """Return top hexagon centroids from cached heatmap GeoJSON ranked by category."""
    sites = _extract_hex_centroids(city)

    if category == "ev":
        ranked = sorted(sites, key=lambda s: (s["ev_score"], s["petrol_score"]), reverse=True)
    elif category == "petrol":
        ranked = sorted(sites, key=lambda s: (s["petrol_score"], s["ev_score"]), reverse=True)
    else:
        ranked = sorted(
            sites,
            key=lambda s: (
                s["quadrant"] == "BOTH_VIABLE",
                (s["ev_score"] + s["petrol_score"]) / 2.0,
                min(s["ev_score"], s["petrol_score"]),
            ),
            reverse=True,
        )

    top = ranked[:limit]
    return {
        "city": city,
        "category": category,
        "count": len(top),
        "sites": top,
    }


@app.get("/api/figures/{filename}")
def get_figure(filename: str):
    """Serve allowlisted pre-generated research PNG figures with cache headers."""
    if filename not in _ALLOWED_FIGURES:
        raise HTTPException(status_code=404, detail=f"Figure '{filename}' not found.")

    fig_path = FIGURES_DIR / filename
    if not fig_path.is_file():
        raise HTTPException(status_code=404, detail=f"Figure '{filename}' missing on disk.")

    return FileResponse(
        path=fig_path,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=3600"},
    )
