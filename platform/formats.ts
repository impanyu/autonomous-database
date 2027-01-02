// Reading tables out of files, by program: delimited text (CSV and its relatives), JSON, and JSON lines. What a
// program can tell for certain it tells itself — the separator, the header, the type of each column — and no model
// is asked. Dependency-free.
export type Table={format:'csv'|'json'|'jsonl'|'xml'|'xlsx'|'html'|'pdf'|'docx'|'text';separator?:string;columns:string[];rows:Record<string,unknown>[];left_out?:string;names?:Record<string,string>};
export type Column={key:string;name:string;type:'text'|'number'|'date'|'flag';filled:number;distinct:number;sample:unknown[]};
// The words of a file: UTF-8 as nearly every file is; where the bytes are not UTF-8, UTF-16 when the file says so at
// its start, else the older encodings told apart by how their bytes sit — in Chinese text (GB 18030) the bytes above
// ASCII come in pairs, in western text (Windows-1252) one stands among plain letters.
const text=(bytes:Uint8Array):string=>{let t:string;
 try{t=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
 catch{if(bytes[0]===0xFF&&bytes[1]===0xFE)t=new TextDecoder('utf-16le').decode(bytes);else if(bytes[0]===0xFE&&bytes[1]===0xFF)t=new TextDecoder('utf-16be').decode(bytes);
  else{let pairs=0,alone=0;for(let i=0;i<bytes.length&&i<200_000;i++){if(bytes[i]<0x80)continue;if(bytes[i+1]>=0xA1){pairs++;i++;}else alone++;}
   let enc=pairs>alone*4?'gb18030':'windows-1252';try{t=new TextDecoder(enc,{fatal:enc==='gb18030'}).decode(bytes);}catch{t=new TextDecoder('windows-1252').decode(bytes);}}}
 return t.charCodeAt(0)===0xFEFF?t.slice(1):t;};

// Delimited text: fields may be quoted, a quote inside a quoted field is doubled, a quoted field may hold line breaks.
export function parseDelimited(src:string,sep:string,cut=false):string[][]{
 const out:string[][]=[];let row:string[]=[],cell='',quoted=false,i=0;const n=src.length;
 while(i<n){const ch=src[i];
  if(quoted){if(ch==='"'){if(src[i+1]==='"'){cell+='"';i+=2;continue;}quoted=false;i++;continue;}cell+=ch;i++;continue;}
  if(ch==='"'&&cell===''){quoted=true;i++;continue;}
  if(ch===sep){row.push(cell);cell='';i++;continue;}
  if(ch==='\n'||ch==='\r'){if(ch==='\r'&&src[i+1]==='\n')i++;row.push(cell);cell='';if(row.length>1||row[0]!=='')out.push(row);row=[];i++;continue;}
  cell+=ch;i++;}
 if(quoted&&cut)return out;             // a piece cut from a longer text may end inside a quoted cell: its whole rows are what counts
 if(quoted)throw new Error('A quote (") is opened and never closed, in or after row '+(out.length+1)+': the rest of the file would be read as one cell.');
 row.push(cell);if(row.length>1||row[0]!=='')out.push(row);return out;
}
// The separator is the one that splits the first lines into the same number of fields, more than one.
export function separatorOf(src:string):string{
 const head=src.slice(0,20_000);let best=',',score=0;
 for(const sep of [',',';','\t','|','~']){const rows=parseDelimited(head,sep,src.length>head.length).slice(0,20);if(rows.length<1)continue;
  const w=rows[0].length;if(w<2)continue;const same=rows.filter(r=>r.length===w).length/rows.length;const s=same*w;if(s>score){score=s;best=sep;}}
 return best;
}
// A heading that is not in Latin letters would be keyed by its place (column_3), which says nothing — to a person, to an
// agent, or to the ready-made pages, which know a field by its key. A heading that is a common word of business is
// keyed by the English word for it (状态 → status); the heading itself stays as what the field is called.
const HEADINGS:Record<string,string>={'状态':'status','当前状态':'status','处理状态':'status','订单状态':'status','阶段':'stage','环节':'stage','进度':'stage','类别':'category','分类':'category','品类':'category','种类':'category','类型':'category','类目':'category','名称':'name','姓名':'name','名字':'name','品名':'product','产品名称':'product','商品名称':'product','项目名称':'project','产品':'product','商品':'product','项目':'project','标题':'title','主题':'title','题目':'title','客户':'customer','客户名称':'customer','客户名':'customer','顾客':'customer','供应商':'supplier','供货商':'supplier','厂商':'supplier','负责人':'owner','责任人':'owner','经办人':'owner','处理人':'owner','跟进人':'owner','部门':'department','科室':'department','团队':'team','小组':'team','公司':'company','单位':'company','企业':'company','联系人':'contact','城市':'city','所在城市':'city','国家':'country','国别':'country','省份':'province','省':'province','地区':'region','区域':'region','大区':'region','地址':'address','详细地址':'address','收货地址':'address','电话':'phone','手机':'phone','手机号':'phone','联系电话':'phone','电话号码':'phone','手机号码':'phone','邮箱':'email','电子邮箱':'email','邮件':'email','电子邮件':'email','网址':'url','链接':'url','网站':'url','金额':'amount','总金额':'amount','总额':'amount','合计金额':'amount','订单金额':'amount','成交金额':'amount','价格':'price','单价':'price','售价':'price','成本':'cost','费用':'cost','收入':'revenue','营收':'revenue','销售额':'revenue','营业额':'revenue','余额':'balance','结余':'balance','数量':'quantity','件数':'quantity','个数':'quantity','库存':'stock','库存量':'stock','库存数量':'stock','重量':'weight','工时':'hours','小时数':'hours','时长':'hours','日期':'date','创建日期':'created','创建时间':'created','建立日期':'created','登记日期':'created','提交日期':'created','提交时间':'created','受理日期':'created','下单日期':'created','下单时间':'created','订单日期':'created','完成日期':'completed','完成时间':'completed','结束处理日期':'completed','办结日期':'completed','解决日期':'completed','关闭日期':'completed','付款日期':'paid_on','支付日期':'paid_on','回款日期':'paid_on','付款时间':'paid_on','支付时间':'paid_on','截止日期':'due','到期日':'due','到期日期':'due','交付日期':'due','交货日期':'due','期限':'due','开始日期':'start','开始时间':'start','起始日期':'start','结束日期':'end','结束时间':'end','终止日期':'end','生日':'birthday','出生日期':'birthday','纬度':'lat','经度':'lon','备注':'notes','说明':'notes','附注':'notes','描述':'description','简介':'description','详情':'description','内容':'description','优先级':'priority','紧急程度':'priority','评分':'rating','评级':'rating','星级':'rating','满意度':'satisfaction','链接地址':'url','官网':'website','官方网站':'website','主页':'homepage','到达时间':'arrived','到达日期':'arrived','抵达时间':'arrived','签到时间':'checked_in','打卡时间':'checked_in','记录时间':'recorded','记录日期':'recorded','上报时间':'reported','上报日期':'reported','时间':'time','完成进度':'progress','完成度':'progress','完成率':'progress','完成比例':'progress','女':'female','女性':'female','女性人数':'female','男':'male','男性':'male','男性人数':'male','进口':'imports','进口额':'imports','出口':'exports','出口额':'exports','入库':'inbound','入库量':'inbound','收货量':'inbound','出库':'outbound','出库量':'outbound','发货量':'outbound','已完成数':'completed','完成数':'completed','计划':'planned','计划数':'planned','计划量':'planned','容量':'capacity','产能':'capacity','已用':'used','已使用':'used','行程':'trip','车次':'trip','车辆':'vehicle','车牌':'vehicle','车牌号':'vehicle','司机':'driver','驾驶员':'driver','年龄段':'age_band','年龄组':'age_band','开盘':'open','开盘价':'open','最高价':'high','最低价':'low','收盘':'close','收盘价':'close','成交量':'volume','交易量':'volume','最小值':'min','下限':'min','最小':'min','最大值':'max','上限':'max','最大':'max','最低薪资':'salary_min','薪资下限':'salary_min','最高薪资':'salary_max','薪资上限':'salary_max','之前':'before','改造前':'before','调整前':'before','整改前':'before','优化前':'before','变更前':'before','活动前':'before','改前':'before','之后':'after','改造后':'after','调整后':'after','整改后':'after','优化后':'after','变更后':'after','活动后':'after','改后':'after','去年':'last_year','上年':'last_year','去年同期':'last_year','上年同期':'last_year','今年':'this_year','本年':'this_year','上期':'previous','上月':'previous','上季度':'previous','上周':'previous','本期':'current','本月':'current','本季度':'current','本周':'current','原价':'old_price','旧价格':'old_price','调价前':'old_price','现价':'new_price','新价格':'new_price','调价后':'new_price','付款方':'payer','付款人':'payer','付款单位':'payer','收款方':'payee','收款人':'payee','收款单位':'payee','发送方':'sender','寄件人':'sender','接收方':'receiver','起点':'origin','出发地':'origin','始发地':'origin','终点':'destination','目的地':'destination','到达地':'destination','出借方':'lender','贷款方':'lender','借款方':'borrower','借款人':'borrower','注册日期':'signed_up','注册时间':'signed_up','最后活跃日期':'last_active','最后活跃':'last_active','最近活跃':'last_active','最后登录':'last_active','用户编号':'user_id','用户ID':'user_id','用户id':'user_id','从':'from','自':'from','到':'to','至':'to','上级':'reports_to','直属上级':'reports_to','汇报对象':'reports_to','上级领导':'reports_to','推荐':'recommended','是否推荐':'recommended','包含':'features','权益':'features','包含内容':'features','功能':'features','配料':'ingredients','原料':'ingredients','食材':'ingredients','步骤':'steps','做法':'steps','操作步骤':'steps','展示量':'impressions','曝光量':'impressions','曝光':'impressions','展示':'impressions','点击量':'clicks','点击':'clicks','点击数':'clicks','订单数':'orders','成交数':'orders','订单量':'orders','花费':'spend','消耗':'spend','投放金额':'spend','访问量':'visits','访问数':'visits','转化':'conversions','转化数':'conversions','注册数':'signups','注册量':'signups','会话数':'sessions','发送量':'sent','发送数':'sent','打开数':'opens','打开量':'opens','时长分钟':'duration_minutes','工资':'salary','薪资':'salary','月薪':'salary','序':'position_no','入职日期':'hire_date','入职时间':'hire_date','离职日期':'leave_date','合同到期日':'contract_end','合同到期':'contract_end','检查日期':'inspected','巡检日期':'inspected','巡店日期':'inspected','归还日期':'returned','借出日期':'borrowed','借阅日期':'borrowed','发货日期':'shipped','发货时间':'shipped','签收日期':'delivered_on','送达日期':'delivered_on','级别':'level','等级':'level','严重程度':'level','发布日期':'posted','发布时间':'posted','公告日期':'posted','上线日期':'released','发版日期':'released','术语':'term','词条':'term','释义':'meaning','含义':'meaning','定义':'meaning','解释':'meaning','发送人':'sender','发件人':'sender','发言人':'sender','收件人':'recipient','接收人':'recipient','消息':'message','留言':'message','发言':'message','发送时间':'sent_at','发言时间':'sent_at','版本':'release','版本号':'release','变更':'changes','更新内容':'changes','变更内容':'changes','更新说明':'changes','座位':'seat','座位号':'seat','工位':'seat','排':'row','排号':'row','课程':'course','培训':'course','课程名称':'course','颁发日期':'awarded','发证日期':'awarded','获得日期':'awarded','排名':'rank','名次':'rank','上期排名':'previous_rank','上次排名':'previous_rank','上月排名':'previous_rank','问题':'question','提问':'question','答案':'answer','回答':'answer','答复':'answer','任务':'task','事项':'task','待办事项':'task','完成':'done','是否完成':'done','已完成':'done','正文':'body','全文':'body','已占用':'taken','是否占用':'taken','占用':'taken','收到日期':'received','接收日期':'received','到货日期':'received','有效期':'expires','失效日期':'expires','过期日期':'expires','签约日期':'signed','签订日期':'signed','签署日期':'signed','合同号':'contract_no','合同编号':'contract_no','身份证':'id_number','身份证号':'id_number','证件号':'id_number','账号':'account','账户':'account','开户行':'bank','银行':'bank','评语':'remark','评价':'remark','意见':'remark','耗时':'hours_spent','站点':'site','网点':'site','地点':'site','仓库':'warehouse','批次':'batch','批号':'batch','货号':'sku','职位':'job_title','职务':'job_title','岗位':'job_title','门店':'store','店铺':'store','门店名称':'store','员工':'employee','员工姓名':'employee','销售员':'salesperson','业务员':'salesperson','型号':'model','规格':'spec','品牌':'brand','折扣':'discount','税额':'tax','利润':'profit','目标':'target','预算':'budget','实际':'actual','得分':'score','分数':'score','成绩':'score','年龄':'age','性别':'gender','图片':'image','照片':'image','头像':'image','标签':'tags','订单号':'order_no','订单编号':'order_no','单号':'order_no','编号':'code','编码':'code','代码':'code','工单号':'code','工号':'code','序号':'code','发票号':'invoice_no','发票号码':'invoice_no','单位名称':'unit','计量单位':'unit','渠道':'channel','来源':'channel','原因':'reason','事由':'reason','结果':'result','结论':'result','年份':'year','年度':'year','月份':'month'};
// The same words the other way: what a field named in English is shown as to a reader of Chinese when its class gives
// it no words of its own — the first heading written for each key is the plain one.
export const FIELD_WORDS_ZH:Record<string,string>=(()=>{const out:Record<string,string>={};for(const [zh,key] of Object.entries(HEADINGS))if(!out[key])out[key]=zh;return out;})();
const wordOf=(raw:string):string=>HEADINGS[raw.normalize('NFKC').replace(/[(（\[【].*?[)）\]】]/g,'').replace(/[\s:：*＊#·_\-\/]+/g,'')]||'';
// A column's name as a field's key: lowercase words joined by underscores; made different when two would be the same.
// A heading that means one thing over words and another over numbers: 进度 over "进行中" is a stage, over 40 and 75 it is how far.
const OVER_NUMBERS:Record<string,string>={stage:'progress'};
export function keysOf(names:string[],numbers?:boolean[]):string[]{
 const seen=new Map<string,number>();
 return names.map((raw,i)=>{let k=String(raw??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,40);
  if(!k){k=wordOf(String(raw??''))||'column_'+(i+1);if(numbers?.[i]&&OVER_NUMBERS[k])k=OVER_NUMBERS[k];}if(!/^[a-z]/.test(k))k='c_'+k;const n=(seen.get(k)||0)+1;seen.set(k,n);return n>1?k+'_'+n:k;});
}
const NUM=/^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/,DATE=/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/,YES=['true','yes','y','ja','oui','sí','si','是','✓'],NO=['false','no','n','nein','non','否','✗'];
// what people write where there is nothing to write
export const NOTHING=/^(n\/?a|#n\/a|null|none|nan|nil|-|–|—|\?)$/i;
// the line under a table that adds it up: it is not one of the rows
const TOTAL=/^(grand\s+|sub\s*|sub-)?totals?:?$|^sum:?$|^(合计|总计|小计|共计)[:：]?$|^(gesamt|summe|insgesamt|total général|suma)(summe)?:?$/i;
// How a column writes its numbers and its days, judged from all its values — one value alone cannot say whether
// 1.234 is a thousand or one and a bit, nor whether 03/04/2026 is in March or in April.
export type Hint={num?:'eu';date?:'dmy'|'mdy'};
const MONEY=/^(?:[$€£¥￥₹]|(?:USD|EUR|GBP|CNY|RMB|JPY|CHF|CAD|AUD|INR)\b)\s*|\s*(?:[$€£¥￥₹%元円]|(?:USD|EUR|GBP|CNY|RMB|JPY|CHF|CAD|AUD|INR))$/gi;
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
// the figure inside what is written around it: a currency before or after, a per cent sign, a minus in front or behind, brackets for what is owed
const bare=(s:string):{core:string;neg:boolean}=>{let t=s.trim(),neg=false;const br=/^\((.+)\)$/.exec(t);if(br){neg=true;t=br[1].trim();}
 if(/^[-−]/.test(t)){neg=!neg;t=t.slice(1).trim();}else if(/[-−]$/.test(t)){neg=!neg;t=t.slice(0,-1).trim();}
 t=t.replace(MONEY,'').trim();if(/^[-−]/.test(t)){neg=!neg;t=t.slice(1).trim();}
 if(/^\d{1,3}([ \u00a0\u202f']\d{3})+([.,]\d+)?$/.test(t))t=t.replace(/[ \u00a0\u202f']/g,'');return {core:t,neg};};
const EU=/^(\d+|\d{1,3}(\.\d{3})+),\d+$/,EU_WHOLE=/^\d{1,3}(\.\d{3})+$/;
export function numberOf(s:string,eu=false):number|null{
 if(/^-?(\d+\.?\d*|\.\d+)e[+-]?\d+$/i.test(s.trim()))return Number(s.trim());
 // 3.5万 is 35,000 and 1.2亿 120,000,000: the Chinese way of writing large amounts (with or without 元 after)
 {const z=/^(.*?\d)\s*(万|亿)\s*元?$/.exec(s.trim());if(z){const k=numberOf(z[1],eu);return k===null?null:Math.round(k*(z[2]==='万'?1e4:1e8)*100)/100;}}
 const {core,neg}=bare(s);let n:number|null=null;
 if(/^\d+$/.test(core))n=Number(core);
 else if(eu)n=EU.test(core)||EU_WHOLE.test(core)?Number(core.replace(/\./g,'').replace(',','.')):/^\d+\.\d{1,2}$/.test(core)?Number(core):null;
 else n=/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(core)?Number(core.replace(/,/g,'')):/^\.\d+$|^\d+\.$/.test(core)?Number(core):EU.test(core)?Number(core.replace(/\./g,'').replace(',','.')):null;
 return n===null||!Number.isFinite(n)?null:neg?-n:n;}
const day=(y:number,m:number,d:number):string|null=>{if(!(y>=1000&&y<=9999&&m>=1&&m<=12&&d>=1&&d<=31))return null;const t=new Date(Date.UTC(y,m-1,d));return t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):null;};
// a day as written: 2026-01-05 (with a time, as it stands), 5/1/2026 or 1/5/2026 as the column writes them, 5.1.2026, Jan 5, 2026, 5 January 2026
// A Chinese date written in characters (二〇二五年一月八日, 二零二五年十二月三十一号) in figures (2025年1月8日): the year
// a figure for each character, the month and day by tens (十 10, 十一 11, 二十 20, 三十一 31). Anything else as it was.
const ZH_D='〇一二三四五六七八九';
const zhN=(w:string):string=>{const d=(c:string)=>c==='零'?0:ZH_D.indexOf(c);const i=w.indexOf('十');if(i<0)return [...w].map(c=>d(c)<0?c:String(d(c))).join('');
 const tens=i===0?1:d(w[0]),ones=i===w.length-1?0:d(w[i+1]);return tens<0||ones<0||w.length>3?w:String(tens*10+ones);};
export function zhDate(s:string):string{const m=/^\s*([〇零一二三四五六七八九]{2,4})\s*年\s*([一二三四五六七八九十]{1,3})\s*月(?:\s*([一二三四五六七八九十]{1,3})\s*[日号])?\s*$/.exec(s);
 return m?[...m[1]].map(c=>zhN(c)).join('')+'年'+zhN(m[2])+'月'+(m[3]?zhN(m[3])+'日':''):s;}
export function dateOf(s0:string,order?:'dmy'|'mdy'):string|null{const s=zhDate(s0),t=s.trim();
 if(DATE.test(t))return Number.isNaN(Date.parse(t))?null:t;
 let m=/^(\d{1,2})([\/.-])(\d{1,2})\2(\d{4})$/.exec(t);if(m){const a=Number(m[1]),b=Number(m[3]),y=Number(m[4]);const o=order||(m[2]==='.'?'dmy':a>12?'dmy':b>12?'mdy':undefined);return o==='dmy'?day(y,b,a):o==='mdy'?day(y,a,b):null;}
 m=/^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/.exec(t);if(m)return day(Number(m[1]),Number(m[2]),Number(m[3]));
 m=/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(t);if(m){const i=MONTHS.indexOf(m[1].slice(0,3).toLowerCase());return i<0?null:day(Number(m[3]),i+1,Number(m[2]));}
 m=/^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})$/.exec(t);if(m){const i=MONTHS.indexOf(m[2].slice(0,3).toLowerCase());return i<0?null:day(Number(m[3]),i+1,Number(m[1]));}
 m=/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?$/.exec(t);if(m)return day(Number(m[1]),Number(m[2]),Number(m[3]));
 return null;}
export function hintOf(values:unknown[]):Hint{const h:Hint={};let eu=0,us=0,dmy=0,mdy=0;
 for(const v of values){if(typeof v!=='string')continue;const c=bare(v).core;
  if(/,\d{1,2}$/.test(c)&&!/,\d{3}$/.test(c)||/\.\d{3},\d+$/.test(c)||/^\d{1,3}(\.\d{3}){2,}$/.test(c))eu++;else if(/,\d{3}\.\d+$/.test(c)||/^\d+\.\d{1,2}$/.test(c)||/^\d{1,3}(,\d{3}){2,}$/.test(c)||/\.\d{4,}$/.test(c))us++;
  const m=/^(\d{1,2})[\/-](\d{1,2})[\/-]\d{4}$/.exec(v.trim());if(m){if(Number(m[1])>12)dmy++;else if(Number(m[2])>12)mdy++;}}
 if(eu&&!us)h.num='eu';if(dmy&&!mdy)h.date='dmy';else if(mdy&&!dmy)h.date='mdy';return h;}
// A quantity written with its unit ("15公斤", "12 kg", "3 件"): the figure, and the unit under one name however it is
// written. A column is a number when every value is such a quantity in the one same unit — mixed units (g and kg) are
// left as the text they are, since the figures would not mean the same.
const SAME_UNIT:Record<string,string>={kg:'kg',kgs:'kg','公斤':'kg','千克':'kg',g:'g','克':'g',t:'t','吨':'t',lb:'lb',lbs:'lb',oz:'oz',m:'m','米':'m',cm:'cm','厘米':'cm','公分':'cm',mm:'mm','毫米':'mm',km:'km','公里':'km','千米':'km',l:'l','升':'l',ml:'ml','毫升':'ml',
 pcs:'pcs',pc:'pcs','件':'件','个':'个','箱':'箱','台':'台','只':'只','瓶':'瓶','包':'包','袋':'袋','张':'张','套':'套','本':'本','辆':'辆','人':'人','次':'次','天':'天','日':'天',days:'天',day:'天','小时':'h',h:'h',hrs:'h',hours:'h','分钟':'min',min:'min',mins:'min'};
export const quantityOf=(s:string,eu=false):{n:number;unit:string}|null=>{const m=/^(-?[\d.,\s]*\d)\s*([A-Za-z]{1,5}|[\u4e00-\u9fff]{1,2})$/.exec(s.trim());if(!m)return null;const unit=SAME_UNIT[m[2].toLowerCase()];if(!unit)return null;const n=numberOf(m[1],eu);return n===null?null:{n,unit};};
const typeOf=(values:string[]):Column['type']=>{
 if(!values.length)return 'text';const h=hintOf(values);
 // ten digits or more, every value as long as the next: a telephone, an account, a card — a code, not a quantity
 if(values.length>=3&&/^\d{10,}$/.test(values[0])&&values.every(v=>/^\d+$/.test(v)&&v.length===values[0].length))return 'text';
 if(values.every(v=>NUM.test(v))&&!values.some(v=>/^0\d/.test(v)))return 'number';           // a code that starts with 0 stays a text
 if(values.every(v=>dateOf(v,h.date)!==null))return 'date';
 if(values.every(v=>YES.includes(v.toLowerCase())||NO.includes(v.toLowerCase())))return 'flag';
 // written as money, per cent, or the continental way: a number all the same — when every value is one, and some value shows it is not a code
 if(values.every(v=>numberOf(v,h.num==='eu')!==null)&&!values.some(v=>/^0\d/.test(bare(v).core))&&values.some(v=>!/^\d+$/.test(v)))return 'number';
 {const q=values.map(v=>quantityOf(v,h.num==='eu')??(NUM.test(v)?{n:Number(v.replace(/,/g,'')),unit:''}:null));const units=new Set(q.filter(x=>x&&x.unit).map(x=>x!.unit));if(q.every(Boolean)&&units.size===1&&!values.some(v=>/^0\d/.test(v)))return 'number';}
 return 'text';
};
export function valueAs(v:unknown,type:Column['type'],hint?:Hint):unknown{
 if(v===null||v===undefined)return undefined;if(typeof v!=='string')return v;const s=v.trim();if(s==='')return undefined;
 // 1,234,567 is grouped by thousands; 5,5 is five and a half written with a comma; anything else must be a number as it stands.
 if(type!=='text'&&NOTHING.test(s))return undefined;      // N/A, a dash, NULL: nothing, where a number, a day or a yes is expected
 if(type==='number'){if(!hint?.num&&NUM.test(s))return Number(s.replace(/,/g,''));if(!hint?.num&&/^-?\d+,\d+$/.test(s))return Number(s.replace(',','.'));const n=numberOf(s,hint?.num==='eu');return n===null?(quantityOf(s,hint?.num==='eu')?.n??s):n;}
 if(type==='date')return dateOf(s,hint?.date)??s;
 if(type==='flag')return YES.includes(s.toLowerCase());return s;
}
// The last line of a table, when it adds the table up — it begins "Total" (合计, Summe …) and holds
// a number: taken off the rows, and said. Two rows are too few to tell.
export function closing(body:unknown[][]):string|undefined{
 const last=body[body.length-1];if(body.length<3||!last)return undefined;const cell=(c:unknown)=>c===null||c===undefined?'':String(c).trim();
 const f=last.findIndex(c=>cell(c)!=='');if(f<0||f>1||!TOTAL.test(cell(last[f]))||!last.some((c,i)=>i!==f&&(typeof c==='number'||numberOf(cell(c))!==null)))return undefined;
 body.pop();return 'The last line ("'+cell(last[f])+'") adds the table up and is not taken as a row.';}
export function readTable(bytes:Uint8Array,name='',sep?:string):Table{
 const src=text(bytes),lead=src.trimStart()[0];
 if(lead==='['||(lead==='{'&&!/\.(jsonl|ndjson)$/i.test(name)&&!/^\s*\{[^\n]*\}\s*\n\s*\{/.test(src))){
  let v:unknown;try{v=JSON.parse(src);}catch(e){throw new Error('The file looks like JSON but cannot be read: '+(e as Error).message);}
  if(v&&typeof v==='object'&&!Array.isArray(v)){const lists=Object.values(v as object).filter(x=>Array.isArray(x)&&x.length&&typeof x[0]==='object');if(lists.length!==1)throw new Error('The JSON file is one object, not a list of rows, and does not hold exactly one list of rows.');v=lists[0];}
  return fromObjects(v as unknown[],'json');}
 if(lead==='{'){const rows=src.split(/\r?\n/).filter(l=>l.trim()).map((l,i)=>{try{return JSON.parse(l);}catch{throw new Error('Line '+(i+1)+' is not JSON.');}});return fromObjects(rows,'jsonl');}
 const separator=sep||separatorOf(src);let cells=parseDelimited(src,separator);if(cells.length<1)throw new Error('The file is empty.');
 // Lines above the table — a title, the day it was exported — fill one cell where the table fills many: they are passed over.
 {const filled=(r:string[])=>r.filter(c=>c.trim()!=='').length,width=Math.max(...cells.slice(0,200).map(r=>r.length));
  const hi=cells.findIndex(r=>filled(r)>=Math.max(Math.min(2,width),width/2));if(hi>0&&hi<=20)cells=cells.slice(hi);}
 // The first line is a header unless it holds a number: a header names, it does not count.
 const first=cells[0],header=!first.some(c=>NUM.test(c.trim()))&&first.some(c=>c.trim()!=='');
 const body=header?cells.slice(1):cells,numeric=first.map((_,i)=>{const vs=body.map(r=>String(r[i]??'').trim()).filter(Boolean);return vs.length>0&&vs.every(v=>/^-?[\d.,]+%?$/.test(v));});
 const columns=keysOf(header?first:first.map(()=>''),numeric);
 // A last line that begins "Total" and leaves cells empty adds the table up: it is passed over, and said.
 const left=closing(body);
 return {format:'csv',separator,columns,rows:body.map(r=>Object.fromEntries(columns.map((k,i)=>[k,r[i]??'']))),...(left?{left_out:left}:{}),...(header?{names:Object.fromEntries(columns.map((k,i)=>[k,String(first[i]??'').trim()]))}:{})};
}
// A row that holds objects is laid flat: {region: {id, value}} gives the columns region_id and region_value (three
// deep at most; a list stays a list).
const flat=(r:Record<string,unknown>,pre='',depth=0,out:Record<string,unknown>={}):Record<string,unknown>=>{
 for(const [k,v] of Object.entries(r)){if(v&&typeof v==='object'&&!Array.isArray(v)&&depth<3&&Object.keys(v).length)flat(v as Record<string,unknown>,pre+k+'.',depth+1,out);else out[pre+k]=v;}return out;};
function fromObjects(given:unknown[],format:'json'|'jsonl'):Table{
 if(!Array.isArray(given)||given.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw new Error('The file is not a list of rows (objects).');
 const list=given.map(r=>flat(r as Record<string,unknown>));
 const names:string[]=[];for(const r of list.slice(0,5000))for(const k of Object.keys(r as object))if(!names.includes(k))names.push(k);
 const columns=keysOf(names);return {format,columns,names:Object.fromEntries(columns.map((k,i)=>[k,names[i]])),rows:list.map(r=>Object.fromEntries(columns.map((k,i)=>[k,(r as Record<string,unknown>)[names[i]]])))};
}
// What each column holds, judged from every row.
export function columnsOf(t:Table):Column[]{
 return t.columns.map(key=>{const raw=t.rows.map(r=>r[key]).filter(v=>v!==null&&v!==undefined&&String(v).trim()!=='');
  const all=raw.filter(v=>typeof v==='string').map(v=>(v as string).trim()),said=all.filter(v=>!NOTHING.test(v)),strings=said.length?said:all,given=raw.length-(all.length-strings.length);
  const hint=hintOf(strings);
  // what stands for nothing (a dash, N/A) among values a sheet already keeps as numbers or yes/no does not make the column a text
  const typed=raw.filter(v=>!(typeof v==='string'&&NOTHING.test(v.trim())&&said.length<all.length)),some=typed.length>0;
  const type:Column['type']=some&&typed.every(v=>typeof v==='number')?'number':some&&typed.every(v=>typeof v==='boolean')?'flag':strings.length===given?typeOf(strings):'text';
  return {key,name:t.names?.[key]||key,type,filled:raw.length,distinct:new Set(raw.map(v=>typeof v==='object'?JSON.stringify(v):String(v))).size,sample:raw.slice(0,3).map(v=>valueAs(v,type,hint))};});
}
// The column that names each row: filled in every row, different in every row; one called id (or ending in _id) first.
export function keyColumn(t:Table,cols:Column[]):string|null{
 const n=t.rows.length;if(!n)return null;const fit=cols.filter(c=>c.filled===n&&c.distinct===n&&c.sample.every(v=>typeof v!=='object'));
 return (fit.find(c=>c.key==='id')||fit.find(c=>/(^|_)(id|code|key)$/.test(c.key))||fit.find(c=>c.type==='text')||fit[0])?.key??null;
}
