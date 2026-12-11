import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export async function runBriefingChecks({ origin, token, password, email, label }) {
let cookie = "";
const request = (path, options = {}) => fetch(new URL(path, origin), { redirect:"manual",signal:AbortSignal.timeout(60000),...options,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...options.headers} });
const decode = (value) => value.replace(/&quot;/g,'"').replace(/&#x27;|&#39;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&");
function fields(html, contains) {
  const forms = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map(([form])=>form);
  const form = forms.find(form=>form.includes(contains));
  assert.ok(form,"Expected form missing");
  const data = new FormData();
  for(const [tag] of form.matchAll(/<input\b[^>]*>/g)) {
    if(!/type="hidden"/.test(tag))continue;
    const name=tag.match(/name="([^"]*)"/)?.[1];
    if(name)data.append(decode(name),decode(tag.match(/value="([^"]*)"/)?.[1]??""));
  }
  return data;
}

let response=await request(`/briefing/ativar?token=${token}`);
assert.equal(response.status,200);
let form=fields(await response.text(),'name="password"');
form.set("token",token);form.set("password",password);form.set("confirm",password);
response=await request(`/briefing/ativar?token=${token}`,{method:"POST",body:form});
assert.ok([302,303,307].includes(response.status),"Activation must redirect after creating the password");
assert.ok(response.headers.get("set-cookie")?.includes("loe_briefing_session="));
console.log("PASS activation and signed session on Workers");

// Log in independently to exercise scrypt verification, not just activation.
response=await request("/briefing/entrar");
form=fields(await response.text(),'name="email"');
form.set("email",email);form.set("password",password);
response=await request("/briefing/entrar",{method:"POST",body:form});
assert.ok([302,303,307].includes(response.status),"Login must redirect with the preserved password format");
cookie=response.headers.get("set-cookie")?.split(";")[0]??"";
assert.ok(cookie.startsWith("loe_briefing_session="));
console.log("PASS scrypt password verification and login");

response=await request("/briefing");assert.equal(response.status,200);
form=fields(await response.text(),'name="brandName"');
form.set("brandName",label);form.set("contactEmail","");form.set("ready","on");
response=await request("/briefing",{method:"POST",body:form});assert.equal(response.status,200);
response=await request("/api/briefing/specification");assert.equal(response.status,200);
assert.ok((await response.text()).includes(label));
console.log("PASS authenticated D1 briefing save and specification download");

form=new FormData();form.set("kind","reference");form.set("file",new File(["%PDF-1.4 local integration fixture\n"],"reference.pdf",{type:"application/pdf"}));
response=await request("/api/briefing/attachments",{method:"POST",body:form,headers:{Origin:"https://untrusted.invalid"}});
assert.equal(response.status,403,"Cross-origin uploads must be rejected");
response=await request("/api/briefing/attachments",{method:"POST",body:form});
assert.equal(response.status,201,"R2 upload must be registered in D1");
const {id}=await response.json();
response=await request(`/api/briefing/attachments/${id}`);assert.equal(response.status,200);
assert.equal(await response.text(),"%PDF-1.4 local integration fixture\n");
assert.equal(response.headers.get("cache-control"),"private, no-store");
console.log("PASS private R2 upload and authenticated download");

const signedCookie=cookie;
cookie="loe_briefing_session=invalid";
response=await request(`/api/briefing/attachments/${id}`);assert.equal(response.status,401);
response=await request("/api/briefing/specification");assert.equal(response.status,401);
console.log("PASS invalid sessions cannot download private files or specifications");
cookie=signedCookie;
const manifest=(await import("../dist/server/__vinext_action_owner_manifest.js")).default;
const action=Object.keys(manifest).find(id=>id.endsWith("#deleteAttachment"));
assert.ok(action,"Delete attachment action must be registered");
response=await request("/briefing",{method:"POST",headers:{"Next-Action":action,"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify([id])});
assert.equal(response.status,200,"Attachment delete action must succeed");
response=await request(`/api/briefing/attachments/${id}`);assert.equal(response.status,404);
console.log("PASS attachment deletion through the application Server Action");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const origin = process.argv[2];
  assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin ?? ""), "This command only runs against a local Worker");
  await runBriefingChecks({ origin, token:"local-activation-for-tests", password:"local-integration-passphrase", email:"local-smoke@invalid.example", label:"Loê — local integration test" });
  console.log("Local authenticated integration checks passed; no production data was used.");
}
