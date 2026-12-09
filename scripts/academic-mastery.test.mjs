import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSubjectMastery, calculateOverallMastery } from '../server/src/academic-mastery.js';

const now = Date.parse('2026-12-10T12:00:00.000Z');
const bands = [
  { grade_code: 'F', label: 'Not demonstrated', min_percent: 0, max_percent: 49.99 },
  { grade_code: 'E', label: 'Significant gaps', min_percent: 50, max_percent: 59.99 },
  { grade_code: 'D', label: 'Limited', min_percent: 60, max_percent: 69.99 },
  { grade_code: 'C', label: 'Developing', min_percent: 70, max_percent: 79.99 },
  { grade_code: 'B', label: 'Good', min_percent: 80, max_percent: 89.99 },
  { grade_code: 'A', label: 'Strong', min_percent: 90, max_percent: 94.99 },
  { grade_code: 'A+', label: 'Very high', min_percent: 95, max_percent: 97.99 },
  { grade_code: 'A++', label: 'Exceptional', min_percent: 98, max_percent: 100 }
];
const datedEvidence = scores => scores.map(([score, daysAgo]) => ({
  score,
  date: new Date(now - daysAgo * 86400000).toISOString(),
  source: 'quiz'
}));

 test('A++ is awarded only when recent assessment evidence supports it', () => {
  const evidence = datedEvidence([[100, 2], [99, 5], [98, 8], [99, 12], [100, 16]]);
  const result = calculateSubjectMastery({ subject: 'Mathematics', average: 99.2, assessments: 5, latest_result: evidence[0].date, evidence }, bands, now);
  assert.equal(result.grade, 'A++');
  assert.equal(result.evidenceStatus, 'verified');
});

test('old high results become historical and cannot keep a current rank active', () => {
  const evidence = datedEvidence([[99, 100], [98, 110], [97, 120]]);
  const result = calculateSubjectMastery({ subject: 'Physics', average: 98, assessments: 3, latest_result: evidence[0].date, evidence }, bands, now);
  assert.equal(result.grade, null);
  assert.equal(result.evidenceStatus, 'needs_reassessment');
});

test('reading exposure without assessment evidence never creates a grade', () => {
  const result = calculateSubjectMastery({ subject: 'Biology', average: null, assessments: 0, latest_result: null, evidence: [] }, bands, now);
  assert.equal(result.grade, null);
  assert.equal(result.evidenceStatus, 'insufficient_evidence');
  assert.equal(result.statusLabel, 'Assessment needed');
});

test('fewer than three recent assessments cannot verify mastery', () => {
  const evidence = datedEvidence([[92, 2], [91, 5]]);
  const result = calculateSubjectMastery({ subject: 'English', average: 91.5, assessments: 2, latest_result: evidence[0].date, evidence }, bands, now);
  assert.equal(result.grade, null);
  assert.equal(result.evidenceStatus, 'insufficient_evidence');
});

test('two recent low results flag a decline and remove the subject from verified overall rank', () => {
  const evidence = datedEvidence([[60, 2], [62, 5], [92, 8], [94, 12], [93, 16]]);
  const result = calculateSubjectMastery({ subject: 'Chemistry', average: 80.2, assessments: 5, latest_result: evidence[0].date, evidence }, bands, now);
  assert.equal(result.grade, null);
  assert.equal(result.evidenceStatus, 'declining');
  const overall = calculateOverallMastery([result], bands);
  assert.equal(overall.grade, null);
  assert.equal(overall.verifiedSubjects, 0);
});

test('overall rank uses only verified subjects and reports a provisional state when others are stale', () => {
  const verified = calculateSubjectMastery({ subject: 'Maths', average: 99, assessments: 3, latest_result: datedEvidence([[99, 1]])[0].date, evidence: datedEvidence([[99, 1], [99, 2], [99, 3]]) }, bands, now);
  const unverified = calculateSubjectMastery({ subject: 'History', average: 91, assessments: 3, latest_result: datedEvidence([[91, 100]])[0].date, evidence: datedEvidence([[91, 100], [92, 110], [90, 120]]) }, bands, now);
  const overall = calculateOverallMastery([verified, unverified], bands);
  assert.equal(overall.grade, 'A++');
  assert.equal(overall.verifiedSubjects, 1);
  assert.match(overall.statusLabel, /Provisional/);
});
