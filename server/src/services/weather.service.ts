import { getDb } from '../db/database.js';
import { WeatherScenario } from '../types/index.js';

export interface ActiveWeather {
  id: string;
  scenario: WeatherScenario;
  temperatureC: number;
  rainfallMmHr: number;
  humidityPct: number;
  windKmh: number;
  conditionText: string;
  alertLevel: string;
  isLive: boolean;
  recordedAt: string;
}

export function getActiveWeather(): ActiveWeather {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM weather_records WHERE is_active = 1 LIMIT 1')
    .get() as Record<string, unknown> | undefined;

  if (!row) {
    return {
      id: 'wx-default',
      scenario: 'NORMAL',
      temperatureC: 26,
      rainfallMmHr: 0,
      humidityPct: 60,
      windKmh: 10,
      conditionText: 'Default simulated clear weather',
      alertLevel: 'LOW',
      isLive: false,
      recordedAt: new Date().toISOString(),
    };
  }

  return {
    id: String(row.id),
    scenario: String(row.scenario) as WeatherScenario,
    temperatureC: Number(row.temperature_c),
    rainfallMmHr: Number(row.rainfall_mm_hr),
    humidityPct: Number(row.humidity_pct),
    windKmh: Number(row.wind_kmh),
    conditionText: String(row.condition_text),
    alertLevel: String(row.alert_level),
    isLive: Number(row.is_live) === 1,
    recordedAt: String(row.recorded_at),
  };
}

export function listWeatherScenarios(): (ActiveWeather & { isActive: boolean })[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM weather_records ORDER BY rainfall_mm_hr ASC').all() as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    scenario: String(row.scenario) as WeatherScenario,
    temperatureC: Number(row.temperature_c),
    rainfallMmHr: Number(row.rainfall_mm_hr),
    humidityPct: Number(row.humidity_pct),
    windKmh: Number(row.wind_kmh),
    conditionText: String(row.condition_text),
    alertLevel: String(row.alert_level),
    isLive: Number(row.is_live) === 1,
    isActive: Number(row.is_active) === 1,
    recordedAt: String(row.recorded_at),
  }));
}

export function setWeatherScenario(scenario: WeatherScenario): ActiveWeather {
  const db = getDb();
  const target = db
    .prepare('SELECT id FROM weather_records WHERE scenario = ? LIMIT 1')
    .get(scenario) as { id: string } | undefined;

  if (!target) {
    return getActiveWeather();
  }

  db.prepare('UPDATE weather_records SET is_active = 0').run();
  db.prepare('UPDATE weather_records SET is_active = 1, recorded_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    target.id
  );
  return getActiveWeather();
}

/**
 * Fetches live current weather from Open-Meteo (free, no key needed) for Bengaluru demo city.
 * Falls back cleanly to active simulated scenario if offline or timeout occurs.
 */
export async function syncLiveWeather(): Promise<{ weather: ActiveWeather; synced: boolean; message: string }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const url =
      'https://api.open-meteo.com/v1/forecast?latitude=12.9716&longitude=77.5946&current=temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m';
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      current?: {
        temperature_2m: number;
        relative_humidity_2m: number;
        precipitation: number;
        rain: number;
        wind_speed_10m: number;
      };
    };
    const cur = data.current;
    if (!cur) throw new Error('Missing current weather payload');

    const rain = Number((cur.rain ?? cur.precipitation ?? 0).toFixed(1));
    const alertLevel = rain >= 30 ? 'CRITICAL' : rain >= 10 ? 'HIGH' : rain >= 1 ? 'MEDIUM' : 'LOW';
    const scenario: WeatherScenario = rain >= 30 ? 'MONSOON_ALERT' : rain >= 10 ? 'HEAVY_RAIN' : 'NORMAL';
    const condText =
      rain >= 10
        ? `Live Open-Meteo: Active heavy rainfall (${rain} mm/hr)`
        : rain > 0
        ? `Live Open-Meteo: Light rain (${rain} mm/hr)`
        : 'Live Open-Meteo: Clear/dry Bengaluru conditions';

    const db = getDb();
    db.prepare('UPDATE weather_records SET is_active = 0').run();
    db.prepare(`
      INSERT OR REPLACE INTO weather_records (id, scenario, temperature_c, rainfall_mm_hr, humidity_pct, wind_kmh, condition_text, alert_level, is_live, is_active, recorded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
    `).run(
      'wx-live-openmeteo',
      scenario,
      cur.temperature_2m,
      rain,
      Math.round(cur.relative_humidity_2m),
      Math.round(cur.wind_speed_10m),
      condText,
      alertLevel,
      new Date().toISOString()
    );

    return { weather: getActiveWeather(), synced: true, message: 'Live Open-Meteo telemetry synced successfully.' };
  } catch (err) {
    return {
      weather: getActiveWeather(),
      synced: false,
      message: `Live weather API unavailable (${err instanceof Error ? err.message : 'offline'}). Using labeled demo scenario.`,
    };
  }
}
