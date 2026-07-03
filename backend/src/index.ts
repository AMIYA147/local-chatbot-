import dotenv from 'dotenv';
import app from './app.js';

dotenv.config();

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log('====================================================');
  console.log(` 2nd Teacher Local AI Companion Backend started `);
  console.log(` Server is running on port: ${PORT} `);
  console.log(` Endpoint: http://localhost:${PORT}/api/chat `);
  console.log('====================================================');
});
