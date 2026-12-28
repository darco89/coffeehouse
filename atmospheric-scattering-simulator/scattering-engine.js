export const VISIBLE_WAVELENGTHS = [
  { nm: 380, label: "Violet" }, { nm: 400, label: "Blue" }, { nm: 450, label: "Blue" },
  { nm: 500, label: "Green" }, { nm: 550, label: "Yellow" }, { nm: 600, label: "Orange" },
  { nm: 700, label: "Red" }, { nm: 750, label: "Deep Red" }
];

export const VISION_SENSITIVITY = {
  Violet: 0.15, Blue: 0.85, Green: 1.00, Yellow: 0.70,
  Orange: 0.45, Red: 0.10, "Deep Red": 0.05
};

export const SUNLIGHT_OUTPUT = {
  Violet: 0.05, Blue: 0.25, Green: 0.30, Yellow: 0.20,
  Orange: 0.15, Red: 0.12, "Deep Red": 0.08
};

export class ScatteringModel {
  constructor(opts = {}) {
    this.rayleighStrength = opts.rayleighStrength ?? 1.0;
    this.particleRadiusUm = opts.particleRadiusUm ?? 0.0;
    this.pathLengthKm = opts.pathLengthKm ?? 1.0;
    this.windSpeedMs = opts.windSpeedMs ?? 6.0;
    this.windGustiness = opts.windGustiness ?? 0.25;
  }
}

export const TUTORIAL_STEPS = [
  {
    id: "rayleigh-baseline",
    title: "1. Pure Rayleigh Sky (Tiny Molecules)",
    goal: "Keep Particle radius at 0.0 µm and Path length <= 1.6 km (don't run sunset here).",
    explanation:
      "Gas molecules (N₂, O₂) are far smaller than visible wavelengths. Scattering scales as 1/λ⁴, so blue light scatters strongly overhead.",
    lookFor: "Deep-blue zenith; compact sun glow; tiny dots drifting smoothly with the wind.",
    preset: { particleRadiusUm: 0, pathLengthKm: 1.0, windSpeedMs: 6.0, sunProgress: 0, animateSunset: false },
    validate(model) {
      const mieMix = mieWeight(model.particleRadiusUm);
      if (mieMix > 0.05) {
        return { ok: false, message: "Set Particle radius to 0.0 µm for pure Rayleigh." };
      }
      if (model.pathLengthKm > 1.6) {
        return {
          ok: false,
          message: `Path length is ${model.pathLengthKm.toFixed(1)} km (sunset/long-path). Reset to <= 1.6 km or jump to Step 3/4.`
        };
      }
      return { ok: true, message: "Validated: Rayleigh blue baseline with short optical path." };
    }
  },
  {
    id: "mie-brightness",
    title: "2. Particle Radius & Why It Gets Brighter (Mie)",
    goal: "Drag Particle radius to >= 10 µm and check how broadband haze brightens the sky.",
    explanation:
      "Larger droplets/aerosols scatter across all visible wavelengths toward [232, 238, 245], widening the sun glow and increasing overall brightness.",
    lookFor: "Sky brightens into off-white/haze; larger particles catch wind gusts.",
    preset: { particleRadiusUm: 15, pathLengthKm: 1.0, windSpeedMs: 10.0, sunProgress: 0, animateSunset: false },
    validate(model) {
      const mieMix = mieWeight(model.particleRadiusUm);
      if (mieMix < 0.65) {
        return { ok: false, message: "Drag Particle radius to at least 10 µm to enter Mie dominance." };
      }
      return {
        ok: true,
        message: `Validated: Mie mix is ${(mieMix * 100).toFixed(0)}%, brightening the sky.`
      };
    }
  },
  {
    id: "path-length-warming",
    title: "3. Path Length & Attenuation (Warm Shift)",
    goal: "Keep Particle radius <= 3 µm and push Path length to >= 3.2 km.",
    explanation:
      "Longer optical paths attenuate short blue wavelengths exponentially, letting orange/red survive to the viewer.",
    lookFor: "Sky warms relative to Step 1; sun glow shifts toward amber/red.",
    preset: { particleRadiusUm: 0, pathLengthKm: 4.0, windSpeedMs: 8.0, sunProgress: 0.65, animateSunset: false },
    validate(model) {
      if (model.particleRadiusUm > 3) {
        return { ok: false, message: "Lower Particle radius (<= 3 µm) so Mie haze doesn't mask warming." };
      }
      if (model.pathLengthKm < 3.2) {
        return { ok: false, message: "Increase Path length to >= 3.2 km to see strong blue attenuation." };
      }
      return { ok: true, message: "Validated: long path attenuates blue and warms the sky." };
    }
  },
  {
    id: "sunset-animation",
    title: "4. Sunset Progression (Combined State)",
    goal: "Run the sunset animation so path length climbs from 1.0 km to 4.0 km as the sun sinks.",
    explanation:
      "Sunset combines increasing optical path length with a lower solar elevation while wind carries aerosols across the frame.",
    lookFor: "Path length rises toward 4.0 km; sun drops toward the horizon; wind moves particles.",
    preset: { particleRadiusUm: 2, pathLengthKm: 1.0, windSpeedMs: 12.0, sunProgress: 0, animateSunset: true },
    validate(model, sunProgress) {
      if (model.pathLengthKm < 2.8 || sunProgress < 0.55) {
        return { ok: false, message: "Run the sunset animation past halfway (or click Apply Step Preset)." };
      }
      return { ok: true, message: "Validated: sunset progression reached warm horizon geometry." };
    }
  }
];

export function rayleighIntensity(wavelengthNm) {
  return (450.0 / wavelengthNm) ** 4;
}

export function mieWeight(particleRadiusUm) {
  if (particleRadiusUm <= 0) return 0;
  return Math.min(1, Math.pow(particleRadiusUm / 10.0, 0.55));
}

export function generateParticles(model, width, horizonY, count = 120) {
  const mieMix = mieWeight(model.particleRadiusUm);
  const baseRadius = model.particleRadiusUm === 0
    ? 0.8
    : Math.min(18, 0.8 + model.particleRadiusUm * 0.28);

  return Array.from({ length: count }, (_, i) => {
    const nm = VISIBLE_WAVELENGTHS[i % VISIBLE_WAVELENGTHS.length].nm;
    const intensity = rayleighIntensity(nm);
    const dragFactor = 0.65 + mieMix * 0.65;
    return {
      x: Math.random() * width,
      y: Math.random() * horizonY * 0.9,
      phase: Math.random() * Math.PI * 2,
      dragFactor,
      radius: baseRadius * (0.6 + Math.min(1.5, intensity * 0.4)),
      alpha: Math.min(0.85, 0.22 + mieMix * 0.35 + Math.min(0.25, intensity * 0.1))
    };
  });
}

export function stepParticles(particles, dtSec, width, horizonY, model, elapsedSec = 0) {
  const clampedDt = Math.max(0, Math.min(0.1, dtSec));
  const mieMix = mieWeight(model.particleRadiusUm);
  // Map wind (m/s) to coherent horizontal px/s + subtle vertical eddy motion
  const windVx = model.windSpeedMs * 14.0;
  const eddyAmp = (4.0 + mieMix * 18.0) * model.windGustiness;

  for (const p of particles) {
    const gust = 1 + Math.sin(elapsedSec * 1.4 + p.phase) * model.windGustiness * 0.45;
    p.x = (p.x + windVx * p.dragFactor * gust * clampedDt + width) % width;
    const vy = Math.cos(elapsedSec * 1.9 + p.phase) * eddyAmp;
    p.y = Math.max(4, Math.min(horizonY * 0.92, p.y + vy * clampedDt));
  }
}

export function computeSkyState(model, sunProgress = 0) {
  const clampedSun = Math.max(0, Math.min(1, sunProgress));
  const pathLength = model.pathLengthKm;
  const mieMix = mieWeight(model.particleRadiusUm);

  let r = 0, g = 0, b = 0;
  for (const w of VISIBLE_WAVELENGTHS) {
    const rayleighFactor = rayleighIntensity(w.nm) * model.rayleighStrength;
    const pathAttenuation = Math.exp(-(pathLength - 1.0) * rayleighFactor * 0.22);
    const scatFactor = rayleighFactor * pathLength * pathAttenuation;
    const perceived = (SUNLIGHT_OUTPUT[w.label] * scatFactor * VISION_SENSITIVITY[w.label]) / 12.0;

    let cr, cg, cb;
    if (w.nm < 450)      { cr = 0.08 * perceived; cg = 0.22 * perceived; cb = perceived * 1.15; }
    else if (w.nm < 500) { cr = 0.06 * perceived; cg = 0.24 * perceived; cb = perceived * 1.05; }
    else if (w.nm < 550) { cr = 0.14 * perceived; cg = perceived * 0.72; cb = 0.18 * perceived; }
    else if (w.nm < 600) { cr = perceived * 0.95; cg = perceived * 0.65; cb = 0.10 * perceived; }
    else                 { cr = perceived * 1.15; cg = perceived * 0.22; cb = 0.05 * perceived; }

    r += cr; g += cg; b += cb;
  }

  const maxChannel = Math.max(r, g, b, 1e-6);
  const brightness = Math.min(1, maxChannel / 1.4);
  const rayleighRgb = [
    Math.round((r / maxChannel) * 255 * brightness),
    Math.round((g / maxChannel) * 255 * brightness),
    Math.round((b / maxChannel) * 255 * brightness)
  ];

  const mieRgb = [232, 238, 245];
  const skyRgb = rayleighRgb.map((ch, i) =>
    Math.max(0, Math.min(255, Math.round(ch * (1 - mieMix) + mieRgb[i] * mieMix)))
  );

  const horizonRgb = [
    Math.round(skyRgb[0] * 0.55 + 235 * 0.45),
    Math.round(skyRgb[1] * 0.55 + 225 * 0.45),
    Math.round(skyRgb[2] * 0.55 + 235 * 0.45)
  ];

  const sunGreen = Math.max(90, Math.round(210 - (pathLength - 1.0) * 25));

  return {
    skyRgb,
    horizonRgb,
    mieMix,
    sunYRatio: 0.25 + clampedSun * 0.45,
    sunGlowRadius: 80 + mieMix * 90,
    sunGlowMidColor: `rgba(255,${sunGreen},140,0.55)`
  };
}

export function stepSunsetModel(baseModel, progress) {
  const t = Math.max(0, Math.min(1, progress));
  const pathLengthKm = 1.0 + t * 3.0;
  const model = new ScatteringModel({
    rayleighStrength: baseModel.rayleighStrength,
    particleRadiusUm: baseModel.particleRadiusUm,
    pathLengthKm,
    windSpeedMs: baseModel.windSpeedMs,
    windGustiness: baseModel.windGustiness
  });
  return {
    model,
    pathLengthKm,
    sunProgress: t,
    state: computeSkyState(model, t)
  };
}

export function evaluateTutorialStep(stepIndex, model, sunProgress = 0) {
  const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  return step.validate(model, sunProgress);
}
