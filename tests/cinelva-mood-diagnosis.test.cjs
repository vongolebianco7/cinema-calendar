'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const test=require('node:test');

test('気分診断はSpecials画面から完全に撤去されている',()=>{
  const page=fs.readFileSync('specials.html','utf8');
  assert.doesNotMatch(page,/映画の気分診断|movie-mood-diagnosis\.js|MovieMoodDiagnosis|moodQuiz|startMoodQuiz/);
  assert.equal(fs.existsSync('js/movie-mood-diagnosis.js'),false);
});
