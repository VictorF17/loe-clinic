import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { DataStore } from "../src/lib/data-store.ts";

function fixture() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  sqlite.exec(readFileSync(new URL("../migrations/0001_briefing.sql", import.meta.url), "utf8"));
  sqlite.exec("INSERT INTO projects(id,slug,name) VALUES('p1','loe-clinic','Loe'),('p2','other','Other'); INSERT INTO site_users(id,project_id,email,name) VALUES('u1','p1','first@example.com','First'),('u2','p1','second@example.com','Second'),('u3','p2','third@example.com','Third');");
  function prepare(sql, params = []) {
    const statement = sqlite.prepare(sql);
    return {
      bind: (...values) => prepare(sql, values),
      first: async () => statement.get(...params) ?? null,
      all: async () => ({ results: statement.all(...params), success: true }),
      run: async () => { const result = statement.run(...params); return { success: true, meta: { changes: Number(result.changes) } }; },
    };
  }
  return { sqlite, store: new DataStore({ prepare }, "loe-clinic") };
}

test("authorized users are scoped to the project, normalized and disabled correctly", async () => {
  const { sqlite, store } = fixture();
  assert.equal((await store.authorizedUser(" FIRST@EXAMPLE.COM ")).id, "u1");
  assert.equal(await store.userById("u3"), null);
  assert.equal(await store.authorizedUser("' OR 1=1 --"), null);
  sqlite.exec("UPDATE site_users SET active=0 WHERE id='u1'");
  assert.equal(await store.userById("u1"), null);
  await assert.rejects(store.createActivation("u1", "disabled", new Date(Date.now()+60000).toISOString()));
  sqlite.close();
});

test("activation token is consumed once, including concurrent requests", async () => {
  const { sqlite, store } = fixture();
  await store.createActivation("u1", "token-hash", new Date(Date.now()+60000).toISOString());
  const result = await Promise.allSettled([store.activate("u1","token-hash","scrypt$preserved$first"),store.activate("u1","token-hash","scrypt$preserved$second")]);
  assert.equal(result.filter(r=>r.status==="fulfilled").length, 1);
  assert.equal(await store.userByActivation("token-hash"), null);
  assert.ok((await store.userById("u1")).password_hash.startsWith("scrypt$preserved$"));
  await assert.rejects(store.activate("u1","token-hash","replay"));
  sqlite.close();
});

test("expired and replaced activation tokens cannot set a password", async () => {
  const { sqlite, store } = fixture();
  await store.createActivation("u1","expired","2000-01-01T00:00:00Z");
  await assert.rejects(store.activate("u1","expired","password"));
  await store.createActivation("u1","replacement",new Date(Date.now()+60000).toISOString());
  await assert.rejects(store.activate("u1","expired","password"));
  assert.equal((await store.userById("u1")).password_hash, null);
  sqlite.close();
});

test("briefing saves preserve its identity and attachments and round-trip JSON", async () => {
  const { sqlite, store } = fixture();
  const id = await store.ensureBriefing("u1");
  assert.equal(await store.ensureBriefing("u1"), id);
  await store.addAttachment("u1", { id:"a1",kind:"logo",storage_path:"loe/logo",file_name:"logo.svg",mime_type:"image/svg+xml",size_bytes:12 });
  const answers = { brandName:"Loê",ready:true,selectedPages:["Início"] };
  assert.equal(await store.saveBriefing("u1",answers,"submitted","# Loê"), id);
  const brief = await store.briefing("u1");
  assert.deepEqual(brief.answers, answers);
  assert.equal(brief.attachments.length, 1);
  assert.ok(brief.submitted_at);
  await store.saveBriefing("u1",answers,"draft","# Rascunho");
  assert.equal((await store.briefing("u1")).submitted_at, null);
  await assert.rejects(store.ensureBriefing("unknown-user"));
  sqlite.close();
});

test("users cannot read or delete attachments owned by another user or project", async () => {
  const { sqlite, store } = fixture();
  await store.addAttachment("u1", { id:"a1",kind:"reference",storage_path:"loe/file",file_name:"file.pdf",mime_type:"application/pdf",size_bytes:20 });
  assert.equal(await store.ownedAttachment("u2","a1"), null);
  assert.equal(await store.ownedAttachment("u3","a1"), null);
  await store.deleteAttachment("u2","a1");
  assert.equal((await store.ownedAttachment("u1","a1")).id, "a1");
  await store.deleteAttachment("u1","a1");
  assert.equal(await store.ownedAttachment("u1","a1"), null);
  sqlite.close();
});
