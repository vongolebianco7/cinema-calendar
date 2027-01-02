'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),net=require('node:net'),{spawn}=require('node:child_process');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
test('a test server answers a burst of connections without the kernel making any of them retry',async()=>{
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
  const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
  try{
    await waitForLocalServer(port);server.kill('SIGSTOP'); // a busy machine: nobody accepts for a moment
    const started=Date.now(),sockets=Array.from({length:100},()=>net.connect(port,'127.0.0.1'));
    await Promise.all(sockets.map(s=>new Promise((ok,no)=>{s.once('connect',ok);s.once('error',no);})));
    assert.ok(Date.now()-started<900,'a dropped connection is retried only after a second');sockets.forEach(s=>s.destroy());
  }finally{server.kill('SIGCONT');server.kill();}
});
test('the servers that workflows start by themselves get the same room',()=>{
  const fs=require('node:fs'),dir='.github/workflows/',lines=fs.readdirSync(dir).filter(f=>/\.ya?ml$/.test(f)).flatMap(f=>fs.readFileSync(dir+f,'utf8').split('\n').filter(l=>/-m http\.server/.test(l)).map(l=>f+': '+l.trim()));
  assert.ok(lines.length>=7);for(const line of lines)assert.match(line,/PYTHONPATH=tests\/helpers\/python python3 -m http\.server/);
});
