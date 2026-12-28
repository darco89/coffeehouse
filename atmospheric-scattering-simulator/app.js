import {
  ScatteringModel,
  TUTORIAL_STEPS,
  computeSkyState,
  evaluateTutorialStep,
  generateParticles,
  stepParticles,
  stepSunsetModel
} from "./scattering-engine.js";

const canvas = document.getElementById("skyCanvas");
const ctx = canvas.getContext("2d");
const radiusInput = document.getElementById("particleRadius");
const pathInput = document.getElementById("pathLength");
const windInput = document.getElementById("windSpeed");
const radiusVal = document.getElementById("particleRadiusVal");
const pathVal = document.getElementById("pathLengthVal");
const windVal = document.getElementById("windSpeedVal");

const stepIndicator = document.getElementById("stepIndicator");
const stepTitle = document.getElementById("stepTitle");
const stepGoal = document.getElementById("stepGoal");
const stepExplanation = document.getElementById("stepExplanation");
const stepLookFor = document.getElementById("stepLookFor");
const validationStatus = document.getElementById("validationStatus");

const btnPrev = document.getElementById("btnPrev");
const btnNext = document.getElementById("btnNext");
const btnApply = document.getElementById("btnApply");
const btnValidate = document.getElementById("btnValidate");
const btnSunset = document.getElementById("btnSunset");

const horizonY = canvas.height * 0.75;
let stepIndex = 0;
let sunProgress = 0;
let sunsetFrameId = null;
let windFrameId = null;
let lastWindNow = performance.now();
let startTime = performance.now();
let particles = [];

function syncReadouts(radiusUm, pathKm, windMs) {
  radiusVal.textContent = `${radiusUm.toFixed(1)} µm`;
  pathVal.textContent = `${pathKm.toFixed(1)} km`;
  windVal.textContent = `${windMs.toFixed(1)} m/s`;
}

function currentModel() {
  const r = parseFloat(radiusInput.value);
  const p = parseFloat(pathInput.value);
  const w = parseFloat(windInput.value);
  syncReadouts(r, p, w);
  return new ScatteringModel({ particleRadiusUm: r, pathLengthKm: p, windSpeedMs: w });
}

function rebuildParticles(model) {
  particles = generateParticles(model, canvas.width, horizonY, 120);
}

function paint(state) {
  const W = canvas.width;
  const H = canvas.height;
  const [sr, sg, sb] = state.skyRgb;
  const [hr, hg, hb] = state.horizonRgb;

  ctx.clearRect(0, 0, W, H);

  const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
  grad.addColorStop(0, `rgb(${sr},${sg},${sb})`);
  grad.addColorStop(0.82, `rgb(${hr},${hg},${hb})`);
  grad.addColorStop(1, "rgb(250,245,240)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, horizonY + 2);

  ctx.fillStyle = "#0b1a2b";
  ctx.fillRect(0, horizonY, W, H - horizonY);

  const sunX = W * 0.7;
  const sunY = H * state.sunYRatio;
  const sgGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, state.sunGlowRadius);
  sgGrad.addColorStop(0, "rgba(255,245,220,0.95)");
  sgGrad.addColorStop(0.35, state.sunGlowMidColor);
  sgGrad.addColorStop(1, "rgba(255,180,120,0)");
  ctx.fillStyle = sgGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, state.sunGlowRadius, 0, Math.PI * 2);
  ctx.fill();

  for (const p of particles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(180,220,255,${p.alpha})`;
    ctx.fill();
  }
}

function renderStepCard() {
  const step = TUTORIAL_STEPS[stepIndex];
  stepIndicator.textContent = `Step ${stepIndex + 1} of ${TUTORIAL_STEPS.length}`;
  stepTitle.textContent = step.title;
  stepGoal.textContent = step.goal;
  stepExplanation.textContent = step.explanation;
  stepLookFor.textContent = step.lookFor;
  btnPrev.disabled = stepIndex === 0;
  btnNext.disabled = stepIndex === TUTORIAL_STEPS.length - 1;
  btnSunset.disabled = false;
}

function setValidationMessage(result) {
  validationStatus.textContent = result.message;
  validationStatus.dataset.state = result.ok ? "pass" : "warn";
}

function startWindLoop() {
  cancelAnimationFrame(windFrameId);
  lastWindNow = performance.now();

  function tick(now) {
    const dtSec = (now - lastWindNow) / 1000;
    const elapsedSec = (now - startTime) / 1000;
    lastWindNow = now;
    const model = currentModel();
    stepParticles(particles, dtSec, canvas.width, horizonY, model, elapsedSec);
    paint(computeSkyState(model, sunProgress));
    windFrameId = requestAnimationFrame(tick);
  }
  windFrameId = requestAnimationFrame(tick);
}

function startSunsetAnimation() {
  cancelAnimationFrame(sunsetFrameId);
  const r = parseFloat(radiusInput.value);
  const w = parseFloat(windInput.value);
  const baseModel = new ScatteringModel({ particleRadiusUm: r, pathLengthKm: 1.0, windSpeedMs: w });
  const start = performance.now();
  const durationMs = 5000;

  function tick(now) {
    const t = Math.min(1, (now - start) / durationMs); // 0 = sunrise, 0.5 = noon, 1 = sunset
    const elevation = Math.sin(t * Math.PI);            // 0 at horizons, 1 at peak
    const pathLengthKm = 1.0 + (1.0 - elevation) * 3.0; // 4.0 km at horizons, 1.0 km at noon

    sunProgress = 1.0 - elevation;
    pathInput.value = pathLengthKm.toFixed(1);
    syncReadouts(r, pathLengthKm, w);

    const model = new ScatteringModel({
      rayleighStrength: baseModel.rayleighStrength,
      particleRadiusUm: r,
      pathLengthKm,
      windSpeedMs: w
    });

    if (t < 1) {
      sunsetFrameId = requestAnimationFrame(tick);
    } else {
      setValidationMessage(evaluateTutorialStep(stepIndex, model, sunProgress));
    }
  }
  sunsetFrameId = requestAnimationFrame(tick);
}

function applyCurrentPreset() {
  cancelAnimationFrame(sunsetFrameId);
  const preset = TUTORIAL_STEPS[stepIndex].preset;
  radiusInput.value = String(preset.particleRadiusUm);
  pathInput.value = String(preset.pathLengthKm);
  windInput.value = String(preset.windSpeedMs);
  sunProgress = preset.sunProgress;
  const model = currentModel();
  rebuildParticles(model);
  paint(computeSkyState(model, sunProgress));

  if (preset.animateSunset) {
    startSunsetAnimation();
  } else {
    setValidationMessage(evaluateTutorialStep(stepIndex, model, sunProgress));
  }
}

btnPrev.addEventListener("click", () => {
  stepIndex = Math.max(0, stepIndex - 1);
  renderStepCard();
  applyCurrentPreset();
});

btnNext.addEventListener("click", () => {
  stepIndex = Math.min(TUTORIAL_STEPS.length - 1, stepIndex + 1);
  renderStepCard();
  applyCurrentPreset();
});

btnApply.addEventListener("click", applyCurrentPreset);
btnSunset.addEventListener("click", startSunsetAnimation);

btnValidate.addEventListener("click", () => {
  const model = currentModel();
  setValidationMessage(evaluateTutorialStep(stepIndex, model, sunProgress));
});

radiusInput.addEventListener("input", () => {
  const model = currentModel();
  rebuildParticles(model);
  paint(computeSkyState(model, sunProgress));
});

pathInput.addEventListener("input", () => {
  const model = currentModel();
  paint(computeSkyState(model, sunProgress));
});

windInput.addEventListener("input", () => {
  currentModel();
});

renderStepCard();
applyCurrentPreset();
startWindLoop();
