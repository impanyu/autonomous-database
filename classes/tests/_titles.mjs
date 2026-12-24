// By hand (node classes/tests/_titles.mjs): a sample of the titles the ready-made pages get, to read for sense.
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('titles-audit',['platform','sources','classes']);
const cls=await at('classes/index'),pl=await at('platform/pagelib'),{parseDefs}=await at('platform/language/define');
const t=[];for(const p of cls.PACKS){const c=parseDefs(p.definition).classes.find(x=>x.name===p.id);if(!c||c.entries!=='members')continue;
 for(const r of pl.readyFor(p.id,{many:p.title,means:c.means,fields:c.fields,entries:'members'}))if(/_(list|timeline|overview)$/.test(r.id))t.push(r.title);}
console.log(t.length);console.log(t.filter((_,i)=>i%7===0).join(' | '));
