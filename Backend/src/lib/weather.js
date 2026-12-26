const WMO_WEATHER_CODES = {
  0: ["Clear sky", "01d"],
  1: ["Mainly clear", "02d"],
  2: ["Partly cloudy", "03d"],
  3: ["Overcast", "04d"],
  45: ["Foggy", "50d"],
  48: ["Rime fog", "50d"],
  51: ["Light drizzle", "09d"],
  53: ["Moderate drizzle", "09d"],
  55: ["Dense drizzle", "09d"],
  61: ["Light rain", "10d"],
  63: ["Moderate rain", "10d"],
  65: ["Heavy rain", "10d"],
  71: ["Light snow", "13d"],
  80: ["Rain showers", "09d"],
  81: ["Moderate showers", "09d"],
  82: ["Heavy showers", "09d"],
  95: ["Thunderstorm", "11d"],
  96: ["Thunderstorm with hail", "11d"],
  99: ["Severe thunderstorm", "11d"],
};

function titleCase(str) {
  return String(str || "")
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
}

function round1(val) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
}

async function fetchJson(url, { headers = {}, timeoutMs = 10000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export function buildAquacultureAdvisories(tempC, humidity, windKmh, rainMm, condition) {
  const advisories = [];
  const condL = String(condition || "").toLowerCase();

  if (tempC !== null && tempC !== undefined) {
    if (tempC >= 33) {
      advisories.push({
        key: "oxygen",
        level: "high",
        title: "Oxygen & Heat Alert",
        message:
          "High water temperature lowers dissolved oxygen. Run aerators longer (especially before dawn) and avoid feeding during peak afternoon heat.",
      });
    } else if (tempC <= 18) {
      advisories.push({
        key: "feeding",
        level: "medium",
        title: "Cool Weather Feeding",
        message:
          "Fish metabolism slows in cool water. Reduce feed by 30–40% and offer easily digestible pellets during the warmest midday hours.",
      });
    } else {
      advisories.push({
        key: "temperature",
        level: "good",
        title: "Ideal Pond Temperature",
        message:
          "Temperatures are favorable for carp, tilapia, and general freshwater feeding. Follow normal morning and afternoon feeding rounds.",
      });
    }
  }

  if (
    (rainMm && rainMm > 0) ||
    ["rain", "drizzle", "shower", "storm"].some((w) => condL.includes(w))
  ) {
    advisories.push({
      key: "rain",
      level: "high",
      title: "Rain & pH Stability Alert",
      message:
        "Rainfall can drop pond pH and alkalinity rapidly. Check pH after rain, pause heavy feeding during downpours, and prepare agricultural lime if pH falls below 6.5.",
    });
  } else if (humidity !== null && humidity !== undefined && humidity >= 85) {
    advisories.push({
      key: "humidity",
      level: "medium",
      title: "Humid / Low-DO Watch",
      message:
        "High humidity and overcast skies slow algal oxygen output. Watch fish near the surface early in the morning for gasping.",
    });
  } else {
    advisories.push({
      key: "water",
      level: "good",
      title: "Water Quality Check",
      message:
        "Keep dissolved oxygen above 5.0 mg/L, pH between 6.5 and 8.5, and toxic ammonia below 0.05 mg/L.",
    });
  }

  if (windKmh !== null && windKmh !== undefined && windKmh >= 25) {
    advisories.push({
      key: "wind",
      level: "medium",
      title: "Strong Wind Advisory",
      message: "Check pond bunds, netting, and electrical connections on aerators before gusts pick up.",
    });
  } else {
    advisories.push({
      key: "aeration",
      level: "good",
      title: "Routine Aeration",
      message:
        "Gentle surface breeze helps oxygen transfer. Schedule routine early-morning aeration if stocking density is high.",
    });
  }

  return advisories.slice(0, 4);
}

async function fetchOpenWeather({ city = null, lat = null, lon = null }) {
  const apiKey = (process.env.OPENWEATHER_API_KEY || "").trim();
  if (!apiKey) throw new Error("OPENWEATHER_API_KEY missing");

  const params = new URLSearchParams({ appid: apiKey, units: "metric" });
  if (lat !== null && lon !== null) {
    params.set("lat", String(lat));
    params.set("lon", String(lon));
  } else {
    params.set("q", city || "Kolkata,IN");
  }

  const curRes = await fetchJson(`https://api.openweathermap.org/data/2.5/weather?${params}`);
  if (!curRes.ok) throw new Error(`OpenWeather HTTP ${curRes.status}`);
  const cur = curRes.data;

  const fcRes = await fetchJson(`https://api.openweathermap.org/data/2.5/forecast?${params}`);
  const forecastItems = [];
  if (fcRes.ok && Array.isArray(fcRes.data?.list)) {
    for (const entry of fcRes.data.list.slice(0, 8)) {
      const weatherObj = entry.weather?.[0] || {};
      forecastItems.push({
        time: entry.dt_txt || "",
        temp_c: round1(entry.main?.temp ?? 0),
        humidity: entry.main?.humidity ?? null,
        condition: weatherObj.main || "Clear",
        description: titleCase(weatherObj.description || ""),
        rain_mm: round1(entry.rain?.["3h"] ?? 0),
        wind_kmh: round1((entry.wind?.speed ?? 0) * 3.6),
      });
    }
  }

  const weatherObj = cur.weather?.[0] || {};
  const main = cur.main || {};
  const wind = cur.wind || {};
  const sysInfo = cur.sys || {};
  const rainMm = round1(cur.rain?.["1h"] ?? cur.rain?.["3h"] ?? 0);

  const tempC = round1(main.temp ?? 0);
  const feelsC = round1(main.feels_like ?? tempC);
  const humidity = main.humidity ?? null;
  const windKmh = round1((wind.speed ?? 0) * 3.6);
  const condition = titleCase(weatherObj.description || "Clear");

  const sunrise = sysInfo.sunrise ? new Date(sysInfo.sunrise * 1000).toISOString() : null;
  const sunset = sysInfo.sunset ? new Date(sysInfo.sunset * 1000).toISOString() : null;

  const country = sysInfo.country || "";
  const locName = cur.name || city || "Farm Location";
  const displayLoc = country ? `${locName}, ${country}` : locName;

  return {
    source: "OpenWeather Live",
    location: displayLoc,
    lat: cur.coord?.lat ?? null,
    lon: cur.coord?.lon ?? null,
    temperature_c: tempC,
    feels_like_c: feelsC,
    temp_min_c: round1(main.temp_min ?? tempC),
    temp_max_c: round1(main.temp_max ?? tempC),
    humidity,
    pressure_hpa: main.pressure ?? null,
    visibility_km: cur.visibility ? round1(Number(cur.visibility) / 1000) : null,
    wind_kmh: windKmh,
    rain_mm: rainMm,
    condition,
    condition_short: weatherObj.main || "Clear",
    icon: weatherObj.icon || "01d",
    sunrise,
    sunset,
    updated_at: new Date().toISOString(),
    forecast: forecastItems,
    advisories: buildAquacultureAdvisories(tempC, humidity, windKmh, rainMm, condition),
  };
}

async function fetchOpenMeteo({ city = null, lat = null, lon = null }) {
  let locLabel = city || "Kolkata, India";
  let resolvedLat = lat;
  let resolvedLon = lon;

  if (resolvedLat === null || resolvedLon === null) {
    const queryName = (city || "Kolkata").split(",")[0].trim();
    const geoRes = await fetchJson(
      `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({
        name: queryName,
        count: "1",
      })}`,
    );
    if (!geoRes.ok) throw new Error(`Geocoding HTTP ${geoRes.status}`);
    const results = geoRes.data?.results || [];
    if (!results.length) {
      const err = new Error(`Could not find location '${city}'.`);
      err.code = "NOT_FOUND";
      throw err;
    }
    const top = results[0];
    resolvedLat = top.latitude;
    resolvedLon = top.longitude;
    locLabel = [top.name, top.admin1, top.country].filter(Boolean).join(", ");
  }

  const wxParams = new URLSearchParams({
    latitude: String(resolvedLat),
    longitude: String(resolvedLon),
    current:
      "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,surface_pressure,wind_speed_10m",
    hourly: "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
    daily: "temperature_2m_max,temperature_2m_min,sunrise,sunset",
    timezone: "auto",
    forecast_days: "2",
  });
  const wxRes = await fetchJson(`https://api.open-meteo.com/v1/forecast?${wxParams}`);
  if (!wxRes.ok) throw new Error(`Open-Meteo HTTP ${wxRes.status}`);

  const cur = wxRes.data?.current || {};
  const daily = wxRes.data?.daily || {};
  const hourly = wxRes.data?.hourly || {};

  const code = Number(cur.weather_code || 0);
  const [condText, icon] = WMO_WEATHER_CODES[code] || ["Clear sky", "01d"];
  const tempC = round1(cur.temperature_2m ?? 0);
  const feelsC = round1(cur.apparent_temperature ?? tempC);
  const humidity = cur.relative_humidity_2m ?? null;
  const windKmh = round1(cur.wind_speed_10m ?? 0);
  const rainMm = round1(cur.rain ?? cur.precipitation ?? 0);

  const times = hourly.time || [];
  const temps = hourly.temperature_2m || [];
  const hums = hourly.relative_humidity_2m || [];
  const precs = hourly.precipitation || [];
  const codes = hourly.weather_code || [];
  const winds = hourly.wind_speed_10m || [];
  const nowIso = cur.time || "";

  let startIdx = 0;
  for (let i = 0; i < times.length; i += 1) {
    if (times[i] >= nowIso) {
      startIdx = i;
      break;
    }
  }

  const forecastItems = [];
  for (let i = startIdx; i < Math.min(startIdx + 24, times.length); i += 3) {
    const hc = (WMO_WEATHER_CODES[Number(codes[i] || 0)] || ["Clear", "01d"])[0];
    forecastItems.push({
      time: String(times[i] || "").replace("T", " "),
      temp_c: round1(temps[i] ?? 0),
      humidity: hums[i] ?? null,
      condition: hc,
      description: hc,
      rain_mm: round1(precs[i] ?? 0),
      wind_kmh: round1(winds[i] ?? 0),
    });
  }

  return {
    source: "Open-Meteo Live",
    location: locLabel,
    lat: resolvedLat,
    lon: resolvedLon,
    temperature_c: tempC,
    feels_like_c: feelsC,
    temp_min_c: round1(daily.temperature_2m_min?.[0] ?? tempC),
    temp_max_c: round1(daily.temperature_2m_max?.[0] ?? tempC),
    humidity,
    pressure_hpa: cur.surface_pressure ? Math.round(Number(cur.surface_pressure)) : null,
    visibility_km: 10.0,
    wind_kmh: windKmh,
    rain_mm: rainMm,
    condition: condText,
    condition_short: condText,
    icon,
    sunrise: daily.sunrise?.[0] ?? null,
    sunset: daily.sunset?.[0] ?? null,
    updated_at: new Date().toISOString(),
    forecast: forecastItems,
    advisories: buildAquacultureAdvisories(tempC, humidity, windKmh, rainMm, condText),
  };
}

export async function fetchLiveWeather({ city = null, lat = null, lon = null } = {}) {
  try {
    return await fetchOpenWeather({ city, lat, lon });
  } catch {
    return await fetchOpenMeteo({ city, lat, lon });
  }
}

export async function reverseGeocodeCoords(lat, lon) {
  // 1. Primary: OpenStreetMap Nominatim
  try {
    const qs = new URLSearchParams({
      format: "jsonv2",
      lat: String(lat),
      lon: String(lon),
      zoom: "14",
      addressdetails: "1",
    });
    const res = await fetchJson(`https://nominatim.openstreetmap.org/reverse?${qs}`, {
      headers: { "User-Agent": "KBTech-KananBiotech/1.0 (info@kananbiotech.com)" },
      timeoutMs: 10000,
    });
    if (res.ok && res.data) {
      const addr = res.data.address || {};
      const area =
        addr.suburb ||
        addr.neighbourhood ||
        addr.village ||
        addr.hamlet ||
        addr.town ||
        addr.quarter ||
        "";
      const city = addr.city || addr.town || addr.municipality || addr.village || "";
      const district = String(addr.state_district || addr.county || addr.district || "")
        .replace(/ District/gi, "")
        .trim();
      const state = addr.state || "";
      const country = addr.country || "India";
      const pincode = addr.postcode || "";
      const parts = [...new Set([area, city, district, state].filter(Boolean))];
      const displayName = parts.join(", ") || res.data.display_name || "";
      return {
        area,
        city,
        district,
        state,
        country,
        pincode,
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        display_name: displayName,
        source: "gps",
      };
    }
  } catch {
    // Fallback below
  }

  // 2. Fallback: OpenWeather reverse geocoding
  try {
    const owKey = (process.env.OPENWEATHER_API_KEY || "").trim();
    if (owKey) {
      const qs = new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        limit: "1",
        appid: owKey,
      });
      const res = await fetchJson(`https://api.openweathermap.org/geo/1.0/reverse?${qs}`, {
        timeoutMs: 8000,
      });
      if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
        const top = res.data[0];
        const city = top.name || "";
        const state = top.state || "";
        const country = top.country === "IN" ? "India" : top.country || "";
        return {
          area: "",
          city,
          district: city,
          state,
          country,
          pincode: "",
          lat: Number(lat.toFixed(6)),
          lon: Number(lon.toFixed(6)),
          display_name: [city, state, country].filter(Boolean).join(", "),
          source: "gps",
        };
      }
    }
  } catch {
    // Fallback below
  }

  return {
    area: "",
    city: "",
    district: "",
    state: "",
    country: "India",
    pincode: "",
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    display_name: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
    source: "gps",
  };
}
