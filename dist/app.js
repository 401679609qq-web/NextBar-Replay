"use strict";
const $=id=>document.getElementById(id), E=NextBar;
const icons={
  upload:"M12 16V4 M7 9l5-5 5 5 M4 15v5h16v-5",download:"M12 4v11 M7 10l5 5 5-5 M4 16v4h16v-4",
  plus:"M5 12h14 M12 5v14", minus:"M5 12h14",close:"M6 6l12 12 M6 18L18 6",
  help:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M9.5 9a2.5 2.5 0 1 1 4 2c-1.5 1-1.5 1.5-1.5 2.4 M12 16.7h.01",
  info:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v5 M12 8h.01",
  round:"M4 4v6h6 M4 10a8.4 8.4 0 1 1 1.5 7",trash:"M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7m4-7v7",
  up:"M6 13L12 7l6 6 M6 19l6-6 6 6",down:"M6 5l6 6 6-6 M6 11l6 6 6-6",pause:"M9 6v12 M15 6v12",
  eye:"M3 3l18 18 M9.5 5.6C15 4.2 19 8.5 22 12c-.7 1-1.6 2.1-2.8 3.2 M6 6.8Q3.6 9 2 12q7 10 15 5 M9 9a4 4 0 0 0 5.6 5.6",
  target:"M20 12a8 8 0 1 1-8-8 M15 12a3 3 0 1 1-3-3 M12 12l8-8 M17 4v3h3"
};
function icon(id){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[id]+'"/></svg>'}
document.querySelectorAll("[data-i]").forEach(el=>el.innerHTML=icon(el.dataset.i));
const safe=x=>String(x).replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[s]));
const format=(x,d=8)=>x.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:Math.min(2,d)});
const stamp=(t,date=false)=>new Date(t).toISOString().slice(date?0:5,19).replace("T"," ").replace(/:00$/,"");
const labels={up:"看涨",down:"看跌",skip:"观望",hit:"命中",miss:"未命中",flat:"平盘"};
const actual={up:"阳线",down:"阴线",flat:"平盘"};
const tone={up:"green",down:"red",flat:"muted",hit:"green",miss:"red",skip:"muted"};
let storageOK=true;
const key="nextbar.history.v1";
function loadHistory(){
  try{const records=JSON.parse(localStorage.getItem(key)||"[]");
    if(!Array.isArray(records))throw Error();
    return records.filter(r=>r&&Array.isArray(r.view)&&r.view.length>0&&r.view.every(c=>["t","o","h","l","c"].every(k=>Number.isFinite(c[k])))&&Object.hasOwn(labels,r.choice)&&Object.hasOwn(actual,r.actual)&&Object.hasOwn(tone,r.result)).slice(0,500);
  }catch{storageOK=false;return []}
}
let records=loadHistory(), kind="demo", data=E.demo(), name="模拟行情", interval="1 小时";
if(records.some(r=>r.kind==="demo")) data=E.demo(Math.floor(Math.random()*4294967296));
let round=E.plan(data,20), answers=[], revealed=false, count=32, tags=new Set(), filterKind=kind, drawDetail=null;
function storageMessage(){
  $("saved").textContent=storageOK?"记录保存在此浏览器":"记录暂存在本页";
  $("notice").hidden=storageOK;
  $("notice").textContent=storageOK?"":"浏览器无法保存记录，离开前请在复盘页导出 CSV。";
}
function persist(){
  try{localStorage.setItem(key,JSON.stringify(records));storageOK=true}catch{storageOK=false}
  storageMessage();
}
let toastTimer;
function toast(msg){clearTimeout(toastTimer);$("toast").textContent=msg;$("toast").hidden=false;toastTimer=setTimeout(()=>$("toast").hidden=true,2700)}
function priceRow(el,bar) {
  const cls=bar.o<bar.c?"green":bar.o>bar.c?"red":"muted";
  el.innerHTML=["开","高","低","收"].map((n,i)=>'<span>'+n+'<strong class="'+cls+'">'+format(bar["ohlc"[i]])+'</strong></span>').join("");
}
// The renderer receives a bounded history slice only. Its vertical scale,
// time ticks and hover data cannot depend on the next unrevealed bar.
function chart(el, bars, reveal, onFocus){
  const W=el.clientWidth,H=el.clientHeight;
  if(W<60||H<80)return;
  const small=W<500, last=bars.at(-1);
  const min=Math.min(...bars.map(b=>b.l)),max=Math.max(...bars.map(b=>b.h));
  const diff=max-min || Math.max(Math.abs(max)*.002,1e-6);
  const hi=max+diff*.12,lo=min-diff*.12;
  const decimals=Math.min(10,Math.max(2,Math.ceil(-Math.log10(diff))+3));
  const price=n=>format(n,decimals);
  const width=Math.min(W*.35,Math.max(65,price(max).length*7.3+13));
  const X0=small?5:15, X=W-width-8, Y=H-32,top=7;
  const y=p=>top+(hi-p)*(Y-top)/(hi-lo);
  const nPast=bars.length-(reveal?1:0), dx=(X-X0)/(nPast+(small?3:2.6));
  const x=i=>X0+dx*(i+.55);
  const slot=X0+dx*(nPast+.12), mid=(slot+X)/2, body=Math.max(2.2,dx*.64);
  const grid="#283040", dim="#96a3bb", green="#42d7b4", red="#ff798b", violet="#b4a5ff";
  const line=(x1,y1,x2,y2,c,w=1,d="")=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+d+'"/>';
  const rect=(a,b,w,h,c,r=0)=>'<rect x="'+a+'" y="'+b+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>';
  const txt=(a,b,v,c=dim,s=12,align="middle")=>'<text x="'+a+'" y="'+b+'" text-anchor="'+align+'" dominant-baseline="middle" fill="'+c+'" font-size="'+s+'" font-family="Consolas,monospace">'+v+'</text>';
  let s="", focusPos=[], axis=Y+17;
  // Keep price labels legible even when the vertical range is small.
  const ticks=Math.max(3,Math.min(7,Math.floor((Y-top)/54)));
  for(let j=0;j<=ticks;j++){
    const p=hi-(hi-lo)*j/ticks,b=y(p);
    s+=line(X0,b,X,b,grid);
    if(Math.abs(b-y(last.c))>18) s+=txt(X+width/2+4,Math.max(10,b),price(p),dim,small?11.5:12.5);
  }
  const seconds=bars.some(b=>b.t%60000);
  const step=Math.max(1,Math.ceil(nPast/Math.max(2,Math.min(7,Math.floor((X-X0)/(seconds?80:61))))));
  const days=bars[1].t-bars[0].t>=86400000;
  for(let j=1;j<nPast;j+=step){
    const tx=new Date(bars[j].t).toISOString().slice(5,seconds?19:16);
    s+=line(x(j),top,x(j),Y,grid)+txt(Math.max(x(j),25),axis,days?tx.slice(0,5):tx.slice(6),dim,small?11.5:12.5);
  }
  s+=rect(slot,top,X-slot,Y-top,"#b4a5ff0d")+line(slot,top,slot,Y,"#8272cd",1,"4 5");
  if(!reveal){
    const r=Math.max(8,Math.min((X-slot)/2-2,15)),cy=(Y+top)*.5;
    s+='<circle cx="'+mid+'" cy="'+cy+'" r="'+r+'" fill="#373255" stroke="#9284da"/>'+txt(mid,cy+.7,"?",violet,r+2);
  }else s+=txt(mid,axis,"答案",violet,12);
  const cc=last.c===last.o?dim:last.c>last.o?green:red;
  s+=line(X0,y(last.c),reveal?X:slot,y(last.c),cc,1,"3 5");
  for(let i=0;i<bars.length;i++){
    const b=bars[i],a=reveal&&i===nPast?mid:x(i),c=b.c>b.o?green:b.c<b.o?red:"#aab5cb";
    focusPos.push(a);
    s+=line(a,y(b.h),a,y(b.l),c,small?1.2:1.6)+rect(a-body/2,Math.min(y(b.o),y(b.c))-.35,body,Math.max(1.7,Math.abs(y(b.o)-y(b.c))),c,Math.min(1.25,body/4));
  }
  s+=rect(X+1,y(last.c)-11,width+5,22,cc,4)+txt(X+width/2+4,y(last.c)+.5,price(last.c),"#0c1520",small?11.5:12.5);
  el.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="K 线图，显示 '+nPast+' 根历史 K 线，下一根'+(reveal?"已揭晓":"已隐藏")+'">'+s+'<g class="cross"></g></svg>';
  const cross=el.querySelector(".cross");
  function reset(){cross.innerHTML="";onFocus(last)}
  el.onpointermove=ev=>{
    const a=ev.clientX-el.getBoundingClientRect().left;
    if(a<X0||a>X||(!reveal&&a>=slot))return reset();
    const i=focusPos.reduce((k,v,j)=>Math.abs(v-a)<Math.abs(focusPos[k]-a)?j:k,0);
    cross.innerHTML=line(focusPos[i],top,focusPos[i],Y,"#bbc5dc",1,"4 4");
    onFocus(bars[i]);
  };
  el.onpointerleave=reset;
  el.onpointerup=ev=>{if(ev.pointerType==="touch") reset()};
  reset();
}
// On reveal the record is written first, but the cursor stays on this question.
function position(){return round.start+answers.length-Number(revealed)}
function currentView(){return E.visible(data,position(),count,revealed)}
function draw(){
  if($("training").hidden)return;
  const bars=currentView();
  chart($("chart"),bars,revealed,b=>{
    $("time").textContent=stamp(b.t);priceRow($("ohlc"),b);
  });
}
function stats(id, rows){
  const s=E.summary(rows);
  $(id).innerHTML=[["命中率",s.rate,"violet"],["命中",s.hit,"green"],["未命中",s.miss,"red"],["观望",s.skip,""],["平盘",s.flat,""]].map(([a,b,c])=>'<div class="stat"><span>'+a+'</span><strong class="'+c+'">'+b+'</strong></div>').join("");
}
function showBoard(){
  $("market").textContent=name+(interval?" · "+interval:"");
  $("market").title=$("market").textContent;
  $("source").textContent=kind==="demo"?"模拟数据":"本地数据";
  $("source").classList.toggle("local",kind==="local");
  $("counter").innerHTML=(answers.length+Number(!revealed))+' <span>/ '+round.total+'</span>';
  $("track").innerHTML=Array.from({length:round.total},(_,i)=>'<i class="'+(i<answers.length?"done":i===answers.length?"now":"")+'"></i>').join("");
  $("visible").textContent="历史 "+count+" 根";
  $("blind").textContent=revealed?"已揭晓下一根":"下一根已隐藏";
  $("blind").previousElementSibling.hidden=revealed;
  $("zoomIn").disabled=count<=16;$("zoomOut").disabled=count>=32;
  $("ask").hidden=revealed;$("answer").hidden=!revealed;
  stats("stats",answers);draw();
}
$("zoomIn").onclick=()=>{count=Math.max(16,count-8);showBoard()};
$("zoomOut").onclick=()=>{count=Math.min(32,count+8);showBoard()};
function drawTags(){
  $("tags").replaceChildren();
  for(const label of ["顺势","反转","震荡","突破","假突破"]){
    const b=document.createElement("button");b.textContent=label;b.setAttribute("aria-pressed","false");
    b.onclick=()=>{if(tags.has(label))tags.delete(label);else tags.add(label);b.classList.toggle("active",tags.has(label));b.setAttribute("aria-pressed",tags.has(label))};
    $("tags").append(b);
  }
}
function resetQuestion(){tags.clear();drawTags();$("note").value="";revealed=false;showBoard()}
function pair(a,b){return '<div class="pair"><span>'+safe(a)+'</span><strong>'+safe(b)+'</strong></div>'}
function noteText(r){return '<p class="recordNote">'+safe([r.tags,r.note].filter(Boolean).join(" · ")||"未填写判断理由")+'</p>'}
function answer(choice){
  if(revealed||answers.length>=round.total||$("modal").open||$("training").hidden)return;
  const i=position(), bar=data[i];
  const r={kind,name,interval,choice,...E.score(choice,bar),tags:[...tags].join("、"),note:$("note").value.trim(),view:E.visible(data,i,count,true),review:""};
  answers.push(r);revealed=true;records.unshift(r);records.length=Math.min(500,records.length);persist();
  const last=answers.length===round.total;
  const diff=bar.c-bar.o;
  const title={hit:"判断命中",miss:"未命中",skip:"已观望",flat:"平盘，不计分"}[r.result];
  $("answer").innerHTML='<div class="overline"><i>'+icon("target")+'</i>第 '+answers.length+' 题结果</div><h2 class="'+tone[r.result]+'">'+title+'</h2>'+
    '<div class="callout">'+pair("我的判断",labels[r.choice])+pair("实际收线",actual[r.actual]+"  "+(diff>0?"+":"")+format(diff))+pair("开盘 / 收盘",format(bar.o)+" / "+format(bar.c))+'</div>'+
    '<label>判断理由</label>'+noteText(r)+'<label for="after">复盘笔记 <small>自动保存</small></label><textarea id="after" rows="2" maxlength="400" placeholder="哪处细节印证或推翻了你的判断？"></textarea>'+
    '<div class="push"><button class="primary" id="next">'+(last?"查看本轮总结":"下一题")+'</button></div>';
  $("after").oninput=()=>{r.review=$("after").value;persist()};
  $("next").onclick=advance;
  showBoard();$("next").focus({preventScroll:true});
  if(window.innerWidth<=800&&$("chart").getBoundingClientRect().top<0)$("chart").scrollIntoView({block:"start"});
}
document.querySelectorAll("[data-guess]").forEach(b=>b.onclick=()=>answer(b.dataset.guess));
function advance(){
  if(!revealed)return;
  if(answers.length===round.total){endRound();return}
  resetQuestion();
  if(window.innerWidth<=800)$("training").scrollIntoView();
}
document.addEventListener("keydown",ev=>{
  if(ev.repeat||ev.altKey||ev.ctrlKey||ev.metaKey||$("modal").open||$("training").hidden||ev.target.matches("input,textarea,select"))return;
  if(["1","2","3"].includes(ev.key)&&!revealed){ev.preventDefault();answer(["up","down","skip"][Number(ev.key)-1])}
  else if(ev.key==="Enter"&&revealed&&(!ev.target.matches("button")||ev.target.id==="next")){ev.preventDefault();advance()}
});
const modal=$("modal");
function openModal(title,html,wide=false){
  drawDetail=null;
  $("modalTitle").textContent=title;$("content").innerHTML=html;
  modal.classList.toggle("wide",wide);
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;$("close").focus();
}
$("close").onclick=()=>modal.close();
modal.onclose=()=>{drawDetail=null};
modal.onclick=ev=>{if(ev.target===modal&&ev.clientX<modal.getBoundingClientRect().left)modal.close()};
function page(review){
  $("training").hidden=review;$("records").hidden=!review;
  $("review").classList.toggle("active",review);$("play").classList.toggle("active",!review);
  if(review){filterKind=kind;$("filter").value="";renderHistory()}else showBoard();
  window.scrollTo(0,0);
}
$("play").onclick=()=>page(false);$("review").onclick=()=>page(true);
function endRound(){
  const s=E.summary(answers);
  const grouped=new Map();
  for(const a of answers)if(a.tags)for(const t of a.tags.split("、")){
    if(!grouped.has(t))grouped.set(t,[]);
    grouped.get(t).push(a);
  }
  openModal("本轮完成",'<p>'+safe(name)+' · 共 '+s.total+' 题，'+s.scored+' 次有效判断。</p><div id="endStats" class="stats panel"></div>'+
    (grouped.size?'<h3>按判断理由统计</h3>'+[...grouped].map(([t,rows])=>{const a=E.summary(rows);return pair(t,a.hit+" / "+a.scored+" 有效判断 · "+a.rate)}).join("")+'<p>一道题可有多个理由，分别计入对应标签。</p>':"")+
    '<p>方向命中率只衡量收线判断，无法说明交易盈亏。</p><button id="again" class="primary">开始新一轮</button><button id="mistakes" class="secondary">复盘本轮未命中</button>');
  stats("endStats",answers);
  $("again").onclick=()=>setup(false);
  $("mistakes").disabled=s.miss===0;
  $("mistakes").onclick=()=>missReview(0);
}
function missReview(index){
  const mistakes=answers.filter(a=>a.result==="miss");
  detail(mistakes[index],index+1+" / "+mistakes.length+" · 本轮未命中");
  const btn=document.createElement("button");btn.className="primary";btn.textContent=index+1===mistakes.length?"返回总结":"下一道未命中";
  btn.onclick=()=>index+1===mistakes.length?endRound():missReview(index+1);
  $("content").append(btn);
}
// File parsing is staged: cancel or a bad CSV leaves the current round intact.
function setup(importing){
  const fileFields='<p>选择同一品种、同一周期的已收盘 K 线。至少 33 行，支持 UTF-8 编码，最多 10 万行、12 MB。</p><a href="example.csv" download>下载模拟 CSV 示例</a><label for="file">选择行情文件</label><input id="file" type="file" accept=".csv,.tsv,.txt,text/csv"><div id="fileStatus" aria-live="polite"></div><label for="symbol">品种和周期（可选）</label><input id="symbol" placeholder="例如 MNQ · 15 秒" maxlength="36">';
  const options='<label for="dataset">数据来源</label><select id="dataset">'+(kind==="local"?'<option value="local">当前文件 · '+safe(name)+'</option>':"")+'<option value="demo">新的模拟行情 · 1 小时</option></select>';
  openModal(importing?"导入 CSV 行情":"新一轮练习",(importing?fileFields:options)+
    '<label for="size">本轮题数</label><select id="size"><option>10</option><option selected>20</option><option>50</option></select>'+
    '<label for="order">起点</label><select id="order"><option value="first">从第 33 根开始</option><option value="random">随机起点，按时间顺序练习</option></select>'+
    '<p id="planHint"></p><p>开始后会结束当前轮次，已作答的记录保留在复盘页。未提交的理由会清空。</p><button class="primary" id="start">开始盲测</button>');
  let parsed=null;
  const start=$("start"),hint=$("planHint");
  function update(){
    const len=importing?(parsed?.length||0):$("dataset").value==="local"?data.length:160;
    start.disabled=!len;
    hint.textContent=len?"前 32 根用作背景。本轮可练 "+Math.min(+$("size").value,len-32)+" 题。":"表头需要 time、open、high、low、close，也支持中文列名。文件仅在本机读取。";
  }
  if(importing){
    const file=$("file"),status=$("fileStatus");
    file.onchange=async()=>{
      const f=file.files[0];parsed=null;status.textContent="";update();
      if(!f)return;
      try{
        if(f.size>12*1024*1024)throw Error("文件大于 12 MB，请先分段。");
        const text=await f.text();
        if(f!==file.files[0])return;
        parsed=E.parseCSV(text);
        status.className="green";status.textContent="已读取 "+parsed.length+" 根 K 线，按时间升序排列。";
      }catch(e){status.className="error";status.textContent=e.message}
      update();
    };
  }else $("dataset").onchange=update;
  $("size").onchange=update;update();
  start.onclick=()=>{
    if(importing){
      if(!parsed)return;
      kind="local";data=parsed;name=$("symbol").value.trim()||"导入行情";interval="";
    }else if($("dataset").value==="demo"){
      kind="demo";name="模拟行情";interval="1 小时";data=E.demo(Math.floor(Math.random()*4294967296));
    }
    round=E.plan(data,+$("size").value,$("order").value==="random");
    answers=[];modal.close();resetQuestion();page(false);toast("新一轮已开始，共 "+round.total+" 题");
  };
}
$("import").onclick=()=>setup(true);$("restart").onclick=()=>setup(false);
$("help").onclick=()=>openModal("盲测怎么练？",'<h3>先读图，再判断</h3><p>最右侧的虚线隔开下一根 K 线。可先选理由或写笔记，再选看涨、看跌或观望。点选就会揭晓。键盘可用 1、2、3，回车进入下一题。</p><h3>计分方式</h3><p>用下一根自己的收盘价与开盘价比较。收高为阳，收低为阴。命中率 = 命中 ÷（命中 + 未命中）。观望始终单列，做方向判断时遇到平盘也单列。</p><h3>行情和时间</h3><p>模拟行情由程序生成，仅供熟悉操作。导入时请剔除尚未收盘的 K 线。时间统一显示为 UTC，无时区的时间按原样显示。按文件中相邻两行练习，不填补缺失数据。</p><h3>记录与隐私</h3><p>本工具不上传行情。当前轮次只在页面打开时有效，刷新后恢复模拟练习。最近 500 次作答及对应的图表片段、笔记保存在此浏览器，可导出或清除。模拟练习与导入行情分开统计。</p><button class="primary" id="got">知道了</button>');
$("content").addEventListener("click",e=>{if(e.target.id==="got")modal.close()});
// Review filters intentionally leave the source-level totals unchanged.
function filtered(){
  const mode=$("filter").value;
  return records.filter(r=>r.kind===filterKind&&(!mode||mode===r.result));
}
function renderHistory(){
  const rows=filtered(),source=records.filter(r=>r.kind===filterKind);
  for(const b of $("types").children)b.classList.toggle("active",b.dataset.kind===filterKind);
  stats("historyStats",source);
  $("historyStats").setAttribute("aria-label","当前来源全部记录的统计");
  $("export").disabled=!rows.length;$("clear").disabled=!records.length;
  if(!rows.length){$("log").innerHTML='<div class="empty"><h2>暂无匹配记录</h2><p>换一个筛选条件，或先完成一道练习。</p></div>';return}
  $("log").innerHTML='<div class="row labels"><span>答案时间</span><span>来源</span><span>判断</span><span>实际</span><span>结果</span><span>判断理由</span></div>';
  for(const r of rows){
    const b=document.createElement("button");b.className="row";
    b.innerHTML='<span>'+safe(stamp(r.view.at(-1).t))+'</span><span>'+safe(r.name)+'</span><span>'+labels[r.choice]+'</span><span>'+actual[r.actual]+'</span><span class="'+tone[r.result]+'">'+labels[r.result]+'</span><span class="muted">'+safe(r.tags||r.note||"—")+'</span>';
    b.onclick=()=>detail(r,"单题复盘");$("log").append(b);
  }
}
function detail(r,title){
  const bar=r.view.at(-1);
  openModal(title,'<p>'+safe(r.name)+' · '+safe(stamp(bar.t,true))+'</p><div id="detailsOHLC" class="ohlc"></div><div id="detailChart" class="chart"></div>'+
    pair("原判断 / 实际",labels[r.choice]+" / "+actual[r.actual]+" · "+labels[r.result])+'<h3>判断理由</h3>'+noteText(r)+
    '<label for="memo">复盘笔记 <small>自动保存</small></label><textarea id="memo" rows="3" maxlength="400"></textarea>',true);
  $("memo").value=r.review;$("memo").oninput=()=>{r.review=$("memo").value;persist()};
  drawDetail=()=>chart($("detailChart"),r.view,true,b=>priceRow($("detailsOHLC"),b));drawDetail();
}
$("types").onclick=e=>{if(e.target.dataset.kind){filterKind=e.target.dataset.kind;renderHistory()}};
$("filter").onchange=renderHistory;
$("clear").onclick=()=>{
  openModal("清除全部记录？",'<p>将删除此浏览器内全部 '+records.length+' 条模拟及导入记录，并结束当前轮次。此操作无法撤销。建议先导出所需记录。</p><button id="no" class="primary">取消</button><button id="yes" class="secondary red">确认清除全部记录</button>');
  $("no").onclick=()=>modal.close();
  $("yes").onclick=()=>{
    try{localStorage.removeItem(key)}catch{toast("浏览器阻止了清除操作");modal.close();return}
    records=[];answers=[];kind="demo";name="模拟行情";interval="1 小时";data=E.demo();round=E.plan(data,20);
    modal.close();resetQuestion();renderHistory();toast("全部记录已清除");
  };
};
$("export").onclick=()=>{
  const rows=[["来源","品种","周期","答案时间 UTC","开盘","最高","最低","收盘","判断","实际","结果","标签","判断理由","复盘笔记"]];
  for(const r of filtered()){
    const b=r.view.at(-1);
    rows.push([r.kind==="demo"?"模拟":"导入",r.name,r.interval,stamp(b.t,true),b.o,b.h,b.l,b.c,labels[r.choice],actual[r.actual],labels[r.result],r.tags,r.note,r.review]);
  }
  const csv=rows.map(row=>row.map(E.escapeCSV).join(",")).join("\r\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
  a.download="NextBar-"+filterKind+"-"+new Date().toISOString().slice(0,10)+".csv";a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
storageMessage();drawTags();showBoard();
new ResizeObserver(draw).observe($("chart"));
window.addEventListener("resize",()=>{if(modal.open)drawDetail?.()});
