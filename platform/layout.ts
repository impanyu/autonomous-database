// How a page is laid out. A page is a tree: a block either shows something (a read of a class drawn by a component, or
// words) or is a container — {"show": "<container>", "title"?: …, "span"?: n, "blocks": [ …blocks… ]} — which holds
// other blocks and nothing of its own. What is shown stays apart from where it is put: a container reads nothing.
// A block is a container when it has "blocks" (so {"show": "grid", "class": …} is still the editable grid of rows).
type Row=Record<string,unknown>;
// grid: its blocks on 12 columns, wrapping; tabs: one at a time, by title; slides: one at a time, in order; card: a
// titled frame, its blocks on a grid; side: the first block a side column, the rest the main area; fold: closed until opened.
export const CONTAINERS=['grid','tabs','slides','card','side','fold'];
export const DEPTH=4,LEAVES=40,WIDE=12;
// The width a block takes when it names none, in columns of its container's 12, by the component that draws it.
// Small things 4, charts 6, what is read across (a table, a map, a board, a calendar, a form…) 12 — and 12 for whatever
// is not named here. numbers and change are a row of figures (12), or one figure alone (3): see spanOf.
const of=(n:number,ids:string):Record<string,number>=>Object.fromEntries(ids.split(' ').map(id=>[id,n]));
export const SPAN:Record<string,number>={
 ...of(4,'gauge progress pie waffle stars countdown qr barcode rate slider poll counter timer keypad vcard pictogram tags quick'),
 ...of(6,'bar column stacked line area scatter heatmap ranking histogram boxplot funnel treemap radar pareto control waterfall candlestick bubble range pyramid slope band parallel overlap layers marimekko sunburst bump wordcloud flow sparklines bullet list record spec prices lights ladder faq steps check scatter3d bars3d surface'),
 ...of(12,'numbers change table cards compare timeline calendar month week board gallery map density clusters countries gridmap track shapes flows globe form survey grid crosstab cohort multiples gantt text'),
};
const obj=(b:unknown):b is Row=>!!b&&typeof b==='object'&&!Array.isArray(b);
export const isContainer=(b:unknown):b is Row&{blocks:unknown[]}=>obj(b)&&Array.isArray(b.blocks);
// One figure alone: no group (or an empty one) and a single column named — one field, or one aggregate.
const single=(b:Row):boolean=>{const g=Array.isArray(b.group)?b.group.length:0,agg=obj(b.agg)?Object.keys(b.agg).length:0,f=Array.isArray(b.fields)?b.fields.length:0;return g===0&&(agg?agg===1:f===1);};
// The width of a block: what it says (span: 1 to 12), else the natural width of what draws it. A container, and words, 12.
export function spanOf(block:unknown):number{
 if(!obj(block))return WIDE;const s=block.span;if(typeof s==='number'&&Number.isInteger(s)&&s>=1&&s<=WIDE)return s;
 if(isContainer(block)||block.class===undefined)return WIDE;
 const show=String(block.show||'table');if((show==='numbers'||show==='change')&&single(block))return 3;
 return SPAN[show]??WIDE;
}
// The blocks that show something, in the order they are read (depth first): a block's number — what page.show({block}),
// page.enter and a link's "block" name — is its place in this list. For a page without containers that is its place in blocks.
export function placed(blocks:unknown,inside=false):{block:Row;inside:boolean}[]{
 const out:{block:Row;inside:boolean}[]=[];if(!Array.isArray(blocks))return out;
 for(const b of blocks){if(isContainer(b))out.push(...placed(b.blocks,true));else out.push({block:b as Row,inside});}
 return out;
}
export const leaves=(blocks:unknown):Row[]=>placed(blocks).map(x=>x.block);
// The tree as it is answered: each container {show, title?, span?, blocks}, each leaf what `leaf` gives for its number.
// A block carries its width when it sits inside a container, or when the page itself is a grid.
export function shaped(blocks:unknown,leaf:(n:number,b:Row)=>Row,grid:boolean):Row[]{
 let n=0;
 const go=(list:unknown[],inside:boolean):Row[]=>list.map(b=>{const sp=inside||grid?{span:spanOf(b)}:{};
  if(isContainer(b))return {show:String(b.show),...(b.title!==undefined&&b.title!==null&&b.title!==''?{title:b.title}:{}),...sp,blocks:go(b.blocks,true)};
  return {...leaf(n++,b as Row),...sp};});
 return go(Array.isArray(blocks)?blocks:[],false);
}
