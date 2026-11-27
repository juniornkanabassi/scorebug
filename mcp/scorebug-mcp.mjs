#!/usr/bin/env node
// Thin stdio adapter; the CLI's command table is the only tool catalogue.
// Two eras side by side: `initialize` (2025-06-18, 2025-11-25) answers as before, and any request carrying
// 2026-07-28 `_meta` key (or `server/discover`) is served statelessly with resultType, serverInfo and structuredContent.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
const cli = process.env.SCOREBUG_CLI || fileURLToPath(new URL('../Scripts/scorebug.mjs',import.meta.url));
const exec=promisify(execFile),CLI_TIMEOUT_MS=300000;
const manifest=JSON.parse((await exec(process.execPath,[cli,'mcp-manifest'],{timeout:10000})).stdout);
const reply=(id,result,error)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,...(error?{error}:{result})})+'\n');
const flag=key=>'--'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v);

const MODERN='2026-07-28',VERSION='io.modelcontextprotocol/protocolVersion',CAPS='io.modelcontextprotocol/clientCapabilities';
const INSTRUCTIONS='Scorebug draws the football score bug that OBS shows on the stream. Slot 1 is the stream and the default; slot 2 is a secondary bug, so pass slot only to target it. Start with status: it shows both matches and their goal ids. To set up a match, use fixture_list then fixture_load (links the ESPN event, score 0-0), or match_set with dryRun:true first. match_set, fixture_load and reset replace or clear a match: reset needs yes:true, and match_set and fixture_load refuse a match in progress unless force:true. Tools with requestId are safe to retry with the same id; without one, a repeated goal_add adds a second goal. save_failed means the change may not have been saved, so read status before retrying. not_running means the app is closed; on the default port every tool except status opens it in the background. show:true brings the app window forward and takes focus, so leave it off unattended. clock_start from before kick-off also lets a slot linked to ESPN with automatic updates on start fetching live goals.';
const OUTPUT={type:'object',properties:{ok:{type:'boolean'},result:{},error:{type:'object',properties:{code:{type:'string'},message:{type:'string'}},required:['code','message']}},required:['ok']};
const modernTools=manifest.tools.map(t=>({...t,...manifest.about?.[t.name],outputSchema:OUTPUT}));
const complete=result=>({resultType:'complete',...result,_meta:{'io.modelcontextprotocol/serverInfo':{name:manifest.name,version:manifest.version}}});
const uncached={ttlMs:0,cacheScope:'private'};

/** The first argument the tool's schema rejects, or undefined. */
function invalid(tool,args) {
 for(const [key,value] of Object.entries(args)) {
  const p=tool.inputSchema.properties[key];
  if(!p||typeof value!==(p.type==='integer'?'number':p.type)||(p.type==='integer'&&!Number.isSafeInteger(value))||(p.enum&&!p.enum.includes(value))||(p.minimum!==undefined&&value<p.minimum)||(p.maximum!==undefined&&value>p.maximum))return key;
 }
}

/** Runs the CLI with literal argv; failures keep the CLI's own JSON envelope. */
async function run(tool,args) {
 const argv=[...tool.name.split('_'),'--json'];
 for(const [key,value] of Object.entries(args))if(value!==false)argv.push(value===true?flag(key):`${flag(key)}=${value}`);
 try {
  // Above the CLI's slowest command: fixture load makes two 120 s requests after a possible 10 s launch.
  const {stdout}=await exec(process.execPath,[cli,...argv],{timeout:CLI_TIMEOUT_MS,env:process.env});
  return {content:[{type:'text',text:stdout.trim()}]};
 }catch(e){return {content:[{type:'text',text:e.stdout?.trim()||JSON.stringify({ok:false,error:{code:'timeout',message:e.killed?'CLI timed out':'CLI failed'}})}],isError:true};}
}

function structured(result) {
 try{const value=JSON.parse(result.content[0].text);if(isObject(value))return {...result,structuredContent:value};}catch{}
 return result;
}

async function modern(id,method,params,meta) {
 const fail=(code,message,data)=>reply(id,null,{code,message,...(data&&{data})});
 if(typeof meta[VERSION]!=='string')return fail(-32602,`Missing _meta ${VERSION}`);
 if(meta[VERSION]!==MODERN)return fail(-32022,'Unsupported protocol version',{supported:[MODERN],requested:meta[VERSION]});
 if(!isObject(meta[CAPS]))return fail(-32602,`Missing _meta ${CAPS}`);
 if(method==='server/discover')return reply(id,complete({...uncached,supportedVersions:[MODERN],capabilities:{tools:{}},instructions:INSTRUCTIONS}));
 if(method==='tools/list')return reply(id,complete({...uncached,tools:modernTools}));
 if(method!=='tools/call')return fail(-32601,'Method not found');
 // Only an absent arguments key means none; explicit null is rejected like any other non-object.
 const tool=manifest.tools.find(t=>t.name===params.name),args='arguments' in params?params.arguments:{};
 if(!tool||!isObject(args))return fail(-32602,'Unknown tool or invalid arguments');
 const key=invalid(tool,args);
 if(key!==undefined) {
  const error={ok:false,error:{code:'bad_request',message:`Invalid argument ${key}: see the ${tool.name} inputSchema in tools/list for its type and range, then call again.`}};
  return reply(id,complete({content:[{type:'text',text:JSON.stringify(error)}],structuredContent:error,isError:true}));
 }
 reply(id,complete(structured(await run(tool,args))));
}

async function handle(line) {
 let req;try{req=JSON.parse(line);}catch{reply(null,null,{code:-32700,message:'Parse error'});return;}
 if(!req||req.jsonrpc!=='2.0'||typeof req.method!=='string'||(req.id!==undefined&&typeof req.id!=='string'&&typeof req.id!=='number'&&req.id!==null)){reply(req?.id??null,null,{code:-32600,message:'Invalid request'});return;}
 if(req.id===undefined)return;
 const {id,method,params}=req;
 const meta=isObject(params)&&isObject(params._meta)?params._meta:null;
 if(method==='server/discover'||(meta&&(VERSION in meta||CAPS in meta))){await modern(id,method,isObject(params)?params:{},meta??{});return;}
 if(method==='initialize'){reply(id,{protocolVersion:params?.protocolVersion==='2025-11-25'?'2025-11-25':'2025-06-18',capabilities:{tools:{}},serverInfo:{name:manifest.name,version:manifest.version}});return;}
 if(method==='ping'){reply(id,{});return;}
 if(method==='tools/list'){reply(id,{tools:manifest.tools});return;}
 if(method!=='tools/call'){reply(id,null,{code:-32601,message:'Method not found'});return;}
 const tool=manifest.tools.find(t=>t.name===params?.name),args=params?.arguments??{};
 if(!tool||!args||typeof args!=='object'||Array.isArray(args)){reply(id,null,{code:-32602,message:'Unknown tool or invalid arguments'});return;}
 const key=invalid(tool,args);
 if(key!==undefined){reply(id,null,{code:-32602,message:'Invalid argument '+key});return;}
 reply(id,await run(tool,args));
}
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
 try{await handle(line);}catch(e){console.error(e.message);reply(null,null,{code:-32603,message:'Internal error'});}
}
