import { apiRequest, getApiBaseUrl } from "../Actions/api.js";

const API_URL = getApiBaseUrl();

export async function fetchWeather({ city, lat, lon } = {}) {
  const params = new URLSearchParams();
  if (lat != null && lon != null) {
    params.set("lat", String(lat));
    params.set("lon", String(lon));
  } else if (city) {
    params.set("city", city);
  }
  const qs = params.toString();
  const res = await fetch(`${API_URL}/api/dashboard/weather/${qs ? `?${qs}` : ""}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Unable to load live weather details.");
  }
  return data;
}

export async function reverseGeocode(lat, lon) {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  const res = await fetch(`${API_URL}/api/dashboard/reverse-geocode/?${params.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Unable to detect address from GPS coordinates.");
  }
  return data;
}

export async function saveUserLocation(location) {
  return apiRequest("/api/auth/location/", {
    method: "POST",
    body: location,
  });
}

export async function fetchUserProfile() {
  return apiRequest("/api/auth/profile/");
}

export async function updateUserProfile(payload) {
  return apiRequest("/api/auth/profile/", {
    method: "PUT",
    body: payload,
  });
}

export async function listActivities(dateStr) {
  const qs = dateStr ? `?date=${encodeURIComponent(dateStr)}` : "";
  const data = await apiRequest(`/api/dashboard/activities/${qs}`);
  return data.activities || [];
}

export async function createActivity(payload) {
  const data = await apiRequest("/api/dashboard/activities/", {
    method: "POST",
    body: payload,
  });
  return data.activity;
}

export async function updateActivity(activityId, updates) {
  const data = await apiRequest(`/api/dashboard/activities/${encodeURIComponent(activityId)}/`, {
    method: "PATCH",
    body: updates,
  });
  return data.activity;
}

export async function deleteActivity(activityId) {
  return apiRequest(`/api/dashboard/activities/${encodeURIComponent(activityId)}/`, {
    method: "DELETE",
  });
}

export async function askVoiceAssistant({ question, language, weather, history, image, session_id }) {
  return apiRequest("/api/voice/ask/", {
    method: "POST",
    body: {
      question: question || "",
      language,
      weather,
      history,
      ...(session_id ? { session_id } : {}),
      ...(image ? { image } : {}),
    },
  });
}

export async function fetchVoiceHistory({ language = "all", limit = 30 } = {}) {
  const params = new URLSearchParams({ language, limit: String(limit) });
  const data = await apiRequest(`/api/voice/history/?${params.toString()}`);
  return data.items || [];
}

export async function fetchVoiceSession(sessionId) {
  const data = await apiRequest(`/api/voice/sessions/${encodeURIComponent(sessionId)}/`);
  return data.session;
}

export async function deleteVoiceSession(sessionId) {
  return apiRequest(`/api/voice/sessions/${encodeURIComponent(sessionId)}/`, {
    method: "DELETE",
  });
}

export async function clearVoiceHistory() {
  return apiRequest("/api/voice/history/", { method: "DELETE" });
}

export async function synthesizeVoiceAudio({ text, language = "en", signal }) {
  const token = localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
  const res = await fetch(`${API_URL}/api/voice/tts/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ text, language }),
    signal,
  });
  if (!res.ok) {
    throw new Error("Neural voice synthesis failed.");
  }
  return res.blob();
}
