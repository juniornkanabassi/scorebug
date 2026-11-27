#!/usr/bin/env node
// Offline regressions for the adapter's 2026-07-28 path (Sol review of dc835a5): either reserved _meta key makes a
// request modern, explicit null arguments are refused, and the timing hints are truthful. A recording stub stands in
// for the CLI, so no app, port or network is touched. Usage: node Scripts/mcp-modern-check.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
const real=fileURLToPath(new URL('./scorebug.mjs',import.meta.url)),shim=fileURLToPath(new URL('../mcp/scorebug-mcp.mjs',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'scorebug-modern-')),log=join(dir,'calls'),stub=join(dir,'cli.mjs');
writeFileSync(stub,`import {appendFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
const a=process.argv.slice(2);
if(a[0]==='mcp-manifest')process.stdout.write(execFileSync(process.execPath,[${JSON.stringify(real)},'mcp-manifest']));
else{appendFileSync(${JSON.stringify(log)},a.join(' ')+'\\n');console.log('{"ok":true,"result":{}}');}`);
const child=spawn(process.execPath,[shim],{env:{...process.env,SCOREBUG_CLI:stub}});
const pending=new Map();let seq=0,checks=0;
child.stderr.on('data',d=>process.stderr.write(d));
createInterface({input:child.stdout}).on('line',line=>{const r=JSON.parse(line);pending.get(r.id)?.(r);pending.delete(r.id);});
const timer=setTimeout(()=>{child.kill();console.error('MCP modern check timed out');process.exit(1);},30000);
const call=(method,params)=>new Promise(r=>{const id=++seq;pending.set(id,r);child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});
const V='io.modelcontextprotocol/protocolVersion',C='io.modelcontextprotocol/clientCapabilities';
const full={[V]:'2026-07-28',[C]:{}},calls=()=>existsSync(log)?readFileSync(log,'utf8').trim().split('\n'):[];
const code=async(method,params,expected,label)=>{assert.equal((await call(method,params)).error?.code,expected,label);checks++;};
try {
 // PITFALLS 1: either key alone is modern and incomplete, for every method; it never falls through to legacy.
 for(const meta of [{[C]:{}},{[V]:'2026-07-28'}]) {
  await code('tools/list',{_meta:meta},-32602,'incomplete _meta on tools/list');
  await code('tools/call',{name:'show',arguments:{},_meta:meta},-32602,'incomplete _meta on tools/call');
 }
 for(const method of ['ping','server/discover'])await code(method,{_meta:{[C]:{}}},-32602,`capabilities-only ${method}`);
 assert.deepEqual(calls(),[],'an incomplete modern request ran the CLI');checks++;
 // PITFALLS 2: only an absent arguments key means {}; null, arrays and scalars are -32602 and never run.
 for(const args of [null,[],'x',3,true])await code('tools/call',{name:'show',arguments:args,_meta:full},-32602,`arguments ${JSON.stringify(args)}`);
 assert.deepEqual(calls(),[],'a non-object arguments value ran the CLI');checks++;
 const ok=await call('tools/call',{name:'status',_meta:full});assert.equal(ok.result?.resultType,'complete');checks++;
 assert.deepEqual(calls(),['status --json']);checks++;
 // Legacy is unchanged: no _meta keeps the old catalogue, and null arguments still mean none there.
 const legacy=await call('tools/list',{});assert.equal(legacy.result.tools.length,32);assert(!('annotations' in legacy.result.tools[0]));checks++;
 assert(!(await call('tools/call',{name:'status',arguments:null})).error);checks++;
 // PITFALLS 3: timing overwrites are destructive, and clock_start may start the ESPN poll.
 const hints=Object.fromEntries((await call('tools/list',{_meta:full})).result.tools.map(t=>[t.name,t.annotations]));
 for(const name of ['clock_start','clock_adjust','added_set','added_adjust','shootout_start'])assert.equal(hints[name].destructiveHint,true,name+' destructive');
 assert.equal(hints.clock_start.openWorldHint,true,'clock_start open world');assert.equal(hints.added_set.idempotentHint,true);checks++;
 for(const name of ['fixture_list','fixture_load','match_set','live_link','live_auto'])assert.equal(hints[name].openWorldHint,true,name+' open world');checks++;
 assert.match((await call('server/discover',{_meta:full})).result.instructions,/clock_start from before kick-off/);checks++;
 const modernClock=(await call('tools/list',{_meta:full})).result.tools.find(t=>t.name==='clock_start').description;
 assert.match(modernClock,/ESPN/);assert.equal(legacy.result.tools.find(t=>t.name==='clock_start').description,'Start a period or resume the current live period.');checks++;
 // PITFALLS 6-7: existing help is byte-identical to 1.2.0 (no added lines), and the new --version --json uses {ok,data}.
 const {execFileSync}=await import('node:child_process');const cli=(...a)=>execFileSync(process.execPath,[real,...a],{env:{...process.env,SCOREBUG_PORT:'1'},encoding:'utf8'});
 for(const h of [['--help'],['status','--help']]){const text=cli(...h);assert.doesNotMatch(text,/Read only:|opens the installed app in the background|--version/,h.join(' '));assert.match(text,/--help\/-h\nExit codes/);}checks++;
 assert.deepEqual(Object.keys(JSON.parse(cli('--version','--json'))),['ok','data']);checks++;
 console.log(`${checks} MCP modern checks passed`);
}finally{clearTimeout(timer);child.kill();rmSync(dir,{recursive:true,force:true});}
