// Local API server (npm run server). On Vercel the same app runs as api/index.mjs.
import app from './app.mjs';

const PORT = Number(process.env.PORT) || 3001;

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`);
});
