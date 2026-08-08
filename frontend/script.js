'use strict';

/* =========================================================
   Config
   ========================================================= */
const API_URL = 'https://mental-health-test-5gut.onrender.com';
const MAX_SCORE = 10; // the backend returns a score out of 10

// Field labels used in the "Live Snapshot" panel
const FIELD_LABELS = {
  age: 'Age',
  gender: 'Gender',
  country: 'Country',
  academic_level: 'Academic Level',
  most_used_platform: 'Platform',
  purpose_of_use: 'Purpose',
  avg_daily_usage_hours: 'Daily Usage (hrs)',
  daily_unlocks: 'Unlocks/day',
  study_hours: 'Study (hrs)',
  physical_activity_hours: 'Activity (hrs)',
  sleep_hours_per_night: 'Sleep (hrs)',
  stress_level: 'Stress Level',
};

/* =========================================================
   Element references
   ========================================================= */
const form = document.getElementById('predictForm');
const predictBtn = document.getElementById('predictBtn');
const btnLabel = predictBtn.querySelector('.btn-label');
const btnSpinner = predictBtn.querySelector('.btn-spinner');
const resetBtn = document.getElementById('resetBtn');
const errorBox = document.getElementById('errorBox');
const snapshotList = document.getElementById('snapshotList');
const resultCard = document.getElementById('resultCard');
const gaugeArc = document.getElementById('gaugeArc');
const gaugeNeedle = document.getElementById('gaugeNeedle');
const gaugeValue = document.getElementById('gaugeValue');
const gaugeLabel = document.getElementById('gaugeLabel');

const countrySelect = document.getElementById('country');
const countryOtherInput = document.getElementById('countryOther');

const GAUGE_ARC_LENGTH = 314; // approx pi * r (r = 100)

/* =========================================================
   Country "Other" toggle
   ========================================================= */
countrySelect.addEventListener('change', () => {
  const useCustom = countrySelect.value === '__custom__';
  countryOtherInput.hidden = !useCustom;
  countryOtherInput.required = useCustom;
  if (!useCustom) countryOtherInput.value = '';
  updateSnapshot();
});

/* =========================================================
   Live snapshot updates
   ========================================================= */
form.addEventListener('input', updateSnapshot);
form.addEventListener('change', updateSnapshot);

function updateSnapshot() {
  const raw = getRawFormValues();
  const entries = Object.entries(raw).filter(([key, val]) => {
    if (key === 'country' && val === '__custom__') return false;
    return val !== '' && val !== null && val !== undefined;
  });

  if (entries.length === 0) {
    snapshotList.innerHTML = '<li class="snapshot-empty">Fill in the form to see your entries here.</li>';
    return;
  }

  snapshotList.innerHTML = entries
    .map(([key, val]) => {
      const label = FIELD_LABELS[key] || key;
      const displayVal = key === 'country' && countrySelect.value === '__custom__'
        ? (countryOtherInput.value || '&hellip;')
        : escapeHtml(String(val));
      return `<li><span class="snap-key">${label}</span><span class="snap-val">${displayVal}</span></li>`;
    })
    .join('');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* =========================================================
   getFormData — collects raw values (no validation)
   ========================================================= */
function getRawFormValues() {
  const stressInput = form.querySelector('input[name="stress_level"]:checked');
  const countryVal = countrySelect.value === '__custom__'
    ? countryOtherInput.value.trim()
    : countrySelect.value;

  return {
    age: document.getElementById('age').value,
    gender: document.getElementById('gender').value,
    country: countryVal,
    academic_level: document.getElementById('academic_level').value,
    most_used_platform: document.getElementById('most_used_platform').value,
    purpose_of_use: document.getElementById('purpose_of_use').value,
    avg_daily_usage_hours: document.getElementById('avg_daily_usage_hours').value,
    daily_unlocks: document.getElementById('daily_unlocks').value,
    study_hours: document.getElementById('study_hours').value,
    physical_activity_hours: document.getElementById('physical_activity_hours').value,
    sleep_hours_per_night: document.getElementById('sleep_hours_per_night').value,
    stress_level: stressInput ? stressInput.value : '',
  };
}

/* =========================================================
   getFormData — builds the typed payload for the API
   ========================================================= */
function getFormData() {
  const raw = getRawFormValues();
  return {
    age: Number(raw.age),
    gender: raw.gender,
    country: raw.country,
    academic_level: raw.academic_level,
    most_used_platform: raw.most_used_platform,
    purpose_of_use: raw.purpose_of_use,
    avg_daily_usage_hours: Number(raw.avg_daily_usage_hours),
    daily_unlocks: Number(raw.daily_unlocks),
    study_hours: Number(raw.study_hours),
    physical_activity_hours: Number(raw.physical_activity_hours),
    sleep_hours_per_night: Number(raw.sleep_hours_per_night),
    stress_level: raw.stress_level,
  };
}

/* =========================================================
   validateForm — returns { valid, errors } where errors is
   a map of fieldId -> message
   ========================================================= */
function validateForm() {
  const raw = getRawFormValues();
  const errors = {};

  const requireText = (key, label) => {
    if (!raw[key] || String(raw[key]).trim() === '') {
      errors[key] = `${label} is required.`;
    }
  };

  requireText('gender', 'Gender');
  requireText('country', 'Country');
  requireText('academic_level', 'Academic level');
  requireText('most_used_platform', 'Platform');
  requireText('purpose_of_use', 'Purpose of use');
  requireText('stress_level', 'Stress level');

  // Age
  if (raw.age === '') {
    errors.age = 'Age is required.';
  } else {
    const age = Number(raw.age);
    if (!Number.isFinite(age)) errors.age = 'Enter a valid number.';
    else if (age < 10 || age > 100) errors.age = 'Age must be between 10 and 100.';
  }

  // Hour / count fields, each validated with its own range
  const numericRanges = {
    avg_daily_usage_hours: { min: 0, max: 24, label: 'Average daily usage' },
    study_hours: { min: 0, max: 24, label: 'Study hours' },
    physical_activity_hours: { min: 0, max: 24, label: 'Physical activity hours' },
    sleep_hours_per_night: { min: 0, max: 24, label: 'Sleep hours' },
  };

  for (const [key, cfg] of Object.entries(numericRanges)) {
    const val = raw[key];
    if (val === '') {
      errors[key] = `${cfg.label} is required.`;
      continue;
    }
    const num = Number(val);
    if (!Number.isFinite(num)) errors[key] = 'Enter a valid number.';
    else if (num < cfg.min || num > cfg.max) errors[key] = `Must be between ${cfg.min} and ${cfg.max}.`;
  }

  // Daily unlocks (integer, >= 0, no upper bound)
  if (raw.daily_unlocks === '') {
    errors.daily_unlocks = 'Daily unlocks is required.';
  } else {
    const unlocks = Number(raw.daily_unlocks);
    if (!Number.isFinite(unlocks)) errors.daily_unlocks = 'Enter a valid number.';
    else if (unlocks < 0) errors.daily_unlocks = 'Must be 0 or more.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/* =========================================================
   Field-level error rendering
   ========================================================= */
function clearFieldErrors() {
  document.querySelectorAll('.field-error').forEach((el) => (el.textContent = ''));
  document.querySelectorAll('.field.has-error').forEach((el) => el.classList.remove('has-error'));
}

function renderFieldErrors(errors) {
  clearFieldErrors();
  for (const [key, message] of Object.entries(errors)) {
    const errEl = document.getElementById(`err-${key}`);
    if (errEl) errEl.textContent = message;

    if (key === 'stress_level') {
      const group = document.getElementById('stress_level_group');
      if (group) group.closest('.field')?.classList.add('has-error');
      continue;
    }

    const inputEl = document.getElementById(key);
    if (inputEl) inputEl.closest('.field')?.classList.add('has-error');
  }
}

/* =========================================================
   Error banner
   ========================================================= */
function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function hideError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

/* =========================================================
   Loading state
   ========================================================= */
function setLoading(isLoading) {
  predictBtn.disabled = isLoading;
  btnSpinner.hidden = !isLoading;
  btnLabel.textContent = isLoading ? 'Predicting…' : 'Predict Mental Health Score';
}

/* =========================================================
   Gauge rendering
   ========================================================= */
function bandForScore(score) {
  // Thresholds scale proportionally to MAX_SCORE (40% / 70% cut points)
  if (score < MAX_SCORE * 0.4) return { color: 'var(--brick)', label: 'Needs Attention' };
  if (score < MAX_SCORE * 0.7) return { color: 'var(--amber)', label: 'Fair' };
  return { color: 'var(--sage)', label: 'Good' };
}

function renderGauge(score) {
  const clamped = Math.max(0, Math.min(MAX_SCORE, score));
  const fraction = clamped / MAX_SCORE; // 0..1
  const band = bandForScore(clamped);

  const offset = GAUGE_ARC_LENGTH - fraction * GAUGE_ARC_LENGTH;
  gaugeArc.style.stroke = band.color;
  // Force reflow so the transition plays from the previous state each time
  gaugeArc.style.strokeDashoffset = GAUGE_ARC_LENGTH;
  requestAnimationFrame(() => {
    gaugeArc.style.strokeDashoffset = String(offset);
  });

  const angle = fraction * 180 - 90; // -90deg (left) .. +90deg (right)
  gaugeNeedle.style.transform = `rotate(${angle}deg)`;

  // Show one decimal place if the backend returns fractional scores, otherwise a clean integer
  gaugeValue.textContent = Number.isInteger(clamped) ? clamped : clamped.toFixed(1);
  gaugeLabel.textContent = band.label;
  gaugeLabel.style.color = band.color;
}

/* =========================================================
   displayResult
   ========================================================= */
function displayResult(score) {
  resultCard.hidden = false;
  renderGauge(score);
  resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* =========================================================
   predictMentalHealth — the main submit handler
   ========================================================= */
async function predictMentalHealth(event) {
  event.preventDefault();
  hideError();
  clearFieldErrors();
  resultCard.hidden = true;

  const { valid, errors } = validateForm();
  if (!valid) {
    renderFieldErrors(errors);
    showError('Please fix the highlighted fields before submitting.');
    return;
  }

  const payload = getFormData();
  setLoading(true);

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      await handleHttpError(response);
      return;
    }

    const data = await response.json();

    if (typeof data.predected_mental_health_score !== 'number') {
      showError('The server returned an unexpected response. Please try again.');
      return;
    }

    displayResult(data.predected_mental_health_score);
  } catch (err) {
    showError(
      'Unable to connect to the prediction server. Please make sure FastAPI is running at http://127.0.0.1:8000'
    );
  } finally {
    setLoading(false);
  }
}

async function handleHttpError(response) {
  let detailMessage = '';
  try {
    const body = await response.json();
    if (typeof body.detail === 'string') {
      detailMessage = body.detail;
    } else if (Array.isArray(body.detail)) {
      detailMessage = body.detail.map((d) => d.msg).filter(Boolean).join(' ');
    }
  } catch (_) {
    // Response wasn't JSON — ignore, we'll use a generic message.
  }

  switch (response.status) {
    case 400:
      showError(detailMessage || 'The server rejected the request. Please check your inputs and try again.');
      break;
    case 422:
      showError(detailMessage || 'Some fields are invalid. Please review the form and try again.');
      break;
    case 500:
      showError('The prediction server ran into an internal error. Please try again shortly.');
      break;
    default:
      showError(`Something went wrong (HTTP ${response.status}). Please try again.`);
  }
}

/* =========================================================
   resetForm
   ========================================================= */
function resetForm() {
  form.reset();
  countryOtherInput.hidden = true;
  countryOtherInput.required = false;
  countryOtherInput.value = '';
  clearFieldErrors();
  hideError();
  resultCard.hidden = true;
  updateSnapshot();
}

/* =========================================================
   Wire up events
   ========================================================= */
form.addEventListener('submit', predictMentalHealth);
resetBtn.addEventListener('click', resetForm);

// Initial snapshot render
updateSnapshot();
