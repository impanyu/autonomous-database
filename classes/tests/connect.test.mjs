import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from '../../sources/tests/_emit.mjs';
// Every source asked per user that a class of the library is filled from, connected through the platform itself: the
// settings its address and its description ask for are ones a connection may hold, connecting makes the class's feeds
// for that user, and each feed, run, gets as far as the door out — at the source's own host. The door is shut here:
// nothing leaves this machine. (A source's code tried alone does not show what the platform refuses before it.)
process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('class-connect-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const real=lib.sourceLibrary(),packs=cls.classLibrary();
const per=Object.keys(real).filter(id=>real[id].describe.per_user&&Object.values(packs).some(p=>(p.feeds||[]).some(f=>f.source===id)));
const shut=new Proxy({},{get:()=>async url=>{throw new Error('DOOR '+String(url));}});
app.install({sources:Object.fromEntries(Object.entries(real).map(([id,s])=>[id,per.includes(id)?{describe:s.describe,run:(op,params,exits)=>s.run(op,params,{...exits,http:shut})}:s])),packs});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana');const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'};
// A secret in the form each source says it takes; all made up.
const SECRET={gorgias:'amy@acme.example:key-made-up-1234567',mailchimp:'abcdef0123456789-us19',zendesk:'amy@acme.example:tok-1234567',jira:'amy@acme.example:tok-1234567',paypal:'client-id-123456:client-secret-123456',woocommerce:'ck_0123456789abcdef:cs_0123456789abcdef',trello:'0123456789abcdef0123456789abcdef:ATTA0123456789abcdef0123456789abcdef'};

test('every per-user source a class is filled from connects through the platform, and its feeds reach its own host',async()=>{
 assert.ok(per.length>=17,String(per.length));await call(boss,'class.install',{all:true,feeds:'off'});const bad=[];let feeds=0;
 for(const id of per){const d=real[id].describe,settings={};
  for(const m of String(d.base).matchAll(/\{([a-z][a-z0-9_]*)\}/g))settings[m[1]]=m[1]==='dc'?'us19':id==='intercom'||id==='typeform'?'api.eu':id==='woocommerce'?'shop.acme1.example':'acme1';
  for(const k of d.account_settings||[])if(!k.endsWith('?'))settings[k]=k==='realm'||((id==='harvest'||id==='tiktok_ads')&&k==='account')?'1234567890':k==='contact'?'data.acme1.example':'acme1';
  const r=await call(amy,'connection.connect',{source:id,secret:SECRET[id]||'tok-made-up-12345678',settings}).catch(e=>({error:e.message}));
  if(r.error){bad.push(id+': not connected — '+r.error);continue;}
  const want=Object.values(packs).flatMap(p=>(p.feeds||[]).filter(f=>f.source===id).map(f=>f.id+'.amy')).sort();assert.deepEqual([...r.feeds].sort(),want,id);
  const host=new URL(String(d.base).replace(/\{([a-z_0-9]+)\}/g,(_,k)=>settings[k])).host.split('.').slice(-2).join('.');
  for(const f of r.feeds){feeds++;const x=await call(dana,'feed.run',{id:f}).catch(e=>({problem:e.message}));const why=String(x.problem||'');
   if(id==='paypal'&&/gave no token/.test(why))continue;   // its first request is for a token: the shut door is told in PayPal's own words
   if(!why.startsWith('DOOR https://'))bad.push(f+': stopped before the door — '+why.slice(0,160));
   else if(!new URL(why.slice(5)).host.endsWith(host)&&!/googleapis\.com$|intuit\.com$|xero\.com$/.test(new URL(why.slice(5)).host))bad.push(f+': asked '+new URL(why.slice(5)).host+', not '+host);}}
 assert.deepEqual(bad,[]);assert.ok(feeds>=35,String(feeds));
});
