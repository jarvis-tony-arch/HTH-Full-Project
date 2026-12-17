// Development build (`npm start`): a backend running on this laptop
// (`uvicorn main:app --reload` in backend/). Use `npm run start:live` to
// develop against the live Render backend instead.
export const environment = {
  production: false,
  apiBaseUrl: 'http://127.0.0.1:8000',
};
