function readPositiveInteger(name, defaultValue) {
  const rawValue = process.env[name];
  if (rawValue == null || rawValue === '') return defaultValue;

  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

const maxIntegrityViolations = readPositiveInteger('MAX_INTEGRITY_VIOLATIONS', 3);
const interviewTimeLimitSeconds = readPositiveInteger('INTERVIEW_TIME_LIMIT_MINUTES', 30) * 60;

module.exports = { maxIntegrityViolations, interviewTimeLimitSeconds };
