// The console: the platform's page for people. One self-contained page (no build step, nothing fetched from
// elsewhere). It has no power of its own: everything it does is one of the platform's calls — POST /run (the shell),
// POST /call (one method), GET /classes, GET /me — made as the user whose key was entered, so what a person can do
// here is exactly what that user may do. With no agent, this page (or the same calls from a program) is how the
// platform is run: classes, objects, jobs, queues, change records, users.
// The page's script is written without template texts, so it can be kept here as one text.
export const CONSOLE_HTML=String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Autonomous Database</title>
<style>
:root{--s1:#257de0;--s2:#f47230;--s3:#00b894;--s4:#f2a600;--s5:#ee7fac;--s6:#008a17;--bg:#fff;--fg:#16191d;--muted:#667080;--line:#e2e6ec;--soft:#f5f7fa;--accent:#2457d6;--accent2:#12a594;--glow:rgba(36,87,214,.14);--shade:0 1px 2px rgba(16,24,40,.05),0 8px 24px rgba(16,24,40,.06);--bad:#b3261e;--good:#1b7f3b;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root{--s1:#338ced;--s2:#e76624;--s3:#00a888;--s4:#d28e05;--s5:#e24d8b;--s6:#0aac23;--bg:#111316;--fg:#e8eaed;--muted:#98a2ae;--line:#272c33;--soft:#191c20;--accent:#86adff;--accent2:#4fd1c0;--glow:rgba(134,173,255,.16);--shade:0 1px 2px rgba(0,0,0,.4),0 10px 28px rgba(0,0,0,.35);--bad:#ff8a80;--good:#6fd08c}}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bg);color:var(--fg);-webkit-font-smoothing:antialiased}
header{display:flex;gap:12px;align-items:center;padding:10px 20px;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 82%,transparent);backdrop-filter:saturate(1.4) blur(10px)}
.mark{width:22px;height:22px;flex:none;color:var(--accent)}header .brand{display:flex;gap:9px;align-items:center;cursor:pointer;letter-spacing:-.01em}
header b{font-size:15px;white-space:nowrap}header #chat{margin-left:auto}#chat[hidden]+.who{margin-left:auto}.who{color:var(--muted);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:46vw}@media (max-width:560px){header{padding:10px 12px;gap:8px}header .who{max-width:34vw}}
[hidden]{display:none!important}
.entry{display:grid;gap:13px;max-width:620px;padding:18px;border:1px solid var(--line);border-radius:12px;background:var(--bg);box-shadow:var(--shade)}.entry label{display:grid;gap:5px;font-size:12.5px;color:var(--muted)}.entry label.tick{display:flex;gap:8px;align-items:center;color:var(--fg);font-size:14px}.entry input:not([type=checkbox]),.entry select,.entry textarea{width:100%;font-family:inherit;font-size:14.5px;padding:9px 11px;border-radius:8px;color:var(--fg)}.entry input:focus,.entry select:focus,.entry textarea:focus,.quick input:focus{outline:2px solid color-mix(in srgb,var(--accent) 45%,transparent);border-color:var(--accent)}
.told{font-size:13px;color:var(--muted)}form.entry{max-width:640px}.told.bad{color:#c0392b}.quick{display:grid;gap:10px;max-width:760px}.quick .ql{display:flex;gap:8px}.quick .ql input{flex:1;min-width:0;font-size:16px;padding:13px 15px;border-radius:12px;box-shadow:var(--shade)}.quick .ql button{border-radius:12px;padding:0 18px}.quick a{font-size:12.5px;color:var(--muted);cursor:pointer}
.stars{display:flex;gap:2px;align-items:center}.stars button{font-size:30px;line-height:1;background:none;border:0;padding:2px 3px;cursor:pointer;color:var(--line);transition:transform .08s,color .08s}.stars button.on{color:#e6a400}.stars button:hover{transform:scale(1.15)}.stars span{margin-left:10px}
.poll h4,.survey h4,.dif h4{margin:0 0 10px;font-size:16px}.poll .opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;max-width:720px;margin-bottom:8px}.poll .opt{padding:16px 14px;font-size:15px;border:1px solid var(--line);border-radius:12px;background:var(--bg);cursor:pointer;transition:border-color .12s,background .12s,transform .08s}.poll .opt:hover{border-color:var(--accent);transform:translateY(-1px)}.poll .opt.on{background:var(--accent);color:#fff;border-color:var(--accent)}
.sl{display:flex;gap:10px;align-items:center}.sl input{flex:1;accent-color:var(--accent)}.sl .sv{min-width:44px;text-align:right;font-size:18px;font-variant-numeric:tabular-nums}
.survey .pr{height:4px;border-radius:2px;background:var(--soft);overflow:hidden}.survey .pr i{display:block;height:100%;background:var(--accent);transition:width .25s}.survey .q{display:grid;gap:8px;min-height:120px;align-content:start}.survey .q p{margin:0}
.gridt td.ed{padding:0}.gridt td:first-child{white-space:nowrap}
.gridt td.ed input{width:100%;min-width:96px;border:1px solid transparent;border-radius:0;background:transparent;padding:7px 10px;font:inherit;box-shadow:none}.gridt td.ed input.n{text-align:right}.gridt td.ed input:hover{background:var(--soft)}.gridt td.ed input:focus{border-color:var(--accent);background:var(--bg);outline:none}.gridt input.busy{opacity:.6}.gridt input.ok{background:color-mix(in srgb,var(--s3) 16%,transparent)}.gridt input.bad{background:color-mix(in srgb,#c0392b 14%,transparent)}
.chk .ci.pk{justify-content:space-between;align-items:center;cursor:default}.segs{display:flex;gap:4px;align-items:center;flex-wrap:wrap}.seg{padding:5px 11px;font-size:13px;border:1px solid var(--line);border-radius:14px;background:var(--bg);cursor:pointer}.seg.on{background:var(--accent);border-color:var(--accent);color:#fff}.seg:disabled{opacity:.5;cursor:default}.segs .cv{min-width:46px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums}
.faq{max-width:820px}.faq details{border-bottom:1px solid var(--line);padding:4px 0}.faq summary{cursor:pointer;padding:11px 4px;font-weight:600;font-size:15px;list-style:none;display:flex;justify-content:space-between;gap:12px}.faq summary::after{content:'+';color:var(--muted);font-weight:400}.faq details[open] summary::after{content:'−'}.faq .answer{padding:0 4px 12px;color:var(--fg)}
ol.stp{list-style:none;margin:0;padding:0;max-width:720px}.stp li{display:flex;gap:14px;align-items:flex-start;padding:0 0 22px;position:relative}.stp li::before{content:'';position:absolute;left:13px;top:28px;bottom:0;width:2px;background:var(--line)}.stp li:last-child::before{display:none}.stp li.done::before{background:var(--accent)}.stp i{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:12.5px;border:2px solid var(--line);color:var(--muted);background:var(--bg);z-index:1}.stp .done i{background:var(--accent);border-color:var(--accent);color:#fff}.stp .now i{border-color:var(--accent);color:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 18%,transparent)}.stp b{display:block;font-size:14.5px;padding-top:3px}.stp li:not(.done):not(.now) b{color:var(--muted);font-weight:500}.stp small{color:var(--muted)}
.blt{display:grid;gap:10px;max-width:860px}.blt .bl{display:grid;grid-template-columns:minmax(90px,200px) 1fr 64px 52px;gap:12px;align-items:center;font-size:13.5px}.blt .tk{position:relative;height:14px;border-radius:4px;background:var(--soft)}.blt .tk i{position:absolute;left:0;top:3px;bottom:3px;border-radius:0 3px 3px 0;background:var(--s2)}.blt .tk i.ok{background:var(--s1)}.blt .tk u{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--fg)}.blt .vl{text-align:right;font-variant-numeric:tabular-nums}.blt small.up{color:var(--s6)}.blt small.dn{color:#c0392b}
.pth{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:14px}.pth span{color:var(--accent);cursor:pointer}.pth span:hover{text-decoration:underline}.pth i{color:var(--muted);font-style:normal}.fld .fi{display:inline-block;width:18px;color:var(--muted);font-style:normal}.fld .dir .fi{color:var(--s4)}.fld .dir .nm{font-weight:600}.fld .filerow>div>div{display:flex;align-items:baseline;gap:4px}
.qts{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}.qts figure{margin:0;padding:18px 20px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}.qts blockquote{margin:0 0 10px;font-size:16px;line-height:1.5;position:relative;padding-left:16px;border-left:3px solid var(--accent)}.qts figcaption{font-size:13px;color:var(--muted)}.qts figcaption b{color:var(--fg)}
.dif{display:grid;gap:18px;max-width:860px}.dif p{margin:0;line-height:1.65;white-space:pre-wrap}.dif del{background:color-mix(in srgb,#c0392b 16%,transparent);color:#c0392b;text-decoration:line-through}.dif ins{background:color-mix(in srgb,var(--s6) 18%,transparent);text-decoration:none}
.ppl{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.ppl .pp{display:flex;gap:12px;align-items:center;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}.ppl img,.ppl .ini{flex:none;width:46px;height:46px;border-radius:50%;object-fit:cover}.ppl .ini{display:grid;place-items:center;color:#fff;font-weight:600;font-size:15px}.ppl .nm{display:block;font-weight:600}.ppl small{display:block;color:var(--muted);font-size:12.5px}
.cdn{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}.cdn .cd{padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}.cdn .cd>b{font-size:34px;line-height:1;font-variant-numeric:tabular-nums}.cdn .cd>small{margin-left:6px;color:var(--muted)}.cdn .cd.soon>b{color:var(--s2)}.cdn .cd.past{opacity:.6}.cdn .nm{display:block;margin-top:8px;font-weight:600}.cdn .cd div small{color:var(--muted);font-size:12.5px}
@media (max-width:560px){.blt .bl{grid-template-columns:1fr 56px 44px}.blt .bl .nm{grid-column:1/-1}.chk .ci.pk{flex-direction:column;align-items:flex-start;gap:8px}}
.chk{max-width:760px}.chk .ci{display:flex;gap:11px;align-items:flex-start;padding:11px 6px;border-bottom:1px solid var(--line);font-size:14.5px;color:var(--fg);cursor:pointer;border-radius:6px}.chk .ci:hover{background:var(--soft)}.chk .ci input{width:18px;height:18px;margin-top:2px;accent-color:var(--accent);flex:none}.chk .ci b{font-weight:500}.chk .ci small{display:block;color:var(--muted)}.chk .ci.done b{text-decoration:line-through;color:var(--muted)}
.editor{margin-top:10px}.editor .danger{color:#c0392b;border-color:color-mix(in srgb,#c0392b 40%,var(--line))}tr.mine{cursor:pointer}
.drop{border:1.5px dashed var(--line);border-radius:12px;padding:26px 16px;text-align:center;color:var(--muted);cursor:pointer;transition:border-color .12s,background .12s}.drop:hover,.drop.over{border-color:var(--accent);background:var(--glow)}.drop b{display:block;color:var(--fg);font-weight:600;margin-bottom:3px}.drop.has{border-style:solid;border-color:var(--accent)}
.desk{display:grid;grid-template-columns:minmax(140px,200px) 1fr;gap:16px;align-items:start}.desk .dl{border:1px solid var(--line);border-radius:10px;overflow:hidden;max-height:560px;overflow-y:auto}.desk .dl a{display:block;padding:9px 12px;border-bottom:1px solid var(--line);cursor:pointer;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.desk .dl a:last-child{border-bottom:0}.desk .dl a:hover{background:var(--soft)}.desk .dl a.on{background:var(--glow);font-weight:600}.desk .dp{display:grid;gap:10px;min-width:0}.desk .dp textarea{min-height:340px;font-family:inherit;font-size:14.5px;line-height:1.6;padding:14px;border-radius:10px;resize:vertical}.desk .two{display:grid;grid-template-columns:1fr 1fr;gap:14px}.desk .two>.pv{border:1px solid var(--line);border-radius:10px;padding:6px 18px;min-height:340px;max-height:640px;overflow:auto;background:var(--soft)}.desk .two>.pv:empty::before{content:'';display:block}@media(max-width:760px){.desk{grid-template-columns:1fr}.desk .dl{max-height:180px}.desk .two{grid-template-columns:1fr}}nav{display:flex;gap:2px;padding:0 14px;background:var(--bg);border-bottom:1px solid var(--line);flex-wrap:wrap}
nav button{border:0;background:none;color:var(--muted);padding:10px 12px;font:inherit;cursor:pointer;border-bottom:2px solid transparent;transition:color .15s}nav button:hover{color:var(--fg)}
nav button.on{color:var(--fg);border-bottom-color:var(--accent);font-weight:600}
main{padding:22px 20px 60px;max-width:1200px;margin:0 auto;overflow-wrap:anywhere}.hero[hidden]{display:none}main.home>.ask:first-child,.hero[hidden]+.ask{margin-top:26px}main.home h2{font-size:22px;letter-spacing:-.02em;margin:8px 0 4px}
h2{font-size:18px;letter-spacing:-.01em;margin:0 0 10px}h3{font-size:14px;margin:18px 0 6px}
p.note{color:var(--muted);margin:0 0 12px;max-width:80ch}
button.act,input,select,textarea{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:6px 9px}
button.act{cursor:pointer;background:var(--soft);transition:background .15s,border-color .15s,box-shadow .15s}button.act:hover:not(:disabled){border-color:var(--muted)}button.act.primary{background:var(--accent);border-color:var(--accent);color:#fff}button.act.primary:hover:not(:disabled){filter:brightness(1.08)}
input:focus,select:focus,textarea:focus{outline:0;border-color:var(--accent);box-shadow:0 0 0 3px var(--glow)}
button.act.danger{color:var(--bad)}button.act:disabled{opacity:.5;cursor:default}
textarea{width:100%;font-family:var(--mono);font-size:13px;tab-size:2}
pre{font-family:var(--mono);font-size:12.5px;background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:10px;overflow:auto;white-space:pre-wrap;word-break:break-word;margin:8px 0;max-height:420px}
pre.err{color:var(--bad)}
table{border-collapse:separate;border-spacing:0;width:100%;font-size:13px;border:1px solid var(--line);border-radius:10px;overflow:hidden}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;white-space:nowrap;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;background:var(--soft);position:sticky;top:0}tbody tr:hover{background:var(--soft)}tbody tr:last-child td{border-bottom:0}th:first-child,td:first-child{padding-left:12px}td{max-width:340px;overflow:hidden;text-overflow:ellipsis}
tr.pick{cursor:pointer}tr.pick:hover{background:var(--soft)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}.grow{flex:1;min-width:160px}
.cols{display:grid;grid-template-columns:260px 1fr;gap:20px}@media (max-width:800px){.cols{grid-template-columns:1fr}}
.list{border:1px solid var(--line);border-radius:10px;max-height:70vh;overflow:auto}
.list div.h{padding:6px 10px;font-size:12px;color:var(--muted);background:var(--soft);border-bottom:1px solid var(--line);position:sticky;top:0}
.list a{display:block;padding:6px 10px;color:inherit;text-decoration:none;border-bottom:1px solid var(--line);cursor:pointer}
.list a.on{background:var(--soft);font-weight:600}.list a small{color:var(--muted);font-weight:400}
.tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:9px;border:1px solid var(--line);color:var(--muted);margin-left:6px}
label{display:block;font-size:12px;color:var(--muted);margin:8px 0 3px}
.card{border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0}
.ok{color:var(--good)}.bad{color:var(--bad)}.muted{color:var(--muted)}
.said{font-size:12px;color:var(--muted);font-family:var(--mono);margin:6px 0}
#signin{min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(60vw 50vh at 18% 12%,var(--glow),transparent 70%),radial-gradient(50vw 45vh at 88% 92%,color-mix(in srgb,var(--accent2) 14%,transparent),transparent 70%),var(--soft)}#signin[hidden]{display:none}
.door{width:100%;max-width:400px;background:var(--bg);border:1px solid var(--line);border-radius:18px;padding:36px 32px 28px;box-shadow:var(--shade);text-align:center}
.door .mark{width:44px;height:44px;margin:0 auto 14px;display:block}.door h1{font-size:22px;margin:0 0 6px;letter-spacing:-.02em}.door p.note{margin:0 auto 24px;max-width:32ch}
.door .go{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:11px 16px;border-radius:10px;background:var(--accent);color:#fff;font-weight:600;text-decoration:none;transition:filter .15s,transform .15s,box-shadow .15s;box-shadow:0 1px 2px rgba(16,24,40,.2)}.door .go:hover{filter:brightness(1.08);transform:translateY(-1px);box-shadow:0 6px 16px var(--glow)}.door .go svg{width:16px;height:16px}
.door .row input{padding:10px 12px;border-radius:10px}.door .row .act{padding:10px 16px;border-radius:10px}.door small{display:block;margin-top:20px;color:var(--muted);font-size:12px}#signerr:not(:empty){margin-top:14px;font-size:13px}
header .who{cursor:pointer;border:1px solid var(--line);border-radius:16px;padding:4px 12px;background:none;font:inherit;font-size:13px;transition:border-color .15s}header .who:hover{border-color:var(--muted)}header .who.on{border-color:var(--accent);color:var(--fg)}
main.home{max-width:880px}.hero{text-align:center;margin:7vh 0 0}.hero h1{font-size:30px;letter-spacing:-.025em;margin:0 0 6px;background:linear-gradient(100deg,var(--fg) 30%,var(--accent) 75%,var(--accent2));-webkit-background-clip:text;background-clip:text;color:transparent}.hero p{color:var(--muted);margin:0}
.ask{margin:22px 0 26px}.ask input{width:100%;font-size:17px;padding:14px 22px;border-radius:28px;box-shadow:var(--shade);transition:box-shadow .2s,border-color .2s}.ask input:focus{box-shadow:var(--shade),0 0 0 4px var(--glow)}
main.home h3{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:26px 0 10px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}.tile{border:1px solid var(--line);border-radius:12px;padding:14px 16px;cursor:pointer;background:var(--bg);transition:transform .15s,box-shadow .15s,border-color .15s}.grp{margin-bottom:22px}.grp h3 small{color:var(--muted);font-weight:500;font-size:12px}.grp .tiles+.tiles{margin-top:10px}.grp .more{display:inline-block;margin-top:8px;font-size:13px;color:var(--accent);cursor:pointer}.grp .more:hover{text-decoration:underline}.tile:hover{transform:translateY(-2px);box-shadow:var(--shade);border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}
.tile b{display:block;margin-bottom:3px}.tile small{color:var(--muted);line-height:1.4;display:block}.answer{font-size:15px;line-height:1.55}.answer div{white-space:pre-wrap}.answer table{margin:8px 0;font-size:14px}a.back{color:var(--accent);cursor:pointer;font-size:13px}
.fig{margin:6px 0 4px;min-width:0;max-width:100%}.bars{display:grid;grid-template-columns:minmax(80px,max-content) 1fr max-content;gap:5px 10px;align-items:center;font-size:13px}.bars .nm{color:var(--fg);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bars .nm.go{cursor:pointer;color:var(--accent)}.bars .tr{height:14px;display:flex;gap:2px}.bars .tr i{display:block;height:100%;border-radius:0 4px 4px 0;min-width:2px}.bars .vl{color:var(--muted);font-variant-numeric:tabular-nums;text-align:right}.bars .row2{display:contents}.bars .row2:hover .nm{font-weight:600}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin:0 0 8px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.line{position:relative}.line svg{display:block;width:100%;height:auto;overflow:visible}.line .tip{position:absolute;pointer-events:none;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px 9px;font-size:12px;box-shadow:var(--shade);white-space:nowrap;transform:translate(-50%,-110%)}.line .tip[hidden]{display:none}
.nums{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.nums div{border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:linear-gradient(180deg,var(--bg),var(--soft));transition:box-shadow .15s,transform .15s}.nums div:hover{box-shadow:var(--shade);transform:translateY(-1px)}
@media (prefers-reduced-motion:no-preference){.line svg rect.gr{transform-box:fill-box;transform-origin:50% 100%;animation:growY .55s cubic-bezier(.2,.7,.2,1) both}.line svg g.rv{animation:reveal .8s ease-out both}.bars .tr i{transform-origin:0 50%;animation:growX .55s cubic-bezier(.2,.7,.2,1) both}}
@keyframes growY{from{transform:scaleY(0)}}.pie svg path{transition:transform .15s;transform-origin:100px 100px}.pie svg path:hover{transform:scale(1.045)}.line svg rect.gr{transition:opacity .12s}.line svg rect.gr:hover{opacity:.78}@keyframes growX{from{transform:scaleX(0)}}@keyframes reveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(-10px -10px -10px -10px)}}.nums b{display:block;font-size:24px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.nums b.w{font-size:18px;line-height:32px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nums small{color:var(--muted)}
.prose{font-size:15px;line-height:1.6;max-width:76ch}.prose h4{font-size:17px;margin:16px 0 6px;letter-spacing:-.01em}.prose h5{font-size:14px;margin:14px 0 4px}.prose p{margin:0 0 10px}.prose ul{margin:0 0 10px;padding-left:20px}.prose a,td a{color:var(--accent);cursor:pointer;text-decoration:none}.prose a:hover,td a:hover{text-decoration:underline}.prose table{margin:8px 0;font-size:14px}.nm.go,.ct.go,span.go{cursor:pointer;color:var(--accent)}.bars .trs{display:flex;flex-direction:column;gap:2px}.tr.full{display:flex;height:8px;background:var(--soft);border-radius:4px;overflow:hidden}.tr.full i{display:block;height:100%;border-radius:4px}
.pie{display:flex;gap:28px;align-items:center;flex-wrap:wrap}.dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:7px;vertical-align:-1px}
.heat{display:grid;gap:2px;font-size:11px;align-items:center;overflow-x:auto;max-width:100%}.asdata{overflow-x:auto;max-width:100%}.tw{overflow-x:auto;max-width:100%}.heat .hx{color:var(--muted);text-align:center;overflow:hidden;white-space:nowrap}.heat .hy{color:var(--muted);padding-right:8px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}.heat .hc{height:26px;border-radius:4px;background:var(--soft);display:grid;place-items:center;font-variant-numeric:tabular-nums;overflow:hidden}
.gauges{display:flex;flex-wrap:wrap;gap:18px}.gauges>div{text-align:center}.gauges small{display:block;color:var(--muted);font-size:12px}
.funnel>div{display:grid;grid-template-columns:minmax(90px,180px) 1fr max-content;gap:10px;align-items:center;padding:3px 0;font-size:13px}.funnel .ft{display:flex;justify-content:center}@media(max-width:560px){.funnel>div{grid-template-columns:minmax(70px,120px) 1fr}.funnel .vl{grid-column:1/-1}}.funnel .ft i{display:block;height:24px;border-radius:4px;min-width:2px}
@media(max-width:560px){.gantt .gr{grid-template-columns:minmax(70px,36%) 1fr!important}}.gantt .gr{display:grid;grid-template-columns:minmax(90px,200px) 1fr;gap:10px;align-items:center;padding:3px 0;font-size:13px}.gantt .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gantt .gt{position:relative;height:16px;background:color-mix(in srgb,var(--line) 45%,transparent);border-radius:4px}.gantt .gt i{position:absolute;top:2px;bottom:2px;border-radius:4px;min-width:4px}.gantt .gt u{position:absolute;top:-3px;bottom:-3px;width:1px;background:var(--muted)}.gantt .gax{position:relative;height:16px}.gantt .gax small{position:absolute;color:var(--muted);font-size:11px;white-space:nowrap}
.cloud{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;line-height:1.15}.nums .delta{display:block;margin-top:2px}
.sparks>div{display:grid;grid-template-columns:minmax(90px,220px) 160px max-content max-content;gap:12px;align-items:center;padding:4px 0;border-bottom:1px solid var(--line);font-size:13px}
.codeb{font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;word-break:break-word;background:color-mix(in srgb,var(--line) 35%,transparent);border-radius:8px;padding:12px;max-height:480px;overflow:auto;margin:0 0 10px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}.tiles a{display:block;padding:12px 14px;border:1px solid var(--line);border-radius:10px;text-decoration:none;color:inherit}.tiles a:hover{border-color:var(--s1)}.tiles small{display:block;color:var(--muted);margin-top:3px;font-size:12px}
.xt .n,td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}.scrollx{overflow-x:auto}svg .leads{cursor:pointer}
.rank>div{display:grid;grid-template-columns:28px 1fr max-content;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line);font-size:13px}.rank b{color:var(--muted);text-align:right;font-variant-numeric:tabular-nums}.rank .tr{display:flex;height:5px;margin-top:4px}.rank .tr i{border-radius:3px;display:block}.rank .vl,.lst .vl,.prog .vl{color:var(--muted);font-variant-numeric:tabular-nums}.lst .vl{white-space:nowrap;flex:none}
.prog>div{margin:0 0 12px;font-size:13px}.span>div{margin:0 0 12px;font-size:13px}.span .ph{display:flex;justify-content:space-between;gap:12px;margin-bottom:4px}.span .vl{color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap}.span .sp{display:block;position:relative;height:10px;background:var(--soft);border-radius:5px}.span .sp i{position:absolute;top:0;bottom:0;border-radius:5px}.span .sp b{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:var(--fg)}.span .legend{color:var(--muted);font-size:12px}.pyr>div{display:grid;grid-template-columns:1fr minmax(60px,max-content) 1fr;gap:8px;align-items:center;padding:2px 0;font-size:13px}.pyr .hd{color:var(--muted);font-size:12px}.pyr .hd span:first-child{text-align:right}.pyr .nm{text-align:center}.pyr .lf,.pyr .rt{display:flex;align-items:center;gap:6px;min-width:0}.pyr .lf{justify-content:flex-end}.pyr i{display:block;height:16px;min-width:2px}.pyr .lf i{border-radius:4px 0 0 4px}.pyr .rt i{border-radius:0 4px 4px 0}.pyr small{color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap;flex:none}.prog .ph{display:flex;justify-content:space-between;gap:12px;margin-bottom:4px}
.chips{display:flex;gap:6px;flex-wrap:wrap}.chip{border:1px solid var(--line);border-radius:14px;padding:3px 11px;font-size:13px;background:var(--soft)}.chip small{color:var(--muted)}
.lst>div{display:flex;justify-content:space-between;gap:14px;padding:8px 2px;border-bottom:1px solid var(--line);font-size:14px}.lst small,.tline small,.board small,.tile small{display:block;color:var(--muted);font-size:12.5px}
.tile.still{cursor:default}.tile.still:hover{transform:none}.tile .ct{display:block;font-weight:600;margin-bottom:2px}.tile dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 10px;margin:8px 0 0;font-size:12.5px}.tile dt{color:var(--muted)}.tile dd{margin:0;overflow:hidden;text-overflow:ellipsis}
dl.rec{display:grid;grid-template-columns:minmax(120px,max-content) 1fr;gap:0;border:1px solid var(--line);border-radius:10px;overflow:hidden;font-size:14px}dl.rec dt{color:var(--muted);background:var(--soft);padding:7px 12px;border-bottom:1px solid var(--line)}dl.rec dd{margin:0;padding:7px 12px;border-bottom:1px solid var(--line);word-break:break-word}
table.cmp{table-layout:fixed;width:100%}.cmp th{text-transform:none;letter-spacing:0;font-size:13px;color:var(--fg)}
.tline{border-left:2px solid var(--line);margin-left:6px;padding-left:0}.tline>div{position:relative;padding:0 0 14px 18px;font-size:14px}.tline>div:before{content:"";position:absolute;left:-6px;top:5px;width:10px;height:10px;border-radius:50%;background:var(--s1);border:2px solid var(--bg)}.tline time{display:block;color:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}
.cal{display:flex;gap:22px;flex-wrap:wrap}.cal b{font-size:12px;color:var(--muted);display:block;margin-bottom:4px}.grid7{display:grid;grid-template-columns:repeat(7,26px);gap:2px;font-size:11px}.grid7 span{height:26px;display:grid;place-items:center;border-radius:4px}.grid7 .wd{color:var(--muted)}.grid7 .day{background:var(--soft)}
.board{display:flex;gap:12px;overflow-x:auto;align-items:flex-start}.board>div{flex:0 0 220px;background:var(--soft);border-radius:10px;padding:10px}.board h5{margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}.board h5 small{display:inline}.board .bc{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-bottom:6px;font-size:13px}
.media{display:grid;place-items:center;min-height:90px;background:var(--soft);border-radius:10px;color:var(--muted);font-size:13px}.pics figure,.vids figure{margin:0 0 14px}.pics img,.docimg{max-width:100%;border-radius:10px;display:block}.vids{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}.vids video,.docwrap video{width:100%;border-radius:10px;background:#000;display:block}.pics figcaption,.vids figcaption{font-size:12.5px;color:var(--muted);margin-top:4px}
.auds>div{align-items:center}.auds audio{height:36px;max-width:60%}iframe.doc{width:100%;height:72vh;border:1px solid var(--line);border-radius:10px;background:#fff}pre.doctext{max-height:60vh;overflow:auto;background:var(--soft);border-radius:10px;padding:12px 14px;font-size:12.5px;white-space:pre-wrap;word-break:break-word}.docwrap{margin-bottom:16px}.docwrap>b{display:block;margin-bottom:6px}
.lst>.filerow{display:block}.filerow>div:first-child{display:flex;justify-content:space-between;gap:14px;align-items:center}.inview{margin-top:8px}.inview:empty{display:none}
.mapbox{height:440px;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:var(--soft)}.mapcount{color:#fff;font-size:12px;font-weight:600;pointer-events:none;font-variant-numeric:tabular-nums}.maptip{font-size:12.5px;color:#1c1e21}.maptip div{color:#5a6270}.spacebox{position:relative;height:440px;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:var(--bg);cursor:grab}.spacebox canvas{display:block}.spacebox .tip{position:absolute;pointer-events:none;transform:translate(12px,12px)}.geo>details{margin-top:6px}
.msrc summary{cursor:pointer;color:var(--muted);font-size:12.5px}.msrc pre{margin:6px 0}.medit{display:grid;gap:6px;margin:8px 0}.medit textarea.code,textarea.code{font:12.5px ui-monospace,SFMono-Regular,Menlo,monospace;width:100%;box-sizing:border-box}
.sitenav{display:flex;gap:4px 14px;flex-wrap:wrap;align-items:center;border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:6px;font-size:13.5px}.sitenav a{cursor:pointer;color:var(--muted);padding:3px 0;border-bottom:2px solid transparent}.sitenav a:hover{color:var(--fg)}.sitenav a.on{color:var(--fg);border-bottom-color:var(--accent);font-weight:600}.sitenav a.back{margin-right:6px}
th.sortable{cursor:pointer;user-select:none}th.sortable:hover{color:var(--fg)}.leads{cursor:pointer}.leads:hover{background:var(--soft)}.tile.still.leads{cursor:pointer}.tile.still.leads:hover{transform:translateY(-1px);border-color:var(--accent)}.leads:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.seealso{display:flex;gap:6px 8px;flex-wrap:wrap;align-items:center;margin:22px 0 6px;padding-top:12px;border-top:1px solid var(--line);font-size:13px}a.chip.go{cursor:pointer;color:var(--accent);text-decoration:none}a.chip.go:hover{border-color:var(--accent)}a.chip.data{color:var(--muted)}
ul.tree{list-style:none;margin:0;padding-left:18px}.fig>ul.tree{padding-left:0}ul.tree li{margin:0}ul.tree summary{cursor:pointer;list-style-position:outside;margin-left:16px}ul.tree li>.tl{margin-left:16px}.tl{display:inline-flex;gap:10px;align-items:baseline;padding:3px 6px;border-radius:5px;width:calc(100% - 22px)}.tl .vl{margin-left:auto;font-variant-numeric:tabular-nums}
svg.net{width:100%;height:auto;display:block}svg.net .nd{outline:none}svg.net .nd:hover circle,svg.net .nd:focus circle{fill:var(--s2)}svg.net .leads{cursor:pointer}
.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}.gal figure{margin:0}.gal img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px;background:var(--soft);display:block}.gal figcaption{font-size:12.5px;color:var(--muted);margin-top:4px}
.ptabs{display:flex;gap:2px;border-bottom:1px solid var(--line);margin:8px 0 4px;flex-wrap:wrap}.ptabs button{border:0;background:none;font:inherit;color:var(--muted);padding:8px 12px;cursor:pointer;border-bottom:2px solid transparent}.ptabs button.on{color:var(--fg);border-bottom-color:var(--accent);font-weight:600}
.stage{border:1px solid var(--line);border-radius:14px;padding:22px 26px;min-height:52vh;box-shadow:var(--shade);outline:0}.stage h3{font-size:20px!important;text-transform:none!important;letter-spacing:-.01em!important;color:var(--fg)!important;margin-top:0!important}.pslide{display:flex;gap:12px;align-items:center;justify-content:center;margin:12px 0}
details.asdata{margin-top:6px;font-size:12px}details.asdata summary{color:var(--muted);cursor:pointer}label.mk{display:inline-flex;gap:3px;align-items:center;margin:0 10px 0 0;font-size:12px;white-space:nowrap}label.mk input{padding:0;margin:0}h3 a.back{text-transform:none;letter-spacing:0;font-weight:400;margin-left:6px}
.chat .log{max-width:820px;margin:0 auto;padding-bottom:110px}.chat .turn{margin:0 0 22px}.chat .me{margin:0 0 10px auto;max-width:78%;width:fit-content;background:var(--soft);border:1px solid var(--line);border-radius:16px;padding:9px 14px;white-space:pre-wrap}.chat .say{position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;justify-content:center;padding:14px 16px 18px;background:linear-gradient(transparent,var(--bg) 30%)}.chat .say textarea{width:min(780px,100%);font:inherit;font-size:15px;padding:12px 18px;border-radius:22px;resize:none;box-shadow:var(--shade)}
.trail{display:flex;gap:6px;flex-wrap:wrap;margin:-12px 0 18px;justify-content:center}.trail a{max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12.5px;color:var(--muted);border:1px solid var(--line);border-radius:14px;padding:3px 11px;cursor:pointer;transition:border-color .15s,color .15s}.trail a:hover{color:var(--fg);border-color:var(--muted)}.trail a.on{color:var(--fg);border-color:var(--accent);background:var(--glow)}
.made{animation:rise .25s ease-out}.made>.answer{margin:6px 0 4px}.made p.lead{font-size:15px;margin:4px 0 14px;padding:10px 14px;border-left:3px solid var(--accent);background:var(--soft);border-radius:0 8px 8px 0}.made .part{margin-top:6px}.made details{margin-top:22px}@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.making{display:flex;gap:10px;align-items:center;color:var(--muted);margin:26px 0}.making i{width:14px;height:14px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--accent);animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style></head><body>
<div id="signin" hidden><div class="door">
 <svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6"/><path d="M4.5 12v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-6"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>
 <h1>Autonomous Database</h1>
 <div id="bykey"><p class="note" data-l>Enter your key. It stays in this tab only and is sent with each call to this server.</p>
 <div class="row"><input id="key" class="grow" type="password" placeholder="adp_…" autocomplete="off"><button class="act primary" id="enter" data-l>Enter</button></div></div>
 <div id="bysso" hidden><p class="note" data-l>The agent-native data platform. Search it, read it, ask it.</p><a class="go" id="sso" href="/signin"><span id="ssoname" data-l>Sign in</span><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg></a><small data-l>You are sent to your sign-in provider and come straight back. No password is kept here.</small></div>
 <div id="signerr" class="bad"></div>
</div></div>
<div id="app" hidden>
 <header><b id="brand" class="brand"><svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6"/><path d="M4.5 12v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-6"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>Autonomous Database</b><button class="act" id="chat" hidden data-l>Chat</button><button class="who" id="who" title="Your account: what you may see and do here"></button><button class="act" id="leave" data-l>Leave</button></header>
 <nav id="nav"></nav>
 <main id="main"></main>
</div>
<script>
(function(){
'use strict';
var KEY=sessionStorage.getItem('adp_key')||'',ME=null,TAB='accounts',VIEW='home',CLASSES=[];
var $=function(id){return document.getElementById(id)};
// The words of the interface, in the reader's language where it is known (the browser says which); English otherwise.
// Only the interface's own fixed words are put into it: what the data says is shown as it is.
var WORDS={zh:{'This folder is empty.':'这个文件夹是空的。','Activity':'动态','Add a field':'添加字段','Add a method':'添加方法','Add browser':'添加浏览器','Add model':'添加模型','Add outlet':'添加通知出口','Add user':'添加用户','Agents and models':'智能体与模型','Answer':'答复','As a table':'以表格查看','Ask':'提问','Ask an agent':'交给智能体','Browser':'浏览器','Cancel':'取消','Change one of yours…':'修改你的某一条…','Check all':'全部检查','Classes and objects':'类与对象','Click a connection to end it.':'点击一个连接可将其断开。','Click a model to turn it on or off.':'点击模型可启用或停用。','Click a row of yours to change it.':'点击你自己的某一行即可修改。','Connect':'连接','Connect an account':'连接账号','Define':'定义','Define the class':'定义这个类','Delete':'删除','Delete this class':'删除这个类','Download':'下载','Earlier…':'更早…','Edit':'编辑','Fields':'字段','Files':'文件','Files kept':'已保存的文件','Find':'查找','Find sources by words: weather, companies, films …':'按关键词找数据源：天气、公司、电影…','History':'历史','Import the rows':'导入这些行','Its name for people':'给人看的名称','Its page':'它的页面','Jobs':'作业','List':'列表','Looking for the page that answers this…':'正在找能回答这个问题的页面…','Looking…':'查找中…','Made':'已生成','Make pages':'生成页面','Make the job':'创建作业','Methods':'方法','Models':'模型','More':'更多','More details':'更多内容','My accounts':'我的账号','New class':'新建类','New job':'新建作业','New key':'新建密钥','New object':'新建对象','No jobs yet.':'还没有作业。','No source yet.':'还没有数据源。','Not there.':'不存在。','Nothing here.':'这里还没有内容。','Objects':'对象','Open':'打开','Other':'其他','Outlets':'通知出口','Pages':'页面','Pick a class to see its fields, its methods and its objects, or make a new one.':'选择一个类查看它的字段、方法和对象，或新建一个。','Pick a job to see its script and its runs, or make a new one.':'选择一个作业查看它的脚本和运行记录，或新建一个。','Read it':'读取','Ready-made classes':'预置类','Ready-made jobs':'预置作业','Recent runs':'最近的运行','Refresh':'刷新','Related':'相关','Remove':'移除','Run':'运行','Run now':'立即运行','Save':'保存','Script':'脚本','See also':'另见','Send':'发送','Send the file':'上传文件','Share':'共享','Share an account':'共享账号','Shown on pages':'出现在这些页面','Source':'数据源','Sources':'数据源','Take back all keys':'收回全部密钥','The class and its objects, as the database keeps them':'这个类及其对象在数据库中的原样','The key or token the source gave you':'数据源给你的密钥或令牌','The key, shown this once — copy it now:':'密钥只显示这一次，请现在复制：','The language in a few lines':'平台语言速览','The source library':'数据源库','This cannot be drawn here; the rows are below.':'这里无法绘制，数据见下方。','This kind of file is not shown here.':'这种文件无法在此显示。','Total':'合计','Try':'试一下','Try the import':'试导入','Use':'使用','Users':'用户','View':'查看','What it does':'它做什么','What its objects are':'它的对象是什么','What would you like to know?':'你想了解什么？','Who may open them':'谁可以打开','Why (every change names its reason)':'原因（每次修改都要写明原因）','Words to find':'要查找的词','Work':'工作','Shell':'命令行','by meaning':'按语义','by words':'按关键词','calls a day':'每天调用次数','field':'字段','name':'名称','model name':'模型名称','only reads':'只读','runs':'次运行','what it means':'它的含义','what you did or decided':'你做了什么或作了什么决定','what the key is for':'这个密钥的用途','what it does, in a sentence':'一句话说明它做什么','latitude, longitude':'纬度, 经度','one, two, three':'一, 二, 三','← Everything':'← 全部','A value; for a number or a date also a range: >= 6, < 10, 6..7':'填一个值；数字或日期也可填范围：>= 6、< 10、6..7','A job is a stored script of a layer, started by a timer, by a message or by hand. Each run leaves a report.':'作业是某一层里保存的脚本，由定时、消息或手动启动；每次运行都会留下报告。','No source here is asked with a user\'s own account yet.':'这里还没有需要用户自己账号访问的数据源。','What you want done, in plain words. The agent of that layer takes it up.':'用平常的话写下你想做的事，由那一层的智能体接手。','What the agents could not settle themselves. Answer with what you did or decided: the request ends and whoever asked goes on with your answer.':'智能体自己定不了的事。写下你做了什么或决定了什么：请求随即结束，提出者按你的答复继续。','What is waiting, what happened and what went wrong: the queues, how each feed and job last ran, the messages sent, and every change with who made it and why.':'正在等待的、已经发生的和出了问题的：各个队列、每条数据供给和作业最近的运行、发出的消息，以及每一次修改是谁做的、为什么。','Bring a table in from a file (CSV, JSON, JSON lines). The way in keeps the file; the platform reads its columns and writes a class from them; the data layer defines the class and takes the rows in. No model is used.':'从文件（CSV、JSON、JSON lines）导入一张表。输入层保存文件，平台读取各列并据此写出一个类，数据层定义这个类并收下各行。全程不使用模型。','Each is a pipeline for work a layer does again and again. Click one to say what it works on; it becomes an ordinary job of its layer, which you may read and change.':'每一个都是某层反复要做的工作流程。点击其中一个并说明它处理什么，它就成为该层的一个普通作业，可以查看和修改。','Click a piece of work to undo everything it changed (give a reason first).':'点击一项工作可撤销它改动的一切（请先写明原因）。','Click a version to put the object back to it (give a reason first).':'点击某个版本可把对象恢复到该版本（请先写明原因）。','Its keys, by name (the key itself is shown only when made). Choose one in use to take it back.':'它的密钥，按名称列出（密钥本身只在创建时显示）。选择一个在用的即可收回。','A key that reads what the user reads and changes nothing':'只读密钥：能读该用户可读的内容，不能做任何修改','The class written from the columns — read it and change what is not right':'根据各列写出的类——请过目并改正不合适的地方','The definition, in the platform\'s language (edit it freely: add methods here)':'用平台语言写的定义（可自由编辑，方法也加在这里）','An account is yours alone until you say otherwise. A shop, a database or an advertising account that is the business\'s own can be read by named colleagues, or by everyone here.':'账号默认只属于你自己。属于公司的店铺、数据库或广告账号，可以开放给指定同事或这里的所有人读取。','Some sources hold what is yours — your shop, your drive. Connect your account by signing in there, or with the key or token that source gave you. What is kept of it is sealed and is never shown again; among the users of this platform, what is brought in through it is yours alone to read (those who run the platform can read what is kept in it).':'有些数据源里是你自己的东西——你的店铺、你的网盘。到那边登录，或填入对方给你的密钥或令牌，即可连接你的账号。保存下来的凭据是密封的，不会再次显示；在本平台的用户中，经它带进来的数据只有你能读（平台的运行者可以读到平台里保存的内容）。','A source is a place outside that data is asked from; it only knows how to be asked. A feed, written by the data layer, says which class the rows become. Both are objects: make and change them under Classes and objects (source, feed).':'数据源是外部可以取数据的地方，它只知道怎样被询问。数据供给由数据层编写，说明取回的行变成哪个类。两者都是对象：在“类与对象”里创建和修改（source、feed）。','Who may use the platform. admin: every layer. A layer\'s name: works in that layer. member: comes in from outside and gets what it may read. A key is shown once, when it is made.':'谁可以使用平台。admin：所有层。某一层的名字：在该层工作。member：从外部进入，只拿到自己可读的内容。密钥只在创建时显示一次。','Write in the platform\'s language and run it as yourself. Everything the other tabs do can be written here: every form shows the line it runs. Ctrl/⌘ + Enter runs.':'用平台语言书写，并以你自己的身份运行。其他标签页能做的事都可以在这里写出来：每个表单都会显示它实际运行的那一行。Ctrl/⌘ + Enter 运行。','Ask a question and press Enter — or type to search':'输入问题后按回车——或直接输入关键词搜索','Search':'搜索','Ask in your own words: the page that answers is opened, and when there is none it is answered from the data you may read.':'用你自己的话提问：有现成页面就直接打开，没有就根据你可读的数据来回答。','Search the data, or open a page.':'搜索数据，或打开一个页面。','Nothing is open to you here yet.':'这里暂时没有向你开放的内容。','No pages yet. The classes and their objects are under your account (top right); the way out makes pages from them.':'还没有页面。类和对象在右上角你的账号里；输出层会据此生成页面。','Add':'添加','Send':'发送','Drop a file here, or click to choose one':'把文件拖到这里，或点击选择','Choose a file first.':'请先选择文件。','Sending…':'发送中…','Not saved yet':'尚未保存','Show all':'全部显示','Chat':'对话','Next':'下一步','Back':'上一步','This one is needed.':'这一项必填。','Saved.':'已保存。','today':'今天','day to go':'天后','days to go':'天后','day ago':'天前','days ago':'天前','A poll needs choices for its first field.':'投票需要为第一个字段给出选项。','Send':'发送','Say what you want to see, and press Enter':'说出你想看的内容，按回车','Where would you like to go?':'想去哪里？','Say it in your own words: you are taken to the page that shows it.':'用自己的话说：会把你带到显示它的页面。','Closest pages':'最接近的页面','New page':'新页面','Finding the page for this…':'正在找对应的页面…','There is no page for this yet. One is being prepared — come back in a little while; it will also appear here.':'还没有对应的页面，正在准备中——过一会儿再来看；做好后也会出现在这里。','No page shows this yet.':'还没有页面显示这些内容。','Press Enter to be taken to the page that shows this.':'按回车，前往显示它的页面。','The page is not there yet; it will be among the pages when it is made.':'页面还没做好；做好后会出现在页面列表里。','Your sign-in has ended. Sign in again.':'登录已过期，请重新登录。','Ask about the data…':'就数据提问…','Reading the data…':'正在读数据…','Open the page':'打开页面','A page for this is being made; it will be among the pages.':'正在为此制作页面，做好后会出现在页面列表里。','How this was found':'是怎么查到的','Ask about the data':'就数据提问','You are answered from what you may read here: the numbers and names as the data gives them.':'回答只来自你在这里可以读到的数据：数字和名称都以数据为准。','Write here…':'在这里写…','Saving…':'保存中…','Saved.':'已保存。','You may read this; it is not yours to change.':'你可以阅读，但不能修改。','Added.':'已添加。','Kept.':'已保存。','Thank you.':'谢谢。','On the board.':'已发布。','Kept. It is read in a moment.':'已保存，马上为你阅读。','Choose a mark first.':'请先选一个分数。','Delete for good?':'确定删除？','Not open to you.':'未向你开放。','Type or paste, then Enter…':'输入或粘贴，然后按回车…','Paste the address of a page (https://…), then Enter':'粘贴网页地址（https://…），然后按回车','What is to be done? Then Enter…':'要做什么？写完按回车…','Write here, then Enter…':'在这里写，然后按回车…','Enter your key. It stays in this tab only and is sent with each call to this server.':'请输入你的密钥。它只保存在这个标签页里，随每次请求发给本服务器。','Enter':'进入','Leave':'退出','Sign in':'登录','The agent-native data platform. Search it, read it, ask it.':'智能体原生的数据平台：可搜索、可阅读、可提问。','You are sent to your sign-in provider and come straight back. No password is kept here.':'你会跳转到登录服务商，完成后直接回来。这里不保存任何密码。','Your account: what you may see and do here':'你的账号：你在这里能看到和能做的事','Sign in with ':'登录方式：'}};
// (the reader may say which themselves: ?lang=zh in the address, remembered in this browser; ?lang=en goes back)
var ASKED=(/[?&]lang=([a-zA-Z-]{2,10})/.exec(location.search)||[])[1];try{if(ASKED)localStorage.setItem('adp_lang',ASKED);else ASKED=localStorage.getItem('adp_lang')||''}catch(e){}
var LANG=String(ASKED||(navigator.languages&&navigator.languages[0])||navigator.language||'en').toLowerCase().slice(0,2);
function L(s){var d=WORDS[LANG];return d&&Object.prototype.hasOwnProperty.call(d,s)?d[s]:s}
if(WORDS[LANG]){document.documentElement.lang=LANG;Array.prototype.forEach.call(document.querySelectorAll('[data-l]'),function(e){e.textContent=L(e.textContent)});var wb=document.getElementById('who');if(wb)wb.title=L(wb.title)}
// Building elements: text always goes in as text, never as markup.
function el(tag,attrs,kids){var e=document.createElement(tag);attrs=attrs||{};Object.keys(attrs).forEach(function(k){var v=attrs[k];if(v==null||v===false)return;if(k==='on')Object.keys(v).forEach(function(n){e.addEventListener(n,v[n])});else if(k==='text')e.textContent=v;else if(k==='value')e.value=v;else if(k==='checked'||k==='disabled'||k==='hidden')e[k]=!!v;else e.setAttribute(k,v)});
 (kids||[]).forEach(function(c){if(c==null)return;e.appendChild(typeof c==='string'?document.createTextNode(c):c)});return e}
function show(v){if(v===null||v===undefined)return '';if(typeof v==='string'){var d=/^(\d{4}-\d\d-\d\d)T(\d\d:\d\d):\d\d(?:\.\d+)?Z$/.exec(v);return d?(d[2]==='00:00'&&/T00:00:00(?:\.0+)?Z$/.test(v)?d[1]:d[1]+' '+d[2]):v}
 // a number with a long tail is shown shorter (the object itself keeps every digit)
 if(typeof v==='number'&&!Number.isInteger(v))return String(Number(v.toFixed(Math.abs(v)>=100?2:4)));return JSON.stringify(v)}
function pretty(v){return typeof v==='string'?v:JSON.stringify(v,null,2)}
function ask(path,body){return fetch(path,{method:body?'POST':'GET',headers:{'authorization':'Bearer '+KEY,'content-type':'application/json'},body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().then(function(j){j.status=r.status;
  // a key that has ended (one from signing in lasts twelve hours): back to the way in, saying so — not an error on every page
  if(r.status===401&&ME&&path!=='/me'){KEY='';sessionStorage.removeItem('adp_key');ME=null;$('signerr').textContent=L('Your sign-in has ended. Sign in again.');start()}
  return j})})}
// One method of one class. Fails with the platform's own words.
function call(method,args){return ask('/call',{method:method,args:args||{}}).then(function(j){if(!j.ok)throw new Error(j.error||'failed');return j.result})}
function run(source,args){return ask('/run',{source:source,args:args||null})}
function said(text){return el('div',{class:'said',text:'→ '+text})}
function fail(box,e){box.appendChild(el('pre',{class:'err',text:String(e&&e.message||e)}))}
function clear(n){while(n.firstChild)n.removeChild(n.firstChild);return n}
function table(rows,cols,pick,links,sorts,names){var t=el('table');if(!rows.length){return el('p',{class:'muted',text:L('Nothing here.')})}
 cols=cols||Object.keys(rows.reduce(function(a,r){Object.keys(r).forEach(function(k){a[k]=1});return a},{})).slice(0,9);
 // an id that is a random string says nothing to a reader: it is left out when the row has more to show (the row still opens by it)
 if(cols.length>2&&cols.indexOf('id')>=0&&rows.every(function(r){return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(r.id))}))cols=cols.filter(function(c){return c!=='id'});
 var head=function(c){return String(c).replace(/_/g,' ')},plainN=function(c){return /(^|_)(id|year|no|number|code|zip|postcode|lat|lon|lng|latitude|longitude|phone)$/.test(c)};
 var numc={};cols.forEach(function(c){var any=false,all=rows.every(function(r){var v=r[c];if(v===null||v===undefined)return true;any=true;return typeof v==='number'});numc[c]=any&&all});
 t.appendChild(el('tr',{},cols.map(function(c){if(!sorts)return el('th',{class:numc[c]?'n':null,text:head(c)});var on=sorts.by===c?' ↑':sorts.by==='-'+c?' ↓':'';return el('th',{class:'sortable'+(numc[c]?' n':''),title:'Sort by '+head(c),text:head(c)+on,on:{click:function(){sorts.go(sorts.by===c?'-'+c:c)}}})})));
 rows.forEach(function(r){t.appendChild(el('tr',{class:pick?'pick':null,on:pick?{click:function(){pick(r)}}:null},cols.map(function(c){var s=show(r[c]),isN=typeof r[c]==='number'&&isFinite(r[c]);if(isN&&r[c]%1!==0){var av=Math.abs(r[c]);s=av>=1?String(Math.round(r[c]*100)/100):String(Number(r[c].toPrecision(3)))}if(isN&&!plainN(c)&&Math.abs(r[c])>=1000)s=apart(Math.round(r[c]*100)/100);if(names&&names[c]&&names[c][s])s=names[c][s];var go=links&&links[c]&&s!==''?leadOn(links[c],r[c]):null;if(go)return el('td',{},[el('a',{text:s,on:{click:function(e){e.stopPropagation();go()}}})]);
   if(/^https?:\/\/\S+$/.test(s))return el('td',{},[el('a',{text:s.length>60?s.slice(0,60)+'…':s,href:s,target:'_blank',rel:'noopener noreferrer',title:s})]);
   return el('td',{class:isN?'n':null,text:s.length>160?s.slice(0,160)+'…':s,title:isN&&s!==String(r[c])?String(r[c]):s.length>160?s.slice(0,2000):null})})))});return el('div',{class:'tw'},[t])}
function reasonBox(){return el('input',{class:'grow',placeholder:L('Why (every change names its reason)')})}
function needReason(inp){var v=inp.value.trim();if(v.length<3){inp.focus();throw new Error('Say why: every change names its reason.')}return v}

// ── signing in ──
function start(){if(!KEY){$('signin').hidden=false;$('app').hidden=true;
  // where the organization's sign-in is set up, it is the one way in for people (programs keep their keys)
  fetch('/signin/how').then(function(r){return r.json()}).then(function(j){if(j&&j.sign_in){$('bykey').hidden=true;$('bysso').hidden=false;$('ssoname').textContent=L('Sign in with ')+j.sign_in.name}}).catch(function(){});return}
 ask('/me').then(function(j){if(!j.ok){KEY='';sessionStorage.removeItem('adp_key');$('signerr').textContent=j.error||'That key is not accepted.';return start()}
  ME=j;$('signin').hidden=true;$('app').hidden=false;$('who').textContent=String(j.who).replace(/^user:/,'')+' · '+(j.admin?'administrator':j.writes.length?'works in '+j.writes.join(', '):'member');
  // an administrator is told at once that something waits for a person: beside the name, and on the Activity tab
  WHO=$('who').textContent;$('chat').hidden=!j.conversation;waits(0);if(j.admin)call('task.waiting',{}).then(function(r){if(ME===j)waits(r.total||0)}).catch(function(){});
  // sent back from a source after signing in there: complete it as the one who is signed in here
  if(location.pathname==='/connect/back'){var p=new URLSearchParams(location.search);history.replaceState(null,'','/');go('accounts');var box=el('div',{class:'card'});$('main').insertBefore(box,$('main').firstChild);
   if(!p.get('code')||!p.get('state')){box.appendChild(el('pre',{class:'err',text:'The source did not complete the sign-in'+(p.get('error')?': '+p.get('error'):'')+'.'}));return}
   box.appendChild(said('connection.finish({state, code})'));var given={};p.forEach(function(v,k){if(k!=='state'&&k!=='code'&&/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k)&&v.length<=120)given[k]=v});call('connection.finish',{state:p.get('state'),code:p.get('code'),given:given}).then(function(r){box.appendChild(el('div',{text:'Connected: '+r.connected.id+'.'}));}).catch(function(e){fail(box,e)});return}
  home()})
 .catch(function(e){$('signerr').textContent=String(e.message||e)})}
$('enter').addEventListener('click',function(){KEY=$('key').value.trim();sessionStorage.setItem('adp_key',KEY);$('key').value='';$('signerr').textContent='';start()});
$('key').addEventListener('keydown',function(e){if(e.key==='Enter')$('enter').click()});
$('leave').addEventListener('click',function(){KEY='';sessionStorage.removeItem('adp_key');ME=null;start()});
$('brand').addEventListener('click',function(){if(!ME)return;HASHAT='';if(location.hash)history.pushState(null,'',location.pathname+location.search);home()});$('who').addEventListener('click',function(){if(ME){if(VIEW==='account')home();else go(TAB)}});$('chat').addEventListener('click',function(){if(ME)chat()});
// ── the account: everything a person may see and do here, by what they are (a member, one who works in a layer, an administrator) ──
var TABS=[['accounts','My accounts'],['classes','Classes and objects'],['files','Files'],['sources','Sources'],['jobs','Jobs'],['agents','Agents and models'],['activity','Activity'],['users','Users'],['shell','Shell']];
var WAITS=0,WHO='';
function waits(n){WAITS=n;$('who').textContent=WHO+(n?' · '+n+' waiting':'');$('who').title=n?n+' request'+(n===1?'':'s')+' wait'+(n===1?'s':'')+' for an administrator: see Activity':'';if(VIEW==='account')nav()}
function nav(){var n=clear($('nav'));TABS.forEach(function(t){if((t[0]==='users'||t[0]==='agents')&&!ME.admin)return;if((t[0]==='shell'||t[0]==='files'||t[0]==='sources'||t[0]==='jobs')&&!ME.writes.length)return;n.appendChild(el('button',{text:L(t[1])+(t[0]==='activity'&&WAITS?' ('+WAITS+')':''),class:TAB===t[0]?'on':null,on:{click:function(){go(t[0])}}}))})}
function go(tab){VIEW='account';window.onhashchange=function(){if(location.hash!==HASHAT&&fromHash())home()};TAB=tab;if((tab==='shell'||tab==='files'||tab==='sources'||tab==='jobs')&&!ME.writes.length)TAB='accounts';$('nav').hidden=false;$('who').className='who on';nav();var m=clear($('main'));m.className='';({shell:shellTab,files:filesTab,sources:sourcesTab,accounts:accountsTab,classes:classesTab,jobs:jobsTab,agents:agentsTab,activity:activityTab,users:usersTab})[TAB](m)}

// ── the shell ──
var HIST=[];try{HIST=JSON.parse(localStorage.getItem('adp_hist')||'[]')}catch(e){}
function shellTab(m){
 m.appendChild(el('h2',{text:L('Shell')}));
 m.appendChild(el('p',{class:'note',text:L('Write in the platform\'s language and run it as yourself. Everything the other tabs do can be written here: every form shows the line it runs. Ctrl/⌘ + Enter runs.')}));
 var ta=el('textarea',{rows:'12',spellcheck:'false',placeholder:L('return item.list({where: {count: {lt: 5}}}).rows')});ta.value=HIST[0]||'';
 var out=el('div');var go=el('button',{class:'act primary',text:L('Run')});
 var hist=el('select',{},[el('option',{value:'',text:L('Earlier…')})].concat(HIST.map(function(h,i){return el('option',{value:String(i),text:h.replace(/\s+/g,' ').slice(0,90)})})));
 hist.addEventListener('change',function(){if(hist.value!=='')ta.value=HIST[Number(hist.value)]});
 function doRun(){var src=ta.value;if(!src.trim())return;go.disabled=true;clear(out);
  HIST=[src].concat(HIST.filter(function(h){return h!==src})).slice(0,30);try{localStorage.setItem('adp_hist',JSON.stringify(HIST))}catch(e){}
  run(src).then(function(j){go.disabled=false;
   out.appendChild(el('div',{class:'said',text:(j.ok?'done':'not done')+' · '+(j.calls||0)+' calls · '+(j.steps||0)+' steps · '+(j.ms||0)+' ms'+(j.run&&j.calls?' · '+j.run+' (task.undo takes it back)':'')}));
   (j.prints||[]).forEach(function(p){out.appendChild(el('pre',{text:p}))});
   out.appendChild(el('pre',{class:j.ok?null:'err',text:j.ok?pretty(j.result):j.error}))}).catch(function(e){go.disabled=false;fail(out,e)})}
 go.addEventListener('click',doRun);ta.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();doRun()}
  if(e.key==='Tab'){e.preventDefault();var s=ta.selectionStart;ta.value=ta.value.slice(0,s)+'  '+ta.value.slice(ta.selectionEnd);ta.selectionStart=ta.selectionEnd=s+2}});
 m.appendChild(ta);m.appendChild(el('div',{class:'row'},[go,hist]));m.appendChild(out);
 var help=el('details',{},[el('summary',{text:L('The language in a few lines')}),el('pre',{text:
  'class item {                      // a class: fields, then methods\n  @layer data\n  name: text, required, searchable "What it is called"   // marks: required, unique, indexed, searchable, semantic\n  supplier: ref supplier                                  // a relation every item has\n  count: number\n  method take(n) "Take some" {\n    if (n > this.count) { throw "only " + str(this.count) + " left" }\n    return self.update({id: args.id, data: {count: this.count - n}, reason: "taken"})\n  }\n  static method low(under) { return self.list({where: {count: {lt: under}}}).rows }\n}\njob data.restock every 1d { return item.low(5) }      // or: on item.changed\n\nDefine:   class.define({source: "<the text above>", reason: "why"})\nObjects:  new item({id: "bolt", name: "Bolt", count: 40}, "counted")\n          item.get({id: "bolt"}).take(3)      item.list({where: {...}, sort: "-count", limit: 20})\n          item.update({id, data: {...}, reason})   item.delete({id, reason})   item.history({id})\nFind:     item.list({q: "hex bolt"})   item.list({near: "something to hold wood"})   item.related({id: "bolt", depth: 2})\n          new link({from: "item:bolt", to: "item:nut", rel: "fits"}, "they go together")\nThe past: item.list({at: "-1d"})   item.restore({id, version: 2, reason})   task.undo({id, reason})\nMessages: message.send({topic: "item.low", target: "bolt", body: {...}})\nJobs:     job.list({})   job.run({id: "data.restock"})'})]);
 m.appendChild(help)}

// ── classes and objects ──
function loadClasses(){return ask('/classes').then(function(j){if(!j.ok)throw new Error(j.error);CLASSES=j.classes;return j})}
var TYPES=['text','number','date','flag','list','json','ref','place'];
function classesTab(m){
 m.appendChild(el('h2',{text:L('Classes and objects')}));
 var left=el('div'),right=el('div');m.appendChild(el('div',{class:'cols'},[left,right]));
 // classes that come ready-made, with the feeds that fill them
 var lib=el('div');m.appendChild(lib);
 call('class.library',{}).then(function(r){if(!r.total)return;lib.appendChild(el('h3',{text:L('Ready-made classes')}));var out=el('div');
   lib.appendChild(el('div',{class:'muted',text:'Each comes with the sources it needs and the feeds that fill it. '+(ME.admin?'Click one that is not here yet to bring it in with its pages; its feeds then run by themselves.':'An administrator brings one in.')}));
   lib.appendChild(table(r.rows.map(function(x){return {id:x.id,title:x.title,means:x.means,sources:(x.sources||[]).join(', '),feeds:x.feeds,here:x.installed?'yes':''}}),['id','title','means','sources','feeds','here'],function(row){
     if(row.here||!ME.admin)return;out.appendChild(said('class.install({ids: ["'+row.id+'"], pages: "members"})'));call('class.install',{ids:[row.id],pages:'members'}).then(function(){CLASSES=[];go('classes')}).catch(function(e){fail(out,e)})}));lib.appendChild(out)}).catch(function(){});
 function draw(sel){loadClasses().then(function(){clear(left);
  if(ME.writes.length)left.appendChild(el('div',{class:'row'},[el('button',{class:'act primary',text:L('New class'),on:{click:function(){newClass(right,draw)}}})]));
  var box=el('div',{class:'list'});var by={};CLASSES.forEach(function(c){(by[c.layer]=by[c.layer]||[]).push(c)});
  Object.keys(by).sort().forEach(function(l){box.appendChild(el('div',{class:'h',text:l}));by[l].forEach(function(c){
   box.appendChild(el('a',{class:c.class===sel?'on':null,on:{click:function(){draw(c.class);oneClass(right,c.class,draw)}}},[c.class+' ',el('small',{text:c.by==='agent'?'':'· '+c.by})]))})});
  left.appendChild(box)}).catch(function(e){fail(left,e)})}
 if(OPEN_CLASS){var oc=OPEN_CLASS;OPEN_CLASS=null;draw(oc);oneClass(right,oc,draw)}else{draw(null);right.appendChild(el('p',{class:'note',text:L('Pick a class to see its fields, its methods and its objects, or make a new one.')}))}}
function newClass(box,done){clear(box);box.appendChild(el('h3',{text:L('New class')}));
 var name=el('input',{placeholder:L('name (lowercase, underscores)')}),layer=el('select',{},ME.writes.map(function(l){return el('option',{value:l,text:l,selected:l==='data'?'':null})}));
 var title=el('input',{class:'grow',placeholder:L('Its name for people')}),means=el('input',{class:'grow',placeholder:L('What its objects are')}),parent=el('select',{},[el('option',{value:'',text:L('(extends nothing)')})].concat(CLASSES.filter(function(c){return c.by==='agent'}).map(function(c){return el('option',{value:c.class,text:'extends '+c.class})})));
 var fields=el('div'),src=el('textarea',{rows:'9',spellcheck:'false'}),reason=reasonBox(),out=el('div');
 function addField(){var k=el('input',{placeholder:L('field')}),t=el('select',{},TYPES.map(function(x){return el('option',{value:x,text:x})})),r=el('input',{type:'checkbox'}),sr=el('input',{type:'checkbox'}),ix=el('input',{type:'checkbox'}),sm=el('input',{type:'checkbox'}),mn=el('input',{class:'grow',placeholder:L('what it means')});
  var row=el('div',{class:'row'},[k,t,el('label',{style:'margin:0'},[r,' required']),el('label',{style:'margin:0'},[sr,' searchable']),el('label',{style:'margin:0'},[sm,' semantic']),el('label',{style:'margin:0'},[ix,' indexed']),mn,el('button',{class:'act',text:L('×'),on:{click:function(){fields.removeChild(row);text()}}})]);row._v=function(){return {k:k.value.trim(),t:t.value,r:r.checked,s:sr.checked,x:ix.checked,e:sm.checked,m:mn.value.trim()}};
  [k,t,r,sr,ix,sm,mn].forEach(function(i){i.addEventListener('input',text)});fields.appendChild(row)}
 function q(s){return JSON.stringify(s)}
 function text(){var lines=['class '+(name.value.trim()||'name')+(parent.value?' extends '+parent.value:'')+' {','  @layer '+layer.value];
  if(title.value.trim())lines.push('  @title '+q(title.value.trim()));if(means.value.trim())lines.push('  @means '+q(means.value.trim()));
  Array.prototype.forEach.call(fields.children,function(row){var f=row._v();if(f.k)lines.push('  '+f.k+': '+f.t+(f.r?', required':'')+(f.x&&f.t!=='json'&&f.t!=='list'?', indexed':'')+(f.s&&f.t==='text'?', searchable':'')+(f.e&&f.t==='text'?', semantic':'')+(f.m?' '+q(f.m):''))});lines.push('}');src.value=lines.join('\n')}
 [name,layer,title,means,parent].forEach(function(i){i.addEventListener('input',text)});
 box.appendChild(el('div',{class:'row'},[name,layer,parent]));box.appendChild(el('div',{class:'row'},[title,means]));
 box.appendChild(el('label',{text:L('Fields')}));box.appendChild(fields);box.appendChild(el('div',{class:'row'},[el('button',{class:'act',text:L('Add a field'),on:{click:addField}})]));
 box.appendChild(el('label',{text:L('The definition, in the platform\'s language (edit it freely: add methods here)')}));box.appendChild(src);
 box.appendChild(el('div',{class:'row'},[reason,el('button',{class:'act primary',text:L('Define'),on:{click:function(){clear(out);var why;try{why=needReason(reason)}catch(e){return fail(out,e)}
  out.appendChild(said('class.define({source, reason})'));
  call('class.define',{source:src.value,reason:why}).then(function(r){out.appendChild(el('pre',{text:pretty(r)}));if(r&&r.defined&&r.defined.length)done(r.defined[0].class||null)}).catch(function(e){fail(out,e)})}}})]));
 box.appendChild(out);addField();text()}
function oneClass(box,name,redraw){clear(box);ask('/classes?name='+encodeURIComponent(name)).then(function(c){if(!c.ok)throw new Error(c.error);
 box.appendChild(el('h3',{},[c.class,el('span',{class:'tag',text:c.layer}),el('span',{class:'tag',text:c.by==='agent'?'defined here':'the platform\'s'}),el('span',{class:'tag',text:(c.objects==null?'?':c.objects)+' objects'})]));
 if(c.means)box.appendChild(el('p',{class:'note',text:c.means}));
 // The pages that show this class: from the database's view to what readers see.
 if(c.pages&&c.pages.length)box.appendChild(el('div',{class:'seealso'},[el('span',{class:'muted',text:L('Shown on pages')})].concat(c.pages.map(function(pg){return pg.params?el('span',{class:'chip',title:'Opened from a list, with '+pg.params.join(', '),text:(pg.title||pg.id)}):el('a',{class:'chip go',text:pg.title||pg.id,on:{click:function(){location.hash='#/page/'+encodeURIComponent(pg.id);home()}}})}))));
 // Pages for this class, ready-made: the page library says which fit it; one click makes them.
 if(c.by==='agent'&&(ME.admin||ME.writes.indexOf('io_out')>=0)){var pl=el('div',{class:'seealso'}),plo=el('div');box.appendChild(pl);box.appendChild(plo);
  call('page.library',{'class':c.class}).then(function(r){var fit=(r.rows||[]).filter(function(x){return x.fits&&!x.note});if(!fit.length)return;pl.appendChild(el('span',{class:'muted',text:L('Make pages')}));
   var who=el('select',{title:L('Who may open them')},['members','staff','administrators'].map(function(a){return el('option',{value:a,text:'for '+a})}));
   fit.forEach(function(x){pl.appendChild(el('a',{class:'chip go',title:x.title+' — '+x.means,text:x.id==='site'?'the whole set':x.id,on:{click:function(){clear(plo);plo.appendChild(said('page.install({id: "'+x.id+'", params: {class: "'+c.class+'"}, audience: "'+who.value+'"})'));
     call('page.install',{id:x.id,params:{'class':c.class},audience:who.value,reason:'made from the class view'}).then(function(m){plo.appendChild(el('div',{class:'seealso'},[el('span',{class:'muted',text:L('Made')})].concat((m.made||[]).map(function(pg){return pg.params?el('span',{class:'chip',text:pg.id}):el('a',{class:'chip go',text:pg.title||pg.id,on:{click:function(){location.hash='#/page/'+encodeURIComponent(pg.id);home()}}})}))))}).catch(function(e){fail(plo,e)})}}}))});pl.appendChild(who)}).catch(function(){})}
 var canMark=c.by==='agent'&&(ME.writes.indexOf(c.layer)>=0||ME.admin),mo=el('div');
 box.appendChild(el('h3',{text:L('Fields')}));
 // How each field is kept and found: read by all who see the class; changed (class.mark) by those who work in its layer.
 var ft=el('table');ft.appendChild(el('tr',{},['field','type','kept and found','means'].map(function(h){return el('th',{text:h})})));
 c.fields.forEach(function(f){var own=canMark&&f.key!=='id'&&!f.by&&!f.from,texty=f.type==='text'||f.type==='list',flat=f.type!=='json'&&f.type!=='list'&&f.type!=='place';
  var marks=[['required',true],['unique',flat],['indexed',flat],['searchable',texty],['semantic',texty]].filter(function(m){return m[1]&&(own||f[m[0]])});
  var cell=el('td',{},marks.map(function(m){var i=el('input',{type:'checkbox',disabled:own?null:''});i.checked=!!f[m[0]];
    i.addEventListener('change',function(){clear(mo);var a={id:c.class,field:f.key,reason:'changed in the console'};a[m[0]]=i.checked;mo.appendChild(said('class.mark('+JSON.stringify(a)+')'));
     call('class.mark',a).then(function(){oneClass(box,name,redraw)}).catch(function(e){i.checked=!i.checked;fail(mo,e)})});
    return el('label',{class:'mk'},[i,' '+m[0]])}));
  ft.appendChild(el('tr',{},[el('td',{text:f.key}),el('td',{text:f.type+(f.ref?' → '+f.ref:'')}),cell,el('td',{text:f.means||''})]))});
 box.appendChild(ft);if(canMark)box.appendChild(el('div',{class:'muted',text:L('indexed: filtered and sorted by fast · searchable: found by whole words, best match first · semantic: found by meaning, when a model serves embed. Any text is found by the words inside it without a mark.')}));box.appendChild(mo);
 // The methods: the platform's own with what they do; those written in the platform's language with their text as well,
 // which whoever works in the class's layer may change here (class.method).
 if(c.actions&&c.actions.length||canMark){box.appendChild(el('h3',{text:L('Methods')}));var mt=el('table'),mm=el('div');mt.appendChild(el('tr',{},['method','on','does','written in'].map(function(h){return el('th',{text:h})})));
  var editor=function(a){var isNew=!a,nm=el('input',{placeholder:L('name'),value:a?a.action:'',disabled:a?'':null}),pr=el('input',{placeholder:L('parameters, e.g. by_m, note'),value:a?(a.params||[]).join(', '):''}),ds=el('input',{placeholder:L('what it does, in a sentence'),value:a?a.does||'':''}),stc=el('input',{type:'checkbox'}),ta=el('textarea',{class:'code',rows:'8',spellcheck:'false'}),why=reasonBox(),o=el('div');
   stc.checked=!!(a&&a['static']);ta.value=a?a.script||'':'';
   var save=function(remove){clear(o);try{var args={id:c.class,name:nm.value.trim(),reason:needReason(why)};if(remove)args.remove=true;else{args.script=ta.value;args.means=ds.value;args.params=pr.value.split(',').map(function(x){return x.trim()}).filter(Boolean);args['static']=stc.checked}
     o.appendChild(said('class.method({id: "'+c.class+'", name: "'+args.name+'"'+(remove?', remove: true':', script, means, params')+', reason})'));call('class.method',args).then(function(){oneClass(box,name,redraw)}).catch(function(e){fail(o,e)})}catch(e){fail(o,e)}};
   return el('div',{class:'medit'},[el('div',{class:'row'},[nm,pr,el('label',{class:'mk'},[stc,' on the whole class'])]),ds,ta,el('div',{class:'row'},[why,el('button',{class:'act',text:isNew?'Add the method':'Save',on:{click:function(){save(false)}}}),a?el('button',{class:'act danger',text:L('Remove'),on:{click:function(){save(true)}}}):null]),o])};
  (c.actions||[]).forEach(function(a){var lib=a.by==='method',mine=lib&&canMark&&!a.inherited,sig=c.class+'.'+a.action+(lib?'('+(a.params||[]).join(', ')+')':'');
   mt.appendChild(el('tr',{},[el('td',{text:sig}),el('td',{text:a.on}),el('td',{text:a.does||''}),el('td',{text:lib?(a.inherited?'the platform\'s language (inherited)':'the platform\'s language'):'native'})]));
   if(lib){var det=el('details',{class:'msrc'},[el('summary',{text:L('Source')}),el('pre',{class:'doctext',text:a.script||''})]);if(mine){var eb=el('div');det.appendChild(el('button',{class:'act',text:L('Edit'),on:{click:function(){clear(eb).appendChild(editor(a))}}}));det.appendChild(eb)}
    mt.appendChild(el('tr',{},[el('td',{colspan:'4'},[det])]))}});
  box.appendChild(mt);if(canMark){var nb=el('div');box.appendChild(el('button',{class:'act',text:L('Add a method'),on:{click:function(){clear(nb).appendChild(editor(null))}}}));box.appendChild(nb)}box.appendChild(mm)}
 var canWrite=ME.writes.indexOf(c.layer)>=0||ME.admin;
 if(c.by==='agent'&&canWrite){var why=reasonBox(),o2=el('div');box.appendChild(el('div',{class:'row'},[why,el('button',{class:'act danger',text:L('Delete this class'),on:{click:function(){clear(o2);try{var w=needReason(why);o2.appendChild(said('class.delete({id: "'+c.class+'", reason})'));call('class.delete',{id:c.class,reason:w}).then(function(){redraw(null);clear(box)}).catch(function(e){fail(o2,e)})}catch(e){fail(o2,e)}}}})]));box.appendChild(o2)}
 objects(box,c,canWrite)}).catch(function(e){fail(box,e)})}
function objects(box,c,canWrite){box.appendChild(el('h3',{text:L('Objects')}));
 var semantic=c.fields.some(function(f){return f.semantic});
 var q=el('input',{placeholder:semantic?'words, or a meaning':'words',style:'width:170px'}),how=el('select',{},[el('option',{value:'q',text:L('by words')})].concat(semantic?[el('option',{value:'near',text:L('by meaning')})]:[]));
 var where=el('input',{class:'grow',placeholder:L('where, as JSON: {"count": {"lt": 5}}')}),sort=el('input',{placeholder:L('sort: -updated_at'),style:'width:150px'}),at=el('input',{placeholder:L('as of: -1d or a date'),style:'width:150px'}),lst=el('div'),one=el('div');
 function load(){clear(lst);clear(one);var a={limit:50};try{if(where.value.trim())a.where=JSON.parse(where.value)}catch(e){return fail(lst,'where is not JSON: '+e.message)}
  if(q.value.trim())a[how.value]=q.value.trim();
  if(sort.value.trim())a.sort=sort.value.trim();if(at.value.trim())a.at=at.value.trim();
  lst.appendChild(said(c.class+'.list('+JSON.stringify(a)+')'));
  call(c.class+'.list',a).then(function(r){if(r.note)lst.appendChild(el('div',{class:'muted',text:r.note}));lst.appendChild(table(r.rows||[],null,function(row){edit(row)}));if(r.more)lst.appendChild(el('div',{class:'muted',text:'More: '+r.more}))}).catch(function(e){fail(lst,e)})}
 function form(row){var inputs={},wrap=el('div');c.fields.forEach(function(f){if(f.key==='id'&&row)return;if(f.by)return;
   var v=row?row[f.key]:undefined,i;
   if(f.type==='flag'){i=el('select',{},[['','(not set)'],['true','yes'],['false','no']].map(function(o){return el('option',{value:o[0],text:o[1]})}));i.value=v===true?'true':v===false?'false':''}
   else if(f.type==='json'||f.type==='list'){i=el('textarea',{rows:'2'});i.value=v===undefined||v===null?'':JSON.stringify(v)}
   else{i=el('input',{type:f.type==='number'?'number':'text',step:'any'});i.value=v===undefined||v===null?'':String(v)}
   i.style.width='100%';inputs[f.key]=[f,i];wrap.appendChild(el('label',{text:f.key+' · '+f.type+(f.required?' · required':'')+(f.means?' — '+f.means:'')}));wrap.appendChild(i)});
  wrap._data=function(){var d={},id;Object.keys(inputs).forEach(function(k){var f=inputs[k][0],s=inputs[k][1].value;if(k==='id'){id=s.trim()||undefined;return}
    if(s===''){if(row&&row[k]!==undefined&&row[k]!==null)d[k]=null;return}
    d[k]=f.type==='number'?Number(s):f.type==='flag'?s==='true':(f.type==='json'||f.type==='list')?JSON.parse(s):s});return {id:id,data:d}};return wrap}
 function edit(row){clear(one);var card=el('div',{class:'card'});one.appendChild(card);var f=form(row),why=reasonBox(),out=el('div');
  card.appendChild(el('h3',{text:row?c.class+' '+row.id+(row.version?' · version '+row.version:''):'New '+c.class}));
  // from the database's view of one object to the page readers see of it
  if(row){var its=(c.pages||[]).filter(function(pg){return pg.of});if(its.length)card.appendChild(el('div',{class:'seealso',style:'margin-top:0;border-top:0;padding-top:0'},[el('span',{class:'muted',text:L('Its page')})].concat(its.map(function(pg){return el('a',{class:'chip go',text:pg.title||pg.id,on:{click:function(){location.hash='#/page/'+encodeURIComponent(pg.id)+'?'+encodeURIComponent(pg.of)+'='+encodeURIComponent(row.id);home()}}})}))))}
  card.appendChild(f);
  var acts=[why];
  if(canWrite){acts.push(el('button',{class:'act primary',text:row?'Save':'Create',on:{click:function(){clear(out);try{var w=needReason(why),v=f._data();
     var a=row?{id:row.id,data:v.data,reason:w}:{id:v.id,data:v.data,reason:w};out.appendChild(said(c.class+(row?'.update(':'.create(')+JSON.stringify(a)+')'));
     call(c.class+(row?'.update':'.create'),a).then(function(r){out.appendChild(el('pre',{text:pretty(r)}));load()}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}}));
   if(row)acts.push(el('button',{class:'act danger',text:L('Delete'),on:{click:function(){clear(out);try{var w=needReason(why);out.appendChild(said(c.class+'.delete({id: "'+row.id+'", reason})'));call(c.class+'.delete',{id:row.id,reason:w}).then(function(){load()}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}}))}
  if(row)acts.push(el('button',{class:'act',text:L('History'),on:{click:function(){clear(out);out.appendChild(said(c.class+'.history({id: "'+row.id+'"})'));call(c.class+'.history',{id:row.id}).then(function(h){
     out.appendChild(table((h.versions||[]).map(function(v){return {version:v.version,action:v.action,by:v.by,reason:v.reason,at:v.at,changes:v.changes}}),['version','action','by','reason','at','changes'],canWrite?function(v){try{var w=needReason(why);out.appendChild(said(c.class+'.restore({id, version: '+v.version+', reason})'));call(c.class+'.restore',{id:row.id,version:v.version,reason:w}).then(function(){load()}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}:null));
     if(canWrite)out.appendChild(el('div',{class:'muted',text:L('Click a version to put the object back to it (give a reason first).')}))}).catch(function(e){fail(out,e)})}}}));
  if(row)acts.push(el('button',{class:'act',text:L('Related'),on:{click:function(){clear(out);out.appendChild(said(c.class+'.related({id: "'+row.id+'", depth: 2})'));call(c.class+'.related',{id:row.id,depth:2}).then(function(r){
     out.appendChild(table((r.rows||[]).map(function(x){return {object:x['class']+':'+x.id,how:x.direction==='out'?'this → '+x.rel:x.rel+' → this',steps:x.depth,through:x.depth>1?x.via:''}}),['object','how','steps','through']))}).catch(function(e){fail(out,e)})}}}));
  card.appendChild(el('div',{class:'row'},acts));card.appendChild(out)}
 q.addEventListener('keydown',function(e){if(e.key==='Enter')load()});
 var bar=[q,how,where,sort,at,el('button',{class:'act',text:L('List'),on:{click:load}})];if(canWrite&&c.general&&c.general.write)bar.push(el('button',{class:'act primary',text:L('New object'),on:{click:function(){edit(null)}}}));
 box.appendChild(el('div',{class:'row'},bar));box.appendChild(lst);box.appendChild(one);load()}

// ── files ──
function filesTab(m){m.appendChild(el('h2',{text:L('Files')}));
 m.appendChild(el('p',{class:'note',text:L('Bring a table in from a file (CSV, JSON, JSON lines). The way in keeps the file; the platform reads its columns and writes a class from them; the data layer defines the class and takes the rows in. No model is used.')}));
 var pick=el('input',{type:'file',accept:'.csv,.tsv,.txt,.json,.jsonl,.ndjson'}),out=el('div'),lst=el('div');
 function list(){clear(lst);call('file.list',{sort:'-updated_at',limit:50}).then(function(r){lst.appendChild(el('h3',{text:L('Files kept')}));lst.appendChild(table((r.rows||[]).map(function(x){return {id:x.id,name:x.name,format:x.format||'',rows:x.rows,size:x.size,updated_at:x.updated_at}}),['id','name','format','rows','size','updated_at'],function(x){inspect(x.id)}))}).catch(function(e){fail(lst,e)})}
 function inspect(id){clear(out);var cls=el('input',{placeholder:L('class name (optional)')}),box=el('div');out.appendChild(el('div',{class:'row'},[el('b',{text:id}),cls,el('button',{class:'act',text:L('Read it'),on:{click:go}})]));out.appendChild(box);
  function go(){clear(box);var a={id:id};if(cls.value.trim())a['class']=cls.value.trim();box.appendChild(said('file.inspect('+JSON.stringify(a)+')'));
   call('file.inspect',a).then(function(r){
    box.appendChild(el('div',{class:'muted',text:r.rows+' rows · '+r.format+(r.separator?' · separated by '+r.separator:'')+' · '+r.key_note}));
    box.appendChild(table(r.columns.map(function(c){return {column:c.key,type:c.type,filled:c.filled+' of '+r.rows,different:c.distinct,sample:c.sample}}),['column','type','filled','different','sample']));
    var src=el('textarea',{rows:String(Math.min(18,r.columns.length+5)),spellcheck:'false'});src.value=r.definition;var why=reasonBox(),res=el('div');
    box.appendChild(el('label',{text:L('The class written from the columns — read it and change what is not right')}));box.appendChild(src);
    function name(){var mm=/class\s+([a-z][a-z0-9_]*)/.exec(src.value);return mm?mm[1]:''}
    box.appendChild(el('div',{class:'row'},[why,
     el('button',{class:'act primary',text:L('Define the class'),on:{click:function(){clear(res);try{var w=needReason(why);res.appendChild(said('class.define({source, reason})'));call('class.define',{source:src.value,reason:w}).then(function(x){res.appendChild(el('pre',{text:pretty(x)}))}).catch(function(e){fail(res,e)})}catch(e){fail(res,e)}}}}),
     el('button',{class:'act',text:L('Try the import'),on:{click:function(){imp(true)}}}),el('button',{class:'act primary',text:L('Import the rows'),on:{click:function(){imp(false)}}})]));box.appendChild(res);
    function imp(dry){clear(res);try{var w=needReason(why),n=name();if(!n)throw new Error('The definition names no class.');var a2={file:id,reason:w};if(dry)a2.dry=true;res.appendChild(said(n+'.import('+JSON.stringify(a2)+')'));call(n+'.import',a2).then(function(x){res.appendChild(el('pre',{text:pretty(x)}))}).catch(function(e){fail(res,e)})}catch(e){fail(res,e)}}
   }).catch(function(e){fail(box,e)})}
  go()}
 var send=el('button',{class:'act primary',text:L('Send the file'),on:{click:function(){var fl=pick.files&&pick.files[0];if(!fl)return;clear(out);out.appendChild(said('POST /files?name='+fl.name));
  fetch('/files?name='+encodeURIComponent(fl.name),{method:'POST',headers:{authorization:'Bearer '+KEY},body:fl}).then(function(r){return r.json()}).then(function(j){if(!j.ok)throw new Error(j.error);list();inspect(j.file.id)}).catch(function(e){fail(out,e)})}}});
 m.appendChild(el('div',{class:'row'},[pick,send]));m.appendChild(out);m.appendChild(lst);list()}

// ── sources and feeds ──
function sourcesTab(m){m.appendChild(el('h2',{text:L('Sources')}));
 m.appendChild(el('p',{class:'note',text:L('A source is a place outside that data is asked from; it only knows how to be asked. A feed, written by the data layer, says which class the rows become. Both are objects: make and change them under Classes and objects (source, feed).')}));
 var left=el('div'),right=el('div');m.appendChild(el('div',{class:'cols'},[left,right]));
 function feeds(box,src){call('feed.list',src?{where:{source:src},limit:200}:{limit:200}).then(function(r){return call('feed.state',{}).then(function(st){var by={};(st.rows||[]).forEach(function(x){by[x.feed]=x});
   box.appendChild(el('h3',{text:src?'Feeds from this source':'Feeds'}));var out=el('div');
   box.appendChild(table((r.rows||[]).map(function(x){var l=by[x.id];return {id:x.id,'class':x['class'],from:x.source+'.'+x.operation,every:x.every||'by hand',status:x.status||'on',last:l?String(l.at).slice(0,16).replace('T',' ')+(l.ok?'':' · failed'):'never'}}),['id','class','from','every','status','last'],
    function(row){clear(out);var why=reasonBox();out.appendChild(el('div',{class:'row'},[el('b',{text:row.id}),why,
     el('button',{class:'act',text:L('Try'),on:{click:function(){run(true)}}}),el('button',{class:'act primary',text:L('Run now'),on:{click:function(){run(false)}}})]));var res=el('div');out.appendChild(res);
     function run(dry){clear(res);var a={id:row.id};if(dry)a.dry=true;if(why.value.trim())a.reason=why.value.trim();res.appendChild(said('feed.run('+JSON.stringify(a)+')'));call('feed.run',a).then(function(x){res.appendChild(el('pre',{text:pretty(x)}))}).catch(function(e){fail(res,e)})}
     if(by[row.id])out.appendChild(el('pre',{text:'last run: '+pretty(by[row.id].result)}))}));
   box.appendChild(out)})}).catch(function(e){fail(box,e)})}
 function show(sid){clear(right);call('source.get',{id:sid}).then(function(x){
   right.appendChild(el('h3',{text:(x.title||x.id)+' · '+(x.status||'trial')}));
   right.appendChild(el('div',{class:'muted',text:x.base+(x.licence?' · licence: '+x.licence:' · no licence said yet')+(x.per_user?' · asked with a user\'s own account':x.key_name?' · key: '+x.key_name:'')}));
   var conn=x.per_user?el('input',{placeholder:'connection, e.g. '+sid+'.<user>'}):null;
   var ops=x.operations||{},names=Object.keys(ops).sort();
   right.appendChild(table(names.map(function(n){var o=ops[n];return {operation:n,path:o.path,parameters:(o.params||[]).map(function(p){return p.name+(p.required?'*':'')}).join(', '),means:o.means||''}}),['operation','path','parameters','means']));
   if(names.length){var op=el('select',{},names.map(function(n){return el('option',{value:n,text:n})})),ps=el('input',{class:'grow',placeholder:L('parameters, as JSON: {"year": 2026}')}),res=el('div');
    right.appendChild(el('div',{class:'row'},[op,ps].concat(conn?[conn]:[]).concat([el('button',{class:'act primary',text:L('Ask'),on:{click:function(){clear(res);try{var a={id:sid,operation:op.value,limit:20};if(ps.value.trim())a.params=JSON.parse(ps.value);if(conn&&conn.value.trim())a.connection=conn.value.trim();
      res.appendChild(said('source.ask('+JSON.stringify(a)+')'));call('source.ask',a).then(function(r){res.appendChild(el('div',{class:'muted',text:r.total+' rows · '+r.url+(r.cached?' · from a moment ago':'')}));
       res.appendChild(table(r.columns.map(function(c){return {column:c.key,type:c.type,filled:c.filled}}),['column','type','filled']));res.appendChild(table(r.rows.map(function(w){var o={};Object.keys(w).slice(0,8).forEach(function(k){o[k]=typeof w[k]==='object'&&w[k]!==null?JSON.stringify(w[k]):w[k]});return o})))}).catch(function(e){fail(res,e)})}catch(e){fail(res,e)}}}}),
     el('button',{class:'act',text:L('Check all'),on:{click:function(){clear(res);res.appendChild(said('source.check({id: "'+sid+'"})'));call('source.check',{id:sid}).then(function(r){res.appendChild(table(r.operations.map(function(o){return {operation:o.operation,asked:o.asked?'yes':'no',ok:o.asked?(o.ok?'yes':'no'):'',rows:o.rows==null?'':o.rows,note:o.problem||o.why||''}}),['operation','asked','ok','rows','note']))}).catch(function(e){fail(res,e)})}}})])));
    right.appendChild(res)}
   var fb=el('div');right.appendChild(fb);feeds(fb,sid)}).catch(function(e){fail(right,e)})}
 // what the installed library offers, found by words and brought in with a click
 var lib=el('div');m.appendChild(lib);
 (function(){lib.appendChild(el('h3',{text:L('The source library')}));var q=el('input',{class:'grow',placeholder:L('Find sources by words: weather, companies, films …')}),out=el('div');
  function find(){clear(out);call('source.library',{q:q.value.trim(),limit:40}).then(function(r){if(!r.total){out.appendChild(el('p',{class:'muted',text:q.value.trim()?'Nothing in the library matches.':'No source library is installed with this platform.'}));return}
    out.appendChild(el('div',{class:'muted',text:r.total+' in the library'+(r.more?', the first 40 shown':'')+'. Click one that is not here yet to bring it in (on trial).'}));
    out.appendChild(table(r.rows.map(function(x){return {id:x.id,title:x.title,licence:x.licence||'',key:x.key||'',operations:(x.operations||[]).length,here:x.installed?'yes':''}}),['id','title','licence','key','operations','here'],function(row){
      if(row.here)return;out.appendChild(said('source.install({ids: ["'+row.id+'"]})'));call('source.install',{ids:[row.id]}).then(function(){go('sources')}).catch(function(e){fail(out,e)})}))}).catch(function(e){fail(out,e)})}
  q.addEventListener('keydown',function(e){if(e.key==='Enter')find()});lib.appendChild(el('div',{class:'row'},[q,el('button',{class:'act',text:L('Find'),on:{click:find}})]));lib.appendChild(out);find()})();
 call('source.list',{limit:500,sort:'id'}).then(function(r){
   if(!(r.rows||[]).length){left.appendChild(el('p',{class:'muted',text:L('No source yet.')}));feeds(right,'');return}
   left.appendChild(table(r.rows.map(function(x){return {id:x.id,status:x.status||'trial',operations:Object.keys(x.operations||{}).length}}),['id','status','operations'],function(row){show(row.id)}));feeds(right,'')}).catch(function(e){fail(left,e)})}

// ── a person's own accounts at sources asked per user ──
function accountsTab(m){m.appendChild(el('h2',{text:L('My accounts')}));
 m.appendChild(el('p',{class:'note',text:L('Some sources hold what is yours — your shop, your drive. Connect your account by signing in there, or with the key or token that source gave you. What is kept of it is sealed and is never shown again; among the users of this platform, what is brought in through it is yours alone to read (those who run the platform can read what is kept in it).')}));
 var list=el('div'),form=el('div');m.appendChild(list);m.appendChild(form);
 function load(){clear(list);clear(form);call('connection.mine',{}).then(function(r){
   list.appendChild(table((r.rows||[]).map(function(x){return {id:x.id,source:x.source,user:x.user,settings:JSON.stringify(x.settings||{}),shared:x.shared_with?(x.shared_with==='everyone'?'everyone':x.shared_with.join(', ')):'',status:x.status,since:String(x.connected_at||'').slice(0,10)}}),['id','source','user','settings','shared','status','since'],function(row){
     if(row.status!=='on')return;if(!confirm('End the connection '+row.id+'? Its key is thrown away; what was brought in stays.'))return;call('connection.disconnect',{id:row.id}).then(load).catch(function(e){fail(list,e)})}));
   if((r.rows||[]).some(function(x){return x.status==='on'}))list.appendChild(el('p',{class:'muted',text:L('Click a connection to end it.')}));
   var live=(r.rows||[]).filter(function(x){return x.status==='on'&&x.user===String(ME&&ME.who||'').replace(/^user:/,'')});
   if(live.length){var sc=el('select',{},live.map(function(x){return el('option',{value:x.id,text:x.id})})),sw=el('input',{class:'grow',placeholder:L('who else reads it: user ids with commas, or everyone (empty: you alone)')}),sr=el('div');
    list.appendChild(el('h3',{text:L('Share an account')}));list.appendChild(el('p',{class:'note',text:L('An account is yours alone until you say otherwise. A shop, a database or an advertising account that is the business\'s own can be read by named colleagues, or by everyone here.')}));
    list.appendChild(el('div',{class:'row'},[sc,sw,el('button',{class:'act',text:L('Share'),on:{click:function(){clear(sr);var v=sw.value.trim(),w=v==='everyone'?'everyone':v?v.split(',').map(function(x){return x.trim()}).filter(Boolean):[];
      sr.appendChild(said('connection.share({id: "'+sc.value+'", with: '+JSON.stringify(w)+'})'));call('connection.share',{id:sc.value,with:w}).then(function(x){sr.appendChild(el('p',{class:'muted',text:x.note||'Done.'}))}).catch(function(e){fail(sr,e)})}}})]));list.appendChild(sr)}
   var off=r.offered||[];form.appendChild(el('h3',{text:L('Connect an account')}));
   if(!off.length){form.appendChild(el('p',{class:'muted',text:L('No source here is asked with a user\'s own account yet.')}));return}
   var src=el('select',{},off.map(function(s){return el('option',{value:s.id,text:s.title+' ('+s.id+')'})})),sets=el('span'),key=el('input',{type:'password',class:'grow',placeholder:L('The key or token the source gave you'),autocomplete:'off'}),res=el('div');
   function needs(){clear(sets);var s=off.filter(function(x){return x.id===src.value})[0];key.style.display=s&&s.sign_in?'none':'';(s?s.needs:[]).forEach(function(n){var opt=n.slice(-1)==='?',name=opt?n.slice(0,-1):n;sets.appendChild(el('input',{placeholder:name+(opt?' (optional)':''),'data-name':name}))})}
   src.addEventListener('change',needs);needs();
   form.appendChild(el('div',{class:'row'},[src,sets,key,el('button',{class:'act primary',text:L('Connect'),on:{click:function(){clear(res);var st={};Array.prototype.forEach.call(sets.querySelectorAll('input'),function(i){if(i.value.trim())st[i.getAttribute('data-name')]=i.value.trim()});
     var chosen=off.filter(function(x){return x.id===src.value})[0];if(chosen&&chosen.sign_in){res.appendChild(said('connection.begin({source: "'+src.value+'"})'));call('connection.begin',{source:src.value,settings:st}).then(function(r){res.appendChild(el('p',{},[el('a',{href:r.visit,target:'_self',rel:'noopener',text:'Sign in at '+chosen.title}),el('span',{class:'muted',text:L(' — then come back and open this tab again.')})]))}).catch(function(e){fail(res,e)});return}
     var secret=key.value;key.value='';res.appendChild(said('connection.connect({source: "'+src.value+'", settings: '+JSON.stringify(st)+', secret: …})'));
     call('connection.connect',{source:src.value,settings:st,secret:secret}).then(load).catch(function(e){fail(res,e)})}}})]));form.appendChild(res)}).catch(function(e){fail(list,e)})}
 load()}

// ── jobs ──
// Pages: what the way out shows people. A block is drawn as a table; where it allows, the reader searches and narrows it.
// ── the front: one box, and under it what there is to read ──
// A page, drawn into a box: its blocks, each one searched and narrowed where the page lets it be.

// ── what a page's blocks are drawn as: words, numbers that stand alone, a chart, a table ──
var GO_PAGE=null,HASHAT='',OPEN_CLASS=null;   // set by the front page: opens a page, narrowed
function fmt(v){if(typeof v!=='number')return show(v);var a=Math.abs(v);return a>=1e12?(v/1e12).toFixed(a>=1e13?0:1)+'T':a>=1e9?(v/1e9).toFixed(a>=1e10?0:1)+'B':a>=1e6?(v/1e6).toFixed(a>=1e7?0:1)+'M':a>=1e4?(v/1e3).toFixed(0)+'K':a>0&&a<1?String(Number(v.toPrecision(3))):apart(Math.round(v*100)/100)}
// A number with its thousands apart — but not a whole number that reads as a year.
function apart(n,always){return Math.abs(n)<1000||(!always&&n%1===0&&n>=1500&&n<=2200)?String(n):n.toLocaleString('en',{maximumFractionDigits:2})}
// A figure on a scale: always with its thousands apart, so that the figures of one scale read alike.
function tick(v){return typeof v==='number'&&Math.abs(v)>=1000&&Math.abs(v)<1e4?apart(Math.round(v*100)/100,true):fmt(v)}
function full(v){return typeof v==='number'?v.toLocaleString('en'):show(v)}
function sv(tag,attrs,kids){var e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.keys(attrs||{}).forEach(function(k){if(attrs[k]!=null)e.setAttribute(k,attrs[k])});(kids||[]).forEach(function(k){if(k)e.appendChild(k)});return e}
// A whole row that leads on (the block's open): its value fills a param of another page.
function rowGo(b,r){var o=b.open;if(!o||!GO_PAGE)return null;var v=r[o.field||'id'];if(v===null||v===undefined||v==='')return null;return leadOn({page:o.page,param:o.param,'with':o['with']},v)}
function goable(node,b,r){var go=rowGo(b,r);if(go){node.classList.add('leads');node.tabIndex=0;node.addEventListener('click',go);node.addEventListener('keydown',function(e){if(e.key==='Enter')go()})}return node}
function leadOn(link,v){if(!GO_PAGE||!link)return null;return function(){var pre={page:link.page};if(link.param){pre.params={};for(var k in (link['with']||{}))pre.params[k]=link['with'][k];pre.params[link.param]=v}else if(link.filter){pre.block=Number(link.block)||0;pre.filters={};pre.filters[link.filter]=v}else if(link.q){pre.block=Number(link.block)||0;pre.q=String(v)}GO_PAGE(link.page,pre)}}
// Words: paragraphs, # headings, - lists, | tables |, and links [words](page:<id>) or [words](https://…) — always text, never markup.
function inline(text,into){var re=/\[([^\]]+)\]\((page:[a-z0-9_\-]+|https?:\/\/[^\s)]+)\)/g,last=0,m;text=String(text).replace(/\*\*/g,'').replace(/\x60/g,'');
 while((m=re.exec(text))){if(m.index>last)into.appendChild(document.createTextNode(text.slice(last,m.index)));
  (function(label,to){if(to.indexOf('page:')===0)into.appendChild(el('a',{text:label,on:{click:function(){if(!GO_PAGE)return;var t=fromHash('#/page/'+to.slice(5));if(t)GO_PAGE(t.id,t.pre)}}}));else into.appendChild(el('a',{text:label,href:to,target:'_blank',rel:'noopener noreferrer'}))})(m[1],m[2]);last=m.index+m[0].length}
 if(last<text.length)into.appendChild(document.createTextNode(text.slice(last)));return into}
function words(text){var box=el('div',{class:'answer prose'}),lines=String(text).split('\n'),para=[],rows=[],items=[];
 function flush(){if(para.length){box.appendChild(inline(para.join(' '),el('p')));para=[]}
  if(items.length){box.appendChild(el('ul',{},items.map(function(t){return inline(t,el('li'))})));items=[]}
  if(rows.length){var t=el('table');rows.forEach(function(r,i){t.appendChild(el('tr',{},r.map(function(c){return inline(c,el(i?'td':'th'))})))});box.appendChild(t);rows=[]}}
 lines.forEach(function(l){var m=/^\s*\|(.*)\|\s*$/.exec(l),h=/^\s*(#{1,3})\s+(.*)$/.exec(l),li=/^\s*[-*•]\s+(.*)$/.exec(l);
  if(m){if(para.length||items.length)flush();if(!/^[\s|:-]+$/.test(m[1]))rows.push(m[1].split('|').map(function(c){return c.trim()}))}
  else if(h){flush();box.appendChild(inline(h[2],el(h[1].length===1?'h4':'h5')))}
  else if(li){if(para.length||rows.length)flush();items.push(li[1])}
  else if(!l.trim())flush();else{if(rows.length||items.length)flush();para.push(l.trim())}});flush();return box}
// The components (platform/components.ts says what each suits and needs; here each is drawn). b is the block as read:
// its rows, and "with" — which columns the component draws. Values are always set as text, never as markup.
var C=['var(--s1)','var(--s2)','var(--s3)','var(--s4)','var(--s5)','var(--s6)'],FALLS=0;
function num(v){var n=typeof v==='number'?v:Number(v);return isFinite(n)?n:0}
function ysOf(w){return Array.isArray(w.y)?w.y:[w.y]}
function legend(names){return el('div',{class:'legend'},names.map(function(y,i){return el('span',{},[el('i',{style:'background:'+(C[i]||'var(--muted)')}),String(y).replace(/_/g,' ')])}))}
function asTable(b){return el('details',{class:'asdata'},[el('summary',{text:L('As a table')}),table(b.rows||[])])}
function none(){return el('p',{class:'muted',text:L('Nothing here.')})}
function named(b,field,v,cls){var go=leadOn((b.links||{})[field],v);return el('span',{class:(cls||'')+(go?' go':''),text:show(v),on:go?{click:go}:null})}
// A range widened to round numbers, so that the five lines of a chart stand at figures people read (0, 2500, 5000 …) and zero is one of them when the values go both ways.
function nice(rg){var min=rg[0],max=rg[1],span=max-min;if(!(span>0)||!isFinite(span))return rg;if(max<=0){var m=nice([-max,-min]);return [-m[1],-m[0]]}var mag=Math.pow(10,Math.floor(Math.log(span/4)/Math.LN10)-1),steps=[10,12.5,15,20,25,30,40,50,60,75,80,100,125,150,200,250,300,400,500,600,750,800,1000],i,k,st,lo,e;for(i=0;i<steps.length;i++){st=steps[i]*mag;e=st*1e-9;if(min<0){for(k=1;k<4;k++)if(-k*st<=min+e&&(4-k)*st>=max-e)return [-k*st,(4-k)*st]}else{lo=Math.floor(min/st+1e-9)*st;if(lo+4*st>=max-e)return [lo,lo+4*st]}}return rg}
function range(rows,keys,zero){var max=-Infinity,min=Infinity;rows.forEach(function(r){keys.forEach(function(k){var n=num(r[k]);if(n>max)max=n;if(n<min)min=n})});if(zero&&min>0)min=0;if(zero&&max<0)max=0;if(max===min)max=min+1;return [min,max]}
// A chart is drawn at about the width it is shown at, so its words keep their size: on a narrow screen a wide drawing
// shrunk to fit would have letters too small to read.
function CW(){return window.innerWidth<560?400:720}
function axes(svg,W,H,L,R,T,B,min,max,rows,x,px){[0,.25,.5,.75,1].forEach(function(t){var v=min+(max-min)*t,yy=T+(H-T-B)*(1-t);svg.appendChild(sv('line',{x1:L,x2:W-R,y1:yy,y2:yy,stroke:'var(--line)','stroke-width':1}));var tx=sv('text',{x:L-8,y:yy+4,'text-anchor':'end','font-size':11,fill:'var(--muted)'});tx.textContent=tick(v);svg.appendChild(tx)});
 var longest=0;rows.forEach(function(r){longest=Math.max(longest,Math.min(12,show(r[x]).length))});var room=Math.max(2,Math.floor((W-L-R)/(longest*6.6+26))),step=Math.max(1,Math.ceil(rows.length/Math.min(7,room))),end=rows.length-1,edge=px(0)<=L+1;
 rows.forEach(function(r,i){if(i!==end&&(i%step||end-i<step*0.9))return;var tx=sv('text',{x:px(i),y:H-8,'text-anchor':edge&&i===0?'start':edge&&i===end?'end':'middle','font-size':11,fill:'var(--muted)'});tx.textContent=show(r[x]).slice(0,12);svg.appendChild(tx)})}
var DRAW={};
DRAW.numbers=function(b){var rows=b.rows||[],out=[];if(!rows.length)return none();var keys=Object.keys(rows[0]);var nk=keys.filter(function(k){return typeof rows[0][k]==='number'}),lk=keys.filter(function(k){return nk.indexOf(k)<0})[0];
 // one row alone: what it says in words or days stands beside its numbers (the oldest day, the name of the largest)
 if(rows.length===1){nk=keys.filter(function(k){var v=rows[0][k];return typeof v==='number'||(typeof v==='string'&&v!==''&&v.length<=40)});lk=null}
 rows.slice(0,rows.length===1?1:12).forEach(function(r){nk.forEach(function(k){out.push(el('div',{title:full(r[k])},[el('b',typeof r[k]==='number'?{text:fmt(r[k])}:{class:'w',text:fmt(r[k])}),el('small',{text:rows.length===1||!lk?k.replace(/_/g,' '):show(r[lk])+(nk.length>1?' · '+k.replace(/_/g,' '):'')})]))})});
 if(!out.length)return table(rows);return el('div',{class:'nums'},out)};
DRAW.bar=function(b,w,stack){var rows=(b.rows||[]).slice(0,60),ys=ysOf(w),x=w.x,fig=el('div',{class:'fig'});if(!rows.length)return none();
 var top=stack?Math.max.apply(null,rows.map(function(r){return ys.reduce(function(a,y){return a+Math.max(0,num(r[y]))},0)}))||1:Math.max(range(rows,ys,true)[1],0)||1;
 if(ys.length>1)fig.appendChild(legend(ys));var bars=el('div',{class:'bars'});
 rows.forEach(function(r){var tip=show(r[x])+' — '+ys.map(function(y){return (ys.length>1?y+': ':'')+full(r[y])}).join(', ');
  var track=stack||ys.length===1?el('span',{class:'tr'},ys.map(function(y,k){return el('i',{style:'background:'+C[k]+';width:'+Math.max(0,num(r[y]))/top*100+'%'})}))
   :el('span',{class:'trs'},ys.map(function(y,k){return el('span',{class:'tr'},[el('i',{style:'background:'+C[k]+';width:'+Math.max(0,num(r[y]))/top*100+'%'})])}));
  bars.appendChild(el('div',{class:'row2',title:tip},[named(b,x,r[x],'nm'),track,el('span',{class:'vl',text:stack?fmt(ys.reduce(function(a,y){return a+num(r[y])},0)):ys.map(function(y){return fmt(r[y])}).join(' · ')})]))});
 fig.appendChild(bars);fig.appendChild(asTable(b));return fig};
DRAW.stacked=function(b,w){return DRAW.bar(b,w,true)};
DRAW.column=function(b,w){var rows=(b.rows||[]).slice(0,48),ys=ysOf(w),x=w.x,fig=el('div',{class:'fig'});if(!rows.length)return none();
 var W=CW(),H=250,L=46,R=8,T=10,B=26,pw=W-L-R,ph=H-T-B,rg=nice(range(rows,ys,true)),min=rg[0],max=rg[1],slot=pw/rows.length,bw=Math.min(40,Math.max(2,(slot-4)/ys.length-2)),py=function(v){return T+ph-(v-min)/(max-min)*ph},px=function(i){return L+slot*(i+.5)};
 if(ys.length>1)fig.appendChild(legend(ys));var svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'chart'});axes(svg,W,H,L,R,T,B,min,max,rows,x,px);
 rows.forEach(function(r,i){ys.forEach(function(y,k){var v=num(r[y]),y0=py(Math.max(0,min)),y1=py(v),left=px(i)-(ys.length*(bw+2)-2)/2+k*(bw+2);
   var rect=sv('rect',{class:v<0?null:'gr',x:left,y:Math.min(y0,y1),width:bw,height:Math.max(1,Math.abs(y1-y0)),rx:Math.min(4,bw/2),fill:C[k]});var t=sv('title');t.textContent=show(r[x])+' — '+(ys.length>1?y+': ':'')+full(r[y]);rect.appendChild(t);svg.appendChild(rect)})});
 fig.appendChild(el('div',{class:'line'},[svg]));fig.appendChild(asTable(b));return fig};
DRAW.line=function(b,w,fill){var rows=(b.rows||[]).slice(0,400),ys=ysOf(w),x=w.x,fig=el('div',{class:'fig'});if(!rows.length)return none();if(rows.length<2)return DRAW.numbers(b);
 var W=CW(),H=250,L=46,R=12,T=10,B=26,pw=W-L-R,ph=H-T-B,rg=nice(range(rows,ys,!!fill)),min=rg[0],max=rg[1],px=function(i){return L+i*pw/(rows.length-1)},py=function(v){return T+ph-(v-min)/(max-min)*ph};
 if(ys.length>1)fig.appendChild(legend(ys));var svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'chart'});axes(svg,W,H,L,R,T,B,min,max,rows,x,px);
 var ink=sv('g',{class:'rv'});svg.appendChild(ink);
 ys.forEach(function(y,k){var pts=rows.map(function(r,i){return px(i)+','+py(num(r[y]))}).join(' ');
  if(fill||ys.length===1){var gid='fall'+(FALLS++);svg.appendChild(sv('defs',{},[sv('linearGradient',{id:gid,x1:0,y1:0,x2:0,y2:1},[sv('stop',{offset:'0%',style:'stop-color:'+C[k]+';stop-opacity:'+(fill?.34:.2)}),sv('stop',{offset:'100%',style:'stop-color:'+C[k]+';stop-opacity:0'})])]));
   ink.appendChild(sv('polygon',{points:px(0)+','+py(min)+' '+pts+' '+px(rows.length-1)+','+py(min),fill:'url(#'+gid+')'}))}
  ink.appendChild(sv('polyline',{points:pts,fill:'none',stroke:C[k],'stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round'}))});
 var cross=sv('line',{y1:T,y2:T+ph,stroke:'var(--muted)','stroke-width':1,'stroke-dasharray':'3 3',visibility:'hidden'}),dots=ys.map(function(y,k){return sv('circle',{r:4,fill:C[k],stroke:'var(--bg)','stroke-width':2,visibility:'hidden'})});
 svg.appendChild(cross);dots.forEach(function(d){svg.appendChild(d)});var tip=el('div',{class:'tip',hidden:true}),wrap=el('div',{class:'line'},[svg,tip]);
 svg.addEventListener('mousemove',function(e){var bx=svg.getBoundingClientRect(),sx=(e.clientX-bx.left)/bx.width*W,i=Math.max(0,Math.min(rows.length-1,Math.round((sx-L)/pw*(rows.length-1)))),r=rows[i];
  cross.setAttribute('x1',px(i));cross.setAttribute('x2',px(i));cross.setAttribute('visibility','visible');ys.forEach(function(y,k){dots[k].setAttribute('cx',px(i));dots[k].setAttribute('cy',py(num(r[y])));dots[k].setAttribute('visibility','visible')});
  clear(tip);tip.appendChild(el('b',{text:show(r[x])}));ys.forEach(function(y){tip.appendChild(el('div',{text:(ys.length>1?y+': ':'')+full(r[y])}))});tip.hidden=false;tip.style.left=(px(i)/W*100)+'%';tip.style.top=(py(num(r[ys[0]]))/H*100)+'%'});
 svg.addEventListener('mouseleave',function(){tip.hidden=true;cross.setAttribute('visibility','hidden');dots.forEach(function(d){d.setAttribute('visibility','hidden')})});
 fig.appendChild(wrap);fig.appendChild(asTable(b));return fig};
DRAW.area=function(b,w){return DRAW.line(b,{x:w.x,y:ysOf(w)[0]},true)};
DRAW.pie=function(b,w){var rows=(b.rows||[]).map(function(r){return {n:show(r[w.x]),v:Math.max(0,num(r[w.y])),raw:r[w.x]}}).filter(function(r){return r.v>0}).sort(function(p,q){return q.v-p.v});if(!rows.length)return none();
 if(rows.length>6){var rest=rows.slice(5).reduce(function(a,r){return a+r.v},0);rows=rows.slice(0,5).concat([{n:'Other',v:rest,other:true}])}
 var total=rows.reduce(function(a,r){return a+r.v},0),svg=sv('svg',{viewBox:'0 0 200 200',role:'img','aria-label':b.title||'shares',style:'width:190px;height:190px;flex:none'}),at=-Math.PI/2,R=92,r0=56;
 rows.forEach(function(r,i){var ang=r.v/total*Math.PI*2,gap=rows.length>1?0.02:0,a0=at+gap/2,a1=at+ang-gap/2;at+=ang;if(a1<=a0)return;var big=a1-a0>Math.PI?1:0,p=function(rad,a){return (100+rad*Math.cos(a)).toFixed(2)+' '+(100+rad*Math.sin(a)).toFixed(2)};
  var d=rows.length===1?'M 100 8 A 92 92 0 1 1 99.9 8 L 99.9 44 A 56 56 0 1 0 100 44 Z':'M '+p(R,a0)+' A '+R+' '+R+' 0 '+big+' 1 '+p(R,a1)+' L '+p(r0,a1)+' A '+r0+' '+r0+' 0 '+big+' 0 '+p(r0,a0)+' Z';
  var path=sv('path',{d:d,fill:r.other?'var(--muted)':C[i]}),t=sv('title');t.textContent=r.n+' — '+full(r.v)+' ('+(r.v/total*100).toFixed(1)+'%)';path.appendChild(t);svg.appendChild(path)});
 var mid=sv('text',{x:100,y:98,'text-anchor':'middle','font-size':20,'font-weight':600,fill:'var(--fg)'});mid.textContent=fmt(total);svg.appendChild(mid);var sub=sv('text',{x:100,y:116,'text-anchor':'middle','font-size':10,fill:'var(--muted)'});sub.textContent=String(w.y).replace(/_/g,' ');svg.appendChild(sub);
 var key=el('div',{class:'bars',style:'grid-template-columns:max-content max-content max-content;align-content:center'},[]);rows.forEach(function(r,i){key.appendChild(el('div',{class:'row2'},[el('span',{class:'nm'},[el('i',{class:'dot',style:'background:'+(r.other?'var(--muted)':C[i])}),r.other?el('span',{text:L('Other')}):named(b,w.x,r.raw,'')]),el('span',{class:'vl',text:full(r.v)}),el('span',{class:'vl',text:(r.v/total*100).toFixed(1)+'%'})]))});
 return el('div',{class:'fig'},[el('div',{class:'pie'},[svg,key]),asTable(b)])};
DRAW.scatter=function(b,w){var rows=(b.rows||[]).slice(0,500);if(!rows.length)return none();var W=CW(),H=310,L=50,R=12,T=24,B=34,pw=W-L-R,ph=H-T-B,rx=range(rows,[w.x]),ry=range(rows,[w.y]);
 var px=function(v){return L+(v-rx[0])/(rx[1]-rx[0])*pw},py=function(v){return T+ph-(v-ry[0])/(ry[1]-ry[0])*ph},svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'scatter'});
 [0,.25,.5,.75,1].forEach(function(t){var yy=T+ph*(1-t),xx=L+pw*t;svg.appendChild(sv('line',{x1:L,x2:W-R,y1:yy,y2:yy,stroke:'var(--line)','stroke-width':1}));
  var a=sv('text',{x:L-8,y:yy+4,'text-anchor':'end','font-size':11,fill:'var(--muted)'});a.textContent=fmt(ry[0]+(ry[1]-ry[0])*t);svg.appendChild(a);var c=sv('text',{x:xx,y:H-16,'text-anchor':'middle','font-size':11,fill:'var(--muted)'});c.textContent=fmt(rx[0]+(rx[1]-rx[0])*t);svg.appendChild(c)});
 var xl=sv('text',{x:W-R,y:H-2,'text-anchor':'end','font-size':11,fill:'var(--muted)'});xl.textContent=w.x+' →';svg.appendChild(xl);var yl=sv('text',{x:2,y:9,'font-size':11,fill:'var(--muted)'});yl.textContent='↑ '+w.y;svg.appendChild(yl);
 rows.forEach(function(r){var c=sv('circle',{cx:px(num(r[w.x])),cy:py(num(r[w.y])),r:4.5,fill:C[0],'fill-opacity':.75,stroke:'var(--bg)','stroke-width':1.5}),t=sv('title');t.textContent=(w.name?show(r[w.name])+' — ':'')+w.x+': '+full(r[w.x])+', '+w.y+': '+full(r[w.y]);c.appendChild(t);svg.appendChild(c)});
 return el('div',{class:'fig'},[el('div',{class:'line'},[svg]),asTable(b)])};
function shade(t){return 'color-mix(in srgb,var(--s1) '+Math.round(10+t*90)+'%,var(--bg))'}
// Names that are all dates or all numbers are put in their order, whatever order the rows came in.
function inOrder(xs){if(xs.every(function(v){return /^\d{4}(-\d\d){0,2}/.test(v)}))xs.sort();else if(xs.every(function(v){return v!==''&&isFinite(Number(v))}))xs.sort(function(p,q){return Number(p)-Number(q)});return xs}
DRAW.heatmap=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var xs=[],ys=[],at={};rows.forEach(function(r){var a=show(r[w.x]),c=show(r[w.y]);if(xs.indexOf(a)<0)xs.push(a);if(ys.indexOf(c)<0)ys.push(c);at[c+'\u0001'+a]=num(r[w.value])});
 // columns that are all dates or all numbers run in their order, whatever order the rows came in
 inOrder(xs);
 xs=xs.slice(0,36);ys=ys.slice(0,40);
 var vals=Object.keys(at).map(function(k){return at[k]}),min=Math.min.apply(null,vals),max=Math.max.apply(null,vals);if(max===min)max=min+1;var small=xs.length<=14;
 var g=el('div',{class:'heat',style:'grid-template-columns:max-content repeat('+xs.length+',minmax('+(small?44:14)+'px,1fr))'},[el('span')].concat(xs.map(function(a){return el('span',{class:'hx',text:a.slice(0,small?10:4),title:a})})));
 ys.forEach(function(c){g.appendChild(el('span',{class:'hy',text:c,title:c}));xs.forEach(function(a){var v=at[c+'\u0001'+a],t=v===undefined?null:(v-min)/(max-min);g.appendChild(el('span',{class:'hc',style:v===undefined?null:'background:'+shade(t)+(t>.55?';color:#fff':''),title:c+' · '+a+(v===undefined?'':' — '+full(v)),text:small&&v!==undefined?fmt(v):''}))})});
 return el('div',{class:'fig'},[g,el('div',{class:'legend',style:'margin-top:8px'},[el('span',{},[fmt(min)+' ',el('i',{style:'width:90px;border-radius:3px;background:linear-gradient(90deg,'+shade(0)+','+shade(1)+')'}),' '+fmt(max)+' · '+w.value])]),asTable(b)])};
DRAW.ranking=function(b,w){var rows=(b.rows||[]).slice(0,50);if(!rows.length)return none();var top=Math.max(range(rows,[w.y],true)[1],0)||1;
 return el('div',{class:'fig rank'},rows.map(function(r,i){return el('div',{title:show(r[w.x])+' — '+full(r[w.y])},[el('b',{text:String(i+1)}),el('div',{},[named(b,w.x,r[w.x],'nm'),el('span',{class:'tr'},[el('i',{style:'background:'+C[0]+';width:'+Math.max(0,num(r[w.y]))/top*100+'%'})])]),el('span',{class:'vl',text:full(r[w.y])})])}))};
DRAW.progress=function(b,w){var rows=(b.rows||[]).slice(0,40);if(!rows.length)return none();var all=typeof w.max==='number'?w.max:Math.max(range(rows,[w.y],true)[1],0)||1;
 return el('div',{class:'fig prog'},rows.map(function(r){var goal=w.target?num(r[w.target]):all,v=num(r[w.y]),real=goal>0?v/goal:0,p=Math.max(0,Math.min(1,real));
  return el('div',{title:show(r[w.x])+' — '+full(v)+' of '+full(goal)},[el('div',{class:'ph'},[named(b,w.x,r[w.x],'nm'),el('span',{class:'vl',text:fmt(v)+' / '+fmt(goal)+' · '+Math.round(real*100)+'%'})]),el('span',{class:'tr full'},[el('i',{style:'background:'+(real>1?C[1]:C[0])+';width:'+p*100+'%'})])])}))};
// From low to high: a bar for each row that runs between two of its values, on one scale for all, with a mark at a third.
DRAW.range=function(b,w){var rows=(b.rows||[]).slice(0,40);if(!rows.length)return none();var keys=[w.low,w.high].concat(w.mid?[w.mid]:[]),rg=range(rows,keys),sp=(rg[1]-rg[0])||1,at=function(v){return Math.max(0,Math.min(100,(v-rg[0])/sp*100))};
 return el('div',{class:'fig span'},rows.map(function(r){var lo=num(r[w.low]),hi=num(r[w.high]);if(hi<lo){var t=lo;lo=hi;hi=t}var has=w.mid&&r[w.mid]!==null&&r[w.mid]!==undefined&&r[w.mid]!=='',m=has?num(r[w.mid]):0;
  return el('div',{title:show(r[w.x])+' — '+full(lo)+' to '+full(hi)+(has?', '+w.mid+' '+full(m):'')},[el('div',{class:'ph'},[named(b,w.x,r[w.x],'nm'),el('span',{class:'vl',text:fmt(lo)+' – '+fmt(hi)+(has?' · '+fmt(m):'')})]),
   el('span',{class:'sp'},[el('i',{style:'background:'+C[0]+';left:'+at(lo)+'%;width:'+Math.max(at(hi)-at(lo),.6)+'%'}),has?el('b',{style:'left:'+at(m)+'%'}):null])])}).concat([el('div',{class:'legend',text:fmt(rg[0])+' to '+fmt(rg[1])+(w.mid?' · the mark is '+w.mid:'')}),asTable(b)]))};
// Two sides: for each row a bar to the left and a bar to the right, back to back, on one scale.
DRAW.pyramid=function(b,w){var ys=ysOf(w),rows=(b.rows||[]).slice(0,40);if(!rows.length)return none();if(ys.length<2)return DRAW.bar(b,w);var a=ys[0],z=ys[1],top=Math.max(range(rows,[a,z],true)[1],0)||1,pc=function(v){return Math.max(0,Math.min(100,num(v)/top*100))};
 return el('div',{class:'fig pyr'},[el('div',{class:'hd'},[el('span',{text:a}),el('span'),el('span',{text:z})])].concat(rows.map(function(r){
  return el('div',{title:show(r[w.x])+' — '+a+' '+full(num(r[a]))+', '+z+' '+full(num(r[z]))},[el('span',{class:'lf'},[el('small',{text:fmt(num(r[a]))}),el('i',{style:'background:'+C[0]+';width:'+pc(r[a])+'%'})]),named(b,w.x,r[w.x],'nm'),el('span',{class:'rt'},[el('i',{style:'background:'+C[1]+';width:'+pc(r[z])+'%'}),el('small',{text:fmt(num(r[z]))})])])})).concat([asTable(b)]))};
DRAW.tags=function(b,w){var rows=(b.rows||[]).slice(0,120);if(!rows.length)return none();return el('div',{class:'fig chips'},rows.map(function(r){return el('span',{class:'chip'},[named(b,w.x,r[w.x],''),w.y?el('small',{text:' '+fmt(r[w.y])}):null])}))};
DRAW.list=function(b,w){var rows=b.rows||[];if(!rows.length)return none();return el('div',{class:'fig lst'},rows.map(function(r){return goable(el('div',{},[el('div',{},[named(b,w.title,r[w.title],'nm'),w.note?el('small',{text:show(r[w.note])}):null]),w.value?el('span',{class:'vl',text:full(r[w.value])}):null]),b,r)}))};
DRAW.cards=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var fs=w.fields?(Array.isArray(w.fields)?w.fields:[w.fields]):[];
 return el('div',{class:'fig tiles'},rows.map(function(r){return goable(el('div',{class:'tile still'},[named(b,w.title,r[w.title],'ct'),w.note?el('small',{text:show(r[w.note])}):null].concat(fs.length?[el('dl',{},fs.reduce(function(a,f){return a.concat([el('dt',{text:f}),el('dd',{text:full(r[f])})])},[]))]:[])),b,r)}))};
DRAW.record=function(b){var r=(b.rows||[])[0];if(!r)return none();return el('dl',{class:'fig rec'},Object.keys(r).reduce(function(a,k){var s=show(r[k]);if(b.names&&b.names[k]&&b.names[k][s])s=b.names[k][s];return a.concat([el('dt',{text:k}),/^https?:\/\/\S+$/.test(s)?el('dd',{},[el('a',{text:s,href:s,target:'_blank',rel:'noopener noreferrer'})]):el('dd',{text:typeof r[k]==='number'?full(r[k]):s})])},[]))};
DRAW.compare=function(b,w){var rows=(b.rows||[]).slice(0,5);if(!rows.length)return none();var keys=Object.keys(rows[0]).filter(function(k){return k!==w.name}),t=el('table',{class:'cmp'});
 t.appendChild(el('tr',{},[el('th')].concat(rows.map(function(r){return el('th',{text:show(r[w.name])})}))));keys.forEach(function(k){t.appendChild(el('tr',{},[el('td',{class:'muted',text:k})].concat(rows.map(function(r){return el('td',{text:typeof r[k]==='number'?full(r[k]):show(r[k])})}))))});return t};
function dayOf(v){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(show(v));return m?m[1]+'-'+m[2]+'-'+m[3]:null}
DRAW.timeline=function(b,w){var rows=b.rows||[];if(!rows.length)return none();return el('div',{class:'fig tline'},rows.map(function(r){return goable(el('div',{},[el('time',{text:show(r[w.date]).slice(0,16).replace('T',' ').replace(/ 00:00$/,'')}),el('div',{},[named(b,w.title,r[w.title],'nm'),w.note?el('small',{text:show(r[w.note])}):null])]),b,r)}))};
DRAW.calendar=function(b,w){var by={},rows=b.rows||[];rows.forEach(function(r){var d=dayOf(r[w.date]);if(d)by[d]=(by[d]||0)+(w.value?num(r[w.value]):1)});var days=Object.keys(by).sort();if(!days.length)return none();
 var max=Math.max.apply(null,days.map(function(d){return by[d]})),months=[];days.forEach(function(d){var m=d.slice(0,7);if(months.indexOf(m)<0)months.push(m)});months=months.slice(0,12);
 return el('div',{class:'fig cal'},months.map(function(m){var y=Number(m.slice(0,4)),mo=Number(m.slice(5,7)),first=new Date(Date.UTC(y,mo-1,1)).getUTCDay(),n=new Date(Date.UTC(y,mo,0)).getUTCDate(),cells=[];
  ['S','M','T','W','T','F','S'].forEach(function(d){cells.push(el('span',{class:'wd',text:d}))});for(var i=0;i<first;i++)cells.push(el('span'));
  for(var d=1;d<=n;d++){var key=m+'-'+(d<10?'0':'')+d,v=by[key];cells.push(el('span',{class:'day',style:v?'background:'+shade(v/max)+(v/max>.55?';color:#fff':''):null,title:key+(v?' — '+full(v):''),text:String(d)}))}
  return el('div',{},[el('b',{text:m}),el('div',{class:'grid7'},cells)])}))};
DRAW.board=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var cols=[],by={};rows.forEach(function(r){var k=show(r[w.by])||'—';if(!by[k]){by[k]=[];cols.push(k)}by[k].push(r)});cols=cols.slice(0,8);
 return el('div',{class:'fig board'},cols.map(function(k){return el('div',{},[el('h5',{},[k+' ',el('small',{text:String(by[k].length)})])].concat(by[k].slice(0,30).map(function(r){return goable(el('div',{class:'bc'},[named(b,w.title,r[w.title],'nm'),w.note?el('small',{text:show(r[w.note])}):null]),b,r)})))}))};
// A picture, a video, a recording or a document is at an https address or is a file kept here. A file's bytes are
// asked for as the reader (the key goes in a header, so they are fetched and handed on as a blob).
function isUrl(v){return /^https:\/\/\S+$/.test(show(v))}
var BLOBS={};
function bytesOf(b,v){var id=show(v),k=b.page+'|'+b.block+'|'+JSON.stringify(b.params||0)+'|'+id;if(!BLOBS[k])BLOBS[k]=fetch('/files/'+encodeURIComponent(id)+'?page='+encodeURIComponent(b.page)+'&block='+b.block+Object.keys(b.params||{}).map(function(k){return '&p.'+encodeURIComponent(k)+'='+encodeURIComponent(b.params[k])}).join(''),{headers:{authorization:'Bearer '+KEY}}).then(function(r){if(!r.ok)throw new Error('not there');var type=(r.headers.get('content-type')||'').split(';')[0];return r.blob().then(function(bl){return {type:type,blob:bl,url:URL.createObjectURL(bl)}})});BLOBS[k].catch(function(){delete BLOBS[k]});return BLOBS[k]}
function srcInto(node,b,v,want){if(isUrl(v)){node.src=show(v);return node}var hold=el('div',{class:'media wait',text:L('…')});bytesOf(b,v).then(function(f){if(want&&f.type.indexOf(want)!==0){hold.textContent='Not '+(want==='image/'?'a picture':want==='video/'?'a video':'a recording')+'.';hold.className='media none';return}node.src=f.url;hold.parentNode&&hold.parentNode.replaceChild(node,hold)}).catch(function(){hold.textContent='Not there.';hold.className='media none'});return hold}
function has(v){return v!==null&&v!==undefined&&show(v)!==''}
DRAW.gallery=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.image])}).slice(0,60);if(!rows.length)return none();
 return el('div',{class:'fig gal'},rows.map(function(r){return goable(el('figure',{},[srcInto(el('img',{alt:w.title?show(r[w.title]):'',loading:'lazy',referrerpolicy:'no-referrer'}),b,r[w.image],'image/'),w.title?el('figcaption',{text:show(r[w.title])}):null]),b,r)}))};
DRAW.image=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.src])}).slice(0,12);if(!rows.length)return none();
 return el('div',{class:'fig pics'},rows.map(function(r){return el('figure',{},[srcInto(el('img',{alt:w.title?show(r[w.title]):'',referrerpolicy:'no-referrer'}),b,r[w.src],'image/'),w.title?el('figcaption',{text:show(r[w.title])}):null])}))};
DRAW.video=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.src])}).slice(0,8);if(!rows.length)return none();
 return el('div',{class:'fig vids'},rows.map(function(r){var v=el('video',{preload:'metadata'});v.controls=true;return el('figure',{},[srcInto(v,b,r[w.src],'video/'),w.title?el('figcaption',{text:show(r[w.title])}):null])}))};
DRAW.audio=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.src])}).slice(0,30);if(!rows.length)return none();
 return el('div',{class:'fig lst auds'},rows.map(function(r){var a=el('audio',{preload:'none'});a.controls=true;return el('div',{},[el('div',{},[el('span',{class:'nm',text:w.title?show(r[w.title]):show(r[w.src])}),w.note?el('small',{text:show(r[w.note])}):null]),srcInto(a,b,r[w.src],'audio/')])}))};
function saveAs(f,name){var a=el('a',{href:f.url,download:name});document.body.appendChild(a);a.click();a.remove()}
function docInto(hold,b,v,name){clear(hold).appendChild(el('div',{class:'media wait',text:L('…')}));bytesOf(b,v).then(function(f){clear(hold);
  if(f.type==='application/pdf'){var fr=el('iframe',{class:'doc',title:name,src:f.url});hold.appendChild(fr)}
  else if(f.type.indexOf('image/')===0)hold.appendChild(el('img',{class:'docimg',src:f.url,alt:name}));
  else if(f.type.indexOf('video/')===0){var v2=el('video',{src:f.url});v2.controls=true;hold.appendChild(v2)}
  else if(f.type.indexOf('audio/')===0){var a2=el('audio',{src:f.url});a2.controls=true;hold.appendChild(a2)}
  else if(f.type==='text/plain')f.blob.slice(0,400000).text().then(function(t){hold.appendChild(el('pre',{class:'doctext',text:t+(f.blob.size>400000?'\n…':'')}))});
  else hold.appendChild(el('p',{class:'muted',text:L('This kind of file is not shown here.')}));
  hold.appendChild(el('p',{},[el('button',{class:'act',text:L('Download'),on:{click:function(){saveAs(f,name)}}})]))}).catch(function(){clear(hold).appendChild(el('div',{class:'media none',text:L('Not there.')}))})}
DRAW.document=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.src])}).slice(0,3);if(!rows.length)return none();
 return el('div',{class:'fig'},rows.map(function(r){var name=w.title?show(r[w.title]):show(r[w.src]),hold=el('div');docInto(hold,b,r[w.src],name);return el('div',{class:'docwrap'},[w.title?el('b',{text:name}):null,hold])}))};
DRAW.files=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.src])});if(!rows.length)return none();
 return el('div',{class:'fig lst'},rows.map(function(r){var name=w.title?show(r[w.title]):show(r[w.src]),view=el('div',{class:'inview'}),line=el('div',{},[el('div',{},[el('span',{class:'nm',text:name}),w.note?el('small',{text:show(r[w.note])}):null]),
   isUrl(r[w.src])?el('a',{text:L('Open'),href:show(r[w.src]),target:'_blank',rel:'noopener noreferrer'}):el('span',{},[el('button',{class:'act',text:L('View'),on:{click:function(){if(view.firstChild)clear(view);else docInto(view,b,r[w.src],name)}}}),' ',el('button',{class:'act',text:L('Download'),on:{click:function(){bytesOf(b,r[w.src]).then(function(f){saveAs(f,name)}).catch(function(){})}}})])]);
  return el('div',{class:'filerow'},[line,view])}))};
// ── more ways to draw: how values are spread, steps and parts, time as bars, small lines side by side ──
function grid(svg,W,L,R,T,ph,min,max){[0,.25,.5,.75,1].forEach(function(t){var yy=T+ph*(1-t);svg.appendChild(sv('line',{x1:L,x2:W-R,y1:yy,y2:yy,stroke:'var(--line)','stroke-width':1}));var tx=sv('text',{x:L-8,y:yy+4,'text-anchor':'end','font-size':11,fill:'var(--muted)'});tx.textContent=tick(min+(max-min)*t);svg.appendChild(tx)})}
function label(svg,x,y,s,anchor,size,fill){var t=sv('text',{x:x,y:y,'text-anchor':anchor||'middle','font-size':size||11,fill:fill||'var(--muted)'});t.textContent=s;svg.appendChild(t);return t}
function tipOn(node,s){var t=sv('title');t.textContent=s;node.appendChild(t);return node}
function given(v){return v!==null&&v!==undefined&&v!==''&&typeof v!=='boolean'&&isFinite(Number(v))}
function quant(s,q){var p=(s.length-1)*q,lo=Math.floor(p),hi=Math.ceil(p);return s[lo]+(s[hi]-s[lo])*(p-lo)}
function least(a){var m=Infinity;a.forEach(function(v){if(v<m)m=v});return m}
function most(a){var m=-Infinity;a.forEach(function(v){if(v>m)m=v});return m}
function dataOf(rows){return el('details',{class:'asdata'},[el('summary',{text:L('As a table')}),table(rows)])}
DRAW.histogram=function(b,w){var vs=(b.rows||[]).map(function(r){return r[w.x]}).filter(given).map(Number);if(!vs.length)return none();
 var dmin=least(vs),dmax=most(vs),min=dmin,max=dmax,n=max===min?1:Math.max(2,Math.min(60,Math.round(typeof w.bins==='number'?w.bins:Math.ceil(Math.log(vs.length)/Math.LN2)+1)));
 // the bins stand at round figures: the range is widened to them and cut into a number of bins the four lines divide
 if(max>min&&typeof w.bins!=='number'){var ng=nice([min,max]);min=ng[0];max=ng[1];n=n<=6?4:n<=10?8:n<=14?12:n<=18?16:20}var step=(max-min)/n||1,bins=[];
 for(var i=0;i<n;i++)bins.push({from:min+i*step,to:min+(i+1)*step,n:0});vs.forEach(function(v){bins[Math.min(n-1,Math.floor((v-min)/step))].n++});
 var W=CW(),H=250,L=46,R=8,T=10,B=28,pw=W-L-R,ph=H-T-B,top=Math.ceil(most(bins.map(function(x){return x.n}))/4)*4,bw=pw/n,svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'histogram'});grid(svg,W,L,R,T,ph,0,top);
 bins.forEach(function(x,i){var h=x.n/top*ph;svg.appendChild(tipOn(sv('rect',{class:'gr',x:L+i*bw+1,y:T+ph-h,width:Math.max(1,bw-2),height:Math.max(x.n?1:0,h),rx:Math.min(3,bw/3),fill:C[0]}),fmt(x.from)+' to '+fmt(x.to)+' — '+full(x.n)+' ('+(x.n/vs.length*100).toFixed(1)+'%)'))});
 [0,.25,.5,.75,1].forEach(function(t){label(svg,L+pw*t,H-8,tick(min+(max-min)*t),t===0?'start':t===1?'end':'middle')});
 return el('div',{class:'fig'},[el('div',{class:'line'},[svg]),el('p',{class:'muted',text:full(vs.length)+' values of '+String(w.x).replace(/_/g,' ')+', from '+full(dmin)+' to '+full(dmax)}),dataOf(bins)])};
DRAW.boxplot=function(b,w){var by={},order=[];(b.rows||[]).forEach(function(r){if(!given(r[w.y]))return;var k=w.x?show(r[w.x]):String(w.y);if(!by[k]){by[k]=[];order.push(k)}by[k].push(Number(r[w.y]))});if(!order.length)return none();order=order.slice(0,24);
 var st=order.map(function(k){var s=by[k].sort(function(p,q){return p-q}),q1=quant(s,.25),q3=quant(s,.75),iqr=q3-q1,lo=s.filter(function(v){return v>=q1-1.5*iqr})[0],hi=s.filter(function(v){return v<=q3+1.5*iqr}).pop();
  return {k:k,n:s.length,min:s[0],max:s[s.length-1],q1:q1,med:quant(s,.5),q3:q3,lo:lo,hi:hi,out:s.filter(function(v){return v<lo||v>hi}).slice(0,60)}});
 var min=least(st.map(function(x){return x.min})),max=most(st.map(function(x){return x.max}));if(max===min)max=min+1;var nb=nice([min>=0&&min<(max-min)*.5?0:min,max]);min=nb[0];max=nb[1];
 var W=CW(),H=280,L=50,R=10,T=12,B=30,pw=W-L-R,ph=H-T-B,slot=pw/st.length,bw=Math.min(56,slot*.55),py=function(v){return T+ph-(v-min)/(max-min)*ph},svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'box plot'});grid(svg,W,L,R,T,ph,min,max);
 st.forEach(function(x,i){var cx=L+slot*(i+.5),g=sv('g',{});
  g.appendChild(sv('line',{x1:cx,x2:cx,y1:py(x.hi),y2:py(x.lo),stroke:'var(--muted)','stroke-width':1.5}));[x.hi,x.lo].forEach(function(v){g.appendChild(sv('line',{x1:cx-bw/4,x2:cx+bw/4,y1:py(v),y2:py(v),stroke:'var(--muted)','stroke-width':1.5}))});
  g.appendChild(sv('rect',{x:cx-bw/2,y:py(x.q3),width:bw,height:Math.max(1,py(x.q1)-py(x.q3)),rx:3,fill:'color-mix(in srgb,var(--s1) 28%,var(--bg))',stroke:C[0],'stroke-width':1.5}));
  g.appendChild(sv('line',{x1:cx-bw/2,x2:cx+bw/2,y1:py(x.med),y2:py(x.med),stroke:C[0],'stroke-width':2.5}));
  x.out.forEach(function(v){g.appendChild(sv('circle',{cx:cx,cy:py(v),r:2.5,fill:'none',stroke:'var(--muted)','stroke-width':1}))});
  tipOn(g,x.k+' — middle '+fmt(x.med)+'; half lie between '+fmt(x.q1)+' and '+fmt(x.q3)+'; from '+fmt(x.min)+' to '+fmt(x.max)+' ('+full(x.n)+' values)');svg.appendChild(g);label(svg,cx,H-10,x.k.slice(0,Math.max(4,Math.floor(slot/7))))});
 return el('div',{class:'fig'},[el('div',{class:'line'},[svg]),dataOf(st.map(function(x){var o={};o[w.x||'of']=x.k;o.values=x.n;o.lowest=x.min;o.quarter=x.q1;o.middle=x.med;o.three_quarters=x.q3;o.highest=x.max;return o}))])};
DRAW.gauge=function(b,w){var rows=(b.rows||[]).slice(0,8);if(!rows.length)return none();
 return el('div',{class:'fig gauges'},rows.map(function(r){var v=num(r[w.y]),lo=typeof w.min==='number'?w.min:0,hi=w.target&&given(r[w.target])?Number(r[w.target]):typeof w.max==='number'?w.max:Math.max(100,v),p=hi>lo?Math.max(0,Math.min(1,(v-lo)/(hi-lo))):0;
  var arc=function(t){var a=Math.PI*(1-t);return (100+80*Math.cos(a)).toFixed(2)+' '+(100-80*Math.sin(a)).toFixed(2)},svg=sv('svg',{viewBox:'0 0 200 124',role:'img','aria-label':(w.x?show(r[w.x]):String(w.y))+' '+full(v)+' of '+full(hi),style:'width:220px'});
  svg.appendChild(sv('path',{d:'M '+arc(0)+' A 80 80 0 0 1 '+arc(1),fill:'none',stroke:'var(--line)','stroke-width':14,'stroke-linecap':'round'}));
  if(p>0.005)svg.appendChild(sv('path',{d:'M '+arc(0)+' A 80 80 0 0 1 '+arc(p),fill:'none',stroke:C[0],'stroke-width':14,'stroke-linecap':'round'}));
  label(svg,100,94,fmt(v),'middle',28,'var(--fg)').setAttribute('font-weight',600);label(svg,100,114,Math.round(p*100)+'% of '+fmt(hi));
  return el('div',{title:full(v)+' of '+full(hi)},[svg,el('small',{text:w.x?show(r[w.x]):String(w.y)})])}))};
DRAW.funnel=function(b,w){var rows=(b.rows||[]).slice(0,12);if(!rows.length)return none();var first=Math.max(num(rows[0][w.y]),0)||1,top=Math.max(range(rows,[w.y],true)[1],0)||1;
 return el('div',{class:'fig funnel'},rows.map(function(r,i){var v=Math.max(0,num(r[w.y])),prev=i?Math.max(0,num(rows[i-1][w.y])):0;
  return el('div',{title:show(r[w.x])+' — '+full(v)},[named(b,w.x,r[w.x],'nm'),el('span',{class:'ft'},[el('i',{style:'background:'+C[0]+';width:'+v/top*100+'%'})]),el('span',{class:'vl',text:fmt(v)+' · '+Math.round(v/first*100)+'% of the first'+(i&&prev?' · '+Math.round(v/prev*100)+'% of the one before':'')})])}).concat([asTable(b)]))};
function squarify(items,x,y,w,h,out){var total=items.reduce(function(a,i){return a+i.v},0);if(!items.length||total<=0)return out;var scale=w*h/total,rest=items.slice();
 while(rest.length){var short=Math.min(w,h),row=[],sum=0,best=Infinity,big=0,small=Infinity;
  while(rest.length){var a=rest[0].v*scale,s2=sum+a,mx=Math.max(big,a),mn=Math.min(small,a),worst=Math.max(short*short*mx/(s2*s2),s2*s2/(short*short*mn));if(row.length&&worst>best)break;row.push(rest.shift());sum=s2;best=worst;big=mx;small=mn}
  var thick=sum/short,off=0;row.forEach(function(i){var len=i.v*scale/thick;if(w>=h)out.push({i:i,x:x,y:y+off,w:thick,h:len});else out.push({i:i,x:x+off,y:y,w:len,h:thick});off+=len});
  if(w>=h){x+=thick;w-=thick}else{y+=thick;h-=thick}}return out}
DRAW.treemap=function(b,w){var items=(b.rows||[]).map(function(r){return {r:r,n:show(r[w.x]),v:Math.max(0,num(r[w.y]))}}).filter(function(i){return i.v>0}).sort(function(p,q){return q.v-p.v}).slice(0,150);if(!items.length)return none();
 var W=CW(),H=360,total=items.reduce(function(a,i){return a+i.v},0),max=items[0].v,min=items[items.length-1].v,svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'tree map'});
 squarify(items,0,0,W,H,[]).forEach(function(c){var t=max===min?.5:(c.i.v-min)/(max-min),g=sv('g',{}),go=leadOn((b.links||{})[w.x],c.i.r[w.x])||rowGo(b,c.i.r);
  g.appendChild(sv('rect',{x:c.x+1,y:c.y+1,width:Math.max(0,c.w-2),height:Math.max(0,c.h-2),rx:3,fill:shade(t)}));
  if(c.w>46&&c.h>20){label(g,c.x+7,c.y+16,c.i.n.slice(0,Math.floor((c.w-10)/6.4)),'start',12,t>.55?'#fff':'var(--fg)');if(c.h>36)label(g,c.x+7,c.y+31,fmt(c.i.v),'start',11,t>.55?'#fff':'var(--muted)')}
  tipOn(g,c.i.n+' — '+full(c.i.v)+' ('+(c.i.v/total*100).toFixed(1)+'%)');if(go){g.setAttribute('class','leads');g.addEventListener('click',go)}svg.appendChild(g)});
 return el('div',{class:'fig'},[el('div',{class:'line'},[svg]),asTable(b)])};
DRAW.radar=function(b,w){var rows=(b.rows||[]).slice(0,12),ys=ysOf(w);if(rows.length<3)return DRAW.bar(b,w);var max=Math.max(range(rows,ys,true)[1],0)||1,cx=220,cy=165,R=120,n=rows.length,ang=function(i){return -Math.PI/2+i/n*Math.PI*2},pt=function(i,v){var r=R*Math.max(0,v)/max;return (cx+r*Math.cos(ang(i))).toFixed(1)+','+(cy+r*Math.sin(ang(i))).toFixed(1)};
 var svg=sv('svg',{viewBox:'0 0 440 330',role:'img','aria-label':b.title||'radar',style:'max-width:520px'}),fig=el('div',{class:'fig'});
 [.25,.5,.75,1].forEach(function(t){svg.appendChild(sv('polygon',{points:rows.map(function(r,i){return pt(i,max*t)}).join(' '),fill:'none',stroke:'var(--line)','stroke-width':1}))});label(svg,cx+5,cy-R+13,fmt(max),'start',10);label(svg,cx+5,cy-R/2+11,fmt(max/2),'start',10);
 rows.forEach(function(r,i){var a=ang(i),c=Math.cos(a);svg.appendChild(sv('line',{x1:cx,y1:cy,x2:cx+R*c,y2:cy+R*Math.sin(a),stroke:'var(--line)','stroke-width':1}));label(svg,cx+(R+12)*c,cy+(R+12)*Math.sin(a)+4,show(r[w.x]).slice(0,16),Math.abs(c)<.2?'middle':c>0?'start':'end')});
 ys.forEach(function(y,k){svg.appendChild(sv('polygon',{points:rows.map(function(r,i){return pt(i,num(r[y]))}).join(' '),fill:C[k],'fill-opacity':.14,stroke:C[k],'stroke-width':2,'stroke-linejoin':'round'}));
  rows.forEach(function(r,i){var p=pt(i,num(r[y])).split(',');svg.appendChild(tipOn(sv('circle',{cx:p[0],cy:p[1],r:4,fill:C[k],stroke:'var(--bg)','stroke-width':1.5}),show(r[w.x])+' — '+(ys.length>1?y+': ':'')+full(r[y])))})});
 if(ys.length>1)fig.appendChild(legend(ys));fig.appendChild(el('div',{class:'line'},[svg]));fig.appendChild(asTable(b));return fig};
DRAW.pareto=function(b,w){var rows=(b.rows||[]).map(function(r){return {n:show(r[w.x]),v:num(r[w.y])}}).filter(function(r){return r.v>0}).sort(function(p,q){return q.v-p.v}).slice(0,30);if(!rows.length)return none();
 var total=0;rows.forEach(function(r){total+=r.v});var run=0;rows.forEach(function(r){r.share=r.v/total*100;run+=r.share;r.cum=run});
 var W=CW(),H=270,L=50,R=8,T=18,B=28,pw=W-L-R,ph=H-T-B,slot=pw/rows.length,bw=Math.min(48,slot*.62),py=function(v){return T+ph-v/100*ph},svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'pareto'});grid(svg,W,L,R,T,ph,0,100);
 svg.appendChild(sv('line',{x1:L,x2:W-R,y1:py(80),y2:py(80),stroke:'var(--muted)','stroke-width':1,'stroke-dasharray':'3 3'}));label(svg,W-R,py(80)-4,'80%','end',10);
 var pts=[];rows.forEach(function(r,i){var cx=L+slot*(i+.5);svg.appendChild(tipOn(sv('rect',{x:cx-bw/2,y:py(r.share),width:bw,height:Math.max(1.5,py(0)-py(r.share)),rx:3,fill:C[0]}),r.n+' — '+full(r.v)+' ('+r.share.toFixed(1)+'% of all; '+r.cum.toFixed(1)+'% with those before)'));pts.push(cx+','+py(r.cum));label(svg,cx,H-9,r.n.slice(0,Math.max(3,Math.floor(slot/6.5))))});
 svg.appendChild(sv('polyline',{points:pts.join(' '),fill:'none',stroke:C[1],'stroke-width':2}));rows.forEach(function(r,i){svg.appendChild(tipOn(sv('circle',{cx:L+slot*(i+.5),cy:py(r.cum),r:4,fill:C[1],stroke:'var(--bg)','stroke-width':2}),r.n+' and those before: '+r.cum.toFixed(1)+'% of all'))});
 return el('div',{class:'fig'},[legend(['Share of all','Running share']),el('div',{class:'line'},[svg]),asTable(b)])};
DRAW.control=function(b,w){var rows=(b.rows||[]).slice(0,400).map(function(r){return {x:show(r[w.x]),v:num(r[w.y])}});if(rows.length<4)return DRAW.line(b,w);
 var n=rows.length,base=rows.slice(0,Math.max(4,Math.min(n,num(w.base)||n))),m=0;base.forEach(function(r){m+=r.v});m/=base.length;var mr=0;for(var i=1;i<base.length;i++)mr+=Math.abs(base[i].v-base[i-1].v);var sd=base.length>1?mr/(base.length-1)/1.128:0,up=m+3*sd,dn=m-3*sd;if(dn<0&&least(rows.map(function(r){return r.v}))>=0)dn=0;
 var lo=Math.min(dn,least(rows.map(function(r){return r.v}))),hi=Math.max(up,most(rows.map(function(r){return r.v})));if(hi===lo)hi=lo+1;var pad=(hi-lo)*.04,rg=nice([lo<0?lo-pad:Math.max(0,lo-pad),hi+pad]);lo=rg[0];hi=rg[1];
 var W=CW(),H=270,L=50,R=44,T=18,B=28,pw=W-L-R,ph=H-T-B,px=function(i){return L+(n>1?i/(n-1):.5)*pw},py=function(v){return T+ph-(v-lo)/(hi-lo)*ph},svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'control chart'});grid(svg,W,L,R,T,ph,lo,hi);
 [[m,'usual',''],[up,'upper','4 3'],[dn,'lower','4 3']].forEach(function(l){svg.appendChild(sv('line',{x1:L,x2:W-R,y1:py(l[0]),y2:py(l[0]),stroke:'var(--muted)','stroke-width':1,'stroke-dasharray':l[2]}));label(svg,W-R+4,py(l[0])+4,l[1],'start',10)});
 svg.appendChild(sv('polyline',{points:rows.map(function(r,i){return px(i)+','+py(r.v)}).join(' '),fill:'none',stroke:C[0],'stroke-width':2}));var out=0;
 rows.forEach(function(r,i){var off=r.v>up||r.v<dn;if(off)out++;if(off||n<=60)svg.appendChild(tipOn(sv('circle',{cx:px(i),cy:py(r.v),r:off?5:3,fill:off?C[1]:C[0],stroke:'var(--bg)','stroke-width':2}),r.x+' — '+full(r.v)+(off?' (outside '+fmt(dn)+' to '+fmt(up)+')':'')))});
 [0,Math.floor((n-1)/2),n-1].filter(function(v,i,l){return l.indexOf(v)===i}).forEach(function(i){label(svg,px(i),H-9,rows[i].x.slice(0,12),i===0?'start':i===n-1?'end':'middle')});
 return el('div',{class:'fig'},[legend(['Within the usual range',out+' outside it']),el('p',{class:'muted',text:'Usual: '+fmt(m)+'; limits '+fmt(dn)+' to '+fmt(up)+' (three typical swings, from '+(base.length<n?'the first '+base.length+' rows':'all rows')+').'}),el('div',{class:'line'},[svg]),asTable(b)])};
DRAW.waterfall=function(b,w){var rows=(b.rows||[]).slice(0,30);if(!rows.length)return none();var run=0,steps=rows.map(function(r){var v=num(r[w.y]),s={n:show(r[w.x]),v:v,from:run,to:run+v};run+=v;return s});steps.push({n:'Total',v:run,from:0,to:run,total:true});
 var lo=Math.min(0,least(steps.map(function(s){return Math.min(s.from,s.to)}))),hi=Math.max(0,most(steps.map(function(s){return Math.max(s.from,s.to)})));if(hi===lo)hi=lo+1;
 var W=CW(),H=270,L=50,R=8,T=18,B=28,pw=W-L-R,ph=H-T-B,slot=pw/steps.length,bw=Math.min(48,slot*.62),py=function(v){return T+ph-(v-lo)/(hi-lo)*ph},svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'waterfall'});grid(svg,W,L,R,T,ph,lo,hi);
 steps.forEach(function(s,i){var cx=L+slot*(i+.5),y0=py(Math.max(s.from,s.to)),h=Math.max(1.5,Math.abs(py(s.from)-py(s.to)));
  svg.appendChild(tipOn(sv('rect',{x:cx-bw/2,y:y0,width:bw,height:h,rx:3,fill:s.total?'var(--muted)':s.v>=0?C[0]:C[1]}),s.n+' — '+(s.total?'':(s.v>=0?'+':''))+full(s.v)+(s.total?'':' (then '+full(s.to)+')')));
  if(i<steps.length-1&&!steps[i+1].total)svg.appendChild(sv('line',{x1:cx+bw/2,x2:cx+slot-bw/2,y1:py(s.to),y2:py(s.to),stroke:'var(--muted)','stroke-width':1,'stroke-dasharray':'3 3'}));
  if(slot>34)label(svg,cx,y0-4,(s.total||s.v<0?'':'+')+fmt(s.v),'middle',10);label(svg,cx,H-9,s.n.slice(0,Math.max(3,Math.floor(slot/6.5))))});
 return el('div',{class:'fig'},[legend(['Added','Taken away']),el('div',{class:'line'},[svg]),asTable(b)])};
DRAW.gantt=function(b,w){var rows=(b.rows||[]).map(function(r){var s=Date.parse(r[w.start]),e=w.end?Date.parse(r[w.end]):NaN;return {r:r,s:s,e:isFinite(e)&&e>=s?e:s}}).filter(function(x){return isFinite(x.s)}).slice(0,80);if(!rows.length)return none();
 var min=least(rows.map(function(x){return x.s})),max=most(rows.map(function(x){return x.e}));if(max===min)max=min+864e5;var day=function(t){return new Date(t).toISOString().slice(0,10)},now=Date.now(),at=function(t){return (t-min)/(max-min)*100};
 var fig=el('div',{class:'fig gantt'},[el('div',{class:'gr'},[el('span'),el('span',{class:'gax'},(CW()<720?[0,1]:[0,.25,.5,.75,1]).map(function(t){return el('small',{style:'left:'+t*100+'%;transform:translateX('+(t===0?'0':t===1?'-100%':'-50%')+')',text:day(min+(max-min)*t)})}))])]);
 rows.forEach(function(x){var name=show(x.r[w.title]),bar=el('i',{style:'left:'+at(x.s)+'%;width:'+Math.max(.5,at(x.e)-at(x.s))+'%;background:'+C[0]});
  fig.appendChild(goable(el('div',{class:'gr',title:name+' — '+day(x.s)+(x.e>x.s?' to '+day(x.e)+' ('+Math.round((x.e-x.s)/864e5)+' days)':'')},[el('span',{class:'nm',text:name}),el('span',{class:'gt'},[bar,now>min&&now<max?el('u',{style:'left:'+at(now)+'%'}):null])]),b,x.r))});
 fig.appendChild(asTable(b));return fig};
DRAW.wordcloud=function(b,w){var rows=(b.rows||[]).slice(0,120);if(!rows.length)return none();var rg=range(rows,[w.y]),min=rg[0],max=rg[1];
 return el('div',{class:'fig'},[el('div',{class:'cloud'},rows.map(function(r){var t=Math.sqrt(Math.max(0,(num(r[w.y])-min)/(max-min))),s=named(b,w.x,r[w.x],'');s.style.fontSize=Math.round(12+t*30)+'px';s.style.color='color-mix(in srgb,var(--fg) '+Math.round(45+t*55)+'%,var(--muted))';s.style.fontWeight=t>.6?600:400;s.title=show(r[w.x])+' — '+full(r[w.y]);return s})),asTable(b)])};
DRAW.change=function(b,w){var rows=(b.rows||[]).slice(0,12);if(!rows.length)return none();
 return el('div',{class:'nums'},rows.map(function(r){var v=num(r[w.y]),p=given(r[w.was])?Number(r[w.was]):null,d=p===null?null:v-p,pct=p?d/Math.abs(p)*100:null;
  return el('div',{title:full(v)+(p===null?'':' — was '+full(p))},[el('b',{text:fmt(v)}),el('small',{text:w.x?show(r[w.x]):String(w.y)}),d===null?null:el('small',{class:'delta',text:(d>0?'▲ ':d<0?'▼ ':'■ ')+fmt(Math.abs(d))+(pct===null?'':' ('+Math.abs(pct).toFixed(1)+'%)')+' from '+fmt(p)})])}))};
DRAW.candlestick=function(b,w){var rows=(b.rows||[]).filter(function(r){return given(r[w.open])&&given(r[w.close])&&given(r[w.high])&&given(r[w.low])}).slice(-160);if(!rows.length)return none();
 var W=CW(),H=290,L=50,R=8,T=10,B=26,pw=W-L-R,ph=H-T-B,min=least(rows.map(function(r){return Number(r[w.low])})),max=most(rows.map(function(r){return Number(r[w.high])}));if(max===min)max=min+1;
 var slot=pw/rows.length,bw=Math.max(1.5,Math.min(14,slot*.64)),px=function(i){return L+slot*(i+.5)},py=function(v){return T+ph-(v-min)/(max-min)*ph},svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'prices'});grid(svg,W,L,R,T,ph,min,max);var stepx=Math.max(1,Math.ceil(rows.length/6));rows.forEach(function(r,i){if(i%stepx===0&&rows.length-i>stepx*.6)label(svg,px(i),H-8,show(r[w.date]).slice(0,10),i===0?'start':'middle')});label(svg,W-R,H-8,show(rows[rows.length-1][w.date]).slice(0,10),'end');
 rows.forEach(function(r,i){var o=Number(r[w.open]),c=Number(r[w.close]),up=c>=o,col=up?C[0]:C[1],g=sv('g',{});g.appendChild(sv('line',{x1:px(i),x2:px(i),y1:py(Number(r[w.high])),y2:py(Number(r[w.low])),stroke:col,'stroke-width':1.25}));
  g.appendChild(sv('rect',{x:px(i)-bw/2,y:py(Math.max(o,c)),width:bw,height:Math.max(1.5,Math.abs(py(o)-py(c))),rx:Math.min(2,bw/3),fill:col}));tipOn(g,show(r[w.date])+' — opened '+full(o)+', high '+full(r[w.high])+', low '+full(r[w.low])+', closed '+full(c));svg.appendChild(g)});
 return el('div',{class:'fig'},[legend(['Closed higher','Closed lower']),el('div',{class:'line'},[svg]),asTable(b)])};
DRAW.sparklines=function(b,w){var by={},order=[];(b.rows||[]).forEach(function(r){var k=show(r[w.by]);if(!by[k]){by[k]=[];order.push(k)}by[k].push(r)});if(!order.length)return none();
 return el('div',{class:'fig sparks'},order.slice(0,60).map(function(k){var rs=by[k],vs=rs.map(function(r){return num(r[w.y])}),min=least(vs),max=most(vs),W=160,H=30,first=vs[0],last=vs[vs.length-1],ch=first?(last-first)/Math.abs(first)*100:null;if(max===min)max=min+1;
  var at=function(i){return [(vs.length>1?3+i*(W-6)/(vs.length-1):W-3).toFixed(1),(H-4-(vs[i]-min)/(max-min)*(H-8)).toFixed(1)]},svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':k,style:'width:160px;height:30px'});
  if(vs.length>1)svg.appendChild(sv('polyline',{points:vs.map(function(v,i){return at(i).join(',')}).join(' '),fill:'none',stroke:C[0],'stroke-width':1.75,'stroke-linejoin':'round','stroke-linecap':'round'}));var e=at(vs.length-1);svg.appendChild(sv('circle',{cx:e[0],cy:e[1],r:2.75,fill:C[0]}));
  return el('div',{title:k+' — '+show(rs[0][w.x])+': '+full(first)+' → '+show(rs[rs.length-1][w.x])+': '+full(last)},[named(b,w.by,rs[0][w.by],'nm'),svg,el('span',{class:'vl',text:fmt(last)}),el('small',{class:'muted',text:ch===null||vs.length<2?'':(ch>=0?'+':'')+ch.toFixed(0)+'%'})])}).concat([asTable(b)]))};
DRAW.bubble=function(b,w){var rows=(b.rows||[]).filter(function(r){return given(r[w.x])&&given(r[w.y])}).slice(0,600);if(!rows.length)return none();var W=CW(),H=340,L=50,R=26,T=26,B=36,pw=W-L-R,ph=H-T-B,rx=range(rows,[w.x]),ry=range(rows,[w.y]),top=Math.max(range(rows,[w.size],true)[1],0)||1;
 var kinds=[];if(w.by)rows.forEach(function(r){var k=show(r[w.by]);if(kinds.indexOf(k)<0)kinds.push(k)});var shown=kinds.slice(0,5),colour=function(r){if(!w.by)return C[0];var i=shown.indexOf(show(r[w.by]));return i<0?'var(--muted)':C[i]};
 var px=function(v){return L+(v-rx[0])/(rx[1]-rx[0])*pw},py=function(v){return T+ph-(v-ry[0])/(ry[1]-ry[0])*ph},svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'bubbles'}),fig=el('div',{class:'fig'});
 [0,.25,.5,.75,1].forEach(function(t){var yy=T+ph*(1-t);svg.appendChild(sv('line',{x1:L,x2:W-R,y1:yy,y2:yy,stroke:'var(--line)','stroke-width':1}));label(svg,L-8,yy+4,fmt(ry[0]+(ry[1]-ry[0])*t),'end');label(svg,L+pw*t,H-18,fmt(rx[0]+(rx[1]-rx[0])*t))});
 label(svg,W-R,H-3,w.x+' →','end');label(svg,2,10,'↑ '+w.y,'start');
 rows.slice().sort(function(p,q){return num(q[w.size])-num(p[w.size])}).forEach(function(r){var c=sv('circle',{cx:px(Number(r[w.x])),cy:py(Number(r[w.y])),r:(3+(rows.length>150?9:rows.length>50?14:20)*Math.sqrt(Math.max(0,num(r[w.size]))/top)).toFixed(1),fill:colour(r),'fill-opacity':.55,stroke:'var(--bg)','stroke-width':2});
  tipOn(c,(w.name?show(r[w.name])+' — ':'')+w.x+': '+full(r[w.x])+', '+w.y+': '+full(r[w.y])+', '+w.size+': '+full(r[w.size])+(w.by?', '+show(r[w.by]):''));var go=rowGo(b,r);if(go){c.setAttribute('class','leads');c.addEventListener('click',go)}svg.appendChild(c)});
 if(shown.length>1)fig.appendChild(legend(shown.concat(kinds.length>5?['Other']:[])));fig.appendChild(el('div',{class:'line'},[svg]));fig.appendChild(el('p',{class:'muted',text:'The size of each circle is '+w.size+'.'}));fig.appendChild(asTable(b));return fig};
DRAW.slope=function(b,w){var ys=ysOf(w),rows=(b.rows||[]).slice(0,14);if(!rows.length)return none();if(ys.length<2)return DRAW.bar(b,w);var a=ys[0],z=ys[1],rg=range(rows,[a,z]),W=CW(),H=Math.max(220,rows.length*26+60),T=34,B=16,x0=Math.round(W*.32),x1=Math.round(W*.68),ph=H-T-B,py=function(v){return T+ph-(v-rg[0])/(rg[1]-rg[0])*ph};
 var svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'slope'});label(svg,x0,16,String(a),'middle',12,'var(--fg)');label(svg,x1,16,String(z),'middle',12,'var(--fg)');[x0,x1].forEach(function(x){svg.appendChild(sv('line',{x1:x,x2:x,y1:T-6,y2:H-B+6,stroke:'var(--line)','stroke-width':1}))});
 var used={l:[],r:[]},free=function(side,y){var u=used[side];for(var k=0;k<40;k++){if(!u.some(function(v){return Math.abs(v-y)<13}))break;y+=13}u.push(y);return y};
 rows.slice().sort(function(p,q){return num(q[z])-num(p[z])}).forEach(function(r){var ya=py(num(r[a])),yz=py(num(r[z])),up=num(r[z])>=num(r[a]),g=sv('g',{});g.appendChild(sv('line',{x1:x0,y1:ya,x2:x1,y2:yz,stroke:up?C[0]:C[1],'stroke-width':2,'stroke-linecap':'round'}));
  g.appendChild(sv('circle',{cx:x0,cy:ya,r:4,fill:up?C[0]:C[1],stroke:'var(--bg)','stroke-width':1.5}));g.appendChild(sv('circle',{cx:x1,cy:yz,r:4,fill:up?C[0]:C[1],stroke:'var(--bg)','stroke-width':1.5}));
  label(g,x0-10,free('l',ya)+4,show(r[w.x]).slice(0,24)+'  '+fmt(num(r[a])),'end',11,'var(--fg)');label(g,x1+10,free('r',yz)+4,fmt(num(r[z]))+'  '+show(r[w.x]).slice(0,24),'start',11,'var(--fg)');
  tipOn(g,show(r[w.x])+' — '+a+': '+full(r[a])+' → '+z+': '+full(r[z]));svg.appendChild(g)});
 return el('div',{class:'fig'},[legend(['Went up','Went down']),el('div',{class:'line'},[svg]),asTable(b)])};
DRAW.code=function(b){var rows=(b.rows||[]).slice(0,5);if(!rows.length)return none();
 return el('div',{class:'fig'},rows.map(function(r){var k=Object.keys(r).filter(function(x){return x!=='id'})[0]||'id',v=r[k],s;if(typeof v==='string'){try{s=/^\s*[\[{]/.test(v)?JSON.stringify(JSON.parse(v),null,2):v}catch(e){s=v}}else s=v===null||v===undefined?'':JSON.stringify(v,null,2);return el('pre',{class:'codeb',text:s})}))};
DRAW.crosstab=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var xs=[],ys=[],at={};rows.forEach(function(r){var a=show(r[w.x]),c=show(r[w.y]);if(xs.indexOf(a)<0)xs.push(a);if(ys.indexOf(c)<0)ys.push(c);at[c+'\u0001'+a]=(at[c+'\u0001'+a]||0)+num(r[w.value])});inOrder(xs);xs=xs.slice(0,24);ys=ys.slice(0,200);
 var t=el('table',{class:'xt'}),colsum={},all=0;t.appendChild(el('tr',{},[el('th',{text:w.y+' \\ '+w.x})].concat(xs.map(function(a){return el('th',{class:'n',text:a})})).concat([el('th',{class:'n',text:L('Total')})])));
 ys.forEach(function(c){var sum=0;t.appendChild(el('tr',{},[el('td',{},[named(b,w.y,c,'')])].concat(xs.map(function(a){var v=at[c+'\u0001'+a];if(v!==undefined){sum+=v;colsum[a]=(colsum[a]||0)+v}return el('td',{class:'n',text:v===undefined?'':full(Math.round(v*100)/100)})})).concat([el('td',{class:'n'},[el('b',{text:full(Math.round(sum*100)/100)})])])));all+=sum});
 t.appendChild(el('tr',{},[el('td',{},[el('b',{text:L('Total')})])].concat(xs.map(function(a){return el('td',{class:'n'},[el('b',{text:full(Math.round((colsum[a]||0)*100)/100)})])})).concat([el('td',{class:'n'},[el('b',{text:full(Math.round(all*100)/100)})])])));
 return el('div',{class:'fig scrollx'},[t])};
DRAW.layers=function(b,w){var rows=(b.rows||[]).slice(0,400),ys=ysOf(w),x=w.x,fig=el('div',{class:'fig'});if(!rows.length)return none();if(rows.length<2)return DRAW.bar(b,w,true);
 var W=CW(),H=260,L=46,R=12,T=10,B=26,pw=W-L-R,ph=H-T-B,max=most(rows.map(function(r){return ys.reduce(function(a,y){return a+Math.max(0,num(r[y]))},0)}))||1,px=function(i){return L+i*pw/(rows.length-1)},py=function(v){return T+ph-v/max*ph};
 fig.appendChild(legend(ys));var svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'chart'});axes(svg,W,H,L,R,T,B,0,max,rows,x,px);var base=rows.map(function(){return 0});
 ys.forEach(function(y,k){var topv=rows.map(function(r,i){return base[i]+Math.max(0,num(r[y]))}),up=topv.map(function(v,i){return px(i)+','+py(v)}),down=base.map(function(v,i){return px(i)+','+py(v)}).reverse();
  svg.appendChild(sv('polygon',{points:up.concat(down).join(' '),fill:C[k],'fill-opacity':.78,stroke:'var(--bg)','stroke-width':1.5,'stroke-linejoin':'round'}));base=topv});
 var cross=sv('line',{y1:T,y2:T+ph,stroke:'var(--muted)','stroke-width':1,'stroke-dasharray':'3 3',visibility:'hidden'});svg.appendChild(cross);var tip=el('div',{class:'tip',hidden:true}),wrap=el('div',{class:'line'},[svg,tip]);
 svg.addEventListener('mousemove',function(e){var bx=svg.getBoundingClientRect(),sx=(e.clientX-bx.left)/bx.width*W,i=Math.max(0,Math.min(rows.length-1,Math.round((sx-L)/pw*(rows.length-1)))),r=rows[i],sum=0;cross.setAttribute('x1',px(i));cross.setAttribute('x2',px(i));cross.setAttribute('visibility','visible');
  clear(tip);tip.appendChild(el('b',{text:show(r[x])}));ys.forEach(function(y){sum+=Math.max(0,num(r[y]));tip.appendChild(el('div',{text:y+': '+full(r[y])}))});tip.appendChild(el('div',{text:'Together: '+full(Math.round(sum*100)/100)}));tip.hidden=false;tip.style.left=(px(i)/W*100)+'%';tip.style.top=(py(sum)/H*100)+'%'});
 svg.addEventListener('mouseleave',function(){tip.hidden=true;cross.setAttribute('visibility','hidden')});fig.appendChild(wrap);fig.appendChild(asTable(b));return fig};
DRAW.links=function(b,w){var rows=(b.rows||[]).filter(function(r){return isUrl(r[w.url])}).slice(0,120);if(!rows.length)return none();
 return el('div',{class:'fig tiles'},rows.map(function(r){return el('a',{href:show(r[w.url]),target:'_blank',rel:'noopener noreferrer'},[el('b',{text:show(r[w.title])}),w.note&&r[w.note]!==null&&r[w.note]!==undefined?el('small',{text:show(r[w.note])}):null,el('small',{text:show(r[w.url]).replace(/^https?:\/\//,'').split('/')[0]+' ↗'})])}))};
// The larger components (maps, three dimensions) are parts of the console asked for when a page first has one.
var LIBS={},LIBAT='/lib/';
function lib(name){if(!LIBS[name])LIBS[name]=import(LIBAT+name+'.js');LIBS[name].catch(function(){delete LIBS[name]});return LIBS[name]}
function heavy(name,fn,cls){DRAW[fn]=function(b,w){var hold=el('div',{class:'fig '+cls},[el('div',{class:'media wait',text:L('…')})]);
  lib(name).then(function(m){clear(hold);m[fn](hold,b,w,{show:show,full:full,fmt:fmt,leadOn:leadOn,rowGo:rowGo,isUrl:isUrl,bytesOf:bytesOf,opts:(typeof ME==='object'&&ME&&ME.map)||{}})}).catch(function(){clear(hold);hold.appendChild(el('p',{class:'muted',text:L('This cannot be drawn here; the rows are below.')}));hold.appendChild(table(b.rows||[]))});
  if(fn!=='model')hold.appendChild(asTable(b));return hold}}
heavy('map','map','geo');heavy('map','density','geo');heavy('map','shapes','geo');heavy('map','clusters','geo');heavy('map','track','geo');heavy('map','flows','geo');heavy('map','countries','geo');heavy('map','gridmap','geo');heavy('space','scatter3d','geo');heavy('space','model','geo');heavy('splat','world','geo');heavy('space','bars3d','geo');heavy('space','surface','geo');heavy('space','globe','geo');
// A tree: each row under the row its parent field names. Rows whose parent is not among them stand at the top.
DRAW.tree=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var kids={},ids={};rows.forEach(function(r){ids[show(r.id!==undefined?r.id:r[w.title])]=1});
 rows.forEach(function(r){var p=show(r[w.parent]);if(!ids[p])p='';(kids[p]=kids[p]||[]).push(r)});var seen=0;
 function branch(p,depth){var ul=el('ul',{class:'tree'});(kids[p]||[]).forEach(function(r){if(seen++>2000)return;var id=show(r.id!==undefined?r.id:r[w.title]),has=(kids[id]||[]).length&&depth<12&&id!==p;
   var line=goable(el('div',{class:'tl'},[named(b,w.title,r[w.title],'nm'),w.note&&show(r[w.note])?el('small',{text:show(r[w.note])}):null,has?el('small',{class:'muted',text:String(kids[id].length)}):null,w.value?el('span',{class:'vl',text:full(r[w.value])}):null]),b,r);
   if(!has){ul.appendChild(el('li',{},[line]));return}
   var d=el('details',{});if(depth<1)d.open=true;var sum=el('summary',{},[line]);d.appendChild(sum);var filled=false;var fillIn=function(){if(filled)return;filled=true;d.appendChild(branch(id,depth+1))};if(d.open)fillIn();d.addEventListener('toggle',fillIn);ul.appendChild(el('li',{},[d]))});return ul}
 return el('div',{class:'fig'},[branch('',0)])};
// A network: a row a tie. Laid out by a few hundred rounds of push and pull, then drawn once.
DRAW.network=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.from])&&has(r[w.to])}).slice(0,1500);if(!rows.length)return none();
 var ns={},list=[],node=function(v){var k=show(v);if(!ns[k]){ns[k]={k:k,raw:v,d:0,x:0,y:0,vx:0,vy:0};list.push(ns[k])}return ns[k]};
 var ties=rows.map(function(r){var a=node(r[w.from]),c=node(r[w.to]);a.d++;c.d++;return {a:a,c:c,v:w.value?Math.max(0,num(r[w.value])):1}});
 if(list.length>400){list.sort(function(p,q){return q.d-p.d});var keep={};list.slice(0,400).forEach(function(n){keep[n.k]=1});list=list.slice(0,400);ties=ties.filter(function(t){return keep[t.a.k]&&keep[t.c.k]})}
 var N=list.length,W=CW(),H=460;list.forEach(function(n,i){var t=i*2.399963,r=Math.sqrt((i+0.5)/N)*180;n.x=Math.cos(t)*r;n.y=Math.sin(t)*r});
 var rounds=N>200?120:260,k=Math.sqrt(W*H/Math.max(N,1))*0.55;
 for(var it=0;it<rounds;it++){var cool=1-it/rounds;for(var i=0;i<N;i++){var p=list[i];for(var j=i+1;j<N;j++){var q=list[j],dx=p.x-q.x,dy=p.y-q.y,d2=dx*dx+dy*dy||0.01,f=k*k/d2;p.vx+=dx*f;p.vy+=dy*f;q.vx-=dx*f;q.vy-=dy*f}}
  ties.forEach(function(t){var dx=t.a.x-t.c.x,dy=t.a.y-t.c.y,d=Math.sqrt(dx*dx+dy*dy)||0.01,f=d/k;t.a.vx-=dx*f;t.a.vy-=dy*f;t.c.vx+=dx*f;t.c.vy+=dy*f});
  list.forEach(function(n){n.vx-=n.x*0.4;n.vy-=n.y*0.4;var v=Math.sqrt(n.vx*n.vx+n.vy*n.vy)||1,m=Math.min(v,30*cool+1);n.x+=n.vx/v*m;n.y+=n.vy/v*m;n.vx=0;n.vy=0})}
 var x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;list.forEach(function(n){x0=Math.min(x0,n.x);x1=Math.max(x1,n.x);y0=Math.min(y0,n.y);y1=Math.max(y1,n.y)});var sx=(W-90)/((x1-x0)||1),sy=(H-50)/((y1-y0)||1);
 list.forEach(function(n){n.x=45+(n.x-x0)*sx;n.y=25+(n.y-y0)*sy});var topD=Math.max.apply(null,list.map(function(n){return n.d})),topV=Math.max.apply(null,ties.map(function(t){return t.v}))||1;
 var svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'network',class:'net'}),tipEl=el('div',{class:'muted',style:'min-height:18px;font-size:12.5px',text:fmt(N)+' things, '+fmt(ties.length)+' ties'});
 ties.forEach(function(t){t.el=sv('line',{x1:t.a.x,y1:t.a.y,x2:t.c.x,y2:t.c.y,stroke:'var(--line)','stroke-width':(0.8+2.6*Math.sqrt(t.v/topV)).toFixed(2)});svg.appendChild(t.el)});
 ties.forEach(function(t){[[t.a,t.c],[t.c,t.a]].forEach(function(z){var n=z[0],m=z[1];if(n.d===1&&m!==n){var dx=n.x-m.x,dy=n.y-m.y,d=Math.sqrt(dx*dx+dy*dy)||1;n.out=[dx/d,dy/d]}})});
 var labelled=list.slice().sort(function(p,q){return q.d-p.d}).slice(0,N<=30?N:14).reduce(function(a,n){a[n.k]=1;return a},{});
 list.forEach(function(n){var r=4+7*Math.sqrt(n.d/topD),go=leadOn((b.links||{})[w.from],n.raw)||leadOn((b.links||{})[w.to],n.raw);
  var g=sv('g',{class:'nd'+(go?' leads':''),tabindex:'0'},[sv('circle',{cx:n.x,cy:n.y,r:r.toFixed(1),fill:'var(--s1)',stroke:'var(--bg)','stroke-width':2}),labelled[n.k]?sv('text',n.out?{x:(n.x+n.out[0]*(r+5)).toFixed(1),y:(n.y+n.out[1]*(r+5)+4).toFixed(1),'text-anchor':n.out[0]>0.35?'start':n.out[0]<-0.35?'end':'middle','font-size':11,fill:'var(--fg)'}:{x:n.x,y:n.y-r-4,'text-anchor':'middle','font-size':11,fill:'var(--fg)'}):null]);
  if(labelled[n.k])g.lastChild.textContent=n.k.length>22?n.k.slice(0,21)+'…':n.k;
  var on=function(){tipEl.textContent=n.k+' — '+n.d+(n.d===1?' tie':' ties');ties.forEach(function(t){var mine=t.a===n||t.c===n;t.el.setAttribute('stroke',mine?'var(--s1)':'var(--line)');t.el.setAttribute('opacity',mine?1:0.35)})};
  var off=function(){tipEl.textContent=fmt(N)+' things, '+fmt(ties.length)+' ties';ties.forEach(function(t){t.el.setAttribute('stroke','var(--line)');t.el.setAttribute('opacity',1)})};
  g.addEventListener('mouseenter',on);g.addEventListener('focus',on);g.addEventListener('mouseleave',off);g.addEventListener('blur',off);if(go)g.addEventListener('click',go);svg.appendChild(g)});
 return el('div',{class:'fig'},[svg,tipEl,asTable(b)])};
// A flow: bands from the left names to the right names, each as wide as its amount.
DRAW.flow=function(b,w){var rows=(b.rows||[]).map(function(r){return {f:show(r[w.from]),t:show(r[w.to]),v:Math.max(0,num(r[w.value])),r:r}}).filter(function(r){return r.v>0&&r.f!==''&&r.t!==''}).sort(function(p,q){return q.v-p.v}).slice(0,60);if(!rows.length)return none();
 var L={},R={},total=0;rows.forEach(function(r){L[r.f]=(L[r.f]||0)+r.v;R[r.t]=(R[r.t]||0)+r.v;total+=r.v});
 var ln=Object.keys(L).sort(function(p,q){return L[q]-L[p]}),rn=Object.keys(R).sort(function(p,q){return R[q]-R[p]}),gap=8,W=CW(),H=Math.max(220,Math.min(560,Math.max(ln.length,rn.length)*30)),x0=W<560?112:170,x1=W-x0,bw=10;
 var place=function(names,sums){var room=H-gap*(names.length-1),y=0,at={};names.forEach(function(n){var h=Math.max(2,sums[n]/total*room);at[n]={y:y,h:h,used:0};y+=h+gap});return at},la=place(ln,L),ra=place(rn,R);
 var svg=sv('svg',{viewBox:'0 0 '+W+' '+(H+4),role:'img','aria-label':b.title||'flow',class:'net'}),tipEl=el('div',{class:'muted',style:'min-height:18px;font-size:12.5px',text:fmt(total)+' in all'});
 rows.forEach(function(r){var a=la[r.f],c=ra[r.t],h1=r.v/L[r.f]*a.h,h2=r.v/R[r.t]*c.h,y1=a.y+a.used,y2=c.y+c.used;a.used+=h1;c.used+=h2;var mx=(x0+x1)/2,ci=ln.indexOf(r.f)%6;
  var p=sv('path',{d:'M'+(x0+bw)+' '+y1+'C'+mx+' '+y1+' '+mx+' '+y2+' '+x1+' '+y2+'L'+x1+' '+(y2+h2)+'C'+mx+' '+(y2+h2)+' '+mx+' '+(y1+h1)+' '+(x0+bw)+' '+(y1+h1)+'Z',fill:C[ci],opacity:0.35});
  p.addEventListener('mouseenter',function(){p.setAttribute('opacity',0.7);tipEl.textContent=r.f+' → '+r.t+': '+full(r.v)});p.addEventListener('mouseleave',function(){p.setAttribute('opacity',0.35);tipEl.textContent=fmt(total)+' in all'});
  var go=rowGo(b,r.r);if(go){p.setAttribute('class','leads');p.addEventListener('click',go)}svg.appendChild(p)});
 var bars=function(names,at,x,sums,left,field){names.forEach(function(n,i){var a=at[n];svg.appendChild(sv('rect',{x:x,y:a.y,width:bw,height:a.h,rx:2,fill:left?C[i%6]:'var(--muted)'}));
   var t=sv('text',{x:left?x-8:x+bw+8,y:a.y+a.h/2+4,'text-anchor':left?'end':'start','font-size':12,fill:'var(--fg)'});t.textContent=(n.length>20?n.slice(0,19)+'…':n)+'  '+fmt(sums[n]);svg.appendChild(t)})};
 bars(ln,la,x0,L,true);bars(rn,ra,x1,R,false);return el('div',{class:'fig'},[svg,tipEl,asTable(b)])};
DRAW.text=function(b){var rs=b.rows||[];if(!rs.length)return none();return el('div',{},rs.map(function(r){return words(show(r[Object.keys(r)[0]]))}))};
// How a page's blocks are laid out: one under the other, one at a time by title (tabs), or one at a time in order (slides).
function layOut(p,right,each){var hs=p.blocks.map(function(b){var h=el('div');each(b,h);return h});
 if(p.layout!=='tabs'&&p.layout!=='slides'||hs.length<2){hs.forEach(function(h){right.appendChild(h)});return}
 var at=0,bar=el('div',{class:p.layout==='tabs'?'ptabs':'pslide'}),stage=el('div',{class:p.layout==='slides'?'stage':null});
 function go(i){at=Math.max(0,Math.min(hs.length-1,i));clear(stage).appendChild(hs[at]);clear(bar);
  if(p.layout==='tabs')p.blocks.forEach(function(b,i){bar.appendChild(el('button',{class:i===at?'on':null,text:b.title||('Part '+(i+1)),on:{click:function(){go(i)}}}))});
  else{bar.appendChild(el('button',{class:'act',text:L('←'),disabled:at===0,on:{click:function(){go(at-1)}}}));bar.appendChild(el('span',{class:'muted',text:(at+1)+' / '+hs.length}));bar.appendChild(el('button',{class:'act',text:L('→'),disabled:at===hs.length-1,on:{click:function(){go(at+1)}}}))}}
 if(p.layout==='slides'){stage.tabIndex=0;stage.addEventListener('keydown',function(e){if(e.target!==stage)return;if(e.key==='ArrowRight'||e.key===' ')go(at+1);if(e.key==='ArrowLeft')go(at-1)})}
 right.appendChild(p.layout==='tabs'?bar:stage);right.appendChild(p.layout==='tabs'?stage:bar);go(0)}
// A page is a template; a visit may fill in its params. They go with every read of the page, and into its address.
var PAGEPR={};
function withP(a,id){if(PAGEPR[id])a.params=PAGEPR[id];return a}
function hashOf(id,pre){var q=[];pre=pre||{};for(var k in (pre.params||{}))q.push(encodeURIComponent(k)+'='+encodeURIComponent(pre.params[k]));if(pre.block!==undefined&&(pre.q||pre.filters)){q.push('_block='+pre.block);if(pre.q)q.push('_q='+encodeURIComponent(pre.q));for(var f in (pre.filters||{}))q.push('_f.'+encodeURIComponent(f)+'='+encodeURIComponent(pre.filters[f]))}
 return '#/page/'+encodeURIComponent(id)+(q.length?'?'+q.join('&'):'')}
function fromHash(h){var m=/^#\/page\/([^?]+)(?:\?(.*))?$/.exec(h||location.hash);if(!m)return null;var pre={},any=false;(m[2]||'').split('&').filter(Boolean).forEach(function(kv){var i=kv.indexOf('='),k=decodeURIComponent(kv.slice(0,i)),v=decodeURIComponent(kv.slice(i+1));
  if(k==='_block')pre.block=Number(v)||0;else if(k==='_q')pre.q=v;else if(k.indexOf('_f.')===0){pre.filters=pre.filters||{};pre.filters[k.slice(3)]=v}else{pre.params=pre.params||{};pre.params[k]=/^-?\d+(\.\d+)?$/.test(v)?Number(v):v}any=true});
 if(pre.block===undefined&&(pre.q||pre.filters))pre.block=0;return {id:decodeURIComponent(m[1]),pre:any?pre:null}}
var PAGEHOLD={};
// After something was put in: the parts of the page that read are read again (what takes input stays as it is).
function reshow(id){(PAGEHOLD[id]||[]).forEach(function(x){if(x.b.inputs||x.b.text!==undefined)return;call('page.show',withP({id:id,block:x.b.block},id)).then(function(p){var nb=p.blocks[0];nb.of=x.b.of;x.b=nb;block(id,nb,x.holder,{})}).catch(function(){})})}
function pageInto(id,right,pre){clear(right);PAGEHOLD[id]=[];var PR=pre&&pre.params?pre.params:null;PAGEPR[id]=PR;call('page.show',withP({id:id},id)).then(function(p){right.appendChild(el('h2',{text:p.title}));if(p.means)right.appendChild(el('p',{class:'note',text:p.means}));
   layOut(p,right,function(b,holder){
    PAGEHOLD[id]=(PAGEHOLD[id]||[]).filter(function(x){return x.b.block!==b.block});PAGEHOLD[id].push({b:b,holder:holder});
    if(pre&&pre.block===b.block){var st={q:pre.q||'',filters:pre.filters||{}},a={id:id,block:b.block};if(pre.q)a.q=pre.q;if(pre.filters)a.filters=pre.filters;
     call('page.show',withP(a,id)).then(function(n){block(id,n.blocks[0],holder,st)}).catch(function(){block(id,b,holder,{})})}
    else block(id,b,holder,{})});
   // What else there is about the same things: the other pages that show them, and the classes themselves.
   var more=[];(p.related||[]).forEach(function(r){more.push(el('a',{class:'chip go',text:r.title||r.id,on:{click:function(){if(GO_PAGE)GO_PAGE(r.id)}}}))});
   (p.classes||[]).forEach(function(k){more.push(el('a',{class:'chip go data',title:L('The class and its objects, as the database keeps them'),text:'Data: '+k['class'],on:{click:function(){OPEN_CLASS=k['class'];go('classes')}}}))});
   if(more.length)right.appendChild(el('div',{class:'seealso'},[el('span',{class:'muted',text:L('See also')})].concat(more)))}).catch(function(e){fail(right,e)})}
function block(id,b,holder,st,open){clear(holder);if(b.title)holder.appendChild(el('h3',{},[b.title+' '].concat(open&&b.of?[el('a',{class:'back',text:'in '+b.of,on:{click:open}})]:[])));
  if(b.text!==undefined){holder.appendChild(words(b.text));return}
  var q=null,inputs={};var again=function(offset){var f={};Object.keys(inputs).forEach(function(k){if(inputs[k].value.trim()!=='')f[k]=inputs[k].value.trim()});var next={q:q?q.value:'',filters:f};
   next.sort=st.sort||'';var args={id:id,block:b.block};if(next.q)args.q=next.q;if(Object.keys(f).length)args.filters=f;if(offset)args.offset=offset;if(next.sort&&!next.q)args.sort=next.sort;
   call('page.show',withP(args,id)).then(function(p){var nb=p.blocks[0];nb.of=b.of;if(open&&b.title)nb.title=b.title;block(id,nb,holder,next,open)}).catch(function(e){fail(holder,e)})};
  if(b.search||b.filters){var row=[];
   if(b.search){q=el('input',{class:'grow',placeholder:L('Words to find'),value:st.q||''});q.addEventListener('keydown',function(e){if(e.key==='Enter')again(0)});row.push(q)}
   (b.filters||[]).forEach(function(f){var cur=(st.filters||{})[f]||'',i=el('input',{placeholder:f,value:cur,title:L('A value; for a number or a date also a range: >= 6, < 10, 6..7')}),slot=el('span',{},[i]);i.addEventListener('keydown',function(e){if(e.key==='Enter')again(0)});inputs[f]=i;row.push(slot);
    // the values there are, to choose from — when they are few enough to read
    call('page.show',withP({id:id,block:b.block,options:f},id)).then(function(o){var ops=o.options||[];if(!ops.length||ops.length>120)return;
      // numbers and dates are narrowed by a range as well (>= 6, 2026-12-01..2026-12-31): they stay a box to write in
      if(ops.every(function(x){return typeof x.value==='number'||/^\d{4}-\d\d(-\d\d)?([T ].*)?$/.test(String(x.value))})){inputs[f].placeholder=f+' (6, >= 6, 6..7)';return}var sel=el('select',{title:f},[el('option',{value:'',text:f+': all'})].concat(ops.map(function(x){return el('option',{value:String(x.value),text:show(x.value)+'  ('+fmt(x.n)+')'})})));
      sel.value=String(inputs[f].value||'');if(sel.value!==String(inputs[f].value||''))return;sel.addEventListener('change',function(){again(0)});inputs[f]=sel;clear(slot).appendChild(sel)}).catch(function(){})});
   row.push(el('button',{class:'act primary',text:L('Find'),on:{click:function(){again(0)}}}));holder.appendChild(el('div',{class:'row'},row))}
  b.page=id;b.params=PAGEPR[id]||null;var d=b.show&&DRAW[b.show];if(d){try{holder.appendChild(d(b,b['with']||{}))}catch(e){holder.appendChild(table(b.rows||[],null,null,b.links))}}
  else holder.appendChild(table(b.rows||[],null,b.open?function(r){var go=rowGo(b,r);if(go)go()}:(b.keys&&(b.yours||[]).some(Boolean))?function(r){var i=(b.rows||[]).indexOf(r);if(i>=0)editRow(b,i,holder)}:null,b.links,st.q?null:{by:st.sort||'',go:function(by){st.sort=by;again(0)}},b.names));
  if(b.keys&&!{check:1,write:1,grid:1,pick:1,counter:1}[b.show]&&(b.yours||[]).some(Boolean)){if(!b.show||b.show==='table')holder.appendChild(el('p',{class:'told',text:L('Click a row of yours to change it.')}));
   else{var mine=el('select',{},[el('option',{value:'',text:L('Change one of yours…')})].concat((b.rows||[]).map(function(r,i){if(!b.yours[i])return null;var ks=Object.keys(r);return el('option',{value:String(i),text:show(r[ks[0]])+(ks[1]?' · '+show(r[ks[1]]):'')})}).filter(Boolean)));mine.addEventListener('change',function(){if(mine.value!=='')editRow(b,Number(mine.value),holder)});holder.appendChild(el('div',{class:'row'},[mine]))}}
  var foot=[];if(b.total!==undefined&&(!b.show||b.total>(b.rows||[]).length))foot.push(el('span',{class:'muted',text:b.total+' in all '}));
  if(b.more){var off=Number(String(b.more).replace(/\D+/g,''))||0;foot.push(el('button',{class:'act',text:L('More'),on:{click:function(){again(off)}}}))}
  if(foot.length)holder.appendChild(el('div',{class:'row'},foot))}
// ── what a reader puts in. Every one of these calls page.enter: the page says which fields, the reader gives the values. ──
function lab(k){k=String(k).replace(/_/g,' ');return k.charAt(0).toUpperCase()+k.slice(1)}
function inputFor(f,val){var i,t=f.type;
 if(f.choices){i=el('select',{},[el('option',{value:'',text:L('—')})].concat(f.choices.map(function(c){return el('option',{value:String(c),text:String(c)})})));if(val!=null)i.value=String(val);return {node:i,get:function(){return i.value===''?undefined:(t==='number'?Number(i.value):i.value)}}}
 if(t==='flag'){i=el('input',{type:'checkbox'});i.checked=val===true;return {node:i,flag:true,get:function(){return i.checked}}}
 if(t==='number'){i=el('input',{type:'number',step:'any',value:val==null?'':String(val)});return {node:i,get:function(){return i.value.trim()===''?undefined:Number(i.value)}}}
 if(t==='date'){i=el('input',{type:'date',value:val==null?'':String(val).slice(0,10)});return {node:i,get:function(){return i.value===''?undefined:i.value}}}
 if(t==='list'){i=el('input',{placeholder:L('one, two, three'),value:Array.isArray(val)?val.join(', '):''});return {node:i,get:function(){var a=i.value.split(',').map(function(x){return x.trim()}).filter(Boolean);return a.length?a:undefined}}}
 if(t==='place'){i=el('input',{placeholder:L('latitude, longitude'),value:val&&val.lat!=null?val.lat+', '+val.lon:''});return {node:i,get:function(){var a=i.value.split(',').map(function(x){return Number(x.trim())});return i.value.trim()===''?undefined:{lat:a[0],lon:a[1]}}}}
 i=f.long?el('textarea',{rows:'4'}):el('input',{type:/^(url|link|website)$/.test(f.key)?'url':'text'});i.value=val==null?'':String(val);return {node:i,get:function(){return i.value.trim()===''?undefined:i.value.trim()}}}
function field(x){return el('label',{class:x.flag?'tick':null,title:x.f.means||null},x.flag?[x.node,el('span',{text:lab(x.f.key)})]:[el('span',{text:lab(x.f.key)+(x.f.required?' *':'')}),x.node])}
function closed(b){return el('p',{class:'muted',text:L(b.why||'Not open to you.')})}
function enter(b,ins,extra,said,btn,after){var d=extra||{};ins.forEach(function(x){var v=x.get();if(v!==undefined)d[x.f.key]=v});said.className='told';said.textContent='';if(btn)btn.disabled=true;
 call('page.enter',withP({id:b.page,block:b.block,data:d},b.page)).then(function(r){if(btn)btn.disabled=false;said.textContent=L(r.done||'Added.');after();reshow(b.page);setTimeout(function(){if(PAGEHOLD[b.page])reshow(b.page)},5000);setTimeout(function(){if(PAGEHOLD[b.page])reshow(b.page)},15000)}).catch(function(e){if(btn)btn.disabled=false;said.className='told bad';said.textContent=String(e&&e.message||e)})}
DRAW.form=function(b,w){if(!b.can)return closed(b);var ins=(b.inputs||[]).map(function(f){var x=inputFor(f);x.f=f;return x}),said=el('span',{class:'told'}),btn=el('button',{class:'act primary',text:L(w.button||'Add')});
 var box=el('form',{class:'fig entry'},ins.map(field).concat([el('div',{class:'row'},[btn,said])]));box.addEventListener('submit',function(e){e.preventDefault();enter(b,ins,null,said,btn,function(){box.reset()})});return box};
DRAW.quick=function(b,w){if(!b.can)return closed(b);var fs=b.inputs||[],first=el('input',{placeholder:w.placeholder?L(w.placeholder):lab(fs[0].key)+'…',autocomplete:'off',type:/^(url|link|website)$/.test(fs[0].key)?'url':'text'}),rest=fs.slice(1).map(function(f){var x=inputFor(f);x.f=f;return x}),said=el('span',{class:'told'}),btn=el('button',{class:'act primary',text:w.button||'Add'});
 var more=el('div',{class:'entry'},rest.map(field));more.hidden=true;var box=el('form',{class:'fig quick'},[el('div',{class:'ql'},[first,btn]),el('div',{class:'row'},(rest.length?[el('a',{text:L('More details'),on:{click:function(){more.hidden=!more.hidden}}})]:[]).concat([said])),more]);
 box.addEventListener('submit',function(e){e.preventDefault();var v=first.value.trim();if(!v){first.focus();return}var x={};x[fs[0].key]=fs[0].type==='number'?Number(v):v;enter(b,more.hidden?[]:rest,x,said,btn,function(){box.reset();first.focus()})});return box};
DRAW.rate=function(b,w){if(!b.can)return closed(b);var fs=b.inputs||[],most=Math.max(2,Math.min(10,Number(w.most)||5)),mark=0,rest=fs.slice(1).map(function(f){var x=inputFor(f);x.f=f;return x}),said=el('span',{class:'told'}),btn=el('button',{class:'act primary',text:w.button||'Send'}),stars=[];
 function paint(n){stars.forEach(function(s,i){s.className=i<n?'on':''})}
 function send(){if(!mark){said.className='told bad';said.textContent=L('Choose a mark first.');return}var x={};x[fs[0].key]=mark;enter(b,rest,x,said,btn,function(){mark=0;paint(0);box.reset()})}
 for(var n=1;n<=most;n++)(function(n){var s=el('button',{type:'button',text:L('★'),title:n+' of '+most,'aria-label':n+' of '+most,on:{click:function(){mark=n;paint(n);if(!rest.length)send()},mouseenter:function(){paint(n)},mouseleave:function(){paint(mark)}}});stars.push(s)})(n);
 var box=el('form',{class:'fig entry'},[el('div',{class:'stars'},stars.concat(rest.length?[]:[said]))].concat(rest.map(field)).concat(rest.length?[el('div',{class:'row'},[btn,said])]:[]));box.addEventListener('submit',function(e){e.preventDefault();send()});return box};
DRAW.check=function(b,w){var rows=b.rows||[];if(!rows.length)return none();return el('div',{class:'fig chk'},rows.map(function(r,i){var can=!!(b.yours&&b.yours[i]),c=el('input',{type:'checkbox'});c.checked=r[w.done]===true;c.disabled=!can;
  var line=el('label',{class:'ci'+(c.checked?' done':'')},[c,el('div',{},[el('b',{text:show(r[w.title])})].concat(w.note&&r[w.note]!=null&&r[w.note]!==''?[el('small',{text:show(r[w.note])})]:[]))]);
  c.addEventListener('change',function(){var d={};d[w.done]=c.checked;line.className='ci'+(c.checked?' done':'');call('page.enter',withP({id:b.page,block:b.block,object:b.keys[i],data:d},b.page)).then(function(){r[w.done]=c.checked;(PAGEHOLD[b.page]||[]).forEach(function(x){if(x.b.block===b.block||x.b.inputs||x.b.text!==undefined)return;call('page.show',withP({id:b.page,block:x.b.block},b.page)).then(function(p){x.b=p.blocks[0];block(b.page,x.b,x.holder,{})}).catch(function(){})})}).catch(function(e){c.checked=!c.checked;line.className='ci'+(c.checked?' done':'');line.title=String(e&&e.message||e)})});return line}))};
// A row changed in place (a block that names the field in edit): the change is sent as the reader, and the page's other parts read again.
function saveRow(b,i,d){return call('page.enter',withP({id:b.page,block:b.block,object:b.keys[i],data:d},b.page)).then(function(r){(PAGEHOLD[b.page]||[]).forEach(function(x){if(x.b.block===b.block||x.b.inputs||x.b.text!==undefined)return;call('page.show',withP({id:b.page,block:x.b.block},b.page)).then(function(p){x.b=p.blocks[0];block(b.page,x.b,x.holder,{})}).catch(function(){})});return r})}
function mine(b,i){return !!(b.yours&&b.yours[i])}
DRAW.poll=function(b,w){if(!b.can)return closed(b);var f=(b.inputs||[])[0],said=el('span',{class:'told'}),opts=(f&&f.choices)||[];if(!opts.length)return el('p',{class:'muted',text:L('A poll needs choices for its first field.')});
 var btns=opts.map(function(c){var bt=el('button',{type:'button',class:'opt',text:String(c),on:{click:function(){btns.forEach(function(x){x.disabled=true});var x={};x[f.key]=f.type==='number'?Number(c):c;bt.className='opt on';enter(b,[],x,said,null,function(){setTimeout(function(){btns.forEach(function(y){y.disabled=false;y.className='opt'})},1200)})}}});return bt});
 return el('div',{class:'fig poll'},[w.question?el('h4',{text:L(w.question)}):null,el('div',{class:'opts'},btns),said])};
DRAW.slider=function(b,w){if(!b.can)return closed(b);var fs=b.inputs||[],lo=typeof w.min==='number'?w.min:0,hi=typeof w.max==='number'?w.max:100,st=typeof w.step==='number'&&w.step>0?w.step:1,r=el('input',{type:'range',min:String(lo),max:String(hi),step:String(st),value:String((lo+hi)/2)}),out=el('b',{class:'sv',text:String(Number(r.value))});
 var rest=fs.slice(1).map(function(f){var x=inputFor(f);x.f=f;return x}),said=el('span',{class:'told'}),btn=el('button',{class:'act primary',text:L(w.button||'Send')});r.addEventListener('input',function(){out.textContent=String(Number(r.value))});
 var box=el('form',{class:'fig entry'},[el('label',{},[el('span',{text:lab(fs[0].key)}),el('div',{class:'sl'},[el('small',{text:String(lo)}),r,el('small',{text:String(hi)}),out])])].concat(rest.map(field)).concat([el('div',{class:'row'},[btn,said])]));
 box.addEventListener('submit',function(e){e.preventDefault();var x={};x[fs[0].key]=Number(r.value);enter(b,rest,x,said,btn,function(){})});return box};
DRAW.survey=function(b,w){if(!b.can)return closed(b);var ins=(b.inputs||[]).map(function(f){var x=inputFor(f);x.f=f;return x}),at=0,said=el('span',{class:'told'}),stage=el('div',{class:'q'}),bar=el('i'),prev=el('button',{type:'button',class:'act',text:L('Back')}),next=el('button',{class:'act primary'});
 function paint(first){var x=ins[at];clear(stage);stage.appendChild(el('small',{class:'muted',text:(at+1)+' / '+ins.length}));stage.appendChild(el('h4',{text:lab(x.f.key)+(x.f.required?' *':'')}));if(x.f.means)stage.appendChild(el('p',{class:'muted',text:x.f.means}));stage.appendChild(x.node);
  bar.style.width=Math.round(100*at/ins.length)+'%';prev.hidden=at===0;next.textContent=at===ins.length-1?L(w.button||'Send'):L('Next');if(!first&&x.node.focus)x.node.focus()}
 var box=el('form',{class:'fig entry survey'},[el('div',{class:'pr'},[bar]),stage,el('div',{class:'row'},[prev,next,said])]);
 prev.addEventListener('click',function(){if(at>0){at--;paint()}});
 box.addEventListener('submit',function(e){e.preventDefault();said.className='told';said.textContent='';var x=ins[at];if(x.f.required&&x.get()===undefined){said.className='told bad';said.textContent=L('This one is needed.');return}
  if(at<ins.length-1){at++;paint();return}enter(b,ins,null,said,next,function(){ins.forEach(function(y){if(y.node.type==='checkbox')y.node.checked=false;else y.node.value=''});at=0;paint();bar.style.width='100%'})});
 if(!ins.length)return none();paint(true);return box};
DRAW.grid=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var cols=(b.fields||Object.keys(rows[0])).filter(function(c){return c!=='id'||(b.fields||[]).length<3}),ed={};(b.edit||[]).forEach(function(f){ed[f.key||f]=f});
 var t=el('table',{class:'gridt'}),told=el('span',{class:'told'});t.appendChild(el('tr',{},cols.map(function(c){return el('th',{class:typeof rows[0][c]==='number'?'n':null,text:String(c).replace(/_/g,' ')})})));
 rows.forEach(function(r,i){t.appendChild(el('tr',{},cols.map(function(c){var num=typeof r[c]==='number';if(!ed[c]||!mine(b,i))return el('td',{class:num?'n':null,text:show(r[c])});
   var f=ed[c],typ=(f&&f.type)||(num?'number':'text'),inp=el('input',{class:num?'n':null,type:typ==='number'?'number':typ==='date'?'date':'text',step:'any',value:r[c]==null?'':(typ==='date'?String(r[c]).slice(0,10):String(r[c]))});
   function save(){var v=inp.value.trim(),val=v===''?null:(typ==='number'?Number(v):v),was=r[c]==null?null:(typ==='date'?String(r[c]).slice(0,10):r[c]);if(val===was||(typ==='number'&&val!==null&&isNaN(val)))return;var d={};d[c]=val;inp.className=(num?'n ':'')+'busy';
    saveRow(b,i,d).then(function(){r[c]=val;inp.className=(num?'n ':'')+'ok';told.className='told';told.textContent=L('Saved.');setTimeout(function(){inp.className=num?'n':''},900)}).catch(function(e){inp.className=(num?'n ':'')+'bad';told.className='told bad';told.textContent=String(e&&e.message||e)})}
   inp.addEventListener('change',save);inp.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();inp.blur()}if(e.key==='Escape'){inp.value=r[c]==null?'':String(r[c]);inp.blur()}});return el('td',{class:'ed'},[inp])})))});
 return el('div',{class:'fig'},[el('div',{class:'scrollx'},[t]),told])};
DRAW.pick=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var opts=String(w.options||'').split(',').map(function(x){return x.trim()}).filter(Boolean);
 return el('div',{class:'fig chk'},rows.map(function(r,i){var can=mine(b,i),btns=[],line;function paint(){btns.forEach(function(x){x.className='seg'+(String(r[w.field])===x.textContent?' on':'')})}
  opts.forEach(function(o){var bt=el('button',{type:'button',text:o,on:{click:function(){if(String(r[w.field])===o)return;var was=r[w.field],d={};d[w.field]=o;r[w.field]=o;paint();saveRow(b,i,d).catch(function(e){r[w.field]=was;paint();line.title=String(e&&e.message||e)})}}});bt.disabled=!can;btns.push(bt)});paint();
  line=el('div',{class:'ci pk'},[el('div',{},[el('b',{text:show(r[w.title])})].concat(w.note&&has(r[w.note])?[el('small',{text:show(r[w.note])})]:[])),el('div',{class:'segs'},btns)]);return line}))};
DRAW.counter=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var st=typeof w.step==='number'&&w.step>0?w.step:1;
 return el('div',{class:'fig chk'},rows.map(function(r,i){var can=mine(b,i),val=el('b',{class:'cv',text:fmt(Number(r[w.count])||0)}),busy=false,line;
  function by(n){if(busy)return;var was=Number(r[w.count])||0,to=Math.round((was+n)*1e6)/1e6,d={};d[w.count]=to;busy=true;r[w.count]=to;val.textContent=fmt(to);saveRow(b,i,d).then(function(){busy=false}).catch(function(e){busy=false;r[w.count]=was;val.textContent=fmt(was);line.title=String(e&&e.message||e)})}
  var minus=el('button',{type:'button',class:'seg',text:'−','aria-label':'less',on:{click:function(){by(-st)}}}),plus=el('button',{type:'button',class:'seg',text:'+','aria-label':'more',on:{click:function(){by(st)}}});minus.disabled=plus.disabled=!can;
  line=el('div',{class:'ci pk'},[el('div',{},[el('b',{text:show(r[w.title])})]),el('div',{class:'segs'},[minus,val,plus])]);return line}))};
DRAW.faq=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.title])});if(!rows.length)return none();return el('div',{class:'fig faq'},rows.map(function(r){return el('details',{},[el('summary',{text:show(r[w.title])}),words(show(r[w.body]))])}))};
DRAW.steps=function(b,w){var rows=(b.rows||[]).slice(0,40);if(!rows.length)return none();var today=new Date().toISOString().slice(0,10),was=function(r){var v=r[w.done];return v===true||(typeof v==='string'&&/^\d{4}-\d\d-\d\d/.test(v)&&v.slice(0,10)<=today)},now=-1;rows.forEach(function(r,i){if(now<0&&!was(r))now=i});
 return el('ol',{class:'fig stp'},rows.map(function(r,i){var d=was(r);return goable(el('li',{class:d?'done':i===now?'now':''},[el('i',{text:d?'✓':String(i+1)}),el('div',{},[el('b',{text:show(r[w.title])})].concat(w.note&&has(r[w.note])?[el('small',{text:show(r[w.note])})]:[]))]),b,r)}))};
DRAW.bullet=function(b,w){var rows=(b.rows||[]).slice(0,40);if(!rows.length)return none();var top=Math.max(range(rows,[w.y,w.target],true)[1],0)||1;
 return el('div',{class:'fig blt'},rows.map(function(r){var v=Number(r[w.y])||0,t=Number(r[w.target])||0,df=t?(v-t)/Math.abs(t):0;
  return goable(el('div',{class:'bl',title:show(r[w.x])+': '+full(v)+' / '+full(t)},[named(b,w.x,r[w.x],'nm'),el('div',{class:'tk'},[el('i',{class:v>=t?'ok':'',style:'width:'+Math.max(0,Math.min(100,100*v/top))+'%'}),el('u',{style:'left:'+Math.max(0,Math.min(100,100*t/top))+'%'})]),el('span',{class:'vl',text:fmt(v)}),el('small',{class:v>=t?'up':'dn',text:t?(df>=0?'+':'')+Math.round(df*100)+'%':''})]),b,r)}))};
DRAW.quote=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.text])}).slice(0,30);if(!rows.length)return none();
 return el('div',{class:'fig qts'},rows.map(function(r){return goable(el('figure',{},[el('blockquote',{text:show(r[w.text])}),w.by||w.note?el('figcaption',{},[w.by&&has(r[w.by])?el('b',{text:show(r[w.by])}):null,w.note&&has(r[w.note])?el('small',{text:' '+show(r[w.note])}):null]):null]),b,r)}))};
// The words of two texts set against each other: the longest run they share stays, the rest is struck out or marked in.
function wordDiff(a,b){var x=String(a).split(/(\s+)/),y=String(b).split(/(\s+)/);if(x.length*y.length>250000)return [{t:'del',s:String(a)},{t:'ins',s:String(b)}];var n=x.length,m=y.length,L2=[],i,j;
 for(i=0;i<=n;i++){L2.push(new Uint16Array(m+1))}for(i=n-1;i>=0;i--)for(j=m-1;j>=0;j--)L2[i][j]=x[i]===y[j]?L2[i+1][j+1]+1:Math.max(L2[i+1][j],L2[i][j+1]);
 var out=[];function put(t,s){var l=out[out.length-1];if(l&&l.t===t)l.s+=s;else out.push({t:t,s:s})}i=0;j=0;
 while(i<n&&j<m){if(x[i]===y[j]){put('same',x[i]);i++;j++}else if(L2[i+1][j]>=L2[i][j+1]){put('del',x[i]);i++}else{put('ins',y[j]);j++}}while(i<n)put('del',x[i++]);while(j<m)put('ins',y[j++]);return out}
DRAW.diff=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.before])||has(r[w.after])}).slice(0,20);if(!rows.length)return none();
 return el('div',{class:'fig dif'},rows.map(function(r){return el('div',{},[w.title?el('h4',{text:show(r[w.title])}):null,el('p',{},wordDiff(show(r[w.before]),show(r[w.after])).map(function(p){return el(p.t==='del'?'del':p.t==='ins'?'ins':'span',{text:p.s})}))])}))};
DRAW.people=function(b,w){var rows=(b.rows||[]).slice(0,120);if(!rows.length)return none();var fs=w.fields||[];
 return el('div',{class:'fig ppl'},rows.map(function(r){var nm=show(r[w.title]),ini=nm.split(/\s+/).filter(Boolean).slice(0,2).map(function(x){return x.charAt(0).toUpperCase()}).join('')||'?',hue=0;for(var k=0;k<nm.length;k++)hue=(hue*31+nm.charCodeAt(k))%360;
  var face=w.image&&has(r[w.image])?srcInto(el('img',{alt:'',loading:'lazy',referrerpolicy:'no-referrer'}),b,r[w.image],'image/'):el('span',{class:'ini',style:'background:hsl('+hue+' 45% 46%)',text:ini});
  return goable(el('div',{class:'pp'},[face,el('div',{},[named(b,w.title,r[w.title],'nm'),w.note&&has(r[w.note])?el('small',{text:show(r[w.note])}):null].concat(fs.filter(function(f){return has(r[f])}).map(function(f){return el('small',{class:'dt',text:lab(f)+': '+show(r[f])})})))]),b,r)}))};
DRAW.countdown=function(b,w){var rows=(b.rows||[]).filter(function(r){return has(r[w.date])}).slice(0,60);if(!rows.length)return none();var t0=Date.parse(new Date().toISOString().slice(0,10)+'T00:00:00Z');
 return el('div',{class:'fig cdn'},rows.map(function(r){var d=Math.round((Date.parse(String(r[w.date]).slice(0,10)+'T00:00:00Z')-t0)/864e5);
  return goable(el('div',{class:'cd'+(d<0?' past':d<=7?' soon':'')},[el('b',{text:isNaN(d)?'—':String(Math.abs(d))}),el('small',{text:isNaN(d)?'':d===0?L('today'):d>0?L(d===1?'day to go':'days to go'):L(d===-1?'day ago':'days ago')}),el('div',{},[el('span',{class:'nm',text:show(r[w.title])}),el('small',{text:String(r[w.date]).slice(0,10)+(w.note&&has(r[w.note])?' · '+show(r[w.note]):'')})])]),b,r)}))};
// The way down to one row: from the row named by at, up through the rows above it, shown from the top.
DRAW.path=function(b,w){var rows=b.rows||[],by={},chain=[],seen={},id=show(w.at);rows.forEach(function(r){by[show(r.id!==undefined?r.id:r[w.title])]=r});
 while(by[id]&&!seen[id]&&chain.length<40){seen[id]=1;chain.unshift(by[id]);id=show(by[id][w.parent])}if(!chain.length)return none();
 var kids=[];chain.forEach(function(r,i){if(i)kids.push(el('i',{text:'›'}));kids.push(i===chain.length-1?el('b',{text:show(r[w.title])}):goable(el('span',{text:show(r[w.title])}),b,r))});return el('nav',{class:'fig pth'},kids)};
// What a folder holds: rows with no file are folders (first, each leads on), the rest files to view or download.
DRAW.folder=function(b,w){var rows=b.rows||[];if(!rows.length)return el('p',{class:'muted',text:L('This folder is empty.')});var dirs=rows.filter(function(r){return !has(r[w.src])}),fs=rows.filter(function(r){return has(r[w.src])});
 function words(r,name){return el('div',{},[el('span',{class:'nm',text:name}),w.note&&has(r[w.note])?el('small',{text:show(r[w.note])}):null])}
 return el('div',{class:'fig lst fld'},dirs.map(function(r){return goable(el('div',{class:'filerow dir'},[el('div',{},[el('div',{},[el('i',{class:'fi',text:'▸'}),words(r,show(r[w.title]))])])]),b,r)}).concat(fs.map(function(r){var name=show(r[w.title])||show(r[w.src]),view=el('div',{class:'inview'});
  return el('div',{class:'filerow'},[el('div',{},[el('div',{},[el('i',{class:'fi',text:'·'}),words(r,name)]),isUrl(r[w.src])?el('a',{text:L('Open'),href:show(r[w.src]),target:'_blank',rel:'noopener noreferrer'}):el('span',{},[el('button',{class:'act',text:L('View'),on:{click:function(){if(view.firstChild)clear(view);else docInto(view,b,r[w.src],name)}}}),' ',el('button',{class:'act',text:L('Download'),on:{click:function(){bytesOf(b,r[w.src]).then(function(f){saveAs(f,name)}).catch(function(){})}}})])]),view])})))};
DRAW.upload=function(b,w){if(!b.can)return closed(b);var fs=b.inputs||[],pick=el('input',{type:'file',accept:w.accept||null}),rest=fs.slice(1).map(function(f){var x=inputFor(f);x.f=f;return x}),said=el('span',{class:'told'}),btn=el('button',{class:'act primary',text:L(w.button||'Send')}),file=null;pick.hidden=true;
 var drop=el('div',{class:'drop',tabindex:'0',role:'button'},[el('b',{text:L('Drop a file here, or click to choose one')}),el('span',{text:lab(fs[0].key)+(w.accept?' · '+w.accept:'')})]);
 function take(f){file=f||null;drop.className='drop'+(file?' has':'');drop.firstChild.textContent=file?file.name:L('Drop a file here, or click to choose one');drop.lastChild.textContent=file?(file.size>1048576?(Math.round(file.size/104857.6)/10)+' MB':Math.max(1,Math.round(file.size/1024))+' KB'):lab(fs[0].key)+(w.accept?' · '+w.accept:'')}
 drop.addEventListener('click',function(){pick.click()});drop.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();pick.click()}});pick.addEventListener('change',function(){take(pick.files&&pick.files[0])});
 drop.addEventListener('dragover',function(e){e.preventDefault();drop.className='drop over'});drop.addEventListener('dragleave',function(){drop.className='drop'+(file?' has':'')});drop.addEventListener('drop',function(e){e.preventDefault();take(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0])});
 var box=el('form',{class:'fig entry'},[drop,pick].concat(rest.map(field)).concat([el('div',{class:'row'},[btn,said])]));
 box.addEventListener('submit',function(e){e.preventDefault();if(!file){said.className='told bad';said.textContent=L('Choose a file first.');return}said.className='told';said.textContent=L('Sending…');btn.disabled=true;
  fetch('/files?name='+encodeURIComponent(file.name)+'&page='+encodeURIComponent(b.page)+'&block='+b.block+Object.keys(b.params||{}).map(function(k){return '&p.'+encodeURIComponent(k)+'='+encodeURIComponent(b.params[k])}).join(''),{method:'POST',headers:{authorization:'Bearer '+KEY},body:file}).then(function(r){return r.json()}).then(function(j){if(!j.ok)throw new Error(j.error);var x={};x[fs[0].key]=j.file.id;enter(b,rest,x,said,btn,function(){box.reset();take(null)})}).catch(function(e){btn.disabled=false;said.className='told bad';said.textContent=String(e&&e.message||e)})});return box};
// Text that is worked on: the titles on one side, the one opened as a page to write on with how it reads beside it.
DRAW.write=function(b,w){var rows=b.rows||[];if(!rows.length)return none();var at=0,list=el('div',{class:'dl'}),pane=el('div',{class:'dp'}),box=el('div',{class:'fig desk'},[list,pane]);
 function open(i){at=i;Array.prototype.forEach.call(list.children,function(a,j){a.className=j===i?'on':''});clear(pane);var r=rows[i],can=!!(b.yours&&b.yours[i]),ta=el('textarea',{spellcheck:'true',placeholder:L('Write here…')}),view=el('div',{class:'pv'}),said=el('span',{class:'told'}),dirty=false;ta.value=r[w.body]==null?'':String(r[w.body]);ta.readOnly=!can;
  function draw(){clear(view).appendChild(words(ta.value||''))}draw();ta.addEventListener('input',function(){dirty=true;said.className='told';said.textContent=L('Not saved yet');draw()});
  function save(){if(!dirty)return;var d={};d[w.body]=ta.value;said.textContent=L('Saving…');call('page.enter',withP({id:b.page,block:b.block,object:b.keys[i],data:d},b.page)).then(function(){dirty=false;r[w.body]=ta.value;said.className='told';said.textContent=L('Saved.')}).catch(function(e){said.className='told bad';said.textContent=String(e&&e.message||e)})}
  ta.addEventListener('keydown',function(e){if((e.metaKey||e.ctrlKey)&&e.key==='s'){e.preventDefault();save()}});
  pane.appendChild(el('div',{class:'row'},[el('b',{text:show(r[w.title])})].concat(can?[el('button',{class:'act primary',text:L('Save'),on:{click:save}}),said]:[el('span',{class:'told',text:L('You may read this; it is not yours to change.')})])));pane.appendChild(el('div',{class:'two'},[ta,view]))}
 rows.forEach(function(r,i){list.appendChild(el('a',{text:show(r[w.title])||'—',on:{click:function(){open(i)}}}))});open(0);return box};
// One row, changed or deleted by the one it belongs to — where the block lets it.
function editRow(b,i,holder){var old=holder.querySelector('.editor');if(old)old.remove();if(!b.yours||!b.yours[i])return;var r=(b.rows||[])[i]||{};
 var ins=(b.edit||[]).map(function(f){var x=inputFor(f,r[f.key]);x.f=f;x.was=JSON.stringify(x.get());return x}),said=el('span',{class:'told'}),sure=false;
 function done(){reshow(b.page)}function bad(e){said.className='told bad';said.textContent=String(e&&e.message||e)}
 var save=el('button',{class:'act primary',text:L('Save')}),del=b.remove?el('button',{type:'button',class:'act danger',text:L('Delete'),on:{click:function(){if(!sure){sure=true;del.textContent=L('Delete for good?');return}call('page.enter',withP({id:b.page,block:b.block,object:b.keys[i],remove:true},b.page)).then(done).catch(bad)}}}):null;
 var box=el('form',{class:'entry editor'},ins.map(field).concat([el('div',{class:'row'},[ins.length?save:null,del,el('button',{type:'button',class:'act',text:L('Cancel'),on:{click:function(){box.remove()}}}),said].filter(Boolean))]));
 box.addEventListener('submit',function(e){e.preventDefault();var d={},n=0;ins.forEach(function(x){var v=x.get();if(JSON.stringify(v)!==x.was){d[x.f.key]=v===undefined?null:v;n++}});if(!n){box.remove();return}call('page.enter',withP({id:b.page,block:b.block,object:b.keys[i],data:d},b.page)).then(done).catch(bad)});
 holder.appendChild(box);box.scrollIntoView({block:'nearest'})}
function plain(rows){return (rows||[]).map(function(r){var o={};Object.keys(r).forEach(function(k){if(k!=='version'&&k!=='updated_at'&&k!=='updated_by')o[k]=r[k]});return o})}
function home(){VIEW='home';$('nav').hidden=true;$('who').className='who';var m=clear($('main'));m.className='home';
 var box=el('input',{placeholder:L('Say what you want to see, and press Enter'),autocomplete:'off',spellcheck:'false'});
 var out=el('div');var hero=el('div',{class:'hero'},[el('h1',{text:L('Where would you like to go?')}),el('p',{text:L('Say it in your own words: you are taken to the page that shows it.')})]);m.appendChild(hero);m.appendChild(el('div',{class:'ask'},[box]));m.appendChild(out);
 var pages=[],shown={},seq=0,timer=null;
 function tile(title,small,click){return el('div',{class:'tile',on:{click:click}},[el('b',{text:title}),el('small',{text:small||''})])}
 function back(){return el('a',{class:'back',text:L('← Everything'),on:{click:function(){box.value='';HASHAT='';if(location.hash)history.pushState(null,'',location.pathname+location.search);front()}}})}
 // The way round the pages, as a site has it: every page that needs no params, the one open marked.
 function menu(id){var ps=pages.filter(function(p){return !p.params});if(ps.length>8)ps=ps.filter(function(p){return p.id===id});return el('nav',{class:'sitenav'},[back()].concat(ps.slice(0,14).map(function(p){return el('a',{class:p.id===id?'on':null,text:p.title||p.id,on:{click:function(){openPage(p.id)}}})})))}
 function openPage(id,pre){seq++;hero.hidden=true;clear(out);out.appendChild(menu(id));var h=el('div');out.appendChild(h);var hs=hashOf(id,pre);HASHAT=hs;if(location.hash!==hs)location.hash=hs;pageInto(id,h,pre);window.scrollTo(0,0)}
 window.onhashchange=function(){if(location.hash===HASHAT)return;var t=fromHash();if(t)openPage(t.id,t.pre);else{HASHAT='';box.value='';front()}};
 GO_PAGE=openPage;
 function front(){seq++;hero.hidden=false;clear(out);
  // the pages, gathered by what they are about once there are many: a subject, its first pages, and the rest behind "more"
  var open=pages.filter(function(p){return !p.params}),groups=[],by={};open.forEach(function(p){var k=p.about||'';if(!by[k]){by[k]=[];groups.push(k)}by[k].push(p)});
  // within a subject: the page that gathers it first, then its figures at a glance, its list, where one adds to it, and the rest as they come
  var FIRST=['_desk','_overview','_list','_entry','_capture','_checklist','_clip','_write','_files','_trend','_monthly'],rank=function(p){for(var i=0;i<FIRST.length;i++)if(String(p.id).slice(-FIRST[i].length)===FIRST[i])return i;return FIRST.length};
  groups.forEach(function(k){by[k]=by[k].map(function(p,i){return [rank(p),i,p]}).sort(function(x,y){return x[0]-y[0]||x[1]-y[1]}).map(function(x){return x[2]})});
  var tiles=function(ps){return el('div',{class:'tiles'},ps.map(function(p){return tile(p.title||p.id,p.means||'',function(){openPage(p.id)})}))};
  if(open.length&&(open.length<=9||groups.length<2)){out.appendChild(el('h3',{text:L('Pages')}));out.appendChild(tiles(open))}
  else groups.forEach(function(k){var ps=by[k],few=ps.slice(0,3),rest=ps.slice(3),sec=el('section',{class:'grp'},[el('h3',{},[el('span',{text:k||L('Pages')}),el('small',{text:' '+ps.length})]),tiles(few)]);
   if(rest.length){var more=el('a',{class:'more',text:L('Show all')+' '+ps.length,on:{click:function(){more.remove();sec.appendChild(tiles(rest))}}});sec.appendChild(more)}out.appendChild(sec)});
  if(!pages.length)out.appendChild(el('p',{class:'muted',text:L(ME.writes.length?'No pages yet. The classes and their objects are under your account (top right); the way out makes pages from them.':'Nothing is open to you here yet.')}))}
 // The box is a way to a page (POST /go): the words go to the router, which names the page that shows what was asked —
 // it is opened, searched by the words where that helps. When no page does, one is asked for from the way out and the
 // reader is told to come back; the nearest pages are offered meanwhile. (Talking is elsewhere: Chat, top right.)
 function near(list){return list&&list.length?el('div',{},[el('h3',{text:L('Closest pages')}),el('div',{class:'tiles'},list.map(function(p){return tile(p.title||p.id,p.means||'',function(){openPage(p.id)})}))]):el('span')}
 // The page asked for is made in the way out's own time: the pages are looked at again now and then, and a new one is offered.
 function watch(note,my){var had={};pages.forEach(function(p){had[p.id]=1});var tries=0;
  function look(){if(my!==seq)return;if(++tries>40){clear(note);note.className='muted';note.textContent=L('The page is not there yet; it will be among the pages when it is made.');return}
   call('page.show',{}).then(function(r){var fresh=(r.pages||[]).filter(function(p){return !had[p.id]&&!p.params});pages=r.pages||pages;
    if(fresh.length&&my===seq){clear(note);note.className='tiles';fresh.forEach(function(p){note.appendChild(tile(L('New page')+' · '+(p.title||p.id),p.means||'',function(){openPage(p.id)}))})}
    else setTimeout(look,15000)}).catch(function(){setTimeout(look,15000)})}
  setTimeout(look,15000)}
 function goTo(q){var my=++seq;hero.hidden=true;clear(out);out.appendChild(back());var wait=el('div',{class:'making'},[el('i'),el('span',{text:L('Finding the page for this…')})]);out.appendChild(wait);
  ask('/go',{q:q}).then(function(j){if(my!==seq)return;if(!j.ok){clear(wait);wait.className='err';wait.textContent=j.error||'failed';return}
   if(j.page){box.value='';openPage(j.page.id,j.search?{block:j.block,q:j.search}:undefined);return}
   clear(wait);
   if(j.preparing){wait.appendChild(el('i'));wait.appendChild(el('span',{text:L('There is no page for this yet. One is being prepared — come back in a little while; it will also appear here.')}));watch(wait,my)}
   else{wait.className='muted';wait.textContent=L('No page shows this yet.')+(j.why?' ('+j.why+')':'')}
   out.appendChild(near(j.candidates))}).catch(function(e){if(my===seq){clear(wait);fail(wait,e)}})}
 // while typing: the pages named so, at once and without asking anyone
 function named(q){seq++;hero.hidden=true;clear(out);var w=q.toLowerCase(),hits=pages.filter(function(p){return !p.params&&((p.title||'')+' '+(p.means||'')+' '+p.id).toLowerCase().indexOf(w)>=0}).slice(0,12);
  if(hits.length)out.appendChild(el('div',{class:'tiles'},hits.map(function(p){return tile(p.title||p.id,p.means||'',function(){openPage(p.id)})})));
  out.appendChild(el('p',{class:'muted',text:L('Press Enter to be taken to the page that shows this.')}))}
 box.addEventListener('input',function(){clearTimeout(timer);var q=box.value.trim();timer=setTimeout(function(){if(q.length>1)named(q);else front()},200)});
 box.addEventListener('keydown',function(e){if(e.key!=='Enter')return;var q=box.value.trim();if(!q)return;clearTimeout(timer);goTo(q)});
 call('page.show',{}).then(function(r){pages=r.pages||[]}).catch(function(){}).then(function(){var t=fromHash();if(t)openPage(t.id,t.pre);else front()});
 box.focus()}
// The conversation is a page of its own (POST /ask): what was said stays above, the next question goes in below. The
// one who answers reads as the person who asks; a kept page that answers is offered to open.
var SAID=[];
function chat(){VIEW='chat';HASHAT='';if(location.hash)history.pushState(null,'',location.pathname+location.search);$('nav').hidden=true;$('who').className='who';window.onhashchange=function(){if(location.hash!==HASHAT&&fromHash())home()};var m=clear($('main'));m.className='home chat';
 var log=el('div',{class:'log'}),box=el('textarea',{rows:'1',placeholder:L('Ask about the data…'),spellcheck:'false'}),send=el('button',{class:'act',text:L('Send')});
 m.appendChild(log);m.appendChild(el('div',{class:'say'},[box,send]));
 function one(x){var d=el('div',{class:'turn'},[el('div',{class:'me',text:x.q})]);
  if(x.wait)d.appendChild(el('div',{class:'making'},[el('i'),el('span',{text:L('Reading the data…')})]));
  else{d.appendChild(x.err?el('p',{class:'err',text:x.err}):words(x.a));
   if(x.open)d.appendChild(el('div',{class:'tiles'},[el('div',{class:'tile',on:{click:function(){location.hash='#/page/'+encodeURIComponent(x.open.page)}}},[el('b',{text:x.open.title||x.open.page}),el('small',{text:L('Open the page')})])]));
   if(x.wanted&&x.wanted.asked)d.appendChild(el('p',{class:'muted',text:L('A page for this is being made; it will be among the pages.')}));
   if((x.steps||[]).length)d.appendChild(el('details',{},[el('summary',{class:'muted',text:L('How this was found')+' ('+x.steps.length+')'})].concat(x.steps.map(function(st){return el('pre',{class:st.ok?null:'err',text:st.script+(st.ok?'':'\n— '+st.problem)})}))))}
  return d}
 function draw(){clear(log);if(!SAID.length)log.appendChild(el('div',{class:'hero'},[el('h1',{text:L('Ask about the data')}),el('p',{text:L('You are answered from what you may read here: the numbers and names as the data gives them.')})]));SAID.forEach(function(x){log.appendChild(one(x))});window.scrollTo(0,document.body.scrollHeight)}
 function say(){var q=box.value.trim();if(!q||SAID.some(function(x){return x.wait}))return;box.value='';var x={q:q,wait:true};
  var hist=SAID.filter(function(y){return y.a}).slice(-6).map(function(y){return {q:y.q,a:y.a}});SAID.push(x);draw();
  ask('/ask',{question:q,history:hist}).then(function(j){x.wait=false;if(!j.ok)x.err=j.error||'No answer.';else{x.a=j.answer;x.open=j.open||null;x.wanted=j.page_wanted||null;x.steps=j.steps||[]}if(VIEW==='chat')draw()})
  .catch(function(e){x.wait=false;x.err=String(e&&e.message||e);if(VIEW==='chat')draw()})}
 send.addEventListener('click',say);box.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();say()}});draw();box.focus()}
function jobsTab(m){m.appendChild(el('h2',{text:L('Jobs')}));
 m.appendChild(el('p',{class:'note',text:L('A job is a stored script of a layer, started by a timer, by a message or by hand. Each run leaves a report.')}));
 var left=el('div'),right=el('div');m.appendChild(el('div',{class:'cols'},[left,right]));
 // Jobs that come ready-made: a pattern is chosen, told what it needs in a form made from its parameters, and becomes an ordinary job.
 var jl=el('div');m.appendChild(jl);
 if(ME.writes.length)call('job.library',{}).then(function(r){if(!r.total)return;jl.appendChild(el('h3',{text:L('Ready-made jobs')}));var form=el('div');
   jl.appendChild(el('div',{class:'muted',text:L('Each is a pipeline for work a layer does again and again. Click one to say what it works on; it becomes an ordinary job of its layer, which you may read and change.')}));
   jl.appendChild(table(r.rows.map(function(x){return {id:x.id,does:x.title,means:x.means,here:(x.here||[]).join(', ')}}),['id','does','means','here'],function(row){clear(form);
     call('job.library',{id:row.id}).then(function(pt){var ins={},out=el('div');form.appendChild(el('h3',{text:pt.title}));
      (pt.params||[]).forEach(function(q){var hint=q.type==='fields'||q.type==='list'?'names, with commas between':q.type==='json'?'{"…": …}':q.type==='number'?'a number':q.type==='class'?'a class':q.type==='field'?'a field of the class':'';
       var inp=el('input',{class:'grow',placeholder:hint+(q['default']!==undefined?' (left empty: '+JSON.stringify(q['default'])+')':'')});ins[q.key]=[inp,q];
       form.appendChild(el('div',{class:'row'},[el('label',{style:'min-width:90px',text:q.key+(q.required?' *':'')}),inp]));form.appendChild(el('div',{class:'muted',style:'margin:-4px 0 8px 100px;font-size:12px',text:q.means}))});
      // once the class is said, the library says which of its fields the job would take: they are filled in where empty, and what is left to say is shown
      if(ins['class']){var tip=el('div',{class:'muted',style:'margin:0 0 8px 100px;font-size:12px'});form.appendChild(tip);ins['class'][0].addEventListener('change',function(){var c=ins['class'][0].value.trim();tip.textContent='';if(!c)return;
        call('job.library',{'class':c}).then(function(l){var me=(l.rows||[]).filter(function(x){return x.id===pt.id})[0];if(!me)return;Object.keys(me['with']||{}).forEach(function(k){if(k!=='class'&&ins[k]&&!ins[k][0].value.trim())ins[k][0].value=me['with'][k]});
         tip.textContent=me.fits===false?(me.note||'This class does not fit.'):(me.note||(Object.keys(me['with']||{}).length>1?'Fields found by their names are filled in: check them.':''))}).catch(function(e){tip.textContent=e.message||String(e)})})}
      var every=el('input',{placeholder:'how often'+(pt.every?' (left empty: every '+pt.every+')':'')+', or off',style:'max-width:260px'});form.appendChild(el('div',{class:'row'},[el('label',{style:'min-width:90px',text:L('runs')}),every,el('button',{class:'act primary',text:L('Make the job'),on:{click:function(){clear(out);var params={};
        try{Object.keys(ins).forEach(function(k){var v=ins[k][0].value.trim(),q=ins[k][1];if(!v)return;params[k]=q.type==='number'?Number(v):q.type==='fields'||q.type==='list'?v.split(',').map(function(x){return x.trim()}).filter(Boolean):q.type==='json'?JSON.parse(v):v})}catch(e){return fail(out,new Error('What is written as JSON cannot be read: '+e.message))}
        var a={id:pt.id,params:params};if(every.value.trim())a.every=every.value.trim();out.appendChild(said('job.install('+JSON.stringify(a)+')'));
        call('job.install',a).then(function(made){out.appendChild(el('pre',{text:pretty(made)}));draw(made.job)}).catch(function(e){fail(out,e)})}}})]));form.appendChild(out);form.scrollIntoView({block:'nearest'})}).catch(function(e){fail(form,e)})}));jl.appendChild(form)}).catch(function(){});
 function draw(sel){clear(left);call('job.list',{limit:500,sort:'id'}).then(function(r){
  if(ME.writes.length)left.appendChild(el('div',{class:'row'},[el('button',{class:'act primary',text:L('New job'),on:{click:function(){oneJob(null)}}})]));
  var box=el('div',{class:'list'});(r.rows||[]).forEach(function(j){box.appendChild(el('a',{class:j.id===sel?'on':null,on:{click:function(){draw(j.id);oneJob(j)}}},[j.id+' ',el('small',{text:(j.status==='paused'?'paused':'')+(j.last_status?' · last: '+j.last_status:'')})]))});
  if(!(r.rows||[]).length)box.appendChild(el('div',{class:'h',text:L('No jobs yet.')}));left.appendChild(box)}).catch(function(e){fail(left,e)})}
 function oneJob(j){clear(right);var isNew=!j;j=j||{id:'',title:'',script:'return 1',triggers:[],status:'active'};
  var id=el('input',{placeholder:L('<layer>.<name>, for example data.restock'),class:'grow',value:j.id,disabled:!isNew}),title=el('input',{class:'grow',placeholder:L('What it does'),value:j.title||''});
  var script=el('textarea',{rows:'12',spellcheck:'false'});script.value=j.script||'';var trig=el('input',{class:'grow',value:JSON.stringify(j.triggers||[])}),why=reasonBox(),out=el('div');
  right.appendChild(el('h3',{},[isNew?'New job':j.id,isNew?null:el('span',{class:'tag',text:j.status}),j.owner?el('span',{class:'tag',text:'by '+j.owner}):null]));
  right.appendChild(el('div',{class:'row'},[id,title]));right.appendChild(el('label',{text:L('When it runs: [{"every": "1h"}], [{"on": "item.changed"}], or [] for by hand')}));right.appendChild(trig);
  right.appendChild(el('label',{text:L('Script')}));right.appendChild(script);
  var acts=[why,el('button',{class:'act primary',text:isNew?'Create':'Save',on:{click:function(){clear(out);try{var w=needReason(why),t=JSON.parse(trig.value||'[]');var jid=id.value.trim();
     var data={title:title.value,script:script.value,triggers:t};if(isNew)data.layer=jid.split('.')[0];
     out.appendChild(said('job.'+(isNew?'create':'update')+'({id: "'+jid+'", data: {title, script, triggers}, reason})'));
     call('job.'+(isNew?'create':'update'),{id:jid,data:data,reason:w}).then(function(r){out.appendChild(el('pre',{text:pretty(r)}));draw(jid)}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}})];
  if(!isNew){acts.push(el('button',{class:'act',text:L('Run now'),on:{click:function(){clear(out);out.appendChild(said('job.run({id: "'+j.id+'"})'));call('job.run',{id:j.id}).then(function(r){out.appendChild(el('pre',{class:r&&r.ok===false?'err':null,text:pretty(r)}));runs()}).catch(function(e){fail(out,e)})}}}));
   acts.push(el('button',{class:'act',text:j.status==='paused'?'Resume':'Pause',on:{click:function(){clear(out);try{var w=needReason(why),s=j.status==='paused'?'active':'paused';out.appendChild(said('job.update({id, data: {status: "'+s+'"}, reason})'));call('job.update',{id:j.id,data:{status:s},reason:w}).then(function(){j.status=s;draw(j.id);oneJob(j)}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}}));
   acts.push(el('button',{class:'act danger',text:L('Delete'),on:{click:function(){clear(out);try{var w=needReason(why);out.appendChild(said('job.delete({id, reason})'));call('job.delete',{id:j.id,reason:w}).then(function(){draw(null);clear(right)}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}}))}
  right.appendChild(el('div',{class:'row'},acts));right.appendChild(out);
  var rb=el('div');right.appendChild(rb);
  function runs(){if(isNew)return;clear(rb);rb.appendChild(el('h3',{text:L('Recent runs')}));call('task.list',{where:{pool:j.id},sort:'-created_at',limit:15}).then(function(r){
   rb.appendChild(table((r.rows||[]).map(function(t){var res=t.result||{};return {started:t.started_at||t.created_at,how:t.kind,status:t.status,by:t.requested_by,calls:res.calls,ms:res.ms,result:res.ok===false?(res.error&&res.error.message||res.stopped&&res.stopped.reason):res.returned}}),['started','how','status','by','calls','ms','result']))}).catch(function(e){fail(rb,e)})}
  runs()}
 draw(null);right.appendChild(el('p',{class:'note',text:L('Pick a job to see its script and its runs, or make a new one.')}))}

// ── activity ──
function activityTab(m){m.appendChild(el('h2',{text:L('Activity')}));
 m.appendChild(el('p',{class:'note',text:L('What is waiting, what happened and what went wrong: the queues, how each feed and job last ran, the messages sent, and every change with who made it and why.')}));
 // what waits for a person comes first for those who can answer it
 var AFTER=null;
 if(ME.admin){var wbox=el('div');m.appendChild(wbox);(function waiting(){clear(wbox);call('task.waiting',{}).then(function(r){waits(r.total||0);if(!r.total)return;wbox.appendChild(el('h3',{text:'Waiting for an administrator ('+r.total+')'}));
   wbox.appendChild(el('div',{class:'muted',text:L('What the agents could not settle themselves. Answer with what you did or decided: the request ends and whoever asked goes on with your answer.')}));
   r.rows.forEach(function(q){var says=el('input',{class:'grow',placeholder:L('what you did or decided')}),o=el('div');
    wbox.appendChild(el('div',{class:'card',style:'margin:8px 0;padding:10px 12px;border:1px solid var(--line);border-radius:8px'},[el('b',{text:q.title||q.about||'A request'}),el('div',{class:'muted',style:'font-size:12px',text:show(q.since)+' · from '+(q.from||'the manager')+(q.about?' · about '+q.about:'')})].concat([['Tried',q.tried],['Cannot',q.cannot],['Needed',q.needed]].filter(function(x){return x[1]}).map(function(x){return el('p',{style:'margin:6px 0'},[el('b',{text:x[0]+': '}),el('span',{text:String(x[1])})])})).concat([el('div',{class:'row'},[says,el('button',{class:'act primary',text:L('Answer'),on:{click:function(){clear(o);var v=says.value.trim();if(!v)return fail(o,new Error('Say what you did or decided.'));call('task.answer',{id:q.id,says:v,reason:'answered in the console'}).then(function(){waiting();if(typeof AFTER==='function')AFTER()}).catch(function(e){fail(o,e)})}}})]),o])))})}).catch(function(){})})()}
 var views=[['Queues: waiting and running','task.list',{where:{status:{in:['queued','running']}},sort:'-created_at',limit:100},['created_at','status','pool','kind','target','requested_by']],
  ['Work finished lately','task.list',{where:{status:{in:['done','failed','returned','cancelled']}},sort:'-created_at',limit:100},['finished_at','status','pool','kind','target','requested_by','id']],
  ['What went wrong lately','task.list',{where:{status:'failed'},sort:'-created_at',limit:100},['finished_at','pool','kind','target','requested_by','result']],
  ['Feeds: how each last ran','feed.state',{},['feed','at','ok','failures','result']],
  ['Jobs: how each last ran','job.list',{sort:'-last_run_at',limit:500},['id','status','triggers','last_run_at','last_status']],
  ['Messages','message.list',{sort:'-id',limit:100},['at','topic','about','from','body']],
  ['Changes','change.list',{sort:'-n',limit:100},['at','kind','object_id','version','action','by','reason']]];
 function UNDO(v){return v===views[1]&&ME.writes.length>0}
 var sel=el('select',{},views.map(function(v,i){return el('option',{value:String(i),text:v[0]})})),out=el('div'),why=reasonBox();
 function load(){clear(out);var v=views[Number(sel.value)];out.appendChild(said(v[1]+'('+JSON.stringify(v[2])+')'));
  call(v[1],v[2]).then(function(r){out.appendChild(table(r.rows||[],v[3],UNDO(v)?function(row){try{var w=needReason(why);var b=el('div');out.insertBefore(b,out.firstChild);b.appendChild(said('task.undo({id: "'+row.id+'", reason})'));call('task.undo',{id:row.id,reason:w}).then(function(x){b.appendChild(el('pre',{text:pretty(x)}))}).catch(function(e){fail(b,e)})}catch(e){fail(out,e)}}:null));
   if(UNDO(v))out.appendChild(el('div',{class:'muted',text:L('Click a piece of work to undo everything it changed (give a reason first).')}))}).catch(function(e){fail(out,e)})}
 sel.addEventListener('change',load);m.appendChild(el('div',{class:'row'},[sel,el('button',{class:'act',text:L('Refresh'),on:{click:load}}),why]));m.appendChild(out);load();AFTER=load}

// ── users ──
// ── agents and the models they think with ──
function agentsTab(m){m.appendChild(el('h2',{text:L('Agents and models')}));
 m.appendChild(el('p',{class:'note',text:L('Each layer has an agent that takes the requests sent to it and answers by writing scripts in the platform\'s language, run under its own name. An agent works only when a model serves "think" and the platform was started with agents on; without them the requests wait. A model\'s key is never kept here: only the name of the key, whose value is set where the platform is started.')}));
 var models=el('div'),use=el('div'),work=el('div'),out=el('div');
 function loadModels(){clear(models);call('resource.list',{where:{kind:'model'},limit:100,sort:'id'}).then(function(r){
   models.appendChild(table((r.rows||[]).map(function(x){return {id:x.id,status:x.status,where:x.where,model:(x.settings||{}).model||'',serves:(x.serves||[]).join(', '),key:x.key_name||'',limit:show(x.limit)}}),['id','status','model','serves','where','key','limit'],function(x){
     var on=x.status==='on'?'off':'on';clear(out);out.appendChild(said('resource.update({id: "'+x.id+'", data: {status: "'+on+'"}, reason})'));call('resource.update',{id:x.id,data:{status:on},reason:'turned '+on+' in the console'}).then(loadModels).catch(function(e){fail(out,e)})}));
   models.appendChild(el('div',{class:'muted',text:L('Click a model to turn it on or off.')}))}).catch(function(e){fail(models,e)});
  clear(use);call('model.usage',{}).then(function(r){if((r.rows||[]).length){use.appendChild(el('h3',{text:L('Use')}));use.appendChild(table(r.rows,['day','resource','purpose','by','calls','tokens_in','tokens_out']))}}).catch(function(){})}
 var mid=el('input',{placeholder:L('id (thinker)')}),mwhere=el('input',{class:'grow',placeholder:L('address (https://api.openai.com/v1)')}),mmodel=el('input',{placeholder:L('model name')}),mkey=el('input',{placeholder:L('name of its key (OPENAI_API_KEY)')}),mcap=el('input',{placeholder:L('calls a day'),size:8}),
  mserves=el('select',{},['think','extract','see','embed','hear','speak','draw','world'].map(function(p){return el('option',{value:p,text:'serves '+p})}));
 m.appendChild(el('h3',{text:L('Models')}));m.appendChild(models);
 m.appendChild(el('div',{class:'row'},[mid,mmodel,mwhere,mkey,mserves,mcap,el('button',{class:'act primary',text:L('Add model'),on:{click:function(){clear(out);
   var d={kind:'model',status:'on',where:mwhere.value.trim(),key_name:mkey.value.trim(),settings:{model:mmodel.value.trim()},serves:[mserves.value]};var cap=Number(mcap.value);if(cap>0)d.limit={calls_per_day:cap};
   out.appendChild(said('resource.create({id: "'+mid.value.trim()+'", data: …, reason})'));call('resource.create',{id:mid.value.trim(),data:d,reason:'model added in the console'}).then(function(){mid.value='';loadModels()}).catch(function(e){fail(out,e)})}}})]));
 m.appendChild(use);
 // a browser, for pages that show nothing until their scripts have run
 var browsers=el('div'),bwhere=el('input',{class:'grow',placeholder:L('address of its remote debugging (http://127.0.0.1:9222)')});
 function loadBrowsers(){clear(browsers);call('resource.list',{where:{kind:'browser'},limit:20,sort:'id'}).then(function(r){if(!(r.rows||[]).length)return;
   browsers.appendChild(table(r.rows.map(function(x){return {id:x.id,status:x.status,where:x.where,reading:show(x.reading)}}),['id','status','where','reading'],function(x){
     var on=x.status==='on'?'off':'on';clear(out);call('resource.update',{id:x.id,data:{status:on},reason:'turned '+on+' in the console'}).then(loadBrowsers).catch(function(e){fail(out,e)})}))}).catch(function(){})}
 m.appendChild(el('h3',{text:L('Browser')}));m.appendChild(el('p',{class:'note',text:L('Some pages show nothing until their scripts have run. A source operation that says render: true is opened in a Chromium run on this machine with remote debugging on. It goes under the platform\'s own name, obeys robots.txt, signs in nowhere and answers no challenge.')}));
 m.appendChild(browsers);m.appendChild(el('div',{class:'row'},[bwhere,el('button',{class:'act',text:L('Add browser'),on:{click:function(){clear(out);
   out.appendChild(said('resource.create({id: "browser", data: {kind: "browser", where: "…"}, reason})'));call('resource.create',{id:'browser',data:{kind:'browser',status:'on',where:bwhere.value.trim()},reason:'browser added in the console'}).then(function(){bwhere.value='';loadBrowsers()}).catch(function(e){fail(out,e)})}}})]));loadBrowsers();
 // outlets: where word is sent out
 var outlets=el('div'),oid=el('input',{placeholder:L('id (owners)')}),oby=el('select',{},['slack','discord','webhook','email'].map(function(x){return el('option',{value:x,text:'by '+x})})),okey=el('input',{placeholder:L('name of its key (SLACK_HOOK_URL)')}),
  owhere=el('input',{placeholder:L('mail server (smtps://smtp.gmail.com:465)')}),ofrom=el('input',{placeholder:L('from address')}),oto=el('input',{class:'grow',placeholder:L('to addresses, comma between')});
 function mailOnly(){var on=oby.value==='email';[owhere,ofrom,oto].forEach(function(x){x.style.display=on?'':'none'});okey.placeholder=on?'name of the password key (MAIL_PASSWORD)':'name of its key (SLACK_HOOK_URL)'}oby.addEventListener('change',mailOnly);mailOnly();
 function loadOutlets(){clear(outlets);call('outlet.list',{}).then(function(r){if(!(r.rows||[]).length)return;
   outlets.appendChild(table(r.rows,['id','by','status','receivers','sent_today','per_day','note'],function(x){
     var on=x.status==='on'?'off':'on';clear(out);call('resource.update',{id:x.id,data:{status:on},reason:'turned '+on+' in the console'}).then(loadOutlets).catch(function(e){fail(out,e)})}))}).catch(function(){})}
 m.appendChild(el('h3',{text:L('Outlets')}));m.appendChild(el('p',{class:'note',text:L('Where word is sent out: a chat channel (Slack, Discord), a webhook, or mail. Who receives is fixed here, never chosen by the one who sends. An outlet named administrators is also where you are told when a request waits for a person. The address to post to, or the mail password, is kept where the platform is started: only its name is written here. Each sends 50 a day at most unless a limit says otherwise.')}));
 m.appendChild(outlets);m.appendChild(el('div',{class:'row'},[oid,oby,okey,owhere,ofrom,oto,el('button',{class:'act',text:L('Add outlet'),on:{click:function(){clear(out);
   var d={kind:'outlet',status:'on',provider:oby.value,key_name:okey.value.trim()};if(oby.value==='email'){d.where=owhere.value.trim();d.settings={from:ofrom.value.trim(),to:oto.value.split(',').map(function(x){return x.trim()}).filter(Boolean)}}
   out.appendChild(said('resource.create({id: "'+oid.value.trim()+'", data: {kind: "outlet", …}, reason})'));call('resource.create',{id:oid.value.trim(),data:d,reason:'outlet added in the console'}).then(function(){oid.value='';loadOutlets()}).catch(function(e){fail(out,e)})}}})]));loadOutlets();
 // a request to a layer's agent
 var to=el('select',{},['data','io_in','refine','io_out','audit','work'].map(function(l){return el('option',{value:l,text:'to '+l})})),what=el('textarea',{rows:3,placeholder:L('What you want done, in plain words. The agent of that layer takes it up.')});
 m.appendChild(el('h3',{text:L('Ask an agent')}));m.appendChild(what);
 m.appendChild(el('div',{class:'row'},[to,el('button',{class:'act primary',text:L('Send'),on:{click:function(){clear(out);var w=what.value.trim();if(w.length<5){what.focus();return}
   out.appendChild(said('message.send({to: "'+to.value+'", topic: "request", body: {what: …}})'));call('message.send',{to:to.value,topic:'request',body:{what:w}}).then(function(){what.value='';loadWork()}).catch(function(e){fail(out,e)})}}}),
   el('button',{class:'act',text:L('Refresh'),on:{click:function(){loadWork();loadModels()}}})]));m.appendChild(out);
 function loadWork(){clear(work);call('task.list',{limit:40,sort:'-created_at',fields:['pool','kind','status','payload','result','created_at']}).then(function(r){
   var rows=(r.rows||[]).filter(function(t){return String(t.pool).indexOf('.')<0});
   work.appendChild(table(rows.map(function(t){var p=t.payload||{},b=p.body||p,res=t.result||{};return {at:String(t.created_at||'').slice(0,19).replace('T',' '),agent:t.pool,status:t.status,asked:show(b.what||b.topic||t.kind),answer:show(res.summary||''),turns:res.turns==null?'':res.turns}}),['at','agent','status','asked','answer','turns'],function(row){clear(out);out.appendChild(el('pre',{text:row.asked+'\n\n'+row.answer}))}))}).catch(function(e){fail(work,e)})}
 m.appendChild(el('h3',{text:L('Work')}));m.appendChild(work);loadModels();loadWork()}
function usersTab(m){m.appendChild(el('h2',{text:L('Users')}));
 m.appendChild(el('p',{class:'note',text:L('Who may use the platform. admin: every layer. A layer\'s name: works in that layer. member: comes in from outside and gets what it may read. A key is shown once, when it is made.')}));
 var out=el('div'),lst=el('div');var id=el('input',{placeholder:L('id')}),name=el('input',{class:'grow',placeholder:L('name')}),role=el('select',{},['member','admin','io_in','data','refine','io_out','audit'].map(function(r){return el('option',{value:r,text:r})}));
 function load(){clear(lst);call('user.list',{limit:500,sort:'id'}).then(function(r){lst.appendChild(table((r.rows||[]).map(function(u){return {id:u.id,name:u.name,role:u.role,status:u.status||'active',updated_at:u.updated_at}}),['id','name','role','status','updated_at'],function(u){one(u)}))}).catch(function(e){fail(lst,e)})}
 function one(u){clear(out);var card=el('div',{class:'card'});out.appendChild(card);var o2=el('div');card.appendChild(el('h3',{text:u.id+' · '+u.role}));
  var note=el('input',{placeholder:L('what the key is for')}),ends=el('input',{placeholder:L('lasts: 30d, 12h or a date (empty: until taken back)')}),ro=el('input',{type:'checkbox',title:L('A key that reads what the user reads and changes nothing')}),kl=el('div');
  function keys(){clear(kl);call('user.keys',{id:u.id}).then(function(r){kl.appendChild(table((r.rows||[]).map(function(k){return {key:k.key,for:k.note,status:k.status+(k.read_only?' · only reads':''),made:k.made_at,last_used:k.last_used_at,ends:k.expires_at}}),['key','for','status','made','last_used','ends'],function(k){if(k.status.indexOf('in use')!==0)return;clear(o2);o2.appendChild(said('user.revoke_key({id: "'+u.id+'", key: "'+k.key+'"})'));o2.appendChild(el('button',{class:'act danger',text:'Take back '+k.key,on:{click:function(){call('user.revoke_key',{id:u.id,key:k.key}).then(function(){clear(o2);keys()}).catch(function(e){fail(o2,e)})}}}))}))}).catch(function(e){fail(kl,e)})}
  card.appendChild(el('div',{class:'row'},[
   note,ends,ro,el('span',{class:'note',text:L('only reads')}),el('button',{class:'act primary',text:L('New key'),on:{click:function(){clear(o2);var args={id:u.id};if(note.value.trim())args.note=note.value.trim();if(ends.value.trim())args.expires=ends.value.trim();if(ro.checked)args.read_only=true;o2.appendChild(said('user.issue_key('+JSON.stringify(args)+')'));call('user.issue_key',args).then(function(r){o2.appendChild(el('div',{text:L('The key, shown this once — copy it now:')}));o2.appendChild(el('pre',{text:r.key}));keys()}).catch(function(e){fail(o2,e)})}}}),
   el('button',{class:'act',text:L('Take back all keys'),on:{click:function(){clear(o2);o2.appendChild(said('user.revoke_keys({id: "'+u.id+'"})'));call('user.revoke_keys',{id:u.id}).then(function(r){o2.appendChild(el('pre',{text:pretty(r)}));keys()}).catch(function(e){fail(o2,e)})}}}),
   el('button',{class:'act danger',text:u.status==='suspended'?'Reinstate':'Suspend',on:{click:function(){clear(o2);var s=u.status==='suspended'?'active':'suspended';o2.appendChild(said('user.update({id, data: {status: "'+s+'"}, reason})'));call('user.update',{id:u.id,data:{status:s},reason:s==='active'?'reinstated':'suspended'}).then(function(){load();clear(out)}).catch(function(e){fail(o2,e)})}}})]));card.appendChild(o2);card.appendChild(el('p',{class:'note',text:L('Its keys, by name (the key itself is shown only when made). Choose one in use to take it back.')}));card.appendChild(kl);keys()}
 m.appendChild(el('div',{class:'row'},[id,name,role,el('button',{class:'act primary',text:L('Add user'),on:{click:function(){clear(out);var a={id:id.value.trim(),data:{name:name.value.trim(),role:role.value,status:'active'},reason:'user added'};out.appendChild(said('user.create('+JSON.stringify(a)+')'));
  call('user.create',a).then(function(){id.value='';name.value='';load()}).catch(function(e){fail(out,e)})}}})]));m.appendChild(lst);m.appendChild(out);load()}
start();
})();
</script></body></html>`;
