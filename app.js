'use strict';
/* =========================================================
   블루시티 업무앱 — 모든 렌더링은 DOM 생성 + textContent 사용
   ========================================================= */
var D = JSON.parse(document.getElementById('bcdata').textContent);
var OFF = D.office;
var WD = ['일','월','화','수','목','금','토'];
var KINDS = ['잔금','중도금','계약','집안내','확인','기타'];

/* ---------- 날짜 ---------- */
function pad(n){ return (n<10?'0':'')+n; }
function isoOf(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function TODAY(){ return isoOf(new Date()); }
function addDays(s,n){ var d=new Date(s+'T00:00:00'); d.setDate(d.getDate()+n); return isoOf(d); }
function wdOf(s){ return WD[new Date(s+'T00:00:00').getDay()]; }
function mdOf(s){ var p=String(s).split('-'); return p.length===3 ? (parseInt(p[1],10)+'/'+parseInt(p[2],10)) : s; }
function ymdOf(s){ var p=String(s).split('-'); return p.length===3 ? (p[0]+'.'+p[1]+'.'+p[2]) : s; }
function dayLabel(s){ return mdOf(s)+'('+wdOf(s)+')'; }
function fullDay(s){ var p=String(s).split('-'); return p.length===3 ? (p[1].replace(/^0/,'')+'월 '+p[2].replace(/^0/,'')+'일') : s; }
function dday(s){ if(!s) return 0; var a=new Date(TODAY()+'T00:00:00'), b=new Date(s+'T00:00:00'); return Math.round((b-a)/86400000); }
function ddayText(n){ return n===0 ? 'D-DAY' : (n>0 ? 'D-'+n : 'D+'+(-n)); }
function mondayOf(s){ var d=new Date(s+'T00:00:00'); d.setDate(d.getDate()-((d.getDay()+6)%7)); return isoOf(d); }
function comma(n){ var s=String(Math.round(Number(n)||0)); return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function manwon(n){
  if(n===null||n===undefined||n===''||!isFinite(n)) return '';
  n=Number(n);
  var eok=Math.floor(n/100000000), man=Math.round((n%100000000)/10000);
  if(eok && man) return eok+'억 '+comma(man)+'만원';
  if(eok) return eok+'억원';
  return comma(man)+'만원';
}

/* ---------- 저장소 ---------- */
var S = {
  get:function(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
  set:function(k,v){ try{ localStorage.setItem(k,v); return true; }catch(e){ toast('저장 공간이 부족해 저장하지 못했어요'); return false; } },
  del:function(k){ try{ localStorage.removeItem(k); }catch(e){} },
  list:function(prefix){
    var out=[];
    try{
      for(var i=0;i<localStorage.length;i++){
        var k=localStorage.key(i);
        if(k && k.indexOf(prefix)===0) out.push([k, localStorage.getItem(k)]);
      }
    }catch(e){}
    return out;
  },
  objs:function(prefix){
    return S.list(prefix).map(function(pair){
      try{
        var o=JSON.parse(pair[1]);
        if(o && typeof o==='object'){ if(!o.id) o.id=pair[0].slice(prefix.length); return o; }
      }catch(e){}
      return null;
    }).filter(Boolean);
  }
};
function uid(){ return String(Date.now().toString(36))+Math.random().toString(36).slice(2,6); }

/* ---------- DOM ---------- */
function h(tag, props){
  var el=document.createElement(tag), k, v, i;
  if(props){
    if(props.type) el.type=props.type;
    for(k in props){
      if(!Object.prototype.hasOwnProperty.call(props,k)) continue;
      v=props[k];
      if(v===null||v===undefined||v===false) continue;
      if(k==='class') el.className=v;
      else if(k==='text') el.textContent=v;
      else if(k==='type') continue;
      else if(k.slice(0,2)==='on' && typeof v==='function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if(k==='style') el.setAttribute('style', v);
      else if(k==='href'||k==='src') el.setAttribute(k, v);
      else if(k in el){ try{ el[k]=v; }catch(e){ el.setAttribute(k, v); } }
      else el.setAttribute(k, v);
    }
  }
  for(i=2;i<arguments.length;i++){
    (function add(x){
      if(x===null||x===undefined||x===false) return;
      if(Array.isArray(x)){ x.forEach(add); return; }
      if(x instanceof Node) el.appendChild(x);
      else el.appendChild(document.createTextNode(String(x)));
    })(arguments[i]);
  }
  return el;
}
function clear(el){ while(el && el.firstChild) el.removeChild(el.firstChild); return el; }
function $(sel, root){ return (root||document).querySelector(sel); }
function $$(sel, root){ return Array.prototype.slice.call((root||document).querySelectorAll(sel)); }
function put(el, kids){ clear(el); (Array.isArray(kids)?kids:[kids]).forEach(function(k){ if(k) el.appendChild(k); }); return el; }

var toastTimer=null;
function toast(msg){
  var t=$('#toast'); if(!t) return;
  t.textContent=msg; t.classList.add('on');
  if(toastTimer) clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){ t.classList.remove('on'); }, 2200);
}
function toggleForm(id){ var f=document.getElementById(id); if(f) f.hidden=!f.hidden; }

/* ---------- 일정 모델 ---------- */
function baseEvents(){
  return D.schedule.map(function(s,i){
    return { key:'b'+i, date:s[0], time:s[1]||'', text:s[2], kind:s[3]||'기타', tel:'', custom:false };
  });
}
function customEvents(){
  return S.objs('sched_').map(function(o){
    return { key:'c'+o.id, id:o.id, date:o.date||'', time:o.time||'', text:o.text||'', kind:o.kind||'기타', tel:o.tel||'', custom:true };
  });
}
function allEvents(){ return baseEvents().concat(customEvents()); }
function byTime(a,b){ return (a.time||'99:99').localeCompare(b.time||'99:99'); }
function eventsOn(date){ return allEvents().filter(function(e){ return e.date===date; }).sort(byTime); }
function upcomingEvents(n){
  var t=TODAY();
  return allEvents().filter(function(e){ return e.date>=t; })
    .sort(function(a,b){ return (a.date+a.time).localeCompare(b.date+b.time); })
    .slice(0,n||9999);
}
function routinesOn(date){
  var w=new Date(date+'T00:00:00').getDay(), out=[];
  if(w>=1&&w<=6) out.push({ key:'r-blog', date:date, time:'09:00', text:'블로그 초안 → 검수 승인 → 발행', kind:'확인' });
  out.push({ key:'r-zb', date:date, time:'09:00', text:'직방 매물 유지 · 임대차 만료 알림 점검', kind:'확인' });
  if(w>=1&&w<=5) out.push({ key:'r-counsel', date:date, time:'14:00', text:'매물 접수 · 고객 상담 · 노출 확인', kind:'확인' });
  out.push({ key:'r-irts', date:date, time:'22:30', text:'전자계약 추출 15건 · 장부 반영', kind:'확인' });
  return out;
}
function customTasksOn(date){
  return S.objs('task_').filter(function(t){ return t.date===date; })
    .map(function(t){ return { key:'t'+t.id, id:t.id, date:t.date, time:t.time||'', text:t.text||'', kind:'할일', custom:true }; })
    .sort(byTime);
}
function tasksOn(date){
  return eventsOn(date).concat(customTasksOn(date)).concat(routinesOn(date));
}
function isDone(key){ return S.get('chk_'+key)==='1'; }
function setDone(key, on){ if(on) S.set('chk_'+key,'1'); else S.del('chk_'+key); }

/* ---------- 공통 UI 조각 ---------- */
function tag(kind){ return h('span',{class:'tag t-'+(kind||'기타'), text:kind||'기타'}); }
function money(n){ return n ? manwon(n) : ''; }

function telLink(num, label){
  var n=String(num||'').replace(/[^0-9+]/g,'');
  if(!n) return null;
  return h('a',{class:'tel', href:'tel:'+n, text:label||num});
}
function phonesFrom(text){
  var m=String(text||'').match(/01\d[\s-]?\d{3,4}[\s-]?\d{4}|044[\s-]?\d{3}[\s-]?\d{4}/g);
  return m ? m : [];
}

/* 안내문자 문구 만들기 */
function msgFor(ev){
  var when=ymdOf(ev.date)+'('+wdOf(ev.date)+')'+(ev.time?' '+ev.time:'');
  var who=OFF.name;
  var head='안녕하세요, '+who+'입니다.';
  var body='';
  if(ev.kind==='잔금'){
    body=' '+when+' 잔금 일정을 안내드립니다.\n· 건: '+ev.text+'\n· 준비물: 신분증, 도장, 계약서, 잔금\n';
  }else if(ev.kind==='중도금'){
    body=' '+when+' 중도금 납부 일정을 안내드립니다.\n· 건: '+ev.text+'\n· 입금 계좌와 금액을 다시 한 번 확인 부탁드립니다.\n';
  }else if(ev.kind==='계약'){
    body=' '+when+' 계약 일정을 안내드립니다.\n· 건: '+ev.text+'\n· 준비물: 신분증, 도장, 가계약금\n';
  }else if(ev.kind==='집안내'){
    body=' '+when+' 집안내 일정을 안내드립니다.\n· 건: '+ev.text+'\n· 시간이 어려우시면 미리 알려 주세요.\n';
  }else{
    body=' '+when+' '+ev.text+' 일정을 안내드립니다.\n';
  }
  return head+'\n'+body+'문의는 '+OFF.tel+' / '+OFF.mobile+' 로 연락 주세요.\n감사합니다.';
}
function copyText(txt){
  try{
    var ta=document.createElement('textarea');
    ta.value=txt; ta.setAttribute('readonly','');
    ta.style.position='fixed'; ta.style.top='0'; ta.style.opacity='0';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    var ok=false;
    try{ ok=document.execCommand('copy'); }catch(e){ ok=false; }
    document.body.removeChild(ta);
    toast(ok?'문구를 복사했어요 — 문자 앱에 붙여넣기 하세요':'복사가 안 돼요. 문구를 길게 눌러 [전체 선택] → [복사] 해 주세요');
  }catch(e){
    toast('복사가 안 돼요. 문구를 길게 눌러 복사해 주세요');
  }
}

/* 일정 한 건 — 문자 패널 포함 */
function eventRow(ev, opts){
  opts=opts||{};
  var done=isDone(ev.key);
  var body=h('div',{class:'chk-body'},
    h('div',{class:'chk-t'},
      ev.time?h('span',{class:'chk-time', text:ev.time}):null,
      ev.text
    ),
    h('div',{style:'display:flex;gap:5px;align-items:center;margin-top:3px;flex-wrap:wrap'},
      tag(ev.kind),
      ev.custom?h('span',{class:'badge', text:'변동'}):null,
      ev.date?h('span',{class:'sub', text:ddayText(dday(ev.date))}):null
    ),
    opts.noMsg?null:h('div',{class:'btnrow', style:'margin-top:6px'},
      h('button',{class:'btn sm gh', onclick:function(){ openMsg(ev); }, text:'💬 안내문자'}),
      S.get('tel_'+ev.key)?telLink(S.get('tel_'+ev.key),'📞 '+S.get('tel_'+ev.key)):null
    )
  );
  var row=h('div',{class:'chk-row'+(done?' done':'')},
    h('button',{class:'chk'+(done?' on':''), onclick:function(){ setDone(ev.key, !isDone(ev.key)); renderAll(); }, text:'✓'}),
    body
  );
  return row;
}

/* 안내문자 패널 — 연락처 저장, 복사, 전화, 피클 요청 */
function openMsg(ev){
  var wrap=$('#msg-panel');
  if(!wrap) return;
  clear(wrap);
  var telKey='tel_'+ev.key;
  var saved=S.get(telKey)||ev.tel||'';
  var msg=msgFor(ev);
  var ta=h('textarea',{id:'msg-body', rows:'7', spellcheck:'false'});
  ta.setAttribute('style','user-select:text;-webkit-user-select:text;');
  ta.value=msg;
  var telInput=h('input',{type:'tel', inputmode:'tel', placeholder:'010-0000-0000', value:saved,
    oninput:function(e){ S.set(telKey, e.target.value); updateTel(); }});
  var telBox=h('div',{class:'btnrow', style:'margin-top:6px'});
  function updateTel(){
    clear(telBox);
    var v=telInput.value.trim();
    if(v){
      telBox.appendChild(telLink(v, '📞 '+v+' 전화'));
    }
  }
  updateTel();
  put(wrap, [
    h('div',{class:'sec'},
      h('div',{class:'sec-t', text:'💬 안내문자 — '+mdOf(ev.date)+' '+(ev.time||'')}),
      h('button',{class:'btn sm gh', text:'닫기', onclick:function(){ clear(wrap); wrap.hidden=true; }})
    ),
    h('div',{class:'sub', text:ev.text}),
    h('div',{class:'field', style:'margin-top:8px'},
      h('label',{text:'손님 연락처 (입력하면 저장됩니다)'}), telInput),
    telBox,
    h('div',{class:'field', style:'margin-top:8px'},
      h('label',{text:'보낼 문구 (고쳐서 보내도 됩니다)'}), ta),
    h('div',{class:'btnrow', style:'margin-top:8px'},
      h('button',{class:'btn pri sm', text:'📋 문구 전체 선택', onclick:function(){ ta.focus(); ta.select(); toast('문구를 선택했어요 — 길게 눌러 [복사]를 누르세요'); }}),
      h('button',{class:'btn sm', text:'복사 시도', onclick:function(){ copyText(ta.value); }}),
      h('a',{class:'btn sm gh', href:'prompt:'+ev.date+' '+ev.text+' 일정 안내문자 초안을 다듬어 손님께 보낼 수 있게 해 주세요. 블루시티 업무앱 요청입니다.', text:'💬 피클에게 맡기기'})
    ),
    h('div',{class:'hint', text:'① 문구 전체 선택 → 문구를 길게 눌러 [복사] ② 문자 앱에 붙여넣기 ③ 연락처를 넣으면 바로 전화도 걸 수 있습니다. 복사가 안 되면 피클에게 문자 초안을 맡겨도 됩니다.'})
  ]);
  wrap.hidden=false;
  wrap.scrollIntoView({behavior:'smooth', block:'center'});
}

/* ---------- 탭 이동 ---------- */
var TABS=['home','sched','members','contracts','ledger','work'];
function go(name, skipSave){
  if(TABS.indexOf(name)<0) name='home';
  $$('.tab').forEach(function(el){ el.classList.toggle('on', el.id==='tab-'+name); });
  $$('.nav button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-t')===name); });
  $$('.rail button[data-t]').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-t')===name); });
  if(!skipSave){ try{ sessionStorage.setItem('bc_tab', name); }catch(e){} }
  if(name==='sched') renderSched();
  if(name==='members') renderMembers();
  if(name==='contracts') renderContracts();
  if(name==='ledger') renderLedger();
  if(name==='work') renderWork();
  window.scrollTo({top:0, behavior:'auto'});
}

/* ---------- 히어로 (오늘·임박) ---------- */
function renderHero(){
  var el=$('#hero'); if(!el) return;
  var t=TODAY(), end=addDays(t,7);
  var rows=allEvents().filter(function(e){ return e.date>=t && e.date<=end; })
                     .sort(function(a,b){ return (a.date+a.time).localeCompare(b.date+b.time); });
  var todayRows=rows.filter(function(e){ return e.date===t; });
  var weekRows=rows.filter(function(e){ return e.date>t; });
  var minD=todayRows.length?0:rows.length?dday(rows[0].date):null;

  var head=h('div',{class:'hero-top'},
    h('div',null,
      h('div',{class:'hero-k', text:'오늘 일정 알림'}),
      h('div',{class:'hero-d', text:fullDay(t)+' ('+wdOf(t)+')'})
    ),
    h('div',{class:'hero-n'},
      h('div',null, h('b',{text:String(todayRows.length)}), '건 오늘'),
      h('div',null, h('b',{text:String(weekRows.length)}), '건 이번 주')
    )
  );

  var list=h('div',{class:'hero-list'});
  if(todayRows.length){
    todayRows.forEach(function(e){
      list.appendChild(heroRow(e, true));
    });
  }else{
    list.appendChild(h('div',{class:'hero-empty', text:'오늘은 잡혀 있는 잔금·계약 일정이 없습니다.'}));
    var next=weekRows[0];
    if(next) list.appendChild(heroRow(next, false));
  }
  var extra=weekRows.slice(todayRows.length?0:1, todayRows.length?5:5);
  extra.forEach(function(e){ list.appendChild(heroRow(e, false)); });

  var acts=h('div',{class:'h-acts'},
    h('a',{class:'h-a', href:'prompt:블루시티 업무앱에 표시된 오늘·이번 주 일정을 30분 전에 알려 주세요.', text:'🔔 일정 30분 전 알림 설정'}),
    h('a',{class:'h-a ghost', href:'prompt:블루시티 업무앱의 일정을 오늘 기준으로 최신화해 주세요.', text:'🔄 일정 최신화'})
  );
  put(el, [head, list, acts]);
}
function heroRow(e, isToday){
  var n=dday(e.date);
  return h('div',{class:'h-row'},
    h('div',{class:'h-time', text:e.time||'종일'}),
    h('div',null,
      h('div',{class:'h-txt', text:e.text}),
      h('div',{class:'h-meta'},
        h('span',{class:'h-kind', text:e.kind}),
        h('span',{class:'h-dd'+(n===0?' d0':''), text:isToday?'오늘':ddayText(n)}),
        h('a',{class:'h-alarm', href:'prompt:'+e.date+'('+wdOf(e.date)+') '+e.text+' 일정을 30분 전에 알려 주세요. 블루시티 업무앱 요청입니다.', text:'🔔 30분 전 알림'})
      )
    )
  );
}

/* ---------- 오늘 할 일 ---------- */
function renderToday(){
  var el=$('#today-list'); if(!el) return;
  var t=TODAY();
  var items=tasksOn(t);
  var done=items.filter(function(i){ return isDone(i.key); }).length;
  $('#today-prog').textContent=done+'/'+items.length+' 완료';
  clear(el);
  if(!items.length){ el.appendChild(h('div',{class:'sub', text:'오늘 등록된 할 일이 없습니다.'})); return; }
  items.forEach(function(it){ el.appendChild(eventRow(it, {noMsg: it.kind==='확인' && it.key.indexOf('r-')===0})); });
}

/* ---------- 한방 ---------- */
function renderHanbang(){
  var el=$('#hanbang'); if(!el) return;
  clear(el);
  var list=D.hanbang.slice().sort(function(a,b){ return a[6].localeCompare(b[6]); });
  if(!list.length){ el.appendChild(h('div',{class:'sub', text:'진행중 계약이 없습니다.'})); return; }
  list.forEach(function(x){
    var n=dday(x[6]);
    el.appendChild(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:shortDanji(x[3])+' '+shortUnit(x[4])}),
        h('div',{class:'sub', text:x[6]+' · '+ddayText(n), style:'color:'+(n<=7?'var(--green)':'var(--sub)')})
      ),
      h('div',{class:'sub', style:'margin-top:2px'}, tag(x[1]), ' ', x[7]==='공동중개'?'공동':'단독', ' · 계약 '+x[5]),
      h('div',{class:'memo', text:'한방 '+x[0]+' · '+x[2]}),
      h('div',{class:'btnrow', style:'margin-top:6px'},
        h('button',{class:'btn sm gh', text:'💬 잔금 안내문자', onclick:function(){
          openMsg({ key:'hb:'+x[0], date:x[6], time:'', text:shortDanji(x[3])+' '+shortUnit(x[4])+' '+x[1]+' 잔금', kind:'잔금', tel:'' });
        }})
      )
    ));
  });
}
function shortDanji(d){ return String(d||'').replace('마을','').replace('단지',''); }
function shortUnit(u){ return String(u||'').replace('동 ','-').replace('호',''); }

/* ---------- 만료 알림 ---------- */
function leaseEndOf(serno){
  var l=D.leases.filter(function(x){ return x[0]===serno; })[0];
  return l?l[1]:'';
}
function expiryState(end){
  var t=new Date(TODAY()+'T00:00:00'), e=new Date(end+'T00:00:00');
  var s=new Date(end+'T00:00:00'); s.setMonth(s.getMonth()-3);
  if(e<t) return {on:false, past:true, label:'기간 지남 · 갱신 확인'};
  if(t>=s) return {on:true, label:ddayText(dday(end))+' 알림중'};
  return {on:false, label:'알림 시작 '+ymdOf(isoOf(s))};
}
function leaseRows(){
  return D.leases.map(function(l){
    var c=D.contracts.filter(function(x){ return x[0]===l[0]; })[0];
    var hb=D.hanbang.filter(function(x){ return x[0]===l[0]; })[0];
    var name=hb ? shortDanji(hb[3])+' '+shortUnit(hb[4])
                : (c ? shortDanji(c[5]||c[4])+' '+shortUnit(c[6]) : l[0]);
    return { serno:l[0], end:l[1], basis:l[2], name:name, c:c, hb:hb };
  }).sort(function(a,b){ return a.end.localeCompare(b.end); });
}
function renderExpiry(){
  var el=$('#expiry'); if(!el) return;
  clear(el);
  var rows=leaseRows(), t=TODAY();
  var active=rows.filter(function(r){ return r.end>=t && expiryState(r.end).on; });
  var past=rows.filter(function(r){ return r.end<t; });
  if(active.length){
    active.forEach(function(r){ el.appendChild(leaseRow(r,true)); });
  }else{
    var next=rows.filter(function(r){ return r.end>=t; })[0];
    el.appendChild(h('div',{class:'sub', text: next ? ('지금 알림 대상 0건 · 다음 만료 '+ymdOf(next.end)+' ('+next.name+')') : '만료일이 확인된 임대차가 없습니다.'}));
  }
  if(past.length){
    el.appendChild(h('div',{class:'hint', text:'기간 지난 계약 '+past.length+'건 — 갱신 확인이 필요합니다.'}));
  }
  el.appendChild(h('div',{class:'hint', text:'임대차 '+rows.length+'건 · 만료일 확인 완료. 3개월 전부터 매일 09:00 자동 확인.'}));
}
function leaseRow(r, alert){
  var st=expiryState(r.end);
  return h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:r.name}),
      h('div',{class:'sub', text:'만료 '+ymdOf(r.end)})
    ),
    h('div',{class:'sub', style:'margin-top:3px'},
      alert?h('span',{class:'tag t-alert', text:'🔔 갱신 상담'}):null,
      ' ', st.label, ' · ', r.serno
    )
  );
}

/* ---------- 지표 ---------- */
function renderKpis(){
  var el=$('#kpis'); if(!el) return;
  var mem=D.members.length;
  var phones=D.members.filter(function(m){ return m.phones && m.phones.length; }).length;
  var written=D.contracts.filter(function(c){ return c[2].indexOf('작성중')<0; }).length;
  var k=[
    {v:comma(mem), l:'가온9단지 세대 (공식 1,080)', c:''},
    {v:comma(written), l:'전자계약 (작성중 14 제외)', c:'blue'},
    {v:comma(phones), l:'전화번호 보유', c:'green'},
    {v:String(D.ads.zigbang.on), l:'직방 광고 중 ('+D.ads.zigbang.checked+')', c:''}
  ];
  clear(el);
  k.forEach(function(x){
    el.appendChild(h('div',{class:'kpi'},
      h('div',{class:'kpi-v'+(x.c?' '+x.c:''), text:x.v}),
      h('div',{class:'kpi-l', text:x.l})
    ));
  });
  $('#stat-note').textContent='자료 '+ymdOf(D.built)+' 기준';
}

/* ---------- 채널 ---------- */
function renderChannels(){
  var el=$('#channels'); if(!el) return;
  clear(el);
  [
    ['✍️ 네이버 블로그','https://blog.naver.com/happy-city'],
    ['💬 카카오채널','https://pf.kakao.com/_TgwvX'],
    ['▶️ 유튜브','https://www.youtube.com/@bluecity0247'],
    ['🏠 직방 CEO','https://ceo.zigbang.com/dashboard'],
    ['📍 스마트플레이스','https://new.smartplace.naver.com/bizes/place/9104399'],
    ['📊 호갱노노','https://hogangnono.com']
  ].forEach(function(c){
    el.appendChild(h('a',{class:'btn sm', href:c[1], text:c[0]}));
  });
  $('#slogan').textContent=OFF.slogan;
}

/* ---------- 자동 실행 ---------- */
function renderRoutine(){
  var el=$('#routine'); if(!el) return;
  clear(el);
  [
    ['09:00 (월~토)','블로그 초안 → 검수 승인 → 발행'],
    ['09:00 (매일)','직방 매물 유지 · 최종 확인일 갱신'],
    ['09:00 (매일)','임대차 만료 3개월 전 알림'],
    ['22:30 (매일)','전자계약 추출 15건 · 장부 반영']
  ].forEach(function(r){
    el.appendChild(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', style:'font-size:12.5px', text:r[1]}),
        h('div',{class:'badge', text:r[0]})
      )
    ));
  });
}

/* ---------- 현장 메모 ---------- */
function renderNotes(){
  var el=$('#note-list'); if(!el) return;
  var notes=S.objs('note_').sort(function(a,b){ return String(b.at||'').localeCompare(String(a.at||'')); });
  $('#note-cnt').textContent=notes.length+'건';
  clear(el);
  if(!notes.length){
    el.appendChild(h('div',{class:'sub', text:'아직 남긴 메모가 없습니다. 현장에서 본 것을 적어 두면 직원도 함께 봅니다.'}));
    return;
  }
  notes.forEach(function(n){
    var done=isDone('n:'+n.id);
    var del=h('button',{class:'btn sm danger', text:'삭제'});
    del.addEventListener('click', function(){
      if(del.getAttribute('data-arm')==='1'){ S.del('note_'+n.id); S.del('chk_n:'+n.id); renderNotes(); toast('메모를 삭제했어요'); }
      else { del.setAttribute('data-arm','1'); del.textContent='한 번 더 누르면 삭제'; setTimeout(function(){ if(del){ del.setAttribute('data-arm','0'); del.textContent='삭제'; } }, 3000); }
    });
    el.appendChild(h('div',{class:'chk-row'+(done?' done':'')},
      h('button',{class:'chk'+(done?' on':''), text:'✓', onclick:function(){ setDone('n:'+n.id, !isDone('n:'+n.id)); renderNotes(); }}),
      h('div',{class:'chk-body'},
        h('div',{class:'chk-t', text:n.text}),
        h('div',{class:'sub', text:(n.date?ymdOf(n.date)+' ':'')+(n.by||'')})
      ),
      del
    ));
  });
}
function saveNote(){
  var ta=$('#note-text'); var v=String(ta.value||'').trim();
  if(!v){ toast('메모 내용을 적어 주세요'); ta.focus(); return; }
  var id=uid();
  S.set('note_'+id, JSON.stringify({id:id, text:v, date:TODAY(), at:new Date().toISOString()}));
  ta.value=''; renderNotes(); toast('메모를 저장했어요 — 직원과 함께 볼 수 있습니다');
}

/* ---------- 할 일 추가 ---------- */
function saveTask(){
  var d=$('#task-date').value || TODAY();
  var t=$('#task-time').value || '';
  var tx=String($('#task-text').value||'').trim();
  if(!tx){ toast('할 일 내용을 적어 주세요'); $('#task-text').focus(); return; }
  var id=uid();
  S.set('task_'+id, JSON.stringify({id:id, date:d, time:t, text:tx}));
  $('#task-text').value='';
  toggleForm('form-task');
  renderToday(); renderSched(); toast('할 일을 추가했어요 ('+mdOf(d)+')');
}

/* ---------- 통합검색 ---------- */
function renderOmni(){
  var box=$('#omni'); if(!box) return;
  var q=String($('#q').value||'').trim();
  clear(box);
  box.hidden = !q;
  if(!q) return;
  var low=q.toLowerCase();
  function hit(s){ return String(s||'').toLowerCase().indexOf(low)>=0; }
  var results=[];

  allEvents().filter(function(e){ return hit(e.text)||hit(e.date)||hit(e.kind); }).slice(0,8)
    .forEach(function(e){
      results.push(h('div',{class:'row'},
        h('div',{class:'row-top'},
          h('div',{class:'unit', text:mdOf(e.date)+'('+wdOf(e.date)+') '+(e.time||'')}),
          h('div',{class:'sub', text:ddayText(dday(e.date))})
        ),
        h('div',{class:'sub', style:'margin-top:2px'}, tag(e.kind), ' ', e.text)
      ));
    });

  D.members.filter(function(m){
    return hit(m.unit)||hit(m.owner)||hit(m.tenant)||hit(m.tel)||(m.phones||[]).join(' ').indexOf(q)>=0;
  }).slice(0,10).forEach(function(m){
    results.push(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:m.unit}),
        h('div',{class:'sub', text:m.py||''})
      ),
      h('div',{class:'sub', style:'margin-top:2px', text:'소유주 '+(m.owner||'-')+' · 임차 '+(m.tenant||'-')}),
      h('div',null, (m.phones||[]).map(function(p){ return telLink(p,'📞 '+p); }))
    ));
  });

  D.hanbang.filter(function(x){
    return hit(x[3])||hit(x[4])||hit(x[5])||hit(x[0])||hit(x[1]);
  }).slice(0,6).forEach(function(x){
    results.push(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:shortDanji(x[3])+' '+shortUnit(x[4])}),
        h('div',{class:'sub', text:'잔금 '+ymdOf(x[6])+' '+ddayText(dday(x[6]))})
      ),
      h('div',{class:'sub', style:'margin-top:2px'}, tag(x[1]), ' 한방 진행중 · 계약 '+ymdOf(x[5]))
    ));
  });

  D.contracts.filter(function(c){
    return hit(c[0])||hit(c[5])||hit(c[6])||hit(c[7])||hit(c[8])||hit(c[1])||hit(c[2]);
  }).slice(0,8).forEach(function(c){
    results.push(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:(c[5]||c[4])+' '+c[6]}),
        h('div',{class:'sub', text:ymdOf(c[3])})
      ),
      h('div',{class:'sub', style:'margin-top:2px'}, tag(c[1]), ' ', c[7]||'-', ' → ', c[8]||'-', ' · ', c[2])
    ));
  });

  ledgerAll().filter(function(x){
    return hit(x.loc)||hit(x.u)||hit(x.p1)||hit(x.p2)||hit(x.py)||hit(x.memo);
  }).slice(0,8).forEach(function(x){
    results.push(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:(x.loc||'')+' '+(x.u||'')}),
        h('div',{class:'sub', text:x.dt||x.date||''})
      ),
      h('div',{class:'sub', style:'margin-top:2px', text:(x.py?x.py+' · ':'')+(x.pr||x.price||'')})
    ));
  });

  box.appendChild(h('div',{class:'card'},
    h('div',{class:'sec'},
      h('div',{class:'sec-t', text:'⚡ 검색 결과'}),
      h('span',{class:'sec-s', text:results.length+'건'})
    ),
    results.length?results:h('div',{class:'sub', text:'검색 결과가 없습니다.'})
  ));
}

/* ---------- 일정 탭 ---------- */
var weekOff=0, selDate=TODAY(), upAll=false;
function renderSched(){
  renderCal(); renderUpcoming(); renderMemos();
}
function renderCal(){
  var mon=mondayOf(addDays(TODAY(), weekOff*7));
  var days=[0,1,2,3,4,5,6].map(function(i){ return addDays(mon,i); });
  $('#cal-range').textContent=ymdOf(days[0])+' ~ '+ymdOf(days[6])+(weekOff===0?' · 이번 주':(weekOff===1?' · 다음 주':(weekOff===-1?' · 지난 주':' · '+weekOff+'주')));
  var box=$('#cal-days'); clear(box);
  days.forEach(function(d){
    var n=eventsOn(d).length;
    var on=d===selDate;
    box.appendChild(h('button',{class:'chip'+(on?' on':''), onclick:function(){ selDate=d; renderCal(); },
      style:'flex:1 1 0;min-width:0;padding:7px 3px;border-radius:13px'},
      h('div',{style:'font-size:11px;font-weight:800;opacity:.8', text:wdOf(d)}),
      h('div',{style:'font-size:12.5px;font-weight:900', text:mdOf(d)}),
      h('div',{style:'font-size:9.5px;font-weight:800;height:12px;opacity:.85', text:n?('●'+n):''})
    ));
  });
  renderCalDay();
}
function renderCalDay(){
  var d=selDate;
  $('#cal-day-t').textContent=(d===TODAY()?'오늘 · ':'')+ymdOf(d)+' ('+wdOf(d)+')';
  var evs=eventsOn(d);
  var p=$('#cal-day-p'); clear(p);
  p.appendChild(document.createTextNode(ddayText(dday(d))));

  var el=$('#cal-events'); clear(el);
  if(!evs.length) el.appendChild(h('div',{class:'sub', text:'이 날은 등록된 일정이 없습니다.'}));
  evs.forEach(function(ev){
    var done=isDone(ev.key);
    var body=h('div',{class:'chk-body'},
      h('div',{class:'chk-t'}, ev.time?h('span',{class:'chk-time', text:ev.time}):null, ev.text),
      h('div',{class:'sub', style:'margin-top:3px'}, tag(ev.kind), ev.custom?h('span',{class:'badge', style:'margin-left:5px', text:'변동'}):null),
      h('div',{class:'btnrow', style:'margin-top:6px'},
        h('button',{class:'btn sm gh', text:'💬 안내문자', onclick:function(){ openMsg(ev); }}),
        ev.custom?h('button',{class:'btn sm gh', text:'✏️ 수정', onclick:function(){ editEvent(ev); }}):null,
        ev.custom?delButton('sched',ev.id,function(){ renderAll(); }):null
      )
    );
    el.appendChild(h('div',{class:'chk-row'+(done?' done':'')},
      h('button',{class:'chk'+(done?' on':''), text:'✓', onclick:function(){ setDone(ev.key,!isDone(ev.key)); renderAll(); }}),
      body
    ));
  });
}
function weekMove(n){ weekOff+=n; selDate=weekOff===0?TODAY():mondayOf(addDays(TODAY(),weekOff*7)); renderCal(); }

/* 변동 일정 저장 */
var editId=null;
function saveEvent(){
  var d=$('#ev-date').value, t=$('#ev-time').value, k=$('#ev-kind').value;
  var tx=String($('#ev-text').value||'').trim(), tel=String($('#ev-tel').value||'').trim();
  if(!d){ toast('날짜를 골라 주세요'); return; }
  if(!tx){ toast('일정 내용을 적어 주세요'); $('#ev-text').focus(); return; }
  var id=editId||uid();
  var o={id:id, date:d, time:t, text:tx, kind:k, tel:tel};
  if(!S.set('sched_'+id, JSON.stringify(o))) return;
  toast(editId?'일정을 고쳤어요':'일정을 추가했어요 — 직원과 함께 볼 수 있습니다');
  $('#ev-note').textContent=ymdOf(d)+' '+(t||'종일')+' · '+tx;
  resetEvent(true);
  selDate=d; renderAll();
}
function editEvent(ev){
  editId=ev.id;
  $('#ev-date').value=ev.date; $('#ev-time').value=ev.time||'';
  $('#ev-kind').value=ev.kind; $('#ev-text').value=ev.text; $('#ev-tel').value=ev.tel||'';
  $('#ev-save').textContent='수정 저장';
  go('sched');
  $('#ev-text').focus();
}
function resetEvent(keepMsg){
  editId=null;
  $('#ev-date').value=selDate||TODAY();
  $('#ev-time').value='';
  $('#ev-text').value='';
  $('#ev-tel').value='';
  $('#ev-kind').value='잔금';
  $('#ev-save').textContent='일정 저장';
  if(!keepMsg) $('#ev-note').textContent='';
}
function delButton(prefix, id, after){
  var b=h('button',{class:'btn sm danger', text:'🗑 삭제'});
  b.addEventListener('click', function(){
    if(b.getAttribute('data-arm')==='1'){
      S.del(prefix+'_'+id); toast('삭제했어요'); if(after) after();
    }else{
      b.setAttribute('data-arm','1'); b.textContent='한 번 더 누르면 삭제';
      setTimeout(function(){ if(b){ b.setAttribute('data-arm','0'); b.textContent='🗑 삭제'; } },3000);
    }
  });
  return b;
}

/* 다가오는 일정 */
function renderUpcoming(){
  var el=$('#upcoming'); if(!el) return;
  var t=TODAY();
  var map={};
  allEvents().filter(function(e){ return e.date>=t; }).forEach(function(e){ (map[e.date]=map[e.date]||[]).push(e); });
  var dates=Object.keys(map).sort();
  var show=upAll?dates:dates.slice(0,10);
  var cnt=show.reduce(function(n,d){ return n+map[d].length; },0);
  $('#up-cnt').textContent=dates.length?(show.length+'일 · '+cnt+'건'):'';
  clear(el);
  if(!show.length){ el.appendChild(h('div',{class:'sub', text:'예정된 일정이 없습니다.'})); return; }
  show.forEach(function(d){
    var day=h('div',{class:'row'});
    day.appendChild(h('div',{class:'row-top'},
      h('div',{class:'unit', text:ymdOf(d)+' ('+wdOf(d)+')'}),
      h('div',{class:'sub', text:ddayText(dday(d))})
    ));
    map[d].sort(byTime).forEach(function(e){
      day.appendChild(h('div',{class:'sub', style:'margin-top:3px'},
        e.time?h('b',{style:'color:var(--blue-ink)', text:e.time+' '}):null,
        e.text, ' ', tag(e.kind)
      ));
    });
    el.appendChild(day);
  });
  $('#up-more').textContent=upAll?'접기':'전체 보기 ('+dates.length+'일)';
}
function toggleUp(){ upAll=!upAll; renderUpcoming(); }

/* 고객 메모 */
function renderMemos(){
  var el=$('#memos'); if(!el) return;
  clear(el);
  var list=D.memos.slice(0,14);
  if(!list.length){ el.appendChild(h('div',{class:'sub', text:'기록된 손님 메모가 없습니다.'})); return; }
  list.forEach(function(m){
    var t=h('div',{class:'row'},
      h('div',{class:'sub', text:ymdOf(m[0])+' 주 메모'}),
      h('div',{class:'chk-t', style:'margin-top:2px', text:m[1]}),
      h('div',null, phonesFrom(m[1]).map(function(p){ return telLink(p,'📞 '+p); }))
    );
    el.appendChild(t);
  });
}

/* ---------- 명단 ---------- */
var seg='list', fPy='전체';
function setSeg(v,btn){
  seg=v;
  $$('#seg-members .chip').forEach(function(c){ c.classList.remove('on'); });
  btn.classList.add('on');
  renderMembers();
}
function renderMembers(){
  var q=String($('#q-mem').value||'').trim().toLowerCase();
  var list=D.members.filter(function(m){
    if(seg==='phone' && !(m.phones&&m.phones.length)) return false;
    if(fPy!=='전체' && m.py!==fPy) return false;
    if(!q) return true;
    return (String(m.unit)+' '+String(m.owner)+' '+String(m.tenant)+' '+String(m.tel)+' '+(m.phones||[]).join(' ')+' '+String(m.py)).toLowerCase().indexOf(q)>=0;
  });
  var cl=$('#chips-py'); clear(cl);
  ['전체'].concat(D.members.map(function(m){return m.py;}).filter(function(v,i,a){ return v && a.indexOf(v)===i; })).forEach(function(py){
    cl.appendChild(h('button',{class:'chip'+(py===fPy?' on':''), text:py, onclick:function(ev){ fPy=py; renderMembers(); }}));
  });
  $('#mem-cnt').textContent=comma(list.length)+'건';
  var el=$('#mem-list'); clear(el);
  if(!list.length){ el.appendChild(h('div',{class:'sub', text:'해당하는 세대가 없습니다.'})); return; }
  list.slice(0,150).forEach(function(m){
    el.appendChild(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:m.unit}),
        h('div',{class:'sub', text:m.py||''})
      ),
      h('div',{class:'sub', style:'margin-top:2px', text:'소유주 '+(m.owner||'-')+' · 임차 '+(m.tenant||'-')}),
      m.memo?h('div',{class:'memo', text:'📝 '+m.memo}):null,
      h('div',null,(m.phones||[]).map(function(p){ return telLink(p,'📞 '+p); })),
      m.tel && !(m.phones&&m.phones.length) ? h('div',{class:'memo', text:'연락처 메모: '+m.tel}) : null
    ));
  });
  if(list.length>150) el.appendChild(h('div',{class:'hint', text:comma(list.length)+'건 중 150건 표시 — 검색으로 좁혀 보세요'}));
}

/* ---------- 계약 ---------- */
var fCt='전체';
var CT_FILTERS=[['전체',null],['한방','hanbang'],['임대차','lease'],['매매','sale'],['전자계약','ec'],['작성중','writing']];
function ctRows(){
  var hb=D.hanbang.map(function(x){
    return {id:x[0], kind:'한방', type:x[1], status:'진행중', date:x[5], due:x[6], cowork:x[7],
            dong:x[2], danji:x[3], unit:x[4], p1:'', p2:'', amount:null, dep:null, rent:null, fee:null, leaseEnd:''};
  });
  var ec=D.contracts.map(function(c){
    return {id:c[0], kind:'전자계약', type:c[1], status:c[2], date:c[3], due:c[14], cowork:c[16],
            dong:c[4], danji:c[5], unit:c[6], p1:c[7], p2:c[8], amount:c[9], dep:c[10], rent:c[11],
            fee:c[12], leaseEnd:c[15]};
  });
  return hb.concat(ec);
}
function setCt(v){ fCt=v; $$('#chips-ct .chip').forEach(function(c){ c.classList.toggle('on', c.getAttribute('data-k')===v); }); renderContracts(); }
function renderContracts(){
  var q=String($('#q-ct').value||'').trim().toLowerCase();
  var rows=ctRows().filter(function(x){
    if(fCt==='한방' && x.kind!=='한방') return false;
    if(fCt==='전자계약' && x.kind!=='전자계약') return false;
    if(fCt==='작성중' && String(x.status).indexOf('작성중')<0) return false;
    if(fCt==='임대차' && x.type==='매매') return false;
    if(fCt==='매매' && x.type!=='매매') return false;
    if(!q) return true;
    return (String(x.danji)+' '+String(x.unit)+' '+shortUnit(x.unit)+' '+String(x.p1)+' '+String(x.p2)+' '+String(x.type)+' '+String(x.status)+' '+String(x.id)).toLowerCase().indexOf(q)>=0;
  });
  var chips=$('#chips-ct'); clear(chips);
  CT_FILTERS.forEach(function(f){
    var n=0;
    if(f[1]===null) n=ctRows().length;
    else if(f[1]==='hanbang') n=D.hanbang.length;
    else if(f[1]==='ec') n=D.contracts.filter(function(c){ return String(c[2]).indexOf('작성중')<0; }).length;
    else if(f[1]==='writing') n=D.contracts.filter(function(c){ return String(c[2]).indexOf('작성중')>=0; }).length;
    else if(f[1]==='lease') n=ctRows().filter(function(x){ return x.type!=='매매'; }).length;
    else if(f[1]==='sale') n=ctRows().filter(function(x){ return x.type==='매매'; }).length;
    chips.appendChild(h('button',{class:'chip'+(fCt===f[0]?' on':''), 'data-k':f[0], text:f[0]+' '+n, onclick:function(){ setCt(f[0]); }}));
  });
  var written=D.contracts.filter(function(c){ return String(c[2]).indexOf('작성중')<0; }).length;
  $('#ct-total').textContent='전자계약 '+written+' · 한방 '+D.hanbang.length;
  var el=$('#ct-list'); clear(el);
  if(!rows.length){ el.appendChild(h('div',{class:'sub', text:'조건에 맞는 계약이 없습니다.'})); return; }
  rows.slice(0,120).forEach(function(x){
    var amount = x.type==='매매' ? (x.amount?money(x.amount):'') : (x.dep?money(x.dep)+(x.rent?' / '+x.rent+'만원':''):'');
    el.appendChild(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:shortDanji(x.danji||x.dong)+' '+x.unit}),
        h('div',{class:'sub', text:x.kind==='한방'?(ymdOf(x.due)+' 잔금 '+ddayText(dday(x.due))):x.status})
      ),
      h('div',{class:'sub', style:'margin-top:3px'},
        tag(x.type), ' ',
        x.kind==='한방' ? (x.cowork==='공동중개'?'공동':'단독')+' · 계약 '+ymdOf(x.date) : (x.p1||'-')+' → '+(x.p2||'-')
      ),
      amount ? h('div',{class:'sub', style:'margin-top:2px'}, h('span',{class:'money', text:amount}), x.fee?' · 수수료 '+comma(x.fee)+'원':'') : null,
      h('div',{class:'memo', text:(x.kind==='한방'?'한방 ':'전자계약 ')+x.id+(x.leaseEnd?' · 만료 '+ymdOf(x.leaseEnd):'')}),
      h('div',{class:'btnrow', style:'margin-top:6px'},
        h('button',{class:'btn sm gh', text:'💬 안내문자', onclick:function(){
          var mDate=x.due||x.date;
          openMsg({ key:'ct:'+x.id, date:mDate, time:'',
            text:shortDanji(x.danji||x.dong)+' '+x.unit+' '+x.type+(x.due&&x.kind==='한방'?' 잔금':' 안내'),
            kind:(x.kind==='한방'?'잔금':'계약'), tel:'' });
        }})
      )
    ));
  });
  if(rows.length>120) el.appendChild(h('div',{class:'hint', text:rows.length+'건 중 120건 표시 — 검색으로 좁혀 보세요'}));

  var lz=$('#ct-lease'); clear(lz);
  var t=TODAY();
  var rows2=leaseRows().filter(function(r){ return expiryState(r.end).on && r.end>=t; });
  if(!rows2.length) lz.appendChild(h('div',{class:'sub', text:'지금 알림 대상인 임대차가 없습니다.'}));
  rows2.forEach(function(r){ lz.appendChild(leaseRow(r,true)); });
}

/* ---------- 장부 ---------- */
var fLd='전체';
function ledgerAll(){
  var base=D.ledger.map(function(x,i){
    return { key:'b'+i, id:'', custom:false, loc:x.loc||'', u:x.u||'', py:x.py||'', pr:x.pr||'',
             p1:x.p1||'', p2:x.p2||'', memo:x.memo||'', note:x.note||'', date:x.d||'', dt:x.dt||'',
             kind:guessKind(x), fee:null, price:null, rent:null };
  });
  var custom=S.objs('ledger_').map(function(o){
    return { key:'c'+o.id, id:o.id, custom:true, loc:o.loc||'', u:o.unit||'', py:o.py||'', pr:o.price||'',
             p1:'', p2:'', memo:o.memo||'', note:o.kind||'', date:o.date||'', dt:o.date?ymdOf(o.date):'',
             kind:o.kind||'기타', fee:o.fee, price:o.priceNum||null, rent:o.rent||'', deposit:o.deposit||'' };
  });
  return custom.concat(base).sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
}
function guessKind(x){
  var s=(x.note||'')+' '+(x.pr||'')+' '+(x.memo||'');
  if(/전세|전\d/.test(s)) return '전세';
  if(/월\d|월세/.test(s)) return '월세';
  if(/매매|매\d/.test(s)) return '매매';
  return ['의뢰','점검','기타'].indexOf(x.note)>=0 ? (x.note==='점검'?'기타':x.note) : '기타';
}
function renderLedger(){
  // 요약
  var all=ledgerAll();
  var month=TODAY().slice(0,7);
  var thisMonth=all.filter(function(x){ return String(x.date).slice(0,7)===month; });
  var feeRows=all.filter(function(x){ return x.fee; });
  var feeSum=feeRows.reduce(function(n,x){ return n+Number(x.fee||0); },0);
  $('#ld-month').textContent=month.replace('-','년 ')+'월';
  var kp=$('#ld-kpis'); clear(kp);
  [
    {v:thisMonth.length+'건', l:'이번 달 신규', c:'blue'},
    {v:all.length+'건', l:'장부 전체', c:''},
    {v:feeRows.length?comma(Math.round(feeSum/10000))+'만':'-', l:'중개수수료 합계 ('+feeRows.length+'건)', c:'green'},
    {v:all.filter(function(x){return x.kind==='매매';}).length+'건', l:'매매', c:''}
  ].forEach(function(x){
    kp.appendChild(h('div',{class:'kpi'},
      h('div',{class:'kpi-v'+(x.c?' '+x.c:''), text:x.v}),
      h('div',{class:'kpi-l', text:x.l})
    ));
  });

  // 필터
  var cl=$('#chips-ld'); clear(cl);
  ['전체','매매','전세','월세','의뢰','기타'].forEach(function(f){
    cl.appendChild(h('button',{class:'chip'+(fLd===f?' on':''), text:f, onclick:function(){ fLd=f; renderLedger(); }}));
  });

  var q=String($('#q-ld').value||'').trim().toLowerCase();
  var rows=all.filter(function(x){
    if(fLd!=='전체' && x.kind!==fLd) return false;
    if(!q) return true;
    return (x.loc+' '+x.u+' '+x.py+' '+x.pr+' '+x.p1+' '+x.p2+' '+x.memo+' '+x.kind).toLowerCase().indexOf(q)>=0;
  });
  $('#ld-cnt').textContent=rows.length+'건';
  var el=$('#ld-list'); clear(el);
  if(!rows.length){ el.appendChild(h('div',{class:'sub', text:'조건에 맞는 장부가 없습니다.'})); return; }
  rows.slice(0,80).forEach(function(x){
    el.appendChild(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:(x.loc||'')+' '+(x.u||'')}),
        h('div',{class:'sub', text:x.dt||''})
      ),
      h('div',{class:'sub', style:'margin-top:2px'},
        tag(x.kind), ' ', x.py?x.py+' · ':'', x.pr||'금액 미정',
        x.fee?h('span',{class:'money', text:' · 수수료 '+comma(x.fee)+'원'}):null
      ),
      (x.p1||x.p2)?h('div',{class:'sub', style:'margin-top:2px', text:(x.p1||'')+(x.p2?' → '+x.p2:'')}):null,
      x.memo?h('div',{class:'memo', text:'📝 '+x.memo}):null,
      h('div',null, phonesFrom(x.p1).concat(phonesFrom(x.p2)).map(function(p){ return telLink(p,'📞 '+p); })),
      x.custom?h('div',{class:'btnrow', style:'margin-top:5px'},
        h('button',{class:'btn sm gh', text:'✏️ 수정', onclick:function(){ editLedger(x); }}),
        delButton('ledger', x.id, function(){ renderLedger(); })
      ):null
    ));
  });
  if(rows.length>80) el.appendChild(h('div',{class:'hint', text:rows.length+'건 중 80건 표시 — 검색으로 좁혀 보세요'}));

  renderOthers();
}
var ldEditId=null;
function saveLedger(){
  var o={
    date:$('#ld-date').value||TODAY(),
    kind:$('#ld-kind').value,
    loc:String($('#ld-loc').value||'').trim(),
    unit:String($('#ld-unit').value||'').trim(),
    py:String($('#ld-py').value||'').trim(),
    price:String($('#ld-price').value||'').trim(),
    rent:String($('#ld-rent').value||'').trim(),
    fee:String($('#ld-fee').value||'').trim()?Number($('#ld-fee').value):null,
    memo:String($('#ld-memo').value||'').trim()
  };
  if(!o.loc && !o.unit){ toast('단지나 동·호수를 적어 주세요'); $('#ld-loc').focus(); return; }
  var id=ldEditId||uid(); o.id=id;
  if(!S.set('ledger_'+id, JSON.stringify(o))) return;
  toast(ldEditId?'장부를 고쳤어요':'장부를 저장했어요 — 직원과 함께 볼 수 있습니다');
  resetLedger(); renderLedger();
}
function editLedger(x){
  ldEditId=x.id;
  $('#ld-date').value=x.date||TODAY();
  $('#ld-kind').value=['매매','전세','월세','의뢰','기타'].indexOf(x.kind)>=0?x.kind:'기타';
  $('#ld-loc').value=x.loc||''; $('#ld-unit').value=x.u||''; $('#ld-py').value=x.py||'';
  $('#ld-price').value=x.pr||''; $('#ld-rent').value=x.rent||''; $('#ld-fee').value=x.fee||''; $('#ld-memo').value=x.memo||'';
  $('#ld-edit').hidden=false; $('#ld-edit').textContent='수정 중 — 저장하면 덮어씁니다';
  go('ledger'); window.scrollTo({top:0,behavior:'smooth'});
}
function resetLedger(){
  ldEditId=null;
  $('#ld-date').value=TODAY();
  $('#ld-kind').value='매매';
  ['#ld-loc','#ld-unit','#ld-py','#ld-price','#ld-rent','#ld-fee','#ld-memo'].forEach(function(s){ $(s).value=''; });
  $('#ld-edit').hidden=true;
}
function renderOthers(){
  var el=$('#oth-list'); if(!el) return;
  clear(el);
  var rows=ctRows().filter(function(x){ return String(x.danji||x.dong).indexOf('가온마을9')<0; });
  $('#oth-cnt').textContent=rows.length+'건';
  rows.slice(0,40).forEach(function(x){
    el.appendChild(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:(x.dong||'')+' '+(x.danji||'')+' '+x.unit}),
        h('div',{class:'sub', text:x.type+' · '+(x.kind==='한방'?'한방':x.status)})
      ),
      h('div',{class:'sub', style:'margin-top:2px'},
        x.kind==='한방' ? ('잔금 '+ymdOf(x.due)+' '+ddayText(dday(x.due))+' · 계약 '+ymdOf(x.date))
                        : ((x.p1||'-')+' → '+(x.p2||'-')+' ('+ymdOf(x.date)+')')
      )
    ));
  });
  if(rows.length>40) el.appendChild(h('div',{class:'hint', text:rows.length+'건 중 40건 표시'}));
}

/* ---------- 업무 탭 ---------- */
function renderWork(){
  var ad=D.ads, el=$('#ads'); clear(el);
  $('#ad-date').textContent='최종 확인 '+ad.zigbang.checked;
  el.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'직방 광고 중 '+ad.zigbang.on+'건'}),
      h('div',{class:'badge', text:ad.zigbang.checked+' 확인'})
    ),
    h('div',{class:'sub', style:'margin-top:2px', text:'매물 등록일 '+ad.zigbang.registered+' · 종료예정 '+ad.zigbang.endedSoon+' · 광고종료 '+ad.zigbang.closed+' · 검수반려 '+ad.zigbang.rejected})
  ));
  el.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'네이버 부동산 '+ad.naver.units+'건'}),
      h('div',{class:'badge', text:'노출중'})
    )
  ));
  el.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'네이버 검색광고'}),
      h('div',{class:'badge', text:ad.searchAd.budget})
    ),
    h('div',{class:'sub', style:'margin-top:2px', text:ad.searchAd.note})
  ));
  el.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'아실 · 이실장 동기화'}),
      h('div',{class:'badge', text:'확인 필요'})
    ),
    h('div',{class:'sub', style:'margin-top:2px', text:'네이버 부동산 '+ad.naver.units+'건 ↔ 직방 '+ad.zigbang.on+'건 · 계정 작업 범위 확인 대기'})
  ));
  el.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'카카오채널 비즈니스 심사'}),
      h('div',{class:'badge', text:ad.kakaoReview.due})
    ),
    h('div',{class:'sub', style:'margin-top:2px', text:ad.kakaoReview.state})
  ));
  el.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'가온5단지 1105호 영상'}),
      h('a',{class:'btn sm', href:'https://youtu.be/RxL_7-lasdA', text:'영상'})
    ),
    h('div',{class:'sub', style:'margin-top:2px', text:'유튜브 홍보 영상 · 채널 홈 링크 연결'})
  ));

  // 콘텐츠
  var c=D.content, cl=$('#content'); clear(cl);
  cl.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'✍️ 오늘 블로그'}),
      h('a',{class:'btn sm', href:c.blogToday, text:'열기'})
    ),
    h('div',{class:'sub', style:'margin-top:2px', text:c.blogTopic})
  ));
  cl.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'💬 카카오채널 소식'}),
      h('a',{class:'btn sm', href:'https://pf.kakao.com/_TgwvX', text:'채널'})
    ),
    h('div',{class:'sub', style:'margin-top:2px', text:c.kakaoNews})
  ));
  cl.appendChild(h('div',{class:'row'},
    h('div',{class:'row-top'},
      h('div',{class:'unit', text:'▶️ 유튜브 @bluecity0247'}),
      h('a',{class:'btn sm', href:'https://www.youtube.com/@bluecity0247', text:'채널'})
    ),
    h('div',{class:'sub', style:'margin-top:2px', text:'가온 단지별 영상 · 교차 홍보 링크 연결'})
  ));

  // 분석
  var a=D.analysis, an=$('#analysis'); clear(an);
  var head=h('div',{class:'row'});
  head.appendChild(h('div',{class:'row-top'},
    h('div',{class:'unit', text:'최근 1년 실거래 요약'}),
    h('div',{class:'sub', text:'단지 내 상가 포함'})
  ));
  an.appendChild(head);
  [a.doan5,a.doan7].forEach(function(x){
    an.appendChild(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'unit', text:x.name}),
        h('div',{class:'badge', text:x.date})
      ),
      h('div',{class:'sub', style:'margin-top:3px', text:comma(x.homes)+'세대 · 매매 '+x.sale+' · 전세신규 '+x.jeonse+' · 월세 '+x.wolse}),
      h('div',{class:'sub', style:'margin-top:1px', text:'매매 중앙 '+x.median+' · 전세가율 '+x.ratio+' · 연 시장 '+x.market}),
      h('div',{class:'sub', style:'margin-top:1px', text:'상가 업소 '+x.shops+'곳 · 점포당 '+x.perShop})
    ));
  });
  an.appendChild(h('div',{class:'hint', text:'도안7은 매매 48건·중앙 6억8,700(트리풀 71건·6억4,000), 업소는 같은 5곳인데 시장이 28% 작아 점포당 수익이 낮습니다. 118C·118B 매물 확보가 핵심.'}));

  // 진행
  var tl=$('#todo'); clear(tl);
  $('#todo-cnt').textContent=D.todo.length+'건';
  D.todo.forEach(function(t){
    tl.appendChild(h('div',{class:'row'},
      h('div',{class:'sub'}, h('span',{class:'badge', text:t[0]}), ' '),
      h('div',{class:'chk-t', style:'margin-top:2px', text:t[1]})
    ));
  });

  // 사무소
  var off=$('#office'); clear(off);
  [
    ['상호', OFF.name],['대표', OFF.ceo],['사업자등록', OFF.reg],
    ['주소', OFF.addr],['전화', OFF.tel],['업무폰', OFF.mobile]
  ].forEach(function(r){
    off.appendChild(h('div',{class:'row'},
      h('div',{class:'row-top'},
        h('div',{class:'sub', text:r[0]}),
        h('div',{class:'unit', style:'font-size:12.5px;text-align:right', text:r[1]})
      )
    ));
  });
  off.appendChild(h('div',{class:'btnrow', style:'margin-top:9px'},
    telLink(OFF.tel,'📞 '+OFF.tel), telLink(OFF.mobile,'📞 '+OFF.mobile)
  ));
}

/* ---------- 전체 렌더 ---------- */
function renderAll(){
  renderHero(); renderToday(); renderHanbang(); renderExpiry();
  renderKpis(); renderChannels(); renderRoutine(); renderNotes();
  if($('#tab-sched').classList.contains('on')) renderSched();
  if($('#tab-members').classList.contains('on')) renderMembers();
  if($('#tab-contracts').classList.contains('on')) renderContracts();
  if($('#tab-ledger').classList.contains('on')) renderLedger();
}

/* ---------- 시작 ---------- */
var booted=false;
function boot(){
  if(booted) return;
  booted=true;
  $('#tb-date').textContent=ymdOf(TODAY())+' ('+wdOf(TODAY())+')';
  $('#tb-sub').textContent=OFF.name;
  // 레일(넓은 화면)
  var rail=$('#rail');
  TABS.forEach(function(t){
    var label={home:'🏠  홈', sched:'📅  일정', members:'📋  명단', contracts:'📄  계약', ledger:'🧾  장부', work:'📢  업무'}[t];
    rail.appendChild(h('button',{'data-t':t, onclick:function(){ go(t); }}, label));
  });
  rail.appendChild(h('div',{class:'rf', text:'입력·체크한 내용은 초대한 직원과 함께 공유됩니다.'}));
  $$('.rail button[data-t]').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-t')==='home'); });

  // 안내문자 패널 — 탭과 무관하게 위쪽에 펼쳐진다
  var panel=h('div',{id:'msg-panel', class:'card', hidden:true});
  $('.wrap').insertBefore(panel, $('.wrap').firstChild);
  $('#omni').hidden=true;

  renderAll();
  renderSched(); renderMembers(); renderContracts(); renderLedger(); renderWork();
  resetEvent(); resetLedger();
  $('#task-date').value=TODAY(); $('#ld-date').value=TODAY(); $('#ev-date').value=TODAY();

  var last='home';
  try{ last=sessionStorage.getItem('bc_tab')||'home'; }catch(e){}
  if(TABS.indexOf(last)<0) last='home';
  go(last);

  $('#q').addEventListener('input', function(){ go('home'); renderOmni(); });
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) renderAll(); });
  window.addEventListener('storage', function(){ renderAll(); });
}
document.addEventListener('DOMContentLoaded', boot);
if(document.readyState!=='loading') boot();
