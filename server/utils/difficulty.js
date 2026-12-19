const DIFFICULTIES = ['easy', 'medium', 'hard'];

function getInitialDifficulty(experience) {
  if (typeof experience !== 'string' || !experience.trim()) return 'easy';
  const normalized = experience.toLowerCase();

  if (/\b(senior|lead|principal|staff|expert)\b/.test(normalized)) return 'hard';
  if (/\b(mid[- ]level|intermediate)\b/.test(normalized)) return 'medium';
  if (/\b(fresher|student|intern|entry[- ]level|junior|beginner)\b/.test(normalized)) return 'easy';

  const years = [...normalized.matchAll(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/g)]
    .reduce((total, match) => total + Number(match[1]), 0);
  const months = [...normalized.matchAll(/(\d+(?:\.\d+)?)\s*(?:months?|mos?)\b/g)]
    .reduce((total, match) => total + Number(match[1]), 0);
  const totalYears = years + months / 12;

  if (totalYears >= 5) return 'hard';
  if (totalYears >= 2) return 'medium';
  return 'easy';
}

function adaptDifficulty({ difficulty, score, strongAnswerStreak = 0, weakAnswerStreak = 0 }) {
  const level = DIFFICULTIES.indexOf(difficulty);
  if (level < 0) throw new Error('Invalid interview difficulty');
  if (!Number.isInteger(score) || score < 1 || score > 10) {
    throw new Error('Answer score must be an integer from 1 to 10');
  }

  let nextDifficulty = difficulty;
  let nextStrongStreak = 0;
  let nextWeakStreak = 0;

  if (score >= 8) {
    nextStrongStreak = strongAnswerStreak + 1;
    if (nextStrongStreak >= 2) {
      nextDifficulty = DIFFICULTIES[Math.min(level + 1, DIFFICULTIES.length - 1)];
      nextStrongStreak = 0;
    }
  } else if (score <= 4) {
    nextWeakStreak = weakAnswerStreak + 1;
    if (nextWeakStreak >= 2) {
      nextDifficulty = DIFFICULTIES[Math.max(level - 1, 0)];
      nextWeakStreak = 0;
    }
  }

  return {
    difficulty: nextDifficulty,
    strongAnswerStreak: nextStrongStreak,
    weakAnswerStreak: nextWeakStreak,
  };
}

module.exports = { getInitialDifficulty, adaptDifficulty };
