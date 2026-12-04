const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('every workflow that runs the release guard authenticates its repository reads',()=>{
 const dir='.github/workflows';
 for(const file of fs.readdirSync(dir)){
  const text=fs.readFileSync(`${dir}/${file}`,'utf8');
  if(!text.includes('verify-production-release.cjs --require'))continue;
  assert.match(text,/^ {2}actions: read$/m,file);
  assert.match(text,/ACTIONS_READ_TOKEN: \$\{\{ github\.token \}\}/,file);
 }
});
