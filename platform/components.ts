// The components a page is put together from: each one way of drawing what a block reads. They are kept as objects of
// class "component" (the way out's layer), so whoever makes a page reads what there is and chooses; the drawing itself
// is the platform's own (the console). A component says what it suits (fits) and what it must be told (needs): which of
// the block's columns it draws. A page's block names one with show and tells it with "with".
// The way out may also keep components of its own: a few blocks put together once, with parameters, used again by name.
export type Need={key:string;what:'column'|'columns'|'number'|'words';required?:boolean;most?:number;means:string;media?:boolean};
const SRC='an https address, or the id of a file kept here';
export type Component={title:string;means:string;fits:string;needs:Need[];example:Record<string,unknown>};
const x=(means:string,required=true):Need=>({key:'x',what:'column',required,means});
const y=(means:string,most=1):Need=>most>1?{key:'y',what:'columns',required:true,most,means}:{key:'y',what:'column',required:true,means};
export const COMPONENTS:Record<string,Component>={
 table:{title:'Table',means:'Rows and columns, as they are read.',fits:'Looking things up; many fields at once; anything, when nothing else fits.',needs:[],example:{fields:['name','form','maker'],sort:'name'}},
 list:{title:'List',means:'One line a row: a name, a line under it, a value at the end.',fits:'A short list to scan: names with one detail each.',needs:[{key:'title',what:'column',required:true,means:'the name of each row'},{key:'note',what:'column',means:'a line under the name'},{key:'value',what:'column',means:'shown at the end of the line'}],example:{fields:['name','maker','dose'],with:{title:'name',note:'maker',value:'dose'}}},
 cards:{title:'Cards',means:'Each row a card: a name, a line under it, and a few fields.',fits:'Things with several details each, to browse rather than compare.',needs:[{key:'title',what:'column',required:true,means:'the name on the card'},{key:'note',what:'column',means:'a line under the name'},{key:'fields',what:'columns',most:6,means:'the details shown on the card'}],example:{fields:['name','maker','form','dose'],with:{title:'name',note:'maker',fields:['form','dose']}}},
 record:{title:'Record',means:'One object, field by field.',fits:'Everything about one thing (the block reads one object: where {id: …} or limit 1).',needs:[],example:{where:{id:'d1'},fields:['name','maker','form','dose']}},
 compare:{title:'Side by side',means:'A few objects as columns, their fields as lines.',fits:'Comparing two to five things field by field.',needs:[{key:'name',what:'column',required:true,means:'what heads each column'}],example:{fields:['name','form','dose','maker'],limit:4,with:{name:'name'}}},
 numbers:{title:'Numbers',means:'A few figures that stand alone, large.',fits:'One headline number, or a handful (totals, counts, averages).',needs:[],example:{group:[],agg:{drugs:'count',avg_dose:'avg:dose'}}},
 progress:{title:'Progress',means:'How far each value is toward a target.',fits:'Shares of a whole or of a goal: done of planned, used of allowed.',needs:[x('the name of each bar'),y('the value reached'),{key:'target',what:'column',means:'the column holding each row\'s target (else max)'},{key:'max',what:'number',means:'one target for all rows (default: the largest value)'}],example:{fields:['name','done','planned'],with:{x:'name',y:'done',target:'planned'}}},
 bar:{title:'Bars',means:'Horizontal bars, one a name; up to 4 measures side by side.',fits:'Amounts by name, many or long names; ranking by size.',needs:[x('the names'),y('the amount, or up to 4 amounts',4)],example:{group:['form'],agg:{n:'count'},sort:'-n',with:{x:'form',y:'n'}}},
 column:{title:'Columns',means:'Upright bars along an axis.',fits:'Amounts by period or by a few short names (months, years, sizes).',needs:[x('what runs along the bottom'),y('the amount, or up to 4 amounts',4)],example:{group:['year'],agg:{n:'count'},sort:'year',with:{x:'year',y:'n'}}},
 stacked:{title:'Stacked bars',means:'Each bar split into its parts.',fits:'A total by name and what it is made of (2 to 4 parts).',needs:[x('the names'),{key:'y',what:'columns',required:true,most:4,means:'the parts, 2 to 4 columns'}],example:{group:['region'],agg:{online:'sum:online',shop:'sum:shop'},with:{x:'region',y:['online','shop']}}},
 line:{title:'Line',means:'Lines over an ordered axis; up to 4.',fits:'Change over time; a trend.',needs:[x('the time or order (sort the block by it)'),y('the measure, or up to 4',4)],example:{group:['month'],agg:{amount:'sum:amount'},sort:'month',with:{x:'month',y:'amount'}}},
 area:{title:'Area',means:'A line with what is under it filled.',fits:'How much over time, where the amount itself matters (one measure).',needs:[x('the time or order (sort the block by it)'),y('the measure')],example:{group:['month'],agg:{amount:'sum:amount'},sort:'month',with:{x:'month',y:'amount'}}},
 pie:{title:'Shares',means:'A ring cut into shares; the smallest are folded into "Other".',fits:'Parts of one whole, 2 to 6 of them. For more, or to compare sizes closely, use bars.',needs:[x('the names of the parts'),y('the size of each part')],example:{group:['form'],agg:{n:'count'},with:{x:'form',y:'n'}}},
 scatter:{title:'Scatter',means:'A dot a row, placed by two numbers.',fits:'How two measures go together; outliers.',needs:[x('the number along the bottom'),y('the number up the side'),{key:'name',what:'column',means:'what each dot is called'}],example:{fields:['name','dose','price'],with:{x:'dose',y:'price',name:'name'}}},
 heatmap:{title:'Heat map',means:'A grid of two kinds, each cell shaded by a number.',fits:'A measure across two categories at once (region by month).',needs:[x('the columns of the grid'),y('the rows of the grid'),{key:'value',what:'column',required:true,means:'the number that shades each cell'}],example:{group:['region','month'],agg:{amount:'sum:amount'},with:{x:'month',y:'region',value:'amount'}}},
 ranking:{title:'Ranking',means:'Numbered from the top, each with its value.',fits:'The top few of something (sort the block, largest first).',needs:[x('the names'),y('what they are ranked by')],example:{fields:['name','population'],sort:'-population',limit:10,with:{x:'name',y:'population'}}},
 tags:{title:'Tags',means:'Names as small labels, with a count where there is one.',fits:'The kinds there are, at a glance (counts by a field).',needs:[x('the names'),{key:'y',what:'column',means:'the count beside each'}],example:{group:['form'],agg:{n:'count'},with:{x:'form',y:'n'}}},
 timeline:{title:'Timeline',means:'Rows down a line of time.',fits:'What happened when; what is coming (sort the block by the date).',needs:[{key:'date',what:'column',required:true,means:'when'},{key:'title',what:'column',required:true,means:'what'},{key:'note',what:'column',means:'a line under it'}],example:{fields:['approved','name','maker'],sort:'-approved',with:{date:'approved',title:'name',note:'maker'}}},
 calendar:{title:'Calendar',means:'Months as grids of days, each day shaded by how much falls on it.',fits:'When things cluster: deadlines, events, activity by day.',needs:[{key:'date',what:'column',required:true,means:'the day'},{key:'value',what:'column',means:'how much on that day (else each row counts 1)'}],example:{fields:['closes','title'],with:{date:'closes'}}},
 board:{title:'Board',means:'Columns by a kind, each row a card in its column.',fits:'Things by stage or status.',needs:[{key:'by',what:'column',required:true,means:'the field that names the column'},{key:'title',what:'column',required:true,means:'the name on the card'},{key:'note',what:'column',means:'a line under it'}],example:{fields:['status','name','owner'],with:{by:'status',title:'name',note:'owner'}}},
 gallery:{title:'Gallery',means:'Pictures in a grid, each with a caption.',fits:'Objects that have a picture.',needs:[{key:'image',what:'column',required:true,media:true,means:'the picture: '+SRC},{key:'title',what:'column',means:'the caption'}],example:{fields:['photo','name'],with:{image:'photo',title:'name'}}},
 image:{title:'Picture',means:'Pictures at full width, one under the other, each with a caption.',fits:'One picture or a few to look at closely: a scan, a figure, a photograph.',needs:[{key:'src',what:'column',required:true,media:true,means:'the picture: '+SRC},{key:'title',what:'column',means:'the caption'}],example:{fields:['photo','name'],limit:3,with:{src:'photo',title:'name'}}},
 video:{title:'Video',means:'Videos to play, each with its name.',fits:'Recordings kept as files or at an address (mp4, webm, mov).',needs:[{key:'src',what:'column',required:true,media:true,means:'the video: '+SRC},{key:'title',what:'column',means:'its name'}],example:{fields:['clip','name'],limit:4,with:{src:'clip',title:'name'}}},
 audio:{title:'Audio',means:'Sound to play, a line a recording.',fits:'Recordings, calls, podcasts (mp3, wav, m4a, ogg).',needs:[{key:'src',what:'column',required:true,media:true,means:'the recording: '+SRC},{key:'title',what:'column',means:'its name'},{key:'note',what:'column',means:'a line under the name'}],example:{fields:['recording','name'],limit:10,with:{src:'recording',title:'name'}}},
 document:{title:'Document',means:'A document shown in the page: a PDF in its own frame, a text file as text, a picture as a picture; anything else is offered to download.',fits:'Reading a file where it is kept: a report, a contract, a paper.',needs:[{key:'src',what:'column',required:true,media:true,means:'the document: the id of a file kept here'},{key:'title',what:'column',means:'its name'}],example:{fields:['paper','name'],limit:1,with:{src:'paper',title:'name'}}},
 files:{title:'Files',means:'Files as a list: name, a note, and a way to open or download each.',fits:'The files that belong to something: attachments, sources, exports.',needs:[{key:'src',what:'column',required:true,media:true,means:'the file: the id of a file kept here, or an https address'},{key:'title',what:'column',means:'its name'},{key:'note',what:'column',means:'a line under the name'}],example:{fields:['paper','name'],with:{src:'paper',title:'name'}}},
 text:{title:'Words',means:'The first field shown as words: paragraphs, headings, lists, tables, links.',fits:'A report or a summary kept as an object (what the refinery wrote).',needs:[],example:{where:{id:'q3'},fields:['body']}},
};
export const LAYOUTS=['scroll','tabs','slides'];
// A block's "with" is what its component needs, and nothing else; every column named is one the block reads.
export function checkWith(id:string,c:{needs:Need[]},w:unknown,cols:string[]|null):void{
 const given=(w&&typeof w==='object'&&!Array.isArray(w)?w:{}) as Record<string,unknown>;
 const say=()=>c.needs.length?'"'+id+'" is told with "with": {'+c.needs.map(n=>'"'+n.key+'": '+(n.what==='columns'?'<fields>':n.what==='number'?'<a number>':'<field>')+(n.required?'':' (optional)')).join(', ')+'}':'"'+id+'" needs no "with"';
 const unknown=Object.keys(given).filter(k=>!c.needs.some(n=>n.key===k));if(unknown.length)throw new Error('unknown '+unknown.join(', ')+' in "with". '+say()+'.');
 for(const n of c.needs){const v=given[n.key];
  if(v===undefined||v===null||v===''){if(n.required)throw new Error('"with" lacks "'+n.key+'" ('+n.means+'). '+say()+'.');continue;}
  if(n.what==='number'){if(typeof v!=='number'||!isFinite(v))throw new Error('"with": "'+n.key+'" is a number.');continue;}
  if(n.what==='words'){if(typeof v!=='string')throw new Error('"with": "'+n.key+'" is words.');continue;}
  const names=n.what==='columns'?(Array.isArray(v)?v:[v]):[v];
  if(n.what==='column'&&Array.isArray(v))throw new Error('"with": "'+n.key+'" is one field.');
  if(names.length>(n.most||1)&&n.what==='columns')throw new Error('"with": "'+n.key+'" is up to '+n.most+' fields.');
  for(const f of names){if(typeof f!=='string')throw new Error('"with": "'+n.key+'" names a field.');
   if(!cols)throw new Error('"'+id+'" draws named columns: give the block fields, or group with agg.');
   if(!cols.includes(f))throw new Error('"'+id+'" is told to draw "'+f+'", which the block does not read. It reads: '+cols.join(', ')+'.');}}
}
// A component the way out made: blocks with "$name" where a parameter goes. Using it puts those blocks into the page.
export function fill(template:unknown,params:Record<string,unknown>):unknown{
 if(typeof template==='string'){const whole=/^\$([a-z][a-z0-9_]*)$/.exec(template);if(whole&&whole[1] in params)return params[whole[1]];
  return template.replace(/\$([a-z][a-z0-9_]*)/g,(m,n)=>n in params&&(typeof params[n]==='string'||typeof params[n]==='number')?String(params[n]):m);}
 if(Array.isArray(template))return template.map(t=>fill(t,params));
 if(template&&typeof template==='object')return Object.fromEntries(Object.entries(template as Record<string,unknown>).map(([k,v])=>[k,fill(v,params)]));
 return template;
}
// What a file is served as, by its name: only kinds a browser shows without running anything of the file's.
const KINDS:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',bmp:'image/bmp',svg:'image/svg+xml',
 mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime',ogv:'video/ogg',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',ogg:'audio/ogg',oga:'audio/ogg',flac:'audio/flac',aac:'audio/aac',
 pdf:'application/pdf',txt:'text/plain',md:'text/plain',csv:'text/plain',tsv:'text/plain',json:'text/plain',jsonl:'text/plain',log:'text/plain',xml:'text/plain',yaml:'text/plain',yml:'text/plain',geojson:'text/plain'};
export const kindOf=(name:string):string=>KINDS[(/\.([a-z0-9]+)$/i.exec(name)?.[1]||'').toLowerCase()]||'application/octet-stream';
export const mediaKeys=(id:string):string[]=>(COMPONENTS[id]?.needs||[]).filter(n=>n.media).map(n=>n.key);
