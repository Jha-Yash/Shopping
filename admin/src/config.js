// Backend API address. Set VITE_API_URL on your host (e.g. Vercel) to the deployed backend URL.
export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/$/, "");
