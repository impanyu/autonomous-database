// The layers of the platform and who reaches what.
export type Layer='io_in'|'data'|'refine'|'io_out'|'audit'|'work';
export const LAYERS:Layer[]=['io_in','data','refine','io_out','audit','work'];
// Who is calling: the layers it writes, the layers it reads, its name.
export type Caller={writes:string[];sees:string[];by:string;user?:string;seen?:{readers:string[]|null};depth?:number;readonly?:string;task?:string};
// The layers do not reach each other: the data layer is the hub. Two layers face outward, each its own — the source
// layer (io_in: sources, connections, files, what people and programs send) and the presentation layer (io_out: pages,
// components, APIs, answers) — and with the refinery they are the spokes: a spoke reads itself and the data layer, never another spoke. So nothing
// passes from the source layer to the presentation layer, or into an analysis, without having been stored in the data layer first.
// The auditor and the manager (audit, work) are not on the path of the data: they read every layer.
export const SPOKES=['io_in','refine','io_out'];
export const seenFrom=(writes:string[]):string[]=>writes.length&&writes.every(l=>SPOKES.includes(l))?LAYERS.filter(l=>!SPOKES.includes(l)||writes.includes(l)):[...LAYERS];
export const noReach=(layer:string,from:string[])=>'The '+layer+' layer is not reached from '+(from.join(' and ')||'outside')+': layers meet only in the data layer. Read what you need from the data layer, or ask that layer with a message.';
// What a job of a layer may touch: it writes its own layer and reads what its layer reaches; the manager (work) writes every layer.
export function callerFor(layer:Layer,by:string):Caller{const writes=layer==='work'?[...LAYERS]:[layer];return {writes,sees:seenFrom(writes),by};}
