import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Zoho CRM v8, studied 2027-01-01 from the documentation only (see specs/zoho.ts) — never asked live.
// GET {api}/crm/v8/settings/modules, …/settings/fields?module=, …/{module}?fields=…; the token goes as
// "Zoho-oauthtoken <token>"; records come 200 a page, the next by the page token the answer gives.
type Obj=Record<string,any>;
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const MODULE=/^[A-Za-z][A-Za-z0-9_]{0,99}$/,FIELDS=/^[A-Za-z][A-Za-z0-9_]{0,99}(\s*,\s*[A-Za-z][A-Za-z0-9_]{0,99}){0,49}$/;
// a value that points to another record or a user ({name, id}) is told by its name, with the id beside it
const flat=(r:Obj):Obj=>{const o:Obj={id:r.id??null};for(const [k,v] of Object.entries(r)){if(k==='id'||k.startsWith('$'))continue;
 if(v&&typeof v==='object'&&!Array.isArray(v)&&('name' in v||'id' in v)){o[k]=v.name??null;if(v.id!==undefined)o[k+'_id']=v.id;}else o[k]=v;}return o;};

const zoho=(id:string,where:string,api:string):ProviderDef=>{
const KEY='ZOHO_CRM_ACCESS_TOKEN',API=api+'/crm/v8/';
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Zoho CRM is asked with a user\'s own account: ask through a connection (connection.begin({source: "'+id+'"}) gives the address where its user signs in).');
 return {Authorization:'Zoho-oauthtoken '+key};};
const ask=async(c:ToolCtx,path:string):Promise<Obj>=>{try{return (await c.http.json(API+path,{headers:auth(c),noCache:true}) as Obj)||{};}catch(e){
 if(e instanceof SyntaxError)return {};                                   // nothing came back: taken as no rows
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Zoho did not accept this connection (HTTP 401): access was withdrawn or ran out, or the account is kept in another data centre. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===400)throw Error('Zoho did not take the request (HTTP 400): the module and the fields go by their API names — modules and fields list them.');
 throw e;}};
return {id,name:'Zoho CRM'+(where?' ('+where+')':''),description:'A user\'s own Zoho CRM'+(where?', kept in '+where:'')+': its modules, their fields, and the records of one with the fields named.',tools:[
 tool('modules','The modules of the organisation: what each is called and the name records takes.',{},
  async(_a,c)=>({title:'Zoho CRM modules',source:'Zoho CRM API v8 (the connected account)',rows:((await ask(c,'settings/modules')).modules||[]).map((m:Obj)=>({module:m.api_name??null,name:m.plural_label??m.module_name??null,one:m.singular_label??null,kind:m.generated_type??null,readable:m.api_supported===true,visible:m.visible===true}))})),
 tool('fields','The fields of one module: the name records takes for each, its label and what it holds.',{module:str('The module, by its name from modules (Leads, Deals…).',100,MODULE)},
  async(a,c)=>({title:'Fields of '+a.module,source:'Zoho CRM API v8 (the connected account)',rows:((await ask(c,'settings/fields?'+new URLSearchParams({module:a.module}))).fields||[]).map((f:Obj)=>({field:f.api_name??null,label:f.display_label??f.field_label??null,type:f.data_type??null,custom:f.custom_field===true,read_only:f.read_only===true,length:typeof f.length==='number'?f.length:null}))})),
 tool('records','The records of one module with the fields named, the most recently changed first.',
  {module:str('The module, by its name from modules.',100,MODULE),fields:str('The fields wanted, by their names from fields, with commas; up to 50.',5000,FIELDS),count:opt(int('How many records (default 200, up to 100,000).',1,100000))},
  async(a,c)=>{const want=a.count||200,names=String(a.fields).split(',').map((s:string)=>s.trim()).join(','),rows:Obj[]=[];let token='';
   for(;rows.length<want;){const p=new URLSearchParams({fields:names,per_page:String(Math.min(200,want-rows.length))});if(token)p.set('page_token',token);else{p.set('sort_by','Modified_Time');p.set('sort_order','desc');}
    const r=await ask(c,encodeURIComponent(a.module)+'?'+p),got:Obj[]=r.data||[];rows.push(...got);
    if(!got.length||r.info?.more_records!==true||typeof r.info?.next_page_token!=='string')break;token=r.info.next_page_token;}
   return {title:a.module,source:'Zoho CRM API v8 (the connected account): module '+a.module,rows:rows.slice(0,want).map(flat)};}),
]};};
export const zohoCrm:ProviderDef[]=[zoho('zoho_crm','','https://www.zohoapis.com'),zoho('zoho_crm_eu','Europe','https://www.zohoapis.eu'),zoho('zoho_crm_cn','China','https://www.zohoapis.com.cn')];
