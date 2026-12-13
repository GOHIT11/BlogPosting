export const API_BASE_URL = "/api";

export async function apiRequest(path, { auth, json, headers, ...options } = {}) {
    const requestHeaders = new Headers(headers);
    if (json !== undefined) requestHeaders.set("Content-Type", "application/json");
    if (auth) {
        const token = localStorage.getItem("token");
        if (token) requestHeaders.set("Authorization", `Bearer ${token}`);
    }
    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: requestHeaders,
        body: json === undefined ? undefined : JSON.stringify(json),
    });
    const data = await response.json();
    if (!response.ok) {
        throw Object.assign(new Error(data.error || "Request failed."), { status: response.status });
    }
    return data;
}
