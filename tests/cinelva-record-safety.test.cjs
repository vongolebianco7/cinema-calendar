const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('js/cinelva-record-safety.js','utf8'),{...ctx,Date,JSON,Number});const api=ctx.window.CinelvaRecordSafety;
const rows=(n,at)=>Array.from({length:n},(_,i)=>({id:String(i+1),updatedAt:at}));
test('prompts at five unsaved records and stays quiet below that',()=>{assert.equal(api.shouldPrompt(rows(4),{}),false);assert.equal(api.shouldPrompt(rows(5),{}),true);});
test('after a backup only ten newer records prompt again',()=>{const state={at:'2026-12-01T00:00:00Z'};assert.equal(api.shouldPrompt(rows(50,'2026-11-01T00:00:00Z'),state),false);assert.equal(api.shouldPrompt(rows(9,'2026-12-02T00:00:00Z'),state),false);assert.equal(api.shouldPrompt(rows(10,'2026-12-02T00:00:00Z'),state),true);});
test('postponing silences the prompt until it expires',()=>{assert.equal(api.shouldPrompt(rows(9),{snoozeUntil:200},100),false);assert.equal(api.shouldPrompt(rows(9),{snoozeUntil:200},300),true);});
