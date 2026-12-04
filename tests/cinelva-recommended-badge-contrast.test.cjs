const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');

test('the best-fit badge keeps dark text on its pale gold background in every theme',()=>{
  const css=fs.readFileSync(path.join(__dirname,'..','assets','theme.css'),'utf8');
  assert.match(css,/html body \.formatCompactRecommended\{color:#3d321a!important;-webkit-text-fill-color:#3d321a!important\}/);
});
