import fs from "node:fs/promises";
import path from "node:path";
import {createHash,randomBytes,createCipheriv,createDecipheriv} from "node:crypto";
import {exploreNotion} from "./notion-exploration.mjs";

const apiKey=process.env.NOTION_API_KEY;
if(!apiKey)throw Error("NOTION_API_KEY_MISSING");
const file=process.env.NOTION_CHECKPOINT_FILE||".notion-checkpoint/state.enc";
const key=createHash("sha256").update("publisher-notion-checkpoint-v1\0").update(apiKey).digest();
let state={};
try{
 const encrypted=await fs.readFile(file);
 const decrypt=createDecipheriv("aes-256-gcm",key,encrypted.subarray(0,12));
 decrypt.setAuthTag(encrypted.subarray(12,28));
 state=JSON.parse(Buffer.concat([decrypt.update(encrypted.subarray(28)),decrypt.final()]).toString("utf8"));
}catch(e){if(e.code!=="ENOENT")console.warn("Notion checkpoint unavailable; starting a new scan.");}
const result=await exploreNotion({apiKey,state,requestBudget:60});
const nonce=randomBytes(12);
const cipher=createCipheriv("aes-256-gcm",key,nonce);
const body=Buffer.concat([cipher.update(JSON.stringify(result.state)),cipher.final()]);
await fs.mkdir(path.dirname(file),{recursive:true});
await fs.writeFile(file,Buffer.concat([nonce,cipher.getAuthTag(),body]));
console.log(JSON.stringify({requests:result.requests,pending:result.pending,complete:result.complete,cycle:result.state.cycle,error:result.error}));
if(result.error)process.exitCode=1;
