// Backend API address. Set REACT_APP_API_URL on your host (e.g. Vercel) to the deployed backend URL.
export const API_URL = (process.env.REACT_APP_API_URL || "http://localhost:4000").replace(/\/$/, "");
