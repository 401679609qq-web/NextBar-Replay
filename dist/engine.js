/* NextBar · local OHLC parsing and scoring. No I/O or clock dependency. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NextBar = factory();
})(globalThis, function () {
  "use strict";
  const HISTORY = 32;
  const MIN_ROWS = HISTORY + 1;
  const LIMIT = 100000;
  const fields = {
    time: ["time", "datetime", "date", "timestamp", "opentime", "时间", "日期时间", "日期", "开盘时间"],
    o: ["open", "o", "开盘", "开盘价"], h: ["high", "h", "最高", "最高价"],
    l: ["low", "l", "最低", "最低价"], c: ["close", "c", "收盘", "收盘价"]
  };
  function split(line, separator) {
    let quoted = false, value = "", result = [];
    for (let i=0; i<line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i+1] === '"') { value += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && ch === separator) { result.push(value.trim()); value = ""; }
      else value += ch;
    }
    if (quoted) throw Error("CSV 引号未闭合，请检查文件。");
    return result.concat(value.trim());
  }
  function stamp(s) {
    if (/^\d{10}$|^\d{13}$/.test(s)) return Number(s) * (s.length === 10 ? 1000 : 1);
    const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(s);
    if (!match) return NaN;
    const [,y,m,d,hr="0",min="00",sec="00",ms="",zone="Z"]=match;
    const date=new Date(Date.UTC(+y,+m-1,+d));
    if (date.getUTCFullYear()!==+y || date.getUTCMonth()+1!==+m || date.getUTCDate()!==+d ||
        +hr>23 || +min>59 || +sec>59) return NaN;
    const pad=x=>x.padStart(2,"0");
    return Date.parse(y+"-"+pad(m)+"-"+pad(d)+"T"+pad(hr)+":"+min+":"+sec+"."+ms.padEnd(3,"0").slice(0,3)+zone);
  }
  function parseCSV(text) {
    const lines=text.replace(/^\uFEFF/,"").trim().split(/\r\n?|\n/);
    const sep=[",",";","\t"].sort((a,b)=>split(lines[0],b).length-split(lines[0],a).length)[0];
    const header=split(lines[0],sep).map(s=>s.toLowerCase().replace(/[ _]/g,""));
    const idx={};
    for(const [k, aliases] of Object.entries(fields)) {
      idx[k]=header.findIndex(s=>aliases.includes(s));
      if(idx[k]<0) throw Error("找不到 "+aliases[0]+" 列，请对照示例检查表头。");
    }
    const dateCol=header.findIndex(s=>["date","日期"].includes(s));
    const clockCol=header.findIndex(s=>["time","时间"].includes(s));
    const rows=[], seen=new Set();
    for (let i=1;i<lines.length;i++) {
      if(!lines[i].trim()) continue;
      if(rows.length>=LIMIT) throw Error("最多支持 10 万根 K 线，请分段导入。");
      const f=split(lines[i],sep), row=i+1;
      let time=f[idx.time]||"";
      if(dateCol>=0 && clockCol>=0 && /^\d{1,2}:/.test(f[clockCol])) time=f[dateCol]+" "+f[clockCol];
      const t=stamp(time);
      if(!Number.isFinite(t)) throw Error("第 "+row+" 行时间无效，请用日期时间或秒、毫秒时间戳。");
      if(seen.has(t)) throw Error("第 "+row+" 行时间重复，请仅导入单个品种和周期。");
      seen.add(t);
      const [o,h,l,c]=["o","h","l","c"].map(k=>{
        const v=f[idx[k]]||"";
        if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v) || !Number.isFinite(+v) || Math.abs(+v)>1e14)
          throw Error("第 "+row+" 行的价格有误，请检查空值、单位和小数点。");
        return Number(v);
      });
      if(h<Math.max(o,c)||l>Math.min(o,c)) throw Error("第 "+row+" 行最高价或最低价与开收盘价矛盾。");
      rows.push({t,o,h,l,c});
    }
    if(rows.length<MIN_ROWS) throw Error("仅找到 "+rows.length+" 根 K 线，至少要 "+MIN_ROWS+" 根（前 "+HISTORY+" 根用作背景）。");
    return rows.sort((a,b)=>a.t-b.t);
  }
  // Fully synthetic sample. The seed makes a set reproducible for debugging.
  function demo(seed=327, count=160) {
    let a=seed>>>0;
    function rand() { a=(Math.imul(1664525,a)+1013904223)>>>0; return a/4294967296; }
    const tick=x=>Math.round(x*4)/4;
    let close=20800;
    return Array.from({length:count},(_,i)=>{
      const o=close, d=(rand()+rand()+rand()-1.5)*64+Math.sin(i/5)*15;
      close=tick(o+d);
      return {t:Date.UTC(2025,0,6)+i*3600000,o,h:tick(Math.max(o,close)+rand()*19+1),
        l:tick(Math.min(o,close)-rand()*19-1),c:close};
    });
  }
  function plan(rows, requested, randomStart=false, rand=Math.random) {
    if(rows.length<MIN_ROWS || !Number.isInteger(requested) || requested<1) throw Error("数据或题数不足。");
    const total=Math.min(rows.length-HISTORY,requested);
    const start=HISTORY+(randomStart ? Math.floor(rand()*(rows.length-HISTORY-total+1)):0);
    return {start,total};
  }
  // Before an answer, neither the chart nor its axes receive the target candle.
  function visible(rows,index,count,revealed=false) {
    return rows.slice(index-Math.min(count,HISTORY),index+(revealed?1:0));
  }
  function score(choice,bar) {
    if(!["up","down","skip"].includes(choice)) throw Error("无效的判断");
    const actual=bar.c>bar.o?"up":bar.c<bar.o?"down":"flat";
    const result=choice==="skip"?"skip":actual==="flat"?"flat":choice===actual?"hit":"miss";
    return {actual,result};
  }
  function summary(records) {
    const s={hit:0,miss:0,skip:0,flat:0,total:records.length};
    for(const rec of records) s[rec.result]++;
    s.scored=s.hit+s.miss;
    s.rate=s.scored?+(s.hit*100/s.scored).toFixed(1)+"%":"—";
    return s;
  }
  function escapeCSV(v) {
    let x=String(v??"");
    if(typeof v==="string" && /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/.test(x)) x="'"+x;
    return '"'+x.replace(/"/g,'""')+'"';
  }
  return {HISTORY,parseCSV,demo,plan,visible,score,summary,escapeCSV};
});
