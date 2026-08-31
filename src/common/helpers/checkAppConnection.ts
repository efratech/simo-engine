import axios from 'axios';

const APP_HOST = process.env.APP_HOST;

export async function checkAppConnection(): Promise<void> {
  if (!APP_HOST) {
    throw new Error('APP_HOST environment variable is not set');
  }

  try {
    const response = await axios.get(APP_HOST, { timeout: 5000 });

    if (response.status !== 200) {
      throw new Error(`${APP_HOST} returned status ${response.status}`);
    }
  } catch (error: any) {
    throw error;
  }
}
