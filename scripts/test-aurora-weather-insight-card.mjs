import assert from "node:assert/strict";
import { normalizeAuroraVisualResponse, validateAuroraVisualBlock } from "../src/core/aurora-visual-response-engine.js";

const payload = {
  type: "weather",
  title: "AURORA Weather Insight",
  location: "Lagos, Lagos State, Nigeria",
  condition: "Partly cloudy",
  temperature: 29,
  feelsLike: 32,
  humidity: 74,
  windSpeed: 13,
  precipitation: 0,
  temperatureUnit: "°C",
  windUnit: "km/h",
  updatedAt: "2026-12-14T10:00",
  forecast: [
    { date: "2026-12-14", description: "Partly cloudy", high: 31, low: 25, rainChance: 20 },
    { date: "2026-12-15", description: "Light rain", high: 30, low: 24, rainChance: 60 },
    { date: "2026-12-16", description: "Cloudy", high: 29, low: 24, rainChance: 35 }
  ]
};
const valid = validateAuroraVisualBlock(payload);
assert.equal(valid.ok, true, "verified weather payload should validate");
assert.equal(valid.value.type, "weather");
assert.equal(valid.value.forecast.length, 3);
assert.equal(valid.value.temperature, 29);
assert.equal(validateAuroraVisualBlock({ ...payload, temperature: null }).ok, false, "missing current temperature must not render a fake reading");
const normalized = normalizeAuroraVisualResponse({ text: "Current conditions are available.", ui: [payload] });
assert.equal(normalized.blocks.length, 1);
assert.equal(normalized.blocks[0].location, payload.location);
assert.equal(normalized.blocks[0].forecast[1].rainChance, 60);
console.log("AURORA weather insight card contracts passed.");
