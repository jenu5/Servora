import assert from 'node:assert/strict';
import {createClient} from '@libsql/client';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHostedApp} from './app.mjs';
import {randomUUID} from 'node:crypto';

const dir=mkdtempSync(join(tmpdir(),'servora-hosted-'));
const db=createClient({url:'file:'+join(dir,'test.db')});
const key=randomUUID(),password=randomUUID();
const origin='https://servora.example';
let handle=createHostedApp(db,{SERVORA_SETUP_KEY:key});
async function send(path,form,cookie='',otherHeaders={}) {
  return handle(new Request(origin+path,{
    method:form?'POST':'GET', headers:{origin,cookie,...otherHeaders},
    ...(form?{body:new URLSearchParams(form)}:{})
  }));
}
async function expectStatus(response,status) {
  assert.equal(response.status,status,response.status===status?'':(await response.clone().text()).slice(-800));
  return response;
}
async function session(username,password){
  const r=await expectStatus(await send('/login',{username,password}),303);
  const cookie=r.headers.get('set-cookie');
  assert.match(cookie,/Secure; HttpOnly/);
  return cookie.split(';')[0];
}
try {
  assert.equal((await send('/')).headers.get('location'),'/einrichten');
  const form={name:'Test Admin',username:'testadmin',email:'admin@example.invalid',password,confirm:password,token:key};
  await expectStatus(await send('/einrichten',{...form,token:'incorrect'}),400);
  await expectStatus(await send('/einrichten',form),303);
  handle=createHostedApp(db,{}); // A cold start uses the persisted setup and sessions.
  await expectStatus(await send('/api/state',null,'',{'oai-authenticated-user-id':'x','oai-authenticated-user-email':form.email}),401);
  await expectStatus(await send('/login',{username:form.username,password},'',{origin:'https://other.example'}),403);
  const admin=await session(form.username,password);
  const state=await expectStatus(await send('/api/state',null,admin),200);
  assert.equal((await state.json()).canManageUsers,true);
  assert.match(await (await send('/buero',null,admin)).text(),/welcome-video/);
  let media=await send('/welcome/espresso.mp4',null,admin,{range:'bytes=0-31'});
  assert.equal(media.status,206);assert.equal((await media.arrayBuffer()).byteLength,32);
  const staff=(await db.execute("SELECT id FROM staff WHERE role='Technik' LIMIT 1")).rows[0].id;
  const create=await expectStatus(await send('/access',{action:'create',username:'servicetest',name:'Test Technik',email:'tech@example.invalid',role:'Technik',staff},admin),200);
  const first=(await create.text()).match(/<code>([^<]+)<\/code>/)[1];
  const temp=await session('servicetest',first);
  await expectStatus(await send('/api/state',null,temp),403);
  const pass=randomUUID();
  await expectStatus(await send('/passwort',{current:first,password:pass,confirm:pass},temp),303);
  const tech=await session('servicetest',pass);
  assert.equal((await (await send('/api/state',null,tech)).json()).role,'Technik');
  assert.equal((await send('/access',{action:'create'},tech)).status,403);
  await expectStatus(await send('/logout',null,admin),303);
  await expectStatus(await send('/api/state',null,admin),401);
  await expectStatus(await send('/einrichten',form),303);
  assert.equal((await db.execute('SELECT count(*) n FROM servora_passwords')).rows[0].n,2);
  console.log('PASS Einrichtung, Datenbank, Sitzungen, Büro, Technikerrolle, Espresso und Abmeldung');
} finally { db.close();rmSync(dir,{recursive:true,force:true}); }
