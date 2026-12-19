function parseJsonResponse(response) {
  if (typeof response !== 'string' || !response.trim()) {
    throw new Error('AI returned an empty response');
  }

  const cleaned = response
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error('AI returned invalid JSON');
  }
}

function parseFollowUpDecision(response) {
  const decision = parseJsonResponse(response);
  const actions = ['follow_up', 'next_topic', 'end_round'];

  if (
    !decision ||
    typeof decision !== 'object' ||
    Array.isArray(decision) ||
    !actions.includes(decision.action) ||
    !Number.isInteger(decision.score) ||
    decision.score < 1 ||
    decision.score > 10 ||
    typeof decision.question !== 'string' ||
    (decision.action !== 'end_round' && !decision.question.trim())
  ) {
    throw new Error('AI returned an invalid interview decision');
  }

  return { action: decision.action, question: decision.question.trim(), score: decision.score };
}

function parseEvaluation(response) {
  const evaluation = parseJsonResponse(response);
  const validStringList = (value) =>
    Array.isArray(value) && value.every((item) => typeof item === 'string');
  const validScores = (value) =>
    Array.isArray(value) &&
    value.every((item) =>
      item &&
      typeof item.name === 'string' &&
      item.name.trim() &&
      Number.isFinite(item.score) &&
      item.score >= 0 &&
      item.score <= 100 &&
      typeof item.feedback === 'string' &&
      item.feedback.trim(),
    );

  if (
    !evaluation ||
    typeof evaluation !== 'object' ||
    Array.isArray(evaluation) ||
    !Number.isFinite(evaluation.overallScore) ||
    evaluation.overallScore < 0 ||
    evaluation.overallScore > 100 ||
    !validScores(evaluation.criteria) ||
    !evaluation.criteria.length ||
    !validScores(evaluation.topics) ||
    !validStringList(evaluation.strengths) ||
    !validStringList(evaluation.improvements) ||
    typeof evaluation.summary !== 'string' ||
    !evaluation.summary.trim()
  ) {
    throw new Error('AI returned an invalid interview evaluation');
  }

  return {
    overallScore: evaluation.overallScore,
    criteria: evaluation.criteria,
    topics: evaluation.topics,
    strengths: evaluation.strengths,
    improvements: evaluation.improvements,
    summary: evaluation.summary.trim(),
  };
}

function parseResumeSummary(response) {
  const summary = parseJsonResponse(response);
  const hasOnlyKeys = (value, keys) =>
    value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every((key) => keys.includes(key)) &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
  const validText = (value, maxLength, allowEmpty = false) =>
    typeof value === 'string' &&
    value.length <= maxLength &&
    (allowEmpty || Boolean(value.trim()));
  const validStringList = (value, maxItems = 50, maxLength = 100) =>
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every((item) => validText(item, maxLength));
  const validProjects = (value) =>
    Array.isArray(value) && value.length <= 20 && value.every((project) =>
      hasOnlyKeys(project, ['name', 'description', 'technologies']) &&
      validText(project.name, 150) &&
      validText(project.description, 1000) &&
      validStringList(project.technologies, 20, 100),
    );
  const validExperience = (value) =>
    Array.isArray(value) && value.length <= 20 && value.every((item) =>
      hasOnlyKeys(item, ['title', 'company', 'dates', 'description']) &&
      validText(item.title, 150) &&
      validText(item.company, 150, true) &&
      validText(item.dates, 100, true) &&
      validText(item.description, 1000),
    );
  const validEducation = (value) =>
    Array.isArray(value) && value.length <= 20 && value.every((item) =>
      hasOnlyKeys(item, ['degree', 'institution', 'year']) &&
      validText(item.degree, 200) &&
      validText(item.institution, 200, true) &&
      validText(item.year, 100, true),
    );

  if (
    !hasOnlyKeys(summary, ['skills', 'projects', 'experience', 'education']) ||
    !validStringList(summary.skills) ||
    !validProjects(summary.projects) ||
    !validExperience(summary.experience) ||
    !validEducation(summary.education)
  ) {
    throw new Error('AI returned an invalid resume summary');
  }

  return {
    skills: summary.skills.map((skill) => skill.trim()),
    projects: summary.projects.map((project) => ({
      name: project.name.trim(),
      description: project.description.trim(),
      technologies: project.technologies.map((technology) => technology.trim()),
    })),
    experience: summary.experience.map((item) => ({
      title: item.title.trim(),
      company: item.company.trim(),
      dates: item.dates.trim(),
      description: item.description.trim(),
    })),
    education: summary.education.map((item) => ({
      degree: item.degree.trim(),
      institution: item.institution.trim(),
      year: item.year.trim(),
    })),
  };
}

module.exports = { parseFollowUpDecision, parseEvaluation, parseResumeSummary };
