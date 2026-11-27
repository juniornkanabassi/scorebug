#!/usr/bin/env node
// Offline regressions for the 27 Nov 2026 final review of the repo's own tooling: checks run from a folder with spaces
// (the canonical checkout is under "02 Projects"), the icon channel ignores another app's plist key, the conformance
// app suite has no hardcoded rollout scratch path, and the MCP adapter outlasts the CLI's slowest command.
// No app, port or network is touched. Usage: node Scripts/tooling-check.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url)),read=p=>readFileSync(join(root,p),'utf8');
const dir=mkdtempSync(join(tmpdir(),'scorebug tooling ')),checks=[],failed=[];
const check=(label,fn)=>{try{fn();checks.push(label);}catch(e){failed.push(label);console.error(`FAIL: ${label}: ${e.message}`);}};
try {
 // URL.pathname keeps %20, so any script resolving its siblings that way breaks under "02 Projects".
 check('no import.meta.url pathname',()=>{
  for(const folder of ['Scripts','mcp'])for(const f of readdirSync(join(root,folder)).filter(f=>f.endsWith('.mjs')))
   assert(!/import\.meta\.url\)\.pathname/.test(read(join(folder,f))),`${folder}/${f} resolves a path with URL.pathname`);
 });
 check('mcp-modern-check runs from a path with spaces',()=>{
  const copy=join(dir,'Source with spaces');
  for(const p of ['Scripts/scorebug.mjs','Scripts/match-lib.mjs','Scripts/mcp-modern-check.mjs','mcp/scorebug-mcp.mjs','Resources/Info.plist'])cpSync(join(root,p),join(copy,p));
  const r=spawnSync(process.execPath,[join(copy,'Scripts/mcp-modern-check.mjs')],{encoding:'utf8',timeout:60000});
  assert.equal(r.status,0,`mcp-modern-check failed in ${copy}:\n${r.stdout}${r.stderr}`);
 });
 check('icon channel ignores CreatorOSChannel',()=>{
  const fake=join(dir,'icon root');
  mkdirSync(join(fake,'Scripts'),{recursive:true});mkdirSync(join(fake,'Resources'));mkdirSync(join(fake,'design/Icon/Channels'),{recursive:true});
  cpSync(join(root,'Scripts/channel-icon.sh'),join(fake,'Scripts/channel-icon.sh'));
  for(const c of ['alpha','beta','stable'])writeFileSync(join(fake,`design/Icon/Channels/${c}.icns`),'');
  writeFileSync(join(fake,'Resources/Info.plist'),'<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CreatorOSChannel</key><string>beta</string></dict></plist>');
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(RELEASE_CHANNEL|APP_CHANNEL|SCOREBUG_ALPHA|SCOREBUG_BETA)$/.test(k)));
  const icon=execFileSync('/bin/zsh',[join(fake,'Scripts/channel-icon.sh')],{env,encoding:'utf8'}).trim();
  assert(icon.endsWith('/icon root/design/Icon/Channels/stable.icns'),`default icon is ${icon}`);
 });
 check('app suite scratch path is overridable',()=>{
  const argv=JSON.stringify(JSON.parse(read('Scripts/agent-conformance.fixture.json')).app_suite.commands);
  assert(!argv.includes('/private/tmp/aistd-build'),'app suite still hardcodes the rollout scratch path');
  assert(argv.includes('${SCOREBUG_SCRATCH:-'),'app suite scratch path should come from SCOREBUG_SCRATCH');
 });
 check('MCP deadline outlasts fixture load',()=>{
  // fixture load = one /api/fixtures and one /loadFixture request, after a possible 10 s background launch.
  const perRequest=Number(read('Scripts/scorebug.mjs').match(/loadFixture'\)\?(\d+):/)[1]);
  const launch=Number(read('Scripts/scorebug.mjs').match(/const deadline=Date\.now\(\)\+(\d+);/)[1]);
  const adapter=Number(read('mcp/scorebug-mcp.mjs').match(/CLI_TIMEOUT_MS=(\d+)/)?.[1]??read('mcp/scorebug-mcp.mjs').match(/timeout:(\d+),env/)[1]);
  assert(adapter>2*perRequest+launch+5*3000,`MCP adapter kills the CLI after ${adapter} ms, before a slow fixture load (${2*perRequest+launch} ms) can finish`);
 });
 if(failed.length){console.error(`${failed.length} of ${checks.length+failed.length} tooling checks failed`);process.exitCode=1;}
 else console.log(`PASS: ${checks.length} tooling checks`);
} finally {rmSync(dir,{recursive:true,force:true});}
