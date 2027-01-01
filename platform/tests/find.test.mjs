import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {scratch} from './_emit.mjs';
// Finding objects (find.ts): a class says what it wants of each field and the platform keeps what is needed in the
// database — an index for what is filtered by, the words of what is searchable, who points to whom — on every write.
const {at}=scratch('find-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),{shell}=await at('shell');
const db=await openDb({memory:true});
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana'),olga=layers.callerFor('io_out','user:olga');
const call=(c,tool,args)=>o.callTool(db,c,tool,args);const ids=r=>r.rows.map(x=>x.id);
const sql=async(q,p)=>(await db.query(q,p)).rows;
// A stand-in model that turns a text into a vector of how often three words occur in it.
const server=createServer((req,res)=>{let b='';req.on('data',d=>b+=d);req.on('end',()=>{const body=JSON.parse(b);const vec=t=>['steel','rubber','electric'].map(w=>(t.toLowerCase().split(w).length-1)+0.01);
 res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:body.input.map(t=>({embedding:vec(t)})),usage:{total_tokens:5}}));});});
await new Promise(r=>server.listen(0,'127.0.0.1',r));test.after(async()=>{server.close();await db.close();});

test('a class says what it wants of its fields in the language; the platform builds what is needed',async()=>{
 const r=await call(dana,'class.define',{reason:'the stock',source:`
class supplier {
  @layer data
  name: text, required, searchable
  city: text, indexed
}
class part {
  @layer data
  name: text, required, searchable "What it is called"
  about: text, searchable, semantic "What it is and what it is for"
  qty: number, indexed
  supplier: ref supplier
}
class kit extends part {
  pieces: number
}`});
 assert.deepEqual(r.defined.map(d=>d.class),['supplier','part','kit'],JSON.stringify(r));
 const d=await o.describe(db,dana,{name:'part'});
 assert.deepEqual(d.fields.filter(f=>f.key!=='id').map(f=>[f.key,!!f.searchable,!!f.semantic,!!f.indexed]),[['name',true,false,false],['about',true,true,false],['qty',false,false,true],['supplier',false,false,false]]);
 assert.ok(d.general.read.includes('related'));
 const idx=(await sql(`select indexname from pg_indexes where tablename='objects' and indexname like 'ox_%' order by 1`)).map(x=>x.indexname);assert.deepEqual(idx,['ox_part_qty','ox_supplier_city']);
 await assert.rejects(()=>call(dana,'class.define',{reason:'a wrong mark',source:'class bad {\n  count: number, searchable\n}'}),/searchable and semantic are for texts/);
});
test('found by words: every word, the last by its start, best match first; kept right through change, undo and delete',async()=>{
 await call(dana,'supplier.create',{id:'acme',data:{name:'Acme Tools',city:'Lincoln'},reason:'a supplier'});
 await call(dana,'supplier.create',{id:'boltco',data:{name:'Bolt & Co',city:'Omaha'},reason:'a supplier'});
 const P=[['b1','Hex bolt M8','Zinc plated steel bolt for timber and steel frames','acme',40],['n7','Nut M8','Steel nut that fits the M8 bolt','acme',3],['g2','Gasket','Rubber seal for pipe joints','boltco',15],['m3','Motor','Electric motor, 12 volt','boltco',2]];
 for(const [id,name,about,supplier,qty] of P)await call(dana,'part.create',{id,data:{name,about,supplier,qty},reason:'counted'});
 await call(dana,'kit.create',{id:'k1',data:{name:'Starter kit',about:'Bolt and nut set',supplier:'acme',pieces:20},reason:'a kit'});
 assert.deepEqual(ids(await call(dana,'part.list',{q:'bolt'})),['b1','n7']);                    // the name counts with the text; b1 says it more
 assert.deepEqual(ids(await call(dana,'part.list',{q:'steel fra'})),['b1']);                    // every word; the last by its start
 assert.deepEqual(ids(await call(dana,'part.list',{q:'n7'})),['n7']);                           // the id is a word too
 assert.deepEqual(ids(await call(dana,'part.list',{q:'bolt',where:{qty:{lt:10}}})),['n7']);     // with a filter
 assert.deepEqual(ids(await call(dana,'part.list',{q:'bolt',sort:'qty'})),['n7','b1']);         // a sort that was asked for wins
 assert.deepEqual(ids(await call(dana,'kit.list',{q:'bolt'})),['k1']);                          // a field it has from the class it extends
 assert.deepEqual(ids(await call(dana,'part.list',{q:'zzz'})),[]);
 // a change is found at once; an undo of the change too
 await call(dana,'part.update',{id:'g2',data:{about:'Rubber seal for bolt heads'},reason:'said better'});assert.deepEqual(ids(await call(dana,'part.list',{q:'bolt heads'})),['g2']);
 await call(dana,'part.restore',{id:'g2',version:1,reason:'the old text was right'});assert.deepEqual(ids(await call(dana,'part.list',{q:'bolt heads'})),[]);assert.deepEqual(ids(await call(dana,'part.list',{q:'pipe'})),['g2']);
 // a class with nothing marked is still searched, inside its texts
 await call(dana,'class.define',{reason:'plain',source:'class shelf {\n  label: text\n}'});await call(dana,'shelf.create',{id:'s1',data:{label:'North wall'},reason:'a shelf'});
 assert.deepEqual(ids(await call(dana,'shelf.list',{q:'orth'})),['s1']);
});
test('who points to whom: ref fields and links, both ways, some steps away, only through what the caller reads',async()=>{
 const out=await call(dana,'part.related',{id:'b1',direction:'out'});assert.deepEqual(out.rows.map(r=>[r.class,r.id,r.rel,r.direction,r.depth]),[['supplier','acme','supplier','out',1]]);
 const into=await call(dana,'supplier.related',{id:'acme',direction:'in'});assert.deepEqual(into.rows.map(r=>r.class+':'+r.id).sort(),['kit:k1','part:b1','part:n7']);
 // a relation nobody foresaw is a link; it is checked, versioned and found like the others
 await assert.rejects(()=>call(dana,'link.create',{data:{from:'part:n7',to:'part:nothing',rel:'fits'},reason:'they go together'}),/No part "nothing" \(to\)/);
 await assert.rejects(()=>call(dana,'link.create',{data:{from:'n7',to:'part:b1'},reason:'they go together'}),/names an object as "<class>:<id>"/);
 const l=await call(dana,'link.create',{id:'n7-fits-b1',data:{from:'part:n7',to:'part:b1',rel:'fits',note:'same thread'},reason:'they go together'});assert.equal(l.created,true);
 assert.deepEqual((await call(dana,'part.related',{id:'b1',direction:'in'})).rows.map(r=>[r.class,r.id,r.rel]),[['part','n7','fits']]);
 assert.deepEqual((await call(dana,'part.related',{id:'n7',rel:'fits'})).rows.map(r=>r.id),['b1']);
 // two steps: from a part, through its supplier, to the supplier's other parts
 const two=await call(dana,'part.related',{id:'g2',depth:2});assert.deepEqual(two.rows.map(r=>[r.class+':'+r.id,r.depth,r.via]),[['supplier:boltco',1,'part:g2'],['part:m3',2,'supplier:boltco']]);
 assert.deepEqual((await call(dana,'part.related',{id:'g2',depth:2,to:'part'})).rows.map(r=>r.id),['m3']);
 // from the language
 assert.deepEqual((await shell(db,dana,'return supplier.related({id: "boltco", direction: "in"}).rows.map(r => r.id)')).returned.sort(),['g2','m3']);
 // the relation goes when what said it goes
 await call(dana,'part.update',{id:'m3',data:{supplier:'acme'},reason:'moved supplier'});assert.deepEqual((await call(dana,'supplier.related',{id:'boltco',direction:'in'})).rows.map(r=>r.id),['g2']);
 await call(dana,'link.delete',{id:'n7-fits-b1',reason:'not so'});assert.deepEqual((await call(dana,'part.related',{id:'b1',direction:'in'})).rows,[]);
 assert.equal((await sql(`select count(*)::int n from object_links where by_kind='link'`))[0].n,0);
 // a layer that does not read a class is not led into it (the presentation layer reads data, audit and work — not the source layer)
 await call(boss,'class.define',{reason:'where it came from',source:'class intake {\n  @layer io_in\n  title: text\n  part: ref part\n}'});await call(boss,'intake.create',{id:'f1',data:{title:'price list',part:'b1'},reason:'a feed'});
 assert.deepEqual((await call(dana,'part.related',{id:'b1',direction:'in'})).rows.map(r=>r.class),['intake']);
 assert.deepEqual((await call(olga,'part.related',{id:'b1',direction:'in'})).rows,[]);
 await assert.rejects(()=>call(dana,'part.related',{id:'b1',direction:'sideways'}),/direction is out/);
});
test('found by meaning: with no model, by the words; with one, nearest first, and only what changed is read again',async()=>{
 const none=await call(dana,'part.list',{near:'steel frames'});assert.match(none.note,/No model serves "embed": found by the words instead/);assert.ok(ids(none).includes('b1'));
 assert.deepEqual(await call(dana,'class.embed',{}),{classes:2,embedded:0,left:-1,note:'No model serves "embed": nearness in meaning falls back to words until one does.'});
 await call(boss,'resource.create',{id:'vec',data:{kind:'model',status:'on',where:'http://127.0.0.1:'+server.address().port,serves:['embed'],settings:{model:'three-words'}},reason:'a model for meaning'});
 const first=await call(dana,'class.embed',{});assert.deepEqual(first,{classes:2,embedded:5,left:0});
 assert.deepEqual(await call(dana,'class.embed',{}),{classes:2,embedded:0,left:0});                                   // nothing changed: nothing is read again
 assert.deepEqual(ids(await call(dana,'part.list',{near:'electric things',limit:1})),['m3']);
 assert.deepEqual(ids(await call(dana,'part.list',{near:'made of rubber',limit:1})),['g2']);
 assert.deepEqual(ids(await call(dana,'part.list',{near:'steel',where:{qty:{lt:10}},limit:1})),['n7']);               // with a filter
 await call(dana,'part.update',{id:'m3',data:{about:'Rubber belt drive'},reason:'it is a belt'});
 assert.deepEqual(await call(dana,'class.embed',{class:'part'}),{classes:1,embedded:1,left:0});
 assert.deepEqual(ids(await call(dana,'part.list',{near:'rubber',limit:2})).sort(),['g2','m3']);
 await assert.rejects(()=>call(dana,'supplier.list',{near:'tools'}),/no field marked semantic/);
 // a deleted object leaves nothing behind
 await call(dana,'part.delete',{id:'m3',reason:'gone'});assert.equal((await sql(`select count(*)::int n from object_vectors where id='m3'`))[0].n,0);assert.equal((await sql(`select count(*)::int n from object_search where id='m3'`))[0].n,0);
});
test('one mark of one field is changed in a line, by the layer the class belongs to; what is kept follows',async()=>{
 const r=await call(dana,'class.mark',{id:'shelf',field:'label',searchable:true,indexed:true,reason:'search the shelves'});
 assert.deepEqual([r.class,r.field,r.searchable,r.indexed,r.semantic,r.required],['shelf','label',true,true,false,false]);
 assert.equal((await sql(`select count(*)::int n from object_search where kind='shelf'`))[0].n,1);assert.equal((await sql(`select count(*)::int n from pg_indexes where indexname='ox_shelf_label'`))[0].n,1);
 assert.deepEqual(ids(await call(dana,'shelf.list',{q:'nor'})),['s1']);
 const back=await call(dana,'class.mark',{id:'shelf',field:'label',searchable:false,indexed:false,reason:'not needed'});assert.deepEqual([back.searchable,back.indexed],[false,false]);
 assert.equal((await sql(`select count(*)::int n from object_search where kind='shelf'`))[0].n,0);assert.deepEqual(ids(await call(dana,'shelf.list',{q:'orth'})),['s1']);
 await assert.rejects(()=>call(dana,'class.mark',{id:'shelf',field:'nope',searchable:true,reason:'x y z'}),/no field "nope".*Its fields: label/);
 await assert.rejects(()=>call(dana,'class.mark',{id:'shelf',field:'label',reason:'x y z'}),/Say which mark/);
 await assert.rejects(()=>call(dana,'class.mark',{id:'shelf',field:'label',searchable:'yes',reason:'x y z'}),/true or false/);
 await assert.rejects(()=>call(dana,'class.mark',{id:'user',field:'name',searchable:true,reason:'x y z'}),/no class "user" of yours/);
 await assert.rejects(()=>call(layers.callerFor('io_out','user:olga'),'class.mark',{id:'shelf',field:'label',searchable:true,reason:'x y z'}));
});
test('marks can be added to a class that has objects, and taken away; a class that goes takes its indexes with it',async()=>{
 await call(dana,'class.define',{reason:'search the shelves',source:'class shelf {\n  label: text, searchable, indexed\n}'});
 assert.deepEqual(ids(await call(dana,'shelf.list',{q:'nor'})),['s1']);assert.equal((await sql(`select count(*)::int n from object_search where kind='shelf'`))[0].n,1);
 assert.equal((await sql(`select count(*)::int n from pg_indexes where indexname='ox_shelf_label'`))[0].n,1);
 await call(dana,'class.define',{reason:'not needed',source:'class shelf {\n  label: text\n}'});
 assert.equal((await sql(`select count(*)::int n from object_search where kind='shelf'`))[0].n,0);assert.equal((await sql(`select count(*)::int n from pg_indexes where indexname='ox_shelf_label'`))[0].n,0);
 await call(dana,'shelf.delete',{id:'s1',reason:'empty it'});await call(dana,'class.delete',{id:'shelf',reason:'not kept'});
});
test('a class says its methods with their text; one method is written, changed or taken away in a line',async()=>{
 await call(boss,'class.define',{reason:'to try methods',source:'class peak {\n  @layer data\n  name: text\n  height: number\n  method raise(by_m) "Make it taller" { return self.update({id: args.id, data: {height: this.height + by_m}, reason: "raised"}) }\n}'});
 const d=await o.describe(db,boss,{name:'peak'});const raise=d.actions.find(a=>a.action==='raise');
 assert.equal(raise.by,'method');assert.deepEqual(raise.params,['by_m']);assert.match(raise.script,/this\.height \+ by_m/);assert.doesNotMatch(raise.script,/args\.this/);
 await call(boss,'class.method',{id:'peak',name:'tallest',static:true,params:['n'],means:'The tallest few',script:'return self.list({sort: "-height", limit: n}).rows',reason:'wanted often'});
 await call(boss,'peak.create',{items:[{id:'a',data:{name:'A',height:10}},{id:'b',data:{name:'B',height:30}}],reason:'two'});
 assert.deepEqual((await call(boss,'peak.tallest',{n:1})).map(r=>r.name),['B']);
 await call(boss,'class.method',{id:'peak',name:'tallest',means:'The tallest, highest first',reason:'said better'});
 const t=(await o.describe(db,boss,{name:'peak'})).actions.find(a=>a.action==='tallest');assert.equal(t.does,'The tallest, highest first');assert.equal(t.static,true);assert.match(t.script,/sort: "-height"/);
 await assert.rejects(call(boss,'class.method',{id:'peak',name:'broken',script:'return (',reason:'x y z'}),/./);
 assert.equal((await o.describe(db,boss,{name:'peak'})).actions.some(a=>a.action==='broken'),false);
 await call(boss,'class.method',{id:'peak',name:'tallest',remove:true,reason:'no longer wanted'});
 assert.equal((await o.describe(db,boss,{name:'peak'})).actions.some(a=>a.action==='tallest'),false);assert.ok((await o.describe(db,boss,{name:'peak'})).actions.some(a=>a.action==='raise'));
 await assert.rejects(call(boss,'class.method',{id:'peak',name:'nothing',remove:true,reason:'x y z'}),/no method "nothing" of its own/);
 await assert.rejects(call(boss,'class.method',{id:'page',name:'x',script:'return 1',reason:'x y z'}),/no class "page" of yours/);
});

test('a title is found by its reference and by itself whole: the index cuts words where a search does, and is made again from what is there',async()=>{
 await call(dana,'class.define',{reason:'notices',source:'class safety_note {\n  @layer data\n  title: text, required, searchable\n}'});
 const title='Product Safety Report: GEU 45W Laptop Charger sold via Amazon (2606-0133)';
 await call(dana,'safety_note.create',{id:'n1',data:{title},reason:'one'});await call(dana,'safety_note.create',{id:'n2',data:{title:'Recall: e-bike battery/charger (2606-0200)'},reason:'two'});
 const found=async q=>ids(await call(dana,'safety_note.list',{q}));
 assert.deepEqual(await found(title),['n1']);assert.deepEqual(await found('2606-0133'),['n1']);assert.deepEqual(await found('(2606-0133)'),['n1']);assert.deepEqual(await found('0200'),['n2']);assert.deepEqual((await found('charger')).sort(),['n1','n2']);assert.deepEqual(await found('e-bike battery'),['n2']);
 // the step that makes the index again gives the same index
 const {STEPS}=await at('schema');const step=STEPS.find(s=>s.version===10);const before=await sql(`select kind,id,tsv::text t from object_search order by kind,id`);
 for(const s of step.statements.slice(-2))await db.query(s);assert.deepEqual(await sql(`select kind,id,tsv::text t from object_search order by kind,id`),before);
});
