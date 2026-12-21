"""Dashboard APIs: Live Weather + Pond Advisories, Farmer Activities CRUD, & AI Voice Guide."""

from __future__ import annotations

import os
from datetime import datetime, timezone

import requests
from bson import ObjectId
from django.http import HttpResponse, JsonResponse
from django.utils import timezone as dj_timezone
from django.views.decorators.csrf import csrf_exempt
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny

from .mongo import get_database, mongo_error_message

# Standalone AI-VoiceAssistantDoctor service URL (default port 8002).
VOICE_BACKEND_URL = os.getenv("VOICE_BACKEND_URL", "http://127.0.0.1:8002").rstrip("/")
VOICE_INTERNAL_SECRET = os.getenv("VOICE_INTERNAL_SECRET", "").strip()

WMO_WEATHER_CODES = {
    0: ("Clear sky", "01d"),
    1: ("Mainly clear", "02d"),
    2: ("Partly cloudy", "03d"),
    3: ("Overcast", "04d"),
    45: ("Foggy", "50d"),
    48: ("Rime fog", "50d"),
    51: ("Light drizzle", "09d"),
    53: ("Moderate drizzle", "09d"),
    55: ("Dense drizzle", "09d"),
    61: ("Light rain", "10d"),
    63: ("Moderate rain", "10d"),
    65: ("Heavy rain", "10d"),
    71: ("Light snow", "13d"),
    80: ("Rain showers", "09d"),
    81: ("Moderate showers", "09d"),
    82: ("Heavy showers", "09d"),
    95: ("Thunderstorm", "11d"),
    96: ("Thunderstorm with hail", "11d"),
    99: ("Severe thunderstorm", "11d"),
}


def _authenticated_user(request):
    token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    if not token:
        return None
    db = get_database()
    session = db.sessions.find_one({"token": token, "expires_at": {"$gt": dj_timezone.now()}})
    if not session:
        return None
    user_id = session.get("user_id")
    user = None
    try:
        user = db.users.find_one({"_id": user_id}, {"password": 0})
    except Exception:
        user = None
    if not user:
        try:
            user = db.users.find_one({"_id": ObjectId(str(user_id))}, {"password": 0})
        except Exception:
            user = None
    name = (
        (user.get("name") if user else None)
        or (user.get("full_name") if user else None)
        or (user.get("email", "").split("@")[0] if user else None)
        or "Farmer"
    )
    return {
        "id": str(user_id),
        "name": str(name).strip(),
        "email": str(user.get("email", "")) if user else "",
    }


def _build_aquaculture_advisories(temp_c, humidity, wind_kmh, rain_mm, condition):
    advisories = []
    cond_l = str(condition or "").lower()

    if temp_c is not None:
        if temp_c >= 33:
            advisories.append({
                "key": "oxygen",
                "level": "high",
                "title": "Oxygen & Heat Alert",
                "message": "High water temperature lowers dissolved oxygen. Run aerators longer (especially before dawn) and avoid feeding during peak afternoon heat.",
            })
        elif temp_c <= 18:
            advisories.append({
                "key": "feeding",
                "level": "medium",
                "title": "Cool Weather Feeding",
                "message": "Fish metabolism slows in cool water. Reduce feed by 30–40% and offer easily digestible pellets during the warmest midday hours.",
            })
        else:
            advisories.append({
                "key": "temperature",
                "level": "good",
                "title": "Ideal Pond Temperature",
                "message": "Temperatures are favorable for carp, tilapia, and general freshwater feeding. Follow normal morning and afternoon feeding rounds.",
            })

    if (rain_mm and rain_mm > 0) or any(w in cond_l for w in ("rain", "drizzle", "shower", "storm")):
        advisories.append({
            "key": "rain",
            "level": "high",
            "title": "Rain & pH Stability Alert",
            "message": "Rainfall can drop pond pH and alkalinity rapidly. Check pH after rain, pause heavy feeding during downpours, and prepare agricultural lime if pH falls below 6.5.",
        })
    elif humidity is not None and humidity >= 85:
        advisories.append({
            "key": "humidity",
            "level": "medium",
            "title": "Humid / Low-DO Watch",
            "message": "High humidity and overcast skies slow algal oxygen output. Watch fish near the surface early in the morning for gasping.",
        })
    else:
        advisories.append({
            "key": "water",
            "level": "good",
            "title": "Water Quality Check",
            "message": "Keep dissolved oxygen above 5.0 mg/L, pH between 6.5 and 8.5, and toxic ammonia below 0.05 mg/L.",
        })

    if wind_kmh is not None and wind_kmh >= 25:
        advisories.append({
            "key": "wind",
            "level": "medium",
            "title": "Strong Wind Advisory",
            "message": "Check pond bunds, netting, and electrical connections on aerators before gusts pick up.",
        })
    else:
        advisories.append({
            "key": "aeration",
            "level": "good",
            "title": "Routine Aeration",
            "message": "Gentle surface breeze helps oxygen transfer. Schedule routine early-morning aeration if stocking density is high.",
        })

    return advisories[:4]


def _fetch_openweather(city=None, lat=None, lon=None):
    api_key = (os.getenv("OPENWEATHER_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("OPENWEATHER_API_KEY missing")

    params = {"appid": api_key, "units": "metric"}
    if lat is not None and lon is not None:
        params["lat"] = lat
        params["lon"] = lon
    else:
        params["q"] = city or "Kolkata,IN"

    cur_resp = requests.get("https://api.openweathermap.org/data/2.5/weather", params=params, timeout=10)
    cur_resp.raise_for_status()
    cur = cur_resp.json()

    fc_resp = requests.get("https://api.openweathermap.org/data/2.5/forecast", params=params, timeout=10)
    forecast_items = []
    if fc_resp.status_code == 200:
        fc_data = fc_resp.json()
        for entry in (fc_data.get("list") or [])[:8]:
            weather_obj = (entry.get("weather") or [{}])[0]
            forecast_items.append({
                "time": entry.get("dt_txt", ""),
                "temp_c": round(float(entry.get("main", {}).get("temp", 0)), 1),
                "humidity": entry.get("main", {}).get("humidity"),
                "condition": weather_obj.get("main", "Clear"),
                "description": weather_obj.get("description", "").title(),
                "rain_mm": round(float((entry.get("rain") or {}).get("3h", 0.0)), 1),
                "wind_kmh": round(float((entry.get("wind") or {}).get("speed", 0.0)) * 3.6, 1),
            })

    weather_obj = (cur.get("weather") or [{}])[0]
    main = cur.get("main") or {}
    wind = cur.get("wind") or {}
    sys_info = cur.get("sys") or {}
    rain_mm = round(float((cur.get("rain") or {}).get("1h", (cur.get("rain") or {}).get("3h", 0.0))), 1)

    temp_c = round(float(main.get("temp", 0)), 1)
    feels_c = round(float(main.get("feels_like", temp_c)), 1)
    humidity = main.get("humidity")
    wind_kmh = round(float(wind.get("speed", 0)) * 3.6, 1)
    condition = weather_obj.get("description", "Clear").title()

    sunrise = (
        datetime.fromtimestamp(sys_info["sunrise"], tz=timezone.utc).isoformat()
        if sys_info.get("sunrise")
        else None
    )
    sunset = (
        datetime.fromtimestamp(sys_info["sunset"], tz=timezone.utc).isoformat()
        if sys_info.get("sunset")
        else None
    )

    country = sys_info.get("country", "")
    loc_name = cur.get("name") or city or "Farm Location"
    display_loc = f"{loc_name}, {country}" if country else loc_name

    return {
        "source": "OpenWeather Live",
        "location": display_loc,
        "lat": cur.get("coord", {}).get("lat"),
        "lon": cur.get("coord", {}).get("lon"),
        "temperature_c": temp_c,
        "feels_like_c": feels_c,
        "temp_min_c": round(float(main.get("temp_min", temp_c)), 1),
        "temp_max_c": round(float(main.get("temp_max", temp_c)), 1),
        "humidity": humidity,
        "pressure_hpa": main.get("pressure"),
        "visibility_km": round(float(cur.get("visibility", 0)) / 1000, 1) if cur.get("visibility") else None,
        "wind_kmh": wind_kmh,
        "rain_mm": rain_mm,
        "condition": condition,
        "condition_short": weather_obj.get("main", "Clear"),
        "icon": weather_obj.get("icon", "01d"),
        "sunrise": sunrise,
        "sunset": sunset,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "forecast": forecast_items,
        "advisories": _build_aquaculture_advisories(temp_c, humidity, wind_kmh, rain_mm, condition),
    }


def _fetch_open_meteo(city=None, lat=None, lon=None):
    loc_label = city or "Kolkata, India"
    if lat is None or lon is None:
        geo_resp = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": (city or "Kolkata").split(",")[0].strip(), "count": 1},
            timeout=10,
        )
        geo_resp.raise_for_status()
        results = geo_resp.json().get("results") or []
        if not results:
            raise ValueError(f"Could not find location '{city}'.")
        top = results[0]
        lat = top["latitude"]
        lon = top["longitude"]
        loc_label = ", ".join(filter(None, [top.get("name"), top.get("admin1"), top.get("country")]))

    wx_resp = requests.get(
        "https://api.open-meteo.com/v1/forecast",
        params={
            "latitude": lat,
            "longitude": lon,
            "current": "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,surface_pressure,wind_speed_10m",
            "hourly": "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
            "daily": "temperature_2m_max,temperature_2m_min,sunrise,sunset",
            "timezone": "auto",
            "forecast_days": 2,
        },
        timeout=10,
    )
    wx_resp.raise_for_status()
    data = wx_resp.json()
    cur = data.get("current") or {}
    daily = data.get("daily") or {}
    hourly = data.get("hourly") or {}

    code = int(cur.get("weather_code", 0) or 0)
    cond_text, icon = WMO_WEATHER_CODES.get(code, ("Clear sky", "01d"))
    temp_c = round(float(cur.get("temperature_2m", 0)), 1)
    feels_c = round(float(cur.get("apparent_temperature", temp_c)), 1)
    humidity = cur.get("relative_humidity_2m")
    wind_kmh = round(float(cur.get("wind_speed_10m", 0)), 1)
    rain_mm = round(float(cur.get("rain", cur.get("precipitation", 0)) or 0), 1)

    forecast_items = []
    times = hourly.get("time") or []
    temps = hourly.get("temperature_2m") or []
    hums = hourly.get("relative_humidity_2m") or []
    precs = hourly.get("precipitation") or []
    codes = hourly.get("weather_code") or []
    winds = hourly.get("wind_speed_10m") or []
    now_iso = cur.get("time", "")
    start_idx = 0
    for i, t in enumerate(times):
        if t >= now_iso:
            start_idx = i
            break
    for i in range(start_idx, min(start_idx + 24, len(times)), 3):
        hc = WMO_WEATHER_CODES.get(int(codes[i] or 0), ("Clear", "01d"))[0]
        forecast_items.append({
            "time": times[i].replace("T", " "),
            "temp_c": round(float(temps[i] or 0), 1),
            "humidity": hums[i],
            "condition": hc,
            "description": hc,
            "rain_mm": round(float(precs[i] or 0), 1),
            "wind_kmh": round(float(winds[i] or 0), 1),
        })

    return {
        "source": "Open-Meteo Live",
        "location": loc_label,
        "lat": lat,
        "lon": lon,
        "temperature_c": temp_c,
        "feels_like_c": feels_c,
        "temp_min_c": round(float((daily.get("temperature_2m_min") or [temp_c])[0]), 1),
        "temp_max_c": round(float((daily.get("temperature_2m_max") or [temp_c])[0]), 1),
        "humidity": humidity,
        "pressure_hpa": round(float(cur.get("surface_pressure", 0)), 0) if cur.get("surface_pressure") else None,
        "visibility_km": 10.0,
        "wind_kmh": wind_kmh,
        "rain_mm": rain_mm,
        "condition": cond_text,
        "condition_short": cond_text,
        "icon": icon,
        "sunrise": (daily.get("sunrise") or [None])[0],
        "sunset": (daily.get("sunset") or [None])[0],
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "forecast": forecast_items,
        "advisories": _build_aquaculture_advisories(temp_c, humidity, wind_kmh, rain_mm, cond_text),
    }


def fetch_live_weather(city=None, lat=None, lon=None):
    try:
        return _fetch_openweather(city=city, lat=lat, lon=lon)
    except Exception:
        return _fetch_open_meteo(city=city, lat=lat, lon=lon)


@csrf_exempt
@api_view(["GET"])
@permission_classes([AllowAny])
def reverse_geocode(request):
    """Convert GPS latitude/longitude into structured area, city, district, state, pincode."""
    try:
        lat = float(request.query_params.get("lat"))
        lon = float(request.query_params.get("lon"))
    except (TypeError, ValueError):
        return JsonResponse({"error": "Valid lat and lon coordinates are required."}, status=400)

    # 1. Primary: OpenStreetMap Nominatim
    try:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={"format": "jsonv2", "lat": lat, "lon": lon, "zoom": 14, "addressdetails": 1},
            headers={"User-Agent": "KBTech-KananBiotech/1.0 (info@kananbiotech.com)"},
            timeout=10,
        )
        if resp.status_code == 200:
            data = resp.json() or {}
            addr = data.get("address") or {}
            area = (
                addr.get("suburb")
                or addr.get("neighbourhood")
                or addr.get("village")
                or addr.get("hamlet")
                or addr.get("town")
                or addr.get("quarter")
                or ""
            )
            city = addr.get("city") or addr.get("town") or addr.get("municipality") or addr.get("village") or ""
            district = addr.get("state_district") or addr.get("county") or addr.get("district") or ""
            district = district.replace(" District", "").replace(" district", "").strip()
            state = addr.get("state") or ""
            country = addr.get("country") or "India"
            pincode = addr.get("postcode") or ""
            parts = [p for p in [area, city, district, state] if p]
            display_name = ", ".join(dict.fromkeys(parts)) or data.get("display_name", "")
            return JsonResponse({
                "area": area,
                "city": city,
                "district": district,
                "state": state,
                "country": country,
                "pincode": pincode,
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "display_name": display_name,
                "source": "gps",
            })
    except Exception:
        pass

    # 2. Fallback: OpenWeather reverse geocoding
    try:
        ow_key = (os.getenv("OPENWEATHER_API_KEY") or "").strip()
        if ow_key:
            ow_resp = requests.get(
                "https://api.openweathermap.org/geo/1.0/reverse",
                params={"lat": lat, "lon": lon, "limit": 1, "appid": ow_key},
                timeout=8,
            )
            if ow_resp.status_code == 200 and ow_resp.json():
                top = ow_resp.json()[0]
                city = top.get("name") or ""
                state = top.get("state") or ""
                country = "India" if top.get("country") == "IN" else (top.get("country") or "")
                return JsonResponse({
                    "area": "",
                    "city": city,
                    "district": city,
                    "state": state,
                    "country": country,
                    "pincode": "",
                    "lat": round(lat, 6),
                    "lon": round(lon, 6),
                    "display_name": ", ".join(p for p in [city, state, country] if p),
                    "source": "gps",
                })
    except Exception:
        pass

    return JsonResponse({
        "area": "",
        "city": "",
        "district": "",
        "state": "",
        "country": "India",
        "pincode": "",
        "lat": round(lat, 6),
        "lon": round(lon, 6),
        "display_name": f"{round(lat, 4)}, {round(lon, 4)}",
        "source": "gps",
    })


@csrf_exempt
@api_view(["GET"])
@permission_classes([AllowAny])
def get_weather_report(request):
    """Return live weather details + aquaculture pond advisories for a city or GPS coords."""
    city = (request.query_params.get("city") or "").strip() or None
    lat_raw = request.query_params.get("lat")
    lon_raw = request.query_params.get("lon")
    lat = float(lat_raw) if lat_raw not in (None, "") else None
    lon = float(lon_raw) if lon_raw not in (None, "") else None

    if not city and (lat is None or lon is None):
        city = "Kolkata,IN"

    try:
        data = fetch_live_weather(city=city, lat=lat, lon=lon)
        return JsonResponse(data)
    except ValueError as err:
        return JsonResponse({"error": str(err)}, status=404)
    except Exception as err:
        return JsonResponse({"error": f"Unable to fetch live weather right now: {err}"}, status=502)


def _serialize_activity(doc):
    return {
        "id": str(doc["_id"]),
        "title": doc.get("title", ""),
        "category": doc.get("category", "General"),
        "scheduled_time": doc.get("scheduled_time", ""),
        "priority": doc.get("priority", "normal"),
        "notes": doc.get("notes", ""),
        "date": doc.get("date", ""),
        "completed": bool(doc.get("completed", False)),
        "created_at": doc["created_at"].isoformat() if doc.get("created_at") else None,
    }


@csrf_exempt
@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def farmer_activities(request):
    """List or create daily farmer aquaculture activities for the signed-in user."""
    try:
        user = _authenticated_user(request)
        if not user:
            return JsonResponse({"error": "Authentication required."}, status=401)
        db = get_database()

        if request.method == "GET":
            date_filter = (request.query_params.get("date") or "").strip()
            query = {"user_id": user["id"]}
            if date_filter:
                query["date"] = date_filter
            docs = list(db.farmer_activities.find(query).sort([("completed", 1), ("created_at", -1)]).limit(100))
            return JsonResponse({"activities": [_serialize_activity(d) for d in docs]})

        title = str(request.data.get("title") or "").strip()
        if not title or len(title) > 160:
            return JsonResponse({"error": "Activity title is required (max 160 characters)."}, status=400)

        category = str(request.data.get("category") or "General").strip()[:40]
        scheduled_time = str(request.data.get("scheduled_time") or "").strip()[:20]
        priority = str(request.data.get("priority") or "normal").strip().lower()
        if priority not in ("low", "normal", "high"):
            priority = "normal"
        notes = str(request.data.get("notes") or "").strip()[:400]
        date_str = str(request.data.get("date") or datetime.now().strftime("%Y-%m-%d")).strip()[:10]
        now = dj_timezone.now()

        doc = {
            "user_id": user["id"],
            "title": title,
            "category": category,
            "scheduled_time": scheduled_time,
            "priority": priority,
            "notes": notes,
            "date": date_str,
            "completed": False,
            "created_at": now,
            "updated_at": now,
        }
        result = db.farmer_activities.insert_one(doc)
        doc["_id"] = result.inserted_id
        return JsonResponse({"activity": _serialize_activity(doc)}, status=201)
    except Exception as err:
        return JsonResponse({"error": mongo_error_message(err)}, status=500)


@csrf_exempt
@api_view(["PATCH", "DELETE"])
@permission_classes([AllowAny])
def farmer_activity_detail(request, activity_id):
    """Update or delete a single farmer activity owned by the signed-in user."""
    try:
        user = _authenticated_user(request)
        if not user:
            return JsonResponse({"error": "Authentication required."}, status=401)
        try:
            oid = ObjectId(activity_id)
        except Exception:
            return JsonResponse({"error": "Invalid activity id."}, status=400)

        db = get_database()
        if request.method == "DELETE":
            res = db.farmer_activities.delete_one({"_id": oid, "user_id": user["id"]})
            if res.deleted_count == 0:
                return JsonResponse({"error": "Activity not found."}, status=404)
            return JsonResponse({"status": "deleted"})

        updates = {"updated_at": dj_timezone.now()}
        for field in ("title", "category", "scheduled_time", "notes"):
            if field in request.data:
                updates[field] = str(request.data.get(field) or "").strip()
        if "priority" in request.data and request.data["priority"] in ("low", "normal", "high"):
            updates["priority"] = request.data["priority"]
        if "completed" in request.data:
            updates["completed"] = bool(request.data["completed"])

        doc = db.farmer_activities.find_one_and_update(
            {"_id": oid, "user_id": user["id"]},
            {"$set": updates},
            return_document=True,
        )
        if not doc:
            return JsonResponse({"error": "Activity not found."}, status=404)
        return JsonResponse({"activity": _serialize_activity(doc)})
    except Exception as err:
        return JsonResponse({"error": mongo_error_message(err)}, status=500)


def _voice_headers(request):
    headers = {"Content-Type": "application/json"}
    auth = request.headers.get("Authorization", "").strip()
    if auth:
        headers["Authorization"] = auth
    secret = (os.getenv("VOICE_INTERNAL_SECRET") or VOICE_INTERNAL_SECRET).strip()
    if secret:
        headers["X-Voice-Service-Secret"] = secret
    return headers


@csrf_exempt
@api_view(["POST"])
@permission_classes([AllowAny])
def voice_ask(request):
    """Proxy live multilingual voice questions to the standalone AI-VoiceAssistantDoctor backend."""
    try:
        user = _authenticated_user(request)
        if not user:
            return JsonResponse({"error": "Please sign in to use the AI Voice Guide."}, status=401)

        question = request.data.get("question")
        if not isinstance(question, str) or not question.strip():
            return JsonResponse({"error": "Question is required."}, status=400)
        if len(question) > 1500:
            return JsonResponse({"error": "Question must not exceed 1500 characters."}, status=400)

        language = str(request.data.get("language") or "en").strip().lower()
        if language not in ("en", "bn", "hi"):
            language = "en"

        history = request.data.get("history") if isinstance(request.data.get("history"), list) else []
        weather_context = request.data.get("weather") if isinstance(request.data.get("weather"), dict) else None

        db = get_database()
        today_date = datetime.now().strftime("%Y-%m-%d")
        activities_docs = list(
            db.farmer_activities.find({"user_id": user["id"], "date": today_date})
            .sort("created_at", -1)
            .limit(12)
        )
        activities_context = [_serialize_activity(d) for d in activities_docs]

        # If frontend didn't send weather, fetch live default so weather answers are always fresh.
        if not weather_context:
            try:
                weather_context = fetch_live_weather(city="Kolkata,IN")
            except Exception:
                weather_context = None

        voice_url = os.getenv("VOICE_BACKEND_URL", VOICE_BACKEND_URL).rstrip("/")
        resp = requests.post(
            f"{voice_url}/api/voice/ask/",
            headers=_voice_headers(request),
            json={
                "user_id": user["id"],
                "farmer_name": user["name"],
                "question": question.strip(),
                "language": language,
                "weather": weather_context,
                "activities": activities_context,
                "history": history[-10:],
            },
            timeout=45,
        )
        payload = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        if resp.status_code != 200:
            return JsonResponse(
                {"error": payload.get("error") or "AI Voice Assistant backend error."},
                status=resp.status_code,
            )
        return JsonResponse(payload)
    except requests.RequestException:
        return JsonResponse(
            {"error": "AI Voice Assistant server (port 8002) is unreachable. Start AI-VoiceAssistantDoctor first."},
            status=502,
        )
    except Exception as err:
        return JsonResponse({"error": mongo_error_message(err)}, status=500)


@csrf_exempt
@api_view(["GET", "DELETE"])
@permission_classes([AllowAny])
def voice_history(request):
    """Proxy deduplicated voice Q&A history fetch/clear to AI-VoiceAssistantDoctor."""
    try:
        user = _authenticated_user(request)
        if not user:
            return JsonResponse({"error": "Authentication required."}, status=401)

        voice_url = os.getenv("VOICE_BACKEND_URL", VOICE_BACKEND_URL).rstrip("/")
        headers = _voice_headers(request)
        if request.method == "DELETE":
            resp = requests.delete(
                f"{voice_url}/api/voice/history/",
                headers=headers,
                params={"user_id": user["id"]},
                timeout=15,
            )
        else:
            resp = requests.get(
                f"{voice_url}/api/voice/history/",
                headers=headers,
                params={
                    "user_id": user["id"],
                    "language": request.query_params.get("language", "all"),
                    "limit": request.query_params.get("limit", "40"),
                },
                timeout=15,
            )
        payload = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        if resp.status_code != 200:
            return JsonResponse(
                {"error": payload.get("error") or "AI Voice history service error."},
                status=resp.status_code,
            )
        return JsonResponse(payload)
    except requests.RequestException:
        # Graceful MongoDB fallback when the standalone voice server (port 8002)
        # is not yet running, avoiding noisy 502 errors on dashboard load.
        db = get_database()
        if request.method == "DELETE":
            db.voice_qa_memory.delete_many({"user_id": user["id"]})
            return JsonResponse({"status": "cleared"})
        language = (request.query_params.get("language") or "all").strip().lower()
        try:
            limit = min(max(int(request.query_params.get("limit") or 40), 1), 100)
        except ValueError:
            limit = 40
        query = {"user_id": user["id"]}
        if language in ("en", "bn", "hi"):
            query["language"] = language
        docs = list(db.voice_qa_memory.find(query).sort("updated_at", -1).limit(limit))
        items = [
            {
                "id": str(d["_id"]),
                "question": d.get("question_text", ""),
                "answer": d.get("latest_answer", ""),
                "language": d.get("language", "en"),
                "date": d.get("date", ""),
                "question_type": d.get("question_type", "static"),
                "variation_reason": d.get("variation_reason", ""),
                "variations_count": len(d.get("answer_variations") or []),
                "ask_count": int(d.get("ask_count", 1)),
                "updated_at": d["updated_at"].isoformat() if d.get("updated_at") else None,
            }
            for d in docs
        ]
        return JsonResponse({"items": items})
    except Exception as err:
        return JsonResponse({"error": mongo_error_message(err)}, status=500)


@csrf_exempt
@api_view(["POST"])
@permission_classes([AllowAny])
def voice_tts(request):
    """Proxy realistic male neural TTS audio from AI-VoiceAssistantDoctor (port 8002)."""
    try:
        text = str(request.data.get("text") or "").strip()
        language = str(request.data.get("language") or "en").strip().lower()
        if language not in ("en", "bn", "hi"):
            language = "en"
        if not text:
            return JsonResponse({"error": "Text is required."}, status=400)

        voice_url = os.getenv("VOICE_BACKEND_URL", VOICE_BACKEND_URL).rstrip("/")
        resp = requests.post(
            f"{voice_url}/api/voice/tts/",
            json={"text": text, "language": language},
            timeout=30,
        )
        if resp.status_code != 200:
            return JsonResponse({"error": "Voice synthesis unavailable."}, status=resp.status_code)
        content_type = resp.headers.get("Content-Type", "audio/wav")
        audio_response = HttpResponse(resp.content, content_type=content_type)
        if resp.headers.get("X-TTS-Voice"):
            audio_response["X-TTS-Voice"] = resp.headers["X-TTS-Voice"]
        audio_response["Cache-Control"] = "no-store"
        return audio_response
    except requests.RequestException:
        return JsonResponse(
            {"error": "AI Voice Assistant server (port 8002) is unreachable."},
            status=502,
        )
    except Exception as err:
        return JsonResponse({"error": str(err)}, status=500)
