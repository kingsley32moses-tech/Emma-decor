const DAY_MS = 24 * 60 * 60 * 1000;

function findBand(score, bands) {
  if (score === null || !Number.isFinite(score)) return null;
  return bands.find(b => score >= Number(b.min_percent) && score <= Number(b.max_percent)) || null;
}

/**
 * Calculate a subject's current mastery from assessment evidence only.
 * Reading, focus time and course enrolment may create a subject row, but never a grade.
 */
export function calculateSubjectMastery(row, gradeBands, now = Date.now(), options = {}) {
  const freshnessDays = Number.isFinite(options.freshnessDays) ? options.freshnessDays : 60;
  const minimumRecentAssessments = Number.isInteger(options.minimumRecentAssessments) ? options.minimumRecentAssessments : 3;
  const bands = [...gradeBands].sort((a, b) => Number(a.min_percent) - Number(b.min_percent));
  const evidence = Array.isArray(row.evidence) ? row.evidence : [];
  const allTimeAverage = row.average === null || row.average === undefined ? null : Number(row.average);
  const recent = evidence.filter(item => item.date && Number.isFinite(Number(item.score)))
    .filter(item => now - new Date(item.date).getTime() <= freshnessDays * DAY_MS)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);
  const recentAverage = recent.length
    ? Number((recent.reduce((sum, item) => sum + Number(item.score), 0) / recent.length).toFixed(2))
    : null;
  const latestDate = row.latest_result ? new Date(row.latest_result) : null;
  const latestTimestamp = latestDate && Number.isFinite(latestDate.getTime()) ? latestDate.getTime() : null;
  const fresh = latestTimestamp !== null && now - latestTimestamp <= freshnessDays * DAY_MS;
  const freshCount = recent.length;
  const older = recent.slice(2, 5);
  const latestTwo = recent.slice(0, 2);
  const olderAverage = older.length === 3
    ? older.reduce((sum, item) => sum + Number(item.score), 0) / 3
    : null;
  const latestTwoAverage = latestTwo.length === 2
    ? latestTwo.reduce((sum, item) => sum + Number(item.score), 0) / 2
    : null;
  const declining = olderAverage !== null && latestTwoAverage !== null && olderAverage - latestTwoAverage >= 10;

  let evidenceStatus = 'insufficient_evidence';
  let statusLabel = 'Not enough assessment evidence';
  if (recent.length === 0 && Number(row.assessments || 0) > 0 && latestTimestamp !== null) {
    evidenceStatus = 'needs_reassessment';
    statusLabel = 'Reassessment due';
  } else if (recent.length === 0) {
    statusLabel = 'Assessment needed';
  } else if (!fresh) {
    evidenceStatus = 'needs_reassessment';
    statusLabel = 'Reassessment due';
  } else if (freshCount < minimumRecentAssessments) {
    statusLabel = 'More recent assessments needed';
  } else if (declining) {
    evidenceStatus = 'declining';
    statusLabel = 'Declining — check understanding';
  } else {
    evidenceStatus = 'verified';
    statusLabel = 'Verified with recent evidence';
  }

  const verified = evidenceStatus === 'verified';
  const currentBand = verified ? findBand(recentAverage, bands) : null;
  const historicalBand = findBand(allTimeAverage, bands);
  const levelIndex = currentBand ? bands.findIndex(b => b.grade_code === currentBand.grade_code) : -1;
  const level = levelIndex < 0 ? null : levelIndex + 1;
  const progress = currentBand
    ? Math.max(0, Math.min(100, Math.round((recentAverage - Number(currentBand.min_percent)) / Math.max(0.01, Number(currentBand.max_percent) - Number(currentBand.min_percent)) * 100)))
    : 0;

  return {
    ...row,
    average: verified ? recentAverage : null,
    currentEvidenceAverage: recentAverage,
    allTimeAverage,
    grade: currentBand?.grade_code || null,
    historicalGrade: currentBand ? null : historicalBand?.grade_code || null,
    historicalGradeLabel: currentBand ? null : historicalBand?.label || null,
    gradeLabel: currentBand?.label || null,
    level,
    levelProgress: progress,
    evidenceStatus,
    statusLabel,
    verified,
    recentAssessments: freshCount,
    latest_result: latestTimestamp === null ? null : new Date(latestTimestamp).toISOString()
  };
}

/** Overall rank is an equal-subject average of currently verified subjects only. */
export function calculateOverallMastery(subjects, gradeBands) {
  const verifiedSubjects = subjects.filter(subject => subject.verified && Number.isFinite(Number(subject.average)));
  const average = verifiedSubjects.length
    ? Number((verifiedSubjects.reduce((sum, subject) => sum + Number(subject.average), 0) / verifiedSubjects.length).toFixed(2))
    : null;
  const bands = [...gradeBands].sort((a, b) => Number(a.min_percent) - Number(b.min_percent));
  const band = findBand(average, bands);
  const totalSubjects = subjects.length;
  const staleSubjects = totalSubjects - verifiedSubjects.length;
  return {
    average,
    grade: band?.grade_code || null,
    gradeLabel: band?.label || null,
    verifiedSubjects: verifiedSubjects.length,
    totalSubjects,
    assessments: subjects.reduce((sum, subject) => sum + Number(subject.assessments || 0), 0),
    statusLabel: verifiedSubjects.length === 0
      ? 'No current mastery evidence'
      : staleSubjects > 0
        ? 'Provisional — some subjects need reassessment'
        : 'Verified across assessed subjects'
  };
}
