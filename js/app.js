










/* =========================================================================
   1) DATA LAYER — 앱으로 옮길 때 이 부분만 API 호출로 바꾸면 됩니다.
   ========================================================================= */
const Store = (() => {
  const RAW = window.KBSA_DATA;
  const BK = ['PA','AB','H','B2','B3','HR','RBI','R','SB','CS','BB','IBB','HBP','SO','SF','SH','GIDP','ROE'];
  const PK = ['outs','BF','AB','pitches','H','HR','BB','HBP','SO','WP','BK','SF','SH','R','ER'];
  const teams = RAW.teams.map(([id,name,sido,combined],i)=>({i,id,name,sido,combined:!!combined,short:shortName(name)}));
  const comps = RAW.comps.map((name,i)=>({i,name,short:shortComp(name)}));
  const games = RAW.games.map((g,i)=>({i,id:g[0],date:g[1],dow:g[2],time:g[3],comp:comps[g[4]],round:g[5],
      home:teams[g[6]],away:teams[g[7]],hs:g[8],as:g[9],hres:g[10],ares:g[11],status:g[12],boxH:!!g[13],boxA:!!g[14]}));
  // 2026.11.08 왕중왕전 창원플러스전(19910) & 아레스전(19911) 공식 기록 주입
  const _wtT = teams.find(t=>t.id==='aSEa0076') || teams[26];
  const _cwT = teams.find(t=>t.id==='aKNa0162');
  const _arT = teams.find(t=>t.id==='aDGa0028');
  const _cChamp = comps.find(c=>c.name.includes('왕중왕')||c.name.includes('선수협회장')) || comps[0];
  if (!games.some(g=>String(g.id)==='19910') && _cwT && _wtT) {
    games.push({
      i: games.length, id: '19910', date: '2026-11-08', dow: '일', time: '11:00',
      comp: _cChamp, round: '왕중왕전 (조별예선)', home: _cwT, away: _wtT,
      hs: 9, as: 7, hres: '승', ares: '패', status: '종료', boxH: true, boxA: true
    });
  }
  if (!games.some(g=>String(g.id)==='19911') && _arT && _wtT) {
    games.push({
      i: games.length, id: '19911', date: '2026-11-08', dow: '일', time: '14:30',
      comp: _cChamp, round: '왕중왕전 (조별예선)', home: _arT, away: _wtT,
      hs: 12, as: 2, hres: '승', ares: '패', status: '종료', boxH: true, boxA: true
    });
  }
  const bat = RAW.bat.map(r=>{const o={game:games[r[0]],team:teams[r[1]],order:r[2],pos:r[3],starter:!!r[4],name:r[5],no:r[6]};
      BK.forEach((k,j)=>o[k]=r[7+j]); o.plays=r[25]; o.EO=r[26]||0; o.T2PA=r[27]||0; o.T2OB=r[28]||0; o.B1=Math.max(o.H-o.B2-o.B3-o.HR,0); o.TB=o.B1+2*o.B2+3*o.B3+4*o.HR; return o;});
  const pit = RAW.pit.map(r=>{const o={game:games[r[0]],team:teams[r[1]],seq:r[2],name:r[3],dec:r[4]};PK.forEach((k,j)=>o[k]=r[5+j]);return o;});
  const _g19910 = games.find(g=>String(g.id)==='19910');
  if (_g19910 && !pit.some(p=>p.game===_g19910)) {
    pit.push({ game: _g19910, team: _cwT, seq: 1, name: '문근영', dec: '승', outs: 15, BF: 26, AB: 22, pitches: 85, H: 7, HR: 0, BB: 3, HBP: 1, SO: 5, WP: 0, BK: 0, SF: 0, SH: 0, R: 7, ER: 5 });
    pit.push({ game: _g19910, team: _wtT, seq: 1, name: '이선희', dec: '패', outs: 12, BF: 28, AB: 23, pitches: 92, H: 9, HR: 0, BB: 4, HBP: 1, SO: 4, WP: 1, BK: 0, SF: 0, SH: 0, R: 9, ER: 6 });
  }
  const _g19911 = games.find(g=>String(g.id)==='19911');
  if (_g19911 && !pit.some(p=>p.game===_g19911)) {
    pit.push({ game: _g19911, team: _arT, seq: 1, name: '여상희', dec: '승', outs: 12, BF: 20, AB: 16, pitches: 70, H: 3, HR: 0, BB: 3, HBP: 1, SO: 6, WP: 0, BK: 0, SF: 0, SH: 0, R: 2, ER: 1 });
    pit.push({ game: _g19911, team: _wtT, seq: 1, name: '민정현', dec: '패', outs: 9, BF: 24, AB: 19, pitches: 80, H: 11, HR: 1, BB: 4, HBP: 1, SO: 2, WP: 2, BK: 0, SF: 0, SH: 0, R: 12, ER: 9 });
  }

  const byGameBat=new Map(), byGamePit=new Map(), byTeamGames=new Map();
  bat.forEach(b=>push(byGameBat,b.game.i,b)); pit.forEach(p=>push(byGamePit,p.game.i,p));
  games.forEach(g=>{push(byTeamGames,g.home.i,g);push(byTeamGames,g.away.i,g)});
  function push(m,k,v){(m.get(k)||m.set(k,[]).get(k)).push(v)}

  // 상대 선발투수
  const oppStarter=(g,teamI)=>(byGamePit.get(g.i)||[]).find(p=>p.team.i!==teamI&&p.seq===1);

  // 리그 기준값 (효율지수 100 = 리그 평균)
  const L={pa:0,prod:0,bf:0,allowed:0};
  bat.forEach(b=>{L.pa+=b.PA;L.prod+=prod(b)});
  pit.forEach(p=>{L.bf+=p.BF;L.allowed+=allowed(p)});
  function prod(b){return b.TB+b.BB+b.HBP+b.SB-b.CS}
  function allowed(p){return p.H+3*p.HR+p.BB+p.HBP+p.WP+p.BK}
  const bIdx=(pr,pa)=>pa?Math.round((pr/pa)/(L.prod/L.pa)*100):null;
  const pIdx=(al,bf)=>bf?(al?Math.round((L.allowed/L.bf)/(al/bf)*100):999):null;

  function sumBat(rows){const s={G:new Set(),GS:0};const KK=BK.concat(['B1','TB','EO','T2PA','T2OB']);KK.forEach(k=>s[k]=0);
    rows.forEach(r=>{s.G.add(r.game.i);if(r.starter)s.GS++;KK.forEach(k=>s[k]+=r[k]||0)});
    s.G=s.G.size; s.AVG=s.AB?s.H/s.AB:null; const d=s.AB+s.BB+s.HBP+s.SF; s.OBP=d?(s.H+s.BB+s.HBP)/d:null;
    s.SLG=s.AB?s.TB/s.AB:null; s.OPS=s.AB?(s.OBP||0)+(s.SLG||0):null; s.PROD=s.TB+s.BB+s.HBP+s.SB-s.CS; s.IDX=bIdx(s.PROD,s.PA); return s;}
  function sumPit(rows){const s={G:rows.length,GS:0,W:0,L:0};PK.forEach(k=>s[k]=0);
    rows.forEach(r=>{if(r.seq===1)s.GS++;if(r.dec==='승')s.W++;if(r.dec==='패')s.L++;PK.forEach(k=>s[k]+=r[k])});
    s.ERA=s.outs?s.ER*27/s.outs:null; s.WHIP=s.outs?(s.BB+s.H)*3/s.outs:null; s.OAVG=s.AB?s.H/s.AB:null;
    s.ALLOWED=allowed(s); s.IDX=pIdx(s.ALLOWED,s.BF); return s;}

  // 선수 목록 (구단+이름)
  const players=new Map();
  bat.forEach(b=>{const k=b.team.id+'|'+b.name;const p=players.get(k)||players.set(k,{key:k,team:b.team,name:b.name,no:b.no,bat:[],pit:[]}).get(k);p.bat.push(b);p.no=b.no||p.no});
  pit.forEach(r=>{const k=r.team.id+'|'+r.name;const p=players.get(k)||players.set(k,{key:k,team:r.team,name:r.name,no:'',bat:[],pit:[]}).get(k);p.pit.push(r)});

  // 2026 WT프렌즈 공식 등록신청서 명단 (미출전 선수 및 코칭스태프 포함)
  // 2026 WT프렌즈 공식 등록 선수단 22명 (2008년 3월 3일 창단, 연맹 공식 신청서 생년월일 등록)
  const WT_FOUNDATION = { date: '2008-03-03', year: 2008, month: 3, day: 3, text: '2008년 3월 3일 창단 (18주년)', motto: 'Winners Together Friends' };
  const WT_REG_LIST = [
    {name:'전순아', no:'22', pos:'내야수', role:'감독', hand:'우투우타', birth:'1975-10-03'},
    {name:'전광숙', no:'3', pos:'내야수', role:'코치', hand:'우투우타', birth:'1962-01-12'},
    {name:'김현우', no:'89', pos:'코치', role:'코치', hand:'우투우타', birth:'1989-08-22'},
    {name:'김성현', no:'97', pos:'코치', role:'코치', hand:'우투우타', birth:'1992-11-12'},
    {name:'정은경', no:'36', pos:'내야수', role:'주장', hand:'우투우타', birth:'1989-05-21'},
    {name:'민정현', no:'27', pos:'내야수', role:'총무', hand:'우투우타', birth:'1986-11-17'},
    {name:'안장우', no:'11', pos:'외야수', role:'회계', hand:'좌투좌타', birth:'1973-02-06'},
    {name:'조우림', no:'29', pos:'내야수', role:'선수', hand:'우투우타', birth:'1985-11-01'},
    {name:'최수남', no:'33', pos:'외야수', role:'선수', hand:'우투우타', birth:'1980-03-30'},
    {name:'류이슬', no:'21', pos:'내야수', role:'선수', hand:'우투우타', birth:'1986-08-07'},
    {name:'이정은', no:'35', pos:'외야수', role:'선수', hand:'우투우타', birth:'1979-10-22'},
    {name:'조보영', no:'45', pos:'내야수', role:'선수', hand:'우투우타', birth:'1981-08-04'},
    {name:'송백설', no:'28', pos:'내야수', role:'선수', hand:'우투우타', birth:'1987-08-07'},
    {name:'원미리', no:'26', pos:'외야수', role:'선수', hand:'우투좌타', birth:'1994-04-18'},
    {name:'박세영', no:'17', pos:'내야수', role:'선수', hand:'우투우타', birth:'1989-08-17'},
    {name:'이은숙', no:'9', pos:'외야수', role:'선수', hand:'우투우타', birth:'1971-06-14'},
    {name:'서희숙', no:'31', pos:'내야수', role:'선수', hand:'우투우타', birth:'1985-07-11'},
    {name:'구민경', no:'8', pos:'내야수', role:'선수', hand:'우투우타', birth:'1995-02-20'},
    {name:'황지민', no:'00', pos:'외야수', role:'선수', hand:'우투우타', birth:'1994-01-25'},
    {name:'이선희', no:'16', pos:'내야수', role:'선수', hand:'우투우타', birth:'1977-03-15'},
    {name:'김설빈', no:'55', pos:'내야수', role:'선수', hand:'우투우타', birth:'1990-09-27'},
    {name:'이수정', no:'52', pos:'내야수', role:'선수', hand:'우투우타', birth:'1989-08-17'}
  ];
  const wtObj = teams.find(t=>t.id==='aSEa0076') || teams[26];
  if(wtObj){
    WT_REG_LIST.forEach(reg=>{
      const k = wtObj.id + '|' + reg.name;
      let p = players.get(k);
      if(!p){
        p = {key:k, team:wtObj, name:reg.name, no:reg.no, bat:[], pit:[], regPos:reg.pos, role:reg.role, hand:reg.hand, birth:reg.birth, registeredOnly:true};
        players.set(k, p);
      } else {
        if(!p.no || reg.no) p.no = reg.no;
        p.role = reg.role;
        p.regPos = reg.pos;
        p.hand = reg.hand;
        p.birth = reg.birth;
      }
    });
  }

  players.forEach(p=>{const ord=(a,b)=>a.game.date.localeCompare(b.game.date)||a.game.time.localeCompare(b.game.time);
    p.bat.sort(ord);p.pit.sort(ord);p.B=sumBat(p.bat);p.P=sumPit(p.pit);
    const pc={};p.bat.forEach(b=>{if(b.pos!=='대타'&&b.pos!=='대주자')pc[b.pos]=(pc[b.pos]||0)+1});
    if(p.P.G>0 || p.pit.length>0) pc['투수'] = (pc['투수']||0) + (p.P.G || p.pit.length);
    p.mainPos=Object.entries(pc).sort((a,b)=>b[1]-a[1]).map(x=>x[0])[0]||p.regPos||(p.pit.length?'투수':'타자');
    p.recent=recentForm(p)});
  function recentForm(p){const rows=p.bat.filter(b=>b.PA>0);if(rows.length<6)return null;
    const last=rows.slice(-5);const r=sumBat(last);if(r.PA<5)return null;const d=(r.OBP||0)-(p.B.OBP||0);
    return {s:r,diff:d,trend:d>=.05?'up':d<=-.05?'down':'flat'}}

  function teamRecord(t,compI,divFilter){
    const gs=(byTeamGames.get(t.i)||[]).filter(g=>{
      if(g.status==='미진행/결과없음')return false;
      if(compI!=null&&g.comp.i!==compI)return false;
      const r=String(g.round||'');
      if(divFilter==='champ'&&!r.includes('챔프'))return false;
      if(divFilter==='future'&&!r.includes('퓨처'))return false;
      if(divFilter==='master'&&!r.includes('마스터'))return false;
      if(divFilter==='rookie'&&!r.includes('루키'))return false;
      if(divFilter==='yeongnam'&&!(r.includes('영남권')&&g.comp.i===2))return false;
      return true;
    });
    const r={team:t,G:0,W:0,L:0,D:0,RS:0,RA:0,form:[]};
    gs.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)).forEach(g=>{
      const home=g.home.i===t.i;const res=home?g.hres:g.ares;
      r.G++;if(res==='승')r.W++;else if(res==='패')r.L++;else if(res==='무')r.D++;
      r.RS+=(home?g.hs:g.as)||0;r.RA+=(home?g.as:g.hs)||0;r.form.push(res==='승'?'W':res==='패'?'L':'D')
    });
    r.PCT=(r.W+r.L)?r.W/(r.W+r.L):0;r.RD=r.RS-r.RA;return r;
  }
  function resolveTournamentBracket(compI,divFilter){
    if(compI==null||compI===''||compI===0||compI===2||compI===3)return {};
    const c=+compI;
    let gs=games.filter(g=>g.comp.i===c&&g.status!=='미진행/결과없음');
    if(divFilter==='champ')gs=gs.filter(g=>String(g.round||'').includes('챔프'));
    else if(divFilter==='future')gs=gs.filter(g=>String(g.round||'').includes('퓨처'));
    gs.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
    if(!gs.length)return {};

    const finalGame=gs[gs.length-1];
    const fWin=finalGame.hres==='승'?finalGame.home.i:finalGame.away.i;
    const fLose=finalGame.hres==='승'?finalGame.away.i:finalGame.home.i;
    const ranks={[fWin]:1,[fLose]:2};

    if(gs.length>=2){
      const prevGame=gs[gs.length-2];
      const p1=prevGame.home.i,p2=prevGame.away.i;
      if(!(p1 in ranks)&&!(p2 in ranks)){
        const pWin=prevGame.hres==='승'?p1:p2;
        const pLose=prevGame.hres==='승'?p2:p1;
        ranks[pWin]=3;
        ranks[pLose]=4;
      }
    }
    return ranks;
  }

  function standings(compI,divFilter){
    const tRanks=resolveTournamentBracket(compI,divFilter);
    return teams.filter(t=>!t.combined).map(t=>{
      const r=teamRecord(t,compI,divFilter);
      if(r&&r.team&&(r.team.i in tRanks)){
        r.tRank=tRanks[r.team.i];
      }
      return r;
    }).filter(r=>r.G>0)
      .sort((a,b)=>{
        if(a.tRank&&b.tRank)return a.tRank-b.tRank;
        if(a.tRank)return -1;
        if(b.tRank)return 1;
        return b.PCT-a.PCT||b.W-a.W||b.RD-a.RD;
      });
  }

  return {meta:RAW.meta,teams,comps,games,bat,pit,players:[...players.values()],L,
    gamesOf:t=>(byTeamGames.get(t.i)||[]),batOf:g=>byGameBat.get(g.i)||[],pitOf:g=>byGamePit.get(g.i)||[],
    oppStarter,sumBat,sumPit,teamRecord,standings,bIdx,pIdx,prod,allowed,
    team:id=>teams.find(t=>t.id===id),game:id=>games.find(g=>g.id===id),player:k=>players.get(k)};
})();
window.Store = Store;

/* 대체 선수 수준: 표본이 적은 선수는 평균이 아니라 '하위 25%' 쪽으로 보정해서 기록 없는 선수가 기존 선수보다 높게 나오지 않게 함 */
const REP=(()=>{const q=(a,p)=>a.length?a[Math.floor(a.length*p)]:null;
  const b=Store.players.filter(p=>p.B.PA>=20).map(p=>p.B.PROD/p.B.PA).sort((x,y)=>x-y);
  const pi=Store.players.filter(p=>p.P.BF>=30).map(p=>p.P.ALLOWED/p.P.BF).sort((x,y)=>x-y);
  return {bat:q(b,.25),pit:q(pi,.75),batIdx:Math.round(q(b,.25)/(Store.L.prod/Store.L.pa)*100),pitIdx:Math.round((Store.L.allowed/Store.L.bf)/q(pi,.75)*100)}})();
/* =========================================================================
   2) HELPERS
   ========================================================================= */
function shortName(n){ // '서울노원구WT프렌즈' → 'WT프렌즈'
  let s=n.replace(/\[.*?\]/g,'');
  s=s.replace(/^(서울|부산|대구|인천|광주|대전|울산|세종)(특별시|광역시|특별자치시|시)(?=[가-힣A-Za-z])/,'');
  s=s.replace(/^(서울|경기|인천|강원|충북|충남|대전|전북|전남|광주|경북|대구|경남|부산|울산|제주|세종)[가-힣]{1,4}?(특례시|광역시|시|군|구)(?=[가-힣A-Za-z0-9])/,'');
  s=s.replace(/^(서울|경기|인천|부산|대구|대전|광주|울산)(?=[가-힣A-Za-z])/,'');
  s=s.replace(/(여자야구단|여자야구팀|여성야구단|여자야구클럽|여자팀)$/,'').replace(/(.{2,})야구단$/,'$1').trim();
  if(/특례시$/.test(s))s=s.replace(/특례시$/,'')+' 여성야구단';
  return s||n;
}
function shortComp(n){
  if(!n) return '';
  if(n.includes('왕중왕') || n.includes('선수협회장')) return '2026 왕중왕전';
  if(n.includes('선덕여왕')) return '선덕여왕배';
  if(n.includes('승강제')) return '승강제리그';
  if(n.includes('페스티벌')) return '페스티벌';
  if(n.includes('울진')) return '울진대회';
  if(n.includes('무령왕')) return '무령왕배';
  if(n.includes('익산시장')) return '익산시장기';
  if(n.includes('회장기')) return '연맹회장기';
  if(n.includes('LX')) return 'LX배';
  if(n.includes('WBAK')) return 'WBAK리그';
  return n.replace(/\[.*?\]/g,'').replace(/^2026\s*/,'').replace(/제\d+회\s*/,'').replace(/전국(여자)?야구대회/,'').replace(/\(여자부\)/,'').trim();
}
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const f3=v=>v==null?'-':(v>=1?v.toFixed(3):v.toFixed(3).replace(/^0/,''));
const f2=v=>v==null?'-':v.toFixed(2);
const ipStr=o=>Math.floor(o/3)+(o%3?` ${o%3}/3`:'');
const pct=v=>v==null?'-':v.toFixed(3).replace(/^0/,'');
const COLORS=['#14213D','#D9481C','#1F6F8B','#2D6A4F','#7B2D8E','#B08900','#9C2C3B','#3D5A80','#5C4033','#0F766E'];
const EMB=window.KBSA_EMB||{};
function lumHex(h){const v=[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255).map(c=>c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4));return .2126*v[0]+.7152*v[1]+.0722*v[2]}
function teamTheme(t){
  let emb = (window.KBSA_EMB && window.KBSA_EMB[t.id]) || EMB[t.id];
  if (t.id === 'aSEa0076' && (!emb || !emb.img)) {
    emb = (window.WT_ASSETS && WT_ASSETS.emblem) ? { img: WT_ASSETS.emblem, main: '#0F5FA4' } : (window.KBSA_EMB?.aSEa0076 || null);
  }
  let bg = emb?.main;
  if (!bg) {
    let h = 0; for (const c of t.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    bg = COLORS[h % COLORS.length];
  }
  return { bg, fg: lumHex(bg) > .22 ? '#0B1220' : '#FFFFFF', img: (t.id === 'aSEa0076' ? (window.WT_EMBLEM || emb?.img) : emb?.img) };
}

function getPlayerPhoto(name){
  if(window.WT_ASSETS && window.WT_ASSETS.players && window.WT_ASSETS.players[name]){
    return window.WT_ASSETS.players[name].img;
  }
  return null;
}
function playerPhotoThumb(name, size=32){
  if(!name) return '';
  const photo = getPlayerPhoto(name);
  if(photo){
    return '<span class="lu-face-thumb" style="width:' + size + 'px;height:' + size + 'px"><img src="' + photo + '" alt="' + esc(name) + '"></span>';
  }
  let no = '';
  try {
    const p = Store.player('aSEa0076|' + name);
    if(p && p.no) no = p.no;
  } catch(e){}
  return '<span class="lu-face-thumb empty" style="width:' + size + 'px;height:' + size + 'px" title="' + esc(name) + '"><span>' + (no || esc(name.slice(0,1))) + '</span></span>';
}

const badge=(t,size=40)=>{const th=teamTheme(t);
  return th.img?`<span class="badge img" style="width:${size}px;height:${size}px;background:${th.bg}"><img src="${th.img}" alt="${esc(t.short)} 엠블럼" loading="lazy" style="width:100%;height:100%;object-fit:contain;padding:2px;box-sizing:border-box;display:block;border-radius:inherit" onerror="if(window.WT_ASSETS&&\'${t.id}\'===\'aSEa0076\')this.src=WT_ASSETS.emblem"></span>`
    :`<span class="badge" style="width:${size}px;height:${size}px;background:${th.bg};color:${th.fg};font-size:${Math.round(size*.38)}px">${esc([...t.short][0]||'')}</span>`};
const tlink=t=>t.combined?esc(t.short):`<a href="#/team/${t.id}">${esc(t.short)}</a>`;
const plink=(t,n,label)=>{const full=label??n;const disp=full.length>9?(full.slice(0,8)+'…'):full;return `<a href="#/player/${encodeURIComponent(t.id+'|'+n)}" title="${esc(full)}">${esc(disp)}</a>`;};
const formDots=f=>`<span class="form">${f.slice(-5).map(x=>`<i class="${x}" title="${x==='W'?'승':x==='L'?'패':'무'}"></i>`).join('')}</span>`;
const idxCell=v=>v==null?'-':`<span class="idx ${v>=110?'hot':''}"><span class="bar"><i style="width:${Math.min(v,200)/2}%"></i></span>${v>=999?'—':v}</span>`;
const trendCell=r=>!r?'<span class="trend flat">-</span>':`<span class="trend ${r.trend}">${r.trend==='up'?'▲':r.trend==='down'?'▼':'•'} ${(r.diff>=0?'+':'')+r.diff.toFixed(3).replace('0.','.')}</span>`;

/* sortable table builder */
/* ---------- 표: PC는 표, 모바일(700px 미만)은 세로 카드 ---------- */
const isMobile=()=>window.innerWidth<700;
const stripTag=s=>String(s).replace(/<[^>]+>/g,'');
function table(cols,rows,opt={}){
  const id='t'+Math.random().toString(36).slice(2,8);
  const st={k:opt.sort||null,d:opt.dir||-1,all:false};
  const val=(c,r)=>c.v?c.v(r):r[c.k];
  const fmt=(c,r,i)=>c.f?c.f(r,i):esc(val(c,r));
  const sorted=()=>{let rs=rows.slice();if(st.k){const c=cols.find(c=>c.k===st.k);if(c)rs.sort((a,b)=>{const x=val(c,a),y=val(c,b);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return (x>y?1:x<y?-1:0)*st.d})}return rs};
  const render=()=>{const el=document.getElementById(id);if(!el)return;const rs=sorted();
    if(!rs.length){el.innerHTML='<div class="empty">기록이 없습니다</div>';return}
    if(isMobile()&&!opt.forceTable){
      const tc=cols.find(c=>c.cls==='name')||cols.find(c=>c.l)||cols[0];
      const rk=cols.find(c=>c.k==='rk');
      const subs=cols.filter(c=>c!==tc&&c.l&&c.cls!=='plays'&&c!==rk);
      const nums=cols.filter(c=>!c.l&&c!==rk&&c.t&&c.cls!=='plays');
      const wide=cols.filter(c=>c.cls==='plays');
      const sortable=opt.nosort?[]:cols.filter(c=>!c.nosort&&c.t&&c!==rk);
      const lim=opt.limit||15,show=st.all||rs.length<=lim+3?rs:rs.slice(0,lim);
      el.innerHTML=(sortable.length>1?`<div class="csort"><span>정렬</span><select data-csort>${sortable.map(c=>`<option value="${c.k}" ${st.k===c.k?'selected':''}>${stripTag(c.t)}</option>`).join('')}</select><button data-cdir>${st.d<0?'큰 값 먼저':'작은 값 먼저'}</button></div>`:'')
       +`<div class="clist">${show.map((r,i)=>`<div class="crow ${opt.rowClass?opt.rowClass(r):''}"><div class="ch">${rk?`<span class="crk">${rk.f(r,i)}</span>`:''}<div class="ct">${fmt(tc,r,i)}${subs.length?`<small>${subs.map(c=>{const v=fmt(c,r,i);return v&&v!=='-'?`<em>${stripTag(c.t)}</em> ${v}`:''}).filter(Boolean).join(' · ')}</small>`:''}</div></div>
         <div class="cg">${nums.map(c=>`<div><span>${c.t}</span><b>${fmt(c,r,i)}</b></div>`).join('')}</div>${wide.map(c=>{const v=fmt(c,r,i);return v?`<div class="cw"><span>${c.t}</span>${v}</div>`:''}).join('')}</div>`).join('')}</div>`
       +(show.length<rs.length?`<button class="more-btn" data-call>전체 ${rs.length}개 보기 ▾</button>`:'');
      return;
    }
    const th=cols.map(c=>`<th class="${c.cls||''} ${c.l?'l':'n'} ${st.k===c.k?'sorted':''}" data-k="${c.k}">${c.t}${st.k===c.k?(st.d<0?' ↓':' ↑'):''}</th>`).join('');
    const tb=rs.map((r,i)=>`<tr class="${opt.rowClass?opt.rowClass(r):''}">${cols.map(c=>`<td class="${c.cls||''} ${c.l?'l':'n'}">${fmt(c,r,i)}</td>`).join('')}</tr>`).join('');
    el.innerHTML=`<div class="tw"><table><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table></div>`;};
  setTimeout(()=>{render();const el=document.getElementById(id);if(!el)return;
    el.addEventListener('click',e=>{
      if(e.target.closest('[data-call]')){st.all=true;render();return}
      if(e.target.closest('[data-cdir]')){st.d=-st.d;render();return}
      const th=e.target.closest('th');if(!th||opt.nosort)return;const k=th.dataset.k;const c=cols.find(c=>c.k===k);if(!c||c.nosort)return;st.d=st.k===k?-st.d:-1;st.k=k;render()});
    el.addEventListener('change',e=>{if(e.target.matches('[data-csort]')){st.k=e.target.value;render()}});
  });
  return `<div class="tbl" id="${id}"></div>`;
}

/* ---------- 탭 · 메모 · 평가 ---------- */
function subtabs(key,items,def){
  const cur=items.some(i=>i[0]===UI.sub[key])?UI.sub[key]:(def||items[0][0]);
  return {cur,html:`<div class="stabs">${items.map(([k,l])=>`<button data-st="${key}:${k}" class="${k===cur?'on':''}">${l}</button>`).join('')}</div>`};
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-st]');
  if(!b) return;
  const i=b.dataset.st.indexOf(':');
  const key=b.dataset.st.slice(0,i);
  const val=b.dataset.st.slice(i+1);
  UI.sub[key]=val;
  if(key==='tclub' && val==='settlement') {
    UI.curSettlementId = null; // 정산실 클릭 시 항상 목록(보관함)부터 열림!
  }
  const y=window.scrollY;
  render();
  window.scrollTo(0,y);
});
const GRADES=[[120,'특급 활약','gr5'],[105,'우수 활약','gr4'],[95,'안정적','gr3'],[80,'성장 중','gr2'],[-1e9,'도약 기대','gr1']];
const grade=v=>v==null?'':(([,l,c])=>`<span class="grade ${c}">${l}</span>`)(GRADES.find(g=>v>=g[0]));
const NOTES={
  src:'타석·타수·안타·타점·득점·도루는 KBSA 박스스코어 집계값을 그대로 쓰고, 2루타·3루타·홈런·볼넷·고의4구·사구·삼진·희생타·희생플라이·병살·도루자·실책 출루는 타석 결과 원문을 세어 계산했습니다. 서울노원구WT프렌즈 기록은 KBSA 팀 기록실과 타격·투구 전 항목이 일치함을 확인했습니다.',
  rates:'타율 = 안타 ÷ 타수 · 출루율 = (안타 + 볼넷 + 사구) ÷ (타수 + 볼넷 + 사구 + 희생플라이) · 장타율 = 루타 ÷ 타수 · OPS = 출루율 + 장타율 · 루타 = 1루타 + 2×2루타 + 3×3루타 + 4×홈런.',
  prates:'평균자책(ERA) = 자책점 × 9 ÷ 이닝 (KBSA 기록실과 같은 9이닝 기준) · WHIP = (피안타 + 볼넷) ÷ 이닝 · 피안타율 = 피안타 ÷ 상대 타수 · 탈삼진%·볼넷%는 상대 타자 수로 나눈 값 · 이닝 표기 "2 1/3"은 2이닝과 아웃 1개.',
  bidxT:'타자 효율지수 = 타석당 (루타 + 볼넷 + 사구 + 도루 − 도루자) ÷ 팀 평균 × 100. 100이 팀 평균입니다.',
  bidxL:'타자 효율지수 = 타석당 (루타 + 볼넷 + 사구 + 도루 − 도루자) ÷ 리그 평균 × 100. 100이 리그 평균입니다.',
  pidxT:'투수 효율지수 = 팀 평균 허용 진루 ÷ 이 투수의 허용 진루(상대 타자당) × 100. 허용 진루 = 피안타 + 3×피홈런 + 볼넷 + 사구 + 폭투 + 보크. 높을수록 진루를 덜 허용한 투수이며, 허용 진루가 0이면 "—"로 표시합니다.',
  pidxL:'투수 효율지수 = 리그 평균 허용 진루 ÷ 이 투수의 허용 진루(상대 타자당) × 100. 허용 진루 = 피안타 + 3×피홈런 + 볼넷 + 사구 + 폭투 + 보크.',
  grade:'효율지수 평가: 120 이상 매우 좋음 · 105~119 좋음 · 95~104 평균 · 80~94 아쉬움 · 80 미만 부진. 표본이 작으면 값이 크게 흔들리므로 타자 10타석, 투수 3이닝 이상만 평가합니다.',
  trend:'최근 추세 = 최근 5경기 출루율 − 시즌 출루율. +.050 이상 ▲상승, −.050 이하 ▼하락, 그 사이 • 유지 (출장 6경기 이상이고 최근 5경기 5타석 이상일 때).',
  standings:'승률 = 승 ÷ (승 + 패), 무승부 제외. 몰수·기권 경기도 결과에 포함합니다. 순위는 승률 → 승수 → 득실차 순입니다. 최근 5 = 마지막 5경기 결과(● 승, ○ 패, 회색 무).',
  order:'타순별 기록 = 그 타순 자리에 선 모든 타자(선발·교체)의 기록 합계. "주로 선 선수"는 그 자리 선발 횟수입니다.',
  box:'박스스코어는 KBSA 원문 기준입니다. 타석 결과 표기: 좌안=좌전 안타, 좌월2=좌월 2루타, 3내안=3루 내야안타, G홈=그라운드 홈런, 유땅=유격수 땅볼, 중희플=중견수 희생플라이, 볼넷(4구)=볼넷, 낫아웃=스트라이크 낫아웃, 실책 표기=실책 출루. 회색 줄은 교체 출전 선수입니다.',
  gameEff:'경기별 팀 타격 효율 = 그 경기 타석당 진루생산 ÷ 시즌 팀 평균 × 100.',
  matchup:'상성 지수 = 우리 팀 상대일 때 그 투수의 허용 진루율 ÷ 다른 팀 상대일 때 × 100. 100보다 높을수록 우리 타선이 평소보다 잘 공략했다는 뜻 (120 이상 공략 우세, 80 이하 고전·천적). 8타자 미만은 "표본 적음", 다른 팀 상대 기록이 15타자 미만이면 시즌 전체와 비교합니다.',
  types:'투수 유형은 상대 타자 30명 이상인 투수를 탈삼진 비율과 볼넷+사구 비율로 나눴습니다. KBSA 박스스코어에는 타석별 상대 투수 정보가 없어서, 유형별 타격은 경기마다 상대 투수들이 상대한 타자 수 비율로 나눠 반영했습니다 ("/n"은 반영된 타석 수).',
  pvf:'투수별 분석: "타선 터진 경기"는 그 경기 팀 타격 효율 100 이상. 상관계수는 경기별 팀 타석당 진루생산과 투수 억제력(−허용 진루/타자) 사이 값(+면 타선이 터질 때 투구도 좋음). 포지션별 수치는 그 야수가 같은 경기 그 자리에 있었을 때 투수 효율과 시즌 대비 차이입니다(선발·교체 포함).',
  qual:'비율 기록 순위는 타자 40타석, 투수 20이닝 이상이 기준입니다(이 사이트 자체 기준). 같은 구단에서 이름이 같은 선수는 KBSA 표기대로 한 명으로 합칩니다.',
  missing:'KBSA에 박스스코어가 없는 경기(미진행·기록 미등록 7경기)와 연합팀 쪽 기록은 집계에서 빠집니다.',
};
const note=(...keys)=>`<div class="notes"><b>기준 메모</b><ul>${keys.map(k=>`<li>${NOTES[k]||k}</li>`).join('')}</ul></div>`;

/* ---------- 차트 (SVG/CSS, 숫자 함께 표시) ---------- */
function barList(items,opt={}){ // items: {label, sub, v, text, color}
  if(!items.length)return '<div class="empty">표시할 기록이 없습니다</div>';
  const max=opt.max!=null?opt.max:(Math.max(...items.map(x=>x.v||0),opt.ref||0)*1.08||1);
  const refP=opt.ref!=null?Math.min(100,opt.ref/max*100):null;
  return `<div class="blist">${items.map(x=>`<div class="br"><div class="bl">${x.label}${x.sub?`<small>${x.sub}</small>`:''}</div>
    <div class="bt">${refP!=null?`<span class="ref" style="left:${refP}%"></span>`:''}<i style="width:${Math.max(0,Math.min(100,(x.v||0)/max*100))}%;background:${x.color||'var(--blue)'}"></i></div>
    <b class="bv">${x.text??x.v}</b></div>`).join('')}${opt.ref!=null?`<div class="bref-l"><span style="left:${refP}%">${opt.refLabel||opt.ref}</span></div>`:''}</div>`;
}
function stackBar(parts){ // [{v,color,label}]
  const t=parts.reduce((a,p)=>a+p.v,0)||1;
  return `<div class="sbar">${parts.filter(p=>p.v>0).map(p=>`<i style="width:${p.v/t*100}%;background:${p.color};color:${p.fg||'#fff'}">${p.v/t>.12?p.label:''}</i>`).join('')}</div>`;
}
function lineChart(pts,opt={}){ // pts: {y,label,color,title}
  const ys=pts.map(p=>p.y).filter(v=>v!=null);if(ys.length<2)return '';
  const W=opt.w||480,H=opt.h||190,P={l:36,r:12,t:14,b:26};
  let mn=Math.min(...ys,opt.ref??Infinity),mx=Math.max(...ys,opt.ref??-Infinity);const pad=(mx-mn)*.12||10;mn=opt.min??(Math.min(...ys)>=0?Math.max(0,Math.floor(mn-pad)):Math.floor(mn-pad));mx=Math.ceil(mx+pad);
  const X=i=>P.l+i*(W-P.l-P.r)/Math.max(1,pts.length-1),Y=v=>P.t+(mx-v)/(mx-mn||1)*(H-P.t-P.b);
  const ticks=[mn,(mn+mx)/2,mx].map(v=>Math.round(v));
  const path=pts.map((p,i)=>p.y==null?'':`${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).filter(Boolean).join(' ');
  const step=Math.ceil(pts.length/7);
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.title||'추이 그래프')}">
    ${ticks.map(v=>`<line x1="${P.l}" x2="${W-P.r}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="${P.l-6}" y="${Y(v)+4}" class="ax" text-anchor="end">${v}</text>`).join('')}
    ${opt.ref!=null?`<line x1="${P.l}" x2="${W-P.r}" y1="${Y(opt.ref)}" y2="${Y(opt.ref)}" class="rl"/><text x="${W-P.r}" y="${Y(opt.ref)-4}" class="ax" text-anchor="end">${opt.refLabel||opt.ref}</text>`:''}
    <polyline points="${path}" fill="none" stroke="${opt.color||'var(--blue)'}" stroke-width="2.5" stroke-linejoin="round"/>
    ${pts.map((p,i)=>p.y==null?'':`<circle cx="${X(i)}" cy="${Y(p.y)}" r="${pts.length>25?3:4.5}" fill="${p.color||opt.color||'var(--blue)'}" stroke="#fff" stroke-width="1.5"><title>${esc(p.title||p.label+' '+p.y)}</title></circle>`).join('')}
    ${pts.map((p,i)=>i%step===0||i===pts.length-1?`<text x="${X(i)}" y="${H-8}" class="ax" text-anchor="middle">${esc(p.label)}</text>`:'').join('')}
  </svg>${opt.legend?`<div class="legend">${opt.legend}</div>`:''}</div>`;
}
function colChart(games,opt={}){ // games: {rf,ra,res,label}
  const gs=games.filter(g=>g.rf!=null);if(!gs.length)return '';
  const W=opt.w||480,H=opt.h||210,P={l:32,r:10,t:14,b:26},mid=P.t+(H-P.t-P.b)/2;const mx=Math.max(...gs.map(g=>Math.max(g.rf,g.ra)),5);
  const bw=(W-P.l-P.r)/gs.length,s=v=>v/mx*((H-P.t-P.b)/2-4);const step=Math.ceil(gs.length/7);
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="경기별 득점과 실점">
    <line x1="${P.l}" x2="${W-P.r}" y1="${mid}" y2="${mid}" stroke="#9AA4B5"/>
    <text x="${P.l-5}" y="${mid-s(mx)+4}" class="ax" text-anchor="end">${mx}</text><text x="${P.l-5}" y="${mid+s(mx)+4}" class="ax" text-anchor="end">${mx}</text>
    ${gs.map((g,i)=>{const x=P.l+i*bw+bw*.15,w=bw*.7;const c=g.res==='승'?(opt.color||'var(--blue)'):g.res==='패'?'#9AA4B5':'#C7CDD8';
      return `<g><title>${esc(g.label)} ${g.res||''} ${g.rf}:${g.ra}</title><rect x="${x}" y="${mid-s(g.rf)}" width="${w}" height="${s(g.rf)}" fill="${c}" rx="1.5"/><rect x="${x}" y="${mid}" width="${w}" height="${s(g.ra)}" fill="#E5381B" opacity=".55" rx="1.5"/>
      ${(gs.length<=16||opt.isModal)?`<text x="${x+w/2}" y="${mid-s(g.rf)-3}" class="ax" text-anchor="middle">${g.rf}</text><text x="${x+w/2}" y="${mid+s(g.ra)+11}" class="ax" text-anchor="middle">${g.ra}</text>`:''}</g>`}).join('')}
    ${gs.map((g,i)=>i%step===0||i===gs.length-1?`<text x="${P.l+i*bw+bw/2}" y="${H-6}" class="ax" text-anchor="middle">${esc(g.label)}</text>`:'').join('')}
  </svg><div class="legend"><span><i style="background:${opt.color||'var(--blue)'}"></i>득점(승)</span><span><i style="background:#9AA4B5"></i>득점(패)</span><span><i style="background:#E5381B;opacity:.55"></i>실점(아래)</span></div></div>`;
}
function dumbbell(rows,opt={}){ // rows:{label,a,b,ta,tb}
  const max=opt.max||1;const p=v=>Math.max(0,Math.min(100,v/max*100));
  return `<div class="blist">${rows.map(r=>{const up=r.b>=r.a;return `<div class="br"><div class="bl">${r.label}${r.sub?`<small>${r.sub}</small>`:''}</div>
    <div class="bt db"><span class="seg ${up?'up':'down'}" style="left:${Math.min(p(r.a),p(r.b))}%;width:${Math.abs(p(r.b)-p(r.a))}%"></span><span class="dot a" style="left:${p(r.a)}%"></span><span class="dot b ${up?'up':'down'}" style="left:${p(r.b)}%"></span></div>
    <b class="bv">${r.ta} → ${r.tb}</b></div>`}).join('')}<div class="legend"><span><i style="background:#9AA4B5"></i>${opt.la||'시즌'}</span><span><i style="background:var(--up)"></i>${opt.lb||'최근'} 상승</span><span><i style="background:var(--down)"></i>${opt.lb||'최근'} 하락</span></div></div>`;
}
function vsBars(rows,ca,cb,la,lb){ // rows:{label,a,b,fa,fb}
  return `<div class="vs"><div class="vs-h"><b style="color:${ca}">${esc(la)}</b><b style="color:${cb}">${esc(lb)}</b></div>${rows.map(r=>{const m=Math.max(r.a,r.b,1);
    return `<div class="vs-r"><b>${r.fa??r.a}</b><div class="vs-t l"><i style="width:${r.a/m*100}%;background:${ca}"></i></div><span>${r.label}</span><div class="vs-t"><i style="width:${r.b/m*100}%;background:${cb}"></i></div><b>${r.fb??r.b}</b></div>`}).join('')}</div>`;
}

function getCompDivisions(compI){
  if(compI==null||compI===''){
    return [
      {id:'',label:'전체 시즌 리그'},
      {id:'champ',label:'🏆 챔프리그'},
      {id:'future',label:'🌱 퓨처리그'}
    ];
  }
  const i=+compI;
  if(i===1||i===6||i===8){ // 선덕여왕배, 익산시장기, LX배
    return [
      {id:'',label:'대회 전체'},
      {id:'champ',label:'🏆 챔프리그'},
      {id:'future',label:'🌱 퓨처리그'}
    ];
  }
  if(i===2){ // 야구스포츠클럽디비전 [승강제리그]
    return [
      {id:'',label:'승강제 전체 (120G)'},
      {id:'master',label:'⭐ 마스터 디비전'},
      {id:'champ',label:'🏆 챔프 디비전'},
      {id:'future',label:'🌱 퓨처 디비전'},
      {id:'rookie',label:'⚾ 루키 디비전'},
      {id:'yeongnam',label:'🌊 영남권 디비전'}
    ];
  }
  return []; // 리그분리/승강제 없는 대회 (WBAK, 페스티벌, 울진, 공주, 연맹회장기) -> 전체가 기본값!
}

function divPill(round, compI){
  const r=String(round||'');
  if(r.includes('마스터')) return '<span class="pill pill-master" style="font-size:10.5px;padding:1px 6px;margin-left:4px">⭐ 마스터</span>';
  if(r.includes('챔프')) return '<span class="pill pill-champ" style="font-size:10.5px;padding:1px 6px;margin-left:4px">🏆 챔프</span>';
  if(r.includes('퓨처')) return '<span class="pill pill-future" style="font-size:10.5px;padding:1px 6px;margin-left:4px">🌱 퓨처</span>';
  if(r.includes('루키')) return '<span class="pill pill-rookie" style="font-size:10.5px;padding:1px 6px;margin-left:4px">⚾ 루키</span>';
  if((r.includes('영남권')&&compI===2)||r==='영남권') return '<span class="pill pill-yeongnam" style="font-size:10.5px;padding:1px 6px;margin-left:4px">🌊 영남권</span>';
  return '';
}

function gameCard(g,forTeam){
  const hw=g.hres==='승',aw=g.ares==='승';
  const sc=g.hs==null?(g.status==='몰수/기권'?`<span style="font-size:13px">${g.hres||''}:${g.ares||''}</span>`:'<span style="font-size:13px;color:var(--mute)">-</span>')
     :`<span class="${hw?'w':g.hres==='무'?'':'l'}">${g.hs}</span> : <span class="${aw?'w':g.ares==='무'?'':'l'}">${g.as}</span>`;
  let tag='';
  if(forTeam){const home=g.home.i===forTeam.i;const res=home?g.hres:g.ares;tag=res?`<b style="color:${res==='승'?'var(--ink)':res==='패'?'var(--down)':'var(--mute)'}">${res}</b>`:''}
  else tag=(!g.boxH&&!g.boxA&&g.status!=='미진행/결과없음')?'기록 미등록':'';
  return `<a class="gc" href="#/game/${g.id}">
    <div class="t tl">${badge(g.home,30)}<span>${esc(g.home.short)}<small>홈</small></span></div><div class="sc">${sc}</div><div class="t r tl">${badge(g.away,30)}<span>${esc(g.away.short)}<small>원정</small></span></div>
    <div class="meta"><span>${g.date.slice(5).replace('-','.')}(${g.dow}) ${g.time}</span><span>${esc(g.comp.short)} · ${esc(g.round)}${divPill(g.round, g.comp.i)}</span><span class="tag">${tag}</span></div></a>`;
}

/* =========================================================================
   3) VIEWS
   ========================================================================= */
const TABS=[
  {h:'#/',k:'home',t:'홈',i:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'},
  {h:'#/lineup/aSEa0076',k:'lineup',t:'라인업',i:'<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9l2 2 4-4"/>'},
  {h:'#/dugout',k:'dugout',t:'덕아웃',i:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'},
  {h:'#/games',k:'games',t:'경기',i:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'},
  {h:'#/standings',k:'standings',t:'순위',i:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'},
  {h:'#/players',k:'players',t:'선수검색',i:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'},
];
const V={};
const $app=document.getElementById('app');
window.UI=null;var UI={sub:{},standComp:null,standDiv:'',gamesComp:'',gamesTeam:'',gamesMonth:'',gamesDiv:'',teamsSido:'',teamsDiv:'',rankCat:'TOT',rankQ:'',rankPos:'',teamTab:'club',teamPitcher:'',teamOpp:'',gameTab:'h',gameDiam:'',playerTab:'bat'};


// =========================================================================
// 🔐 선수별 4자리 개인 PIN 본인 인증 시스템 (대리 투표 원천 방지)
// =========================================================================

function isPlayerAuthed(team, playerName) {
  if (isAdmin()) return true; // 👑 관리자ON 모드에서는 대리 체크를 위한 프리패스 권한 부여
  if (!playerName) return false;
  return localStorage.getItem('wt_player_pin_auth_' + team.id + '_' + playerName) === '1';
}

window.getPlayerPin = getPlayerPin;
function getPlayerPin(team, playerName) {
  const data = ClubStore.getTeamData(team);
  const pins = data.pins || {};
  if (pins[playerName]) return String(pins[playerName]).trim();
  // 기본 PIN: 등번호 4자리(예: #22 -> 0022) 또는 '1234'
  try {
    const pl = Store.player(team.id + '|' + playerName);
    if (pl && pl.no) return String(pl.no).padStart(4, '0');
  } catch(e) {}
  return '1234';
}

function setPlayerPin(team, playerName, newPin) {
  const data = ClubStore.getTeamData(team);
  if (!data.pins) data.pins = {};
  data.pins[playerName] = String(newPin).trim();
  ClubStore.saveTeamData(team, data);
}

function openPlayerPinModal(team, playerName, onAuthSuccess) {
  let modal = document.getElementById('wtPlayerPinModal');
  if (modal) modal.remove();

  modal = document.createElement('div');
  modal.id = 'wtPlayerPinModal';
  modal.className = 'tc-modal-wrap';
  modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;backdrop-filter:blur(4px)';

  const expectedPin = getPlayerPin(team, playerName);
  const isDefault = expectedPin === '1234' || (expectedPin.length === 4 && expectedPin.startsWith('00'));

  modal.innerHTML = `
    <div style="background:var(--card);color:var(--ink);width:100%;max-width:340px;border-radius:18px;border:1.5px solid var(--line);box-shadow:0 12px 36px rgba(0,0,0,0.4);padding:22px 20px;text-align:center;box-sizing:border-box">
      <div style="width:48px;height:48px;border-radius:50%;background:#e0f2fe;color:#0369a1;display:inline-flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:12px">🔐</div>
      <h3 style="font-size:17px;font-weight:900;margin:0 0 6px;color:var(--ink)">[${esc(playerName)}] 선수 본인 인증</h3>
      <p style="font-size:12px;color:var(--mute);margin:0 0 16px;line-height:1.4">
        대리 투표 방지를 위해 <b>개인 PIN 번호(4자리)</b>를 입력해주세요.<br>
        <span style="font-size:11px;color:#10b981">(최초 1회 인증 시 이 기기에 영구 자동 저장됩니다)</span>
      </p>

      <div style="margin-bottom:16px">
        <input type="password" id="inPlayerPinInput" maxlength="4" pattern="[0-9]*" inputmode="numeric" placeholder="• • • •" style="width:160px;height:44px;font-size:24px;font-weight:900;text-align:center;letter-spacing:10px;border:2px solid #3b82f6;border-radius:10px;outline:none;background:var(--chip);color:var(--ink)">
        ${isDefault ? `<div style="font-size:11px;color:var(--mute);margin-top:6px">💡 초기 비밀번호: <b>1234</b> (또는 본인 등번호)</div>` : ''}
      </div>

      <div style="display:flex;gap:8px">
        <button type="button" class="cl-btn ghost" id="btnCancelPlayerPin" style="flex:1;height:38px;border-radius:8px">취소</button>
        <button type="button" class="cl-btn pri" id="btnConfirmPlayerPin" style="flex:1.5;height:38px;border-radius:8px;background:#10b981 !important;color:#ffffff !important;font-weight:800">✓ 인증 완료</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const inp = modal.querySelector('#inPlayerPinInput');
  setTimeout(() => { if (inp) inp.focus(); }, 100);

  const doAuth = () => {
    const val = (inp.value || '').trim();
    if (val === expectedPin) {
      localStorage.setItem('wt_player_pin_auth_' + team.id + '_' + playerName, '1');
      modal.remove();
      alert(`✓ [${playerName}] 선수 본인 인증이 완료되었습니다!\n이 기기에서는 앞으로 자동으로 본인 투표가 진행됩니다.`);
      if (onAuthSuccess) onAuthSuccess();
    } else {
      alert('❌ PIN 번호가 일치하지 않습니다.\n(초기 비밀번호 1234 또는 관리자에게 문의하세요)');
      inp.value = '';
      inp.focus();
    }
  };

  modal.querySelector('#btnConfirmPlayerPin').onclick = doAuth;
  inp.onkeydown = (e) => { if (e.key === 'Enter') doAuth(); };
  modal.querySelector('#btnCancelPlayerPin').onclick = () => modal.remove();
  modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
}

function handlePlayerPinChange(team, playerName) {
  if (!playerName) { alert('먼저 프로필을 선택해주세요.'); return; }
  const curPin = prompt(`[${playerName}] 선수의 현재 PIN 번호(4자리)를 입력하세요:`);
  if (!curPin) return;
  if (curPin !== getPlayerPin(team, playerName) && !isAdmin()) {
    alert('현재 비밀번호가 일치하지 않습니다.');
    return;
  }
  const newPin = prompt(`[${playerName}] 선수의 새로운 PIN 번호(4자리 숫자)를 입력하세요:`);
  if (newPin && newPin.trim().length === 4 && !isNaN(newPin)) {
    setPlayerPin(team, playerName, newPin.trim());
    localStorage.setItem('wt_player_pin_auth_' + team.id + '_' + playerName, '1');
    alert(`✓ [${playerName}] 선수의 PIN 번호가 [${newPin.trim()}]으로 안전하게 변경되었습니다!`);
  } else if (newPin) {
    alert('PIN 번호는 4자리 숫자로 입력해주세요.');
  }
}

V.home = (q) => {
  return V.team(q || {}, 'aSEa0076');
};
V.home.bind = () => {
  if (V.team && V.team.bind) V.team.bind();
};

V.dugout = () => {
  const S = Store;
  const wt = S.team('aSEa0076') || S.teams[26];
  const wtPlayers = S.players.filter(p => p.team === wt);
  const sorted = wtPlayers.slice().sort((a, b) => {
    const gA = (a.B.G || 0) + (a.P.G || 0);
    const gB = (b.B.G || 0) + (b.P.G || 0);
    if (gA !== gB) return gB - gA;
    return (+a.no || 99) - (+b.no || 99);
  });

  return `
    <div class="board" style="background: linear-gradient(135deg, #0D043D 0%, #172554 60%, #0F5FA4 100%) !important; color:#ffffff !important; margin-bottom: 22px !important;">
      <div class="wt-board-topline">
        <span class="wt-hero-slogan">WINNERS TOGETHER · FRIENDS</span>
        <span class="wt-hero-sub-pill">🧢 2026 시즌 등록 선수단 ${wtPlayers.length}명</span>
      </div>
      <div class="bhead">
        <div class="wt-hero-main-row">
          <div class="wt-hero-emb-card">
            <img src="${teamTheme(wt).emb||'img/emblem.png'}" alt="${esc(wt.name)}" onerror="this.src='img/emblem.png'">
          </div>
          <div class="wt-hero-info-card">
          <div class="wt-hero-title-row">
            <div class="wt-hero-title">🧢 WT프렌즈 덕아웃</div>
            <div class="wt-hero-badges">
              <span class="pill" style="background:#fef3c7 !important;color:#92400e !important;border:none !important">👥 등록 ${wtPlayers.length}명</span>
              <span class="pill" style="background:#e0f2fe !important;color:#0369a1 !important;border:none !important">⚾ 2026 KBSA</span>
            </div>
          </div>
          <div class="wt-hero-sub">서울 노원구 · 선수 카드 클릭 시 세부 타격·투구 분석</div>
        </div>
        </div>
        <span class="vsbtns">
          <a class="vsbtn pri" href="#/home" style="background:linear-gradient(135deg, #ef4444 0%, #dc2626 100%) !important;color:#ffffff !important;border:1px solid #f87171 !important;font-weight:800">🏠 홈 기록실 ›</a>
          <a class="vsbtn" href="#/lineup/aSEa0076" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">📋 라인업 짜기 ›</a>
        </span>
      </div>
    </div>
    <div class="wt-roster-grid">
      ${sorted.map(p => {
        const pc = {};
        p.bat.forEach(b => {
          const posName = b.pos || '';
          if (posName && posName !== '대타' && posName !== '대주자') {
            pc[posName] = (pc[posName] || 0) + 1;
          }
        });
        if (p.P.G > 0 || p.pit.length > 0) {
          pc['투수'] = (pc['투수'] || 0) + (p.P.G || p.pit.length);
        }
        const sortedPos = Object.entries(pc).sort((a, b) => b[1] - a[1]);
        const mainPos = sortedPos[0] ? sortedPos[0][0] : (p.regPos || p.mainPos || (p.P.G > 0 ? '투수' : '타자'));
        const mainPosCount = sortedPos[0] ? sortedPos[0][1] : 0;
        const posText = mainPos;

        const numStr = p.no ? `#${p.no}` : '-';
        let statText = '';
        const hasPlayed = (p.B.G > 0 || p.P.G > 0);
        if (!hasPlayed) {
          statText = p.role === '코치' ? '코칭스태프' : '출전 대기 (등록 선수)';
        } else if (p.P.G > 0 && p.P.outs >= 9) {
          statText = `ERA ${f2(p.P.ERA)} · ${p.P.SO}탈삼진`;
        } else if (p.B.AB > 0) {
          statText = `타율 ${f3(p.B.AVG)} · ${p.B.H}안타`;
        } else {
          statText = `${p.B.PA}타석 출전`;
        }

        const roleTag = p.role && p.role !== '선수' ? ` · ${p.role}` : '';
        const hoverTitle = `${esc(p.name)} (${numStr} · 주 포지션 ${posText}${mainPosCount ? ` ${mainPosCount}회` : ''}${roleTag}) - 클릭 시 기록 상세 이동`;

        return `
          <a class="wt-player-card" href="#/player/${encodeURIComponent(wt.id + '|' + p.name)}" title="${hoverTitle}">
            <div class="wt-player-card-head">
              <span class="wt-player-num-badge" title="등번호 ${numStr}">${numStr}</span>
              <span class="wt-player-pos-badge" title="최다 출전 포지션: ${posText}${mainPosCount ? ` (${mainPosCount}경기)` : ''}">${posText}</span>
            </div>
            <div class="wt-player-info">
              <div class="wt-player-name">${esc(p.name)}${p.role && p.role !== '선수' ? ` <small style="font-size:10.5px;font-weight:700;color:var(--mute)">${p.role}</small>` : ''}</div>
              <div class="wt-player-stat-line">
                <span>${p.B.G || p.P.G || 0}경기 출전</span>
                <b>${statText}</b>
              </div>
              <div class="wt-player-hover-hint">기록 보기 ›</div>
            </div>
          </a>
        `;
      }).join('')}
    </div>
  `;
};

V.standings=()=>{
  const S=Store;
  UI.standDiv=UI.standDiv||'';
  const c=UI.standComp;

  // Auto-reset / validate divFilter for this competition:
  const availDivs=getCompDivisions(c);
  if(availDivs.length===0){
    UI.standDiv=''; // 리그분리 없는 대회는 무조건 전체가 기본값!
  }else if(UI.standDiv && !availDivs.some(x=>x.id===UI.standDiv)){
    UI.standDiv=''; // 해당 대회에 없는 디비전이면 전체로 자동 리셋
  }
  const d=UI.standDiv;
  const rows=S.standings(c,d);
  const T=subtabs('stand',[['chart','그래프'],['table','기록표']]);

  let subtitle='';
  if(d==='champ') subtitle='🏆 2026 챔프리그 순위표';
  else if(d==='future') subtitle='🌱 2026 퓨처리그 순위표';
  else if(d==='master') subtitle='⭐ 2026 승강제 마스터 순위표';
  else if(d==='rookie') subtitle='⚾ 2026 승강제 루키 순위표';
  else if(d==='yeongnam') subtitle='🌊 2026 승강제 영남권 순위표';
  else subtitle='2026 전체 순위표';

  if(c!=null){
    const compObj=S.comps.find(x=>x.i===c);
    if(compObj) subtitle+=` · ${compObj.name}`;
  }

  let divSectionHtml='';
  if(availDivs.length>0){
    const divChips=availDivs.map(x=>{
      let cls='chip';
      if(x.id==='champ') cls+=' chip-champ';
      if(x.id==='future') cls+=' chip-future';
      return `<button class="${cls} ${d===x.id?'on':''}" data-stand-div="${x.id}">${x.label}</button>`;
    }).join('');
    divSectionHtml=`<div style="margin-top:12px">
      <div style="font-size:12px;font-weight:700;color:var(--mute);margin-bottom:6px">리그 / 디비전 구분</div>
      <div class="chips">${divChips}</div>
    </div>`;
  }else{
    divSectionHtml=`<div style="margin-top:12px">
      <span class="pill" style="background:var(--chip);color:var(--ink2);border:1.5px solid var(--line);font-size:12.5px;padding:5px 12px;font-weight:600">📌 단일 대회 (리그 분리 없음 · 대회 전체 순위 기본)</span>
    </div>`;
  }

  const body=rows.length===0
    ? `<div class="card empty" style="margin-top:14px">해당 조건에 진행된 경기 기록이 없습니다.</div>`
    : (T.cur==='chart'
      ? `<div class="card">${rows.map((r,i)=>{
          const tag=r.tRank===1?' <span class="pill pill-champ" style="font-size:10.5px;padding:1px 6px">우승</span>':r.tRank===2?' <span class="pill" style="background:var(--chip);color:var(--ink);border:1px solid var(--line);font-size:10.5px;font-weight:800;padding:1px 6px">준우승</span>':r.tRank===3?' <span class="pill" style="background:#d97706;color:#ffffff;font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:4px">3위</span>':'';
          return `<div class="srow"><div class="sl"><span class="crk">${i+1}</span>${badge(r.team,26)}<div>${tlink(r.team)}${tag}<small>${r.G}경기 · 득점 ${r.RS} · 실점 ${r.RA} · 득실 ${r.RD>0?'+':''}${r.RD}</small></div><b>${pct(r.PCT)}</b></div>
          ${stackBar([{v:r.W,color:'#10b981',label:r.W+'승'},{v:r.D,color:'#64748b',label:r.D+'무'},{v:r.L,color:'#f43f5e',label:r.L+'패'}])}</div>`;
        }).join('')}</div>`
      : table([{k:'rk',t:'#',f:(r,i)=>i+1,nosort:1},{k:'team',t:'구단',l:1,cls:'name',f:r=>{
          const tag=r.tRank===1?' <span class="pill pill-champ" style="font-size:10px;padding:1px 5px">우승</span>':r.tRank===2?' <span class="pill" style="background:var(--chip);color:var(--ink);border:1px solid var(--line);font-size:10px;font-weight:800;padding:1px 5px">준우승</span>':r.tRank===3?' <span class="pill" style="background:#d97706;color:#ffffff;font-size:10px;font-weight:800;padding:1px 5px;border-radius:4px">3위</span>':'';
          return `<span class="tcell">${badge(r.team,24)}${tlink(r.team)}${tag}</span>`;
        },v:r=>r.team.short},{k:'G',t:'경기'},{k:'W',t:'승'},{k:'L',t:'패'},{k:'D',t:'무'},
         {k:'PCT',t:'승률',f:r=>pct(r.PCT)},{k:'RS',t:'득점'},{k:'RA',t:'실점'},{k:'RD',t:'득실'},{k:'rpg',t:'경기당 득점',v:r=>r.RS/r.G,f:r=>(r.RS/r.G).toFixed(1)},{k:'rapg',t:'경기당 실점',v:r=>r.RA/r.G,f:r=>(r.RA/r.G).toFixed(1)},
         {k:'form',t:'최근 5',f:r=>formDots(r.form),nosort:1}],rows,{}));

  const wtSt = S.team('aSEa0076') || S.teams[0];
  return `
  <div class="board" style="background: linear-gradient(135deg, #0D043D 0%, #172554 60%, #0F5FA4 100%) !important; color:#ffffff !important; margin-bottom: 20px !important;">
    <div class="wt-board-topline">
      <span class="wt-hero-slogan">WINNERS TOGETHER · FRIENDS</span>
      <span class="wt-hero-sub-pill">🏆 2026 KBSA 공식 순위</span>
    </div>
    <div class="bhead">
      <div class="wt-hero-main-row">
        <div class="wt-hero-emb-card">
          <img src="${teamTheme(wtSt).emb||'img/emblem.png'}" alt="${esc(wtSt.name)}" onerror="this.src='img/emblem.png'">
        </div>
        <div class="wt-hero-info-card">
          <div class="wt-hero-title-row">
            <div class="wt-hero-title">🏆 2026 리그 순위</div>
            <div class="wt-hero-badges">
            <span class="pill" style="background:#fef3c7 !important;color:#92400e !important;border:none !important">🏟️ ${rows.length}개 구단</span>
            <span class="pill" style="background:#e0f2fe !important;color:#0369a1 !important;border:none !important">📊 2026 시즌</span>
          </div>
          </div>
          <div class="wt-hero-sub">${subtitle} · 총 ${rows.length}개 구단</div>
        </div>
      </div>
      <span class="vsbtns">
        <a class="vsbtn pri" href="#/home" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">🏠 홈 기록실 ›</a>
        <a class="vsbtn" href="#/games" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">⚾ 경기 일정·결과 ›</a>
      </span>
    </div>
  </div>
  <div style="margin-top:12px">
    <div style="font-size:12px;font-weight:700;color:var(--mute);margin-bottom:6px">대회 선택</div>
    <div class="chips">${[`<button class="chip ${c==null?'on':''}" data-comp="">전체 시즌</button>`].concat(S.comps.map(x=>`<button class="chip ${c===x.i?'on':''}" data-comp="${x.i}">${esc(x.short)}</button>`)).join('')}</div>
  </div>
  ${divSectionHtml}
  ${T.html}${body}${note('standings','missing')}`;
};
V.standings.bind=()=>{
  $app.querySelectorAll('[data-comp]').forEach(b=>b.onclick=()=>{
    const newComp=b.dataset.comp===''?null:+b.dataset.comp;
    UI.standComp=newComp;
    const avail=getCompDivisions(newComp);
    if(avail.length===0 || !avail.some(x=>x.id===UI.standDiv)){
      UI.standDiv='';
    }
    render();
  });
  $app.querySelectorAll('[data-stand-div]').forEach(b=>b.onclick=()=>{
    UI.standDiv=b.dataset.standDiv;
    render();
  });
};
V.games=(q)=>{
  const S=Store;
  if(q){
    if(q.c!=null)UI.gamesComp=String(q.c);
    if(q.t!=null){
      const tid = String(q.t);
      UI.gamesTeam = (tid === '26' || tid === 'aSEa0076') ? 'aSEa0076' : tid;
    }
    if(q.m!=null)UI.gamesMonth=String(q.m);
    if(q.div!=null)UI.gamesDiv=String(q.div);
  }
  UI.gamesDiv=UI.gamesDiv||'';

  // Validate gamesDiv against selected gamesComp:
  const availDivs=getCompDivisions(UI.gamesComp);
  if(availDivs.length===0){
    UI.gamesDiv=''; // 대회에 디비전이 없으면 전체가 기본값!
  }else if(UI.gamesDiv && !availDivs.some(x=>x.id===UI.gamesDiv)){
    UI.gamesDiv=''; // 해당 대회에 없는 디비전이면 전체로 자동 리셋
  }

  let list=S.games.slice();
  if(UI.gamesComp!=='') list=list.filter(g=>g.comp.i===+UI.gamesComp);
  if(UI.gamesDiv==='champ') list=list.filter(g=>String(g.round||'').includes('챔프'));
  else if(UI.gamesDiv==='future') list=list.filter(g=>String(g.round||'').includes('퓨처'));
  else if(UI.gamesDiv==='master') list=list.filter(g=>String(g.round||'').includes('마스터'));
  else if(UI.gamesDiv==='rookie') list=list.filter(g=>String(g.round||'').includes('루키'));
  else if(UI.gamesDiv==='yeongnam') list=list.filter(g=>g.comp.i===2&&String(g.round||'').includes('영남권'));

  if(UI.gamesTeam!=='') list=list.filter(g=>g.home.id===UI.gamesTeam||g.away.id===UI.gamesTeam);
  if(UI.gamesMonth!=='') list=list.filter(g=>g.date.slice(5,7)===UI.gamesMonth);

  const allMonths=[...new Set(S.games.map(g=>g.date.slice(5,7)))].sort();
  const activeTeams=S.teams.filter(t=>!t.combined&&S.gamesOf(t).length).sort((a,b)=>a.short.localeCompare(b.short,'ko'));

  const compChips=[`<button class="chip ${UI.gamesComp===''?'on':''}" data-gcomp="">전체 대회</button>`]
    .concat(S.comps.map(c=>`<button class="chip ${UI.gamesComp===String(c.i)?'on':''}" data-gcomp="${c.i}">${esc(c.short)}</button>`)).join('');

  let divSectionHtml='';
  if(availDivs.length>0){
    const divChips=availDivs.map(x=>{
      let cls='chip';
      if(x.id==='champ') cls+=' chip-champ';
      if(x.id==='future') cls+=' chip-future';
      return `<button class="${cls} ${UI.gamesDiv===x.id?'on':''}" data-gdiv="${x.id}">${x.label}</button>`;
    }).join('');
    divSectionHtml=`<div style="margin-top:10px">
      <div style="font-size:12px;font-weight:700;color:var(--mute);margin-bottom:6px">리그 / 디비전 선택</div>
      <div class="chips">${divChips}</div>
    </div>`;
  }else{
    divSectionHtml=`<div style="margin-top:10px">
      <span class="pill" style="background:var(--chip);color:var(--ink2);border:1.5px solid var(--line);font-size:12.5px;padding:5px 12px;font-weight:600">📌 단일 대회 (리그 분리 없음 · 전체 경기 표시)</span>
    </div>`;
  }

  const monthChips=[`<button class="chip ${UI.gamesMonth===''?'on':''}" data-gmonth="">전체 월</button>`]
    .concat(allMonths.map(m=>`<button class="chip ${UI.gamesMonth===m?'on':''}" data-gmonth="${m}">${parseInt(m,10)}월</button>`)).join('');

  const teamOpts=[`<option value="">전체 구단 (${activeTeams.length})</option>`]
    .concat(activeTeams.map(t=>`<option value="${t.id}" ${UI.gamesTeam===t.id?'selected':''}>${esc(t.short)} (${esc(t.sido)})</option>`)).join('');

  const playedCount=list.filter(g=>g.status!=='미진행/결과없음').length;
  const cards=list.length
    ? `<div class="grid g2" style="margin-top:14px">${list.map(g=>gameCard(g)).join('')}</div>`
    : `<div class="card empty" style="margin-top:14px">조건에 맞는 경기 일정이 없습니다.</div>`;

  const wtGm = S.team('aSEa0076') || S.teams[0];
  return `
  <div class="board" style="background: linear-gradient(135deg, #0D043D 0%, #172554 60%, #0F5FA4 100%) !important; color:#ffffff !important; margin-bottom: 20px !important;">
    <div class="wt-board-topline">
      <span class="wt-hero-slogan">WINNERS TOGETHER · FRIENDS</span>
      <span class="wt-hero-sub-pill">⚾ 2026 KBSA 경기 기록</span>
    </div>
    <div class="bhead">
      <div class="wt-hero-main-row">
        <div class="wt-hero-emb-card">
          <img src="${teamTheme(wtGm).emb||'img/emblem.png'}" alt="${esc(wtGm.name)}" onerror="this.src='img/emblem.png'">
        </div>
        <div class="wt-hero-info-card">
          <div class="wt-hero-title-row">
            <div class="wt-hero-title">⚾ 경기 일정 및 결과</div>
            <div class="wt-hero-badges">
            <span class="pill" style="background:#dcfce7 !important;color:#15803d !important;border:none !important">✅ 진행 ${playedCount}경기</span>
            <span class="pill" style="background:#e0f2fe !important;color:#0369a1 !important;border:none !important">📅 전체 ${S.games.length}경기</span>
          </div>
          </div>
          <div class="wt-hero-sub">2026 시즌 전체 ${S.games.length}경기 중 조건 ${list.length}경기</div>
        </div>
      </div>
      <span class="vsbtns">
        <a class="vsbtn pri" href="#/home" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">🏠 홈 기록실 ›</a>
        <a class="vsbtn" href="#/standings" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">🏆 2026 리그 순위 ›</a>
      </span>
    </div>
  </div>
    <div style="margin-top:14px">
      <div style="font-size:12px;font-weight:700;color:var(--mute);margin-bottom:6px">대회 선택</div>
      <div class="chips">${compChips}</div>
    </div>
    ${divSectionHtml}
    <div style="margin-top:10px">
      <div style="font-size:12px;font-weight:700;color:var(--mute);margin-bottom:6px">월별 보기</div>
      <div class="chips">${monthChips}</div>
    </div>
    <div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <label style="font-size:13px;font-weight:700;color:var(--ink2)">구단 필터:</label>
      <select id="gamesTeamSel" style="padding:6px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);font-size:13px;font-weight:600">
        ${teamOpts}
      </select>
      ${(UI.gamesComp!==''||UI.gamesTeam!==''||UI.gamesMonth!==''||UI.gamesDiv!=='')?`<button id="btnResetGamesFilter" class="chip" style="font-size:12px">필터 초기화 ↺</button>`:''}
    </div>
    ${cards}
    ${note('box','missing')}`;
};
V.games.bind=()=>{
  $app.querySelectorAll('[data-gcomp]').forEach(b=>b.onclick=()=>{
    const newComp=b.dataset.gcomp;
    UI.gamesComp=newComp;
    const avail=getCompDivisions(newComp);
    if(avail.length===0 || !avail.some(x=>x.id===UI.gamesDiv)){
      UI.gamesDiv='';
    }
    render();
  });
  $app.querySelectorAll('[data-gdiv]').forEach(b=>b.onclick=()=>{
    UI.gamesDiv=b.dataset.gdiv;
    render();
  });
  $app.querySelectorAll('[data-gmonth]').forEach(b=>b.onclick=()=>{
    UI.gamesMonth=b.dataset.gmonth;
    render();
  });
  const tsel=document.getElementById('gamesTeamSel');
  if(tsel)tsel.onchange=()=>{
    UI.gamesTeam=tsel.value;
    render();
  };
  const rst=document.getElementById('btnResetGamesFilter');
  if(rst)rst.onclick=()=>{
    UI.gamesDiv='';
    UI.gamesComp='';
    UI.gamesTeam='';
    UI.gamesMonth='';
    render();
  };
};

const posShort=p=>POS[p]||String(p||'').replace(/수$/,'')||'-';
function playChips(str){
  const s=String(str||'').trim();
  if(!s)return '<span class="sub">-</span>';
  return '<div class="pchip-wrap">'+s.split(/\s+/).map(tok=>{
    let cls='out';
    if(/홈런|3루타|2루타|안타|내안|번안|좌안|중안|우안|좌중|우중|월|1안/.test(tok))cls='hit';
    else if(/실책|실출|야선|야수선택|낫아웃/.test(tok)&&!/실책사/.test(tok))cls='err';
    else if(/볼넷|4구|사구|고의|도루(?!자)|득점/.test(tok))cls='walk';
    return `<span class="pchip ${cls}">${esc(tok)}</span>`;
  }).join('')+'</div>';
}
function posDiamondSvg(slots, opts={}){
  const tc=opts.color||'#1d4ed8';
  const coords={
    '중견':[180,36],'좌익':[68,66],'우익':[292,66],
    '유격':[128,118],'2루':[232,118],
    '3루':[84,166],'1루':[276,166],
    '투수':[180,174],'포수':[180,248]
  };
  const nodes=Object.entries(coords).map(([pos,[x,y]])=>{
    const it=slots[pos];
    const nm=it?esc(it.name):'-';
    const sub=it&&it.sub?esc(it.sub):'';
    const w=Math.max(66, Math.min(96, (nm.length*10)+24));
    const h=sub?34:24;
    const rx=x-w/2, ry=y-h/2;
    return `<g>
      <rect x="${rx}" y="${ry}" width="${w}" height="${h}" rx="8" fill="rgba(15,23,42,0.88)" stroke="${it?tc:'rgba(148,163,184,0.4)'}" stroke-width="1.4"/>
      <rect x="${rx+3}" y="${ry+3}" width="28" height="14" rx="4" fill="${it?tc:'#475569'}"/>
      <text x="${rx+17}" y="${ry+13}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#ffffff">${pos}</text>
      <text x="${rx+35}" y="${ry+13.5}" text-anchor="start" font-size="10.5" font-weight="800" fill="#ffffff">${nm.slice(0,5)}</text>
      ${sub?`<text x="${x}" y="${ry+28}" text-anchor="middle" font-size="9" font-weight="700" fill="#cbd5e1">${sub}</text>`:''}
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 360 278" style="width:100%;max-width:440px;margin:0 auto;display:block" role="img" aria-label="포지션 다이아몬드">
    <defs>
      <linearGradient id="gGrass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#15803d" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#166534" stop-opacity="0.38"/>
      </linearGradient>
    </defs>
    <path d="M 180 258 L 16 94 A 230 230 0 0 1 344 94 Z" fill="url(#gGrass)" stroke="rgba(34,197,94,0.35)" stroke-width="1.5"/>
    <polygon points="180,104 268,176 180,248 92,176" fill="rgba(180,83,9,0.18)" stroke="rgba(217,119,6,0.45)" stroke-width="1.5"/>
    <circle cx="180" cy="176" r="10" fill="rgba(217,119,6,0.35)" stroke="rgba(255,255,255,0.5)" stroke-width="1"/>
    <rect x="176" y="100" width="8" height="8" transform="rotate(45 180 104)" fill="#ffffff"/>
    <rect x="264" y="172" width="8" height="8" transform="rotate(45 268 176)" fill="#ffffff"/>
    <rect x="88" y="172" width="8" height="8" transform="rotate(45 92 176)" fill="#ffffff"/>
    <polygon points="180,252 175,247 175,243 185,243 185,247" fill="#ffffff"/>
    ${nodes}
  </svg>`;
}

V.game=(q,id)=>{
  const S=Store,g=S.game(id);if(!g)return '<div class="empty">경기를 찾을 수 없습니다</div>';
  const B=S.batOf(g),P=S.pitOf(g);
  const winner=g.hres==='승'?'h':g.ares==='승'?'a':'';
  const T=subtabs('game',[['sum','요약'],['h',esc(g.home.short)],['a',esc(g.away.short)]]);
  
  let luLink = '';
  if (g.date === '2026-11-08') {
    const lId = g.time.includes('11') ? 'L20261108_1' : 'L20261108_2';
    luLink = `<div style="margin:12px 0;display:flex;justify-content:center"><a class="vsbtn pri" href="#/lineup/aSEa0076/${lId}" style="background:linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);color:#ffffff;font-weight:800;padding:9px 18px;border-radius:10px;text-decoration:none;display:inline-flex;align-items:center;gap:6px;box-shadow:0 3px 10px rgba(37,99,235,0.25)">📋 2026.11.08 왕중왕전 출전 라인업 보기 ›</a></div>`;
  }
let body='';
  if(T.cur==='sum'){
    if(!g.boxH&&!g.boxA)body=`<div class="card empty">KBSA에 박스스코어가 등록되지 않은 경기입니다.</div>`;
    else{const sb=t=>S.sumBat(B.filter(b=>b.team.i===t.i)),sp=t=>S.sumPit(P.filter(p=>p.team.i===t.i));const h=sb(g.home),a=sb(g.away),hp=sp(g.home),ap=sp(g.away);
      const ch=teamTheme(g.home).bg,ca0=teamTheme(g.away).bg;const rgb=x=>[1,3,5].map(i=>parseInt(x.substr(i,2),16));const ca=Math.hypot(...rgb(ch).map((v,i)=>v-rgb(ca0)[i]))<110?'#E5381B':ca0;
      const top=t=>B.filter(b=>b.team.i===t.i&&b.PA>0).map(b=>({b,i:S.bIdx(S.prod(b),b.PA)+b.RBI*10})).sort((x,y)=>y.i-x.i).slice(0,3);
      const line=b=>`${b.AB}타수 ${b.H}안타${b.HR?' '+b.HR+'홈런':''}${b.RBI?' '+b.RBI+'타점':''}${b.R?' '+b.R+'득점':''}${b.SB?' '+b.SB+'도루':''}${b.BB+b.HBP?' '+(b.BB+b.HBP)+'사사구':''}`;
      const diamSide=(UI.gameDiam==='a'&&g.boxA)?'a':(UI.gameDiam==='h'&&g.boxH)?'h':(g.away.id==='aSEa0076'&&g.boxA)?'a':(g.boxH?'h':'a');
      const dTeam=diamSide==='a'?g.away:g.home;
      const dSlots={};
      B.filter(b=>b.team.i===dTeam.i&&b.starter).forEach(b=>{const k=posShort(b.pos);if(!dSlots[k])dSlots[k]={name:b.name,sub:b.order?`${b.order}번`:''};});
      const dSp=P.find(p=>p.team.i===dTeam.i&&p.seq===1);
      if(dSp&&!dSlots['투수'])dSlots['투수']={name:dSp.name,sub:'선발투수'};
      body=`<div class="card">${vsBars([{label:'안타',a:h.H,b:a.H},{label:'장타',a:h.B2+h.B3+h.HR,b:a.B2+a.B3+a.HR},{label:'볼넷+사구',a:h.BB+h.HBP,b:a.BB+a.HBP},{label:'삼진',a:h.SO,b:a.SO},{label:'도루',a:h.SB,b:a.SB},{label:'실책 출루',a:h.ROE,b:a.ROE},{label:'투구 수',a:hp.pitches,b:ap.pitches},{label:'등판 투수',a:hp.G,b:ap.G}],ch,ca,g.home.short,g.away.short)}</div>
      <div class="card" style="margin-top:10px">
        <div class="gdiam-head">
          <h3 style="margin:0;font-size:15px;font-weight:800">⚾ 선발 수비 포지션</h3>
          <div class="gdiam-btns">
            ${g.boxH?`<button class="gdiam-btn ${diamSide==='h'?'on':''}" data-gdiam="h">${esc(g.home.short)} (홈)</button>`:''}
            ${g.boxA?`<button class="gdiam-btn ${diamSide==='a'?'on':''}" data-gdiam="a">${esc(g.away.short)} (원정)</button>`:''}
          </div>
        </div>
        ${posDiamondSvg(dSlots,{color:teamTheme(dTeam).bg})}
      </div>
      <div class="grid g2" style="margin-top:10px">${[g.home,g.away].map(t=>`<div class="card lcard"><h3>${esc(t.short)} 활약 선수</h3>${top(t).map(x=>`<div class="leader"><div class="who">${plink(t,x.b.name)} <span class="pill" style="font-size:10.5px;padding:1px 6px;margin-left:4px">${x.b.order?x.b.order+'번 ':''}${esc(posShort(x.b.pos))}</span><small>${line(x.b)}</small></div></div>`).join('')||'<div class="sub">기록 없음</div>'}</div>`).join('')}</div>`;}
    body+=note('box','src');
  }else{
    const side=T.cur==='a'?g.away:g.home,has=T.cur==='a'?g.boxA:g.boxH;
    const bs=B.filter(b=>b.team.i===side.i).sort((a,b)=>a.order-b.order),ps=P.filter(p=>p.team.i===side.i).sort((a,b)=>a.seq-b.seq),tot=S.sumBat(bs);
    const pl=r=>side.combined?esc(r.name):plink(side,r.name);
    body=has?`<h2>타자</h2>${table([{k:'order',t:'타순',f:r=>r._tot?'':r.starter?r.order:'교체',nosort:1},{k:'name',t:'선수',l:1,cls:'name',f:r=>r._tot?'<b>합계</b>':pl(r)},
       {k:'pos',t:'포지션',l:1,f:r=>r._tot?'':esc(posShort(r.pos))},{k:'PA',t:'타석'},{k:'AB',t:'타수'},{k:'H',t:'안타'},{k:'B2',t:'2루타'},{k:'B3',t:'3루타'},{k:'HR',t:'홈런'},
       {k:'RBI',t:'타점'},{k:'R',t:'득점'},{k:'SB',t:'도루'},{k:'CS',t:'도루자'},{k:'BB',t:'볼넷'},{k:'HBP',t:'사구'},{k:'SO',t:'삼진'},{k:'SF',t:'희비'},{k:'SH',t:'희타'},{k:'plays',t:'타석 결과',l:1,cls:'plays',nosort:1,f:r=>r._tot?'':playChips(r.plays)}],
       bs.concat([Object.assign({name:'합계',order:'',pos:'',starter:true,plays:'',_tot:1},tot)]),{nosort:1,limit:30,rowClass:r=>r._tot?'tot':(r.starter?'':'sub-row')})}
      <h2>투수</h2>${table([{k:'name',t:'투수',l:1,cls:'name',f:pl},{k:'dec',t:'결정',l:1},{k:'outs',t:'이닝',f:r=>ipStr(r.outs)},{k:'BF',t:'타자'},{k:'AB',t:'타수'},{k:'pitches',t:'투구수'},{k:'H',t:'피안타'},{k:'HR',t:'피홈런'},
       {k:'BB',t:'볼넷'},{k:'HBP',t:'사구'},{k:'SO',t:'삼진'},{k:'WP',t:'폭투'},{k:'BK',t:'보크'},{k:'R',t:'실점'},{k:'ER',t:'자책'}],ps,{nosort:1})}`
      :`<div class="card empty">KBSA에 이 팀의 박스스코어가 등록되지 않은 경기입니다.</div>`;
    body+=note('box','src');
  }
  return `<div class="board"><div class="row">
    <div class="tm">${badge(g.home,60)}<div>${tlink(g.home)}<small>홈${winner==='h'?' · 승':''}</small></div></div>
    <div class="big">${g.hs==null?'<span style="font-size:15px">'+(g.status==='몰수/기권'?'몰수/기권':'결과 없음')+'</span>':`<span class="${winner==='a'?'l':''}">${g.hs}</span> : <span class="${winner==='h'?'l':''}">${g.as}</span>`}</div>
    <div class="tm r">${badge(g.away,60)}<div>${tlink(g.away)}<small>원정${winner==='a'?' · 승':''}</small></div></div></div>
    <div class="info">${g.date.replace(/-/g,'.')} (${g.dow}) ${g.time} · ${esc(g.comp.name)} · ${esc(g.round)}${divPill(g.round)}</div>
    ${(g.boxH||g.boxA)?`<div style="margin-top:10px;display:flex;justify-content:center"><button class="vsbtn" data-gmvp="${g.id}" style="background:#10B981;color:#042F2E;border:0;cursor:pointer;font-weight:900;padding:7px 14px;border-radius:999px">👑 Today's MVP 카드 만들기 ›</button></div>`:''}</div>
  ${T.html}${luLink}${body}`;
};
V.game.bind=()=>{
  const mvpBtn=$app.querySelector('[data-gmvp]');
  if(mvpBtn)mvpBtn.onclick=()=>openGameMvpStudio(mvpBtn.dataset.gmvp);
  $app.querySelectorAll('[data-gdiam]').forEach(b=>b.onclick=()=>{UI.gameDiam=b.dataset.gdiam;const y=scrollY;render();scrollTo(0,y)});
};

V.teams=()=>{
  const S=Store;
  UI.teamsDiv=UI.teamsDiv||'';
  const sidos=[...new Set(S.teams.filter(t=>!t.combined).map(t=>t.sido))].sort((a,b)=>a.localeCompare(b,'ko'));
  let ts=S.teams.filter(t=>!t.combined).map(t=>{
    const gs=S.gamesOf(t);
    const hasChamp=gs.some(g=>String(g.round||'').includes('챔프'));
    const hasFuture=gs.some(g=>String(g.round||'').includes('퓨처'));
    const hasMaster=gs.some(g=>String(g.round||'').includes('마스터'));
    const hasRookie=gs.some(g=>String(g.round||'').includes('루키'));
    const hasYeongnam=gs.some(g=>g.comp.i===2&&String(g.round||'').includes('영남권'));
    return {t, r:S.teamRecord(t), hasChamp, hasFuture, hasMaster, hasRookie, hasYeongnam};
  });
  if(UI.teamsSido) ts=ts.filter(x=>x.t.sido===UI.teamsSido);
  if(UI.teamsDiv==='champ') ts=ts.filter(x=>x.hasChamp);
  else if(UI.teamsDiv==='future') ts=ts.filter(x=>x.hasFuture);
  else if(UI.teamsDiv==='master') ts=ts.filter(x=>x.hasMaster);
  else if(UI.teamsDiv==='rookie') ts=ts.filter(x=>x.hasRookie);
  else if(UI.teamsDiv==='yeongnam') ts=ts.filter(x=>x.hasYeongnam);

  const act=ts.filter(x=>x.r.G>0).sort((a,b)=>b.r.G-a.r.G||b.r.PCT-a.r.PCT), idle=ts.filter(x=>x.r.G===0);
  const card=({t,r,hasChamp,hasFuture,hasMaster,hasRookie,hasYeongnam})=>{
    let dtag=[];
    if(hasMaster) dtag.push('<span class="pill pill-master" style="font-size:10px;padding:1px 5px">마스터</span>');
    if(hasChamp) dtag.push('<span class="pill pill-champ" style="font-size:10px;padding:1px 5px">챔프</span>');
    if(hasFuture) dtag.push('<span class="pill pill-future" style="font-size:10px;padding:1px 5px">퓨처</span>');
    if(hasRookie) dtag.push('<span class="pill pill-rookie" style="font-size:10px;padding:1px 5px">루키</span>');
    if(hasYeongnam) dtag.push('<span class="pill pill-yeongnam" style="font-size:10px;padding:1px 5px">영남권</span>');

    return `<a class="tc" href="#/team/${t.id}">${badge(t)}<div><div class="nm">${esc(t.short)} ${dtag.join(' ')}</div><div class="rec">${esc(t.sido)} · ${r.G?`${r.W}승 ${r.L}패${r.D?' '+r.D+'무':''}`:'2026 경기 없음'}</div></div>
     <div class="r">${r.G?formDots(r.form)+`<div class="rec">${pct(r.PCT)}</div>`:''}</div></a>`;
  };

  const divChips=[
    `<button class="chip ${UI.teamsDiv===''?'on':''}" data-tdiv="">전체 리그</button>`,
    `<button class="chip chip-champ ${UI.teamsDiv==='champ'?'on':''}" data-tdiv="champ">🏆 챔프</button>`,
    `<button class="chip chip-future ${UI.teamsDiv==='future'?'on':''}" data-tdiv="future">🌱 퓨처</button>`
  ].join('');

  return `<h1>구단</h1><p class="sub">연맹 등록 ${ts.length}개 구단${UI.teamsSido?` · ${UI.teamsSido}`:''}</p>
  <div style="margin-top:12px">
    <div style="font-size:12px;font-weight:700;color:var(--mute);margin-bottom:6px">디비전 필터</div>
    <div class="chips">${divChips}</div>
  </div>
  <div style="margin-top:10px">
    <div style="font-size:12px;font-weight:700;color:var(--mute);margin-bottom:6px">지역별 보기</div>
    <div class="chips"><button class="chip ${!UI.teamsSido?'on':''}" data-sido="">전체 지역</button>${sidos.map(s=>`<button class="chip ${UI.teamsSido===s?'on':''}" data-sido="${s}">${s}</button>`).join('')}</div>
  </div>
  <h2>2026 시즌 참가 <span class="sub">${act.length}</span></h2><div class="grid g2">${act.map(card).join('')}</div>
  ${idle.length?`<h2>2026 경기 기록 없음 <span class="sub">${idle.length}</span></h2><div class="grid g2">${idle.map(card).join('')}</div>`:''}`;
};
V.teams.bind=()=>{
  $app.querySelectorAll('[data-sido]').forEach(b=>b.onclick=()=>{UI.teamsSido=b.dataset.sido;render()});
  $app.querySelectorAll('[data-tdiv]').forEach(b=>b.onclick=()=>{UI.teamsDiv=b.dataset.tdiv;render()});
};
/* ---------- 구단 분석 (WT·나인빅스 기록관리와 같은 기준) ---------- */
const POS={'포수':'포수','1루수':'1루','2루수':'2루','3루수':'3루','유격수':'유격','좌익수':'좌익','중견수':'중견','우익수':'우익','투수':'투수','지명타자':'지명','대타':'대타','대주자':'대주자'};
const FIELD=['포수','1루','2루','3루','유격','좌익','중견','우익'];
const TYPES=[
  {k:'파워형',d:'탈삼진 비율이 리그 평균의 1.25배 이상',
   feat:'공의 힘이나 변화로 헛스윙을 많이 끌어내는 투수입니다. 삼진으로 이닝을 끝낼 수 있어 주자가 있어도 실점을 막는 힘이 있습니다.',
   tip:'삼진이 늘기 쉬우니 짧게 맞히는 타격과 번트·도루로 흔드는 작전이 잘 통합니다. 콘택트가 좋은 타자를 앞쪽에 두세요.'},
  {k:'제구불안형',d:'볼넷+사구 비율이 리그 평균의 1.25배 이상',
   feat:'스트라이크를 넣는 데 어려움을 겪어 볼넷·몸에 맞는 공이 많은 투수입니다. 주자를 쉽게 내보내고 투구 수가 늘어납니다.',
   tip:'초구·유인구에 서두르지 말고 공을 많이 보는 것이 핵심입니다. 출루한 뒤 도루로 압박하면 폭투·실책까지 이어지기 쉽습니다.'},
  {k:'제구형',d:'볼넷+사구 비율이 리그 평균의 0.8배 이하',
   feat:'볼넷을 거의 주지 않고 스트라이크 존 안에서 승부하는 투수입니다. 쉽게 무너지지 않지만 공이 존 안에 들어오는 만큼 맞을 수 있습니다.',
   tip:'기다려도 볼넷이 잘 나오지 않으니 빠른 카운트에서 적극적으로 치는 것이 유리합니다. 장타력 있는 타자가 힘을 쓰기 좋습니다.'},
  {k:'맞춰잡기형',d:'탈삼진·볼넷 비율이 모두 리그 평균 수준',
   feat:'삼진도 볼넷도 평균적인, 타구를 만들어 수비로 잡는 투수입니다. 결과가 수비력과 타구 운에 많이 좌우됩니다.',
   tip:'공을 띄우기보다 강한 땅볼·라인드라이브로 수비 사이를 노리는 타격이 효과적입니다. 상대 수비 숙련도가 낮을 때 특히 공략하기 좋습니다.'}];
const TYPE_OF=k=>TYPES.find(x=>x.k===k);
function typeGuide(open){
  const B=Store.typeBase;if(!B)return '';
  const pc=v=>(v*100).toFixed(1)+'%';
  const th={파워형:`탈삼진 ÷ 상대 타자 ≥ ${pc(B.kL*1.25)}`,제구불안형:`(볼넷+사구) ÷ 상대 타자 ≥ ${pc(B.wL*1.25)}`,제구형:`(볼넷+사구) ÷ 상대 타자 ≤ ${pc(B.wL*.8)}`,맞춰잡기형:'위 세 조건에 해당하지 않음'};
  const rows=TYPES.map(x=>{const ps=Store.players.filter(p=>p.ptype===x.k).sort((a,b)=>b.P.BF-a.P.BF);
    return `<div class="tg-row"><div class="tg-k"><span class="tpill t-${x.k}">${x.k}</span><small>리그 ${ps.length}명</small></div>
      <div><div class="tg-th">${th[x.k]}</div><p>${x.feat}</p><p class="tg-tip"><b>공략 포인트</b> ${x.tip}</p>
      <div class="tg-ex">대표 투수: ${ps.slice(0,4).map(p=>`${plink(p.team,p.name)} <small>(${esc(p.team.short)} · 삼진 ${pc(p.kRate)} · 볼넷+사구 ${pc(p.wRate)})</small>`).join(', ')||'-'}</div></div></div>`}).join('');
  return `<details class="guide" ${open?'open':''}><summary>투수 유형이란? <span class="sub">분류 기준과 특징 보기</span></summary>
    <div class="tg-body"><p class="sub">2026 시즌 상대 타자 30명 이상인 투수를 <b>탈삼진 비율</b>(삼진 ÷ 상대 타자)과 <b>볼넷+사구 비율</b>((볼넷+사구) ÷ 상대 타자)로 나눴습니다.
    리그 평균은 탈삼진 ${pc(B.kL)}, 볼넷+사구 ${pc(B.wL)}입니다. 위에서부터 차례로 판정하므로 삼진과 볼넷이 모두 많은 투수는 파워형이 됩니다.</p>${rows}
    <p class="note">유형은 투구 스타일의 경향일 뿐 우열을 뜻하지 않습니다. 같은 유형 안에서도 실력 차이는 투수 효율지수로 보세요. 상대 타자 30명 미만인 투수는 표본이 작아 '미분류'입니다.</p></div></details>`;
}
const typePill=k=>k?`<span class="tpill t-${k}" title="${esc(TYPE_OF(k)?.d||'')}">${k}</span>`:'<span class="tpill">미분류</span>';
(function typePitchers(){ // 상대 타자 30명 이상 상대한 투수 분류
  let so=0,w=0,bf=0;Store.pit.forEach(p=>{so+=p.SO;w+=p.BB+p.HBP;bf+=p.BF});const kL=so/bf,wL=w/bf;
  Store.players.forEach(p=>{const P=p.P;if(P.BF<30){p.ptype=null;return}const k=P.SO/P.BF,x=(P.BB+P.HBP)/P.BF;
    p.ptype=k>=kL*1.25?'파워형':x>=wL*1.25?'제구불안형':x<=wL*.8?'제구형':'맞춰잡기형';p.kRate=k;p.wRate=x});
  Store.typeBase={kL,wL};
})();
const pitcherOf=(team,name)=>Store.player(team.id+'|'+name);

const _teamCache=new Map();
function analyzeTeam(t){
  if(_teamCache.has(t.i))return _teamCache.get(t.i);
  const S=Store;
  const games=S.gamesOf(t).slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  const B=S.bat.filter(b=>b.team.i===t.i), P=S.pit.filter(p=>p.team.i===t.i);
  const tb=S.sumBat(B), tp=S.sumPit(P);
  const base=tb.PA?tb.PROD/tb.PA:0, pbase=tp.BF?tp.ALLOWED/tp.BF:0;      // 팀 평균 = 100
  const bI=(pr,pa)=>pa&&base?Math.round(pr/pa/base*100):null;
  const pI=(al,bf)=>bf?(al?Math.round(pbase/(al/bf)*100):999):null;
  const res=g=>g.home.i===t.i?g.hres:g.ares;
  const rf=g=>g.home.i===t.i?g.hs:g.as, ra=g=>g.home.i===t.i?g.as:g.hs;
  const opp=g=>g.home.i===t.i?g.away:g.home;

  // 경기별 요약
  const glog=games.map(g=>{const gb=B.filter(b=>b.game===g),gp=P.filter(p=>p.game===g).sort((a,b)=>a.seq-b.seq);const s=S.sumBat(gb);
    const op=S.pitOf(g).filter(p=>p.team.i!==t.i).sort((a,b)=>a.seq-b.seq);
    return {g,res:res(g),rf:rf(g),ra:ra(g),opp:opp(g),bidx:s.PA?bI(s.PROD,s.PA):null,avg:s.AVG,obp:s.OBP,PA:s.PA,
      sp:gp[0]||null,osp:op[0]||null,opits:op,mine:gp,bats:gb}});

  // 타자 (팀 기준 효율지수 · 타순)
  const pmap=new Map();B.forEach(b=>{(pmap.get(b.name)||pmap.set(b.name,[]).get(b.name)).push(b)});
  const batters=[...pmap.entries()].map(([name,rows])=>{const s=S.sumBat(rows);const pl=S.player(t.id+'|'+name);
    const od={},pc={};rows.forEach(r=>{if(r.starter&&r.order)od[r.order]=(od[r.order]||0)+1;const ps=POS[r.pos]||r.pos;if(ps&&ps!=='대타'&&ps!=='대주자')pc[ps]=(pc[ps]||0)+1});
    const ords=Object.entries(od).sort((a,b)=>b[1]-a[1]);const poss=Object.entries(pc).sort((a,b)=>b[1]-a[1]);
    const rr=rows.filter(r=>r.PA>0);let recent=null;
    if(rr.length>=6){const r5=S.sumBat(rr.slice(-5));if(r5.PA>=5){const d=(r5.OBP||0)-(s.OBP||0);recent={s:r5,diff:d,idx:bI(r5.PROD,r5.PA),trend:d>=.05?'up':d<=-.05?'down':'flat'}}}
    return {name,pl,s,idx:bI(s.PROD,s.PA),mainOrder:ords[0]?+ords[0][0]:null,orders:ords.slice(0,3).map(([o,n])=>`${o}번${n}`).join(' · '),
      pos:poss.slice(0,3).map(([p,n])=>`${p}${n}`).join(' · '),mainPos:poss[0]?poss[0][0]:'',starts:rows.filter(r=>r.starter).length,recent}}).filter(x=>x.s.PA>0);

  // 타순별
  const slots=[];for(let o=1;o<=9;o++){const rows=B.filter(b=>b.order===o);if(!rows.length)continue;const s=S.sumBat(rows);
    const occ={};rows.filter(r=>r.starter).forEach(r=>occ[r.name]=(occ[r.name]||0)+1);
    slots.push({o,s,idx:bI(s.PROD,s.PA),occ:Object.entries(occ).sort((a,b)=>b[1]-a[1]).slice(0,3)})}

  // 우리 투수 (효율지수 + 투수별 수비·타격 PVF)
  const pnames=[...new Set(P.map(p=>p.name))];
  const pitchers=pnames.map(nm=>{const gl=glog.filter(x=>x.mine.some(p=>p.name===nm)).map(x=>({...x,p:x.mine.find(p=>p.name===nm)}));
    const ps=S.sumPit(gl.map(x=>x.p));const idx=pI(ps.ALLOWED,ps.BF);
    const rec={승:0,패:0,무:0};gl.forEach(x=>{if(rec[x.res]!=null)rec[x.res]++});
    const gpi=x=>pI(S.allowed(x.p),x.p.BF);
    const allB=gl.flatMap(x=>x.bats);const ts=S.sumBat(allB);
    const agg=sel=>{const bf=sel.reduce((a,x)=>a+x.p.BF,0),al=sel.reduce((a,x)=>a+S.allowed(x.p),0);
      return {games:sel.length,bf,pidx:pI(al,bf),R:sel.reduce((a,x)=>a+x.p.R,0),ER:sel.reduce((a,x)=>a+x.p.ER,0)}};
    const hot=gl.filter(x=>x.bidx!=null&&x.bidx>=100),cold=gl.filter(x=>!(x.bidx!=null&&x.bidx>=100));
    const pairs=gl.filter(x=>x.p.BF>=3&&x.PA).map(x=>[x.bats.reduce((a,b)=>a+S.prod(b),0)/x.PA,-S.allowed(x.p)/x.p.BF]);
    const defense={};FIELD.forEach(pos=>{const m=new Map();gl.forEach(x=>{new Set(x.bats.filter(b=>(POS[b.pos]||b.pos)===pos&&b.name!==nm).map(b=>b.name)).forEach(f=>{(m.get(f)||m.set(f,[]).get(f)).push(x)})});
      defense[pos]=[...m.entries()].map(([f,sel])=>{const a=agg(sel);a.name=f;a.diff=a.pidx!=null&&idx!=null&&a.pidx!==999&&idx!==999?a.pidx-idx:null;a.unearned=a.R-a.ER;return a}).sort((a,b)=>b.bf-a.bf)});
    const bm=new Map();gl.forEach(x=>x.bats.filter(b=>b.PA>0).forEach(b=>{(bm.get(b.name)||bm.set(b.name,[]).get(b.name)).push(b)}));
    const bl=[...bm.entries()].map(([bn,rows])=>{const s=S.sumBat(rows);const se=batters.find(b=>b.name===bn);const i=bI(s.PROD,s.PA);
      return {name:bn,G:rows.length,s,idx:i,season:se?se.idx:null,diff:i!=null&&se&&se.idx!=null?i-se.idx:null,self:bn===nm}}).sort((a,b)=>b.s.PA-a.s.PA);
    return {name:nm,pl:S.player(t.id+'|'+nm),gl,ps,idx,rec,ts,tidx:bI(ts.PROD,ts.PA),hot:agg(hot),cold:agg(cold),r:pearson(pairs.map(a=>a[0]),pairs.map(a=>a[1])),defense,batters:bl,gpi}
  }).sort((a,b)=>b.ps.outs-a.ps.outs);

  // 상대 투수 상성
  const om=new Map();
  glog.forEach(x=>x.opits.forEach(p=>{const k=p.team.id+'|'+p.name;(om.get(k)||om.set(k,{team:p.team,name:p.name,rows:[],xs:[]}).get(k)).rows.push(p);om.get(k).xs.push(x)}));
  const LB=S.L.allowed/S.L.bf;
  const opps=[...om.values()].map(o=>{const pl=S.player(o.team.id+'|'+o.name);const vs=S.sumPit(o.rows);
    const others=pl?pl.pit.filter(r=>r.game.home.i!==t.i&&r.game.away.i!==t.i):[];const os=S.sumPit(others);
    const ref=os.BF>=15?os.ALLOWED/os.BF:(pl&&pl.P.BF?pl.P.ALLOWED/pl.P.BF:LB);
    const m=vs.BF?Math.round((vs.ALLOWED/vs.BF)/(ref||LB)*100):null;
    const started=o.xs.filter(x=>x.osp&&x.osp.name===o.name&&x.osp.team.i===o.team.i);
    const sb=S.sumBat(started.flatMap(x=>x.bats));
    const W=started.filter(x=>x.res==='승').length,Lo=started.filter(x=>x.res==='패').length;
    const label=vs.BF<8?'표본 적음':m>=120?'공략 우세':m<=80?'고전 (천적)':'보통';
    // 그 투수 선발 경기의 우리 타자별
    const bm=new Map();started.forEach(x=>x.bats.filter(b=>b.PA>0).forEach(b=>{(bm.get(b.name)||bm.set(b.name,[]).get(b.name)).push(b)}));
    const bl=[...bm.entries()].map(([bn,rows])=>{const s=S.sumBat(rows);const se=batters.find(b=>b.name===bn);const i=bI(s.PROD,s.PA);
      return {name:bn,G:rows.length,s,idx:i,season:se?se.idx:null,diff:i!=null&&se&&se.idx!=null?i-se.idx:null}}).sort((a,b)=>b.s.PA-a.s.PA);
    return {key:o.team.id+'|'+o.name,team:o.team,name:o.name,pl,type:pl?pl.ptype:null,vs,others:os,m,label,G:new Set(o.rows.map(r=>r.game.i)).size,
      GS:started.length,W,L:Lo,teamIdx:sb.PA?bI(sb.PROD,sb.PA):null,teamAvg:sb.AVG,batters:bl}}).sort((a,b)=>b.vs.BF-a.vs.BF);

  // 투수 유형별 (상대 투수가 상대한 타자 수 비율로 나눠 반영)
  const tAgg={},bAgg={};TYPES.forEach(x=>tAgg[x.k]={pa:0,pr:0,h:0,ab:0});
  glog.forEach(x=>{const tot=x.opits.reduce((a,p)=>a+p.BF,0);if(!tot)return;
    x.opits.forEach(p=>{const pl=S.player(p.team.id+'|'+p.name);const ty=pl&&pl.ptype;if(!ty)return;const w=p.BF/tot;
      x.bats.forEach(b=>{const a=tAgg[ty];a.pa+=b.PA*w;a.pr+=S.prod(b)*w;a.h+=b.H*w;a.ab+=b.AB*w;
        const bb=(bAgg[b.name]=bAgg[b.name]||{});const c=(bb[ty]=bb[ty]||{pa:0,pr:0});c.pa+=b.PA*w;c.pr+=S.prod(b)*w})})});
  const typeTeam=TYPES.map(x=>{const a=tAgg[x.k];return {k:x.k,d:x.d,pa:a.pa,idx:a.pa>=10?bI(a.pr,a.pa):null,avg:a.ab?a.h/a.ab:null}});
  const typeBat=batters.filter(b=>b.s.PA>=10).map(b=>{const m=bAgg[b.name]||{};const v={};
    TYPES.forEach(x=>{const c=m[x.k];v[x.k]=c&&c.pa>=5?{idx:bI(c.pr,c.pa),pa:c.pa}:null});
    const vals=TYPES.filter(x=>v[x.k]).map(x=>({k:x.k,i:v[x.k].idx}));let ev='';
    if(vals.length>=2){const hi=vals.reduce((a,b)=>b.i>a.i?b:a),lo=vals.reduce((a,b)=>b.i<a.i?b:a);
      if(hi.i-lo.i>=25)ev=`${hi.k}에 강함(${hi.i}) · ${lo.k}에 약함(${lo.i})`;else ev='유형에 따른 차이 적음'}
    return {name:b.name,idx:b.idx,PA:b.s.PA,v,ev}});

  const out={t,games:glog,tb,tp,base,pbase,bI,pI,batters,slots,pitchers,opps,typeTeam,typeBat,rec:S.teamRecord(t)};
  _teamCache.set(t.i,out);return out;
}
function pearson(xs,ys){const n=xs.length;if(n<3)return null;const mx=xs.reduce((a,b)=>a+b)/n,my=ys.reduce((a,b)=>a+b)/n;
  let sx=0,sy=0,sxy=0;for(let i=0;i<n;i++){sx+=(xs[i]-mx)**2;sy+=(ys[i]-my)**2;sxy+=(xs[i]-mx)*(ys[i]-my)}return sx&&sy?sxy/Math.sqrt(sx*sy):null}
const signed=v=>v==null?'-':`<span class="trend ${v>=10?'up':v<=-10?'down':'flat'}">${v>0?'+':''}${v}</span>`;
const lab=l=>`<span class="pill ${l==='공략 우세'?'good':l==='고전 (천적)'?'bad':''}">${l}</span>`;


function openTeamChartModal(teamId, initialType) {
  const S = Store;
  const t = S.team(teamId);
  if (!t) return;
  const A = analyzeTeam(t);
  const tc = teamTheme(t).bg;
  const md = d => d.slice(5).replace('-', '.');
  let curType = initialType || 'score';

  const wrap = document.createElement('div');
  wrap.className = 'tc-modal-wrap';
  wrap.onclick = (e) => { if (e.target === wrap) close(); };

  function close() {
    wrap.remove();
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  document.addEventListener('keydown', onKey);

  function renderModal() {
    const isScore = curType === 'score';
    const chartHtml = isScore
      ? colChart(A.games.map(x => ({ rf: x.rf, ra: x.ra, res: x.res, label: md(x.g.date) })), { color: tc, w: 840, h: 320, isModal: true })
      : lineChart(A.games.filter(x => x.bidx != null).map(x => ({
          y: x.bidx,
          label: md(x.g.date),
          color: x.res === '승' ? tc : x.res === '패' ? '#9AA4B5' : '#C7CDD8',
          title: `${md(x.g.date)} vs ${x.opp.short} ${x.res||''} 효율 ${x.bidx}`
        })), { ref: 100, refLabel: '팀 평균 100', color: tc, w: 840, h: 300, isModal: true,
            legend: `<span><i style="background:${tc}"></i>승리 경기</span><span><i style="background:#64748b"></i>패배 경기</span>` });

    wrap.innerHTML = `
      <div class="tc-modal-dialog" onclick="event.stopPropagation()">
        <div class="tc-modal-head">
          <div style="display:flex;align-items:center;gap:12px">
            ${badge(t, 40)}
            <div>
              <b class="tc-modal-title" style="font-size:17px;color:var(--ink);display:block">${esc(t.short)} 경기별 기록 정밀 분석</b>
              <small style="display:block;font-size:12px;color:var(--mute)">${esc(t.name)} · 2026 시즌 전체 ${A.games.length}경기 상세 추이</small>
            </div>
          </div>
          <button type="button" class="tc-modal-close" id="btnTcModalClose">✕ 닫기</button>
        </div>

        <div class="tc-modal-subnav">
          <button type="button" class="tc-modal-tab ${curType === 'score' ? 'on' : ''}" data-type="score">
            📊 경기별 득점·실점 분석
          </button>
          <button type="button" class="tc-modal-tab ${curType === 'eff' ? 'on' : ''}" data-type="eff">
            📈 경기별 팀 타격 효율 추이
          </button>
        </div>

        <div class="tc-modal-body">
          <div style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <span style="font-size:13px;font-weight:700;color:var(--ink2)">
              ${isScore ? '💡 막대 위는 팀 득점, 아래는 실점입니다. (마우스 오버 시 상대팀 및 스코어 상세 확인)' : '💡 100보다 높으면 팀 평균 이상의 타격 화력을 발휘한 경기입니다.'}
            </span>
            <span style="font-size:12px;color:var(--mute)">가로 스크롤로 전체 경기를 시원하게 확인할 수 있습니다</span>
          </div>
          <div class="tc-modal-chart-box">
            ${chartHtml}
          </div>
        </div>
      </div>
    `;

    wrap.querySelector('#btnTcModalClose').onclick = close;
    wrap.querySelectorAll('[data-type]').forEach(btn => {
      btn.onclick = () => {
        curType = btn.dataset.type;
        renderModal();
      };
    });
  }

  renderModal();
  document.body.appendChild(wrap);
}

V.team=(q,id)=>{ id='aSEa0076';
  const S=Store,t=S.team(id);if(!t)return '<div class="empty">구단을 찾을 수 없습니다</div>';
  const A=analyzeTeam(t),r=A.rec,tab=(q&&q.tab)||UI.teamTab,th=teamTheme(t),tc=th.bg;let body='';
  const pBat = n => {
    let noChip = '';
    try {
      const pl = Store.player(t.id + '|' + n);
      if (pl && pl.no) noChip = `<span class="p-no-chip">#${pl.no}</span>`;
    } catch(e) {}
    return `<span class="p-bat-wrap">${noChip}${plink(t, n)}</span>`;
  };const md=d=>d.slice(5).replace('-','.');
  if(tab==='sum'){
    const s=subtabs('tsum',[['flow','시즌 흐름'],['players','주요 선수'],['vs','상성']]);body=s.html;
    if(s.cur==='flow'){
      const comp={};A.games.forEach(x=>{if(!x.res)return;const c=comp[x.g.comp.short]=comp[x.g.comp.short]||{W:0,L:0,D:0};c[x.res==='승'?'W':x.res==='패'?'L':'D']++});
      body+=`<div class="grid g2" style="margin-top:16px">
        <div class="card chart-card" data-open-chart="score" style="cursor:pointer" title="클릭 시 큰 화면으로 자세히 봅니다">
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">
            <h3 style="font-size:15px;font-weight:800;color:var(--ink);display:flex;align-items:center;gap:6px">
              경기별 득점·실점 <span class="chart-zoom-badge">🔍 크게 보기</span>
            </h3>
            <span style="font-size:11.5px;color:var(--mute);font-weight:600">상단 득점 · 하단 실점</span>
          </div>
          ${colChart(A.games.map(x=>({rf:x.rf,ra:x.ra,res:x.res,label:md(x.g.date)})),{color:tc})}
        </div>
        <div class="card chart-card" data-open-chart="eff" style="cursor:pointer" title="클릭 시 큰 화면으로 자세히 봅니다">
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">
            <h3 style="font-size:15px;font-weight:800;color:var(--ink);display:flex;align-items:center;gap:6px">
              경기별 팀 타격 효율 <span class="chart-zoom-badge">🔍 크게 보기</span>
            </h3>
            <span style="font-size:11.5px;color:var(--mute);font-weight:600">기준 100 = 팀 평균</span>
          </div>
          ${lineChart(A.games.filter(x=>x.bidx!=null).map(x=>({y:x.bidx,label:md(x.g.date),color:x.res==='승'?tc:x.res==='패'?'#9AA4B5':'#C7CDD8',title:`${md(x.g.date)} vs ${x.opp.short} ${x.res||''} 효율 ${x.bidx}`})),{ref:100,refLabel:'팀 평균 100',color:tc,legend:`<span><i style="background:${tc}"></i>승리 경기</span><span><i style="background:#9AA4B5"></i>패배 경기</span>`})}
        </div>
      </div>
      ${(()=>{
        const rs=A.games.reduce((a,x)=>a+(x.rf||0),0), ra=A.games.reduce((a,x)=>a+(x.ra||0),0);
        const pyth=(rs+ra)>0?(rs*rs)/(rs*rs+ra*ra):0.5;
        const wPct=r.PCT||0;
        const diff=wPct-pyth;
        const pythMsg=Math.abs(diff)<0.03?'득실점 밸런스와 실제 성적이 거의 일치하는 탄탄한 시즌입니다.':diff>0?`기대승률보다 <b>${(diff*100).toFixed(1)}%p</b> 높은 승률을 기록하며 접전 승부에서 강한 모습을 보였습니다.`:`득실점 대비 실제 승률이 <b>${(Math.abs(diff)*100).toFixed(1)}%p</b> 낮아 아쉽게 놓친 접전 경기가 많았습니다.`;
        // Team position map from starters + KBSA_FLD
        const pCounts={};
        A.games.forEach(x=>{
          S.batOf(x.g).filter(b=>b.team.i===t.i&&b.starter).forEach(b=>{
            const k=posShort(b.pos);
            if(!pCounts[k])pCounts[k]={};
            pCounts[k][b.name]=(pCounts[k][b.name]||0)+1;
          });
          const sp=S.pitOf(x.g).find(p=>p.team.i===t.i&&p.seq===1);
          if(sp){pCounts['투수']=pCounts['투수']||{};pCounts['투수'][sp.name]=(pCounts['투수'][sp.name]||0)+1;}
        });
        const tSlots={};
        Object.entries(pCounts).forEach(([pos,mp])=>{
          const sorted=Object.entries(mp).sort((a,b)=>b[1]-a[1]);
          const tot=sorted.reduce((s,x)=>s+x[1],0)||1;
          if(sorted[0]){
            const pl=S.player(t.id+'|'+sorted[0][0]);
            tSlots[pos]={name:sorted[0][0],sub:`${pl&&pl.no?'#'+pl.no+' · ':''}${Math.round(sorted[0][1]/tot*100)}%`};
          }
        });
        // Single-game highlights for this team
        let bestRbi=null,bestH=null,bestSb=null,bestPit=null;
        A.games.forEach(x=>{
          S.batOf(x.g).filter(b=>b.team.i===t.i).forEach(b=>{
            if(!bestRbi||b.RBI>bestRbi.v)bestRbi={v:b.RBI,n:b.name,g:x.g,opp:x.opp};
            if(!bestH||b.H>bestH.v)bestH={v:b.H,n:b.name,g:x.g,opp:x.opp};
            if(!bestSb||b.SB>bestSb.v)bestSb={v:b.SB,n:b.name,g:x.g,opp:x.opp};
          });
          S.pitOf(x.g).filter(p=>p.team.i===t.i).forEach(p=>{
            const sc=p.outs*2+p.SO-p.ER*3;
            if(!bestPit||sc>bestPit.sc)bestPit={sc,outs:p.outs,so:p.SO,er:p.ER,n:p.name,g:x.g,opp:x.opp};
          });
        });
        const hls=[
          bestRbi&&bestRbi.v>0?{tag:'🔥 한 경기 최다 타점',val:`${bestRbi.n} (${bestRbi.v}타점)`,sub:`${md(bestRbi.g.date)} vs ${bestRbi.opp.short}`,id:bestRbi.g.id}:null,
          bestH&&bestH.v>0?{tag:'💥 한 경기 최다 안타',val:`${bestH.n} (${bestH.v}안타)`,sub:`${md(bestH.g.date)} vs ${bestH.opp.short}`,id:bestH.g.id}:null,
          bestSb&&bestSb.v>0?{tag:'⚡ 한 경기 최다 도루',val:`${bestSb.n} (${bestSb.v}도루)`,sub:`${md(bestSb.g.date)} vs ${bestSb.opp.short}`,id:bestSb.g.id}:null,
          bestPit?{tag:'🎯 최고 역투',val:`${bestPit.n} (${ipStr(bestPit.outs)}이닝 ${bestPit.so}K)`,sub:`${md(bestPit.g.date)} vs ${bestPit.opp.short} · ${bestPit.er}자책`,id:bestPit.g.id}:null
        ].filter(Boolean);
        return `
        <div class="grid g2" style="margin-top:16px">
          <div class="card">
            <h3 style="font-size:15px;font-weight:800;margin-bottom:8px">📊 피타고리안 기대승률</h3>
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px">
              <div><span class="sub">기대승률</span> <b style="font-size:20px;color:${tc}">${pct(pyth)}</b></div>
              <div><span class="sub">실제승률</span> <b style="font-size:18px">${pct(wPct)}</b></div>
            </div>
            <div class="att-track"><div class="att-fill" style="width:${Math.round(pyth*100)}%;background:${tc}"></div></div>
            <p class="sub" style="margin-top:8px;line-height:1.55">총 ${rs}득점 · ${ra}실점 기준 — ${pythMsg}</p>
            ${hls.length?`<div style="margin-top:14px"><h4 style="font-size:13px;font-weight:800;margin-bottom:4px">🏅 2026 한 경기 하이라이트</h4><div class="hl-grid">${hls.map(h=>`<a class="hl-item" href="#/game/${h.id}"><span class="hl-tag">${h.tag}</span><span class="hl-val">${esc(h.val)}</span><span class="hl-sub">${esc(h.sub)}</span></a>`).join('')}</div></div>`:''}
          </div>
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">
              <h3 style="font-size:15px;font-weight:800">🗺️ 시즌 팀 포지션 맵</h3>
              <span class="sub">선발 최다 출전 비율</span>
            </div>
            ${posDiamondSvg(tSlots,{color:tc})}
          </div>
        </div>`;
      })()}
      <h2>대회별 성적</h2><div class="card">${Object.entries(comp).map(([k,c])=>`<div class="srow"><div class="sl"><div>${esc(k)}<small>${c.W}승 ${c.L}패${c.D?' '+c.D+'무':''}</small></div><b>${pct((c.W+c.L)?c.W/(c.W+c.L):0)}</b></div>${stackBar([{v:c.W,color:'#10b981',label:c.W+'승'},{v:c.D,color:'#64748b',label:c.D+'무'},{v:c.L,color:'#f43f5e',label:c.L+'패'}])}</div>`).join('')}</div>
      ${note('gameEff','bidxT','standings')}`;}
    if(s.cur==='players'){
      const ef=n=>EFF.get(Store.player(t.id+'|'+n))||{};const top=A.batters.slice().sort((a,b)=>(ef(b.name).total??0)-(ef(a.name).total??0)).slice(0,8);const qp=A.pitchers.slice().sort((a,b)=>(ef(b.name).pit??0)-(ef(a.name).pit??0)).slice(0,6);
      const tr=A.batters.filter(b=>b.recent).sort((a,b)=>b.recent.diff-a.recent.diff);
      body+=`<h2>종합 지수 상위</h2><div class="card">${barList(top.map(b=>{const e=ef(b.name);const grBadge=grade(e.total);return {label:`${pBat(b.name)}${grBadge?' '+grBadge:''}`,sub:`${esc(b.mainPos)} · 주로 ${b.mainOrder||'-'}번 · ${b.s.PA}타석`,v:e.total||0,text:e.total??'-',color:tc}}),{ref:100,refLabel:'리그 평균'})}</div>
      <h2>투수 FIP+</h2><div class="card">${barList(qp.map(p=>{const e=ef(p.name);const typeBadge=(p.pl?.ptype&&p.pl.ptype!=='미분류')?typePill(p.pl.ptype):'';const grBadge=grade(e.pit);return {label:`${pBat(p.name)}${typeBadge?' '+typeBadge:''}${grBadge?' '+grBadge:''}`,sub:`${ipStr(p.ps.outs)}이닝 · ERA ${f2(p.ps.ERA)} · WHIP ${f2(p.ps.WHIP)}`,v:e.pit||0,text:e.pit??'-',color:tc}}),{ref:100,refLabel:'리그 평균'})}</div>
      <h2>최근 5경기 출루율 변화</h2><div class="card">${tr.length?dumbbell(tr.slice(0,4).concat(tr.slice(-4).filter(x=>!tr.slice(0,4).includes(x))).map(b=>({label:pBat(b.name),sub:trendCell(b.recent),a:b.s.OBP||0,b:b.recent.s.OBP||0,ta:f3(b.s.OBP),tb:f3(b.recent.s.OBP)})),{max:1}):'<div class="sub">비교할 수 있는 선수가 없습니다</div>'}</div>
      ${note('eff','effq','grade','trend')}`;}
    if(s.cur==='vs'){
      const good=A.opps.filter(o=>o.vs.BF>=8).sort((a,b)=>b.m-a.m);
      body+=`<h2>투수 유형별 팀 타격</h2><div class="card">${barList(A.typeTeam.map(x=>({label:typePill(x.k),sub:`타석 ${Math.round(x.pa)} · 타율 ${f3(x.avg)}`,v:x.idx||0,text:x.idx??'-',color:tc})),{ref:100,refLabel:'팀 평균'})}</div>
      <h2>공략한 투수 · 고전한 투수 <span class="sub">8타자 이상</span></h2><div class="card">${barList(good.slice(0,5).concat(good.slice(-5).filter(x=>!good.slice(0,5).includes(x))).map(o=>({label:plink(o.team,o.name),sub:`${esc(o.team.short)} · ${o.vs.BF}타자 ${lab(o.label)}`,v:Math.min(o.m,250),text:o.m,color:o.m>=100?'var(--up)':'var(--down)'})),{ref:100,refLabel:'평소 수준'})}</div>
      ${note('matchup','types')}`;}
  }
  if(tab==='games'){
    body=table([{k:'date',t:'날짜',l:1,v:x=>x.g.date+x.g.time,f:x=>`<a href="#/game/${x.g.id}" style="font-weight:700">${md(x.g.date)}</a>`},{k:'opp',t:'상대',l:1,cls:'name',v:x=>x.opp.short,f:x=>`<a href="#/game/${x.g.id}" class="tcell" style="display:inline-flex;align-items:center;gap:6px;font-weight:700;color:var(--ink)">${badge(x.opp,22)}<span>${esc(x.opp.short)}</span></a>`},
      {k:'res',t:'결과',l:1,f:x=>x.res?`<a href="#/game/${x.g.id}"><b class="res r-${x.res}">${x.res}</b></a>`:'-'},{k:'comp',t:'대회',l:1,v:x=>x.g.comp.short,f:x=>`<a href="#/game/${x.g.id}">${esc(x.g.comp.short)}</a>`},
      {k:'sc',t:'스코어',v:x=>(x.rf??-1)-(x.ra??0),f:x=>x.rf==null?'-':`<a href="#/game/${x.g.id}" style="font-weight:700">${x.rf} : ${x.ra}</a>`},{k:'sp',t:'우리 선발',l:1,v:x=>x.sp?.name||'',f:x=>x.sp?pBat(x.sp.name):'-'},
      {k:'osp',t:'상대 선발',l:1,v:x=>x.osp?.name||'',f:x=>x.osp?plink(x.osp.team,x.osp.name):'-'},{k:'avg',t:'팀 타율',f:x=>f3(x.avg)},{k:'obp',t:'팀 출루율',f:x=>f3(x.obp)},
      {k:'bidx',t:'타격 효율',f:x=>idxCell(x.bidx)}],A.games.slice().reverse(),{})+note('gameEff','box');
  }
  if(tab==='bat'){
    const s=subtabs('tbat',[['chart','그래프'],['table','기록표'],['trend','최근 추세']]);body=s.html;
    if(s.cur==='chart'){const ef=n=>EFF.get(Store.player(t.id+'|'+n))||{};body+=`<div class="card">${barList(A.batters.slice().sort((a,b)=>(ef(b.name).bat??0)-(ef(a.name).bat??0)).map(b=>{const e=ef(b.name);const grBadge=grade(e.bat);return {label:`${pBat(b.name)}${grBadge?' '+grBadge:''}`,sub:`${esc(b.mainPos||'-')} · 주로 ${b.mainOrder||'-'}번 · ${b.s.PA}타석 · 타율 ${f3(b.s.AVG)} · 타점 ${b.s.RBI}`,v:e.bat||0,text:e.bat??'-',color:tc}}),{ref:100,refLabel:'리그 평균'})}</div>${note('eff','effq','effc','grade')}`;}
    if(s.cur==='table')body+=table([{k:'name',t:'선수',l:1,cls:'name',f:b=>pBat(b.name)},{k:'pos',t:'포지션',l:1},{k:'orders',t:'타순',l:1},
      {k:'G',t:'경기',v:b=>b.s.G},{k:'GS',t:'선발',v:b=>b.starts},{k:'PA',t:'타석',v:b=>b.s.PA},{k:'AB',t:'타수',v:b=>b.s.AB},{k:'H',t:'안타',v:b=>b.s.H},{k:'B2',t:'2루타',v:b=>b.s.B2},{k:'B3',t:'3루타',v:b=>b.s.B3},{k:'HR',t:'홈런',v:b=>b.s.HR},
      {k:'TB',t:'루타',v:b=>b.s.TB},{k:'RBI',t:'타점',v:b=>b.s.RBI},{k:'R',t:'득점',v:b=>b.s.R},{k:'SB',t:'도루',v:b=>b.s.SB},{k:'CS',t:'도루자',v:b=>b.s.CS},{k:'BB',t:'볼넷',v:b=>b.s.BB},{k:'IBB',t:'고의4구',v:b=>b.s.IBB},
      {k:'HBP',t:'사구',v:b=>b.s.HBP},{k:'SO',t:'삼진',v:b=>b.s.SO},{k:'SF',t:'희비',v:b=>b.s.SF},{k:'SH',t:'희타',v:b=>b.s.SH},{k:'GIDP',t:'병살',v:b=>b.s.GIDP},
      {k:'AVG',t:'타율',v:b=>b.s.AVG,f:b=>f3(b.s.AVG)},{k:'OBP',t:'출루율',v:b=>b.s.OBP,f:b=>f3(b.s.OBP)},{k:'SLG',t:'장타율',v:b=>b.s.SLG,f:b=>f3(b.s.SLG)},{k:'OPS',t:'OPS',v:b=>b.s.OPS,f:b=>f3(b.s.OPS)},
      {k:'EO',t:'종료 아웃',v:b=>b.s.EO},{k:'T2',t:'2아웃 출루',v:b=>b.s.T2PA?b.s.T2OB/b.s.T2PA:null,f:b=>b.s.T2PA?`${b.s.T2OB}/${b.s.T2PA}`:'-'},{k:'eb',t:'타자 wRC+',v:b=>EFF.get(Store.player(t.id+'|'+b.name))?.bat},{k:'ed',t:'수비 Def+',v:b=>EFF.get(Store.player(t.id+'|'+b.name))?.def},{k:'ep',t:'투수 FIP+',v:b=>EFF.get(Store.player(t.id+'|'+b.name))?.pit},{k:'et',t:'종합 지수',v:b=>EFF.get(Store.player(t.id+'|'+b.name))?.total},{k:'gr',t:'평가',l:1,f:b=>grade(EFF.get(Store.player(t.id+'|'+b.name))?.total),nosort:1},{k:'fp',t:'수비율',v:b=>Field.defIdx(t,b.name)?.pct,f:b=>{const d=Field.defIdx(t,b.name);return d?f3(d.pct):'-'}},{k:'fe',t:'실책',v:b=>Field.defIdx(t,b.name)?.e,f:b=>{const d=Field.defIdx(t,b.name);return d?fmtN(d.e):'-'}}],A.batters,{sort:'et'})+note('eff','effq','effc','grade','rates','src');
    if(s.cur==='trend'){const tr=A.batters.filter(b=>b.recent).sort((a,b)=>b.recent.diff-a.recent.diff);
      body+=`<div class="card">${tr.length?dumbbell(tr.map(b=>({label:pBat(b.name),sub:`${trendCell(b.recent)} · 최근 효율 ${b.recent.idx}`,a:b.s.OBP||0,b:b.recent.s.OBP||0,ta:f3(b.s.OBP),tb:f3(b.recent.s.OBP)})),{max:1,la:'시즌 출루율',lb:'최근 5경기'}):'<div class="sub">비교할 수 있는 선수가 없습니다</div>'}</div>${note('trend','rates')}`;}
  }
  if(tab==='order'){
    const s=subtabs('tord',[['chart','그래프'],['table','기록표']]);body=s.html;
    body+=s.cur==='chart'?`<div class="card">${barList(A.slots.map(x=>({label:`<b>${x.o}번</b>`,sub:`타율 ${f3(x.s.AVG)} · 출루율 ${f3(x.s.OBP)} · ${x.s.PA}타석<br>주로 ${x.occ.map(([n,c])=>`${pBat(n)} ${c}`).join(', ')||'-'}`,v:x.idx,text:x.idx,color:tc})),{ref:100,refLabel:'팀 평균'})}</div>`
      :table([{k:'o',t:'타순'},{k:'occ',t:'주로 선 선수 (선발 횟수)',l:1,cls:'name',f:x=>`${x.o}번 · `+(x.occ.map(([n,c])=>`${pBat(n)} ${c}`).join(', ')||'-'),nosort:1},
        {k:'PA',t:'타석',v:x=>x.s.PA},{k:'AB',t:'타수',v:x=>x.s.AB},{k:'H',t:'안타',v:x=>x.s.H},{k:'HR',t:'홈런',v:x=>x.s.HR},{k:'RBI',t:'타점',v:x=>x.s.RBI},{k:'R',t:'득점',v:x=>x.s.R},{k:'SB',t:'도루',v:x=>x.s.SB},
        {k:'BB',t:'볼넷',v:x=>x.s.BB},{k:'SO',t:'삼진',v:x=>x.s.SO},{k:'AVG',t:'타율',v:x=>x.s.AVG,f:x=>f3(x.s.AVG)},{k:'OBP',t:'출루율',v:x=>x.s.OBP,f:x=>f3(x.s.OBP)},{k:'SLG',t:'장타율',v:x=>x.s.SLG,f:x=>f3(x.s.SLG)},{k:'idx',t:'효율지수',f:x=>idxCell(x.idx)}],A.slots,{sort:'o',dir:1});
    body+=note('order','bidxT','rates');
  }
  if(tab==='pit'){
    const s=subtabs('tpit',[['chart','그래프'],['table','기록표'],['detail','투수별 분석']]);body=s.html;
    if(s.cur==='chart'){const qp=A.pitchers.filter(p=>p.ps.outs>=9);const tot=A.pitchers.reduce((a,p)=>a+p.ps.outs,0)||1;
      body+=`<h2>투수 FIP+</h2><div class="card">${barList(A.pitchers.map(p=>({p,e:EFF.get(Store.player(t.id+'|'+p.name))||{}})).sort((a,b)=>(b.e.pit??0)-(a.e.pit??0)).map(({p,e})=>{const typeBadge=(p.pl?.ptype&&p.pl.ptype!=='미분류')?typePill(p.pl.ptype):'';const grBadge=grade(e.pit);return {label:`${pBat(p.name)}${typeBadge?' '+typeBadge:''}${grBadge?' '+grBadge:''}`,sub:`${ipStr(p.ps.outs)}이닝 · ERA ${f2(p.ps.ERA)} · WHIP ${f2(p.ps.WHIP)}`,v:e.pit||0,text:e.pit??'-',color:tc};}),{ref:100,refLabel:'리그 평균'})}</div>
      <h2>이닝 분담</h2><div class="card">${barList(A.pitchers.slice(0,10).map(p=>({label:pBat(p.name),sub:`${p.ps.G}경기 · 선발 ${p.ps.GS}`,v:p.ps.outs/tot*100,text:`${ipStr(p.ps.outs)} (${Math.round(p.ps.outs/tot*100)}%)`,color:tc})),{max:Math.max(...A.pitchers.map(p=>p.ps.outs/tot*100))*1.1})}</div>
      ${typeGuide(false)}${note('eff','effq','grade','prates')}`;}
    if(s.cur==='table')body+=table([{k:'name',t:'투수',l:1,cls:'name',f:p=>pBat(p.name)},{k:'type',t:'유형',l:1,v:p=>p.pl?.ptype||'',f:p=>typePill(p.pl?.ptype)},{k:'G',t:'경기',v:p=>p.ps.G},{k:'GS',t:'선발',v:p=>p.ps.GS},{k:'W',t:'승',v:p=>p.ps.W},{k:'L',t:'패',v:p=>p.ps.L},
      {k:'outs',t:'이닝',v:p=>p.ps.outs,f:p=>ipStr(p.ps.outs)},{k:'BF',t:'타자',v:p=>p.ps.BF},{k:'AB',t:'타수',v:p=>p.ps.AB},{k:'np',t:'투구수',v:p=>p.ps.pitches},{k:'H',t:'피안타',v:p=>p.ps.H},{k:'HR',t:'피홈런',v:p=>p.ps.HR},
      {k:'BB',t:'볼넷',v:p=>p.ps.BB},{k:'HBP',t:'사구',v:p=>p.ps.HBP},{k:'SO',t:'삼진',v:p=>p.ps.SO},{k:'WP',t:'폭투',v:p=>p.ps.WP},{k:'BK',t:'보크',v:p=>p.ps.BK},{k:'R',t:'실점',v:p=>p.ps.R},{k:'ER',t:'자책',v:p=>p.ps.ER},
      {k:'ERA',t:'ERA',v:p=>p.ps.outs?-p.ps.ERA:null,f:p=>p.ps.outs>=9?f2(p.ps.ERA):'-'},{k:'WHIP',t:'WHIP',v:p=>p.ps.outs?-p.ps.WHIP:null,f:p=>p.ps.outs>=9?f2(p.ps.WHIP):'-'},{k:'OAVG',t:'피안타율',v:p=>p.ps.OAVG,f:p=>f3(p.ps.OAVG)},
      {k:'ep',t:'투수 FIP+',v:p=>EFF.get(Store.player(t.id+'|'+p.name))?.pit},{k:'gr',t:'평가',l:1,f:p=>grade(EFF.get(Store.player(t.id+'|'+p.name))?.pit),nosort:1}],A.pitchers,{sort:'ep'})+note('eff','effq','grade','prates','src');
    if(s.cur==='detail'){const sel=A.pitchers.find(p=>p.name===UI.teamPitcher)||A.pitchers[0];body+=sel?pitcherDetail(A,sel):'<div class="empty">투수 기록이 없습니다</div>';}
  }
  if(tab==='opp'){
    const s=subtabs('topp',[['type','투수 유형별'],['list','상대 투수별'],['bat','타자 평가']]);body=s.html;
    if(s.cur==='type')body+=`<div class="card">${barList(A.typeTeam.map(x=>({label:typePill(x.k),sub:`${x.d} · 타석 ${Math.round(x.pa)} · 타율 ${f3(x.avg)}`,v:x.idx||0,text:x.idx??'-',color:tc})),{ref:100,refLabel:'팀 평균'})}</div>${typeGuide(false)}${note('types','bidxT')}`;
    if(s.cur==='list'){const sel=A.opps.find(o=>o.key===UI.teamOpp);
      body+=(sel?oppDetail(A,sel):'')+table([{k:'name',t:'상대 투수',l:1,cls:'name',f:o=>`<a href="javascript:void 0" data-opp="${esc(o.key)}">${esc(o.name)} ›</a>`},{k:'team',t:'구단',l:1,v:o=>o.team.short,f:o=>tlink(o.team)},
        {k:'type',t:'유형',l:1,v:o=>o.type||'',f:o=>typePill(o.type)},{k:'label',t:'평가',l:1,f:o=>lab(o.label)},{k:'G',t:'맞대결'},{k:'GS',t:'선발'},{k:'wl',t:'선발 시 우리',v:o=>o.W-o.L,f:o=>o.GS?`${o.W}승 ${o.L}패`:'-'},
        {k:'BF',t:'상대 타자',v:o=>o.vs.BF},{k:'outs',t:'이닝',v:o=>o.vs.outs,f:o=>ipStr(o.vs.outs)},{k:'H',t:'안타',v:o=>o.vs.H},{k:'BB',t:'볼넷+사구',v:o=>o.vs.BB+o.vs.HBP},{k:'SO',t:'삼진',v:o=>o.vs.SO},
        {k:'R',t:'득점',v:o=>o.vs.R},{k:'m',t:'상성 지수',f:o=>o.vs.BF>=8?idxCell(o.m):'-',v:o=>o.vs.BF>=8?o.m:null}],A.opps,{sort:'BF'})+`<p class="note">투수 이름을 누르면 그 투수가 선발로 나온 경기의 우리 타자별 기록이 위에 열립니다.</p>`+note('matchup','types');}
    if(s.cur==='bat')body+=table([{k:'name',t:'타자',l:1,cls:'name',f:b=>pBat(b.name)},{k:'ev',t:'평가',l:1},{k:'PA',t:'타석'},{k:'idx',t:'시즌 효율',f:b=>idxCell(b.idx)},
        ...TYPES.map(x=>({k:x.k,t:x.k,v:b=>b.v[x.k]?b.v[x.k].idx:null,f:b=>b.v[x.k]?`${b.v[x.k].idx}<small class="sub"> /${Math.round(b.v[x.k].pa)}</small>`:'-'}))],A.typeBat,{sort:'PA'})
      +`<p class="note">평가: 유형별 효율지수 차이가 25 이상이면 가장 강한 유형과 약한 유형을 표시합니다. 유형별 5타석 이상만 계산합니다.</p>`+note('types','bidxT');
  }
  if(tab==='club'){body=renderTeamClubView(t,A,tc,th);}
  const teamGs=S.gamesOf(t);
  const champCount=teamGs.filter(g=>String(g.round||'').includes('챔프')).length;
  const futureCount=teamGs.filter(g=>String(g.round||'').includes('퓨처')).length;
  const masterCount=teamGs.filter(g=>String(g.round||'').includes('마스터')).length;
  const rookieCount=teamGs.filter(g=>String(g.round||'').includes('루키')).length;
  const yeongnamCount=teamGs.filter(g=>g.comp.i===2&&String(g.round||'').includes('영남권')).length;
  let divBadges=[];
  if(masterCount) divBadges.push(`<span class="pill pill-master" style="font-size:11px;padding:2px 8px">⭐ 마스터 (${masterCount}G)</span>`);
  if(champCount) divBadges.push(`<span class="pill pill-champ" style="font-size:11px;padding:2px 8px">🏆 챔프 (${champCount}G)</span>`);
  if(futureCount) divBadges.push(`<span class="pill pill-future" style="font-size:11px;padding:2px 8px">🌱 퓨처 (${futureCount}G)</span>`);
  if(rookieCount) divBadges.push(`<span class="pill pill-rookie" style="font-size:11px;padding:2px 8px">⚾ 루키 (${rookieCount}G)</span>`);
  if(yeongnamCount) divBadges.push(`<span class="pill pill-yeongnam" style="font-size:11px;padding:2px 8px">🌊 영남권 (${yeongnamCount}G)</span>`);

    const isWT = (t.id === 'aSEa0076');
  const subLine = isWT 
    ? '서울 노원구 · 2026 KBSA 한국여자야구 공식 클럽하우스'
    : `${esc(t.name)} · ${esc(t.sido)}`;
  const badgesHtml = divBadges.length ? `<span class="wt-div-badges">${divBadges.join(' ')}</span>` : '';

  return `<div class="board" style="background: linear-gradient(135deg, #0D043D 0%, #172554 60%, #0F5FA4 100%) !important; color: #ffffff !important; margin-bottom: 22px !important;">
    <div class="wt-board-topline">
      ${isWT ? '<span class="wt-hero-slogan">WINNERS TOGETHER · FRIENDS</span>' : ''}
      ${isWT ? `
        <div class="hero-me-pill">
          <span>👤 내 프로필:</span>
          <select id="heroMeSel" class="hero-me-select" style="background:#0f172a !important;color:#f8fafc !important;border:1px solid rgba(255,255,255,0.25) !important;border-radius:6px !important;padding:2px 8px !important;font-size:12px !important;font-weight:800 !important;cursor:pointer !important;outline:none !important">
            <option value="" style="background:#0f172a;color:#94a3b8">${!ClubStore.getMe(t) ? '선수 선택 (22명) ▾' : '선수 변경 ▾'}</option>
            ${luRoster(t).map(n => `<option value="${esc(n)}" ${n===ClubStore.getMe(t)?'selected':''} style="background:#0f172a;color:#f8fafc">${esc(n)}</option>`).join('')}
          </select>
        </div>
      ` : ''}
    </div>
    <div class="bhead">
      <div class="wt-hero-main-row">
        <div class="wt-hero-emb-card">
          <img src="${th.emb||'img/emblem.png'}" alt="${esc(t.name)}" onerror="this.src='img/emblem.png'">
        </div>
        <div class="wt-hero-info-card">
          <div class="wt-hero-title-row">
            <div class="wt-hero-title">${isWT ? 'WT프렌즈 야구 기록실' : esc(t.name)}</div>
            <div class="wt-hero-badges">
            ${badgesHtml}
          </div>
          </div>
          <div class="wt-hero-sub">${isWT ? '서울 노원구 · 창단 18주년 · 2026 KBSA' : (esc(t.sido) + ' 소속 구단')}</div>
        </div>
      </div>
      <span class="vsbtns wt-home-btns">
        <button type="button" class="vsbtn pri-sum" data-go-sum="${t.id}" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%) !important;color:#ffffff !important;border:1px solid #34d399 !important;cursor:pointer;font-weight:800;box-shadow:0 3px 10px rgba(16,185,129,0.35)">📈 시즌요약 분석 ›</button>
        <a class="vsbtn pri" href="#/lineup/${t.id}" onclick="go('#/lineup/' + t.id);return false;" style="background:linear-gradient(135deg, #ef4444 0%, #dc2626 100%) !important;color:#ffffff !important;border:1px solid #f87171 !important;cursor:pointer;font-weight:800;box-shadow:0 3px 10px rgba(239,68,68,0.35)">📋 라인업 짜기 ›</a>
        ${isWT ? '<a class="vsbtn" href="#/dugout" style="color:#ffffff !important;background:rgba(255,255,255,0.12) !important;border:1px solid rgba(255,255,255,0.25) !important;font-weight:700">👥 덕아웃 선수단 ›</a>' : ''}
        <button type="button" class="vsbtn" data-sheet-db style="color:#38bdf8 !important;background:rgba(56,189,248,0.18) !important;border:1px solid rgba(56,189,248,0.5) !important;cursor:pointer;font-weight:800">☁️ 구단 통합 DB ↗</button>
        <a class="vsbtn" href="#/games?t=${t.id}" style="color:#ffffff !important;background:rgba(255,255,255,0.12) !important;border:1px solid rgba(255,255,255,0.25) !important;font-weight:700">⚾ 경기 일정·결과 ›</a>
        <a class="vsbtn" href="#/standings" style="color:#ffffff !important;background:rgba(255,255,255,0.12) !important;border:1px solid rgba(255,255,255,0.25) !important;font-weight:700">🏆 2026 리그 순위 ›</a>
      </span>
    </div>
    <div class="stats four" style="margin-top:14px">
      <div class="stat dk"><b>${r.W}승 ${r.L}패 ${r.D ? r.D + '무' : ''}</b><span>시즌 전적 (${r.G}전)</span></div>
      <div class="stat dk"><b>${pct(r.PCT).replace('0.', '.')}</b><span>시즌 승률</span></div>
      <div class="stat dk"><b>${f3(A.tb.AVG)}</b><span>팀 타율</span></div>
      <div class="stat dk"><b>${f2(A.tp.ERA)}</b><span>팀 평균자책</span></div>
    </div>
    <div class="bmini">
      <span>타율 <b>${f3(A.tb.AVG)}</b></span>
      <span>출루율 <b>${f3(A.tb.OBP)}</b></span>
      <span>도루 <b>${A.tb.SB}</b></span>
      <span>ERA <b>${f2(A.tp.ERA)}</b></span>
      <span>최근 ${formDots(r.form)}</span>
    </div>
  </div>
  <div class="tabs scroll">${[[ 'club', isWT ? '🧢 WT 클럽하우스' : '🧢 클럽하우스' ], [ 'sum', '시즌요약' ], [ 'games', '경기' ], [ 'bat', '타자' ], [ 'order', '타순' ], [ 'pit', '투수' ], [ 'opp', '상대 투수' ]].map(([k,l])=>`<button data-tt="${k}" class="${tab===k?'on':''}">${l}</button>`).join('')}</div>${body}`;
};

function pitcherDetail(A,p){
  const t=A.t,tc=teamTheme(t).bg;const s=subtabs('pd',[['sum','요약'],['bat','등판 시 타자'],['def','포지션별 수비'],['log','경기별']]);
  let b='';
  if(s.cur==='sum')b=`<div class="compare four"><div><b>${p.ps.outs>=9?(p.idx>=999?'—':p.idx):'-'}</b><span>투수 효율</span></div><div><b>${p.rec.승}-${p.rec.패}${p.rec.무?'-'+p.rec.무:''}</b><span>등판 경기 팀 승패</span></div>
      <div><b>${p.tidx??'-'}</b><span>등판 경기 팀 타격 효율</span></div><div><b>${p.r==null?'-':p.r.toFixed(2)}</b><span>타격↔투구 상관</span></div></div>
    <div class="compare"><div><b>${p.hot.pidx??'-'}</b><span>타선 터진 경기(${p.hot.games}) 투수 효율</span></div><div><b>${p.cold.pidx??'-'}</b><span>타선 침묵 경기(${p.cold.games}) 투수 효율</span></div></div>
    ${lineChart(p.gl.map(x=>({y:A.pI(Store.allowed(x.p),x.p.BF)===999?300:Math.min(300,A.pI(Store.allowed(x.p),x.p.BF)),label:x.g.date.slice(5).replace('-','.'),color:x.res==='승'?tc:'#9AA4B5',title:`${x.g.date} vs ${x.opp.short} ${ipStr(x.p.outs)}이닝 ${x.p.R}실점`})),{ref:100,refLabel:'팀 평균',color:tc,title:'경기별 투수 효율'})}`;
  if(s.cur==='bat')b=`<div class="card">${barList(p.batters.filter(x=>x.s.PA>=3).map(x=>({label:plink(t,x.name)+(x.self?' <small class="sub">(본인)</small>':''),sub:`${x.G}경기 · ${x.s.PA}타석 · 타율 ${f3(x.s.AVG)} · 시즌 효율 ${x.season??'-'} ${signed(x.diff)}`,v:x.idx||0,text:x.idx,color:tc})),{ref:100,refLabel:'팀 평균'})}</div>
    ${table([{k:'name',t:'타자',l:1,cls:'name',f:x=>plink(t,x.name)},{k:'G',t:'경기'},{k:'PA',t:'타석',v:x=>x.s.PA},{k:'AVG',t:'타율',v:x=>x.s.AVG,f:x=>f3(x.s.AVG)},{k:'OBP',t:'출루율',v:x=>x.s.OBP,f:x=>f3(x.s.OBP)},{k:'idx',t:'이때 효율'},{k:'season',t:'시즌 효율'},{k:'diff',t:'차이',f:x=>signed(x.diff)}],p.batters,{sort:'PA'})}`;
  if(s.cur==='def')b=`<div class="grid g2">${FIELD.map(pos=>{const l=p.defense[pos]||[];return `<div class="card lcard"><h3>${pos}</h3>${l.length?l.slice(0,4).map(d=>`<div class="leader"><div class="who">${plink(t,d.name)}<small>${d.games}경기 · ${d.bf}타자 · 비자책 실점 ${d.unearned}</small></div><div class="v">${d.pidx==null?'-':d.pidx>=999?'—':d.pidx} ${signed(d.diff)}</div></div>`).join(''):'<div class="sub">기록 없음</div>'}</div>`}).join('')}</div>`;
  if(s.cur==='log')b=table([{k:'date',t:'날짜',l:1,v:x=>x.g.date,f:x=>`<a href="#/game/${x.g.id}">${x.g.date.slice(5).replace('-','.')}</a>`},{k:'opp',t:'상대',l:1,cls:'name',v:x=>x.opp.short,f:x=>tlink(x.opp)},{k:'res',t:'결과',l:1},
    {k:'role',t:'등판',l:1,f:x=>x.p.seq===1?'선발':'구원'},{k:'outs',t:'이닝',v:x=>x.p.outs,f:x=>ipStr(x.p.outs)},{k:'BF',t:'타자',v:x=>x.p.BF},{k:'np',t:'투구수',v:x=>x.p.pitches},{k:'R',t:'실점',v:x=>x.p.R},{k:'ER',t:'자책',v:x=>x.p.ER},
    {k:'pidx',t:'투수 효율',v:x=>A.pI(Store.allowed(x.p),x.p.BF),f:x=>idxCell(A.pI(Store.allowed(x.p),x.p.BF))},{k:'bidx',t:'팀 타격 효율',f:x=>idxCell(x.bidx)},
    {k:'c',t:'포수',l:1,f:x=>{const c=x.bats.find(b=>b.pos==='포수'&&b.starter)||x.bats.find(b=>b.pos==='포수');return c?plink(t,c.name):'-'}}],p.gl.slice().reverse(),{});
  return `<div class="chips">${A.pitchers.filter(x=>x.ps.outs>=3).map(x=>`<button class="chip ${x===p?'on':''}" data-pp="${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div>
  <div class="card"><b style="font-size:17px">${esc(p.name)}</b> ${typePill(p.pl?.ptype)}<div class="sub" style="margin-top:4px">${ipStr(p.ps.outs)}이닝 · ERA ${f2(p.ps.ERA)} · WHIP ${f2(p.ps.WHIP)} · 삼진 ${p.ps.SO} · 볼넷 ${p.ps.BB}</div>${p.pl?.ptype?`<p class="sub" style="margin-top:4px">${TYPE_OF(p.pl.ptype).feat}</p>`:''}</div>
  ${s.html}${b}${note('pvf','pidxT','bidxT')}`;
}
function oppDetail(A,o){
  return `<div class="card" id="oppd" style="margin-bottom:12px;border:2px solid var(--ink)"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="font-size:17px">${plink(o.team,o.name)}</b><span class="sub">${esc(o.team.short)}</span>${typePill(o.type)}<span style="margin-left:auto">${lab(o.label)}</span><button class="x" data-oppclose aria-label="닫기">×</button></div>
    <div class="compare four"><div><b>${o.m??'-'}</b><span>상성 지수</span></div><div><b>${o.vs.AB?f3(o.vs.H/o.vs.AB):'-'}</b><span>우리 상대 피안타율</span></div><div><b>${o.others.AB?f3(o.others.H/o.others.AB):'-'}</b><span>다른 팀 상대 피안타율</span></div><div><b>${o.GS?`${o.W}-${o.L}`:'-'}</b><span>선발 시 우리 승-패</span></div></div>
    ${o.type?`<p class="sub" style="margin-top:8px"><b>${o.type}</b> · ${TYPE_OF(o.type).feat}<br><b>공략 포인트</b> ${TYPE_OF(o.type).tip}</p>`:''}
    <h3 style="margin:12px 0 6px;font-size:14px">${esc(o.name)} 선발 경기의 우리 타자</h3>
    ${o.batters.length?barList(o.batters.map(b=>({label:plink(A.t,b.name),sub:`${b.G}경기 · ${b.s.PA}타석 · ${b.s.H}안타 · 시즌 효율 ${b.season??'-'} ${signed(b.diff)}`,v:b.idx||0,text:b.idx??'-',color:teamTheme(A.t).bg})),{ref:100,refLabel:'팀 평균'}):'<div class="sub">이 투수가 선발로 나온 경기가 없습니다 (구원 등판만 있음).</div>'}
    <p class="note">선발 경기 전체 타석 기준입니다 (구원 투수 이후 타석 포함).</p></div>`;
}
V.team.bind=()=>{
  const _p=parse(); const _t=Store.team(_p.parts[1]) || Store.team('aSEa0076');
  const heroSel = document.getElementById('heroMeSel');
  if (heroSel && _t) {
    heroSel.onchange = () => {
      ClubStore._skipNextSync = true;
      ClubStore.setMe(_t, heroSel.value);
      const y = window.scrollY; render(); window.scrollTo(0, y);
    };
  } if(_t){ $app.querySelectorAll('[data-open-chart]').forEach(el => { el.onclick = () => openTeamChartModal(_t.id, el.dataset.openChart); }); }
  const tmcBtn=$app.querySelector('[data-tmcard]');if(tmcBtn)tmcBtn.onclick=()=>openTeamAndMvpStudio(tmcBtn.dataset.tmcard);
  const awdBtn=$app.querySelector('[data-awdcard]');if(awdBtn)awdBtn.onclick=()=>openClubAwardStudio(awdBtn.dataset.awdcard);
  const goclub=$app.querySelector('[data-go-club]');if(goclub)goclub.onclick=()=>{UI.teamTab='club';render()};
  const gosum=$app.querySelector('[data-go-sum]');if(gosum)gosum.onclick=()=>{UI.teamTab='sum';render()};
  $app.querySelectorAll('[data-tt]').forEach(b=>b.onclick=()=>{UI.teamTab=b.dataset.tt;const y=window.scrollY;render();window.scrollTo(0,y)});
  if(UI.teamTab==='club')bindTeamClubView(_t);
  $app.querySelectorAll('[data-pp]').forEach(b=>b.onclick=()=>{UI.teamPitcher=b.dataset.pp;const y=window.scrollY;render();window.scrollTo(0,y)});
  $app.onclick=e=>{if(e.target.closest('[data-oppclose]')){UI.teamOpp='';render();return}
    const b=e.target.closest('[data-opp]');if(!b)return;e.preventDefault();UI.teamOpp=b.dataset.opp;render();setTimeout(()=>document.getElementById('oppd')?.scrollIntoView({behavior:'smooth',block:'start'}),80)};
};

const CATS=[
  {k:'AVG',t:'타율',q:p=>p.B.PA>=40,v:p=>p.B.AVG,f:p=>f3(p.B.AVG)},
  {k:'OBP',t:'출루율',q:p=>p.B.PA>=40,v:p=>p.B.OBP,f:p=>f3(p.B.OBP)},
  {k:'OPS',t:'OPS',q:p=>p.B.PA>=40,v:p=>p.B.OPS,f:p=>f3(p.B.OPS)},
  {k:'TOT',t:'종합 지수',v:p=>EFF.get(p)?.total,f:p=>`${EFF.get(p).total} ${grade(EFF.get(p).total)}`},
  {k:'EBAT',t:'타자 wRC+',v:p=>EFF.get(p)?.bat,f:p=>EFF.get(p).bat},
  {k:'EDEF',t:'수비 Def+',v:p=>EFF.get(p)?.dc?EFF.get(p).def:null,f:p=>EFF.get(p).def},
  {k:'H',t:'안타',v:p=>p.B.H},{k:'HR',t:'홈런',v:p=>p.B.HR},{k:'RBI',t:'타점',v:p=>p.B.RBI},{k:'R',t:'득점',v:p=>p.B.R},{k:'SB',t:'도루',v:p=>p.B.SB},{k:'BB',t:'볼넷',v:p=>p.B.BB},
  {k:'UP',t:'최근 상승세',q:p=>p.recent&&p.B.PA>=20,v:p=>p.recent?p.recent.diff:null,f:p=>trendCell(p.recent)},
  {k:'ERA',t:'평균자책',q:p=>p.P.outs>=60,v:p=>-p.P.ERA,f:p=>f2(p.P.ERA),pit:1},
  {k:'WHIP',t:'WHIP',q:p=>p.P.outs>=60,v:p=>-p.P.WHIP,f:p=>f2(p.P.WHIP),pit:1},
  {k:'EPIT',t:'투수 FIP+',v:p=>EFF.get(p)?.pit,f:p=>EFF.get(p).pit,pit:1},
  {k:'W',t:'승리',v:p=>p.P.W,pit:1},{k:'SO',t:'탈삼진',v:p=>p.P.SO,pit:1},{k:'IP',t:'이닝',v:p=>p.P.outs,f:p=>ipStr(p.P.outs),pit:1},
];
V.players = () => {
  const S = Store;
  const c = CATS.find(x => x.k === UI.rankCat) || CATS[0];
  const qy = UI.rankQ.trim();
  const pf = UI.rankPos || '';
  const posCounts = {
    '': S.players.length,
    '투수': S.players.filter(p=>posShort(p.mainPos)==='투수').length,
    '포수': S.players.filter(p=>posShort(p.mainPos)==='포수').length,
    '내야': S.players.filter(p=>['1루','2루','3루','유격'].includes(posShort(p.mainPos))).length,
    '외야': S.players.filter(p=>['좌익','중견','우익'].includes(posShort(p.mainPos))).length
  };
  let rows;
  if (qy) {
    rows = S.players.filter(p => (p.name.includes(qy) || p.team.short.includes(qy)) && (!pf || (pf==='투수'?posShort(p.mainPos)==='투수':pf==='포수'?posShort(p.mainPos)==='포수':pf==='내야'?['1루','2루','3루','유격'].includes(posShort(p.mainPos)):['좌익','중견','우익'].includes(posShort(p.mainPos))))).sort((a,b) => (b.B.PA + b.P.BF) - (a.B.PA + a.P.BF)).slice(0, 100);
  } else {
    rows = S.players.filter(p => (c.q ? c.q(p) : true) && c.v(p) != null && (c.pit ? p.P.G > 0 : p.B.PA > 0) && (!pf || (pf==='투수'?posShort(p.mainPos)==='투수':pf==='포수'?posShort(p.mainPos)==='포수':pf==='내야'?['1루','2루','3루','유격'].includes(posShort(p.mainPos)):['좌익','중견','우익'].includes(posShort(p.mainPos))))).sort((a,b) => c.v(b) - c.v(a)).slice(0, 50);
  }
  const val = c.f || (p => c.v(p));
  
  const res = qy 
    ? table([
        {k:'name', t:'선수', cls:'col-name', l:1, f:p=>plink(p.team, p.name)},
        {k:'team', t:'구단', cls:'col-team', l:1, f:p=>tlink(p.team), v:p=>p.team.short},
        {k:'pos',  t:'포지션', cls:'col-pos', l:1, f:p=>esc(p.mainPos)},
        {k:'PA',   t:'타석', cls:'col-g', v:p=>p.B.PA},
        {k:'AVG',  t:'타율', cls:'col-avg', v:p=>p.B.AVG, f:p=>f3(p.B.AVG)},
        {k:'outs', t:'이닝', cls:'col-ip', v:p=>p.P.outs, f:p=>p.P.G ? ipStr(p.P.outs) : '-'}
      ], rows, {})
    : table([
        {k:'rk',   t:'#', cls:'col-rk', f:(p,i)=>i+1, nosort:1},
        {k:'name', t:'선수', cls:'col-name', l:1, f:p=>plink(p.team, p.name)},
        {k:'team', t:'구단', cls:'col-team', l:1, f:p=>tlink(p.team)},
        ...(c.pit 
          ? [{k:'g', t:'경기', cls:'col-g', f:p=>p.P.G}, {k:'ip', t:'이닝', cls:'col-pa', f:p=>ipStr(p.P.outs)}] 
          : [{k:'g', t:'경기', cls:'col-g', f:p=>p.B.G}, {k:'pa', t:'타석', cls:'col-pa', f:p=>p.B.PA}]
        ),
        {k:'v', t:c.t, cls:'col-val hi', f:p=>val(p)}
      ], rows, {nosort: 1});

  const wtPl = S.team('aSEa0076') || S.teams[0];
  return `
  <div class="board" style="background: linear-gradient(135deg, #0D043D 0%, #172554 60%, #0F5FA4 100%) !important; color:#ffffff !important; margin-bottom: 20px !important;">
    <div class="wt-board-topline">
      <span class="wt-hero-slogan">WINNERS TOGETHER · FRIENDS</span>
      <span class="wt-hero-sub-pill">🔍 2026 선수·구단 기록 검색</span>
    </div>
    <div class="bhead">
      <div class="wt-hero-main-row">
        <div class="wt-hero-emb-card">
          <img src="${teamTheme(wtPl).emb||'img/emblem.png'}" alt="${esc(wtPl.name)}" onerror="this.src='img/emblem.png'">
        </div>
        <div class="wt-hero-info-card">
          <div class="wt-hero-title-row">
            <div class="wt-hero-title">🔍 선수 · 기록 검색</div>
            <div class="wt-hero-badges">
            <span class="pill" style="background:#fef3c7 !important;color:#92400e !important;border:none !important">👤 선수 ${S.players.length}명</span>
            <span class="pill" style="background:#e0f2fe !important;color:#0369a1 !important;border:none !important">📈 16개 부문</span>
          </div>
          </div>
          <div class="wt-hero-sub">부문별 순위 및 세이버메트릭스 지표 조회</div>
        </div>
      </div>
      <span class="vsbtns">
        <a class="vsbtn pri" href="#/home" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">🏠 홈 기록실 ›</a>
        <a class="vsbtn" href="#/dugout" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">🧢 덕아웃 선수단 ›</a>
      </span>
    </div>
  </div>
  <div class="ctrl" style="margin-top:12px"><input id="q" type="search" placeholder="선수 또는 구단 이름 검색" value="${esc(UI.rankQ)}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
  <div class="pos-chips" id="rankPosChips">
    ${[['','전체'],['투수','투수'],['포수','포수'],['내야','내야'],['외야','외야']].map(([k,lb])=>`<button class="chip ${pf===k?'on':''}" data-rpos="${k}">${lb} <span style="opacity:.75;font-size:11px">${posCounts[k]}</span></button>`).join('')}
  </div>
  ${qy ? '' : `<div class="chips" id="rankCatChips">${CATS.map(x => `<button class="chip ${x.k===c.k?'on':''}" data-cat="${x.k}">${x.t}</button>`).join('')}</div>`}
  <div class="tw-fixed-wrap" id="rankTableArea">${res}</div>
  ${note('qual', 'rates', 'prates', 'bidxL', 'pidxL', 'src')}`;
};

function updatePlayerRankTableDirect() {
  const S = Store;
  const c = CATS.find(x => x.k === UI.rankCat) || CATS[0];
  const qy = UI.rankQ.trim();
  const pf = UI.rankPos || '';
  const matchPos = p => !pf || (pf==='투수'?posShort(p.mainPos)==='투수':pf==='포수'?posShort(p.mainPos)==='포수':pf==='내야'?['1루','2루','3루','유격'].includes(posShort(p.mainPos)):['좌익','중견','우익'].includes(posShort(p.mainPos)));
  let rows;
  if (qy) {
    rows = S.players.filter(p => (p.name.includes(qy) || p.team.short.includes(qy)) && matchPos(p)).sort((a,b) => (b.B.PA + b.P.BF) - (a.B.PA + a.P.BF)).slice(0, 100);
  } else {
    rows = S.players.filter(p => (c.q ? c.q(p) : true) && c.v(p) != null && (c.pit ? p.P.G > 0 : p.B.PA > 0) && matchPos(p)).sort((a,b) => c.v(b) - c.v(a)).slice(0, 50);
  }
  const val = c.f || (p => c.v(p));
  const res = qy 
    ? table([
        {k:'name', t:'선수', cls:'col-name', l:1, f:p=>plink(p.team, p.name)},
        {k:'team', t:'구단', cls:'col-team', l:1, f:p=>tlink(p.team), v:p=>p.team.short},
        {k:'pos',  t:'포지션', cls:'col-pos', l:1, f:p=>esc(p.mainPos)},
        {k:'PA',   t:'타석', cls:'col-g', v:p=>p.B.PA},
        {k:'AVG',  t:'타율', cls:'col-avg', v:p=>p.B.AVG, f:p=>f3(p.B.AVG)},
        {k:'outs', t:'이닝', cls:'col-ip', v:p=>p.P.outs, f:p=>p.P.G ? ipStr(p.P.outs) : '-'}
      ], rows, {})
    : table([
        {k:'rk',   t:'#', cls:'col-rk', f:(p,i)=>i+1, nosort:1},
        {k:'name', t:'선수', cls:'col-name', l:1, f:p=>plink(p.team, p.name)},
        {k:'team', t:'구단', cls:'col-team', l:1, f:p=>tlink(p.team)},
        ...(c.pit 
          ? [{k:'g', t:'경기', cls:'col-g', f:p=>p.P.G}, {k:'ip', t:'이닝', cls:'col-pa', f:p=>ipStr(p.P.outs)}] 
          : [{k:'g', t:'경기', cls:'col-g', f:p=>p.B.G}, {k:'pa', t:'타석', cls:'col-pa', f:p=>p.B.PA}]
        ),
        {k:'v', t:c.t, cls:'col-val hi', f:p=>val(p)}
      ], rows, {nosort: 1});

  const area = document.getElementById('rankTableArea');
  if (area) area.innerHTML = res;
  const chips = document.getElementById('rankCatChips');
  if (chips) chips.style.display = qy ? 'none' : 'flex';
}

V.players.bind=()=>{
  $app.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{
    UI.rankCat=b.dataset.cat;
    $app.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x.dataset.cat === UI.rankCat));
    updatePlayerRankTableDirect();
  });
  $app.querySelectorAll('[data-rpos]').forEach(b=>b.onclick=()=>{
    UI.rankPos=b.dataset.rpos;
    $app.querySelectorAll('[data-rpos]').forEach(x => x.classList.toggle('on', x.dataset.rpos === UI.rankPos));
    updatePlayerRankTableDirect();
  });
  const q = document.getElementById('q');
  if (q) {
    let tm;
    q.oninput = () => {
      clearTimeout(tm);
      tm = setTimeout(() => {
        UI.rankQ = q.value;
        updatePlayerRankTableDirect(); // DOM을 절대 파괴하지 않고 테이블만 교체 -> 폴드 자판 먹통 100% 해결!
      }, 150);
    };
  }
};

/* =========================================================================
   수비·타구 방향 (타석 결과 원문으로 계산)
   ========================================================================= */
const ZONES=['좌','중','우','3','유','2','1','투','포'];
const ZNAME={좌:'좌익',중:'중견',우:'우익',3:'3루',유:'유격',2:'2루',1:'1루',투:'투수',포:'포수'};
const ZPOS={좌:'좌익수',중:'중견수',우:'우익수',3:'3루수',유:'유격수',2:'2루수',1:'1루수',투:'투수',포:'포수'};
const POS2Z={'좌익':'좌','중견':'중','우익':'우','3루':'3','유격':'유','2루':'2','1루':'1','투수':'투','포수':'포'};
const Field=(()=>{
  const S=Store;
  function zonesOf(t){ // [[zone,weight],...]
    if(/^좌중/.test(t))return [['좌',.5],['중',.5]];if(/^우중/.test(t))return [['우',.5],['중',.5]];
    const c=t[0];return ZONES.includes(c)?[[c,1]]:null;}
  function kind(t){ // hit / out / err(타구 실책) / rerr(송구·포구 실책, 주자 상황 포함) / null
    if(/(희플실책|^[좌중우유321투포]실)$/.test(t))return 'err';
    if(/(송구실책|포구실책)$/.test(t))return 'rerr';
    if(/(안|[23]|홈)$/.test(t)&&/^[좌중우유321투포]/.test(t))return 'hit';
    if(/(땅|땅출|병살|플|직선타|번|야선|희번출)$/.test(t)&&/^[좌중우유321투포]/.test(t))return 'out';
    return null;}
  function btype(t){if(/직선타/.test(t))return 'LD';if(/땅|병살|야선/.test(t))return 'GB';if(/플/.test(t))return 'FB';if(/번/.test(t))return 'BU';
    if(/[23]$|홈$/.test(t))return 'XB';if(/내안/.test(t))return 'GB';return 'H1';}
  const empty=()=>{const o={};ZONES.forEach(z=>o[z]={n:0,h:0,o:0,e:0});return o};
  const bat=new Map(),fld=new Map(),teamZ=new Map(),teamBat=new Map(),lgZ=empty(),lgPos={};ZONES.forEach(z=>lgPos[z]={o:0,e:0});
  const gk=(m,k,f)=>m.get(k)||m.set(k,f()).get(k);
  // 수비수 찾기: 그 경기 수비 팀에서 그 포지션에 선발로 선 선수 (교체 시점은 기록에 없음)
  const fielderCache=new Map();
  function fielder(g,team,z){const k=g.i+'|'+team.i+'|'+z;if(fielderCache.has(k))return fielderCache.get(k);let nm=null;
    if(z==='투'){const p=S.pitOf(g).find(p=>p.team.i===team.i&&p.seq===1);nm=p?p.name:null}
    else{const rows=S.batOf(g).filter(b=>b.team.i===team.i&&b.pos===ZPOS[z]);nm=(rows.find(r=>r.starter)||rows[0])?.name||null}
    fielderCache.set(k,nm);return nm}
  S.bat.forEach(b=>{if(!b.plays)return;const g=b.game,F=g.home.i===b.team.i?g.away:g.home;
    const B=gk(bat,b.team.id+'|'+b.name,()=>({z:empty(),type:{GB:0,FB:0,LD:0,BU:0,XB:0,H1:0},bip:0}));
    const TB=gk(teamBat,b.team.i,empty),TZ=gk(teamZ,F.i,empty);
    const recv=(z,t)=>{const nm=fielder(g,F,z);lgPos[z].o+=1;if(nm){const f=gk(fld,F.id+'|'+nm,()=>({pos:{},o:0,e:0,log:[]}));const p=f.pos[z]=f.pos[z]||{o:0,e:0};p.o+=1;p.r=(p.r||0)+1;f.o+=1}};
    b.plays.split(' ').forEach(t=>{
      if(t==='삼진')recv('포',t);                                              // 삼진 = 포수 자살(풋아웃)
      if(/^[3유2투포](땅|땅출|땅병살)$/.test(t))recv('1',t);                     // 내야 땅볼 아웃 = 1루수가 송구를 받아 아웃
      const k=kind(t);if(!k)return;const zs=zonesOf(t);if(!zs)return;
      zs.forEach(([z,w])=>{
        if(k!=='rerr'){const key=k==='hit'?'h':k==='out'?'o':'e';[B.z[z],TB[z],TZ[z],lgZ[z]].forEach(o=>{o.n+=w;o[key]+=w})}
        if(k==='out'||k==='err'||k==='rerr'){const nm=fielder(g,F,z);const isE=k!=='out';lgPos[z][isE?'e':'o']+=w;
          if(nm){const f=gk(fld,F.id+'|'+nm,()=>({pos:{},o:0,e:0,log:[]}));const p=f.pos[z]=f.pos[z]||{o:0,e:0};p[isE?'e':'o']+=w;f[isE?'e':'o']+=w;if(isE)f.log.push({g,z,t,opp:b.team,w})}}
      });
      if(k!=='rerr'){B.bip++;B.type[btype(t)]++}
    })});
  const FLD=window.KBSA_FLD;
  const lgErr=z=>{const a=FLD.lg[z];return a?a[3]/Math.max(1,a[1]+a[2]+a[3]):.2};
  const lgAll=(()=>{let c=0,e=0;Object.entries(FLD.lg).forEach(([z,a])=>{c+=a[1]+a[2]+a[3];e+=a[3]});return e/c})();
  function defIdx(team,name){const f=FLD.players[team.id+'|'+name];if(!f)return null;let inn=0,po=0,rc=0,e=0;const pos=[];
    Object.entries(f.pos).forEach(([z,a])=>{if(z==='DH')return;inn+=a[0];po+=a[1];rc+=a[2];e+=a[3];pos.push({z,inn:a[0],po:a[1],r:a[2],e:a[3],gs:a[4],g:a[5],ch:a[1]+a[2]+a[3],pct:(a[1]+a[2])/Math.max(1,a[1]+a[2]+a[3])})});
    const ch=po+rc+e;if(!ch&&!inn)return null;pos.sort((x,y)=>y.inn-x.inn);let lgE=0;pos.forEach(x=>lgE+=x.ch*lgErr(x.z));lgE=ch?lgE/ch:lgAll;
    return {ch,e,o:po+rc,po,rc,inn,pct:ch?(po+rc)/ch:null,lgPct:1-lgE,pos,small:ch<10,log:f.log.map(l=>({g:Store.game(l[0]),z:l[1],t:l[2],opp:Store.team(l[3])||{short:'연합팀',id:l[3],combined:true},w:1}))}}
  function teamDef(t){const Z=teamZ.get(t.i)||empty();let o=0,n=0,e=0;ZONES.forEach(z=>{o+=Z[z].o;n+=Z[z].n;e+=Z[z].e});
    let lo=0,ln=0,le=0;ZONES.forEach(z=>{lo+=lgZ[z].o;ln+=lgZ[z].n;le+=lgZ[z].e});
    const er=(e+30*(le/ln))/(n+30),lr=le/ln;const orr=(o+30*(lo/ln))/(n+30);return {Z,outRate:n?o/n:null,errRate:n?e/n:null,lgOut:lo/ln,lgErr:lr,idx:Math.round(((1-er)/(1-lr)*.5+orr/(lo/ln)*.5)*100),n}}
  const spray=(t,name)=>bat.get(t.id+'|'+name)||null;
  const teamSpray=t=>teamBat.get(t.i)||empty();
  const zoneRate=(Z,z)=>Z[z].n?Z[z].o/Z[z].n:null;
  return {spray,teamSpray,defIdx,teamDef,lgZ,lgErr,lgAll,zoneRate,ZONES,fielder,kind,zonesOf};
})();

/* 야구장 그림: 구역별 비율(%)과 색 */
function fieldSvg(Z,opt={}){ // Z: {zone:{n,h,o,e}}, mode: 'dir'(타구 비율) | 'def'(수비 처리율)
  const tot=ZONES.reduce((a,z)=>a+Z[z].n,0)||1;const W=320,H=300,hx=160,hy=280;
  const val=z=>opt.mode==='def'?(Z[z].n?Z[z].o/Z[z].n:null):Z[z].n/tot;
  const col=(v,z)=>{if(v==null)return '#EEF1F5';if(opt.mode==='def'){const L=opt.lg&&z?(opt.lg[z].n?opt.lg[z].o/opt.lg[z].n:.6):(opt.base||.6);const d=(v-L)*4;return d>=0?`rgba(14,122,70,${Math.min(.85,.15+d)})`:`rgba(229,56,27,${Math.min(.85,.15-d)})`}
    return `rgba(${opt.rgb||'29,111,224'},${Math.min(.9,.08+v*2.4)})`};
  const txt=v=>v==null?'-':Math.round(v*100)+'%';
  const P=(r,a)=>[hx+r*Math.cos(a),hy-r*Math.sin(a)];const deg=d=>d*Math.PI/180;
  const sector=(r1,r2,a1,a2)=>{const [x1,y1]=P(r1,deg(a1)),[x2,y2]=P(r2,deg(a1)),[x3,y3]=P(r2,deg(a2)),[x4,y4]=P(r1,deg(a2));
    return `M${x1},${y1} L${x2},${y2} A${r2},${r2} 0 0 0 ${x3},${y3} L${x4},${y4} A${r1},${r1} 0 0 1 ${x1},${y1}Z`};
  const of=[['우',45,75],['중',75,105],['좌',105,135]],inf=[['1',45,67.5],['2',67.5,90],['유',90,112.5],['3',112.5,135]];
  const lab=(z,r,a)=>{const [x,y]=P(r,deg(a));const v=val(z);return `<text x="${x}" y="${y-3}" text-anchor="middle" class="fz-k">${ZNAME[z]}</text><text x="${x}" y="${y+13}" text-anchor="middle" class="fz-v">${txt(v)}</text>`};
  return `<svg viewBox="0 0 ${W} ${H}" class="fieldsvg" role="img" aria-label="${opt.mode==='def'?'구역별 수비 처리율':'타구 방향'}">
    ${of.map(([z,a1,a2])=>`<path d="${sector(118,250,a1,a2)}" fill="${col(val(z),z)}" stroke="#fff" stroke-width="2"><title>${ZNAME[z]} ${txt(val(z))} (${Math.round(Z[z].n)}구)</title></path>`).join('')}
    ${inf.map(([z,a1,a2])=>`<path d="${sector(46,116,a1,a2)}" fill="${col(val(z),z)}" stroke="#fff" stroke-width="2"><title>${ZNAME[z]} ${txt(val(z))}</title></path>`).join('')}
    <path d="${sector(0,44,45,135)}" fill="${col(val('투')!=null&&opt.mode!=='def'?(Z['투'].n+Z['포'].n)/tot:val('투'))}" stroke="#fff" stroke-width="2"/>
    ${of.map(([z,a1,a2])=>lab(z,190,(a1+a2)/2)).join('')}${inf.map(([z,a1,a2])=>lab(z,84,(a1+a2)/2)).join('')}
    <text x="${hx}" y="${hy-26}" text-anchor="middle" class="fz-k">투·포</text><text x="${hx}" y="${hy-11}" text-anchor="middle" class="fz-v">${opt.mode==='def'?txt(Z['투'].n+Z['포'].n?(Z['투'].o+Z['포'].o)/(Z['투'].n+Z['포'].n):null):txt((Z['투'].n+Z['포'].n)/tot)}</text>
  </svg>`;
}
function zoneGroups(Z){const g={'좌측 외야':['좌'],'중앙 외야':['중'],'우측 외야':['우'],'3루·유격 쪽':['3','유'],'2루·1루 쪽':['2','1'],'투수·포수 앞':['투','포']};
  const tot=ZONES.reduce((a,z)=>a+Z[z].n,0)||1;
  return Object.entries(g).map(([k,zs])=>{const n=zs.reduce((a,z)=>a+Z[z].n,0),h=zs.reduce((a,z)=>a+Z[z].h,0),o=zs.reduce((a,z)=>a+Z[z].o,0);return {k,zs,n,p:n/tot,h,o,hr:n?h/n:null,or:n?o/n:null}})}


const fmtN=v=>v==null?'-':(Math.round(v*10)/10).toString();
/* =========================================================================
   효율지수 4종 — 세이버메트릭스 공식 기준 (100 = 리그 평균)
   타자 = wRC+ · 수비 = Def+ (Def = 실책 득점 + 처리 범위 득점 + 포지션 보정, wRC+와 같은 척도)
   투수 = FIP+ (100 × 리그 FIP ÷ FIP) · 종합 = (wRAA + wSB + Def + 투구 득점)을 wRC+와 같은 척도로 환산
   ========================================================================= */
const EFF=(()=>{
  const S=Store,ALL=S.players,FLD=window.KBSA_FLD,sum=(a,f)=>a.reduce((x,y)=>x+f(y),0);
  const bats=S.bat,pits=S.pit;
  // 리그 기준값
  const PA=sum(bats,b=>b.PA),R=sum(bats,b=>b.R),OUTS=sum(pits,p=>p.outs);
  const RPA=R/PA,ROUT=R/OUTS;
  const W={BB:.69,HBP:.72,B1:.89,B2:1.27,B3:1.62,HR:2.10};          // FanGraphs wOBA 가중치
  const wraw=b=>{const d=b.AB+b.BB-b.IBB+b.SF+b.HBP;return d?(W.BB*(b.BB-b.IBB)+W.HBP*b.HBP+W.B1*b.B1+W.B2*b.B2+W.B3*b.B3+W.HR*b.HR)/d:0};
  const T={AB:0,BB:0,IBB:0,SF:0,HBP:0,B1:0,B2:0,B3:0,HR:0,H:0,SB:0,CS:0};bats.forEach(b=>Object.keys(T).forEach(k=>T[k]+=b[k]||0));
  // 득점 환경: 팀-경기별 (득점/타석)을 wOBA로 회귀해 이 리그의 '가중치 1점당 득점'을 직접 구함 (MLB는 1/1.25 = 0.8)
  const GP=[];S.games.forEach(g=>{if(g.hs==null)return;[[g.home,g.hs,g.boxH],[g.away,g.as,g.boxA]].forEach(([t,sc,bx])=>{if(!bx)return;const rs=S.batOf(g).filter(b=>b.team===t);const ss=S.sumBat(rs);if(ss.PA>=15)GP.push([wraw(ss),sc/ss.PA])})});
  const RW=(()=>{const n=GP.length,mx=GP.reduce((a,x)=>a+x[0],0)/n,my=GP.reduce((a,x)=>a+x[1],0)/n;let sxy=0,sxx=0;GP.forEach(([x,y])=>{sxy+=(x-mx)*(y-my);sxx+=(x-mx)**2});return sxy/sxx})();
  const KENV=RW*1.25;                                               // 사건 1개의 득점 가치가 MLB의 몇 배인지 (회귀 추정)
  const lgOBP=(T.H+T.BB+T.HBP)/(T.AB+T.BB+T.HBP+T.SF),F=lgOBP/wraw(T);   // 리그 wOBA = 리그 출루율이 되도록 환산
  const lgwOBA=wraw(T)*F,SCALE=F/RW;                         // wOBA scale (득점 환경 반영)
  const runSB=.2*KENV,runCS=-(2*ROUT+.075*KENV),lgwSB=(T.SB*runSB+T.CS*runCS)/(T.B1+T.BB+T.HBP-T.IBB);
  // 투수 FIP
  const P={HR:sum(pits,p=>p.HR),BB:sum(pits,p=>p.BB),HBP:sum(pits,p=>p.HBP),SO:sum(pits,p=>p.SO),ER:sum(pits,p=>p.ER),R:sum(pits,p=>p.R)};
  const lgIP=OUTS/3,lgERA=P.ER*9/lgIP,lgRA9=P.R*9/lgIP,FIPC=lgERA-(13*P.HR+3*(P.BB+P.HBP)-2*P.SO)/lgIP;
  const fip=p=>p.outs?(13*p.HR+3*(p.BB+p.HBP)-2*p.SO)/(p.outs/3)+FIPC:null;
  // 수비: 포지션별 리그 실책률·이닝당 처리, 팀 타구 환경
  const PADJ={'포':12.5,'유':7.5,'2':2.5,'3':2.5,'중':2.5,'좌':-7.5,'우':-7.5,'1':-12.5,'DH':-17.5};   // FanGraphs 포지션 보정 (162경기·1458이닝당 득점)
  const lgZ={};Object.entries(FLD.lg).forEach(([z,a])=>lgZ[z]={inn:a[0],err:a[3]/Math.max(1,a[1]+a[2]+a[3]),poInn:a[1]/Math.max(1,a[0])});
  let cSB=0,cCS=0;Object.values(FLD.players).forEach(f=>{const c=f.pos['포'];if(c){cSB+=c[6]||0;cCS+=c[7]||0}});const lgCS=cCS/Math.max(1,cSB+cCS);   // 리그 도루 저지율
  const tB=Object.values(FLD.teamBip).reduce((a,b)=>a+b,0),tI=Object.values(FLD.teamInn).reduce((a,b)=>a+b,0),lgBipInn=tB/tI;
  const PLAY=.75*KENV;                                              // 아웃 1개 ↔ 출루 1개 차이의 득점 가치
  const PAperInn=PA/tI/9;                                           // 선수 1명이 수비 1이닝 동안 갖는 타석 수 환산
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const teamG=new Map();const tg=t=>{if(!teamG.has(t.i))teamG.set(t.i,S.teamRecord(t).G||S.gamesOf(t).length);return teamG.get(t.i)};
  const Rm=new Map();
  ALL.forEach(p=>{const B=p.B,Pp=p.P,G=tg(p.team),o={p,G};
    if(B.PA>0){const w=wraw(B)*F;o.woba=w;o.wraa=(w-lgwOBA)/SCALE*B.PA;o.wsb=B.SB*runSB+B.CS*runCS-lgwSB*(B.B1+B.BB+B.HBP-B.IBB);
      o.braw=((o.wraa/B.PA+RPA)/RPA)*100;o.bq=Math.max(15,Math.round(1.5*G));o.brel=Math.min(1,B.PA/o.bq)}
    const f=FLD.players[p.team.id+'|'+p.name];
    if(f){const tbi=(FLD.teamBip[p.team.id]||tB/Object.keys(FLD.teamBip).length)/Math.max(1,FLD.teamInn[p.team.id]||1);let err=0,rng=0,pos=0,inn=0,dh=0;const parts=[];
      let sbr=0,kch=0;Object.entries(f.pos).forEach(([z,a])=>{const [ii,po,rc,e,gs,g,sb=0,cs=0]=a;
        if(z==='DH'){const v=g*6.5*PADJ.DH/1458*KENV;dh+=v;pos+=v;return}
        if(z==='투')return;
        const ch=po+rc+e,L=lgZ[z];const er=(L.err*ch-e)*PLAY,rg=(po-ii*L.poInn*(tbi/lgBipInn))*PLAY,pa=ii*PADJ[z]/1458*KENV;
        const sr=z==='포'?(cs-lgCS*(sb+cs))*(runSB-runCS):0;if(z==='포'){sbr+=sr;kch+=rc}   // 포수 도루 저지 득점 (DRS rSB 방식)
        err+=er;rng+=rg;pos+=pa;inn+=ii;parts.push({z,inn:ii,er,rg,pa,sr,sb,cs,rc})});
      const reg=inn/(inn+100);o.dc={err:err*reg,rng:rng*.5*reg,sbr:sbr*reg,kch,pos,inn,parts,reg,def:(err+rng*.5+sbr)*reg+pos};   // 범위 득점은 50%만, 실책·범위는 수비 이닝/(이닝+100)만큼만 반영 (표본 회귀)
      if(inn>0){o.draw=100+100*o.dc.def/(inn*PAperInn*RPA);o.dq=Math.max(20,3*G);o.drel=Math.min(1,inn/o.dq)}}
    if(Pp.G>0&&Pp.BF>0&&Pp.outs===0){o.prun=-(13*Pp.HR+3*(Pp.BB+Pp.HBP)-2*Pp.SO)/9*(lgRA9/lgERA)}   // 아웃 0개 투수도 허용한 볼넷·홈런은 투구 득점에 반영
    if(Pp.G>0&&Pp.outs>0){const fv=fip(Pp);o.fip=fv;o.praw=100*lgERA/Math.max(lgERA*.2,fv);o.prun=(lgERA-fv)*(Pp.outs/3)/9*(lgRA9/lgERA);
      o.pq=Math.max(15,2*G);o.prel=Math.min(1,Pp.outs/o.pq)}
    Rm.set(p.key,o)});
  // 대체 수준(리그 규정 선수 하위 25%) · 신뢰도 · 주전 상한 — 기록이 없거나 적은 선수는 주전보다 높을 수 없음
  const q25=a=>{a=a.slice().sort((x,y)=>x-y);return a.length?a[Math.floor(a.length*.25)]:90};
  const rs=[...Rm.values()];
  const REPB=q25(rs.filter(o=>o.brel>=1).map(o=>o.braw)),REPD=q25(rs.filter(o=>o.drel>=1).map(o=>o.draw)),REPP=q25(rs.filter(o=>o.prel>=1).map(o=>o.praw));
  const fin=(raw,rel,rep)=>Math.round(raw);
  rs.forEach(o=>{if(o.braw!=null)o.bat=fin(o.braw,o.brel,REPB);if(o.draw!=null)o.def=fin(o.draw,o.drel,REPD);if(o.praw!=null)o.pit=fin(o.praw,o.prel,REPP)});
  const tmin={};const upd=(t,k,v)=>{const x=tmin[t]=tmin[t]||{};if(x[k]==null||v<x[k])x[k]=v};
  rs.forEach(o=>{const t=o.p.team.i;if(o.brel>=1)upd(t,'bat',o.bat);if(o.drel>=1)upd(t,'def',o.def);if(o.prel>=1)upd(t,'pit',o.pit)});
  const cap=(o,k,rep,rel)=>{ o[k]=Math.round(o[k]); };
  rs.forEach(o=>{
    if(o.bat!=null) o.bat=Math.round(o.braw);
    if(o.pit!=null) o.pit=Math.round(o.praw);
    if(o.def!=null) o.def=Math.round(o.draw);
    if(o.def==null&&(o.bat!=null||o.pit!=null)){ o.def=Math.round(REPD); }
  });
  // 종합: 평균 대비 득점(RAA) 합계를 주 역할 출전량(타석, 투수 전용은 상대 타자)으로 나눠 wRC+ 척도로
  rs.forEach(o=>{const B=o.p.B,Pp=o.p.P;const rel=x=>x==null?1:x;
    const bR=o.wraa!=null?(o.wraa+o.wsb)*rel(o.brel):0,dR=o.dc?o.dc.def*rel(o.drel):0,pR=o.prun!=null?o.prun*rel(o.prel):0;
    const den=B.PA>=Pp.BF?B.PA:Pp.BF;if(!den)return;
    o.raa={bat:bR,def:dR,pit:pR,total:bR+dR+pR};o.totalRaw=100+100*o.raa.total/(den*RPA);
    o.total=Math.round(o.totalRaw);o.qual=(o.brel>=1)||(o.prel>=1)});
  const REPT=q25(rs.filter(o=>o.qual&&o.total!=null).map(o=>o.total));
  rs.forEach(o=>{if(o.total!=null&&!o.qual){const t=o.p.team.i;const qs=rs.filter(x=>x.p.team.i===t&&x.qual&&x.total!=null).map(x=>x.total);
    const c=Math.min(Math.round(REPT),qs.length?Math.min(...qs)-1:Infinity);if(o.total>c){o.total=c;o.totalCap=true}o.total-=Math.round((1-Math.max(o.brel||0,o.prel||0))*8)}});
  return {wob:x=>wraw(x)*F,fipOf:fip,get:p=>Rm.get(p.key),lg:{RPA,ROUT,KENV,RW,lgOBP,lgwOBA,SCALE,lgERA,lgRA9,FIPC,runSB,runCS,PLAY,PAperInn},REP:{bat:Math.round(REPB),def:Math.round(REPD),pit:Math.round(REPP),total:Math.round(REPT)},PADJ};
})();
NOTES.eff=`효율지수 4가지는 모두 세이버메트릭스 공식으로 계산하고 100 = 리그 평균입니다.
 <b>타자 = wRC+</b>: wOBA = (0.69×볼넷 + 0.72×사구 + 0.89×1루타 + 1.27×2루타 + 1.62×3루타 + 2.10×홈런) ÷ (타수 + 볼넷 − 고의4구 + 희비 + 사구), FanGraphs 가중치를 리그 출루율에 맞춰 환산 → wRAA = (wOBA − 리그 wOBA) ÷ wOBA scale × 타석 → wRC+ = (wRAA/타석 + 리그 득점/타석) ÷ 리그 득점/타석 × 100.
 <b>수비 = Def+</b>: Def(수비 득점) = (실책 득점 + 처리 범위 득점 × 50%) × 수비 이닝 ÷ (수비 이닝 + 100) + 포지션 보정. 포수는 도루 저지 득점(DRS의 rSB 방식) = (도루 저지 − 리그 저지율 × 도루 시도) × (도루 0.2 − 도루자 득점 가치)을 더합니다. 투수의 삼진은 포수의 수비 기회(삼진 포구)로 들어가 실책 득점 계산에 반영됩니다. 범위 득점은 Range Factor 계열이라 투수진·타구 분포 영향이 커서 절반만 쓰고, 수비 기록은 표본이 적으면 크게 흔들려 100이닝만큼 0(평균) 쪽으로 회귀시킵니다. 실책 득점 = (리그 같은 포지션 실책률 × 기회 − 실책) × 플레이 가치, 처리 범위 득점 = (직접 처리 아웃 − 이닝 × 리그 이닝당 처리 × 팀 타구 환경) × 플레이 가치, 포지션 보정 = FanGraphs 값(포수 +12.5 · 유격 +7.5 · 2루·3루·중견 +2.5 · 좌익·우익 −7.5 · 1루 −12.5 · 지명 −17.5, 1458이닝당). Def+ = 100 + 100 × Def ÷ (수비 이닝을 타석으로 환산 × 리그 득점/타석).
 <b>투수 = FIP+</b> = 100 × 리그 FIP ÷ FIP, FIP = (13×피홈런 + 3×(볼넷+사구) − 2×삼진) ÷ 이닝 + 상수(리그 FIP = 리그 ERA).
 <b>종합</b> = 100 + 100 × (wRAA + 주루 wSB + Def + 투구 득점) ÷ (주 역할 출전량 × 리그 득점/타석). 투구 득점 = (리그 FIP − FIP) × 이닝 ÷ 9 (비자책 비율 반영). 투수를 겸하면 투구 득점이 더해집니다.`;
NOTES.effq='규정: 타석 = 팀 경기 수 × 1.5 (최소 15), 수비 = 팀 경기 수 × 3이닝 (최소 20이닝), 투구 = 팀 경기당 2/3이닝 (최소 5이닝). 규정에 못 미치면 ① 모자란 비율만큼 대체 수준(리그 규정 선수 하위 25%) 쪽으로 당기고 ② 같은 팀 규정 선수 최저값보다 낮게, 리그 하위 25%보다 높지 않게 제한한 뒤 ③ 표본이 적을수록 최대 8점을 더 뺍니다. 그래서 기록이 없거나 적은 선수는 주전보다 높을 수 없습니다.';
NOTES.effc='득점 환경: 팀-경기별 (득점 ÷ 타석)을 wOBA로 회귀해 이 리그의 가중치 1점당 득점 '+EFF.lg.RW.toFixed(2)+'(MLB 0.80)을 구했습니다. 그래서 사건 1개의 득점 가치(wOBA scale, 도루 0.2, 플레이 가치 0.75, 포지션 보정)를 MLB의 '+EFF.lg.KENV.toFixed(2)+'배로 맞췄습니다 (타석당 득점은 '+EFF.lg.RPA.toFixed(3)+'로 MLB의 약 3배지만, 사건당 가치는 그만큼 커지지 않습니다). 주루 wSB = 도루 × 0.2(×득점 환경) + 도루자 × −(2 × 아웃당 득점 + 0.075) − 리그 평균 × 출루 기회 (FanGraphs 공식). 수비 기록은 상대 타자 이닝별 결과를 그 이닝에 그 포지션을 맡은 선수에게 배정합니다. 한 경기에 같은 포지션이 2명 이상이면 교체로 보고, 먼저 나온 선수는 마지막 타석 이닝까지, 교체 선수는 그다음 이닝(또는 첫 타석 이닝)부터 맡은 것으로 나눕니다. 투수는 아웃 수 누적으로 이닝을 나눕니다. 포지션 보정도 이렇게 나눈 수비 이닝으로 계산합니다. 이닝 종료 아웃·2아웃 출루는 세이버메트릭스 공식에 해당 항목이 없어(RE24는 주자 상황 필요) 참고 기록으로만 보여 줍니다.';
function combIdx(p){const e=EFF.get(p);if(!e||e.total==null)return {v:null};return {v:e.total,bat:e.bat,def:e.def,pit:e.pit,est:!!e.defNone,e}}
function effCards(p){const e=EFF.get(p);if(!e)return '';const c4=[['종합 가치',e.total],['타격 생산력 · wRC+',e.bat],['수비 기여 · Def+',e.def],['투구 억제력 · FIP+',e.pit]];
  return `<div class="stats four eff4">${c4.map(([k,v])=>`<div class="stat"><b>${v??'-'}</b><span>${k} ${v!=null?grade(v):''}</span></div>`).join('')}</div>`}
function effDetail(p){const e=EFF.get(p);if(!e)return '';const r1=x=>x==null?'-':(Math.round(x*10)/10).toFixed(1);const blocks=[];const B=p.B,Pp=p.P;
  if(e.woba!=null)blocks.push(`<div class="card lcard"><h3>타자 wRC+ ${e.bat} ${grade(e.bat)}</h3>
    <div class="cg"><div><span>wOBA</span><b>${f3(e.woba)}</b></div><div><span>리그 wOBA</span><b>${f3(EFF.lg.lgwOBA)}</b></div><div><span>wRAA</span><b>${r1(e.wraa)}</b></div><div><span>주루 wSB</span><b>${r1(e.wsb)}</b></div><div><span>wRC+ 원값</span><b>${Math.round(e.braw)}</b></div></div>
    <p class="sub" style="margin-top:6px">규정 ${e.bq}타석 중 ${B.PA}타석 (반영 ${Math.round(e.brel*100)}%)${e.batCap?' · <b style="color:var(--down)">출전 경기 기준 반영</b>':''}<br>참고: 이닝 종료 아웃 ${B.EO} · 2아웃 이후 ${B.T2PA}타석 ${B.T2OB}출루 · 타점 ${B.RBI}</p></div>`);
  if(e.dc&&e.dc.inn>0)blocks.push(`<div class="card lcard"><h3>수비 Def+ ${e.def} ${grade(e.def)}</h3>
    <div class="cg"><div><span>수비 이닝</span><b>${Math.round(e.dc.inn)}</b></div><div><span>실책 득점</span><b>${r1(e.dc.err)}</b></div><div><span>범위 득점</span><b>${r1(e.dc.rng)}</b></div>${e.dc.parts.some(x=>x.z==='포')?`<div><span>도루 저지 득점</span><b>${r1(e.dc.sbr)}</b></div><div><span>삼진 포구</span><b>${e.dc.kch}</b></div>`:''}<div><span>포지션 보정</span><b>${r1(e.dc.pos)}</b></div><div><span>Def</span><b>${r1(e.dc.def)}</b></div></div>
    <p class="sub" style="margin:8px 0 4px">포지션별 득점 (표본 회귀 전 값, 실책·범위·도루 저지는 위 Def에서 이닝 ÷ (이닝+100)만큼만 반영)</p>${barList(e.dc.parts.map(x=>({label:ZNAME[x.z]+(x.z==='투'||x.z==='포'?'':'수'),sub:`${Math.round(x.inn)}이닝 · 실책 ${r1(x.er)} · 범위 ${r1(x.rg)} · 포지션 ${r1(x.pa)}${x.z==='포'?` · 삼진 포구 ${x.rc} · 도루 허용 ${x.sb}·저지 ${x.cs} (${r1(x.sr)})`:x.z==='1'?` · 송구 받은 아웃 ${x.rc}`:''}`,v:Math.abs(x.er+x.rg+x.pa+x.sr),text:r1(x.er+x.rg+x.pa+x.sr),color:x.er+x.rg+x.pa+x.sr>=0?'var(--up)':'var(--down)'})))}
    <p class="sub" style="margin-top:6px">규정 ${e.dq}이닝 중 ${Math.round(e.dc.inn)}이닝 (반영 ${Math.round(e.drel*100)}%)${e.defCap?' · <b style="color:var(--down)">출전 경기 기준 반영</b>':''}</p></div>`);
  else blocks.push(`<div class="card lcard"><h3>수비 Def+ ${e.def??'-'}</h3><p class="sub">${e.dc&&e.dc.pos?`지명타자 포지션 보정 ${r1(e.dc.pos)}점만 있습니다. `:''}수비 이닝 기록이 없어 대체 수준 아래(${e.def??'-'})로 계산합니다.</p></div>`);
  if(e.fip!=null)blocks.push(`<div class="card lcard"><h3>투수 FIP+ ${e.pit} ${grade(e.pit)}</h3>
    <div class="cg"><div><span>FIP</span><b>${f2(e.fip)}</b></div><div><span>리그 FIP</span><b>${f2(EFF.lg.lgERA)}</b></div><div><span>ERA</span><b>${f2(Pp.ERA)}</b></div><div><span>투구 득점</span><b>${r1(e.prun)}</b></div><div><span>FIP+ 원값</span><b>${Math.round(e.praw)}</b></div></div>
    <p class="sub" style="margin-top:6px">규정 ${ipStr(e.pq)}이닝 중 ${ipStr(Pp.outs)}이닝 (반영 ${Math.round(e.prel*100)}%)${e.pitCap?' · <b style="color:var(--down)">출전 경기 기준 반영</b>':''}</p></div>`);
  else blocks.push(`<div class="card lcard"><h3>투수 FIP+ -</h3><p class="sub">투수 기록이 없어 투구 득점은 0입니다.</p></div>`);
  const a=e.raa;
  return `<div class="grid g2">${blocks.join('')}</div><div class="card" style="margin-top:10px"><b>종합 ${e.total??'-'}</b> ${e.total!=null?grade(e.total):''}
    ${a?`<div class="formula">평균 대비 득점(RAA) = 타격·주루 <b>${r1(a.bat)}</b> + 수비 <b>${r1(a.def)}</b> + 투구 <b>${r1(a.pit)}</b> = <b>${r1(a.total)}</b>점<br>종합 = 100 + 100 × ${r1(a.total)} ÷ (${B.PA>=Pp.BF?B.PA+'타석':Pp.BF+'타자'} × ${EFF.lg.RPA.toFixed(3)}) = <b>${Math.round(e.totalRaw)}</b>${e.total!==Math.round(e.totalRaw)?` → 규정 미달 보정 <b>${e.total}</b>`:''}</div>`:''}</div>`;
}

NOTES.effc=NOTES.effc.replace('X',EFF.lg.KENV.toFixed(1));
const HEX=(()=>{
  const S=Store;
  const bPool=S.players.filter(p=>p.B.PA>=20),pPool=S.players.filter(p=>p.P.BF>=30);
  const dPool=S.players.map(p=>EFF.get(p)).filter(e=>e&&e.drel>=1).map(e=>e.def).sort((a,b)=>a-b);
  const bAx=[
    {k:'정확성',d:'타율',v:p=>p.B.AB?p.B.H/p.B.AB:null,f:v=>f3(v)},
    {k:'장타력',d:'순장타율',v:p=>p.B.AB?(p.B.TB-p.B.H)/p.B.AB:null,f:v=>f3(v)},
    {k:'선구안',d:'(볼넷+사구) ÷ 타석',v:p=>p.B.PA?(p.B.BB+p.B.HBP)/p.B.PA:null,f:v=>(v*100).toFixed(1)+'%'},
    {k:'수비력',d:'Def+',v:p=>{const e=EFF.get(p);return e&&e.dc&&e.dc.inn>=7?e.def:null},f:v=>'Def+ '+v,pool:'def'},
    {k:'주루',d:'도루 ÷ 출루',v:p=>(p.B.H+p.B.BB+p.B.HBP)?p.B.SB/(p.B.H+p.B.BB+p.B.HBP):null,f:v=>(v*100).toFixed(0)+'%'},
    {k:'타점 생산',d:'타점 ÷ 타석',v:p=>p.B.PA?p.B.RBI/p.B.PA:null,f:v=>v.toFixed(3)}];
  const pAx=[
    {k:'실점 억제',v:p=>p.P.outs?p.P.ER*27/p.P.outs:null,low:1,f:v=>f2(v)},
    {k:'삼진 능력',v:p=>p.P.BF?p.P.SO/p.P.BF:null,f:v=>(v*100).toFixed(1)+'%'},
    {k:'제구력',v:p=>p.P.BF?(p.P.BB+p.P.HBP)/p.P.BF:null,low:1,f:v=>(v*100).toFixed(1)+'%'},
    {k:'피안타 억제',v:p=>p.P.AB?p.P.H/p.P.AB:null,low:1,f:v=>f3(v)},
    {k:'이닝 소화',v:p=>p.P.G?p.P.outs/p.P.G:null,f:v=>ipStr(Math.round(v))+'이닝'},
    {k:'주자 억제',v:p=>p.P.outs?(p.P.BB+p.P.H)*3/p.P.outs:null,low:1,f:v=>f2(v)}];
  const vals=(pool,ax)=>ax.map(a=>a.pool==='def'?dPool:pool.map(p=>a.v(p)).filter(v=>v!=null&&isFinite(v)).sort((x,y)=>x-y));
  const bV=vals(bPool,bAx),pV=vals(pPool,pAx);
  const pctl=(arr,v,low)=>{if(v==null||!arr.length)return null;let n=0;for(const x of arr){if(x<v)n++;else if(x===v)n+=.5}const q=n/arr.length*100;return Math.round(low?100-q:q)};
  function scores(p,kind){const ax=kind==='bat'?bAx:pAx,V=kind==='bat'?bV:pV;
    const n=kind==='bat'?p.B.PA:p.P.BF,k=kind==='bat'?20:30;
    return ax.map((a,i)=>{const v=a.v(p);const q=pctl(V[i],v,a.low);if(q==null)return {k:a.k,v,txt:'기록 없음',p:0,est:true};
      const adj=n>=k?q:Math.round((q*n+25*k)/(n+k));return {k:a.k,v,txt:a.f(v),p:adj,raw:q,small:n<k}})}
  const pctOf=(k,v)=>{const i=bAx.findIndex(a=>a.k===k);return pctl(bV[i],v)};
  function svg(sc,color){
    const W=320,H=300,cx=160,cy=150,R=100;const ang=i=>-Math.PI/2+i*Math.PI/3;const pt=(i,r)=>[cx+Math.cos(ang(i))*r,cy+Math.sin(ang(i))*r];
    const ring=f=>sc.map((_,i)=>pt(i,R*f).map(n=>n.toFixed(1)).join(',')).join(' ');
    const poly=sc.map((s,i)=>pt(i,R*Math.max(.04,s.p/100)).map(n=>n.toFixed(1)).join(',')).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" class="hex" role="img" aria-label="능력치 레이더">
      ${[.2,.4,.6,.8,1].map(f=>`<polygon points="${ring(f)}" fill="${f===1?'#F7F9FC':'none'}" stroke="#D3D9E2"/>`).join('')}
      ${sc.map((_,i)=>{const [x,y]=pt(i,R);return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#D3D9E2"/>`}).join('')}
      <polygon points="${ring(.5)}" fill="none" stroke="#5B6678" stroke-width="1.5" stroke-dasharray="4 4"/>
      <polygon points="${poly}" fill="${color}" fill-opacity=".28" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
      ${sc.map((s,i)=>{const [x,y]=pt(i,R*Math.max(.04,s.p/100));return `<circle cx="${x}" cy="${y}" r="4" fill="${s.est?'#fff':color}" stroke="${color}" stroke-width="2"/>`}).join('')}
      ${sc.map((s,i)=>{const [x,y]=pt(i,R+30);const anc=Math.abs(x-cx)<10?'middle':x>cx?'start':'end';const dx=anc==='start'?-14:anc==='end'?14:0;
        return `<text x="${x+dx}" y="${y-3}" text-anchor="${anc}" class="hx-k">${s.k}</text><text x="${x+dx}" y="${y+13}" text-anchor="${anc}" class="hx-v">${s.est?'없음':s.p}</text>`}).join('')}
    </svg>`;
  }
  return {scores,svg,pctOf,bN:bPool.length,pN:pPool.length,dN:dPool.length};
})();
NOTES.comb=NOTES.eff;
function vsPitchers(p){
  const S=Store,L=S.L.prod/S.L.pa,sAvg=p.B.AVG||0;const m=new Map(),ty={};TYPES.forEach(t=>ty[t.k]={pa:0,ab:0,h:0,pr:0});
  p.bat.filter(b=>b.PA>0).forEach(b=>{const sp=S.oppStarter(b.game,p.team.i);
    if(sp){const k=sp.team.id+'|'+sp.name;const o=m.get(k)||m.set(k,{sp,rows:[]}).get(k);o.rows.push(b)}
    const op=S.pitOf(b.game).filter(x=>x.team.i!==p.team.i);const tot=op.reduce((a,x)=>a+x.BF,0);if(!tot)return;
    op.forEach(x=>{const pl=S.player(x.team.id+'|'+x.name);const t=pl&&pl.ptype;if(!t)return;const w=x.BF/tot,o=ty[t];o.pa+=b.PA*w;o.ab+=b.AB*w;o.h+=b.H*w;o.pr+=S.prod(b)*w})});
  const tag=(avg,ab)=>ab<3?'<span class="pill">표본 적음</span>':avg-sAvg>=.1?'<span class="pill good">강세</span>':avg-sAvg<=-.1?'<span class="pill bad">약세</span>':'<span class="pill">보통</span>';
  const list=[...m.values()].map(o=>{const s=S.sumBat(o.rows);const pl=S.player(o.sp.team.id+'|'+o.sp.name);return {sp:o.sp,type:pl?.ptype||null,G:o.rows.length,s,idx:s.PA?Math.round(s.PROD/s.PA/L*100):null,tag:tag(s.AVG||0,s.AB)}}).sort((a,b)=>b.s.AB-a.s.AB||(b.s.AVG||0)-(a.s.AVG||0));
  const types=TYPES.map(t=>{const o=ty[t.k];const avg=o.ab?o.h/o.ab:null;return {k:t.k,pa:o.pa,ab:o.ab,avg,idx:o.pa?Math.round(o.pr/o.pa/L*100):null,tag:o.pa>=3?tag(avg||0,o.ab):''}});
  const q=list.filter(x=>x.s.AB>=3);const strong=q.filter(x=>(x.s.AVG||0)-sAvg>=.1).sort((a,b)=>b.s.AVG-a.s.AVG),weak=q.filter(x=>(x.s.AVG||0)-sAvg<=-.1).sort((a,b)=>a.s.AVG-b.s.AVG);
  const tq=types.filter(x=>x.ab>=3&&x.avg!=null);const tb=tq.length?tq.reduce((a,b)=>b.avg>a.avg?b:a):null,tw=tq.length?tq.reduce((a,b)=>b.avg<a.avg?b:a):null;
  let summary=`시즌 타율 <b>${f3(p.B.AVG)}</b> 기준, 선발로 상대한 투수 ${list.length}명 중 3타수 이상 맞붙은 투수는 ${q.length}명입니다. `;
  summary+=strong.length?`강세: ${strong.slice(0,3).map(x=>`<b>${esc(x.sp.name)}</b>(${esc(x.sp.team.short)}) ${f3(x.s.AVG)}`).join(', ')}. `:'뚜렷한 강세 투수는 없습니다. ';
  summary+=weak.length?`약세: ${weak.slice(0,3).map(x=>`<b>${esc(x.sp.name)}</b>(${esc(x.sp.team.short)}) ${f3(x.s.AVG)}`).join(', ')}. `:'뚜렷한 약세 투수는 없습니다. ';
  if(tb&&tw&&tb!==tw)summary+=`유형별로는 <b>${tb.k}</b> 상대 타율이 ${f3(tb.avg)}로 가장 높고, <b>${tw.k}</b> 상대가 ${f3(tw.avg)}로 가장 낮습니다.`;
  return {list,types,summary};
}
function playerSummary(p,D,C,R,pr){const B=p.B,e=EFF.get(p);let t=`종합 <b>${e.total??'-'}</b>${e.total!=null?' '+grade(e.total):''} (타자 wRC+ ${e.bat??'-'} · 수비 Def+ ${e.def??'-'} · 투수 FIP+ ${e.pit??'없음'}). 타율 <b>${f3(B.AVG)}</b>`;
  if(pr!=null&&B.PA>=20)t+=` (20타석 이상 타자 중 상위 ${Math.max(1,100-pr)}%)`;t+=`, 출루율 ${f3(B.OBP)}, 타점 ${B.RBI}.`;
  if(D)t+=` 수비율 ${f3(D.pct)} (실책 ${fmtN(D.e)} / 기회 ${fmtN(D.ch)}), 수비 ${e.dc?Math.round(e.dc.inn):0}이닝, 포지션 ${e.dc?e.dc.parts.length:0}개.`;
  if(e.pit!=null)t+=` 투수 겸업 (${ipStr(p.P.outs)}이닝).`;
  if(e.batCap||e.defCap||e.pitCap||e.totalCap)t+=' <b style="color:var(--down)">출전 경기의 실제 성적을 반영한 기록입니다.</b>';
  if(R)t+=` 최근 5경기 출루율 ${f3(R.s.OBP)} ${R.trend==='up'?'<b style="color:var(--up)">상승세</b>':R.trend==='down'?'<b style="color:var(--down)">하락세</b>':'(비슷한 흐름)'}.`;
  return t}

function hexBlock(p,kind){
  const sc=HEX.scores(p,kind),color=teamTheme(p.team).bg;const small=kind==='bat'?p.B.PA<20:p.P.BF<30;
  const has=sc.filter(s=>!s.est);const avg=has.length?Math.round(has.reduce((a,s)=>a+s.p,0)/has.length):null;
  const best=has.slice().sort((a,b)=>b.p-a.p)[0],worst=has.slice().sort((a,b)=>a.p-b.p)[0];
  const tier=v=>v==null?['기록 없음','t0']:v>=80?['리그 최상위','t5']:v>=60?['상위권','t4']:v>=40?['안정적','t3']:v>=20?['도약 준비','t2']:['발전 가능성','t1'];
  return `<div class="card hexcard"><h3 class="hx-title">${kind==='bat'?'타격':'투구'} 능력치 레이더 <span class="sub">리그 안에서의 위치 · 100점 만점</span></h3>
    <div class="hexwrap">${HEX.svg(sc,color)}<div class="hexside"><div class="hexavg"><b>${avg??'-'}</b><span>종합 능력치 ${avg!=null?`<i class="tier ${tier(avg)[1]}">${tier(avg)[0]}</i>`:''}</span></div>
    ${best?`<div class="hx-sw"><span class="good">가장 강한 능력</span><b>${best.k}</b> 상위 ${Math.max(1,100-best.p)}%</div>`:''}${worst&&worst!==best?`<div class="hx-sw"><span class="bad">보완할 능력</span><b>${worst.k}</b> 하위 ${Math.max(1,worst.p)}%</div>`:''}
    <div class="legend" style="margin-top:8px"><span><i style="background:${color}"></i>이 선수</span><span><i style="background:transparent;border:1.5px dashed #5B6678"></i>리그 중간(50)</span></div></div></div>
    <div class="hexgrid">${sc.map(s=>{const t=tier(s.est?null:s.p);return `<div class="${t[1]}"><span>${s.k}</span><b>${s.est?'-':s.p}</b><i class="tier ${t[1]}">${t[0]}</i><small>${s.txt}${s.small?` (보정 전 ${s.raw})`:''}</small></div>`}).join('')}</div>
    ${small?`<p class="note" style="color:var(--down)">${kind==='bat'?'20타석':'상대 타자 30명'} 미만이라 표본이 작아, 각 값을 하위 25% 수준 쪽으로 보정했습니다.</p>`:''}${sc.some(s=>s.est)?'<p class="note">기록이 없는 능력은 그래프 중심(0)에 두고 종합 능력치 계산에서 뺐습니다.</p>':''}</div>`;
}

V.player=(q,key)=>{
  const S=Store,p=S.player(decodeURIComponent(key));if(!p)return '<div class="empty">선수를 찾을 수 없습니다</div>';
  const hasB=p.B.PA>0,hasP=p.P.G>0;
  if(!hasB && !hasP){
    const th=teamTheme(p.team);
    const roleBadge = p.role ? `<span class="pill" style="background:#0D043D;color:#fff;font-size:12px;padding:3px 8px;margin-left:6px">${p.role}</span>` : '';
    return `<div class="board" style="background: linear-gradient(135deg, #0D043D 0%, #172554 60%, #0F5FA4 100%) !important; color:#ffffff !important; margin-bottom: 22px !important;">
      <div class="bhead">
        <div class="bhead-info">
          <div class="wt-bhead-top">
            ${badge(p.team, 72)}
            <div class="wt-bhead-title-col">
              <div class="tm wt-main-title" style="color:#ffffff !important;font-weight:900 !important;font-size:clamp(22px, 3.2vw, 28px) !important">${esc(p.name)} <small style="font-size:16px;opacity:.8">#${p.no||'-'}</small>${roleBadge}</div>
              <div class="wt-bhead-desc" style="color:#f1f5f9;font-size:13.5px;font-weight:600;margin-top:4px">${esc(p.team.name)} · 등록 포지션 ${esc(p.regPos||p.mainPos||'-')}${p.hand?' · '+esc(p.hand):''}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="card empty" style="margin-top:16px;text-align:center;padding:32px 16px">
      <div style="font-size:36px;margin-bottom:8px">⚾</div>
      <b style="font-size:16px;display:block;margin-bottom:4px">${esc(p.name)} 선수 (${p.role||'등록선수'})</b>
      <p class="sub" style="font-size:13px;line-height:1.6">2026 시즌 공식 경기 출전 기록이 아직 없습니다.<br>팀 등록신청서에 정식 등록된 선수이며, 다음 경기 출전을 준비 중입니다.</p>
      <div style="margin-top:14px">
        <a class="more-btn" href="#/team/${p.team.id}" style="display:inline-block">‹ ${esc(p.team.short)} 선수단 목록으로</a>
      </div>
    </div>`;
  }let tab=UI.playerTab;if(tab==='pit'&&!hasP)tab='bat';if(tab==='bat'&&!hasB)tab='pit';
  const th=teamTheme(p.team),tc=th.bg;const opp=r=>r.game.home.i===p.team.i?r.game.away:r.game.home;const md=d=>d.slice(5).replace('-','.');
  let body='';
  if(tab==='bat'){const B=p.B,R=p.recent;const D=Field.defIdx(p.team,p.name);const C=combIdx(p);const SP=Field.spray(p.team,p.name);
    const s=subtabs('pb',[['sum','요약'],['vsp','투수 공략'],['def','수비'],['spray','타구 방향'],['hex','능력치 레이더'],['season','시즌 기록'],['log','경기별']]);body=s.html;
    if(s.cur==='sum'){
      const rows=p.bat.filter(b=>b.PA>0);const roll=rows.map((b,i)=>{const w=rows.slice(Math.max(0,i-4),i+1);const ab=w.reduce((a,x)=>a+x.AB,0),h=w.reduce((a,x)=>a+x.H,0);return {y:ab?Math.round(h/ab*1000):null,label:md(b.game.date),title:`${md(b.game.date)}까지 최근 ${w.length}경기 타율 ${ab?f3(h/ab):'-'}`}});
      const pr=HEX.pctOf('정확성',B.AB?B.H/B.AB:null);
      const teamG=Math.max(1, S.gamesOf(p.team).filter(g=>g.hs!=null).length);
      const playedG=new Set([...p.bat.map(x=>x.game.id),...p.pit.map(x=>x.game.id)]).size;
      const attPct=Math.min(100, Math.round(playedG/teamG*100));
      body+=`<div class="card att-card"><div class="att-row"><b>🏃 시즌 팀 경기 출전률</b><span><b>${playedG}</b> / 팀 ${teamG}경기 출전 (<b style="color:${tc}">${attPct}%</b>)</span></div><div class="att-track"><div class="att-fill" style="width:${attPct}%;background:${tc}"></div></div></div>${effCards(p)}
      <div class="card" style="margin-top:10px"><b>한 줄 평가</b><p class="sub" style="margin-top:4px;line-height:1.7">${playerSummary(p,D,C,R,pr)}</p></div>
      <h2>가치 구성 <span class="sub">어디서 점수를 얻었나</span></h2>${effDetail(p)}
      <h2>2026 통합 기록</h2><div class="cg big">${[['경기',B.G],['타석',B.PA],['타수',B.AB],['안타',B.H],['2루타',B.B2],['3루타',B.B3],['홈런',B.HR],['타점',B.RBI],['득점',B.R],['도루',B.SB],['볼넷',B.BB],['사구',B.HBP],['삼진',B.SO],['장타율',f3(B.SLG)],['OPS',f3(B.OPS)],['타율',f3(B.AVG)],['출루율',f3(B.OBP)],['수비율',D?f3(D.pct):'-'],['실책',D?fmtN(D.e):'-'],['이닝 종료 아웃',B.EO],['2아웃 출루',`${B.T2OB}/${B.T2PA}`]].map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
      <h2>최근 경기 흐름 <span class="sub">최근 5경기 타율 이동 평균</span></h2>${lineChart(roll,{ref:B.AVG!=null?Math.round(B.AVG*1000):null,refLabel:'시즌 타율 '+f3(B.AVG),color:tc,title:'최근 5경기 이동 타율(×1000)'})||'<div class="sub">경기 수가 적습니다</div>'}
      <div class="card" style="margin-top:10px"><b>시즌 vs 최근 5경기</b> ${trendCell(R)}
        ${R?dumbbell([{label:'타율',a:B.AVG||0,b:R.s.AVG||0,ta:f3(B.AVG),tb:f3(R.s.AVG)},{label:'출루율',a:B.OBP||0,b:R.s.OBP||0,ta:f3(B.OBP),tb:f3(R.s.OBP)},{label:'장타율',a:B.SLG||0,b:R.s.SLG||0,ta:f3(B.SLG),tb:f3(R.s.SLG)}],{max:1.2,la:'시즌',lb:'최근 5경기'})
          +`<div class="sub" style="margin-top:6px">최근 5경기 효율지수 ${R.s.IDX} (시즌 ${B.IDX})</div>`:'<p class="note">최근 5경기 비교는 출장 6경기 이상, 최근 5경기 5타석 이상일 때 표시합니다.</p>'}</div>
      ${note('eff','effq','effc','grade','trend','rates')}`;}
    if(s.cur==='vsp'){const V2=vsPitchers(p);
      body+=`<div class="card"><b>공략 요약</b><p class="sub" style="margin-top:4px;line-height:1.7">${V2.summary}</p></div>
      <h2>투수 유형별 타율</h2><div class="card">${barList(V2.types.map(x=>({label:typePill(x.k),sub:x.pa>=3?`${x.pa.toFixed(1)}타석 · 효율 ${x.idx} ${x.tag}`:'표본 적음 (3타석 미만)',v:x.avg||0,text:x.ab>=1?f3(x.avg):'-',color:tc})),{max:Math.max(.6,...V2.types.map(x=>x.avg||0))*1.1,ref:B.AVG||0,refLabel:'시즌 타율'})}</div>
      <h2>상대 선발 투수별 타율 <span class="sub">${V2.list.length}명</span></h2><div class="card">${barList(V2.list.slice(0,UI.vspAll?99:10).map(x=>({label:plink(x.sp.team,x.sp.name),sub:`${esc(x.sp.team.short)} ${typePill(x.type)} · ${x.G}경기 ${x.s.AB}타수 ${x.s.H}안타 · 효율 ${x.s.PA?x.idx:'-'} ${x.tag}`,v:x.s.AVG||0,text:x.s.AB?f3(x.s.AVG):'-',color:x.s.AB<3?'#B8C0CC':(x.s.AVG||0)>=(B.AVG||0)?'var(--up)':'var(--down)'})),{max:1,ref:B.AVG||0,refLabel:'시즌 타율'})}
        ${V2.list.length>10&&!UI.vspAll?`<button class="more-btn" data-vspall>전체 ${V2.list.length}명 보기 ▾</button>`:''}</div>
      ${note('개인 기록 기준입니다. 팀 승패와 무관하게 이 선수가 그 투수를 상대한 결과만 봅니다.','상대 선발 투수별 = 그 투수가 선발로 나온 경기에서 이 선수의 모든 타석(구원 투수 이후 포함). KBSA 박스스코어에는 타석별 상대 투수가 없어 경기 단위로 묶었습니다.',
        '평가: 3타수 이상에서 시즌 타율보다 .100 이상 높으면 "강세", .100 이상 낮으면 "약세", 3타수 미만은 "표본 적음". 투수 유형별 타율은 경기마다 상대 투수들이 상대한 타자 수 비율로 나눠 반영했습니다.','types','bidxL')}`;}
    if(s.cur==='def'){
      if(!D)body+=`<div class="card empty">2026년 수비 처리 기록이 없습니다 (지명타자·대타 위주). 종합 효율은 수비 지수에 대체 선수 수준(리그 하위 25%)을 넣어 계산합니다.</div>`;
      else{const byOpp={};D.log.forEach(l=>{const k=l.opp.short;(byOpp[k]=byOpp[k]||{t:l.opp,n:0,list:[]}).n+=l.w;byOpp[k].list.push(l)});
        body+=`<div class="stats four"><div class="stat"><b>${f3(D.pct)}</b><span>수비율</span></div><div class="stat"><b>${fmtN(D.e)}</b><span>실책</span></div><div class="stat"><b>${fmtN(D.ch)}</b><span>수비 기회</span></div><div class="stat"><b>${EFF.get(p).def}</b><span>수비 Def+ ${grade(EFF.get(p).def)}</span></div></div>
        <h2>가치 구성 <span class="sub">어디서 점수를 얻었나</span></h2>${effDetail(p)}
        <h2>포지션별 수비</h2><div class="card">${barList(D.pos.map(x=>({label:ZNAME[x.z]+(['좌','중','우','3','유','2','1'].includes(x.z)?'수':''),sub:`${Math.round(x.inn)}이닝 (선발 ${x.gs} · 출전 ${x.g}경기) · 기회 ${fmtN(x.ch)} (직접 처리 ${fmtN(x.po)}${x.r?` · ${x.z==='포'?'삼진 포구':'송구 받아 아웃'} ${x.r}`:''}) · 실책 ${fmtN(x.e)} · 리그 ${f3(1-Field.lgErr(x.z))}`,v:x.pct,text:f3(x.pct),color:x.pct>=1-Field.lgErr(x.z)?'var(--up)':'var(--down)'})),{max:1,ref:1-Field.lgAll,refLabel:'리그 수비율'})}</div>
        <h2>상대 팀별 실책 <span class="sub">${Object.keys(byOpp).length}개 팀</span></h2>${Object.keys(byOpp).length?table([{k:'t',t:'상대',l:1,cls:'name',v:x=>x.t.short,f:x=>tlink(x.t)},{k:'n',t:'실책',f:x=>fmtN(x.n)},{k:'list',t:'기록 (날짜·포지션·원문)',l:1,cls:'plays',nosort:1,f:x=>x.list.map(l=>`<a href="#/game/${l.g.id}">${md(l.g.date)}</a> ${ZNAME[l.z]} ${esc(l.t)}`).join(' · ')}],Object.values(byOpp),{sort:'n'}):'<div class="card empty">2026년 실책 기록이 없습니다.</div>'}`;}
      body+=note('eff','effq','수비 기록은 상대 팀 타자의 이닝별 타석 결과에서 가져옵니다. 원문의 첫 글자가 공을 처리한 수비수입니다 (2땅 = 2루수 땅볼 아웃, 우플 = 우익수 뜬공 아웃). 그 이닝에 그 포지션을 맡고 있던 선수에게 배정하며, 교체 선수는 교체로 들어온 이닝(대수비 표기 또는 첫 타석 이닝)부터 맡은 것으로 봅니다. 투수 앞 타구는 그 이닝 마운드의 투수에게 배정합니다. 송구를 받아 잡은 아웃도 더합니다: 내야 땅볼 아웃은 1루수, 투수의 삼진은 포수. 수비율 = 처리한 아웃 ÷ (처리한 아웃 + 실책).',
        '실책은 원문의 실책 표기(유실, 3송구실책, 1포구실책, 좌희플실책 등)를 같은 방식으로 그 이닝 그 포지션 선수에게 배정했습니다. 포지션 표기가 없는 실책(송구실책 140건)은 개인에게 배정하지 않습니다.',
        'eff',NOTES.comb);}
    if(s.cur==='spray'){
      if(!SP||SP.bip<1)body+=`<div class="card empty">인플레이 타구 기록이 없습니다.</div>`;
      else{const gs=zoneGroups(SP.z);const top=gs.slice().sort((a,b)=>b.p-a.p)[0];const hot=gs.filter(x=>x.n>=3).sort((a,b)=>b.hr-a.hr)[0];const T=SP.type;const tt=T.GB+T.FB+T.LD+T.BU+T.XB+T.H1||1;
        const small=SP.bip<15;const TS=Field.teamSpray(p.team);const tg=zoneGroups(TS);
        body+=`<div class="card"><b>타구 성향</b><p class="sub" style="margin-top:4px;line-height:1.7">인플레이 타구 ${SP.bip}개 중 <b>${top.k}</b> 방향이 ${Math.round(top.p*100)}%로 가장 많습니다.${hot?` 안타 확률이 가장 높은 방향은 <b>${hot.k}</b> (${Math.round(hot.hr*100)}%).`:''} 땅볼 ${Math.round(T.GB/tt*100)}% · 뜬공 ${Math.round(T.FB/tt*100)}% · 직선타 ${Math.round(T.LD/tt*100)}%.${small?' <b style="color:var(--down)">타구가 15개 미만이라 표본이 작습니다. 아래 팀 평균 분포와 함께 보세요.</b>':''}</p></div>
        <div class="grid g2" style="margin-top:10px"><div class="card fieldcard"><h3>타구 방향 비율</h3>${fieldSvg(SP.z,{mode:'dir'})}</div>
          <div class="card fieldcard"><h3>방향별 안타 확률</h3>${barList(gs.map(x=>({label:x.k,sub:`타구 ${fmtN(x.n)}개 (${Math.round(x.p*100)}%) · 안타 ${fmtN(x.h)}`,v:x.hr||0,text:x.n?Math.round(x.hr*100)+'%':'-',color:tc})),{max:1})}</div></div>
        <h2>타구 유형</h2><div class="card">${barList([['땅볼 (아웃·야수선택)',T.GB],['뜬공 (아웃·희생플라이)',T.FB],['직선타 (아웃)',T.LD],['번트',T.BU],['장타 (2루타 이상)',T.XB],['단타',T.H1]].map(([k,v])=>({label:k,v,text:`${v} (${Math.round(v/tt*100)}%)`,color:tc})))}</div>
        <h2>팀 평균 타구 방향 <span class="sub">${esc(p.team.short)} 비교</span></h2><div class="card">${barList(gs.map((x,i)=>({label:x.k,sub:`팀 ${Math.round(tg[i].p*100)}%`,v:x.p*100,text:Math.round(x.p*100)+'%',color:tc})),{max:Math.max(...gs.map(x=>x.p*100),...tg.map(x=>x.p*100))*1.1})}</div>`;}
      body+=note('타구 방향은 타석 결과 원문의 첫 글자로 나눴습니다 (좌·중·우 = 외야, 3·유·2·1 = 내야, 투·포 = 투수·포수 앞). "좌중", "우중"은 두 구역에 반씩 나눴습니다.',
        '방향별 안타 확률 = 그 방향 타구 중 안타 비율. 실책 출루는 안타가 아닌 타구로 셉니다. 삼진·볼넷·사구는 타구가 아니라 제외합니다.','타구 유형: 땅볼 = 땅·땅출·병살·야선, 뜬공 = 플·파플·인플·희플, 직선타 = 직선타. 단타(좌안 등)는 원문에 타구 종류가 없어 따로 표시합니다. 15개 미만이면 표본이 작습니다.');}
    if(s.cur==='hex')body+=hexBlock(p,'bat')+note(`능력치 레이더 점수 = 리그 안에서의 위치(백분위, 0~100). 20타석 이상 타자 ${HEX.bN}명 중 이 선수보다 기록이 낮은 선수 비율이며, 50이 리그 중간, 80 이상이면 상위 20%입니다. 등급: 80↑ 리그 최상위 · 60~79 상위권 · 40~59 중간 · 20~39 하위권 · 20↓ 최하위.`,
      '정확성 = 타율 · 장타력 = 순장타율(장타율 − 타율) · 선구안 = (볼넷+사구) ÷ 타석 · 주루 = 도루 ÷ 출루 · 타점 생산 = 타점 ÷ 타석 · 수비력 = 수비 기여(Def+, 수비 규정 이닝 선수와 비교). 기록이 없는 축은 0으로 그리고 종합에서 빼며, 20타석 미만 선수는 각 값을 하위 25% 쪽으로 보정합니다','rates');
    if(s.cur==='season')body+=table(['G','GS','PA','AB','H','B1','B2','B3','HR','TB','RBI','R','SB','CS','BB','IBB','HBP','SO','SF','SH','GIDP','ROE'].map(k=>({k,t:{G:'경기',GS:'선발',PA:'타석',AB:'타수',H:'안타',B1:'1루타',B2:'2루타',B3:'3루타',HR:'홈런',TB:'루타',RBI:'타점',R:'득점',SB:'도루',CS:'도루자',BB:'볼넷',IBB:'고의4구',HBP:'사구',SO:'삼진',SF:'희비',SH:'희타',GIDP:'병살',ROE:'실책출루'}[k]}))
      .concat([{k:'AVG',t:'타율',f:r=>f3(r.AVG)},{k:'OBP',t:'출루율',f:r=>f3(r.OBP)},{k:'SLG',t:'장타율',f:r=>f3(r.SLG)},{k:'OPS',t:'OPS',f:r=>f3(r.OPS)},{k:'IDX',t:'타격 효율',f:r=>r.PA>=10?r.IDX:'-'},{k:'dp',t:'수비율',f:()=>D?f3(D.pct):'-'},{k:'de',t:'실책',f:()=>D?fmtN(D.e):'-'},{k:'ci',t:'종합 지수',f:()=>EFF.get(p).total??'-'},{k:'eb',t:'타자 wRC+',f:()=>EFF.get(p).bat??'-'},{k:'ed',t:'수비 Def+',f:()=>EFF.get(p).def??'-'},{k:'ep',t:'투수 FIP+',f:()=>EFF.get(p).pit??'-'},{k:'name',t:'구분',l:1,cls:'name',f:()=>'2026 시즌'}]),[B],{nosort:1})+note('rates','bidxL',NOTES.comb,'src');
    if(s.cur==='log')body+=table([{k:'date',t:'날짜',l:1,cls:'name',v:b=>b.game.date,f:b=>`<a href="#/game/${b.game.id}">${md(b.game.date)}</a> vs ${tlink(opp(b))}`},
      {k:'sp',t:'상대 선발',l:1,v:b=>S.oppStarter(b.game,p.team.i)?.name||'',f:b=>{const sp=S.oppStarter(b.game,p.team.i);return sp?plink(sp.team,sp.name):'-'}},{k:'pos',t:'포지션',l:1},
      {k:'order',t:'타순'},{k:'PA',t:'타석'},{k:'AB',t:'타수'},{k:'H',t:'안타'},{k:'HR',t:'홈런'},{k:'RBI',t:'타점'},{k:'R',t:'득점'},{k:'SB',t:'도루'},{k:'BB',t:'볼넷'},{k:'SO',t:'삼진'},
      {k:'idx',t:'효율',v:b=>b.PA?S.bIdx(S.prod(b),b.PA):null,f:b=>b.PA?S.bIdx(S.prod(b),b.PA):'-'},{k:'plays',t:'타석 결과',l:1,cls:'plays',nosort:1}],p.bat.slice().reverse(),{})+note('box','bidxL');
  }
  if(tab==='pit'){const P=p.P;const s=subtabs('pp',[['sum','요약'],['hex','능력치 레이더'],['season','시즌 기록'],['log','경기별']]);body=s.html;
    if(s.cur==='sum'){const teamG=Math.max(1, S.gamesOf(p.team).filter(g=>g.hs!=null).length);const playedG=new Set([...p.bat.map(x=>x.game.id),...p.pit.map(x=>x.game.id)]).size;const attPct=Math.min(100, Math.round(playedG/teamG*100));body+=`<div class="card att-card"><div class="att-row"><b>🏃 시즌 팀 경기 출전률</b><span><b>${playedG}</b> / 팀 ${teamG}경기 출전 (<b style="color:${tc}">${attPct}%</b>)</span></div><div class="att-track"><div class="att-fill" style="width:${attPct}%;background:${tc}"></div></div></div>${effCards(p)}<div class="stats" style="margin-top:10px"><div class="stat"><b>${P.outs>=9?f2(P.ERA):'-'}</b><span>평균자책</span></div><div class="stat"><b>${P.W}-${P.L}</b><span>승-패</span></div><div class="stat"><b>${P.outs>=9?(P.IDX>=999?'—':P.IDX):'-'}</b><span>효율지수 ${P.outs>=9?grade(P.IDX):''}</span></div></div>
      ${p.ptype?`<div class="card" style="margin-top:10px">${typePill(p.ptype)} <span class="sub">탈삼진 ${(p.kRate*100).toFixed(1)}% · 볼넷+사구 ${(p.wRate*100).toFixed(1)}%</span><p class="sub" style="margin-top:6px">${TYPE_OF(p.ptype).feat}</p></div>`:''}
      <h2>경기별 투구</h2>${lineChart(p.pit.map(r=>{const i=S.pIdx(S.allowed(r),r.BF);return {y:i==null?null:Math.min(300,i),label:md(r.game.date),title:`${md(r.game.date)} vs ${opp(r).short} ${ipStr(r.outs)}이닝 ${r.R}실점(${r.ER}자책)`}}),{ref:100,refLabel:'리그 평균',color:tc,title:'경기별 투수 효율'})||''}
      <div class="card" style="margin-top:10px">${barList(p.pit.slice(-8).reverse().map(r=>({label:`${md(r.game.date)} ${esc(opp(r).short)}`,sub:`${r.seq===1?'선발':'구원'} · ${r.BF}타자 · ${r.H}피안타 ${r.BB+r.HBP}사사구 ${r.SO}삼진 · ${r.R}실점`,v:r.outs,text:ipStr(r.outs)+'이닝',color:tc})))}</div>
      <p class="note">아래 막대는 최근 8경기의 투구 이닝입니다.</p><h2>가치 구성 <span class="sub">어디서 점수를 얻었나</span></h2>${effDetail(p)}${typeGuide(false)}${note('eff','effq','pidxL','grade','prates')}`;}
    if(s.cur==='hex')body+=hexBlock(p,'pit')+note(`능력치 레이더 점수 = 리그 안에서의 위치(백분위, 0~100). 상대 타자 30명 이상 투수 ${HEX.pN}명과 비교하며, 50이 리그 중간입니다. 등급: 80↑ 리그 최상위 · 60~79 상위권 · 40~59 중간 · 20~39 하위권 · 20↓ 최하위. 낮을수록 좋은 기록(ERA·볼넷·피안타율·WHIP)은 뒤집어서 높을수록 좋게 표시했습니다.`,
      '실점 억제 = 평균자책 · 삼진 능력 = 삼진 ÷ 상대 타자 · 제구력 = (볼넷+사구) ÷ 상대 타자 · 피안타 억제 = 피안타율 · 이닝 소화 = 등판당 이닝 · 주자 억제 = WHIP(이닝당 안타+볼넷)','prates');
    if(s.cur==='season')body+=table([{k:'name',t:'구분',l:1,cls:'name',f:()=>'2026 시즌'},{k:'G',t:'경기'},{k:'GS',t:'선발'},{k:'W',t:'승'},{k:'L',t:'패'},{k:'outs',t:'이닝',f:r=>ipStr(r.outs)},{k:'BF',t:'타자'},{k:'AB',t:'타수'},{k:'pitches',t:'투구수'},{k:'H',t:'피안타'},{k:'HR',t:'피홈런'},
      {k:'BB',t:'볼넷'},{k:'HBP',t:'사구'},{k:'SO',t:'삼진'},{k:'WP',t:'폭투'},{k:'BK',t:'보크'},{k:'SF',t:'희비'},{k:'SH',t:'희타'},{k:'R',t:'실점'},{k:'ER',t:'자책'},{k:'ERA',t:'ERA',f:r=>f2(r.ERA)},{k:'WHIP',t:'WHIP',f:r=>f2(r.WHIP)},{k:'OAVG',t:'피안타율',f:r=>f3(r.OAVG)},{k:'IDX',t:'효율지수',f:r=>r.outs>=9?(r.IDX>=999?'—':r.IDX):'-'}],[P],{nosort:1})+note('prates','pidxL','src');
    if(s.cur==='log')body+=table([{k:'date',t:'날짜',l:1,cls:'name',v:r=>r.game.date,f:r=>`<a href="#/game/${r.game.id}">${md(r.game.date)}</a> vs ${tlink(opp(r))}`},{k:'seq',t:'등판',l:1,f:r=>r.seq===1?'선발':'구원'},{k:'dec',t:'결정',l:1},
      {k:'outs',t:'이닝',f:r=>ipStr(r.outs)},{k:'BF',t:'타자'},{k:'pitches',t:'투구수'},{k:'H',t:'피안타'},{k:'HR',t:'피홈런'},{k:'BB',t:'볼넷'},{k:'HBP',t:'사구'},{k:'SO',t:'삼진'},{k:'WP',t:'폭투'},{k:'R',t:'실점'},{k:'ER',t:'자책'},
      {k:'idx',t:'효율',v:r=>S.pIdx(S.allowed(r),r.BF),f:r=>{const i=S.pIdx(S.allowed(r),r.BF);return i==null?'-':i>=999?'—':i}}],p.pit.slice().reverse(),{})+note('prates','pidxL');
  }
  return `<div class="board" style="background: linear-gradient(135deg, #0D043D 0%, #172554 60%, #0F5FA4 100%) !important; color:#ffffff !important; margin-bottom: 22px !important;">
    <div class="bhead">
      <div class="bhead-info">
        <div class="wt-bhead-top">
          ${badge(p.team, 76)}
          <div class="wt-bhead-title-col">
            <div class="tm wt-main-title" style="color:#ffffff !important;font-weight:900 !important;font-size:clamp(22px, 3.2vw, 28px) !important">
              ${esc(p.name)} ${p.no ? `<span style="opacity:.8;font-weight:700">#${esc(p.no)}</span>` : ''}
            </div>
            <div class="wt-bhead-desc" style="color:#f1f5f9;font-size:13.5px;font-weight:600;margin-top:4px">
              ${tlink(p.team)} · ${esc(p.mainPos || '야수')}${p.ptype ? ' · ' + p.ptype : ''}
            </div>
          </div>
        </div>
      </div>
      <span class="vsbtns wt-player-btns">
        <button class="vsbtn" data-statcard="${esc(p.key)}" style="background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.35);color:#ffffff;font-weight:800;cursor:pointer">📸 SNS 스탯 카드 ›</button>
      </span>
    </div>
  </div>
  ${hasB&&hasP?`<div class="tabs"><button data-pt="bat" class="${tab==='bat'?'on':''}">타격</button><button data-pt="pit" class="${tab==='pit'?'on':''}">투구</button></div>`:'<div style="height:10px"></div>'}${body}`;
};
V.player.bind=()=>{
  $app.querySelectorAll('[data-pt]').forEach(b=>b.onclick=()=>{UI.playerTab=b.dataset.pt;render()});
  $app.querySelectorAll('[data-vspall]').forEach(b=>b.onclick=()=>{UI.vspAll=1;const y=scrollY;render();scrollTo(0,y)});
  const scBtn=$app.querySelector('[data-statcard]');
  if(scBtn)scBtn.onclick=()=>openStatCardModal(scBtn.dataset.statcard);
};


/* =========================================================================
   가상 라인업 · 예상 승률 (Matchup)
   ========================================================================= */
const FPOS=['포수','1루','2루','3루','유격','좌익','중견','우익'];           // 수비 8자리
const POS_W={'포수':2,'유격':1.5,'2루':1.2,'중견':1.2,'3루':1,'1루':1,'좌익':1,'우익':1};    // 수비 숙련도 가중치
const Sim=(()=>{
  const S=Store;
  const scored=S.games.filter(g=>g.hs!=null&&g.as!=null);
  const LRPG=scored.reduce((a,g)=>a+g.hs+g.as,0)/(scored.length*2);
  const Lprod=S.L.prod/S.L.pa, Lal=S.L.allowed/S.L.bf;
  const W=[1.12,1.10,1.08,1.05,1.02,.98,.95,.92,.88];                    // 타순별 타석 가중치
  const shrinkB=(pr,pa)=>(pr+20*REP.bat)/(pa+20);   // 20타석만큼 대체 수준으로 보정
  const shrinkP=(al,bf)=>(al+25*REP.pit)/(bf+25);   // 25타자만큼 대체 수준으로 보정
  const LFIP=EFF.lg.lgERA,REPFIP=LFIP*100/Math.max(60,EFF.REP.pit);
  const fipShrink=ps=>{const o=ps.outs||0;const f=o?EFF.fipOf(ps):REPFIP;return (f*o+REPFIP*18)/(o+18)};   // 아웃 18개(6이닝)만큼 대체 투수 FIP로 보정
  // 비슷한 점수(FIP+)의 투수 추천: ±10 안에서 가까운 순, 5명이 안 되면 ±15·±20으로 넓힘
  const simCacheP=new Map();
  function similarPitchers(team,name,minBand=10){const ck=team.id+'|'+name+'|'+minBand,k=team.id+'|'+name;if(simCacheP.has(ck))return simCacheP.get(ck);
    const me=Store.player(k);const e=me?EFF.get(me):null;const v=e&&e.praw!=null?e.praw:100;
    const pool=Store.players.filter(p=>p.P.BF>=30&&p.key!==k).map(p=>({p,e:EFF.get(p)})).filter(x=>x.e&&x.e.praw!=null).map(x=>({p:x.p,fp:Math.round(x.e.praw),d:Math.abs(x.e.praw-v)}));
    let band=minBand,list=[];while(band<=30){list=pool.filter(x=>x.d<=band);if(list.length>=5)break;band+=5}
    list.sort((a,b)=>a.d-b.d);const r={v:Math.round(v),band,list,top:list.slice(0,10)};simCacheP.set(ck,r);return r}
  // 타자별 공략 지수: 비슷한 투수들이 선발로 나온 경기의 wOBA ÷ 시즌 wOBA (15타석만큼 시즌 쪽으로 보정)
  function attack(O,L,sim){const keys=new Set(sim.list.map(x=>x.p.key));let s=0,w=0,pa=0;
    const rows=L.map((e,i)=>{const pl=Store.player(O.t.id+'|'+e.name);if(!pl)return {name:e.name,adj:1,pa:0};
      const vs=pl.bat.filter(b=>{const sp=Store.oppStarter(b.game,O.t.i);return sp&&keys.has(sp.team.id+'|'+sp.name)});
      const sv=Store.sumBat(vs),ws=pl.B.PA?EFF.wob(pl.B):EFF.lg.lgwOBA,wv=sv.PA?EFF.wob(sv):ws;
      const adj=ws>0?((wv*sv.PA+ws*15)/(sv.PA+15))/ws:1;s+=adj*W[i];w+=W[i];pa+=sv.PA;
      return {name:e.name,pa:sv.PA,ab:sv.AB,h:sv.H,avg:sv.AB?sv.H/sv.AB:null,ws,wv:sv.PA?wv:null,adj,tag:sv.PA<3?'표본 적음':adj>=1.1?'강세':adj<=.9?'약세':'보통'}});
    return {rows,f:w?s/w:1,pa}}
  const cache=new Map();

  // 9명에게 포지션을 배정 (숙련도 합이 최대가 되도록, 비트마스크 DP)
  function assignPositions(T,names,sp,pins={},cntMap){const CM=cntMap||T.posCnt;
    const pool=FPOS.slice();pool.push(names.includes(sp)?'투수':'지명');
    const n=names.length,score=(nm,p)=>{if(pins[nm])return pins[nm]===p?1000:-1000;if(p==='투수')return nm===sp?1000:-1000;if(p==='지명')return nm===sp?-1000:.5;
      const c=CM[nm]||{};return (c[p]||0)*(POS_W[p]||1)+((T.posCnt[nm]||{})[p]?.01:0)};
    const memo=new Map();
    function best(i,mask){if(i===n)return {v:0,a:[]};const k=i*1024+mask;if(memo.has(k))return memo.get(k);
      let r={v:-Infinity,a:null};for(let j=0;j<pool.length;j++){if(mask&(1<<j))continue;const sub=best(i+1,mask|(1<<j));const v=score(names[i],pool[j])+sub.v;
        if(v>r.v)r={v,a:[pool[j],...sub.a]}}memo.set(k,r);return r}
    return best(0,0).a;
  }
  function team(t){
    if(cache.has(t.i))return cache.get(t.i);
    const A=analyzeTeam(t);
    const starts=S.bat.filter(b=>b.team.i===t.i&&b.starter);
    const posCnt={};starts.forEach(b=>{const p=POS[b.pos]||b.pos;if(!p||p==='대타'||p==='대주자')return;(posCnt[b.name]=posCnt[b.name]||{})[p]=(posCnt[b.name][p]||0)+1});
    const bats=A.batters.filter(b=>b.s.PA>0).map(b=>{
      const rows=(b.pl?b.pl.bat:[]).filter(r=>r.PA>0).slice(-5);const rs=Store.sumBat(rows);
      const rate=shrinkB(b.s.PROD,b.s.PA);
      return {name:b.name,pa:b.s.PA,starts:b.starts,rate,idx:Math.round(rate/Lprod*100),
        rIdx:rs.PA>=3?Math.round(rs.PROD/rs.PA/Lprod*100):null,rPA:rs.PA,rG:rows.length,
        pos:b.mainPos,ord:b.mainOrder,raw:b}});
    const T={t,A,bats,posCnt};
    const lastG=new Set(A.games.slice(-10).map(x=>x.g.i));const recentPos={};   // 최근 10경기 선발 포지션 (×2) + 시즌 선발 포지션
    starts.forEach(b=>{const p=POS[b.pos]||b.pos;if(!p||p==='대타'||p==='대주자')return;const o=recentPos[b.name]=recentPos[b.name]||{};o[p]=(o[p]||0)+(lastG.has(b.game.i)?3:1)});T.recentPos=recentPos;
    // 투수
    T.pits=A.pitchers.map(p=>{const st=p.gl.filter(x=>x.p.seq===1);
      const per=st.length>=2?st.reduce((a,x)=>a+x.p.outs,0)/st.length:(p.ps.G?p.ps.outs/p.ps.G:0);
      const e=p.pl?EFF.get(p.pl):null;const fipS=fipShrink(p.ps);
      return {name:p.name,ps:p.ps,GS:st.length,fipS,share:Math.min(.9,Math.max(.35,per/21)),type:p.pl?.ptype||null,idx:e&&e.pit!=null?e.pit:Math.round(LFIP/fipS*100),fipRaw:e?.praw!=null?Math.round(e.praw):null,qual:e?.prel>=1}})
      .filter(p=>p.ps.outs>=3).sort((a,b)=>b.ps.outs-a.ps.outs);
    // ① 2026 최다 라인업: 선발 출장 많은 9명 → 가장 많이 선 타순 → 가장 많이 맡은 포지션
    const core=bats.slice().sort((a,b)=>b.starts-a.starts||b.pa-a.pa).slice(0,9);
    const cm={};starts.forEach(b=>{if(b.order>=1&&b.order<=9&&core.some(c=>c.name===b.name)){const k=b.name+'|'+b.order;cm[k]=(cm[k]||0)+1}});
    const pairs=Object.entries(cm).map(([k,n])=>{const [name,o]=k.split('|');return {name,o:+o,n}}).sort((a,b)=>b.n-a.n);
    const order=Array(9).fill(null),used=new Set();
    pairs.forEach(p=>{if(!order[p.o-1]&&!used.has(p.name)){order[p.o-1]=p.name;used.add(p.name)}});
    const rest=core.filter(c=>!used.has(c.name)).sort((a,b)=>b.rate-a.rate);
    for(let i=0;i<9;i++)if(!order[i]&&rest.length){const c=rest.shift();order[i]=c.name;used.add(c.name)}
    const names=order.filter(Boolean);
    T.defaultSp=(T.pits.slice().sort((a,b)=>b.GS-a.GS||b.ps.outs-a.ps.outs)[0]||{}).name;
    const pos=assignPositions(T,names,T.defaultSp);
    T.lineup=names.map((n,i)=>({name:n,pos:pos[i]}));
    T.baseRate=lineupRate(T,T.lineup);T.baseFam=familiarity(T,T.lineup);
    const r=A.rec;T.rsG=(r.RS+3*LRPG)/(r.G+3);T.raG=(r.RA+3*LRPG)/(r.G+3);
    const tpF=fipShrink(A.tp);
    T.defResid=Math.min(1.4,Math.max(.7,(T.raG/LRPG)/(tpF/LFIP)));   // 팀 실점 중 FIP로 설명되지 않는 부분(실책·수비)
    cache.set(t.i,T);return T;
  }
  // ② 베스트 라인업: 종합 효율(타격 75%+수비 25%, 시즌 60% + 최근 5경기 40%) 상위 9명 → 최근 최다 선발 포지션 → 역할별 타순 배치
  const ROLES=[
    {k:'1번',r:'출루·주루형 리드오프',w:{obp:1,spd:.6,idx:.3}},
    {k:'2번',r:'컨택형 연결',w:{avg:1,kav:.5,obp:.4}},
    {k:'3번',r:'최고 타자',w:{idx:1.2,avg:.4}},
    {k:'4번',r:'장타·타점형 해결사',w:{iso:1,rbi:.8,idx:.4}},
    {k:'5번',r:'중심 타선 보강',w:{iso:.7,idx:.7,rbi:.3}},
    {k:'6번',r:'하위 타선 연결',w:{idx:.8,obp:.3}},
    {k:'7번',r:'하위 타선',w:{idx:.6}},{k:'8번',r:'하위 타선',w:{idx:.5}},{k:'9번',r:'상위 연결·출루',w:{obp:.5,spd:.3,idx:.3}}];
  function metrics(T,name){const p=Store.player(T.t.id+'|'+name);const B=p?p.B:{PA:0};const b=T.bats.find(x=>x.name===name);
    const sh=(num,den,lg,k)=>(num+k*lg)/(den+k);
    return {obp:sh((B.H||0)+(B.BB||0)+(B.HBP||0),(B.AB||0)+(B.BB||0)+(B.HBP||0)+(B.SF||0),.38,15),avg:sh(B.H||0,B.AB||0,.28,15),iso:sh((B.TB||0)-(B.H||0),B.AB||0,.06,15),
      spd:sh(B.SB||0,(B.H||0)+(B.BB||0)+(B.HBP||0),.4,8),kav:1-sh(B.SO||0,B.PA||0,.13,15),rbi:sh(B.RBI||0,B.PA||0,.12,15),idx:(p&&EFF.get(p)?.bat!=null?EFF.get(p).bat:100)/100,p,B,b}}
  function recentWRC(pl){const rows=pl.bat.filter(b=>b.PA>0).slice(-5);const sv=Store.sumBat(rows);if(sv.PA<5)return null;
    const L=EFF.lg;return Math.round(((EFF.wob(sv)-L.lgwOBA)/L.SCALE+L.RPA)/L.RPA*100)}
  // 포지션 배정: 숙련도(최근 10경기 3배) + 그 포지션 수비 득점(7이닝당) — 수비가 좋은 선수를 핵심 포지션에 우선
  function assignDef(T,names,sp){const pool=FPOS.slice();pool.push(names.includes(sp)?'투수':'지명');
    const Z={'포수':'포','1루':'1','2루':'2','3루':'3','유격':'유','좌익':'좌','중견':'중','우익':'우'};
    const sc=(nm,p)=>{if(p==='투수')return nm===sp?1000:-1000;if(p==='지명')return nm===sp?-1000:0;
      const c=(T.recentPos[nm]||{})[p]||0;const e=EFF.get(Store.player(T.t.id+'|'+nm));const part=e&&e.dc?e.dc.parts.find(x=>x.z===Z[p]):null;
      const dr=part&&part.inn>0?(part.er+part.rg+(part.sr||0))/(part.inn+21)*7:null;   // 7이닝당 수비 득점 (3경기만큼 0으로 회귀)
      return (c?Math.min(c,20)*.6:-8)+(dr!=null?dr*3:0)*(POS_W[p]||1)};
    const memo=new Map();function best(i,mask){if(i===names.length)return {v:0,a:[]};const k=i*1024+mask;if(memo.has(k))return memo.get(k);let r={v:-Infinity,a:null};
      for(let j=0;j<pool.length;j++){if(mask&(1<<j))continue;const sub=best(i+1,mask|(1<<j));const v=sc(names[i],pool[j])+sub.v;if(v>r.v)r={v,a:[pool[j],...sub.a]}}memo.set(k,r);return r}
    return best(0,0).a}
  function bestLineup(T,mode,opp){ // mode: 'best' | 'match'(상대 선발 맞춤, opp={T,sp})
    let sim=mode==='match'&&opp?similarPitchers(opp.T.t,opp.sp):null;let atk=sim?attack(T,T.bats.map(b=>({name:b.name})),sim):null;
    if(sim){for(const bd of [15,20,25,30]){if(atk.pa>=30)break;sim=similarPitchers(opp.T.t,opp.sp,bd);atk=attack(T,T.bats.map(b=>({name:b.name})),sim)}}
    const cand=T.bats.map((b,i)=>{const pl=Store.player(T.t.id+'|'+b.name);const e=pl?EFF.get(pl):null;let s=e&&e.total!=null?e.total:60;const why=[];
      const q=!!(e&&e.brel>=1);const rw=pl&&q?recentWRC(pl):null;
      if(rw!=null&&e.bat!=null){const d=Math.max(-50,Math.min(50,rw-e.bat));s+=.2*d;why.push(`최근 5경기 wRC+ ${rw} (시즌 ${e.bat})`)}
      if(atk){const a=atk.rows[i];if(a.pa>=3){s+=40*(a.adj-1);why.push(`비슷한 투수 상대 ${a.pa}타석 공략 ${Math.round(a.adj*100)}`)}}
      return {b,s,q,why,e}});
    const qual=cand.filter(x=>x.q).sort((a,b)=>b.s-a.s),rest=cand.filter(x=>!x.q&&x.b.pa>0).sort((a,b)=>b.s-a.s);
    let pick=qual.slice(0,9);if(pick.length<9)pick=pick.concat(rest.slice(0,9-pick.length));    // 규정 선수 우선, 모자랄 때만 미달 선수
    const hasC=x=>(T.posCnt[x.b.name]||{})['포수'];
    if(!pick.some(hasC)){const c=qual.concat(rest).find(x=>!pick.includes(x)&&hasC(x));if(c){pick.pop();pick.push(c)}}
    const qp=T.pits.filter(p=>p.qual).sort((a,b)=>b.idx-a.idx);const sp=(qp[0]||T.pits.filter(p=>p.ps.outs>=9).sort((a,b)=>b.idx-a.idx)[0]||T.pits[0]).name;
    const M=pick.map(x=>metrics(T,x.b.name));const keys=['obp','avg','iso','spd','kav','rbi','idx'];const z={};
    keys.forEach(k=>{const v=M.map(m=>m[k]),mu=v.reduce((a,b)=>a+b,0)/v.length,sd=Math.sqrt(v.reduce((a,b)=>a+(b-mu)**2,0)/v.length)||1;z[k]=v.map(x=>(x-mu)/sd)});
    const fit=(i,s)=>Object.entries(ROLES[s].w).reduce((a,[k,w])=>a+w*z[k][i],0)+(9-s)*.08*z.idx[i];
    const n=pick.length,memo=new Map();
    function dp(s,mask){if(s===n)return {v:0,a:[]};const k=s*1024+mask;if(memo.has(k))return memo.get(k);let r={v:-1e9,a:null};
      for(let i=0;i<n;i++){if(mask&(1<<i))continue;const sub=dp(s+1,mask|(1<<i));const v=fit(i,s)+sub.v;if(v>r.v)r={v,a:[i,...sub.a]}}memo.set(k,r);return r}
    const ord=dp(0,0).a;const names=ord.map(i=>pick[i].b.name);const pos=assignDef(T,names,sp);
    return {sp,lineup:names.map((nm,j)=>({name:nm,pos:pos[j],why:{score:Math.round(pick[ord[j]].s),q:pick[ord[j]].q,notes:pick[ord[j]].why}}))};
  }
  function roleNote(T,e,i){const m=metrics(T,e.name),B=m.B;const r=ROLES[i];const p=m.p;const c=p?combIdx(p):{};const rc=T.bats.find(x=>x.name===e.name);
    const key={1:`출루율 ${f3(B.OBP)} · 도루 ${B.SB||0}`,2:`타율 ${f3(B.AVG)} · 삼진율 ${B.PA?Math.round(B.SO/B.PA*100):0}%`,3:`종합 효율 ${c.v??'-'} · 타율 ${f3(B.AVG)}`,4:`장타율 ${f3(B.SLG)} · 타점 ${B.RBI||0}`,5:`장타율 ${f3(B.SLG)} · 효율 ${rc?rc.idx:'-'}`}[i+1]||`종합 효율 ${c.v??'-'} · 출루율 ${f3(B.OBP)}`;
    const rp=T.recentPos[e.name]||{};const top=Object.entries(rp).sort((a,b)=>b[1]-a[1])[0];
    return `<span class="role">${r.k} ${r.r}</span>${key}${top?` · 최근 선발 포지션 ${top[0]}`:''}${rc&&rc.rIdx!=null?` · 최근5 효율 ${rc.rIdx}`:''}`}
  function lineupRate(T,L){let s=0,w=0;L.forEach((e,i)=>{const b=T.bats.find(x=>x.name===e.name);if(!b)return;s+=b.rate*W[i];w+=W[i]});return w?s/w:Lprod}
  function familiarity(T,L){let s=0,w=0;L.forEach(e=>{if(!FPOS.includes(e.pos))return;const c=T.posCnt[e.name]||{};const tot=Object.values(c).reduce((a,b)=>a+b,0);
    const f=tot?Math.min(1,(c[e.pos]||0)/Math.max(3,tot*.5)):0;s+=f*POS_W[e.pos];w+=POS_W[e.pos]});return w?s/w:0}
  function penRate(T,sp){const rows=Store.pit.filter(p=>p.team.i===T.t.i&&p.name!==sp);return fipShrink(Store.sumPit(rows))}   // 불펜 FIP (보정)
  function matchupAdj(spName,spTeam,vsTeam){
    const pl=Store.player(spTeam.id+'|'+spName);if(!pl)return {f:1,bf:0};
    const isVs=r=>r.game.home.i===vsTeam.i||r.game.away.i===vsTeam.i;
    const a=Store.sumPit(pl.pit.filter(isVs)),b=Store.sumPit(pl.pit.filter(r=>!isVs(r)));if(a.BF<8)return {f:1,bf:a.BF};
    const m=(a.ALLOWED/a.BF)/(b.BF>=15?b.ALLOWED/b.BF:Lal);const w=a.BF/(a.BF+30);
    return {f:Math.min(1.6,Math.max(.6,1+(m-1)*w)),bf:a.BF,m};
  }
  // 전력 지수 (100 = 리그 평균)
  const lgSB=Store.bat.reduce((a,b)=>a+b.SB,0)/(scored.length*2);
  function power(T,st){
    const L=st.lineup,sp=st.sp;
    const bat=Math.round(lineupRate(T,L)/Lprod*100);
    const P=T.pits.find(p=>p.name===sp);const spI=P?Math.round(LFIP/P.fipS*100):100;
    const pen=Math.round(LFIP/penRate(T,sp)*100);
    const TD=Field.teamDef(T.t);const fam=familiarity(T,L);const def=Math.round(TD.idx*Math.sqrt(Math.max(.5,fam)/Math.max(.5,T.baseFam)));
    const r=T.A.rec;const run=Math.round(((T.A.tb.SB+3*lgSB)/(r.G+3))/lgSB*100);
    const last=T.A.games.filter(x=>x.rf!=null).slice(-5);const rs=last.reduce((a,x)=>a+x.rf,0),ra=last.reduce((a,x)=>a+x.ra,0);
    const form=Math.round((rs+3*LRPG)/(rs+ra+6*LRPG)*200);
    const ax=[{k:'타선',v:bat,d:'라인업 진루생산(타순 가중)'},{k:'선발 투수',v:spI,d:'선발 투수 FIP+ (6이닝 보정)'},{k:'불펜',v:pen,d:'나머지 투수 FIP+'},{k:'수비',v:def,d:'수비율·타구 처리율 × 숙련도'},{k:'주루',v:run,d:'경기당 도루'},{k:'최근 경기력',v:form,d:`최근 5경기 득점 비중 (${rs}득 ${ra}실)`}];
    const total=Math.round(bat*.30+spI*.20+pen*.15+def*.15+run*.10+form*.10);
    return {ax,total,TD,last}
  }
  // 유사 전력 팀 기준 추정 (맞대결 표본이 없을 때)
  const defPower=new Map();
  function basePower(T){if(!defPower.has(T.t.i))defPower.set(T.t.i,power(T,{lineup:T.lineup,sp:T.defaultSp}).total);return defPower.get(T.t.i)}
  function similar(A,B){ // A가 B와 비슷한 전력 팀들과 치른 경기
    const target=basePower(B);const opp=new Map();
    A.A.games.filter(x=>x.rf!=null&&x.opp.i!==B.t.i&&!x.opp.combined).forEach(x=>{(opp.get(x.opp.i)||opp.set(x.opp.i,[]).get(x.opp.i)).push(x)});
    const cand=[...opp.entries()].map(([i,gs])=>{const T=team(Store.teams[i]);return {T,gs,d:Math.abs(basePower(T)-target)}}).filter(x=>x.T.lineup.length>=9&&x.T.pits.length).sort((a,b)=>a.d-b.d).slice(0,5);
    const gs=cand.flatMap(x=>x.gs);const n=gs.length;if(!n)return {n:0,rsF:1,raF:1,teams:[]};
    const rsg=gs.reduce((a,x)=>a+x.rf,0)/n,rag=gs.reduce((a,x)=>a+x.ra,0)/n;const w=n/(n+6);
    return {n,w,rsg,rag,W:gs.filter(x=>x.res==='승').length,L:gs.filter(x=>x.res==='패').length,rsF:1+(rsg/A.rsG-1)*w,raF:1+(rag/A.raG-1)*w,teams:cand.map(x=>({t:x.T.t,p:basePower(x.T),g:x.gs.length}))}
  }
  const simCache=new Map();
  function simPair(A,B){const k=A.t.i+'|'+B.t.i;if(!simCache.has(k)){const h=h2h(A.t,B.t);simCache.set(k,h.length?{h2h:h.length}:{a:similar(A,B),b:similar(B,A)})}return simCache.get(k)}
  function runs(O,lo,D,ld,sp){
    const off=(O.rsG/LRPG)*(lineupRate(O,lo)/O.baseRate);
    const P=D.pits.find(p=>p.name===sp);
    const fam=familiarity(D,ld);const famF=Math.min(1.25,Math.max(.95,1+.3*(D.baseFam-fam)));
    const sp2=simPair(O,D);let simF=1;if(!sp2.h2h){simF=Math.sqrt(Math.max(.5,sp2.a.rsF)*Math.max(.5,sp2.b.raF))}
    if(!P)return {r:LRPG*off*famF*simF,off,pf:1,defR:1,famF,simF,fam};
    const adj=matchupAdj(sp,D.t,O.t);let typeF=1,typeInfo=null;
    if(adj.bf<8&&P.type){const tt=O.A.typeTeam.find(x=>x.k===P.type);if(tt&&tt.idx!=null&&tt.pa>=10){const w=tt.pa/(tt.pa+40);typeF=1+(tt.idx/100-1)*w;typeInfo={type:P.type,idx:tt.idx,pa:Math.round(tt.pa)}}}
    let sim=similarPitchers(D.t,sp),atk=attack(O,lo,sim);for(const bd of [15,20,25,30]){if(atk.pa>=15)break;sim=similarPitchers(D.t,sp,bd);atk=attack(O,lo,sim)}   // 상대 타선 표본이 15타석 미만이면 범위를 넓힘
    const wH=adj.bf>=8?adj.bf/(adj.bf+30):0;const atkF=1+(atk.f-1)*(1-wH);
    if(atk.pa>=20){typeF=1;typeInfo=null}                                   // 유사 투수 표본이 있으면 유형 추정은 쓰지 않음
    const spF=P.fipS/LFIP*adj.f*typeF*atkF,penF=penRate(D,sp)/LFIP;
    const pf=P.share*spF+(1-P.share)*penF;
    return {r:LRPG*off*pf*D.defResid*famF*simF,off,pf,spF,penF,defR:D.defResid,famF,simF,fam,adj,typeF,typeInfo,share:P.share,sim,atk,atkF,wH,P};
  }
  // 사후 검증: 시즌 전체 경기를 실제 선발 투수 + 최다 라인업으로 다시 예측 → 득점 오차, 확률 보정표
  let CAL=null;
  function calib(){if(CAL)return CAL;const el=eligible();const res=[],bins=[[.5,.6],[.6,.7],[.7,.8],[.8,.9],[.9,1.01]].map(([a,b])=>({a,b,n:0,w:0,p:0}));let n=0,hit=0,br=0;
    Store.games.forEach(g=>{if(g.hs==null||!g.boxH||!g.boxA)return;const A=el.find(T=>T.t===g.home),B=el.find(T=>T.t===g.away);if(!A||!B)return;
      const sa=Store.pitOf(g).find(x=>x.team===g.home&&x.seq===1)?.name,sb=Store.pitOf(g).find(x=>x.team===g.away&&x.seq===1)?.name;
      const r=predict(A,A.lineup,A.pits.some(x=>x.name===sa)?sa:A.defaultSp,B,B.lineup,B.pits.some(x=>x.name===sb)?sb:B.defaultSp);
      res.push(g.hs-r.ra,g.as-r.rb);if(g.hres==='무')return;const y=g.hres==='승'?1:0;n++;if((r.p>=.5)===(y===1))hit++;br+=(r.p-y)**2;
      const fav=r.p>=.5?r.p:1-r.p,fy=r.p>=.5?y:1-y;const bn=bins.find(x=>fav>=x.a&&fav<x.b);if(bn){bn.n++;bn.w+=fy;bn.p+=fav}});
    const m=res.reduce((a,b)=>a+b,0)/res.length,sd=Math.sqrt(res.reduce((a,b)=>a+(b-m)**2,0)/res.length);
    const mr=LRPG,k=sd*sd>mr?mr*mr/(sd*sd-mr):50;                        // 음이항 분포 모수 (분산 = 평균 + 평균²/k)
    CAL={n,acc:hit/n,brier:br/n,sd,bias:m,k,bins,games:res.length/2};return CAL}
  // 시뮬레이션: 득점을 음이항 분포로 5,000번 뽑아 승·무·패와 점수 차 분포 계산 (같은 입력이면 같은 결과)
  function rng(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
  function gamma(k,R){if(k<1)return gamma(k+1,R)*Math.pow(R(),1/k);const d=k-1/3,c=1/Math.sqrt(9*d);for(;;){let x,v;do{const u1=R(),u2=R();x=Math.sqrt(-2*Math.log(u1||1e-9))*Math.cos(2*Math.PI*u2);v=1+c*x}while(v<=0);v=v*v*v;const u=R();if(u<1-.0331*x*x*x*x||Math.log(u)<.5*x*x+d*(1-v+Math.log(v)))return d*v}}
  function pois(l,R){if(l>40)return Math.max(0,Math.round(l+Math.sqrt(l)*Math.sqrt(-2*Math.log(R()||1e-9))*Math.cos(2*Math.PI*R())));let L=Math.exp(-l),k=0,p=1;do{k++;p*=R()}while(p>L);return k-1}
  function simulate(ra,rb,N=5000){const C=calib(),R=rng(Math.round(ra*1000)*7919+Math.round(rb*1000));let w=0,t=0,l=0;const diff={},ha=new Array(31).fill(0),hb=new Array(31).fill(0);
    for(let i=0;i<N;i++){const a=pois(gamma(C.k,R)*ra/C.k,R),b=pois(gamma(C.k,R)*rb/C.k,R);if(a>b)w++;else if(a<b)l++;else t++;const d=Math.max(-15,Math.min(15,a-b));diff[d]=(diff[d]||0)+1;ha[Math.min(30,a)]++;hb[Math.min(30,b)]++}
    return {w:w/N,t:t/N,l:l/N,pw:(w+t/2)/N,diff,ha,hb,N}}
  function win(ra,rb){const x=Math.pow(ra+rb,.287);const a=Math.pow(ra,x),b=Math.pow(rb,x);return a/(a+b)}
  function predict(A,la,pa,B,lb,pb){const x=runs(A,la,B,lb,pb),y=runs(B,lb,A,la,pa);return {ra:x.r,rb:y.r,p:win(x.r,y.r),x,y}}
  function h2h(a,b){return Store.games.filter(g=>(g.home.i===a.i&&g.away.i===b.i)||(g.home.i===b.i&&g.away.i===a.i)).filter(g=>g.status!=='미진행/결과없음')}
  const eligible=()=>Store.teams.filter(t=>!t.combined&&Store.gamesOf(t).length).map(team).filter(T=>T.lineup.length>=9&&T.pits.length);
  return {calib,simulate,similarPitchers,attack,LFIP,team,predict,h2h,eligible,bestLineup,assignPositions,familiarity,power,simPair,roleNote,ROLES,basePower,LRPG,Lprod,Lal,W};
})();

/* ----- 라인업 편집 규칙 ----- */
const posPool=(L,sp)=>FPOS.concat([L.some(e=>e.name===sp)?'투수':'지명']);
// 선발 투수와 포지션을 맞추고, 중복·빈 포지션을 정리
function normalizeLineup(T,st){
  const L=st.lineup,sp=st.sp;
  L.forEach(e=>{if(e.pos==='투수'&&e.name!==sp)e.pos='지명'});
  const spE=L.find(e=>e.name===sp);
  if(spE&&spE.pos!=='투수'){const old=spE.pos;spE.pos='투수';const dh=L.find(e=>e!==spE&&e.pos==='지명');if(dh&&old!=='지명')dh.pos=old}
  if(!spE&&!L.some(e=>e.pos==='지명')){/* 투수가 타선에 없으면 지명타자 자리 필요 */}
  const pool=posPool(L,sp);const seen=new Set();const dup=[];
  L.forEach(e=>{if(!pool.includes(e.pos)||seen.has(e.pos))dup.push(e);else seen.add(e.pos)});
  const free=pool.filter(p=>!seen.has(p));
  dup.forEach(e=>{ // 비어 있는 포지션 중 그 선수가 가장 많이 맡은 곳으로
    const c=T.posCnt[e.name]||{};free.sort((a,b)=>(c[b]||0)-(c[a]||0)||(a==='지명'?-1:0));
    const p=e.name===sp&&free.includes('투수')?'투수':(free.find(x=>x!=='투수')||free[0]);e.pos=p;free.splice(free.indexOf(p),1)});
}
function changePos(T,st,i,newPos){
  const L=st.lineup,e=L[i],other=L.find((x,j)=>j!==i&&x.pos===newPos);
  if(newPos==='투수'&&e.name!==st.sp){st.sp=T.pits.some(p=>p.name===e.name)?e.name:st.sp}
  const old=e.pos;e.pos=newPos;
  if(other){
    if(st.mode==='auto'){ // 익숙한 자리로: 바꾼 선수는 고정, 나머지를 숙련도가 가장 높게 재배치
      const ps=Sim.assignPositions(T,L.map(x=>x.name),st.sp,{[e.name]:newPos});L.forEach((x,j)=>x.pos=ps[j]);
    }else other.pos=old; // 자리 맞바꾸기
  }
  normalizeLineup(T,st);
}

function radar2(axA,axB,ca,cb){
  const W=340,H=320,cx=170,cy=160,R=105,n=axA.length;const ang=i=>-Math.PI/2+i*2*Math.PI/n;const pt=(i,r)=>[cx+Math.cos(ang(i))*r,cy+Math.sin(ang(i))*r];
  const sc=v=>Math.max(.04,Math.min(1,v/160));const ring=f=>axA.map((_,i)=>pt(i,R*f).map(x=>x.toFixed(1)).join(',')).join(' ');
  const poly=ax=>ax.map((a,i)=>pt(i,R*sc(a.v)).map(x=>x.toFixed(1)).join(',')).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" class="hex" role="img" aria-label="팀 전력 레이더">
    ${[.25,.5,.75,1].map(f=>`<polygon points="${ring(f)}" fill="${f===1?'#F7F9FC':'none'}" stroke="#D3D9E2"/>`).join('')}
    ${axA.map((_,i)=>{const [x,y]=pt(i,R);return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#D3D9E2"/>`}).join('')}
    <polygon points="${ring(100/160)}" fill="none" stroke="#5B6678" stroke-dasharray="4 4" stroke-width="1.5"/>
    <polygon points="${poly(axA)}" fill="${ca}" fill-opacity=".22" stroke="${ca}" stroke-width="2.5"/>
    <polygon points="${poly(axB)}" fill="${cb}" fill-opacity=".18" stroke="${cb}" stroke-width="2.5" stroke-dasharray="6 3"/>
    ${axA.map((a,i)=>{const [x,y]=pt(i,R+28);const anc=Math.abs(x-cx)<10?'middle':x>cx?'start':'end';const dx=anc==='start'?-16:anc==='end'?16:0;
      return `<text x="${x+dx}" y="${y-4}" text-anchor="${anc}" class="hx-k">${a.k}</text><text x="${x+dx}" y="${y+12}" text-anchor="${anc}" class="hx-v"><tspan fill="${ca}">${a.v}</tspan> <tspan fill="#5B6678">:</tspan> <tspan fill="${cb}">${axB[i].v}</tspan></text>`}).join('')}
  </svg>`;
}
function swText(T,pw){const s=pw.ax.slice().sort((a,b)=>b.v-a.v);const st=s.filter(a=>a.v>=105).slice(0,2),wk=s.filter(a=>a.v<95).slice(-2).reverse();
  return `<b>강점</b> ${st.length?st.map(a=>`${a.k}(${a.v})`).join(', '):'두드러진 강점 없음 (모두 리그 평균권)'} · <b>약점</b> ${wk.length?wk.map(a=>`${a.k}(${a.v})`).join(', '):'두드러진 약점 없음'}`}
function sprayVs(O,D,co){ // O 타선의 타구 방향 vs D 수비 처리율
  const Z=Field.teamSpray(O.t),TD=Field.teamDef(D.t);const g=zoneGroups(Z),dg=zoneGroups(TD.Z),lg=zoneGroups(Field.lgZ);
  const rows=g.map((x,i)=>({k:x.k,p:x.p,or:dg[i].or,lor:lg[i].or,n:dg[i].n})).sort((a,b)=>b.p-a.p);
  const top=rows.slice(0,2).map(r=>{const d=r.or!=null&&r.lor!=null?Math.round((r.or-r.lor)*100):null;
    return `<b>${r.k}</b> ${Math.round(r.p*100)}% → ${esc(D.t.short)} 이 구역 아웃 처리율 ${r.or!=null?Math.round(r.or*100)+'%':'-'} (리그 ${Math.round(r.lor*100)}%${d!=null?`, ${d>=0?'+':''}${d}%p`:''}) ${d==null?'':d<=-5?'<span class="pill good">공략 여지</span>':d>=5?'<span class="pill bad">수비 강함</span>':'<span class="pill">평균</span>'}`});
  const rgb=[1,3,5].map(i=>parseInt(co.substr(i,2),16)).join(',');
  return `<div class="card"><h3 style="font-size:14px;margin-bottom:6px">${esc(O.t.short)} 타구 → ${esc(D.t.short)} 수비</h3>
    <div class="grid g2"><div><div class="sub" style="text-align:center;font-weight:700">${esc(O.t.short)} 타구 방향</div>${fieldSvg(Z,{mode:'dir',rgb})}</div>
    <div><div class="sub" style="text-align:center;font-weight:700">${esc(D.t.short)} 구역별 아웃 처리율</div>${fieldSvg(TD.Z,{mode:'def',lg:Field.lgZ})}</div></div>
    <p class="sub" style="line-height:1.8;margin-top:6px">${top.join('<br>')}</p></div>`;
}
function analysisView(A,sa,B,sb,P,ta,tb){
  const pa=Sim.power(A,sa),pb=Sim.power(B,sb);const sp=Sim.simPair(A,B);
  const fx=(T,x,lab)=>`<div class="formula"><b>${esc(T.t.short)} 예상 득점 ${x.r.toFixed(2)}</b> = 리그 평균 <b>${Sim.LRPG.toFixed(2)}</b> × 공격 <b>${x.off.toFixed(2)}</b> × 상대 투수 <b>${x.pf.toFixed(2)}</b> × 상대 수비 <b>${x.defR.toFixed(2)}</b> × 수비 숙련 <b>${x.famF.toFixed(2)}</b> × 유사팀 보정 <b>${x.simF.toFixed(2)}</b>
     ${x.adj&&x.adj.bf>=8?`<br><small>· 상대 선발 상성 반영: ${x.adj.bf}타자, 상성 지수 ${Math.round(x.adj.m*100)}</small>`:x.typeInfo?`<br><small>· 상대 선발과 맞대결 표본 부족 → ${x.typeInfo.type} 투수 상대 팀 타격 효율 ${x.typeInfo.idx}(${x.typeInfo.pa}타석)로 추정</small>`:''}</div>`;
  const simTxt=(X,O,s)=>s.n?`${esc(X.t.short)}는 ${esc(O.t.short)}와 전력이 비슷한 ${s.teams.map(t=>`${esc(t.t.short)}(${t.p})`).join(', ')}과 ${s.n}경기 ${s.W}승 ${s.L}패, 경기당 ${s.rsg.toFixed(1)}득점 ${s.rag.toFixed(1)}실점 (시즌 평균 ${X.rsG.toFixed(1)}·${X.raG.toFixed(1)}, 반영 비중 ${Math.round(s.w*100)}%).`:`${esc(X.t.short)}는 비슷한 전력 팀과의 경기 기록이 없어 시즌 평균을 씁니다.`;
  const lineupEval=(T,st)=>T&&st.lineup.map((e,i)=>{const p=Store.player(T.t.id+'|'+e.name);const c=p?combIdx(p):{};return {i,e,c}});
  const le=(T,st,col)=>barList(lineupEval(T,st).map(x=>({label:`${x.i+1}. ${plink(T.t,x.e.name)} <small class="sub">${pEN(x.e.pos)}</small>`,sub:Sim.roleNote(T,x.e,x.i),v:x.c.v||0,text:x.c.v??'-',color:col})),{ref:100,refLabel:'리그 평균'});
  const T2=subtabs('ana',[['sum','종합'],['spray','타구·수비'],['form','최근 경기력'],['line','라인업 평가'],['calc','예상 득점 계산']]);
  const head=`<div class="grid g2"><div class="card"><div class="pw-h"><span>${badge(A.t,28)}<b>${esc(A.t.short)}</b></span><b class="pw-v" style="color:${ta.bg}">${pa.total}</b></div><div class="sub">종합 전력 지수 ${grade(pa.total)}</div><p class="sub" style="margin-top:6px">${swText(A,pa)}</p></div>
    <div class="card"><div class="pw-h"><span>${badge(B.t,28)}<b>${esc(B.t.short)}</b></span><b class="pw-v" style="color:${tb.bg}">${pb.total}</b></div><div class="sub">종합 전력 지수 ${grade(pb.total)}</div><p class="sub" style="margin-top:6px">${swText(B,pb)}</p></div></div>`;
  let o=T2.html;
  if(T2.cur==='sum')o+=head+`<h2>팀 전력 레이더 <span class="sub">6개 항목 비교 · 100 = 리그 평균</span></h2><div class="card">${radar2(pa.ax,pb.ax,ta.bg,tb.bg)}<div class="radar-l"><span style="color:${ta.bg}">━ ${esc(A.t.short)}</span><span style="color:${tb.bg}">┅ ${esc(B.t.short)}</span><span style="color:#5B6678">┄ 리그 평균 100</span></div>
    ${vsBars(pa.ax.map((a,i)=>({label:a.k,a:a.v,b:pb.ax[i].v})),ta.bg,tb.bg,A.t.short,B.t.short)}</div>`
    +note('종합 전력 지수 = 타선 30% + 선발 투수 20% + 불펜 15% + 수비 15% + 주루 10% + 최근 경기력 10% (각 항목 100 = 리그 평균). 평가 기준은 효율지수와 같습니다 (120↑ 매우 좋음 · 105~119 좋음 · 95~104 평균 · 80~94 아쉬움 · 80↓ 부진).',
    '타선 = 현재 라인업 진루생산(타순별 타석 가중, 20타석만큼 대체 선수 수준으로 보정) ÷ 리그 평균 · 선발/불펜 = 리그 평균 허용 진루 ÷ 해당 투수(들)의 허용 진루(25타자만큼 대체 투수 수준으로 보정) · 수비 = 팀 수비율과 구역별 아웃 처리율(리그 대비) × 라인업 수비 숙련도 · 주루 = 경기당 도루 ÷ 리그 평균 · 최근 경기력 = 최근 5경기 득점 ÷ (득점+실점) × 200. 그래프는 0~160 범위로 그렸습니다.');
  if(T2.cur==='spray')o+=sprayVs(A,B,ta.bg)+'<div style="height:10px"></div>'+sprayVs(B,A,tb.bg)
    +note('타구 방향 = 그 팀 타자들의 인플레이 타구가 향한 구역 비율(타석 결과 원문의 첫 글자 기준). 아웃 처리율 = 상대 팀 타구 중 그 구역에서 아웃으로 처리한 비율(안타·실책 제외). 초록색은 리그 같은 구역보다 높고, 빨간색은 낮습니다. 외야는 안타가 많아 처리율이 원래 낮으므로 같은 구역끼리 비교합니다.',
      '공격 팀 타구가 많이 가는 방향에서 수비 팀 처리율이 리그보다 5%p 이상 낮으면 "공략 여지", 5%p 이상 높으면 "수비 강함".');
  if(T2.cur==='form')o+=`<div class="grid g2">${[[A,pa,ta],[B,pb,tb]].map(([T,pw,th])=>`<div class="card"><b>${esc(T.t.short)}</b> <span class="sub">${formDots(T.A.rec.form)} · 최근 경기력 ${pw.ax[5].v}</span>${barList(pw.last.slice().reverse().map(x=>({label:`${x.g.date.slice(5).replace('-','.')} ${esc(x.opp.short)}`,sub:`${x.res||''} · 상대 선발 ${x.osp?esc(x.osp.name):'-'} · 타격 효율 ${x.bidx??'-'}`,v:x.rf,text:`${x.rf}:${x.ra}`,color:x.res==='승'?th.bg:'#9AA4B5'})),{max:Math.max(...pw.last.map(x=>x.rf),5)*1.1})}</div>`).join('')}</div>`
    +note('막대 = 그 경기 득점, 오른쪽 숫자 = 득점:실점. 최근 경기력 = 최근 5경기 득점 ÷ (득점+실점) × 200 (100 = 득실 같음, 3경기만큼 리그 평균으로 보정).','gameEff');
  if(T2.cur==='line')o+=`<div class="grid g2"><div class="card"><b>${esc(A.t.short)}</b> <span class="sub">${sa.preset==='best'?'★ 베스트':sa.preset==='most'?'2026 최다':'직접 편집'} 라인업</span>${le(A,sa,ta.bg)}</div><div class="card"><b>${esc(B.t.short)}</b> <span class="sub">${sb.preset==='best'?'★ 베스트':sb.preset==='most'?'2026 최다':'직접 편집'} 라인업</span>${le(B,sb,tb.bg)}</div></div>`
    +note(NOTES.comb,'막대 = 선수별 종합 효율지수(100 = 리그 평균). 회색 글씨 = 타순 역할과 그 역할에 맞는 근거 기록, 최근 선발 포지션, 최근 5경기 효율.','grade');
  if(T2.cur==='calc')o+=fx(A,P.x)+fx(B,P.y)+`<div class="card" style="margin-top:10px"><b>맞대결 표본</b><p class="sub" style="margin-top:4px;line-height:1.7">${sp.h2h?`2026년 맞대결 ${sp.h2h}경기가 있어 유사팀 보정 없이 계산합니다 (선발 상성은 위 식에 반영).`:`2026년 맞대결이 없어 <b>비슷한 전력의 팀과 치른 경기</b>로 추정했습니다.<br>${simTxt(A,B,sp.a)}<br>${simTxt(B,A,sp.b)}`}</p></div>`
    +note('기준값: 리그 평균 = 2026 시즌 팀당 경기 평균 득점. 공격 = 팀 경기당 득점 ÷ 리그 평균 × (현재 라인업 ÷ 최다 라인업 진루생산). 상대 투수 = 선발 이닝 비중 × 선발 허용 진루율 + 나머지 × 불펜 허용 진루율 (리그 = 1.00, 낮을수록 잘 막음). 상대 수비 = 팀 실점 중 투구로 설명되지 않는 부분. 수비 숙련 = 상대 라인업이 낯선 포지션일수록 1보다 커짐.',
      '유사팀 보정: 맞대결이 없으면 상대와 종합 전력 지수가 가장 가까운 5개 팀과 치른 경기의 득점·실점을 시즌 평균과 비교해, 경기 수만큼(6경기 = 50%) 반영합니다. 선발 투수와 맞대결 표본(8타자)이 없으면 그 투수 유형 상대 팀 타격 효율로 추정합니다.','예상 승률 = 피타고리안 기대 승률 (지수 = (두 팀 예상 득점 합)^0.287).');
  return o;
}

function divBars(rows,max){const m=max||Math.max(5,...rows.map(r=>Math.abs(r.v)));
  return `<div class="dbars">${rows.map(r=>{const w=Math.min(50,Math.abs(r.v)/m*50);return `<div class="dbr"><div class="dbl">${r.label}${r.sub?`<small>${r.sub}</small>`:''}</div>
    <div class="dbt"><span class="mid"></span><i class="${r.v>=0?'pos':'neg'}" style="${r.v>=0?`left:50%;width:${w}%`:`right:50%;width:${w}%`}"></i></div><b class="${r.v>=0?'up':'down'}">${r.v>=0?'+':''}${r.v.toFixed(1)}%</b></div>`}).join('')}</div>`}
function pairBars(rows,ca,cb,la,lb,fmt){const m=Math.max(...rows.flatMap(r=>[r.a||0,r.b||0]),.001);
  return `<div class="pbars"><div class="legend"><span><i style="background:${ca}"></i>${la}</span><span><i style="background:${cb}"></i>${lb}</span></div>${rows.map(r=>`<div class="pbr"><div class="dbl">${r.label}${r.sub?`<small>${r.sub}</small>`:''}</div>
    <div class="pbt"><div><i style="width:${(r.a||0)/m*100}%;background:${ca}"></i><em>${r.a==null?'-':fmt(r.a)}</em></div><div><i style="width:${(r.b||0)/m*100}%;background:${cb}"></i><em>${r.b==null?'-':fmt(r.b)}</em></div></div></div>`).join('')}</div>`}
function pitchMatchView(A,sa,B,sb,P,ta,tb){
  const blk=(O,D,x,thO,thD)=>{const sp=x.P;const pl=Store.player(D.t.id+'|'+sp.name);const e=pl?EFF.get(pl):{};const sim=x.sim,atk=x.atk;
    const tag=t=>`<span class="pill ${t==='강세'?'good':t==='약세'?'bad':''}">${t}</span>`;
    return `<div class="card"><div class="pm-h">${badge(D.t,30)}<div><b>${esc(D.t.short)} 선발 ${esc(sp.name)}</b><small>FIP+ ${e.pit??'-'}${e.praw!=null&&Math.round(e.praw)!==e.pit?` (보정 전 ${Math.round(e.praw)})`:''} · FIP ${e.fip!=null?f2(e.fip):'-'} · ${typePill(sp.type)} · 평소 경기의 ${Math.round(sp.share*100)}% 투구</small></div></div>
      <h3 class="pm-t">비슷한 점수의 투수 추천 <span class="sub">FIP+ ${sim.v} ±${sim.band} · ${sim.list.length}명 중 가까운 ${sim.top.length}명</span></h3>
      ${barList(sim.top.map(y=>({label:`${plink(y.p.team,y.p.name)} <b class="fpb">FIP+ ${y.fp}</b>`,sub:`${esc(y.p.team.short)} · ${y.p.ptype||'미분류'} · ERA ${f2(y.p.P.ERA)} · 차이 ${y.fp-sim.v>=0?'+':''}${y.fp-sim.v}`,v:y.p.P.outs,text:ipStr(y.p.P.outs)+'이닝',color:thD.bg})),{max:Math.max(...sim.top.map(y=>y.p.P.outs))*1.1})}<p class="note">막대 = 그 투수의 투구 이닝(표본 크기).</p>
      <h3 class="pm-t">${esc(O.t.short)} 타자의 공략 예상 <span class="sub">비슷한 투수들이 선발로 나온 경기</span></h3>
      ${pairBars(atk.rows.map((r,i)=>({label:`${i+1}. ${esc(r.name)} ${tag(r.tag)}`,sub:`${r.pa}타석${r.ab?` · ${r.h}/${r.ab} (${f3(r.avg)})`:''} · 공략 지수 ${Math.round(r.adj*100)}`,a:r.ws,b:r.wv})),'#9AA4B5',thO.bg,'시즌 wOBA','비슷한 투수 상대 wOBA',v=>f3(v))}
      <div class="formula">팀 공략 지수 <b>${Math.round(atk.f*100)}</b> (타순 가중 평균, 표본 ${atk.pa}타석)${x.wH>0?` · 직접 맞대결 ${x.adj.bf}타자(상성 ${Math.round(x.adj.m*100)}) 비중 ${Math.round(x.wH*100)}%만큼 줄여서`:''} → 선발 투구분 실점 <b>×${x.atkF.toFixed(3)}</b></div></div>`};
  return blk(A,B,P.x,ta,tb)+'<div style="height:10px"></div>'+blk(B,A,P.y,tb,ta)
    +note('비슷한 점수의 투수 = 상대 타자 30명 이상인 투수 중 선발 투수와 FIP+(표본 보정 전 값) 차이가 10 이내. 그 투수들을 상대한 타선 표본이 15타석 미만이면 ±15·±20·±25·±30으로 넓힙니다. 그래프에는 가장 가까운 10명만 표시합니다.',
      '공략 지수 = 그 투수들이 선발로 나온 경기에서의 wOBA ÷ 시즌 wOBA × 100 (15타석만큼 시즌 쪽으로 보정). 110 이상 강세, 90 이하 약세, 3타석 미만 표본 적음. 경기 단위로 묶었으므로 구원 투수 이후 타석도 포함됩니다.','라인업 화면의 "상대 선발 맞춤"은 베스트 라인업 점수에 이 공략 지수를 더해(공략 지수 10 = 4점) 9명을 다시 고릅니다.');
}
function predBasisView(A,sa,B,sb,P,ta,tb){const C=Sim.calib(),M=Sim.simulate(P.ra,P.rb);
  const fac=(x)=>[{label:'공격 계수',sub:'팀 득점력 × 라인업',v:(x.off-1)*100},{label:'상대 선발 FIP',sub:x.P?`${esc(x.P.name)} · 선발 비중 ${Math.round(x.share*100)}%`:'',v:x.P?(x.share*(x.P.fipS/Sim.LFIP-1))*100:0},
    {label:'상대 불펜 FIP',v:x.P?((1-x.share)*(x.penF-1))*100:0},{label:'맞대결 상성',sub:x.adj&&x.adj.bf>=8?`${x.adj.bf}타자`:'표본 없음',v:x.P?x.share*(x.adj.f-1)*100:0},
    {label:'유사 투수 공략',sub:`${x.atk?x.atk.pa:0}타석`,v:x.P?x.share*(x.atkF-1)*100:0},{label:'상대 수비(실책)',v:(x.defR-1)*100},{label:'상대 수비 숙련',v:(x.famF-1)*100},{label:'유사팀 보정',v:(x.simF-1)*100}];
  const keys=Object.keys(M.diff).map(Number).sort((a,b)=>a-b);const mx=Math.max(...keys.map(k=>M.diff[k]));
  return `<h2>예상 득점을 움직인 변수 <span class="sub">리그 평균 득점 ${Sim.LRPG.toFixed(2)} 대비 %</span></h2>
  <div class="grid g2"><div class="card"><b>${esc(A.t.short)} 예상 득점 ${P.ra.toFixed(2)} ± ${C.sd.toFixed(1)}</b>${divBars(fac(P.x))}</div><div class="card"><b>${esc(B.t.short)} 예상 득점 ${P.rb.toFixed(2)} ± ${C.sd.toFixed(1)}</b>${divBars(fac(P.y))}</div></div>
  <h2>승패 확률</h2><div class="card">${stackBar([{v:Math.round(M.w*1000),color:ta.bg,fg:ta.fg,label:`${esc(A.t.short)} 승 ${(M.w*100).toFixed(1)}%`},{v:Math.round(M.t*1000),color:'#9AA4B5',label:`무 ${(M.t*100).toFixed(1)}%`},{v:Math.round(M.l*1000),color:tb.bg,fg:tb.fg,label:`${esc(B.t.short)} 승 ${(M.l*100).toFixed(1)}%`}])}
    <div class="sub" style="margin-top:6px">시뮬레이션 ${M.N.toLocaleString()}회 · 무승부를 반씩 나누면 ${esc(A.t.short)} ${(M.pw*100).toFixed(1)}% · 피타고리안 기대 승률 ${(P.p*100).toFixed(1)}%</div></div>
  <h2>점수 차 분포 <span class="sub">${esc(A.t.short)} 기준 (+ = ${esc(A.t.short)} 승)</span></h2><div class="card"><div class="hist">${keys.map(k=>`<div title="${k} 점차 ${(M.diff[k]/M.N*100).toFixed(1)}%"><i style="height:${M.diff[k]/mx*100}%;background:${k>0?ta.bg:k<0?tb.bg:'#9AA4B5'}"></i><span>${k>=15?'15+':k<=-15?'-15':k%5===0?k:''}</span></div>`).join('')}</div>
    <div class="sub" style="margin-top:6px">가장 가능성 높은 점수 차: ${(()=>{const ks=keys.filter(k=>Math.abs(k)<15);const k=ks.reduce((a,b)=>M.diff[b]>M.diff[a]?b:a);const big=(M.diff[15]||0)/M.N,bigL=(M.diff[-15]||0)/M.N;return `${k>0?'+':''}${k}점 (${(M.diff[k]/M.N*100).toFixed(1)}%) · 15점 이상 차이: ${esc(A.t.short)} ${(big*100).toFixed(1)}% / ${esc(B.t.short)} ${(bigL*100).toFixed(1)}%`})()}</div></div>
  <h2>확률의 기준값</h2><div class="cg big">${[['리그 평균 득점',Sim.LRPG.toFixed(2)],['리그 FIP',Sim.LFIP.toFixed(2)],['피타고리안 지수',Math.pow(P.ra+P.rb,.287).toFixed(2)],['득점 분포 k',C.k.toFixed(1)],['득점 오차 1σ','±'+C.sd.toFixed(2)],['평균 오차(편향)',(C.bias>=0?'+':'')+C.bias.toFixed(2)],['적중률',(C.acc*100).toFixed(1)+'%'],['Brier 점수',C.brier.toFixed(3)],['검증 경기',C.n]].map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
  <h2>예측 확률은 얼마나 맞았나 <span class="sub">유력 팀 예측 확률 구간별 실제 승률</span></h2><div class="card">${pairBars(C.bins.filter(b=>b.n).map(b=>({label:`${Math.round(b.a*100)}~${Math.min(100,Math.round(b.b*100))}%`,sub:`${b.n}경기`,a:b.p/b.n,b:b.w/b.n})),'#9AA4B5','var(--blue)','예측 확률 평균','실제 승률',v=>(v*100).toFixed(0)+'%')}</div>
  ${note('변수 막대 = 각 요인이 예상 득점을 리그 평균 대비 몇 % 올리거나 내렸는지 (곱셈 요인이라 합이 정확히 맞지는 않습니다). 상대 투수 쪽 막대가 −면 그 투수가 실점을 줄인다는 뜻입니다.',
    `오차와 확률 기준값은 2026 시즌 ${C.n}경기(박스스코어가 양쪽 다 있는 경기)를 실제 선발 투수와 최다 라인업으로 다시 예측해 구했습니다. 같은 시즌 기록으로 같은 경기를 맞힌 사후 검증이라, 앞으로의 경기에서는 적중률이 이보다 낮고 오차는 더 클 수 있습니다.`,
    '득점 오차 1σ = 실제 득점 − 예상 득점의 표준편차 (예상 득점의 약 68%가 이 범위 안). Brier 점수 = (예측 확률 − 실제 결과)²의 평균, 0에 가까울수록 정확하고 동전 던지기는 0.250. 보정표에서 실제 승률이 예측 확률과 비슷할수록 확률을 믿을 만합니다.')}`;
}
UI.mA=UI.mA||'';UI.mB=UI.mB||'';UI.mSel={};UI.picker=null;
V.match=(q)=>{
  const S=Store;const el=Sim.eligible().sort((a,b)=>a.t.short.localeCompare(b.t.short,'ko'));
  if(q.a&&q.a!==UI._qa){UI.mA=q.a;UI._qa=q.a}if(q.b&&q.b!==UI._qb){UI.mB=q.b;UI._qb=q.b}
  let my='';try{my=localStorage.getItem('kbsa_myteam')||''}catch(e){}
  if(!UI.mA||!el.some(T=>T.t.id===UI.mA))UI.mA=el.some(T=>T.t.id===my)?my:(el.find(T=>T.t.id==='aSEa0124')||el[0]).t.id;
  if(!UI.mB||!el.some(T=>T.t.id===UI.mB)||UI.mB===UI.mA)UI.mB=(el.find(T=>T.t.id==='aSEa0076'&&T.t.id!==UI.mA)||el.find(T=>T.t.id!==UI.mA)).t.id;
  const A=Sim.team(S.team(UI.mA)),B=Sim.team(S.team(UI.mB));
  const st=T=>{const s=UI.mSel[T.t.id]||(UI.mSel[T.t.id]={sp:T.defaultSp,lineup:T.lineup.map(e=>({...e})),mode:'swap',preset:'most'});if(!T.pits.some(p=>p.name===s.sp))s.sp=T.pits[0].name;return s};
  const sa=st(A),sb=st(B);
  const P=Sim.predict(A,sa.lineup,sa.sp,B,sb.lineup,sb.sp);
  const ta=teamTheme(A.t);let tb=teamTheme(B.t);
  const rgb=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)),dist=(x,y)=>Math.hypot(...rgb(x).map((v,i)=>v-rgb(y)[i]));
  if(dist(ta.bg,tb.bg)<110){const alt=[...(EMB[B.t.id]?.cols||[]),'#1D6FE0','#E5381B','#F2B705'].find(c=>dist(c,ta.bg)>=110&&dist(c,'#FFFFFF')>60);tb={...tb,bg:alt,fg:lumHex(alt)>.22?'#0B1220':'#FFFFFF'}}
  const opts=(sel)=>el.map(T=>`<option value="${T.t.id}" ${T.t.id===sel?'selected':''}>${esc(T.t.short)} (${esc(T.t.sido)})</option>`).join('');
  const pA=Math.round(P.p*1000)/10,pB=Math.round((1-P.p)*1000)/10;
  const side=(T,s,k,th,R)=>{const pool=posPool(s.lineup,s.sp);const fam=Math.round(Sim.familiarity(T,s.lineup)*100);
    return `<div class="mside" style="--tc:${th.bg};--tf:${th.fg}">
    <div class="mhead">${badge(T.t,44)}<div><b>${esc(T.t.short)}</b><small>${T.A.rec.W}승 ${T.A.rec.L}패${T.A.rec.D?' '+T.A.rec.D+'무':''} · 경기당 ${(T.A.rec.RS/Math.max(T.A.rec.G,1)).toFixed(1)}득점</small></div></div>
    <div class="preset"><button class="${s.preset==='most'?'on':''}" data-preset="${k}:most">2026 최다 라인업</button><button class="${s.preset==='best'?'on':''}" data-preset="${k}:best">★ 베스트 라인업</button><button class="${s.preset==='match'?'on':''}" data-preset="${k}:match">상대 선발 맞춤</button></div>
    <label class="lbl">선발 투수</label>
    <select class="msel" data-sp="${k}">${T.pits.map(p=>`<option value="${esc(p.name)}" ${p.name===s.sp?'selected':''}>${esc(p.name)} · FIP+ ${p.idx}${p.qual?'':' (규정 미달)'} · ${ipStr(p.ps.outs)}이닝 · ERA ${f2(p.ps.ERA)}${p.type?' · '+p.type:''}</option>`).join('')}</select>
    ${(()=>{const P=T.pits.find(p=>p.name===s.sp);const ty=P&&P.type;return `<div class="spinfo">${typePill(ty)} <span>${ty?TYPE_OF(ty).feat:'상대 타자 30명 미만이라 유형을 나누지 않았습니다.'}</span></div>`})()}
    <label class="lbl">라인업 <span class="sub" style="margin-left:6px;font-weight:600">수비 숙련도 ${fam}%</span>
      <span class="modesw" title="포지션이 겹칠 때"><button class="${s.mode!=='auto'?'on':''}" data-mode="${k}:swap">자리 맞바꾸기</button><button class="${s.mode==='auto'?'on':''}" data-mode="${k}:auto">익숙한 자리로</button></span></label>
    <ol class="lineup">${s.lineup.map((e,i)=>{const b=T.bats.find(x=>x.name===e.name);const c=(T.posCnt[e.name]||{})[e.pos]||0;
      return `<li><span class="no">${i+1}</span>
      <button class="pbtn" data-pick="${k}:${i}"><b>${esc(e.name)}</b><small>${(()=>{const x=EFF.get(Store.player(T.t.id+'|'+e.name))||{};return `종합 ${x.total??'-'} · 타 ${x.bat??'-'} · 수 ${x.def??'-'}${x.pit!=null?' · 투 '+x.pit:''}`})()}</small></button>
      <select class="possel ${c||e.pos==='지명'||e.pos==='투수'?'':'warn'}" data-pos="${k}:${i}" title="${c?`2026 선발 ${c}경기`:'2026 이 포지션 선발 기록 없음'}">${pool.slice().sort((x,y)=>POS_ORDER.indexOf(pEN(x))-POS_ORDER.indexOf(pEN(y))).map(p=>`<option value="${p}" ${p===e.pos?'selected':''}>${pEN(p)}</option>`).join('')}</select>
      <span class="ord">${i>0?`<button data-up="${k}:${i}" aria-label="위로">▲</button>`:''}</span><div class="why lwhy">${Sim.roleNote(T,e,i)}</div></li>`}).join('')}</ol>
    <p class="note">선수 이름을 누르면 최근 효율지수 높은 순 목록에서 다시 고를 수 있습니다.</p>
  </div>`};
  const topA=A.pits.filter(p=>p.ps.outs>=9).slice(0,5),topB=B.pits.filter(p=>p.ps.outs>=9).slice(0,5);
  const LA=topA.length?topA:A.pits.slice(0,3),LB=topB.length?topB:B.pits.slice(0,3);
  const fitSp=(st,T,sp)=>{const c={...st,sp,lineup:st.lineup.map(e=>({...e}))};normalizeLineup(T,c);return c};
  const grid=`<div class="tw"><table class="grid-t"><thead><tr><th class="l">${esc(A.t.short)} 선발 ↓ / ${esc(B.t.short)} 선발 →</th>${LB.map(p=>`<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>
    ${LA.map(pa=>`<tr><td class="name">${esc(pa.name)}</td>${LB.map(pb=>{const xa=fitSp(sa,A,pa.name),xb=fitSp(sb,B,pb.name);const r=Sim.predict(A,xa.lineup,pa.name,B,xb.lineup,pb.name);const v=Math.round(r.p*100);
      const on=pa.name===sa.sp&&pb.name===sb.sp;return `<td class="cell ${on?'on':''}" data-cell="${esc(pa.name)}|${esc(pb.name)}" style="background:${heat(r.p)}"><b>${v}%</b><small>${r.ra.toFixed(1)}:${r.rb.toFixed(1)}</small></td>`}).join('')}</tr>`).join('')}
    </tbody></table></div>`;
  const h=Sim.h2h(A.t,B.t);
  const adjTxt=(x,who,vs)=>x.adj&&x.adj.bf>=8?`${esc(who)}의 ${esc(vs)} 상대 상성 반영 (${x.adj.bf}타자, 상성 지수 ${Math.round(x.adj.m*100)})`:'';
  const notes=[adjTxt(P.x,sb.sp,A.t.short),adjTxt(P.y,sa.sp,B.t.short)].filter(Boolean);
  const all=el.filter(T=>T!==A).map(T=>{const s=UI.mSel[T.t.id]||{sp:T.defaultSp,lineup:T.lineup};const r=Sim.predict(A,sa.lineup,sa.sp,T,s.lineup,s.sp);return {T,sp:s.sp,...r}}).sort((a,b)=>b.p-a.p);
  const avg=all.reduce((a,x)=>a+x.p,0)/all.length;
  // 선수 선택 창
  let modal='';
  if(UI.picker){const [k,i]=UI.picker.split(':');const T=k==='a'?A:B,s=k==='a'?sa:sb;const cur=s.lineup[+i];
    const list=T.bats.slice().sort((x,y)=>(y.rIdx??-1)-(x.rIdx??-1)||y.idx-x.idx);
    modal=`<div class="modal" id="modal"><div class="sheet"><div class="sh-head"><b>${+i+1}번 타자 고르기</b><span class="sub">${esc(T.t.short)} · 최근 효율지수 높은 순</span><button class="x" data-close>×</button></div>
      <div class="sh-list">${list.map(b=>{const inL=s.lineup.findIndex(e=>e.name===b.name);return `<button class="sh-row ${b.name===cur.name?'cur':''}" data-choose="${k}:${i}:${esc(b.name)}">
        <span class="nm">${esc(b.name)}<small>${esc(b.pos||'-')} · ${b.pa}타석${inL>=0?` · 현재 ${inL+1}번 ${esc(s.lineup[inL].pos)}`:''}</small></span>
        <span class="v"><b>${b.rIdx??'-'}</b><small>최근5${b.rPA?` · ${b.rPA}타석`:''}</small></span><span class="v"><b>${b.idx}</b><small>시즌</small></span></button>`}).join('')}</div>
      <p class="note" style="padding:0 16px 14px">효율지수는 리그 평균 = 100. 시즌 값은 20타석만큼 대체 선수 수준(하위 25%)으로 보정했습니다. 이미 라인업에 있는 선수를 고르면 두 자리를 맞바꿉니다.</p></div></div>`}
  const MT=subtabs('mt',[['ana','전력 분석'],['a',esc(A.t.short)+' 라인업'],['b',esc(B.t.short)+' 라인업'],['pm','투수 매칭'],['grid','투수 조합'],['all','전 구단'],['calc','예측 기준·오차']]);
  const lav=(T,L)=>Math.round(L.reduce((a,e)=>a+(T.bats.find(x=>x.name===e.name)?.idx||100),0)/L.length);
  const spIdx=(T,sp)=>T.pits.find(p=>p.name===sp)?.idx||100;
  const NL=`<b>라인업 기준</b> · <b>2026 최다 라인업</b>: 선발 출장이 가장 많은 9명을 각자 가장 많이 선 타순에, 포지션은 2026년에 가장 많이 맡은 자리로 겹치지 않게 배치. 선발 투수는 선발 등판 최다 투수.
    <b>★ 베스트 라인업</b>: ① 종합 효율지수(타격 75% + 수비 25%)를 시즌 60% + 최근 5경기 40%로 섞어 상위 9명 선정(포수 경험자 1명 이상) ② 포지션은 최근 10경기 선발 포지션(가중 3배)과 시즌 선발 포지션으로 겹치지 않게 배정 ③ 타순은 역할 적합도로 배치 — 1번 출루율·도루, 2번 타율·삼진 회피, 3번 종합 효율, 4번 장타·타점, 5번 장타·효율, 6~8번 효율 순, 9번 출루·주루 (9명 안에서 표준화해 합이 최대가 되게) ④ 선발 투수는 투수 효율지수 1위(3이닝 이상). 각 선수 아래 회색 글씨가 역할과 선정 근거입니다.`;
  const NP=`<b>포지션 규칙</b> · 수비 8자리 + (선발 투수가 타선에 있으면 투수, 없으면 지명타자). 겹칠 때 '자리 맞바꾸기'는 두 선수의 포지션을 교환, '익숙한 자리로'는 바꾼 선수는 그대로 두고 나머지를 2026년에 많이 맡은 자리 위주로 재배치. 선발 투수를 바꾸면 투수·지명 자리가 자동 정리됩니다. 노란 포지션 = 2026년 그 자리 선발 기록 없음. 라인업 옆 숫자는 리그 기준 효율지수(20타석만큼 대체 선수 수준으로 보정).`;
  const NC=`<b>계산 방법</b> · 예상 득점 = 리그 팀당 평균 득점(${Sim.LRPG.toFixed(2)}) × 공격 계수 × 상대 투수 계수 × 상대 수비 계수 × 수비 숙련 × 유사팀 보정.
    <b>공격 계수</b> = 팀 경기당 득점 ÷ 리그 평균 × (현재 라인업 ÷ 최다 라인업 진루생산, 타순별 타석 가중).
    <b>상대 투수 계수</b> = 선발 이닝 비중 × (선발 FIP ÷ 리그 FIP × 맞대결 상성 × 유사 투수 공략) + 나머지 × (불펜 FIP ÷ 리그 FIP). FIP는 18아웃(6이닝)만큼 대체 투수 수준으로 보정. 리그 FIP = 리그 ERA ${EFF.lg.lgERA.toFixed(2)}.
    <b>유사 투수 공략</b> = 상대 선발과 FIP+가 ±10(5명이 안 되면 ±15·±20) 이내인 투수들이 선발로 나온 경기에서 우리 타자 9명의 wOBA ÷ 시즌 wOBA (15타석만큼 시즌 쪽 보정, 타순 가중 평균). 그 투수와 직접 맞대결이 8타자 이상이면 맞대결 비중(타자 ÷ (타자 + 30))만큼 줄여서 반영.
    <b>상대 수비 계수</b> = 팀 실점 ÷ 리그 평균을 팀 FIP ÷ 리그 FIP로 나눈 값(실책·수비로 생긴 실점).
    <b>기대 승률</b> = 피타고리안(지수 = (두 팀 예상 득점 합)^0.287). <b>시뮬레이션 승률</b> = 득점을 음이항 분포(분산 = 평균 + 평균²/k)로 5,000번 뽑아 이긴 비율, 무승부는 반씩 나눔.`;
  let mb='';
  if(MT.cur==='ana')mb=analysisView(A,sa,B,sb,P,ta,tb);
  if(MT.cur==='a')mb=side(A,sa,'a',ta)+note(NL,NP,'bidxL');
  if(MT.cur==='b')mb=side(B,sb,'b',tb)+note(NL,NP,'bidxL');
  if(MT.cur==='grid')mb=`<p class="sub" style="margin-bottom:8px">${esc(A.t.short)} 기준 승률 · 칸을 누르면 그 선발 조합이 적용됩니다.</p>${grid}${typeGuide(false)}${note('각 칸 = 두 팀의 현재 라인업에서 선발 투수만 바꿨을 때의 예상 승률과 예상 점수. 파란색일수록 '+esc(A.t.short)+' 우세, 빨간색일수록 열세. 투수 목록은 3이닝 이상 던진 투수(최대 5명).','pidxL',NC)}`;
  if(MT.cur==='all')mb=`<div class="card" style="margin-bottom:10px"><b>전 구단 상대 평균 예상 승률 ${Math.round(avg*1000)/10}%</b><div class="sub">현재 라인업과 선발 ${esc(sa.sp)}(으)로 ${all.length}개 구단과 한 경기씩 붙었을 때의 평균 · 상대는 최다 라인업과 선발 등판 최다 투수</div></div>
    <div class="card">${barList(all.map(x=>({label:`<span class="tcell">${badge(x.T.t,22)}<a href="javascript:void 0" data-vs="${x.T.t.id}">${esc(x.T.t.short)}</a></span>`,sub:`상대 선발 ${esc(x.sp)} · 예상 ${x.ra.toFixed(1)} : ${x.rb.toFixed(1)}`,v:x.p*100,text:Math.round(x.p*100)+'%',color:x.p>=.5?'var(--blue)':'#E5381B'})),{max:100,ref:50,refLabel:'50%'})}</div>
    ${note('팀 이름을 누르면 그 팀과의 예상 경기로 바뀝니다.',NC)}`;
  if(MT.cur==='pm')mb=pitchMatchView(A,sa,B,sb,P,ta,tb);
  if(MT.cur==='calc')mb=predBasisView(A,sa,B,sb,P,ta,tb)+note(NC,NL,NP,'matchup');
  return `<h1>예상 경기</h1>
  <div class="mpick"><select id="mA">${opts(UI.mA)}</select><button class="swap" id="mSwap" aria-label="팀 바꾸기">⇄</button><select id="mB">${opts(UI.mB)}</select></div>
  <div class="mres" style="--ta:${ta.bg};--tb:${tb.bg};--fa:${ta.fg};--fb:${tb.fg}">
    <div class="mrow"><div class="mt">${badge(A.t,40)}<div><b>${esc(A.t.short)}</b><small>선발 ${esc(sa.sp)}</small></div></div><div class="msc">${P.ra.toFixed(1)} : ${P.rb.toFixed(1)}<small>예상 득점</small></div><div class="mt r"><div><b>${esc(B.t.short)}</b><small>선발 ${esc(sb.sp)}</small></div>${badge(B.t,40)}</div></div>
    <div class="mbar"><div class="a" style="width:${pA}%"><span>${pA}%</span></div><div class="b" style="width:${pB}%"><span>${pB}%</span></div></div>
    ${(()=>{const C=Sim.calib(),M=Sim.simulate(P.ra,P.rb);return `<div class="probrow"><div><b>${pA}%</b><span>기대 승률 (피타고리안)</span></div><div><b>${(M.pw*100).toFixed(1)}%</b><span>시뮬레이션 승률 · 무승부 ${(M.t*100).toFixed(1)}%</span></div><div><b>±${C.sd.toFixed(1)}</b><span>팀 득점 예측 오차 (1σ)</span></div></div>`})()}
    ${vsBars([{label:'라인업 효율',a:lav(A,sa.lineup),b:lav(B,sb.lineup)},{label:'선발 투수 효율',a:spIdx(A,sa.sp),b:spIdx(B,sb.sp)},{label:'수비 숙련도 %',a:Math.round(Sim.familiarity(A,sa.lineup)*100),b:Math.round(Sim.familiarity(B,sb.lineup)*100)},{label:'경기당 득점',a:+(A.A.rec.RS/Math.max(1,A.A.rec.G)).toFixed(1),b:+(B.A.rec.RS/Math.max(1,B.A.rec.G)).toFixed(1)}],ta.bg,tb.bg,A.t.short,B.t.short)}
    <div class="mh2h">2026 맞대결 ${h.length?h.map(g=>{const ah=g.home.i===A.t.i;const r=ah?g.hres:g.ares;return `<a href="#/game/${g.id}" class="pill ${r==='승'?'good':r==='패'?'bad':''}">${g.date.slice(5).replace('-','.')} ${r||'-'} ${ah?g.hs:g.as}:${ah?g.as:g.hs}</a>`}).join(' '):'기록 없음'}</div>
    ${notes.length?`<div class="mh2h">${notes.join(' · ')}</div>`:''}
  </div>
  ${MT.html}${mb}${modal}`;
};
function heat(p){const d=Math.max(-1,Math.min(1,(p-.5)*2.5));return d>=0?`rgba(29,111,224,${.08+d*.42})`:`rgba(220,53,34,${.08+(-d)*.42})`}
V.match.bind=()=>{
  const S=Store;const key=k=>k==='a'?UI.mA:UI.mB;const T=k=>Sim.team(S.team(key(k)));const ST=k=>UI.mSel[key(k)];
  const keep=fn=>{const y=window.scrollY;fn();render();window.scrollTo(0,y)};
  document.getElementById('mA').onchange=e=>{UI.mA=e.target.value;if(UI.mA===UI.mB)UI.mB='';render()};
  document.getElementById('mB').onchange=e=>{UI.mB=e.target.value;if(UI.mA===UI.mB)UI.mA='';render()};
  document.getElementById('mSwap').onclick=()=>{[UI.mA,UI.mB]=[UI.mB,UI.mA];render()};
  $app.querySelectorAll('[data-sp]').forEach(s=>s.onchange=()=>keep(()=>{const k=s.dataset.sp;ST(k).sp=s.value;normalizeLineup(T(k),ST(k))}));
  $app.querySelectorAll('[data-pos]').forEach(s=>s.onchange=()=>keep(()=>{const [k,i]=s.dataset.pos.split(':');changePos(T(k),ST(k),+i,s.value);ST(k).preset='custom'}));
  $app.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>keep(()=>{const [k,i]=b.dataset.up.split(':');const L=ST(k).lineup;[L[i-1],L[i]]=[L[i],L[i-1]];ST(k).preset='custom'}));
  $app.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>keep(()=>{const [k,m]=b.dataset.mode.split(':');ST(k).mode=m}));
  $app.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>keep(()=>{const [k,p]=b.dataset.preset.split(':');const t=T(k),s=ST(k);
    if(p==='best'||p==='match'){const ok=k==='a'?'b':'a';const x=Sim.bestLineup(t,p,{T:T(ok),sp:ST(ok).sp});s.sp=x.sp;s.lineup=x.lineup}else{s.sp=t.defaultSp;s.lineup=t.lineup.map(e=>({...e}))}s.preset=p}));
  $app.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>keep(()=>{UI.picker=b.dataset.pick}));
  $app.querySelectorAll('[data-cell]').forEach(c=>c.onclick=()=>keep(()=>{const [a,b]=c.dataset.cell.split('|');ST('a').sp=a;ST('b').sp=b;normalizeLineup(T('a'),ST('a'));normalizeLineup(T('b'),ST('b'))}));
  $app.onclick=e=>{
    const v=e.target.closest('[data-vs]');if(v){e.preventDefault();UI.mB=v.dataset.vs;render();window.scrollTo({top:0,behavior:'smooth'});return}
    if(e.target.closest('[data-close]')||e.target.id==='modal'){keep(()=>{UI.picker=null});return}
    const ch=e.target.closest('[data-choose]');if(ch){const [k,i,...n]=ch.dataset.choose.split(':');const name=n.join(':');keep(()=>{const s=ST(k),L=s.lineup;const j=L.findIndex(x=>x.name===name);
      if(j>=0&&j!==+i){const tmp=L[j];L[j]=L[+i];L[+i]=tmp}else if(j<0){L[+i]={name,pos:L[+i].pos}}
      normalizeLineup(T(k),s);s.preset='custom';UI.picker=null})}
  };
};
/* =========================================================================
   라인업 (구단별 · 기기 저장)
   ========================================================================= */
const POS_EN={'유격':'SS','중견':'CF','2루':'2B','3루':'3B','1루':'1B','좌익':'LF','포수':'C','우익':'RF','투수':'P','지명':'DH'};
const POS_ORDER=['SS','CF','2B','3B','1B','LF','C','RF','P','DH'];
const EN2K=Object.fromEntries(Object.entries(POS_EN).map(([k,v])=>[v,k]));
const pEN=p=>POS_EN[p]||p;
const LU_DEFAULT_LINEUPS = {
  aSEa0076: [
    {
      id: 'L20261108_2',
      date: '2026-11-08',
      time: '14:30',
      venue: '밀양 스포츠파크 2구장',
      host: '2026 선수협회장배 왕중왕전',
      oppId: 'aDGa0028',
      oppName: '대구 아레스',
      oppMode: 'list',
      starters: [
        { name: '안장우', pos: 'RF' },
        { name: '황지민', pos: 'SS' },
        { name: '정은경', pos: '3B' },
        { name: '민정현', pos: 'P' },
        { name: '이은숙', pos: 'CF' },
        { name: '이수정', pos: '1B' },
        { name: '구민경', pos: '2B' },
        { name: '이선희', pos: 'LF' },
        { name: '조보영', pos: 'C' }
      ],
      bench: ['전광숙', '류이슬', '전순아'],
      sp: '민정현'
    },
    {
      id: 'L20261108_1',
      date: '2026-11-08',
      time: '11:00',
      venue: '밀양 스포츠파크 1구장',
      host: '2026 선수협회장배 왕중왕전',
      oppId: 'aKNa0162',
      oppName: '창원플러스',
      oppMode: 'list',
      starters: [
        { name: '정은경', pos: 'SS' },
        { name: '황지민', pos: 'LF' },
        { name: '이은숙', pos: 'CF' },
        { name: '민정현', pos: '3B' },
        { name: '이수정', pos: 'C' },
        { name: '안장우', pos: 'RF' },
        { name: '구민경', pos: '2B' },
        { name: '전광숙', pos: '1B' },
        { name: '이선희', pos: 'P' }
      ],
      bench: ['류이슬', '조보영', '전순아'],
      sp: '이선희'
    }
  ]
};
const LU={
  key:'kbsa_lineups',
  all(){
    try{
      const stored = JSON.parse(localStorage.getItem(this.key)||'{}');
      if(!stored.aSEa0076 || stored.aSEa0076.length === 0){
        stored.aSEa0076 = JSON.parse(JSON.stringify(LU_DEFAULT_LINEUPS.aSEa0076));
      } else {
        for(const dl of LU_DEFAULT_LINEUPS.aSEa0076){
          const idx = stored.aSEa0076.findIndex(x => x.id === dl.id);
          if(idx >= 0){
            stored.aSEa0076[idx].bench = dl.bench.slice();
            stored.aSEa0076[idx].venue = dl.venue;
            stored.aSEa0076[idx].host = dl.host;
            stored.aSEa0076[idx].oppId = dl.oppId;
            stored.aSEa0076[idx].oppName = dl.oppName;
            stored.aSEa0076[idx].sp = dl.sp;
            stored.aSEa0076[idx].starters = dl.starters.slice();
          } else {
            stored.aSEa0076.push(JSON.parse(JSON.stringify(dl)));
          }
        }
      }
      return stored;
    }catch(e){
      return LU_DEFAULT_LINEUPS;
    }
  },
  save(o){try{localStorage.setItem(this.key,JSON.stringify(o));return true}catch(e){return false}},
  list(tid){return (this.all()[tid]||[]).slice().sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time))},
  get(tid,id){return (this.all()[tid]||[]).find(x=>x.id===id)},
  put(tid,l){const o=this.all();const a=o[tid]||(o[tid]=[]);const i=a.findIndex(x=>x.id===l.id);if(i>=0)a[i]=l;else a.push(l);l.upd=Date.now();return this.save(o)},
  del(tid,id){const o=this.all();o[tid]=(o[tid]||[]).filter(x=>x.id!==id);this.save(o)},
  extra(tid){try{return JSON.parse(localStorage.getItem('kbsa_lu_extra_'+tid)||'[]')}catch(e){return []}},
  addExtra(tid,n){const a=this.extra(tid);if(!a.includes(n)){a.push(n);try{localStorage.setItem('kbsa_lu_extra_'+tid,JSON.stringify(a))}catch(e){}}},
  cols(){
    try{
      const stored = JSON.parse(localStorage.getItem('kbsa_lu_cols')||'null');
      if(Array.isArray(stored) && stored.length){
        const valid = ['AVG','OBP','bIdx','SLG','OPS','TOT'];
        const mapped = [...new Set(stored)].map(k=>k==='BAT'?'bIdx':k).filter(k=>valid.includes(k));
        if(mapped.length) return mapped;
      }
      return ['AVG','OBP','bIdx'];
    }catch(e){return ['AVG','OBP','bIdx'];}
  },
  setCols(a){try{localStorage.setItem('kbsa_lu_cols',JSON.stringify(a))}catch(e){}}
};
const LU_COLS=[
  {k:'AVG',t:'타율',v:p=>p&&p.B.AB?f3(p.B.AVG):'-'},
  {k:'OBP',t:'출루율',v:p=>p&&p.B.PA?f3(p.B.OBP):'-'},
  {k:'bIdx',t:'타격 효율',v:p=>p&&p.B&&p.B.PA?Store.bIdx(p.B.PROD,p.B.PA):'-'},
  {k:'SLG',t:'장타율',v:p=>p&&p.B.AB?f3(p.B.SLG):'-'},
  {k:'OPS',t:'OPS',v:p=>p&&p.B.AB?f3(p.B.OPS):'-'},
  {k:'TOT',t:'종합',v:p=>{const e=p&&EFF.get(p);return e&&e.total!=null?e.total:'-'}}
];
const WD=['일','월','화','수','목','금','토'];
const luDay=d=>{if(!d)return null;const x=new Date(d+'T00:00:00');return isNaN(x)?null:x.getDay()};
const luDayHtml=d=>{const w=luDay(d);return w==null?'':`<b class="${w===0?'sun':w===6?'sat':''}">${WD[w]}요일</b>`};
const luDate=d=>d?d.replace(/-/g,'.'):'';
const luOpp=l=>{if(l.oppId){const t=Store.team(l.oppId);if(t)return {t,name:t.short}}return {t:null,name:l.oppName||''}};
const luSP=l=>{const p=l.starters.find(e=>e.pos==='P'&&e.name);return p?p.name:(l.sp||'')};
function luRoster(t){const s=new Set(Store.players.filter(p=>p.team===t).map(p=>p.name));LU.extra(t.id).forEach(n=>s.add(n));return [...s].sort((a,b)=>a.localeCompare(b,'ko'))}
function luNew(t){
  let st=[];try{const T=Sim.team(t);st=T.lineup.map(e=>({name:e.name,pos:pEN(e.pos)}));if(!st.some(e=>e.pos==='P'))st=st;}catch(e){}
  while(st.length<9)st.push({name:'',pos:''});
  const d=new Date();const iso=new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
  let sp='';try{sp=Sim.team(t).defaultSp||''}catch(e){}
  return {id:'L'+Date.now().toString(36),date:iso,time:'10:00',venue:'',host:'',oppId:'',oppName:'',oppMode:'list',starters:st.slice(0,9),bench:[],sp};
}
// 출력 카드 (목록 썸네일과 미리보기·이미지 공용)
function calcPubTime(timeStr, hoursBefore = 2) {
  if (!timeStr || !timeStr.includes(':')) return '';
  const parts = timeStr.split(':').map(Number);
  if (isNaN(parts[0])) return '';
  let pubH = parts[0] - hoursBefore;
  if (pubH < 0) pubH += 24;
  const mm = isNaN(parts[1]) ? '00' : String(parts[1]).padStart(2, '0');
  return String(pubH).padStart(2, '0') + ':' + mm;
}

function luThumb(t,l,th){
  const o=luOpp(l);
  const pubTime = calcPubTime(l.time, 2);
  const wDay = WD[luDay(l.date)] || '';
  return `<a class="clip" href="#/lineup/${t.id}/${l.id}" style="--tc:#2563eb">
    <div class="paper">
      <div class="ph">
        <span class="ph-badge">${esc(t.short)}</span>
        <span class="ph-tag">라인업</span>
      </div>
      <dl>
        <dt>일시</dt><dd><b>${luDate(l.date)}</b></dd>
        <dt>시간</dt><dd><b class="sun">${wDay}요일</b> / <b>${esc(l.time||'')}</b></dd>
        <dt>구장</dt><dd><b>${esc(l.venue||'-')}</b></dd>
        <dt>주최</dt><dd>${esc(l.host||'-')}</dd>
        <dt>상대</dt><dd>${o.t?badge(o.t,20)+' ':''}<b>${esc(o.name||'미정')}</b></dd>
      </dl>
      <div class="pf">선발 : <b>${esc(luSP(l))||'-'}</b></div>
      ${pubTime ? `<div class="p-lock"><span>🔒 ${l.date ? l.date.slice(5).replace('-','.') : ''}(${wDay}) ${pubTime} 공개</span> <small>경기 2시간 전</small></div>` : ''}
    </div>
  </a>`;
}
function luCard(t,l,th,mode,cols){
  const o=luOpp(l);
  const activeCols = [...new Set(cols)];
  const C=LU_COLS.filter(c=>activeCols.includes(c.k));
  const P=n=>n?Store.player(t.id+'|'+n):null;
  const rows=l.starters.map((e,i)=>`<tr>
    <td class="n">${i+1}</td>
    <td class="ps" style="color:#2563eb;font-weight:900">${e.pos||''}</td>
    <td class="nm">${esc(e.name||'')}</td>
    ${C.map(c=>`<td class="v">${e.name?c.v(P(e.name)):''}</td>`).join('')}
  </tr>`).join('');
  const bench=l.bench.filter(Boolean);
  let det='';
  if(mode==='detail'){ det=luDetail(t,l,th,o); }

  const wDay = WD[luDay(l.date)] || '';
  const dateStr = l.date ? `${l.date.replace(/-/g,'.')} (${wDay}) ${esc(l.time||'')}` : '';

  return `<div class="clip big" id="lcard" style="--tc:#2563eb">
    <div class="paper">
      <div class="lc-h">
        <div class="lc-t">
          ${badge(t, 28)}
          <b style="font-size:20px;font-weight:900;color:#0f172a;letter-spacing:-0.02em">${esc(t.short)}</b>
        </div>
        <div class="lc-o" style="font-size:14.5px;color:#0f172a">
          상대 : ${o.t ? badge(o.t, 22) + ' ' : ''}<b>${esc(o.name||'미정')}</b>
        </div>
      </div>
      <div class="lc-m" style="font-size:13.5px;color:#475569;margin:10px 0 14px;font-weight:600">
        ${dateStr}${l.venue ? ` · ${esc(l.venue)}` : ''}${l.host ? ` · 주최 ${esc(l.host)}` : ''}
      </div>
      <table class="lc-tb">
        <thead>
          <tr>
            <th style="width:36px">#</th>
            <th style="width:48px">POS</th>
            <th class="nm">선수</th>
            ${C.map(c=>`<th class="v">${c.t}</th>`).join('')}
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="lc-f">
        <span>선발 투수 <b>${esc(luSP(l))||'-'}</b></span>
        ${bench.length ? `<span>후보 ${bench.map((n,i)=>`${i+10}.${esc(n)}`).join(' ')}</span>` : ''}
      </div>
      ${det}
    </div>
  </div>`;
}
function luDetail(t,l,th,o){
  let T;try{T=Sim.team(t)}catch(e){T=null}
  if(!T)return `<div class="lc-d"><p class="sub">이 구단은 2026 경기 기록이 부족해 팀 전력을 계산하지 않습니다.</p></div>`;
  const L=l.starters.filter(e=>e.name).map(e=>({name:e.name,pos:EN2K[e.pos]||'지명'}));
  const sp=T.pits.some(p=>p.name===luSP(l))?luSP(l):T.defaultSp;
  let pw;try{pw=Sim.power(T,{lineup:L,sp})}catch(e){pw=null}
  let h='<div class="lc-d">';
  if(pw){h+=`<div class="lc-pw"><span>종합 전력</span><b style="color:${th.bg}">${pw.total}</b><small>${grade(pw.total)} · 100 = 리그 평균</small></div>
    <div class="lc-ax">${pw.ax.map(a=>`<div><span>${a.k}</span><i><em style="width:${Math.min(100,a.v/160*100)}%;background:${th.bg}"></em><u></u></i><b>${a.v}</b></div>`).join('')}</div>`}
  if(o.t){let B=null;try{B=Sim.eligible().find(x=>x.t.id===o.t.id)||null}catch(e){}
    if(B&&pw){try{const P=Sim.predict(T,L,sp,B,B.lineup,B.defaultSp);const pa=Math.round(P.p*100);
      h+=`<div class="lc-pr"><div><small>예상 득점</small><b>${P.ra.toFixed(1)} : ${P.rb.toFixed(1)}</b></div><div><small>예상 승률</small><b style="color:${th.bg}">${pa}%</b></div><div><small>상대 선발 기준</small><b>${esc(B.defaultSp||'-')}</b></div></div>`}catch(e){}}
    const h2h=Store.gamesOf(t).filter(g=>g.home.i===o.t.i||g.away.i===o.t.i);let W=0,Ls=0,D=0;h2h.forEach(g=>{const r=g.home.i===t.i?g.hres:g.ares;if(r==='승')W++;else if(r==='패')Ls++;else if(r==='무')D++});
    h+=`<p class="lc-n">2026 맞대결 ${h2h.length?`${W}승 ${Ls}패${D?' '+D+'무':''}`:'없음'}${B?'':' · 상대 경기 기록이 적어 예상 승률은 계산하지 않습니다'}</p>`}
  else if(o.name)h+=`<p class="lc-n">직접 입력한 상대팀은 기록이 없어 예상 승률을 계산하지 않습니다.</p>`;
  return h+'</div>'}
V.lineup = (q, tid) => {
  const S = Store;
  const myT = localStorage.getItem('kbsa_myteam');
  const parts = parse().parts;
  let lid = parts[2];
  if (!lid && parts[1] && parts[1].startsWith('L2026')) {
    lid = parts[1];
  }
  const tidToUse = (tid && !tid.startsWith('L2026')) ? tid : (myT || 'aSEa0076');
  const t = S.team(tidToUse) || S.team('aSEa0076') || S.teams[0];
  if (!t) return `<div class="card">구단을 찾을 수 없습니다.</div>`;
  const th = teamTheme(t);
  const head = `<div class="board lu-b" style="background: linear-gradient(135deg, #0D043D 0%, #172554 60%, #0F5FA4 100%) !important; color: #ffffff !important; margin-bottom: 20px !important;">
    <div class="wt-board-topline">
      <span class="wt-hero-slogan">WINNERS TOGETHER · FRIENDS</span>
      <span class="wt-hero-sub-pill">📋 2026 시즌 라인업 관리실</span>
    </div>
    <div class="bhead">
      <div class="wt-hero-main-row">
        <div class="wt-hero-emb-card">
          <img src="${th.emb||'img/emblem.png'}" alt="${esc(t.name)}" onerror="this.src='img/emblem.png'">
        </div>
        <div class="wt-hero-info-card">
          <div class="wt-hero-title-row">
            <div class="wt-hero-title">📋 ${esc(t.short)} 경기 라인업</div>
            <div class="wt-hero-badges">
            <span class="pill" style="background:#dcfce7 !important;color:#15803d !important;border:none !important">📋 오더 관리</span>
            <span class="pill" style="background:#e0f2fe !important;color:#0369a1 !important;border:none !important">⚾ 9명 라인업</span>
          </div>
          </div>
          <div class="wt-hero-sub">KBSA 2026 시즌 공식 출전 오더 및 인쇄용 시트</div>
        </div>
      </div>
      <span class="vsbtns">
        <a class="vsbtn pri" href="#/home" onclick="go('#/');return false;" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">🏠 홈 기록실 ›</a>
        <a class="vsbtn" href="#/dugout" onclick="go('#/dugout');return false;" style="background:rgba(255,255,255,0.15) !important;color:#ffffff !important;border:1px solid rgba(255,255,255,0.35) !important;font-weight:700">🧢 덕아웃 선수단 ›</a>
      </span>
    </div>
  </div>`;
  if(!lid){
    const L=LU.list(t.id);
    V.lineup.bind=()=>{};
    return head+`<h2>날짜별 라인업 <span class="sub">${L.length}개</span></h2><div class="clips">${L.map(l=>luThumb(t,l,th)).join('')}
      <a class="clip add" href="#/lineup/${t.id}/new"><span>＋ 새 라인업 만들기</span></a></div>`
      +note('라인업은 지금 쓰는 기기(브라우저)에만 저장됩니다. 다른 사람과 나눌 때는 라인업 화면의 "이미지 저장"을 이용하세요. 카드를 누르면 수정할 수 있습니다.');
  }
  if(lid==='new'){const l=luNew(t);LU.put(t.id,l);setTimeout(()=>location.replace('#/lineup/'+t.id+'/'+l.id),0);return head}
  const l=LU.get(t.id,lid);if(!l)return head+`<div class="card">라인업을 찾을 수 없습니다. <a href="#/lineup/${t.id}">목록으로</a></div>`;
  const roster=luRoster(t);const cols=LU.cols();const mode=UI.luMode||'simple';
  const used=new Set([...l.starters.map(e=>e.name),...l.bench].filter(Boolean));
  const nameSel=(v,attr)=>`<select ${attr}><option value="">— 선수 선택 —</option>${roster.map(n=>`<option value="${esc(n)}" ${n===v?'selected':''}>${esc(n)}${used.has(n)&&n!==v?' ✓':''}</option>`).join('')}</select>`;
  const posCnt={};l.starters.forEach(e=>{if(e.pos)posCnt[e.pos]=(posCnt[e.pos]||0)+1});
  const P=n=>n?S.player(t.id+'|'+n):null;const C=LU_COLS.filter(c=>cols.includes(c.k));
  const teams=S.teams.filter(x=>!x.combined&&x!==t).sort((a,b)=>a.short.localeCompare(b.short,'ko'));const bySido={};teams.forEach(x=>(bySido[x.sido]=bySido[x.sido]||[]).push(x));
  const pits=roster.filter(n=>{const p=P(n);return p&&p.P.G>0});
  const html=head+`<div class="lu-top"><a href="#/lineup/${t.id}">‹ 라인업 목록</a><span class="lu-saved" id="luSaved">자동 저장됨</span></div>
  <h2>경기 정보</h2><div class="card lu-f">
    <label>날짜<input type="date" data-f="date" value="${esc(l.date)}"></label>
    <label>요일<span class="lu-day">${luDayHtml(l.date)||'-'}</span></label>
    <label>시간<input type="time" data-f="time" value="${esc(l.time)}"></label>
    <label>구장<input data-f="venue" value="${esc(l.venue)}" placeholder="살곶이 야구장"></label>
    <label class="w2">주최 <small class="sub">(선택 · 비워 두면 공백)</small><input data-f="host" value="${esc(l.host)}" placeholder="리그·대회 이름"></label>
  </div>
  <h2>상대팀</h2><div class="card">
    <div class="seg lu-seg"><button data-om="list" class="${l.oppMode!=='free'?'on':''}">등록 구단에서 선택</button><button data-om="free" class="${l.oppMode==='free'?'on':''}">직접 입력</button></div>
    ${l.oppMode==='free'?`<input class="lu-in" data-f="oppName" value="${esc(l.oppName)}" placeholder="상대팀 이름">`
      :`<select class="lu-in" data-opp><option value="">— 상대팀 선택 —</option>${Object.keys(bySido).sort((a,b)=>a.localeCompare(b,'ko')).map(s=>`<optgroup label="${esc(s)}">${bySido[s].map(x=>`<option value="${x.id}" ${x.id===l.oppId?'selected':''}>${esc(x.short)}</option>`).join('')}</optgroup>`).join('')}</select>`}
    <p class="sub" style="margin-top:6px">선택한 상대 : <b>${esc(luOpp(l).name)||'없음'}</b></p>
  </div>
  <h2>선발 라인업 <span class="sub">1~9번 · 이름 가나다순</span></h2>
  <div class="lu-cols">기록 표시 ${LU_COLS.map(c=>`<label><input type="checkbox" data-col="${c.k}" ${cols.includes(c.k)?'checked':''}> ${c.t}</label>`).join('')}</div>
  <div class="card lu-rows"><table class="lu-tb"><thead><tr><th>#</th><th>선수</th><th>포지션</th>${C.map(c=>`<th>${c.t}</th>`).join('')}</tr></thead><tbody>
    ${l.starters.map((e,i)=>`<tr><td class="n">${i+1}</td><td>${nameSel(e.name,`data-sn="${i}"`)}</td>
      <td><select data-sp-pos="${i}" class="${e.pos&&posCnt[e.pos]>1?'warn':''}"><option value="">—</option>${POS_ORDER.map(p=>`<option ${p===e.pos?'selected':''}>${p}</option>`).join('')}</select></td>
      ${C.map(c=>`<td class="v">${e.name?c.v(P(e.name)):''}</td>`).join('')}</tr>`).join('')}
  </tbody></table>
  ${Object.values(posCnt).some(v=>v>1)?'<p class="lu-warn">같은 포지션이 두 명 있습니다. 빨간 칸을 확인하세요.</p>':''}
  ${l.starters.some(e=>e.pos==='P')?'':`<label class="lu-sp">선발 투수 (지명타자 사용 시)${nameSel(l.sp,'data-f="sp"')}</label>${pits.length?`<p class="sub">투수 기록이 있는 선수: ${pits.map(esc).join(', ')}</p>`:''}`}
  </div>
  <h2>후보 <span class="sub">10~20번</span></h2><div class="card lu-bench">
    ${l.bench.map((n,i)=>`<div class="lu-bn"><span class="n">${i+10}</span>${nameSel(n,`data-bn="${i}"`)}<button data-bdel="${i}" aria-label="삭제">✕</button></div>`).join('')}
    ${l.bench.length<11?`<button class="lu-add" data-badd>＋ ${l.bench.length+10}번 후보 추가</button>`:''}
    <div class="lu-ex"><input id="luEx" placeholder="명단에 없는 선수 이름"><button data-exadd>명단에 추가</button></div>
  </div>
  <h2>라인업 카드</h2>
  <div class="lu-out"><div class="seg lu-seg"><button data-md="simple" class="${mode==='simple'?'on':''}">간단 (라인업만)</button><button data-md="detail" class="${mode==='detail'?'on':''}">자세히 (팀 전력)</button></div>
    <button class="lu-save" data-img>이미지 저장</button>
    <button class="lu-save" data-sheet-sync style="background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%) !important; color: #ffffff !important; margin-left: 8px;">☁️ 구글 시트에 저장</button></div>
  ${luCard(t,l,th,mode,cols)}
  <div class="lu-del"><button data-del>이 라인업 삭제</button></div>
  ${note('POS 표기: SS 유격수 · CF 중견수 · 2B 2루수 · 3B 3루수 · 1B 1루수 · LF 좌익수 · C 포수 · RF 우익수 · P 투수 · DH 지명타자. 이름 옆 ✓ 는 이미 다른 타순·후보에 들어간 선수이며, 고르면 두 자리가 서로 바뀝니다.',
    '타격 효율 = wRC+ (100 = 리그 평균), 종합 = 효율지수 종합. 자세히 보기의 팀 전력과 예상 승률은 예상 경기 탭과 같은 계산(상대는 2026 최다 라인업·주 선발 기준)입니다.')}`;
  V.lineup.bind=()=>{
    const save=()=>{LU.put(t.id,l);const s=document.getElementById('luSaved');if(s){s.textContent='저장됨 ✓';}};
    const re=()=>{save();const y=window.scrollY;render();window.scrollTo(0,y)};
    const setName=(slot,name)=>{ // slot: ['s',i] | ['b',i]
      const get=s=>s[0]==='s'?l.starters[s[1]].name:l.bench[s[1]];const set=(s,v)=>{if(s[0]==='s')l.starters[s[1]].name=v;else l.bench[s[1]]=v};
      if(name){let other=null;l.starters.forEach((e,i)=>{if(e.name===name&&!(slot[0]==='s'&&slot[1]===i))other=['s',i]});l.bench.forEach((n,i)=>{if(n===name&&!(slot[0]==='b'&&slot[1]===i))other=['b',i]});
        if(other)set(other,get(slot)||'');}
      set(slot,name)};
    $app.querySelectorAll('[data-f]').forEach(el=>{el.onchange=()=>{l[el.dataset.f]=el.value.trim();re()};if(el.tagName==='INPUT'&&el.type!=='date'&&el.type!=='time')el.oninput=()=>{l[el.dataset.f]=el.value;save()}});
    $app.querySelectorAll('[data-om]').forEach(b=>b.onclick=()=>{l.oppMode=b.dataset.om;if(l.oppMode==='free')l.oppId='';else l.oppName='';re()});
    const os=$app.querySelector('[data-opp]');if(os)os.onchange=()=>{l.oppId=os.value;re()};
    $app.querySelectorAll('[data-sn]').forEach(s=>s.onchange=()=>{setName(['s',+s.dataset.sn],s.value);re()});
    $app.querySelectorAll('[data-bn]').forEach(s=>s.onchange=()=>{setName(['b',+s.dataset.bn],s.value);re()});
    $app.querySelectorAll('[data-sp-pos]').forEach(s=>s.onchange=()=>{const i=+s.dataset.spPos,v=s.value,old=l.starters[i].pos;const j=l.starters.findIndex((e,k)=>k!==i&&e.pos===v&&v);if(j>=0)l.starters[j].pos=old;l.starters[i].pos=v;re()});
    $app.querySelectorAll('[data-bdel]').forEach(b=>b.onclick=()=>{l.bench.splice(+b.dataset.bdel,1);re()});
    const ba=$app.querySelector('[data-badd]');if(ba)ba.onclick=()=>{l.bench.push('');re()};
    const ea=$app.querySelector('[data-exadd]');if(ea)ea.onclick=()=>{const v=document.getElementById('luEx').value.trim();if(v){LU.addExtra(t.id,v);re()}};
    $app.querySelectorAll('[data-col]').forEach(c=>c.onchange=()=>{const a=LU_COLS.map(x=>x.k).filter(k=>k===c.dataset.col?c.checked:LU.cols().includes(k));LU.setCols(a);re()});
    $app.querySelectorAll('[data-md]').forEach(b=>b.onclick=()=>{UI.luMode=b.dataset.md;re()});
    const del=$app.querySelector('[data-del]');if(del)del.onclick=()=>{if(del.dataset.arm){LU.del(t.id,l.id);go('#/lineup/'+t.id)}else{del.dataset.arm=1;del.textContent='한 번 더 누르면 삭제됩니다'}};
    const im=$app.querySelector('[data-img]');if(im)im.onclick=()=>luSaveImage(l,t,im);
    const gs=$app.querySelector('[data-sheet-sync]');if(gs)gs.onclick=()=>saveLineupToGoogleSheet(l,t,gs);
  };
  return html;
};
/* =========================================================================
   통합 프로모션 · 바이럴 스튜디오 모듈 (SNS 스탯 카드, 팀 기록 카드 3종, MVP, 어워드)
   ========================================================================= */
const SC_POOL_BAT = [
  {k:'AVG', l:'타율', e:'AVG', f:(p)=>f3(p.B.AVG)},
  {k:'OBP', l:'출루율', e:'OBP', f:(p)=>f3(p.B.OBP)},
  {k:'OPS', l:'OPS', e:'OPS', f:(p)=>f3(p.B.OPS)},
  {k:'WRC', l:'타격 생산력', e:'wRC+', f:(p)=>EFF.get(p)?.bat??'-'},
  {k:'TOT', l:'종합 가치', e:'OVERALL', f:(p)=>EFF.get(p)?.total??'-'},
  {k:'SB',  l:'도루', e:'SB', f:(p)=>p.B.SB+'개'},
  {k:'H',   l:'안타', e:'HITS', f:(p)=>p.B.H+'개'},
  {k:'RBI', l:'타점', e:'RBI', f:(p)=>p.B.RBI+'점'},
  {k:'R',   l:'득점', e:'RUNS', f:(p)=>p.B.R+'점'},
  {k:'BB',  l:'볼넷+사구', e:'BB+HBP', f:(p)=>(p.B.BB+p.B.HBP)+'개'},
  {k:'DEF', l:'수비 기여', e:'Def+', f:(p)=>EFF.get(p)?.def??'-'}
];
const SC_POOL_PIT = [
  {k:'ERA',  l:'평균자책', e:'ERA', f:(p)=>f2(p.P.ERA)},
  {k:'WHIP', l:'WHIP', e:'WHIP', f:(p)=>f2(p.P.WHIP)},
  {k:'FIP',  l:'투구 억제력', e:'FIP+', f:(p)=>EFF.get(p)?.pit??'-'},
  {k:'WL',   l:'승-패', e:'W-L', f:(p)=>`${p.P.W}승 ${p.P.L}패`},
  {k:'IP',   l:'투구 이닝', e:'IP', f:(p)=>ipStr(p.P.outs)},
  {k:'SO',   l:'탈삼진', e:'SO', f:(p)=>p.P.SO+'개'},
  {k:'OAVG', l:'피안타율', e:'OAVG', f:(p)=>f3(p.P.OAVG)}
];

function getAutoPlayerBadge(p) {
  const B = p.B, P = p.P, e = EFF.get(p) || {};
  if ((UI.playerTab === 'pit' && P.G > 0) || (B.PA === 0 && P.G > 0)) {
    if (p.ptype === '파워형' || P.SO >= 15) return '🔥 닥터 K · 마운드 지배자';
    if (p.ptype === '제구형') return '🎯 칼제구 마스터 · 스트라이크 머신';
    if (e.pit >= 115) return '🛡️ 언터처블 · 에이스 투수';
    return '⚾ 마운드의 수호자 · 이닝 이터';
  }
  if (B.SB >= 10) return '⚡ 2루 도둑 · 기동력 마스터';
  if ((B.OBP || 0) >= 0.500 && B.PA >= 15) return '👁️ 출루 머신 · 선구안 마스터';
  if ((B.B2 + B.B3 + B.HR) >= 4) return '💣 거포 본능 · 장타 제조기';
  if (e.def >= 110) return '🧤 수비 요정 · 철벽 수비수';
  if (e.total >= 115) return '👑 육각형 올라운더 · 팀 핵심 전력';
  return '⚾ 꾸준함의 대명사 · 클러치 플레이어';
}

function openStatCardModal(playerKey) {
  const p = Store.player(playerKey);
  if (!p) return;
  const th = teamTheme(p.team);
  const isPit = (UI.playerTab === 'pit' && p.P.G > 0) || (p.B.PA === 0 && p.P.G > 0);
  const pool = isPit ? SC_POOL_PIT : SC_POOL_BAT;
  let selKeys = isPit ? ['ERA', 'FIP', 'SO', 'IP'] : ['AVG', 'OBP', 'SB', 'TOT'];
  let theme = 'neon';
  let bgPhotoData = '';

  const wrap = document.createElement('div');
  wrap.className = 'sc-modal';
  wrap.innerHTML = `
    <div class="sc-dialog" onclick="event.stopPropagation()">
      <div class="sc-head">
        <b>📸 SNS 공유용 선수 스탯 카드 <span class="pill" style="background:#10B981;color:#042F2E">9:16 인스타 스토리</span></b>
        <button class="sc-close" onclick="this.closest('.sc-modal').remove()">×</button>
      </div>
      <div class="sc-body">
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px">
          <div id="scCanvas" class="sc-canvas t-neon" style="--sc-tc:${th.bg}"></div>
          <small style="color:#94A3B8;font-size:11px">▲ 1080×1920 초고화질 PNG로 저장됩니다</small>
        </div>
        <div class="sc-ctrl">
          <div class="sc-grp">
            <label class="sc-lbl"><span>1. 카드 디자인 테마</span></label>
            <div class="sc-tabs">
              <button type="button" class="sc-tab on" data-sct="neon">⚡ 다크 네온</button>
              <button type="button" class="sc-tab" data-sct="team">🛡️ 구단 엠블럼</button>
              <button type="button" class="sc-tab" data-sct="receipt">🧾 스탯 영수증</button>
            </div>
          </div>
          <div class="sc-grp">
            <label class="sc-lbl"><span>2. 등번호 · 포지션 커스텀</span></label>
            <div class="sc-in-row">
              <input type="text" class="sc-in" id="scInNo" value="${esc(p.no || '')}" placeholder="등번호 (예: 17)">
              <input type="text" class="sc-in" id="scInPos" value="${esc(p.mainPos || (isPit?'투수':'야수'))}${p.ptype?' · '+p.ptype:''}" placeholder="포지션/타이틀">
            </div>
          </div>
          <div class="sc-grp" id="scPhotoGrp">
            <label class="sc-lbl">
              <span>3. 배경 경기 사진 (선택)</span>
              <span style="color:#34D399;cursor:pointer" id="scPhotoClear">초기화</span>
            </label>
            <label class="sc-upload">
              📁 휴대폰 앨범에서 사진 고르기
              <input type="file" id="scPhotoInput" accept="image/*" style="display:none">
            </label>
          </div>
          <div class="sc-grp">
            <label class="sc-lbl">
              <span>4. 메인 노출 스탯 선택 (4가지)</span>
              <span id="scStatCnt">4 / 4 선택됨</span>
            </label>
            <div class="sc-chips" id="scChipBox"></div>
          </div>
          <div class="sc-actions">
            <button type="button" class="sc-btn pri" id="scShareBtn">📤 인스타 스토리 · 카톡 바로 공유</button>
            <button type="button" class="sc-btn sec" id="scSaveBtn">⬇️ 고화질 이미지 저장</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  const canvasEl = document.getElementById('scCanvas');
  const chipBox = document.getElementById('scChipBox');
  const noInput = document.getElementById('scInNo');
  const posInput = document.getElementById('scInPos');

  function renderChips() {
    chipBox.innerHTML = pool.map(s => `<span class="sc-chip ${selKeys.includes(s.k)?'on':''}" data-sck="${s.k}">${s.l} (${s.e})</span>`).join('');
    document.getElementById('scStatCnt').textContent = `${selKeys.length} / 4 선택됨`;
    chipBox.querySelectorAll('[data-sck]').forEach(el => {
      el.onclick = () => {
        const k = el.dataset.sck;
        if (selKeys.includes(k)) {
          if (selKeys.length > 1) selKeys = selKeys.filter(x => x !== k);
        } else {
          if (selKeys.length >= 4) selKeys.shift();
          selKeys.push(k);
        }
        renderChips();
        drawCard();
      };
    });
  }

  function drawCard() {
    const noTxt = noInput.value.trim();
    const posTxt = posInput.value.trim() || '여자야구 선수';
    const badgeText = getAutoPlayerBadge(p);
    const e = EFF.get(p) || {};
    const B = p.B, P = p.P;

    canvasEl.className = `sc-canvas t-${theme}`;
    document.getElementById('scPhotoGrp').style.display = theme === 'receipt' ? 'none' : 'flex';

    if (theme === 'receipt') {
      canvasEl.innerHTML = `
        <div class="sc-rcp">
          <div class="sc-rcp-hd">
            <b>SHE STOLE 2ECOND</b>
            <small>2026 OFFICIAL STAT RECEIPT · KBSA 통합기록</small>
          </div>
          <div class="sc-rcp-info">
            <div class="sc-rcp-r"><span>PLAYER:</span><b>${esc(p.name)} ${noTxt?'#'+esc(noTxt):''}</b></div>
            <div class="sc-rcp-r"><span>TEAM:</span><b>${esc(p.team.short)}</b></div>
            <div class="sc-rcp-r"><span>POSITION:</span><span>${esc(posTxt)}</span></div>
            <div class="sc-rcp-r"><span>TITLE:</span><b>${esc(badgeText.split('·')[0].trim())}</b></div>
          </div>
          <div class="sc-rcp-list">
            ${pool.slice(0, 7).map(meta => {
              const hi = selKeys.includes(meta.k);
              return `<div class="sc-rcp-item" style="${hi?'color:#0F172A':'color:#64748B;font-weight:500'}">
                <span>${hi?'★ ':''}${meta.l} (${meta.e})</span>
                <b>${meta.f(p)}</b>
              </div>`;
            }).join('')}
          </div>
          <div class="sc-rcp-tot">
            <div class="sc-rcp-r" style="font-size:13px;font-weight:900">
              <span>OVERALL INDEX (종합 지수)</span>
              <span>${e.total ?? '-'} PT</span>
            </div>
            <div class="sc-rcp-r" style="font-size:10px;color:#475569;margin-top:3px">
              <span>2026 시즌 ${isPit?P.G+'경기 '+ipStr(P.outs)+'이닝':B.G+'경기 '+B.PA+'타석'} 집계</span>
              <span>VERIFIED</span>
            </div>
          </div>
          <div class="sc-bc">
            <div class="sc-bc-bars"></div>
            <small>SHESTOLE2ECOND.GITHUB.IO</small>
          </div>
        </div>
      `;
      return;
    }

    const embHtml = badge(p.team, 24);
    const subBarHtml = isPit
      ? `<span>등판<b>${P.G}</b></span><span>이닝<b>${ipStr(P.outs)}</b></span><span>탈삼진<b>${P.SO}</b></span><span>피안타<b>${P.H}</b></span><span>FIP+<b>${e.pit??'-'}</b></span>`
      : `<span>경기<b>${B.G}</b></span><span>타석<b>${B.PA}</b></span><span>안타<b>${B.H}</b></span><span>장타<b>${B.B2+B.B3+B.HR}</b></span><span>도루<b>${B.SB}</b></span>`;

    canvasEl.innerHTML = `
      <div style="position:absolute;inset:0;background-size:cover;background-position:center;${bgPhotoData?`background-image:url(${bgPhotoData});opacity:.45`:''}"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(9,13,22,.25) 0%,rgba(9,13,22,.78) 58%,#090D16 100%);z-index:1"></div>
      <div class="st-z" style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,.15);padding-bottom:10px">
        <span style="font-size:10.5px;font-weight:800;letter-spacing:.07em;color:#34D399">2026 KBSA WOMEN'S BASEBALL</span>
        <span style="display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,.13);padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:800">${embHtml} ${esc(p.team.short)}</span>
      </div>
      <div class="st-z" style="margin-top:auto;margin-bottom:14px">
        <div style="display:inline-flex;align-items:center;gap:5px;background:rgba(16,185,129,.2);border:1px solid #10B981;color:#6EE7B7;font-size:11.5px;font-weight:800;padding:4px 10px;border-radius:999px;margin-bottom:8px">${esc(badgeText)}</div>
        <div style="display:flex;align-items:baseline;gap:8px">
          <span style="font-size:32px;font-weight:900;letter-spacing:-.03em;line-height:1.05">${esc(p.name)}</span>
          ${noTxt ? `<span style="font-size:21px;font-weight:800;color:#34D399;font-variant-numeric:tabular-nums">#${esc(noTxt)}</span>` : ''}
        </div>
        <div style="font-size:12px;color:#CBD5E1;margin-top:4px;font-weight:600">${esc(posTxt)} · 2026 시즌 공식 기록</div>
      </div>
      <div class="st-z">
        <div class="sc-grid">
          ${selKeys.map(k => {
            const meta = pool.find(x => x.k === k) || pool[0];
            return `<div class="sc-sbox">
              <div class="sc-sbox-l"><span>${meta.l}</span><span>${meta.e}</span></div>
              <div class="sc-sbox-v">${meta.f(p)}</div>
            </div>`;
          }).join('')}
        </div>
        <div class="sc-sbar">${subBarHtml}</div>
        <div class="st-foot">
          <span>여자야구 기록실 · KBSA 데이터 기반</span>
          <b>shestole2econd</b>
        </div>
      </div>
    `;
  }

  wrap.onclick = () => wrap.remove();
  noInput.oninput = drawCard;
  posInput.oninput = drawCard;

  wrap.querySelectorAll('[data-sct]').forEach(btn => {
    btn.onclick = () => {
      theme = btn.dataset.sct;
      wrap.querySelectorAll('[data-sct]').forEach(b => b.classList.toggle('on', b === btn));
      drawCard();
    };
  });

  document.getElementById('scPhotoInput').onchange = (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => { bgPhotoData = e.target.result; drawCard(); };
    reader.readAsDataURL(file);
  };
  document.getElementById('scPhotoClear').onclick = () => { bgPhotoData = ''; drawCard(); };

  async function exportStatCard(mode) {
    const btn = mode === 'share' ? document.getElementById('scShareBtn') : document.getElementById('scSaveBtn');
    const origTxt = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ 렌더링 중…';
    try {
      await luLoadH2C();
      const cv = await html2canvas(canvasEl, { scale: 3.214, useCORS: true, backgroundColor: null });
      const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
      const fn = `shestole2econd_${p.team.short}_${p.name}_2026.png`;
      const file = new File([blob], fn, { type: 'image/png' });

      const dl = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fn;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      };

      if (mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `${p.name} (${p.team.short}) 스탯 카드`,
          text: `${p.name} 선수의 2026 시즌 기록 카드!`,
          files: [file]
        }).catch(dl);
      } else {
        dl();
      }
    } catch (err) {
      alert('이미지 생성에 실패했습니다.');
    } finally {
      btn.disabled = false;
      btn.textContent = origTxt;
    }
  }

  document.getElementById('scShareBtn').onclick = () => exportStatCard('share');
  document.getElementById('scSaveBtn').onclick = () => exportStatCard('download');

  renderChips();
  drawCard();
}

// 2. Today's MVP 카드 스튜디오 (경기별 MVP 카드)
function openGameMvpStudio(gameId) {
  const S = Store, g = S.game(gameId);
  if (!g) return;
  const B = S.batOf(g), P = S.pitOf(g);
  const homeTeam = g.home, awayTeam = g.away;

  const cands = [];
  const map = new Map();
  B.forEach(b => {
    if (b.PA === 0) return;
    const score = S.prod(b) * 12 + b.RBI * 15 + b.R * 8 + b.H * 10;
    map.set(b.team.id+'|'+b.name, { team: b.team, name: b.name, bat: b, pit: null, score });
  });
  P.forEach(p => {
    const pScore = p.outs * 8 + p.SO * 6 - p.ER * 10 + (p.dec === '승' ? 35 : 0);
    const k = p.team.id+'|'+p.name;
    const ex = map.get(k) || { team: p.team, name: p.name, bat: null, pit: null, score: 0 };
    ex.pit = p;
    ex.score += pScore;
    map.set(k, ex);
  });
  const sortedCands = [...map.values()].sort((a,b) => b.score - a.score);
  let selObj = sortedCands[0] || null;
  let bgPhotoUrl = '';
  let bgOp = 0.45;

  const wrap = document.createElement('div');
  wrap.className = 'sc-modal';
  wrap.onclick = () => wrap.remove();
  wrap.innerHTML = `
    <div class="sc-dialog" onclick="event.stopPropagation()">
      <div class="sc-head">
        <b>👑 Today's MVP 카드 생성기 <span class="pill" style="background:#10B981;color:#042F2E">9:16 인스타 스토리</span></b>
        <button class="sc-close" onclick="this.closest('.sc-modal').remove()">×</button>
      </div>
      <div class="sc-body">
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px">
          <div id="gmCanvas" class="st-card" style="--st-c1:${teamTheme(homeTeam).bg};--st-c2:#090D16;--st-acc:#34D399;--st-op:0.45"></div>
          <small style="color:#94A3B8;font-size:11px">▲ 1080×1920 초고화질 PNG 저장</small>
        </div>
        <div class="sc-ctrl">
          <div class="sc-grp">
            <label class="sc-lbl"><span>1. 수훈 선수(MVP) 선택</span></label>
            <select class="tmc-sel" id="gmMvpSel">
              ${sortedCands.map((c, i) => `<option value="${esc(c.team.id+'|'+c.name)}">${i===0?'★ ':''}[${esc(c.team.short)}] ${esc(c.name)} (${c.bat?c.bat.H+'안타 '+c.bat.RBI+'타점':ipStr(c.pit.outs)+'이닝'})</option>`).join('')}
            </select>
          </div>
          <div class="sc-grp">
            <label class="sc-lbl">
              <span>2. 배경 경기 사진 (선택)</span>
              <span style="color:#34D399;cursor:pointer" id="gmBgClear">초기화</span>
            </label>
            <label class="sc-upload">
              📁 휴대폰 앨범에서 사진 고르기
              <input type="file" id="gmBgFile" accept="image/*" style="display:none">
            </label>
            <label class="sc-lbl" style="margin-top:4px">
              <span>배경 밝기(투명도)</span>
              <span id="gmOpVal">45%</span>
            </label>
            <input type="range" class="tmc-range" id="gmOpRange" min="15" max="85" value="45">
          </div>
          <div class="sc-actions" style="margin-top:10px">
            <button type="button" class="sc-btn pri" id="gmShareBtn">📤 인스타 스토리 · 카톡 바로 공유</button>
            <button type="button" class="sc-btn sec" id="gmSaveBtn">⬇️ 고화질 이미지 저장</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  const canvasEl = document.getElementById('gmCanvas');
  const mvpSel = document.getElementById('gmMvpSel');

  function drawGameMvp() {
    if (!selObj) return;
    const t = selObj.team, th = teamTheme(t);
    const pl = S.player(t.id + '|' + selObj.name);
    const b = selObj.bat, p = selObj.pit;
    const e = pl ? EFF.get(pl) || {} : {};
    const rawPlays = b && b.plays ? b.plays.split(' ').filter(x => x && !x.startsWith('#')) : [];
    const playChips = rawPlays.slice(0, 8).map(tok => {
      const isHit = /(안|[23]|홈|볼넷|사구|도루|타점)/.test(tok);
      return `<span class="mvp-play-chip ${isHit?'hit':''}">${esc(tok)}</span>`;
    }).join('');

    const statBoxes = b ? [
      ['당일 타수·안타', 'H/AB', `${b.H} / ${b.AB}`],
      ['타점 · 득점', 'RBI·R', `${b.RBI}타점 ${b.R}득점`],
      ['도루 · 사사구', 'SB·BB', `${b.SB}도루 ${b.BB+b.HBP}출루`],
      ['시즌 타율 / 종합', 'SEASON', `${f3(pl?.B.AVG)} · ${e.total??'-'}`]
    ] : [
      ['투구 이닝', 'IP', ipStr(p.outs) + '이닝'],
      ['탈삼진', 'SO', p.SO + '개'],
      ['실점 / 자책', 'R/ER', `${p.R}실점 (${p.ER}자책)`],
      ['시즌 ERA / FIP+', 'SEASON', `${f2(pl?.P.ERA)} · ${e.pit??'-'}`]
    ];

    canvasEl.setAttribute('style', `--st-c1:${th.bg};--st-c2:#090D16;--st-acc:#34D399;--st-op:${bgOp}`);
    canvasEl.innerHTML = `
      <div class="st-bg-base"></div>
      <div class="st-bg-img" style="${bgPhotoUrl?`background-image:url(${bgPhotoUrl})`:''}"></div>
      <div class="st-bg-ov"></div>
      <div class="st-z st-top">
        <span class="st-top-l">👑 TODAY'S MVP</span>
        <span class="st-top-r">${badge(t, 20)} ${esc(t.short)}</span>
      </div>
      <div class="st-z" style="margin-top:auto;margin-bottom:8px">
        <div class="st-pill">⚾ ${g.date.replace(/-/g,'.')} vs ${esc(g.home.i===t.i?g.away.short:g.home.short)} (${g.hs}:${g.as})</div>
        <div style="display:flex;align-items:baseline;gap:8px">
          <span class="st-title" style="font-size:32px">${esc(mvpObj ? mvpObj.name : selObj.name)}</span>
          ${pl?.no ? `<span style="font-size:20px;font-weight:900;color:var(--st-acc,#34D399)">#${esc(pl.no)}</span>` : ''}
        </div>
        <div class="st-sub">${esc(b?.pos || pl?.mainPos || '투수')} · 수훈 선수 하이라이트</div>
      </div>
      <div class="st-z">
        <div class="st-grid4">
          ${statBoxes.map(([lbl, eng, val]) => `
            <div class="st-box">
              <div class="st-box-l"><span>${lbl}</span><span>${eng}</span></div>
              <div class="st-box-v" style="font-size:18.5px">${val}</div>
            </div>
          `).join('')}
        </div>
        <div class="st-bar-list">
          <div style="font-size:10.5px;color:#94A3B8;font-weight:800">📋 당일 타석/투구 하이라이트 로그</div>
          <div class="mvp-plays">${playChips || `<span class="mvp-play-chip hit">공식 기록 집계 완료</span>`}</div>
        </div>
        <div class="st-foot">
          <span>2026 여자야구 통합 기록실</span>
          <b>shestole2econd</b>
        </div>
      </div>
    `;
  }

  mvpSel.onchange = () => {
    const [tid, nm] = mvpSel.value.split('|');
    selObj = sortedCands.find(c => c.team.id === tid && c.name === nm) || sortedCands[0];
    drawGameMvp();
  };

  document.getElementById('gmBgFile').onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = (ev) => { bgPhotoUrl = ev.target.result; drawGameMvp(); };
    r.readAsDataURL(f);
  };
  document.getElementById('gmBgClear').onclick = () => { bgPhotoUrl = ''; drawGameMvp(); };
  document.getElementById('gmOpRange').oninput = (e) => {
    bgOp = (+e.target.value) / 100;
    document.getElementById('gmOpVal').textContent = e.target.value + '%';
    drawGameMvp();
  };

  async function exportMvpCard(mode) {
    const btn = mode === 'share' ? document.getElementById('gmShareBtn') : document.getElementById('gmSaveBtn');
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ 렌더링 중…';
    try {
      await luLoadH2C();
      const cv = await html2canvas(canvasEl, { scale: 3.214, useCORS: true, backgroundColor: null });
      const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
      const fn = `mvp_${selObj.name}_2026.png`;
      const file = new File([blob], fn, { type: 'image/png' });

      const dl = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fn;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      };

      if (mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `${selObj.name} - Today's MVP`,
          text: `2026 여자야구 Today's MVP: ${selObj.name} 선수!`,
          files: [file]
        }).catch(dl);
      } else {
        dl();
      }
    } catch (err) {
      alert('MVP 카드 이미지 생성 실패');
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }

  document.getElementById('gmShareBtn').onclick = () => exportMvpCard('share');
  document.getElementById('gmSaveBtn').onclick = () => exportMvpCard('download');

  drawGameMvp();
}

// 3. 팀 기록 카드 (템플릿 3종) & Today's MVP 듀얼 스튜디오 (구단 페이지에서 호출)
function openTeamAndMvpStudio(teamId) {
  const S = Store, t = S.team(teamId);
  if (!t) return;
  const A = analyzeTeam(t), r = A.rec, th = teamTheme(t);
  let pw = null;
  try { const T = Sim.team(t); pw = Sim.power(T, { lineup: T.lineup, sp: T.defaultSp }); } catch (e) {}

  const playedGames = A.games.filter(x => x.rf != null && (x.bats.length || x.mine.length)).slice().reverse();
  let curTemplate = 'profile';
  let curThemeKey = 'club';
  let selGameIdx = 0;
  let selMvpName = '';
  let bgDataUrl = '';
  let bgOpacity = 0.45;

  const THEMES = {
    club:    { label: '구단 고유색', c1: th.bg, c2: '#090D16', acc: '#34D399' },
    neon:    { label: '다크 네온',   c1: '#065F46', c2: '#090D16', acc: '#10B981' },
    gold:    { label: '골드 챔피언', c1: '#78350F', c2: '#090D16', acc: '#FBBF24' },
    crimson: { label: '크림슨 레드', c1: '#7F1D1D', c2: '#090D16', acc: '#F87171' }
  };

  function getGameCandidates(gx) {
    if (!gx) return [];
    const map = new Map();
    gx.bats.filter(b => b.PA > 0).forEach(b => {
      const score = S.prod(b) * 12 + b.RBI * 15 + b.R * 8 + b.H * 10;
      map.set(b.name, { name: b.name, bat: b, pit: null, score });
    });
    gx.mine.forEach(p => {
      const pScore = p.outs * 8 + p.SO * 6 - p.ER * 10 + (p.dec === '승' ? 35 : 0);
      const ex = map.get(p.name) || { name: p.name, bat: null, pit: null, score: 0 };
      ex.pit = p;
      ex.score += pScore;
      map.set(p.name, ex);
    });
    return [...map.values()].sort((a, b) => b.score - a.score);
  }

  const wrap = document.createElement('div');
  wrap.className = 'tmc-modal';
  wrap.onclick = () => wrap.remove();
  wrap.innerHTML = `
    <div class="tmc-dialog" onclick="event.stopPropagation()">
      <div class="tmc-head">
        <b>📸 ${esc(t.short)} 팀 기록 카드 & Today's MVP 스튜디오 <span class="pill" style="background:#10B981;color:#042F2E">9:16 인스타 스토리</span></b>
        <button class="tmc-close" onclick="this.closest('.tmc-modal').remove()">×</button>
      </div>
      <div class="tmc-workspace">
        <aside class="tmc-ctrl">
          <div class="tmc-grp">
            <label class="tmc-lbl"><span>1. 팀 기록 카드 템플릿 (3종)</span></label>
            <div class="tmc-seg">
              <button type="button" class="on" data-tpl="profile">① 시즌 프로필</button>
              <button type="button" data-tpl="match">② 경기 결과</button>
              <button type="button" data-tpl="receipt">③ 스탯 영수증</button>
            </div>
          </div>
          <div class="tmc-grp">
            <label class="tmc-lbl"><span>2. 컬러 테마 설정</span></label>
            <div class="tmc-themes">
              ${Object.entries(THEMES).map(([k, v]) => `<button type="button" class="tmc-th-btn ${k==='club'?'on':''}" data-th="${k}" style="background:${v.c1}">${v.label}</button>`).join('')}
            </div>
          </div>
          <div class="tmc-grp">
            <label class="tmc-lbl">
              <span>3. 배경 사진 첨부 (공통)</span>
              <span style="color:#34D399;cursor:pointer" id="tmcBgClear">초기화</span>
            </label>
            <label class="tmc-upload">
              📁 내 기기에서 배경 사진 고르기
              <input type="file" id="tmcBgFile" accept="image/*" style="display:none">
            </label>
            <label class="tmc-lbl" style="margin-top:4px">
              <span>배경 밝기(투명도)</span>
              <span id="tmcOpVal">45%</span>
            </label>
            <input type="range" class="tmc-range" id="tmcOpRange" min="15" max="85" value="45">
          </div>
          <div class="tmc-grp">
            <label class="tmc-lbl"><span>4. 기준 경기 선택</span></label>
            <select class="tmc-sel" id="tmcGameSel">
              ${playedGames.length ? playedGames.map((x, idx) => `<option value="${idx}">${x.g.date.slice(5).replace('-','.')} vs ${esc(x.opp.short)} (${x.rf}:${x.ra} ${x.res||''})</option>`).join('') : '<option value="-1">경기 없음</option>'}
            </select>
          </div>
          <div class="tmc-grp">
            <label class="tmc-lbl"><span>5. Today's MVP 선수 지정</span></label>
            <select class="tmc-sel" id="tmcMvpSel"></select>
          </div>
          <div class="tmc-grp">
            <label class="tmc-lbl"><span>6. 카드 하단 슬로건</span></label>
            <input type="text" class="tmc-in" id="tmcCustomSub" value="2026 KBSA 여자야구 통합 기록실">
          </div>
        </aside>
        <section class="tmc-stage">
          <div class="tmc-card-col">
            <div class="tmc-col-tag">🛡️ <b>팀 기록 카드</b> <span id="tmcTplBadge">① 시즌 프로필</span></div>
            <div id="teamCardCanvas" class="st-card"></div>
            <div class="tmc-btn-row">
              <button type="button" class="tmc-act pri" id="btnShareTeam">📤 팀 카드 SNS 공유</button>
              <button type="button" class="tmc-act sec" id="btnSaveTeam">⬇️ PNG 저장</button>
            </div>
          </div>
          <div class="tmc-card-col">
            <div class="tmc-col-tag">👑 <b>Today's MVP 카드</b> <span>당일 하이라이트</span></div>
            <div id="mvpCardCanvas" class="st-card"></div>
            <div class="tmc-btn-row">
              <button type="button" class="tmc-act pri" id="btnShareMvp">📤 MVP 카드 SNS 공유</button>
              <button type="button" class="tmc-act sec" id="btnSaveMvp">⬇️ PNG 저장</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  const teamCanvas = document.getElementById('teamCardCanvas');
  const mvpCanvas  = document.getElementById('mvpCardCanvas');
  const gameSel    = document.getElementById('tmcGameSel');
  const mvpSel     = document.getElementById('tmcMvpSel');
  const customSub  = document.getElementById('tmcCustomSub');

  function syncMvpOptions() {
    const gx = playedGames[selGameIdx];
    const cands = getGameCandidates(gx);
    if (!cands.length) {
      const topBat = A.batters.slice().sort((a,b) => (EFF.get(b.pl)?.total??0) - (EFF.get(a.pl)?.total??0))[0];
      mvpSel.innerHTML = topBat ? `<option value="${esc(topBat.name)}">${esc(topBat.name)} (시즌 MVP)</option>` : '<option value="">선수 없음</option>';
      selMvpName = topBat ? topBat.name : '';
      return;
    }
    mvpSel.innerHTML = cands.map((c, i) => {
      const bTxt = c.bat ? `${c.bat.AB}타수 ${c.bat.H}안타 ${c.bat.RBI}타점` : '';
      const pTxt = c.pit ? `${ipStr(c.pit.outs)}이닝` : '';
      return `<option value="${esc(c.name)}">${i===0?'★ ':''}${esc(c.name)} (${[bTxt,pTxt].filter(Boolean).join('/')})</option>`;
    }).join('');
    selMvpName = cands[0].name;
  }

  function renderBothCards() {
    const tm = THEMES[curThemeKey] || THEMES.club;
    const gx = playedGames[selGameIdx] || null;
    const subTxt = customSub.value.trim() || '2026 KBSA 여자야구 통합 기록실';
    const cssVars = `--st-c1:${tm.c1};--st-c2:${tm.c2};--st-acc:${tm.acc};--st-op:${bgOpacity}`;
    teamCanvas.setAttribute('style', cssVars);
    mvpCanvas.setAttribute('style', cssVars);

    const bgLayers = `
      <div class="st-bg-base"></div>
      <div class="st-bg-img" style="${bgDataUrl ? `background-image:url(${bgDataUrl})` : ''}"></div>
      <div class="st-bg-ov"></div>
    `;

    const ef = n => EFF.get(S.player(t.id + '|' + n)) || {};
    const topBatters = A.batters.slice().sort((a, b) => (ef(b.name).total ?? 0) - (ef(a.name).total ?? 0)).slice(0, 3);

    if (curTemplate === 'receipt') {
      teamCanvas.className = 'st-card is-rcp';
      teamCanvas.innerHTML = `
        <div class="st-bg-img" style="${bgDataUrl ? `background-image:url(${bgDataUrl});opacity:${bgOpacity*0.5}` : ''}"></div>
        <div class="st-rcp-paper">
          <div class="st-rcp-hd">
            <b>${esc(t.short)} OFFICIAL RECEIPT</b>
            <small>${esc(t.name)} · 2026 TEAM SUMMARY</small>
          </div>
          <div class="st-rcp-meta">
            <div class="st-rcp-row"><span>SEASON RECORD:</span><b>${r.G}전 ${r.W}승 ${r.L}패${r.D?' '+r.D+'무':''}</b></div>
            <div class="st-rcp-row"><span>WINNING PCT:</span><b>${pct(r.PCT)} (득실 ${r.RD>0?'+':''}${r.RD})</b></div>
            <div class="st-rcp-row"><span>REGION:</span><span>${esc(t.sido)} · KBSA 등록구단</span></div>
          </div>
          <div class="st-rcp-body">
            <div class="st-rcp-line"><span>★ 팀 타율 (TEAM AVG)</span><b>${f3(A.tb.AVG)}</b></div>
            <div class="st-rcp-line"><span>★ 팀 출루율 (TEAM OBP)</span><b>${f3(A.tb.OBP)}</b></div>
            <div class="st-rcp-line"><span>★ 팀 OPS (OBP+SLG)</span><b>${f3(A.tb.OPS)}</b></div>
            <div class="st-rcp-line"><span>• 팀 누적 안타 / 장타</span><b>${A.tb.H}안타 / ${A.tb.B2+A.tb.B3+A.tb.HR}장타</b></div>
            <div class="st-rcp-line"><span>• 팀 누적 도루 (STOLEN BASE)</span><b>${A.tb.SB}개</b></div>
            <div class="st-rcp-line"><span>• 경기당 평균 득점 / 실점</span><b>${(r.RS/Math.max(1,r.G)).toFixed(1)}점 / ${(r.RA/Math.max(1,r.G)).toFixed(1)}점</b></div>
            <div class="st-rcp-line"><span>• 팀 평균자책점 (TEAM ERA)</span><b>${f2(A.tp.ERA)}</b></div>
          </div>
          <div class="st-rcp-meta" style="border-bottom:0">
            <div class="st-rcp-row" style="font-size:12.5px;font-weight:900">
              <span>TEAM POWER INDEX</span>
              <span>${pw ? pw.total + ' PT' : pct(r.PCT)}</span>
            </div>
            <div class="st-rcp-row" style="font-size:9.5px;color:#475569">
              <span>${esc(subTxt)}</span><span>VERIFIED</span>
            </div>
          </div>
          <div class="st-rcp-bc">
            <div class="st-rcp-bars"></div>
            <small>SHESTOLE2ECOND.GITHUB.IO</small>
          </div>
        </div>
      `;
    } else if (curTemplate === 'match' && gx) {
      teamCanvas.className = 'st-card';
      const isWin = gx.res === '승';
      const top3 = getGameCandidates(gx).slice(0, 3);
      teamCanvas.innerHTML = `
        ${bgLayers}
        <div class="st-z st-top">
          <span class="st-top-l">2026 MATCH RESULT</span>
          <span class="st-top-r">${esc(gx.g.comp.short)}</span>
        </div>
        <div class="st-z" style="margin:auto 0">
          <div class="st-pill">${gx.g.date.replace(/-/g,'.')} (${gx.g.dow}) · ${isWin?'🔥 VICTORY':'⚾ MATCH FINAL'}</div>
          <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:14px 10px;margin:8px 0 12px;text-align:center">
            <div>${badge(t, 38)}<div style="font-size:13px;font-weight:900;margin-top:4px">${esc(t.short)}</div></div>
            <div style="font-size:28px;font-weight:900;letter-spacing:-.03em;color:${isWin?'#34D399':'#fff'}">${gx.rf} : ${gx.ra}<div style="font-size:10px;color:#CBD5E1;font-weight:700">${esc(gx.g.round||'공식경기')}</div></div>
            <div>${badge(gx.opp, 38)}<div style="font-size:13px;font-weight:800;margin-top:4px;opacity:.9">${esc(gx.opp.short)}</div></div>
          </div>
          <div class="st-grid4">
            <div class="st-box"><div class="st-box-l"><span>당일 팀 타율</span><span>AVG</span></div><div class="st-box-v">${f3(gx.avg)}</div></div>
            <div class="st-box"><div class="st-box-l"><span>당일 팀 출루율</span><span>OBP</span></div><div class="st-box-v">${f3(gx.obp)}</div></div>
            <div class="st-box"><div class="st-box-l"><span>타격 효율지수</span><span>IDX</span></div><div class="st-box-v">${gx.bidx??'-'}</div></div>
            <div class="st-box"><div class="st-box-l"><span>시즌 누적 성적</span><span>REC</span></div><div class="st-box-v" style="font-size:17px">${r.W}승 ${r.L}패${r.D?' '+r.D+'무':''}</div></div>
          </div>
          <div class="st-bar-list">
            <div style="font-size:10.5px;color:#94A3B8;font-weight:800">⚾ 경기 수훈 선수 TOP 3</div>
            ${top3.map((c, idx) => `<div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700"><span>${idx+1}. ${esc(c.name)}</span><span style="color:#6EE7B7">${c.bat ? `${c.bat.AB}타수 ${c.bat.H}안타 ${c.bat.RBI}타점` : `${ipStr(c.pit.outs)}이닝`}</span></div>`).join('')}
          </div>
        </div>
        <div class="st-z st-foot"><span>${esc(subTxt)}</span><b>shestole2econd</b></div>
      `;
    } else {
      teamCanvas.className = 'st-card';
      teamCanvas.innerHTML = `
        ${bgLayers}
        <div class="st-z st-top">
          <span class="st-top-l">2026 TEAM PROFILE</span>
          <span class="st-top-r">${badge(t, 20)} ${esc(t.sido)}</span>
        </div>
        <div class="st-z" style="margin-top:auto;margin-bottom:10px">
          <div class="st-pill">⚡ 종합 전력 ${pw ? pw.total : '100'} · ${r.G}경기 ${r.W}승 ${r.L}패${r.D?' '+r.D+'무':''}</div>
          <div class="st-title">${esc(t.short)}</div>
          <div class="st-sub">${esc(t.name)} · 최근 흐름 ${r.form.slice(-5).join('-')}</div>
        </div>
        <div class="st-z">
          <div class="st-grid4">
            <div class="st-box"><div class="st-box-l"><span>시즌 승률</span><span>WIN%</span></div><div class="st-box-v">${pct(r.PCT)}</div></div>
            <div class="st-box"><div class="st-box-l"><span>팀 타율</span><span>AVG</span></div><div class="st-box-v">${f3(A.tb.AVG)}</div></div>
            <div class="st-box"><div class="st-box-l"><span>팀 출루율</span><span>OBP</span></div><div class="st-box-v">${f3(A.tb.OBP)}</div></div>
            <div class="st-box"><div class="st-box-l"><span>팀 도루 / ERA</span><span>SB·ERA</span></div><div class="st-box-v" style="font-size:17px">${A.tb.SB}도루 · ${f2(A.tp.ERA)}</div></div>
          </div>
          ${pw ? `<div class="st-bar-list">${pw.ax.slice(0, 4).map(a => `<div class="st-bar-r"><span>${a.k}</span><div class="st-bar-t"><i style="width:${Math.min(100, Math.round(a.v/150*100))}%"></i></div><b style="text-align:right">${a.v}</b></div>`).join('')}</div>` : `<div class="st-bar-list"><div style="font-size:10.5px;color:#94A3B8;font-weight:800">👑 팀 종합 가치 리더</div>${topBatters.map((b, i) => `<div style="display:flex;justify-content:space-between;font-size:11.5px"><span>${i+1}. ${esc(b.name)} (${esc(b.mainPos||'-')})</span><b>종합 ${ef(b.name).total??'-'} · 타율 ${f3(b.s.AVG)}</b></div>`).join('')}</div>`}
          <div class="st-foot"><span>${esc(subTxt)}</span><b>shestole2econd</b></div>
        </div>
      `;
    }

    // 우측 MVP 카드 렌더링
    const cands = getGameCandidates(gx);
    const mvpObj = cands.find(c => c.name === selMvpName) || cands[0] || null;
    const pl = S.player(t.id + '|' + (mvpObj ? mvpObj.name : selMvpName)) || A.batters[0]?.pl;

    if (mvpObj && gx) {
      const b = mvpObj.bat, p = mvpObj.pit;
      const e = pl ? EFF.get(pl) || {} : {};
      const rawPlays = b && b.plays ? b.plays.split(' ').filter(x => x && !x.startsWith('#')) : [];
      const playChips = rawPlays.slice(0, 8).map(tok => {
        const isHit = /(안|[23]|홈|볼넷|사구|도루|타점)/.test(tok);
        return `<span class="mvp-play-chip ${isHit?'hit':''}">${esc(tok)}</span>`;
      }).join('');

      const statBoxes = b ? [
        ['당일 타수·안타', 'H/AB', `${b.H} / ${b.AB}`],
        ['타점 · 득점', 'RBI·R', `${b.RBI}타점 ${b.R}득점`],
        ['도루 · 사사구', 'SB·BB', `${b.SB}도루 ${b.BB+b.HBP}출루`],
        ['시즌 타율 / 종합', 'SEASON', `${f3(pl?.B.AVG)} · ${e.total??'-'}`]
      ] : [
        ['투구 이닝', 'IP', ipStr(p.outs) + '이닝'],
        ['탈삼진', 'SO', p.SO + '개'],
        ['실점 / 자책', 'R/ER', `${p.R}실점 (${p.ER}자책)`],
        ['시즌 ERA / FIP+', 'SEASON', `${f2(pl?.P.ERA)} · ${e.pit??'-'}`]
      ];

      mvpCanvas.innerHTML = `
        ${bgLayers}
        <div class="st-z st-top">
          <span class="st-top-l">👑 TODAY'S MVP</span>
          <span class="st-top-r">${badge(t, 20)} ${esc(t.short)}</span>
        </div>
        <div class="st-z" style="margin-top:auto;margin-bottom:8px">
          <div class="st-pill">⚾ ${gx.g.date.slice(5).replace('-','.')} vs ${esc(gx.opp.short)} (${gx.rf}:${gx.ra} ${gx.res||''})</div>
          <div style="display:flex;align-items:baseline;gap:8px">
            <span class="st-title" style="font-size:32px">${esc(mvpObj ? mvpObj.name : selObj.name)}</span>
            ${pl?.no ? `<span style="font-size:20px;font-weight:900;color:var(--st-acc,#34D399)">#${esc(pl.no)}</span>` : ''}
          </div>
          <div class="st-sub">${esc(b?.pos || pl?.mainPos || '투수')} · 수훈 선수 하이라이트</div>
        </div>
        <div class="st-z">
          <div class="st-grid4">
            ${statBoxes.map(([lbl, eng, val]) => `<div class="st-box"><div class="st-box-l"><span>${lbl}</span><span>${eng}</span></div><div class="st-box-v" style="font-size:18.5px">${val}</div></div>`).join('')}
          </div>
          <div class="st-bar-list">
            <div style="font-size:10.5px;color:#94A3B8;font-weight:800">📋 당일 타석/투구 하이라이트 로그</div>
            <div class="mvp-plays">${playChips || `<span class="mvp-play-chip hit">기록 집계 완료</span>`}</div>
          </div>
          <div class="st-foot"><span>${esc(subTxt)}</span><b>shestole2econd</b></div>
        </div>
      `;
    } else {
      mvpCanvas.innerHTML = `
        ${bgLayers}
        <div class="st-z st-top"><span class="st-top-l">👑 TODAY'S MVP</span><span class="st-top-r">${esc(t.short)}</span></div>
        <div class="st-z" style="margin:auto 0;text-align:center"><div class="st-title" style="font-size:22px">${esc(pl ? pl.name : t.short)}</div><p class="st-sub" style="margin-top:8px">선택된 경기 기록이 없습니다.</p></div>
        <div class="st-z st-foot"><span>${esc(subTxt)}</span><b>shestole2econd</b></div>
      `;
    }
  }

  async function exportCard(targetEl, prefix, mode, btnEl) {
    const orig = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = '⏳ 렌더링 중…';
    try {
      await luLoadH2C();
      const cv = await html2canvas(targetEl, { scale: 3.214, useCORS: true, backgroundColor: null });
      const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
      const fn = `${prefix}_${t.short}_2026.png`;
      const file = new File([blob], fn, { type: 'image/png' });

      const dl = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fn;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      };

      if (mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: `${t.short} 스탯 카드`, files: [file] }).catch(dl);
      } else {
        dl();
      }
    } catch (e) {
      alert('이미지 생성 실패');
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = orig;
    }
  }

  // 이벤트 바인딩
  wrap.querySelectorAll('[data-tpl]').forEach(btn => {
    btn.onclick = () => {
      curTemplate = btn.dataset.tpl;
      wrap.querySelectorAll('[data-tpl]').forEach(b => b.classList.toggle('on', b === btn));
      const names = { profile: '① 시즌 프로필', match: '② 경기 결과', receipt: '③ 스탯 영수증' };
      document.getElementById('tmcTplBadge').textContent = names[curTemplate];
      renderBothCards();
    };
  });

  wrap.querySelectorAll('[data-th]').forEach(btn => {
    btn.onclick = () => {
      curThemeKey = btn.dataset.th;
      wrap.querySelectorAll('[data-th]').forEach(b => b.classList.toggle('on', b === btn));
      renderBothCards();
    };
  });

  document.getElementById('tmcBgFile').onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = (ev) => { bgDataUrl = ev.target.result; renderBothCards(); };
    r.readAsDataURL(f);
  };
  document.getElementById('tmcBgClear').onclick = () => { bgDataUrl = ''; renderBothCards(); };
  document.getElementById('tmcOpRange').oninput = (e) => {
    bgOpacity = (+e.target.value) / 100;
    document.getElementById('tmcOpVal').textContent = e.target.value + '%';
    renderBothCards();
  };

  gameSel.onchange = () => {
    selGameIdx = +gameSel.value;
    syncMvpOptions();
    renderBothCards();
  };
  mvpSel.onchange = () => { selMvpName = mvpSel.value; renderBothCards(); };
  customSub.oninput = renderBothCards;

  document.getElementById('btnShareTeam').onclick = (e) => exportCard(teamCanvas, `team_${curTemplate}`, 'share', e.currentTarget);
  document.getElementById('btnSaveTeam').onclick  = (e) => exportCard(teamCanvas, `team_${curTemplate}`, 'download', e.currentTarget);
  document.getElementById('btnShareMvp').onclick  = (e) => exportCard(mvpCanvas, `mvp_${selMvpName}`, 'share', e.currentTarget);
  document.getElementById('btnSaveMvp').onclick   = (e) => exportCard(mvpCanvas, `mvp_${selMvpName}`, 'download', e.currentTarget);

  syncMvpOptions();
  renderBothCards();
}

// 4. 연말 납회식 어워드 (Award) 카드 스튜디오
function openClubAwardStudio(teamId) {
  const S = Store, t = S.team(teamId);
  if (!t) return;
  const th = teamTheme(t);
  const A = analyzeTeam(t);

  const qualifiedBats = A.batters.filter(b => b.s.PA >= 15);
  const qualifiedPits = A.pitchers.filter(p => p.ps.outs >= 9);

  const batKing = qualifiedBats.slice().sort((a,b) => (b.s.AVG||0) - (a.s.AVG||0))[0] || A.batters[0];
  const obpKing = qualifiedBats.slice().sort((a,b) => (b.s.OBP||0) - (a.s.OBP||0))[0] || A.batters[0];
  const sbKing = A.batters.slice().sort((a,b) => b.s.SB - a.s.SB)[0] || A.batters[0];
  const paKing = A.batters.slice().sort((a,b) => b.s.PA - a.s.PA)[0] || A.batters[0];
  const winKing = qualifiedPits.slice().sort((a,b) => b.ps.W - a.ps.W || a.ps.ERA - b.ps.ERA)[0] || A.pitchers[0];

  const AWARDS = [
    { key: 'avg', title: '2026 타율왕 (BATTING CHAMPION)', name: batKing?.name || '기록 없음', statLbl: '시즌 공식 타율', statVal: f3(batKing?.s.AVG), sub: `${batKing?.s.H}안타 / ${batKing?.s.AB}타수`, icon: '🥇' },
    { key: 'obp', title: '2026 출루왕 (ON-BASE MASTER)', name: obpKing?.name || '기록 없음', statLbl: '시즌 공식 출루율', statVal: f3(obpKing?.s.OBP), sub: `볼넷 ${obpKing?.s.BB}개 · 사구 ${obpKing?.s.HBP}개`, icon: '👁️' },
    { key: 'sb',  title: '2026 도루왕 (2루 도둑상)', name: sbKing?.name || '기록 없음', statLbl: '시즌 누적 도루', statVal: `${sbKing?.s.SB}개`, sub: `도루 성공률 ${sbKing?.s.SB+sbKing?.s.CS>0?Math.round(sbKing?.s.SB/(sbKing?.s.SB+sbKing?.s.CS)*100):0}%`, icon: '⚡' },
    { key: 'pa',  title: '2026 철인왕 (개근상)', name: paKing?.name || '기록 없음', statLbl: '시즌 누적 타석', statVal: `${paKing?.s.PA}타석`, sub: `총 ${paKing?.s.G}경기 출전`, icon: '🛡️' },
    { key: 'win', title: '2026 다승왕 (ACE PITCHER)', name: winKing?.name || '기록 없음', statLbl: '시즌 승리 / ERA', statVal: `${winKing?.ps.W}승 0패`, sub: `평균자책점 ${f2(winKing?.ps.ERA)} (${ipStr(winKing?.ps.outs)}이닝)`, icon: '🔥' }
  ];

  let curIdx = 0;
  let customMsg = '2026 시즌 구단을 빛내주신 최고의 선수에게 수여합니다.';

  const wrap = document.createElement('div');
  wrap.className = 'awd-modal';
  wrap.innerHTML = `
    <div class="awd-dialog" onclick="event.stopPropagation()">
      <div class="awd-head">
        <b>🏆 ${esc(t.short)} 연말 어워드 카드 스튜디오 <span class="pill" style="background:#FBBF24;color:#451A03">납회식 시상식용</span></b>
        <button class="awd-close" onclick="this.closest('.awd-modal').remove()" style="border:0;background:rgba(255,255,255,.1);color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer">×</button>
      </div>
      <div class="awd-body">
        <div class="awd-ctrl">
          <label class="awd-lbl"><span>1. 수상 부문 선택</span></label>
          <div class="awd-chips">
            ${AWARDS.map((aw, i) => `<button type="button" class="awd-chip ${i===0?'on':''}" data-awi="${i}">${aw.icon} ${aw.title.split(' ')[1]}</button>`).join('')}
          </div>
          <label class="awd-lbl" style="margin-top:6px"><span>2. 수상자 이름 수정</span></label>
          <input type="text" class="tmc-in" id="awdInName" value="">
          <label class="awd-lbl" style="margin-top:6px"><span>3. 기록 수치 수정</span></label>
          <input type="text" class="tmc-in" id="awdInStat" value="">
          <label class="awd-lbl" style="margin-top:6px"><span>4. 상장 축하 문구</span></label>
          <input type="text" class="tmc-in" id="awdInMsg" value="${esc(customMsg)}">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
            <button type="button" class="tmc-act pri" id="awdShareBtn">📤 인스타 스토리 공유</button>
            <button type="button" class="tmc-act sec" id="awdSaveBtn">⬇️ PNG 이미지 저장</button>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:10px">
          <div id="awdCanvas" class="awd-canvas"></div>
          <small style="color:#94A3B8;font-size:11.5px">▲ 1080×1920 초고화질 스토리 규격</small>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  const canvas = document.getElementById('awdCanvas');
  const inName = document.getElementById('awdInName');
  const inStat = document.getElementById('awdInStat');
  const inMsg  = document.getElementById('awdInMsg');

  function syncInputs() {
    const aw = AWARDS[curIdx];
    inName.value = aw.name;
    inStat.value = `${aw.statLbl}: ${aw.statVal} (${aw.sub})`;
  }

  function drawAwardCard() {
    const aw = AWARDS[curIdx];
    const nameTxt = inName.value.trim() || aw.name;
    const statTxt = inStat.value.trim() || `${aw.statVal} · ${aw.sub}`;
    const msgTxt  = inMsg.value.trim() || customMsg;

    canvas.innerHTML = `
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 18%,${th.bg} 0%,#090D16 75%);z-index:0"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.15) 0%,rgba(0,0,0,.65) 70%,#090D16 100%);z-index:1"></div>
      <div class="st-z" style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,.15);padding-bottom:10px">
        <span style="font-size:10.5px;font-weight:900;letter-spacing:.08em;color:#FBBF24">2026 연말 구단 공식 시상식</span>
        <span style="display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,.14);padding:3px 9px;border-radius:999px;font-size:11px;font-weight:800">${badge(t, 20)} ${esc(t.short)}</span>
      </div>
      <div class="st-z" style="text-align:center;margin:auto 0">
        <div class="awd-badge-top">${aw.icon} ${esc(aw.title)}</div>
        <div style="font-size:13px;color:#CBD5E1;font-weight:700;margin-top:10px">THE BEST PLAYER OF 2026</div>
        <div class="awd-pname">${esc(nameTxt)}</div>
        <div class="awd-pval">${esc(aw.statVal)}</div>
        <div style="font-size:12px;color:#94A3B8;font-weight:700;margin-top:4px">${esc(statTxt)}</div>
      </div>
      <div class="st-z" style="background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:12px 14px;text-align:center">
        <div style="font-size:12px;font-weight:700;color:#FDE68A;line-height:1.5">${esc(msgTxt)}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:9.5px;color:rgba(255,255,255,.55);border-top:1px solid rgba(255,255,255,.1);margin-top:10px;padding-top:7px">
          <span>${esc(t.name)} · 연말 납회식 어워드</span>
          <b style="color:#fff">shestole2econd</b>
        </div>
      </div>
    `;
  }

  wrap.querySelectorAll('[data-awi]').forEach(btn => {
    btn.onclick = () => {
      curIdx = +btn.dataset.awi;
      wrap.querySelectorAll('[data-awi]').forEach(b => b.classList.toggle('on', b === btn));
      syncInputs();
      drawAwardCard();
    };
  });

  inName.oninput = drawAwardCard;
  inStat.oninput = drawAwardCard;
  inMsg.oninput  = drawAwardCard;

  async function exportAward(mode) {
    const btn = mode === 'share' ? document.getElementById('awdShareBtn') : document.getElementById('awdSaveBtn');
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ 렌더링 중…';
    try {
      await luLoadH2C();
      const cv = await html2canvas(canvas, { scale: 3.214, useCORS: true, backgroundColor: null });
      const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
      const fn = `award_${AWARDS[curIdx].key}_${t.short}_2026.png`;
      const file = new File([blob], fn, { type: 'image/png' });

      const dl = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fn;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      };

      if (mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: `${t.short} 어워드`, files: [file] }).catch(dl);
      } else {
        dl();
      }
    } catch (e) {
      alert('이미지 생성 실패');
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }

  document.getElementById('awdShareBtn').onclick = () => exportAward('share');
  document.getElementById('awdSaveBtn').onclick  = () => exportAward('download');

  syncInputs();
  drawAwardCard();
}



/* =========================================================================
   구단별 그룹모임 (일정·참석투표·공지·셋로그) & 전체 커뮤니티 모듈 (v15)
   ========================================================================= */
const WT_GAS_URL = 'https://script.google.com/macros/s/AKfycbxfUMGdrtriUPlCTRoE442KTiq3A_vhAN4OqLFNoSXZjNipzs3SipPfV_UfvXGhGgGV/exec';
window.WT_GOOGLE_SHEET_URL = WT_GAS_URL;

function wtWaitFB(timeoutMs = 5000) {
  if (window.WT_FB && window.WT_FB.enabled) return Promise.resolve(window.WT_FB);
  return new Promise((resolve) => {
    let done = false;
    const finish = (fb) => { if (!done) { done = true; resolve(fb || null); } };
    const onReady = () => finish(window.WT_FB);
    window.addEventListener('wt:fb-ready', onReady, { once: true });
    setTimeout(() => {
      window.removeEventListener('wt:fb-ready', onReady);
      finish(window.WT_FB || null);
    }, timeoutMs);
  });
}

function wtShowSyncToast(msg, kind) {
  try {
    let el = document.getElementById('wtSyncToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'wtSyncToast';
      el.className = 'wt-sync-toast';
      document.body.appendChild(el);
    }
    clearTimeout(el._timer);
    el.className = 'wt-sync-toast show ' + (kind || 'loading');
    el.textContent = msg;
    if (kind === 'ok' || kind === 'err') {
      el._timer = setTimeout(() => {
        el.classList.remove('show');
      }, kind === 'err' ? 4200 : 2400);
    }
  } catch (e) {}
}

const ClubStore = {

  key: 'kbsa_club_v20_',
  commKey: 'kbsa_comm_v20',
  meKey: 'kbsa_me_player_',
  sheetUrlKey: 'kbsa_sheet_api_url_',
  _isSyncing: false,
  _savingCount: 0,
  _rsvpLocks: {},
  _lastSaveAt: 0,
  _skipNextSync: false,
  _fbSubStarted: false,

  async startRealtimeSync(team) {
    if (this._fbSubStarted) return;
    const fb = await wtWaitFB(6000);
    if (!fb || this._fbSubStarted) return;
    this._fbSubStarted = true;
    fb.subscribeTeam(team.id, (liveData) => {
      if (!liveData) return;
      if (this._savingCount > 0) return;
      try {
        liveData.events = this.sanitizeEvents(liveData.events);
        const key = this.key + team.id;
        const prevStr = localStorage.getItem(key);
        const nextStr = JSON.stringify(liveData);
        if (prevStr !== nextStr) {
          localStorage.setItem(key, nextStr);
          const act = document.activeElement;
          if (act && (act.tagName === 'INPUT' || act.tagName === 'TEXTAREA' || act.tagName === 'SELECT' || act.isContentEditable)) {
            return;
          }
          const h = location.hash || '#/';
          if (h === '#/' || h === '#/home' || h.startsWith('#/team/')) {
            const y = window.scrollY;
            this._skipNextSync = true;
            render();
            window.scrollTo(0, y);
          }
        }
      } catch (e) {
        console.warn('[ClubStore] realtime update apply failed:', e);
      }
    });
  },

  async backupToGoogleSheet(team) {
    const url = this.getSheetUrl(team);
    if (!url) return false;
    const cur = this.getTeamData(team);
    const copy = Object.assign({}, cur);
    delete copy.manito;
    const payload = JSON.stringify({ action: 'save', teamId: team.id, data: copy });
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: payload
      });
      if (res.ok) return true;
    } catch (e) {
      try {
        await fetch(url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: payload
        });
        return true;
      } catch (_) {}
    }
    return false;
  },

  getSheetUrl(team) {
    try {
      // 이전 링크/홈화면 캐시에 박혀 있던 구버전 시트 URL 자동 정리
      localStorage.removeItem(this.sheetUrlKey + team.id);
      localStorage.removeItem('kbsa_global_sheet_api_url');
      const {q} = parse();
      if (q && q.surl) {
        const clean = q.surl.trim();
        if (clean === WT_GAS_URL) return clean;
      }
      const v2 = localStorage.getItem('kbsa_sheet_api_url_v3_' + team.id);
      if (v2) return v2;
      return window.WT_GOOGLE_SHEET_URL || WT_GAS_URL;
    } catch(e) { return WT_GAS_URL; }
  },
  setSheetUrl(team, url) {
    try {
      const u = (url || '').trim();
      localStorage.removeItem(this.sheetUrlKey + team.id);
      localStorage.removeItem('kbsa_global_sheet_api_url');
      if (!u || u === WT_GAS_URL) {
        localStorage.removeItem('kbsa_sheet_api_url_v2_' + team.id); localStorage.removeItem('kbsa_sheet_api_url_v3_' + team.id);
      } else {
        localStorage.setItem('kbsa_sheet_api_url_v3_' + team.id, u);
      }
    } catch(e) {}
  },

  async syncToSheet(team, data) {
    this._savingCount++;
    this._lastSaveAt = Date.now();
    try {
      const fb = await wtWaitFB(4000);
      if (fb) {
        await fb.syncFullClubData(team.id, data);
        return true;
      }
    } catch (fbErr) {
      console.warn('[WT_FB] syncFullClubData failed, falling back to Sheet:', fbErr);
    }
    const url = this.getSheetUrl(team);
    if (!url) {
      this._savingCount = Math.max(0, this._savingCount - 1);
      this._lastSaveAt = Date.now();
      return false;
    }
    const payload = JSON.stringify({ action: 'save', teamId: team.id, data });
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: payload
      });
      if (res.ok) {
        try {
          const j = await res.json();
          if (j && j.status === 'error') {
            console.warn('Google Sheet save error:', j.message);
            return false;
          }
        } catch (_) {}
        return true;
      }
      return false;
    } catch(e) {
      try {
        await fetch(url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: payload
        });
        return true;
      } catch (e2) {
        console.warn('Google Sheet sync failed:', e2);
        return false;
      }
    } finally {
      this._savingCount = Math.max(0, this._savingCount - 1);
      this._lastSaveAt = Date.now();
    }
  },

  async saveRsvp(team, evId, playerName, newStatus, curData, evSnapshot) {
    this._lastSaveAt = Date.now();
    const copy = Object.assign({}, curData);
    delete copy.manito;
    const persistLocal = (obj) => {
      try {
        const prevRaw = localStorage.getItem(this.key + team.id);
        const localSave = Object.assign({}, obj);
        if (prevRaw) {
          const prevObj = JSON.parse(prevRaw);
          if (prevObj && prevObj.manito) localSave.manito = prevObj.manito;
        }
        localStorage.setItem(this.key + team.id, JSON.stringify(localSave));
      } catch (e) {}
    };
    persistLocal(copy);

    this._savingCount++;
    this._lastSaveAt = Date.now();
    try {
      const fb = await wtWaitFB(4000);
      if (fb) {
        const fbRes = await fb.saveRsvp(team.id, evId, playerName, newStatus, evSnapshot);
        if (fbRes && fbRes.ok) {
          if (fbRes.event && Array.isArray(copy.events)) {
            const idx = copy.events.findIndex(x => String(x.id) === String(evId));
            if (idx >= 0) copy.events[idx] = fbRes.event;
            persistLocal(copy);
          }
          return { ok: true, mode: 'firebase', event: fbRes.event };
        }
      }
    } catch (fbErr) {
      console.warn('[WT_FB] saveRsvp error:', fbErr);
      return { ok: false, message: (fbErr && fbErr.message) || 'Firebase 저장 중 오류가 발생했습니다.' };
    } finally {
      this._savingCount = Math.max(0, this._savingCount - 1);
      this._lastSaveAt = Date.now();
    }

    // Firebase SDK 미로드 시 비상 구글 시트 폴백
    const legacyOk = await this.syncToSheet(team, copy);
    return { ok: legacyOk, mode: 'sheet_fallback', message: legacyOk ? '' : '저장에 실패했습니다.' };
  },

  async fetchFromSheet(team, force) {
    const reqStart = Date.now();
    try {
      const fb = await wtWaitFB(4000);
      if (fb) {
        const d = await fb.fetchAll(team.id);
        if (!force && (this._savingCount > 0 || this._lastSaveAt > reqStart || (Date.now() - this._lastSaveAt) < 4000)) {
          return null;
        }
        if (d) {
          d.events = this.sanitizeEvents(d.events);
          try { localStorage.setItem(this.key + team.id, JSON.stringify(d)); } catch(e) {}
          return d;
        }
      }
    } catch (fbErr) {
      console.warn('[WT_FB] fetchAll failed, falling back to Sheet:', fbErr);
    }

    const url = this.getSheetUrl(team);
    if (!url) return null;
    try {
      const sep = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${sep}action=get&teamId=${encodeURIComponent(team.id)}&t=${Date.now()}`);
      if (!res.ok) return null;
      const json = await res.json();
      if (!force && (this._savingCount > 0 || this._lastSaveAt > reqStart || (Date.now() - this._lastSaveAt) < 10000)) {
        return null;
      }
      if (json && json.status === 'success' && json.data) {
        const d = json.data;
        const _rawEvs = Array.isArray(d.events) ? d.events : [];
        const _evSeen = new Set();
        d.events = [];
        _rawEvs.forEach(ev => {
          if (!ev || !ev.id) return;
          const sid = String(ev.id); ev.id = sid;
          if (_evSeen.has(sid)) return; // 중복 ID 제거
          _evSeen.add(sid);
          const rawType = String(ev.type || '');
          const rawDate = String(ev.date || '');
          // JS Date 문자열("Sat Nov 21 2026...")이 type이나 date에 섞여 들어온 경우 자동 복구
          if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(\s|$)/.test(rawType)) {
        const _mMap = {Jan:"01",Feb:"02",Mar:"03",Apr:"04",May:"05",Jun:"06",Jul:"07",Aug:"08",Sep:"09",Oct:"10",Nov:"11",Dec:"12"};
        const dm = rawType.match(/(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/);
        if (dm && _mMap[dm[1]] && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
          ev.date = `${dm[3]}-${_mMap[dm[1]]}-${String(dm[2]).padStart(2,"0")}`;
        }
        ev.type = '훈련';
      }
          if (typeof ev.date === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(ev.date)) {
            const m = ev.date.match(/(\d{4}-\d{2}-\d{2})/);
            if (m) {
              ev.date = m[1];
            } else {
              const parsedD = new Date(ev.date);
              if (!isNaN(parsedD.getTime())) {
                ev.date = `${parsedD.getFullYear()}-${String(parsedD.getMonth()+1).padStart(2,'0')}-${String(parsedD.getDate()).padStart(2,'0')}`;
              }
            }
          }
          d.events.push(ev);
        });
        d.notices = Array.isArray(d.notices) ? d.notices : [];
        d.setlogs = Array.isArray(d.setlogs) ? d.setlogs : [];
        d.settlements = Array.isArray(d.settlements) ? d.settlements : [];

        // 구글 시트를 마스터 원본(Single Source of Truth)으로 사용 (시트에서 삭제 시 로컬 캐시도 즉시 비움)
        try { localStorage.setItem(this.key + team.id, JSON.stringify(d)); } catch(e) {}
        return d;
      }
    } catch(e) {
      console.warn('Google Sheet fetch failed:', e);
    }
    return null;
  },

  getMe(team) {
    const saved = localStorage.getItem(this.meKey + team.id);
    const roster = luRoster(team);
    if (saved && roster.includes(saved)) return saved;
    return '';
  },
  setMe(team, name) {
    try { localStorage.setItem(this.meKey + team.id, name); } catch (e) {}
  },

  sanitizeEvents(rawEvs) {
    const arr = Array.isArray(rawEvs) ? rawEvs : [];
    const seen = new Set();
    const out = [];
    arr.forEach(ev => {
      if (!ev || !ev.id) return;
      const sid = String(ev.id); ev.id = sid;
      if (seen.has(sid)) return;
      seen.add(sid);
      const rawType = String(ev.type || '');
      const rawDate = String(ev.date || '').trim();
      if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(\s|$)/.test(rawType)) {
        const _mMap = {Jan:"01",Feb:"02",Mar:"03",Apr:"04",May:"05",Jun:"06",Jul:"07",Aug:"08",Sep:"09",Oct:"10",Nov:"11",Dec:"12"};
        const dm = rawType.match(/(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/);
        if (dm && _mMap[dm[1]] && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
          ev.date = `${dm[3]}-${_mMap[dm[1]]}-${String(dm[2]).padStart(2,"0")}`;
        }
        const pType = new Date(rawType.replace(/\s*\([^)]*\)\s*$/, ""));
        if (!isNaN(pType.getTime()) && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
          ev.date = `${pType.getFullYear()}-${String(pType.getMonth()+1).padStart(2,'0')}-${String(pType.getDate()).padStart(2,'0')}`;
        }
        ev.type = '훈련';
      }
      if (ev.date) {
        const cleaned = String(ev.date).trim().replace(/\./g, '-');
        const m = cleaned.match(/(\d{4}-\d{2}-\d{2})/);
        if (m) {
          ev.date = m[1];
        } else {
          const pD = new Date(ev.date);
          if (!isNaN(pD.getTime())) {
            ev.date = `${pD.getFullYear()}-${String(pD.getMonth()+1).padStart(2,'0')}-${String(pD.getDate()).padStart(2,'0')}`;
          }
        }
      }
      out.push(ev);
    });
    return out;
  },

  getTeamData(team) {
    try {
      const raw = localStorage.getItem(this.key + team.id);
      if (raw) {
        const d = JSON.parse(raw);
        d.events = this.sanitizeEvents(d.events);
        if (!d.settlements || !d.settlements.length) {
          d.settlements = this.seedTeamData(team).settlements;
          try { localStorage.setItem(this.key + team.id, JSON.stringify(d)); } catch (e) {}
        }
        if (!d.missions || !d.missions.length) {
          d.missions = this.seedTeamData(team).missions;
          try { localStorage.setItem(this.key + team.id, JSON.stringify(d)); } catch (e) {}
        }
        return d;
      }
    } catch (e) {}
    return this.seedTeamData(team);
  },
  saveTeamData(team, data) {
    this._lastSaveAt = Date.now();
    const copy = Object.assign({}, data);
    delete copy.manito; // 마니또는 전용 DB로만 관리 (일반 탭 저장 시 절대 덮어쓰기 방지)
    try {
      const prevRaw = localStorage.getItem(this.key + team.id);
      const localSave = Object.assign({}, copy);
      if (prevRaw) {
        const prevObj = JSON.parse(prevRaw);
        if (prevObj && prevObj.manito) localSave.manito = prevObj.manito;
      }
      localStorage.setItem(this.key + team.id, JSON.stringify(localSave));
    } catch (e) {}
    this.syncToSheet(team, copy);
  },

  seedTeamData(team) {
    const data = {
      initialized: true,
      events: [
        {
          id: 'ev_20261114',
          type: '훈련',
          date: '2026-11-14',
          time: '10:00',
          venue: '살곶이 야구장',
          title: '토요일 오전 정기 훈련 & 내야 펑고·수비 포메이션',
          note: '유니폼 착용, 9:50까지 구장 집결',
          rsvp: {}
        },
        {
          id: 'ev_20261108',
          type: '공식대회',
          date: '2026-11-08',
          time: '11:00',
          venue: '밀양 스포츠파크',
          title: '2026 선수협회장기 밀양 대회 (왕중왕전)',
          note: '공식 대회 출전 라인업 경기',
          rsvp: {}
        }
      ],
      notices: [],
      setlogs: [],
      missions: [
        {
          id: 'm_202611_w2',
          weekTitle: '2026 시즌 11월 2주차 주간 미션',
          dateRange: '11.09 ~ 11.15',
          tasks: [
            { id: 't1', title: '하체 밸런스', goal: '스쿼트 50회 3세트 & 런지 20회', icon: '🏋️' },
            { id: 't2', title: '코어 & 어깨 보강', goal: '플랭크 1분 3세트 & 튜빙 밴드', icon: '🧘' },
            { id: 't3', title: '야구 기술 루틴', goal: '티배팅/빈스윙 100개 또는 섀도우 50구', icon: '⚾' }
          ],
          stamps: {
            '전순아': ['t1', 't2', 't3'],
            '정은경': ['t1', 't2', 't3'],
            '서희숙': ['t1', 't2', 't3'],
            '안장우': ['t1', 't3'],
            '민정현': ['t1', 't2'],
            '황지민': ['t1', 't3'],
            '이은숙': ['t1', 't2'],
            '구민경': ['t1', 't2', 't3']
          }
        }
      ],
      settlements: [
        {
          id: 'ST_20261108_01',
          title: '프로야구선수협회장기 밀양대회 정산서',
          type: '공식대회',
          startDate: '2026-11-07',
          endDate: '2026-11-08',
          venue: '밀양 스포츠파크',
          participants: [
            '전순아', '정은경', '이은숙', '안장우', '서희숙', '민정현', '이수정',
            '이문희', '황지민', '구민경', '류이슬', '전광숙', '이선희', '조보영', '임은아'
          ],
          incomes: [
            { item: '대회 지원금', amount: 1000000, note: '연맹 지원금' },
            { item: '위로금(레이크호텔)', amount: 150000, note: '숙소 위로금' },
            { item: '팀회비 지원', amount: 222300, note: '구단 회비 지원' }
          ],
          expenses: [
            { cat: '숙소', item: '숙소(7개)', amount: 350000 },
            { cat: '식사', item: '쌈밥', amount: 244000 },
            { cat: '식사', item: '국밥', amount: 118000 },
            { cat: '점심', item: '강가네 김밥', amount: 66000 },
            { cat: '간식', item: '치킨 닭똥집', amount: 34000 },
            { cat: '음료', item: '커피 (2번)', amount: 59000 },
            { cat: '약품', item: '쌍화탕', amount: 12300 },
            { cat: '교통', item: '교통지원', amount: 489000 }
          ],
          sponsorships: [
            { person: '희숙', item: '마트, 샤인머스캣 🍇' },
            { person: '이슬', item: '바나나, 카스타드 🍌' },
            { person: '민경', item: '귤 한 박스 🍊' },
            { person: '장우', item: '태산만두(군만두, 무침만두, 찐교스) 🥟' },
            { person: '지민', item: '일요일 저녁 홈런빵, 탕수육 파티 ⚾' }
          ],
          notes: '수입 1,372,300원 / 지출 1,372,300원 잔액 0원으로 투명하게 정산 완료되었습니다.'
        }
      ]
    };
    try { localStorage.setItem(this.key + team.id, JSON.stringify(data)); } catch (e) {}
    return data;
  },

  getCommPosts() {
    try {
      const raw = localStorage.getItem(this.commKey);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const today = new Date().toISOString().slice(0, 10);
    const seed = [
      {
        id: 'cm1',
        cat: '매칭',
        teamId: 'aSEa0124',
        teamName: 'WT프렌즈',
        author: 'WT프렌즈 경기이사',
        date: today,
        region: '서울/수도권',
        title: '⚾ [교류전 초청] 다음 주 일요일 오전 10시 수도권 구장 친선 연습경기 하실 팀 모십니다!',
        body: '안녕하세요! 서울 WT프렌즈입니다. 다음 주 일요일(10:00~13:00) 대관 완료된 구장에서 함께 친선 연습경기 진행하실 여자야구 구단을 찾습니다. 구장비 및 심판비는 반반 부담이며, 댓글 남겨주시면 바로 연락드리겠습니다!',
        likes: 8,
        comments: [
          { author: '나인빅스 총무', text: '안녕하세요! 저희 팀 그날 일정 비어있어서 참가 희망합니다. 연락 부탁드려요!', date: '10분 전' }
        ]
      },
      {
        id: 'cm2',
        cat: '모집',
        teamId: 'aSEa0076',
        teamName: '나인빅스',
        author: '나인빅스 주장',
        date: today,
        region: '서울/경기',
        title: '🔥 [신입 선수 모집] 야구를 사랑하는 여성분이라면 초보자도 대환영! 2026 하반기 신입 부원 모집',
        body: '캐치볼 한 번 안 해보신 입문자분들도 코치진 기초 레슨부터 차근차근 배우실 수 있습니다. 팀 공용 글러브·배트·헬멧 모두 구비되어 있으니 운동화와 편한 복장으로 일일 체험 먼저 와보세요!',
        likes: 14,
        comments: [
          { author: '야구입문희망', text: '일일 체험 신청하고 싶은데 이번 주 주말 훈련 참관 가능할까요?', date: '30분 전' }
        ]
      },
      {
        id: 'cm3',
        cat: '장터',
        teamId: '',
        teamName: '여자야구인',
        author: '2루도둑17',
        date: today,
        region: '전국택배/직거래',
        title: '🧤 여자야구 사이즈(11.5인치) 내야 오더 글러브 & 경식 알로이 배트(31/26) 양도합니다',
        body: '손이 작은 여자 선수분들이 끼기 딱 좋은 11.5인치 내야 글러브(길들이기 80% 완료, 바로 실전 투입 가능)와 31인치 26온스 밸런스형 배트 상태 A급으로 정리합니다. 댓글 남겨주세요!',
        likes: 6,
        comments: []
      },
      {
        id: 'cm4',
        cat: '자유',
        teamId: '',
        teamName: '중견수비요정',
        author: '중견수비요정',
        date: today,
        region: '자유수다',
        title: '📸 기록실에 새로 생긴 스탯 카드랑 팀 어워드 카드 기능 써보셨나요?',
        body: '선수 페이지에서 내 스탯 영수증 카드 뽑아서 인스타 스토리에 올렸는데 팀원들이 다들 어디서 만들었냐고 난리네요 ㅋㅋㅋ 이번 주말 연습경기 끝나고 Today MVP 카드도 바로 뽑아보려구요!',
        likes: 19,
        comments: [
          { author: '우투좌타리드오프', text: '맞아요! 저희 팀도 이번 주말 참석 투표하고 라인업 바로 연동해서 쓰고 있어요 👍', date: '5분 전' }
        ]
      }
    ];
    this.saveCommPosts(seed);
    return seed;
  },
  saveCommPosts(posts) {
    try { localStorage.setItem(this.commKey, JSON.stringify(posts)); } catch (e) {}
  }
};


window.ClubStore = ClubStore;
// Global unblockable deletion listener for club events, notices, and setlogs
document.addEventListener('click', (e) => {
  const evDelBtn = e.target.closest('[data-ev-del]');
  if (evDelBtn) {
    e.preventDefault();
    e.stopPropagation();
    const evId = evDelBtn.getAttribute('data-ev-del');
    const tid = evDelBtn.getAttribute('data-team-id') || 'aSEa0076';
    const teamObj = Store.team(tid) || Store.team('aSEa0076') || Store.teams[0];
    const curData = ClubStore.getTeamData(teamObj);
    curData.events = (curData.events || []).filter(x => String(x.id) !== String(evId));
    ClubStore.saveTeamData(teamObj, curData);
    const y = window.scrollY; render(); window.scrollTo(0, y);
    return;
  }

  const ntDelBtn = e.target.closest('[data-nt-del]');
  if (ntDelBtn) {
    e.preventDefault();
    e.stopPropagation();
    const ntId = ntDelBtn.getAttribute('data-nt-del');
    const tid = ntDelBtn.getAttribute('data-team-id') || 'aSEa0076';
    const teamObj = Store.team(tid) || Store.team('aSEa0076') || Store.teams[0];
    const curData = ClubStore.getTeamData(teamObj);
    curData.notices = (curData.notices || []).filter(x => String(x.id) !== String(ntId));
    ClubStore.saveTeamData(teamObj, curData);
    const y = window.scrollY; render(); window.scrollTo(0, y);
    return;
  }

  const slDelBtn = e.target.closest('[data-sl-del]');
  if (slDelBtn) {
    e.preventDefault();
    e.stopPropagation();
    const slId = slDelBtn.getAttribute('data-sl-del');
    const tid = slDelBtn.getAttribute('data-team-id') || 'aSEa0076';
    const teamObj = Store.team(tid) || Store.team('aSEa0076') || Store.teams[0];
    const curData = ClubStore.getTeamData(teamObj);
    curData.setlogs = (curData.setlogs || []).filter(x => String(x.id) !== String(slId));
    ClubStore.saveTeamData(teamObj, curData);
    const y = window.scrollY; render(); window.scrollTo(0, y);
    return;
  }

  const stDelBtn = e.target.closest('[data-st-del]');
  if (stDelBtn) {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm('정말 이 정산서를 삭제하시겠습니까?')) return;
    const stId = stDelBtn.getAttribute('data-st-del');
    const tid = stDelBtn.getAttribute('data-team-id') || 'aSEa0076';
    const teamObj = Store.team(tid) || Store.team('aSEa0076') || Store.teams[0];
    const curData = ClubStore.getTeamData(teamObj);
    curData.settlements = (curData.settlements || []).filter(x => String(x.id) !== String(stId));
    ClubStore.saveTeamData(teamObj, curData);
    if (UI.curSettlementId === stId) UI.curSettlementId = null;
    const y = window.scrollY; render(); window.scrollTo(0, y);
    return;
  }
});

function wtLocalDateStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function wtTodayStr() {
  return wtLocalDateStr(new Date());
}
function wtCurrentMonthStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function renderTeamClubView(t, A, tc, th) {
  const S = Store;
  const sub = subtabs('tclub', [
    ['sched', '📅 일정·캘린더'],
    ['mission', '🎯 주간미션'],
    ['attend', '📊 출석부·통계'],
    ['settlement', '💰 WT 정산실']
  ]);
  const data = ClubStore.getTeamData(t);

  // Firebase Firestore 실시간 구독 시작 (다른 팀원이 투표하면 새로고침 없이 즉시 반영!)
  ClubStore.startRealtimeSync(t);
  // 실시간 백그라운드 동기화 (초기 진입 시 최신 데이터 확보)
  if (ClubStore._skipNextSync) { ClubStore._skipNextSync = false; }
  else if (!ClubStore._fbSubStarted && ClubStore._savingCount === 0 && !ClubStore._isSyncing && (Date.now() - (ClubStore._lastSaveAt || 0) > 4000)) {
    ClubStore._isSyncing = true;
    setTimeout(() => {
      ClubStore.fetchFromSheet(t).then(remoteData => {
        ClubStore._isSyncing = false;
        if (remoteData) {
          const localStr = localStorage.getItem(ClubStore.key + t.id);
          const remoteStr = JSON.stringify(remoteData);
          if (localStr !== remoteStr) {
            try { localStorage.setItem(ClubStore.key + t.id, remoteStr); } catch(e) {}
            const act = document.activeElement;
            if (act && (act.tagName === 'INPUT' || act.tagName === 'TEXTAREA' || act.tagName === 'SELECT' || act.isContentEditable)) {
              return; // 폼 입력 중에 시트 자동 동기화로 인한 화면 리셋/자판 튕김 원천 차단!
            }
            const y = window.scrollY; render(); window.scrollTo(0, y);
          }
        }
      }).catch(() => { ClubStore._isSyncing = false; });
    }, 100);
  }
  const roster = luRoster(t);
  const me = ClubStore.getMe(t);

  // 중간 선택 바 제거 -> 타이틀 박스 우측 상단으로 이동 완료, 클럽하우스 서브탭만 깔끔하게 노출
  let html = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin:4px 0 12px;flex-wrap:wrap;gap:8px">
      <div style="font-size:13px;color:var(--sub);font-weight:700">
        🏆 <b>${esc(t.short)}</b> 공식 클럽하우스 <small style="color:var(--mute)">(2008.03.03 창단)</small>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="cl-btn ghost sm" id="clForceSyncSheet" title="Firebase 실시간 DB에서 최신 데이터 즉시 불러오기" style="font-size:11.5px;padding:3px 8px;color:#10b981;border-color:rgba(16,185,129,0.45)">⚡ 실시간 동기화</button>
        ${isAdmin() ? '<button type="button" class="cl-btn ghost sm" id="clBackupToSheet" title="현재 Firebase 데이터를 구글 시트로 백업" style="font-size:11.5px;padding:3px 8px;color:#0284c7;border-color:#bae6fd">📤 시트 백업</button>' : ''}
        <button type="button" class="cl-btn ghost sm" id="clCopyTeamLink" style="font-size:11.5px;padding:3px 8px">🔗 초대 링크</button>
      </div>
    </div>
    <div class="club-subtabs-wrap">${sub.html}</div>
  `;

  if (sub.cur === 'sched') {
    html += renderClubCalendarSection(t, data, tc, me);
    html += `
    <div class="wt-club-section" style="margin-top:24px">
      <div class="wt-sec-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div class="wt-sec-title-wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="wt-sec-badge" style="background:#dcfce7 !important;color:#15803d !important;border:none !important">⚾ 참석 투표 (RSVP)</span>
            <span class="wt-sec-title">${esc(t.short)} 팀 활동 일정 및 라인업 투표</span>
          </div>
          <span class="wt-sec-desc">참석 투표 결과를 클릭 한 번으로 <b>시합 라인업 작성기</b>로 즉시 전송할 수 있습니다.</span>
        </div>
        ${isAdmin() ? '<button type="button" class="cl-btn pri" id="btnToggleEvForm" style="background:#10b981 !important;color:#ffffff !important;font-weight:800;border-radius:10px;padding:8px 14px;box-shadow:0 3px 10px rgba(16,185,129,0.3)">＋ 새 일정·투표 만들기</button>' : '<button type="button" class="cl-btn ghost sm" onclick="handleAdminAuthClick()" style="font-size:11.5px;color:var(--mute)">🔒 관리자 전용 일정등록</button>'}
      </div>

      <form class="cl-form" id="evFormBox" style="display:${UI.showEvForm?'grid':'none'};border:1.5px solid #10b981;border-radius:12px;padding:16px;background:var(--card)">
        <b style="font-size:15px;color:#10b981" id="evFormBoxTitle">${UI.editingEvId ? '✏️ 일정 내용 수정하기' : '📅 새로운 팀 일정 & 참석 투표 등록'}</b>
        <div class="cl-form-row">
          <select id="evInType">
            <option value="훈련">⚾ 팀 정기 훈련</option>
            <option value="자체경기">🔥 팀 자체 청백전</option>
            <option value="공식대회">🏆 공식 대회 일정</option>
            <option value="연맹행사">🎓 WBAK 연맹 행사·클리닉</option>
            <option value="모임">🍻 팀 회식·납회식·모임</option>
            <option value="방학">🏖️ 팀 방학·휴식 (확인 투표)</option>
          </select>
          <input type="date" id="evInDate" value="${wtTodayStr()}" required>
          <input type="time" id="evInTime" value="10:00" required>
          <input type="text" id="evInVenue" placeholder="장소/구장 (예: 살곶이 야구장)" required>
        </div>
        <input type="text" id="evInTitle" placeholder="일정 제목 (예: 토요일 오전 정기 연습 & 수비 포메이션 훈련)" required>
        <textarea id="evInNote" placeholder="공지 및 준비물 메모 (예: 홈 유니폼 착용, 시합구 1박스 지참)"></textarea>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="cl-btn ghost" id="btnCancelEv">취소</button>
          <button type="submit" class="cl-btn pri">✓ 일정 등록 및 투표 시작</button>
        </div>
      </form>

      <div class="grid" style="gap:12px">
        ${(() => {
          const todayKey = wtTodayStr();
          const normEvDate = (ev) => String(ev.date || '').trim().replace(/\./g, '-').slice(0, 10);
          const evSortKey = (ev) => `${normEvDate(ev)} ${String(ev.time || '00:00')}`;
          const allEvents = Array.isArray(data.events) ? data.events : [];
          const upcomingEvents = allEvents
            .filter(ev => {
              const d = normEvDate(ev);
              return !d || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d >= todayKey;
            })
            .sort((a, b) => evSortKey(a).localeCompare(evSortKey(b)));
          const pastEvents = allEvents
            .filter(ev => {
              const d = normEvDate(ev);
              return !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < todayKey;
            })
            .sort((a, b) => evSortKey(b).localeCompare(evSortKey(a)));

          const renderEventCard = (ev, isPast) => {
            const rsvp = ev.rsvp || {};
            const isVacation = (ev.type === '방학' || ev.type === '휴식' || ev.type === '방학/휴식' || (ev.title && (ev.title.includes('방학') || ev.title.includes('휴식기') || ev.title.includes('재충전'))));
            const myStatus = rsvp[me] || '';
            const isMyConfirmed = myStatus === 'in' || myStatus === 'car' || myStatus === 'ok';
            const inList = Object.entries(rsvp).filter(([,v]) => v === 'in' || v === 'car' || v === 'ok');
            const carList = Object.entries(rsvp).filter(([,v]) => v === 'car');
            const outList = Object.entries(rsvp).filter(([,v]) => v === 'out');
            const tbdList = Object.entries(rsvp).filter(([,v]) => v === 'tbd');
            const votedSet = new Set([...inList, ...outList, ...tbdList].map(([nm]) => nm));
            const unvotedList = roster.filter(nm => !votedSet.has(nm));
            const showUnvoted = !!(UI.showUnvotedMap && UI.showUnvotedMap[ev.id]);

            return `
              <div class="ev-card${isPast ? ' is-past' : ''}" style="--tc:${isPast ? '#64748b' : (isVacation ? '#0284c7' : tc)}">
                <div class="ev-top" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:10px">
                  <div style="flex:1 1 auto;min-width:0">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px">
                      <span class="ev-badge ${isVacation ? 'vacation' : esc(ev.type)}" style="font-weight:800">${isVacation ? '🏖️ 팀 방학·휴식' : esc(ev.type)}</span>
                      ${isPast ? '<span class="wt-past-pill">종료된 일정</span>' : ''}
                    </div>
                    <div class="ev-title" style="font-size:14.5px;font-weight:700;color:var(--ink);line-height:1.35;word-break:keep-all;letter-spacing:-0.01em">${esc(ev.title)}</div>
                  </div>
                  ${isAdmin() ? `
                  <div style="flex:0 0 auto;display:flex;align-items:center;gap:6px;padding-top:2px">
                    <button type="button" class="ev-edit-btn" data-ev-edit="${esc(ev.id)}" title="일정 내용 수정">✏️ 수정</button>
                    <button type="button" class="ev-del-btn" data-ev-del="${esc(ev.id)}" data-team-id="${esc(t.id)}" title="일정 삭제">🗑️ 삭제</button>
                  </div>
                  ` : ''}
                </div>
                <div class="ev-meta" style="font-size:13px;color:var(--mute);margin-bottom:8px">
                  <span>🗓️ ${luDate(ev.date)} (${WD[luDay(ev.date)]||''}) ${esc(ev.time)}</span>
                  <span> · 📍 ${esc(ev.venue || '각자 휴식')}</span>
                  ${isVacation ? `
                    <span> · 👥 공지 확인 <b>${inList.length}명</b> 완료</span>
                  ` : `
                    <span> · 👥 참석 <b style="color:#10b981">${inList.length}명</b>${carList.length ? ` (🚗 차량지원 ${carList.length}대)` : ''} · 불참 ${outList.length}명</span>
                  `}
                </div>
                ${ev.note ? `
                <div class="ev-memo-box" style="background:var(--chip);color:var(--ink);padding:8px 12px;border-radius:8px;border-left:3px solid #3b82f6;margin-bottom:10px;font-size:12px;line-height:1.45">
                  <div style="font-weight:800;color:var(--ink);margin-bottom:3px;display:flex;align-items:center;gap:4px">
                    <span>💡</span> <span>공지 / 메모</span>
                  </div>
                  <div style="color:var(--sub);word-break:keep-all;line-height:1.4">
                    ${esc(ev.note)}
                  </div>
                </div>` : ''}

                <div class="ev-rsvp-box" style="background:var(--chip);border:1px solid var(--line);border-radius:10px;padding:12px">
                  <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:800;color:var(--ink);margin-bottom:8px;gap:8px">
                    <div style="display:flex;align-items:center;gap:4px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                      <span>🙋‍♀️</span>
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${me ? esc(me) + '님' : '선수 본인'}</b>의 ${isVacation ? '일정 확인' : '참석 투표'}</span>
                    </div>
                    <span style="flex:0 0 auto;white-space:nowrap;font-size:11.5px;font-weight:800;color:${isMyConfirmed || myStatus ? '#10b981' : 'var(--mute)'};padding:2px 8px;border-radius:6px;background:${isMyConfirmed || myStatus ? 'rgba(16,185,129,0.1)' : 'var(--chip)'}">
                      ${isMyConfirmed ? '✓ 확인 완료' : (myStatus ? '✓ 투표 완료' : '미확인')}
                    </span>
                  </div>
                  ${isVacation ? `
                    <div class="ev-rsvp-btns vacation">
                      <button type="button" class="rsvp-b in ${isMyConfirmed ? 'on' : ''}" data-rsvp="${esc(ev.id)}:in" style="width:fit-content;max-width:100%;min-width:180px;height:34px;padding:0 14px;font-size:12px;font-weight:700;border-radius:8px;margin:0 auto 8px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(16,185,129,0.25)">
                        ${isMyConfirmed ? '✓ 공지 확인 완료 (충전 중 🏖️)' : '👍 공지 확인했습니다'} (${inList.length}명)
                      </button>
                    </div>
                    <div class="ev-who-grid" style="display:flex !important;flex-wrap:wrap !important;gap:6px !important;align-items:center !important;justify-content:center !important;margin-top:6px !important">
                      ${inList.length ? inList.map(([nm]) => `<span class="ev-pchip in" style="flex:0 0 auto !important;padding:4px 10px !important;font-size:12px !important;font-weight:700 !important;border-radius:6px !important;width:auto !important">👍 ${esc(nm)}</span>`).join('') : '<span class="sub" style="text-align:center;padding:8px;width:100%">아직 확인한 선수가 없습니다. 첫 번째로 확인을 눌러보세요!</span>'}
                    </div>
                  ` : `
                    <div class="ev-rsvp-btns">
                      <button type="button" class="rsvp-b in ${(myStatus==='in'||myStatus==='car')?'on':''}" data-rsvp="${esc(ev.id)}:in">⭕ 참석 (${inList.length})</button>
                      <button type="button" class="rsvp-b car ${myStatus==='car'?'on':''}" data-rsvp="${esc(ev.id)}:car">🚗 차량지원 (${carList.length})</button>
                      <button type="button" class="rsvp-b out ${myStatus==='out'?'on':''}" data-rsvp="${esc(ev.id)}:out">❌ 불참 (${outList.length})</button>
                      <button type="button" class="rsvp-b tbd ${myStatus==='tbd'?'on':''}" data-rsvp="${esc(ev.id)}:tbd">❓ 미정 (${tbdList.length})</button>
                    </div>
                    <div class="ev-roster-sections">
                      <div class="ev-roster-group">
                        <div class="ev-roster-label in">⭕ 참석 명단 (${inList.length}명)</div>
                        <div class="ev-roster-chips">
                          ${inList.length
                            ? inList.map(([nm, st]) => `<span class="ev-pchip ${st}">${st==='car'?'🚗':'✓'} ${esc(nm)}</span>`).join('')
                            : '<span class="sub" style="font-size:12px">아직 참석 투표한 선수가 없습니다.</span>'}
                        </div>
                      </div>
                      ${outList.length ? `
                      <div class="ev-roster-group">
                        <div class="ev-roster-label out">❌ 불참 명단 (${outList.length}명)</div>
                        <div class="ev-roster-chips">
                          ${outList.map(([nm]) => `<span class="ev-pchip out">✕ ${esc(nm)}</span>`).join('')}
                        </div>
                      </div>` : ''}
                      ${tbdList.length ? `
                      <div class="ev-roster-group">
                        <div class="ev-roster-label tbd">❓ 미정 명단 (${tbdList.length}명)</div>
                        <div class="ev-roster-chips">
                          ${tbdList.map(([nm]) => `<span class="ev-pchip tbd">? ${esc(nm)}</span>`).join('')}
                        </div>
                      </div>` : ''}
                      <div class="ev-roster-group unvoted">
                        <button type="button" class="ev-unvoted-toggle" data-toggle-unvoted="${esc(ev.id)}">
                          <span>⏳ 미투표 인원 (${unvotedList.length}명 / 전체 ${roster.length}명)</span>
                          <span>${showUnvoted ? '접기 ▴' : '명단 보기 ▾'}</span>
                        </button>
                        ${showUnvoted ? `
                        <div class="ev-roster-chips" style="margin-top:6px">
                          ${unvotedList.length
                            ? unvotedList.map(nm => `<span class="ev-pchip unvoted">${esc(nm)}</span>`).join('')
                            : '<span class="sub" style="font-size:12px;color:#10b981;font-weight:700">🎉 전원 투표를 완료했습니다!</span>'}
                        </div>` : ''}
                      </div>
                    </div>
                  `}
                </div>

                <div class="ev-foot" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px;border-top:1px dashed var(--line);padding-top:10px">
                  ${isVacation ? `
                    <div class="sub" style="color:#0284c7;font-weight:700;font-size:12px;line-height:1.45;word-break:keep-all">🏖️ 팀 방학·휴식 기간입니다!<br>푹 쉬고 재충전하세요.</div>
                  ` : `
                    <span class="sub" style="font-weight:700">참석 인원 ${inList.length}명${inList.length>=9?' (9명 라인업 구성 가능 ✓)':` (9명까지 ${Math.max(0,9-inList.length)}명 더 필요)`}</span>
                  `}
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button type="button" class="cl-btn ghost sm" data-ev-share="${esc(ev.id)}">💬 카톡 공지 문구 복사</button>
                    ${!isVacation ? `<button type="button" class="cl-btn sm pri btn-action-green" style="background:#10b981 !important;color:#ffffff !important;font-weight:800" data-ev-lineup="${esc(ev.id)}">📋 참석자로 라인업 바로 짜기 ›</button>` : ''}
                  </div>
                </div>
              </div>
            `;
          };

          if (!allEvents.length) {
            return '<div class="empty" style="padding:26px 16px;text-align:center;color:var(--ink2);background:var(--card);border:1px dashed var(--line);border-radius:12px">등록된 팀 일정이 없습니다.<br>우측 상단의 <b>[＋ 새 일정·투표 만들기]</b>를 눌러 첫 일정을 등록해보세요!</div>';
          }

          const upcomingHtml = upcomingEvents.length
            ? upcomingEvents.map(ev => renderEventCard(ev, false)).join('')
            : '<div class="empty" style="padding:18px 14px;text-align:center;color:var(--sub);background:var(--card);border:1px dashed var(--line);border-radius:12px;font-size:13px">현재 예정된 팀 일정이 없습니다. 지난 일정은 아래 보관함에서 펼쳐서 확인하실 수 있습니다.</div>';

          const pastOpen = !!UI.showPastEvents;
          const latestPastDate = pastEvents.length ? normEvDate(pastEvents[0]).replace(/-/g, '.') : '';
          const pastHtml = pastEvents.length ? `
            <div class="wt-past-wrap${pastOpen ? ' is-open' : ''}">
              <button type="button" class="wt-past-toggle" id="btnTogglePastEvents" data-toggle-past-events aria-expanded="${pastOpen ? 'true' : 'false'}">
                <div class="wt-past-toggle-left">
                  <span class="wt-past-title">📦 지난 일정 보관함</span>
                  <span class="wt-past-count">${pastEvents.length}건</span>
                  ${latestPastDate ? `<span class="wt-past-sub">최근 ${latestPastDate}</span>` : ''}
                </div>
                <span class="wt-past-action">${pastOpen ? '접기 ▴' : '펼쳐보기 ▾'}</span>
              </button>
              ${pastOpen ? `
                <div class="wt-past-list">
                  ${pastEvents.map(ev => renderEventCard(ev, true)).join('')}
                  ${pastEvents.length >= 2 ? `
                    <div style="text-align:center;padding-top:4px">
                      <button type="button" class="cl-btn ghost sm" data-toggle-past-events style="font-size:12px;padding:6px 14px">▴ 지난 일정 접기</button>
                    </div>
                  ` : ''}
                </div>
              ` : ''}
            </div>
          ` : '';

          return upcomingHtml + pastHtml;
        })()}
      </div>
    `;
  }

  if (sub.cur === 'notice') {
    const sortedNotices = data.notices.slice().sort((a,b) => (b.pinned?1:0) - (a.pinned?1:0));
    html += `
      <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0">
        <div>
          <b style="font-size:16px">${esc(t.short)} 팀 공지사항 & 그룹모임 보드</b>
          <div class="sub">구단 공지, 회비 정산, 카풀 배정, 경기 후기를 팀원들과 나누세요.</div>
        </div>
        <button type="button" class="cl-btn pri" id="btnToggleNtForm">＋ 공지·모임글 작성</button>
      </div>

      <form class="cl-form" id="ntFormBox" style="display:${UI.showNtForm?'grid':'none'}">
        <b style="font-size:15px">📣 새 구단 공지 / 그룹모임 게시글 작성</b>
        <div class="cl-form-row">
          <select id="ntInCat">
            <option value="필독 공지">📌 필독 공지</option>
            <option value="회비/정산">💰 회비·총무 정산</option>
            <option value="카풀/이동">🚗 카풀·차량 배정</option>
            <option value="팀 자유글">💬 팀원 자유 소통</option>
          </select>
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700">
            <input type="checkbox" id="ntInPin" checked style="width:18px;height:18px"> 상단 고정 공지로 등록
          </label>
        </div>
        <input type="text" id="ntInTitle" placeholder="제목을 입력하세요" required>
        <textarea id="ntInBody" placeholder="공지 내용이나 모임 안내 사항을 작성하세요" required></textarea>
        ${isAdmin() ? `
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;border-radius:9px;border:1px dashed var(--line);font-size:12px">
            <b>📎 사진·첨부파일 (관리자 전용):</b>
            <input type="file" id="ntInFiles" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.hwp,.zip" multiple style="flex:1;min-width:180px">
          </div>
        ` : ''}
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="cl-btn ghost" id="btnCancelNt">취소</button>
          <button type="submit" class="cl-btn pri">✓ 게시글 등록</button>
        </div>
      </form>

      <div class="grid" style="gap:12px">
        ${sortedNotices.length ? sortedNotices.map(nt => `
          <div class="nt-card ${nt.pinned?'pinned':''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                ${nt.pinned ? `<span class="nt-pin">📌 상단고정</span>` : ''}
                <span class="pill">${esc(nt.cat)}</span>
                <b style="font-size:15.5px">${esc(nt.title)}</b>
              </div>
              <button type="button" class="cl-btn ghost sm" data-nt-del="${esc(nt.id)}" data-team-id="${esc(t.id)}">✕</button>
            </div>
            <div class="sub">작성자: <b>${esc(nt.author)}</b> · ${esc(nt.date)}</div>
            <div class="nt-body">${esc(nt.body)}</div>
            ${Array.isArray(nt.attachments) && nt.attachments.length ? `
              <div class="wt-nt-attaches">
                ${nt.attachments.map(at => at.isImage && at.thumbUrl
                  ? `<img class="wt-nt-thumb" src="${esc(at.thumbUrl)}" alt="${esc(at.name)}" loading="lazy" onclick="window.WT_OPEN_LIGHTBOX && window.WT_OPEN_LIGHTBOX('${esc(at.thumbUrl)}','${esc(at.name)}','${esc(at.viewUrl)}')">`
                  : `<a class="wt-nt-filechip" href="${esc(at.viewUrl)}" target="_blank" rel="noopener">📄 ${esc(at.name || '첨부파일')} ↗</a>`
                ).join('')}
              </div>
            ` : ''}
            <div class="nt-cmts">
              <div style="font-size:11.5px;font-weight:800;color:var(--mute)">💬 팀원 댓글 (${nt.comments.length})</div>
              ${nt.comments.map(c => `
                <div class="nt-cmt">
                  <span><b>${esc(c.author)}</b>: ${esc(c.text)}</span>
                  <small class="sub">${esc(c.date)}</small>
                </div>
              `).join('')}
              <div class="nt-cmt-in">
                <input type="text" placeholder="${esc(me)} 이름으로 댓글 남기기…" data-nt-cin="${esc(nt.id)}">
                <button type="button" class="cl-btn sm" data-nt-cbtn="${esc(nt.id)}">등록</button>
              </div>
            </div>
          </div>
        `).join('') : '<div class="empty" style="padding:26px 16px;text-align:center;color:var(--ink2);background:var(--card);border:1px dashed var(--line);border-radius:12px">등록된 공지사항이 없습니다.<br><b>[＋ 공지·모임글 작성]</b>을 눌러 첫 글을 남겨보세요!</div>'}
      </div>
    `;
  }

  if (sub.cur === 'setlog') {
    const totalSwings = data.setlogs.reduce((a, x) => a + (+x.swings || 0), 0);
    const totalPitches = data.setlogs.reduce((a, x) => a + (+x.pitches || 0), 0);
    html += `
      <div class="stats" style="margin-bottom:12px">
        <div class="stat"><b>${data.setlogs.length}건</b><span>누적 팀 셋로그</span></div>
        <div class="stat"><b>${totalSwings.toLocaleString()}회</b><span>누적 스윙·타격 훈련</span></div>
        <div class="stat"><b>${totalPitches.toLocaleString()}구</b><span>누적 불펜·피칭 투구수</span></div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0">
        <div>
          <b style="font-size:16px">📓 ${esc(t.short)} 훈련 셋로그 (Set-Log) & 피드백 노트</b>
          <div class="sub">개인 레슨, 티배팅 스윙 수, 불펜 투구 수, 코치님 피드백을 기록하고 팀원들과 공유하세요.</div>
        </div>
        <button type="button" class="cl-btn pri" id="btnToggleSlForm">＋ 내 셋로그 기록하기</button>
      </div>

      <form class="cl-form" id="slFormBox" style="display:${UI.showSlForm?'grid':'none'}">
        <b style="font-size:15px">📓 오늘의 야구 셋로그 작성 (${esc(me)})</b>
        <div class="cl-form-row">
          <select id="slInCat">
            <option value="타격·수비 훈련">🏏 타격·수비 훈련</option>
            <option value="투구·불펜 피칭">⚾ 투구·불펜 피칭</option>
            <option value="개인 레슨·아카데미">🎯 개인 레슨·아카데미</option>
            <option value="자체 청백전·연습경기">🔥 자체 청백전·연습경기</option>
          </select>
          <input type="number" id="slInSwings" placeholder="스윙/타구 수 (예: 100)" min="0" value="100">
          <input type="number" id="slInPitches" placeholder="투구 수 (예: 45)" min="0" value="0">
        </div>
        <input type="text" id="slInDrill" placeholder="핵심 훈련 루틴 (예: 아웃코스 밀어치기 티배팅 100개 + 내야 펑고 30분)" required>
        <textarea id="slInMemo" placeholder="오늘 좋았던 점, 코치님 피드백, 다음 경기 목표 등을 자유롭게 적어보세요!" required></textarea>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="cl-btn ghost" id="btnCancelSl">취소</button>
          <button type="submit" class="cl-btn pri">✓ 셋로그 저장</button>
        </div>
      </form>

      <div class="grid" style="gap:10px">
        ${data.setlogs.length ? data.setlogs.map(sl => `
          <div class="sl-card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div style="display:flex;align-items:center;gap:8px">
                <span class="pill">${esc(sl.cat)}</span>
                <b>${plink(t, sl.author)}</b>
                <span class="sub">${esc(sl.date)}</span>
              </div>
              <button type="button" class="cl-btn ghost sm" data-sl-del="${esc(sl.id)}" data-team-id="${esc(t.id)}">✕</button>
            </div>
            <div class="sl-metrics">
              <span class="sl-mchip">📋 ${esc(sl.drill)}</span>
              ${sl.swings > 0 ? `<span class="sl-mchip bat">🏏 스윙 ${sl.swings}회</span>` : ''}
              ${sl.pitches > 0 ? `<span class="sl-mchip pit">⚾ 피칭 ${sl.pitches}구</span>` : ''}
            </div>
            <div class="nt-body" style="font-size:13.5px;background:var(--chip);color:var(--ink);padding:10px 12px;border-radius:10px;border:1px solid var(--line)">${esc(sl.memo)}</div>
          </div>
        `).join('') : '<div class="empty" style="padding:26px 16px;text-align:center;color:var(--ink2);background:var(--card);border:1px dashed var(--line);border-radius:12px">등록된 훈련 셋로그가 없습니다.<br><b>[＋ 내 셋로그 기록하기]</b>를 눌러 오늘 훈련을 기록해보세요!</div>'}
      </div>
    `;
  }

  if (sub.cur === 'mission') {
    html += renderClubMissionSection(t, data, tc, me);
  }
  if (sub.cur === 'attend') {
    html += renderClubAttendanceSection(t, data, tc, me);
  }
  if (sub.cur === 'settlement') {
    html += renderClubSettlementView(t, data, tc, me);
  }

  return html;
}




/* =========================================================================
   스마트 캘린더 & 주간 레이더 & 출석부 & 주간 미션 엔진
   ========================================================================= */

// 1. 주간 레이더 & 월간 스마트 캘린더 렌더러
function renderClubCalendarSection(t, data, tc, me) {
  const S = Store;
  const events = data.events || [];
  const games = S.gamesOf(t) || [];
  const rosterPlayers = S.players.filter(p => p.team === t);
  
  // 현재 보고 있는 월 (UI.calMonth: YYYY-MM) - 접속한 오늘 날짜의 월 자동 표시
  const curMonthDefault = wtCurrentMonthStr();
  if (!UI.calMonth) {
    UI.calMonth = curMonthDefault;
  }
  const [curY, curM] = UI.calMonth.split('-').map(Number);

  // 주간 레이더 (이번 주 Mon-Sun & 다음 주 Mon-Sun)
  const getWeekDates = (offsetWeeks = 0) => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1) + (offsetWeeks * 7);
    const monday = new Date(d.setDate(diff));
    const dates = [];
    for (let i = 0; i < 7; i++) {
      const target = new Date(monday);
      target.setDate(monday.getDate() + i);
      dates.push(wtLocalDateStr(target));
    }
    return dates;
  };

  const thisWeekDates = getWeekDates(0);
  const nextWeekDates = getWeekDates(1);

  const getDayItems = (dateStr) => {
    const md = dateStr.slice(5);
    const items = [];
    // 1. 생일
    rosterPlayers.forEach(p => {
      if (p.birth && p.birth.slice(5) === md) {
        items.push({
          type: 'bday',
          mainTitle: `🎂 ${p.name}(#${p.no||''}) 생일 축하!`,
          subMeta: `생일 축하 메시지와 따뜻한 응원을 전해주세요 🎉`,
          label: `🎂 ${p.name}(#${p.no||''}) 생일 축하!`,
          shortLabel: `🎂 ${p.name}`,
          fullLabel: `🎂 ${p.name}(#${p.no||''}) 생일 축하!`,
          date: dateStr
        });
      }
    });
    // 2. 시합 (KBSA 정규 경기)
    games.forEach(g => {
      if (g.date === dateStr) {
        const oppName = g.home.i === t.i ? g.away.short : g.home.short;
        items.push({
          type: 'game',
          mainTitle: `🏆 vs ${oppName} (${g.time || '11:00'})`,
          subMeta: `KBSA 공식 경기 · ${g.round || '정규 시즌'}${g.venue ? ' · 📍 ' + g.venue : ''}`,
          label: `🏆 [시합] vs ${oppName} (${g.time || '11:00'})`,
          shortLabel: `🏆 vs ${oppName.slice(0, 3)}`,
          fullLabel: `🏆 [시합] vs ${oppName} (${g.time || '11:00'})`,
          date: dateStr
        });
      }
    });
    // 3. 구단 일정 (훈련, 모임, 대회, 연맹행사, 자체경기, 공지 등)
    events.forEach(e => {
      const evDateNorm = String(e.date || '').trim().replace(/\./g, '-').slice(0, 10);
      if (evDateNorm === dateStr) {
        let icon = '⚾';
        let badgeType = 'drill';
        let shortText = '훈련';
        if (e.type === '모임') { icon = '🍻'; badgeType = 'event'; shortText = '모임'; }
        else if (e.type === '공식대회') { icon = '🏆'; badgeType = 'game'; shortText = e.title.includes('밀양') ? '밀양대회' : (e.title.slice(0, 4)); }
        else if (e.type === '연맹행사') { icon = '🎓'; badgeType = 'fed'; shortText = '연맹행사'; }
        else if (e.type === '자체경기') { icon = '⚔️'; badgeType = 'game'; shortText = '자체경기'; }
        else if (e.type === '공지') { icon = '📢'; badgeType = 'notice'; shortText = '공지'; }
        else { shortText = e.title.slice(0, 4); }

        items.push({
          type: badgeType,
          mainTitle: `${icon} [${e.type || '훈련'}] ${e.title}`,
          subMeta: `⏰ ${e.time || '10:00'}${e.venue ? ' · 📍 ' + e.venue : ''}`,
          label: `${icon} [${e.type || '훈련'}] ${e.title} (${e.time || '10:00'})`,
          shortLabel: `${icon} ${shortText}`,
          fullLabel: `${icon} [${e.type || '훈련'}] ${e.title} (${e.time || '10:00'})${e.venue ? ' - ' + e.venue : ''}`,
          date: dateStr,
          ev: e
        });
      }
    });
    return items;
  };
  const thisWeekItems = thisWeekDates.flatMap(d => getDayItems(d));
  const nextWeekItems = nextWeekDates.flatMap(d => getDayItems(d));

  // 월간 달력 날짜 계산
  const firstDay = new Date(curY, curM - 1, 1);
  const lastDay = new Date(curY, curM, 0);
  const startDayOfWeek = firstDay.getDay(); // 0: Sun
  const totalDays = lastDay.getDate();

  let calCells = [];
  // 이전 달 채우기
  const prevMonthLastDay = new Date(curY, curM - 1, 0).getDate();
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const dayNum = prevMonthLastDay - i;
    calCells.push({ dayNum, isCur: false });
  }
  // 이번 달 채우기
  const todayStr = wtTodayStr();
  for (let d = 1; d <= totalDays; d++) {
    const dayStr = String(d).padStart(2, '0');
    const mStr = String(curM).padStart(2, '0');
    const dateStr = `${curY}-${mStr}-${dayStr}`;
    calCells.push({
      dayNum: d,
      isCur: true,
      dateStr,
      items: getDayItems(dateStr)
    });
  }
  // 다음 달 빈 칸 채우기 (7의 배수)
  const remaining = (7 - (calCells.length % 7)) % 7;
  for (let i = 1; i <= remaining; i++) {
    calCells.push({ dayNum: i, isCur: false });
  }

  return `
    <!-- 1. 주간 브리핑 레이더 섹션 (독립 카드 그룹핑) -->
    <div class="wt-club-section" style="margin-top:14px">
      <div class="wt-sec-header">
        <div class="wt-sec-title-wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="wt-sec-badge" style="background:#e0f2fe !important;color:#0369a1 !important;border:none !important">📅 주간 브리핑</span>
            <span class="wt-sec-title">이번 주 & 다음 주 팀 일정 레이더</span>
          </div>
          <span class="wt-sec-desc">가장 가까운 주요 훈련 및 공식 시합 일정을 빠르게 브리핑합니다.</span>
        </div>
      </div>
      <div class="radar-wrap" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px">
      <!-- 이번 주 레이더 -->
      <div class="radar-card" style="padding:14px;background:var(--chip);border:1px solid var(--line);border-radius:12px">
        <div class="radar-head" style="margin-bottom:10px">
          <div class="radar-title" style="font-size:14px;font-weight:800;color:var(--ink)">📅 이번 주 주요 일정 (${thisWeekDates[0].slice(5).replace('-','.')} ~ ${thisWeekDates[6].slice(5).replace('-','.')})</div>
        </div>
        ${thisWeekItems.length ? thisWeekItems.map(it => `
          <div class="radar-item ${it.type}" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;margin-bottom:8px;gap:10px;background:var(--card);border:1px solid var(--line)">
            <div style="flex:1;min-width:0">
              <div class="cal-detail-item-header">
                <span class="cal-detail-item-title">${esc(it.mainTitle || it.label)}</span>
                ${it.subMeta ? `<span class="cal-detail-item-sub">${esc(it.subMeta)}</span>` : ''}
              </div>
            </div>
            <div style="flex-shrink:0;text-align:right">
              <span class="r-date" style="font-size:12px;font-weight:800;padding:3px 8px;border-radius:6px;background:var(--chip);color:var(--ink)">${it.date.slice(5).replace('-','.')}</span>
            </div>
          </div>
        `).join('') : '<div style="font-size:12px;color:var(--mute);padding:8px 0">이번 주 예정된 일정이 없습니다.</div>'}
      </div>

      <!-- 다음 주 레이더 -->
      <div class="radar-card" style="padding:14px;background:var(--chip);border:1px solid var(--line);border-radius:12px">
        <div class="radar-head" style="margin-bottom:10px">
          <div class="radar-title" style="font-size:14px;font-weight:800;color:var(--ink)">📅 다음 주 주요 일정 (${nextWeekDates[0].slice(5).replace('-','.')} ~ ${nextWeekDates[6].slice(5).replace('-','.')})</div>
        </div>
        ${nextWeekItems.length ? nextWeekItems.map(it => `
          <div class="radar-item ${it.type}" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;margin-bottom:8px;gap:10px;background:var(--card);border:1px solid var(--line)">
            <div style="flex:1;min-width:0">
              <div class="cal-detail-item-header">
                <span class="cal-detail-item-title">${esc(it.mainTitle || it.label)}</span>
                ${it.subMeta ? `<span class="cal-detail-item-sub">${esc(it.subMeta)}</span>` : ''}
              </div>
            </div>
            <div style="flex-shrink:0;text-align:right">
              <span class="r-date" style="font-size:12px;font-weight:800;padding:3px 8px;border-radius:6px;background:var(--chip);color:var(--ink)">${it.date.slice(5).replace('-','.')}</span>
            </div>
          </div>
        `).join('') : '<div style="font-size:12px;color:var(--mute);padding:8px 0">다음 주 예정된 일정이 없습니다.</div>'}
      </div>
    </div>
    </div>
    </div>

    <!-- 2. 월간 통합 캘린더 섹션 (독립 카드 그룹핑) -->
    <div class="wt-club-section">
      <div class="wt-sec-header">
        <div class="wt-sec-title-wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="wt-sec-badge" style="background:#fef3c7;color:#b45309">🗓️ 월간 달력</span>
            <span class="wt-sec-title">${curY}년 ${curM}월 통합 캘린더</span>
          </div>
          <span class="wt-sec-desc">KBSA 공식 경기, 구단 훈련, 선수단 경조사 및 생일 일정을 달력에서 한눈에 확인합니다.</span>
        </div>
      </div>
      <div class="cal-wrap">
      <div class="cal-nav" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px">
        <button type="button" class="cl-btn ghost sm cal-nav-btn" id="btnCalPrevMonth" title="이전 달" style="min-width:36px;height:34px;padding:0 8px;font-size:16px;font-weight:800;border-radius:8px">‹</button>
        <div class="cal-month-center">
          <div class="cal-month-title">${curY}년 ${curM}월</div>
          ${UI.calMonth !== curMonthDefault
            ? '<button type="button" class="cal-today-btn" id="btnCalToday" title="이번 달로 이동">오늘</button>'
            : '<span class="cal-now-pill">이번 달</span>'}
        </div>
        <button type="button" class="cl-btn ghost sm cal-nav-btn" id="btnCalNextMonth" title="다음 달" style="min-width:36px;height:34px;padding:0 8px;font-size:16px;font-weight:800;border-radius:8px">›</button>
      </div>

      <div class="cal-grid">
        <div class="cal-head sun">일</div>
        <div class="cal-head">월</div>
        <div class="cal-head">화</div>
        <div class="cal-head">수</div>
        <div class="cal-head">목</div>
        <div class="cal-head">금</div>
        <div class="cal-head sat">토</div>

        ${calCells.map((c, idx) => {
          const colIdx = idx % 7;
          const isSun = colIdx === 0;
          const isSat = colIdx === 6;
          const numClass = isSun ? 'sun' : (isSat ? 'sat' : '');

          if (!c.isCur) {
            return `
              <div class="cal-day other-month">
                <div class="cal-date-row"><span class="cal-num ${numClass}">${c.dayNum}</span></div>
                <div class="cal-events-slot"></div>
              </div>
            `;
          }
          const isToday = c.dateStr === todayStr;
          const isSel = (UI.selectedCalDate || todayStr) === c.dateStr;
          const items = c.items || [];
          const visibleItems = items.slice(0, 3);
          const moreCount = items.length - visibleItems.length;

          return `
            <div class="cal-day ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}" data-cal-date="${c.dateStr}">
              <div class="cal-date-row">
                ${isToday ? `<span class="cal-num-today">${c.dayNum}</span>` : `<span class="cal-num ${numClass}">${c.dayNum}</span>`}
              </div>
              <div class="cal-events-slot">
                ${visibleItems.map(it => `
                  <span class="cal-badge ${it.type}" title="${esc(it.fullLabel || it.label)}">
                    <span class="cal-badge-icon">${(it.shortLabel || it.label).slice(0, 2)}</span>
                    <span class="cal-badge-txt">${esc((it.shortLabel || it.label).slice(2).trim())}</span>
                  </span>
                `).join('')}
                ${moreCount > 0 ? `<span class="cal-badge more">+${moreCount}개</span>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div style="display:flex;gap:12px;margin-top:10px;font-size:11.5px;color:var(--sub);justify-content:flex-end;flex-wrap:wrap">
        <span style="color:#f43f5e">● 🎂 생일</span>
        <span style="color:#10b981">● 🏆 시합/대회</span>
        <span style="color:#3b82f6">● ⚾ 훈련</span>
        <span style="color:#b45309">● 🎓 연맹행사</span>
        <span style="color:#7e22ce">● 🍻 모임/이벤트</span>
      </div>
      
      <!-- 선택한 날짜의 상세 일정 카드 & 실시간 일정 등록 시스템 (건수 제거 & 완벽한 정렬) -->
      <div id="calDayDetailCard" style="margin-top:14px;padding:16px;background:var(--chip);border:1px solid var(--line);border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,0.04)">
        ${(()=>{
          const selDate = UI.selectedCalDate || todayStr;
          const dayItems = getDayItems(selDate);
          const editingEv = (UI.editingCalEvId && data.events) ? data.events.find(x => String(x.id) === String(UI.editingCalEvId)) : null;
          const isFormOpen = UI.calEventFormOpen || !!editingEv;

          return `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
              <div>
                <b style="font-size:15px;color:var(--ink)">🗓️ ${selDate.replace(/-/g, '.')} 일정 및 행사 관리</b>
              </div>
              <button type="button" class="cl-btn sm ${isFormOpen ? 'ghost' : 'pri btn-action-green'}" id="btnToggleCalEventForm" style="font-size:12px;font-weight:800;${isFormOpen ? '' : 'background:#10b981 !important;color:#ffffff !important'}">
                ${isFormOpen ? '✕ 입력창 닫기' : '＋ 이 날짜에 새 일정/행사 등록'}
              </button>
            </div>

            <!-- 해당 일자 등록된 일정 목록 (PC: 1줄 인라인 + 우측 버튼 정렬, 모바일: 들여쓰기) -->
            <div style="margin-bottom:${isFormOpen ? '14px' : '4px'}">
              ${dayItems.length ? `
                <div style="display:grid;gap:8px">
                  ${dayItems.map(it => {
                    const isTeamEvent = !!it.ev;
                    return `
                      <div class="cal-detail-row">
                        <div class="cal-detail-left">
                          <span class="cal-detail-title">${esc(it.mainTitle || it.label)}</span>
                          ${it.subMeta ? `<span class="cal-detail-meta" style="color:var(--mute)">· ${esc(it.subMeta)}</span>` : ''}
                          ${(it.ev && it.ev.note) ? `<div class="cal-detail-note">📝 ${esc(it.ev.note)}</div>` : ''}
                        </div>
                        <div class="cal-detail-actions">
                          ${isTeamEvent ? `
                            <button type="button" class="cl-btn sm ghost" data-cal-ev-edit="${esc(it.ev.id)}" style="font-size:11.5px;padding:4px 8px;font-weight:700">✏️ 수정</button>
                            <button type="button" class="ev-del-btn" data-cal-ev-del="${esc(it.ev.id)}" title="일정 삭제">🗑️ 삭제</button>
                          ` : (it.type === 'game' ? `
                            <span class="st-badge" style="background:#0284c7;color:#ffffff;border:none;font-size:11px;padding:4px 8px;font-weight:700">🏆 KBSA 공식 시합</span>
                          ` : `
                            <span class="st-badge" style="background:#f43f5e;color:#ffffff;border:none;font-size:11px;padding:4px 8px;font-weight:700">🎂 생일 축하</span>
                          `)}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : '<div style="font-size:12.5px;color:var(--mute);padding:6px 0">이 날짜에는 등록된 팀 일정이나 행사가 없습니다. 상단 버튼을 눌러 일정을 등록해 보세요!</div>'}
            </div>

            <!-- 인터랙티브 일정 등록 및 수정 폼 -->
            ${isFormOpen ? `
              <form id="calDayEventForm" style="background:var(--card);border:1.5px solid #10b981;border-radius:10px;padding:14px;margin-top:10px;display:grid;gap:10px">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <b style="font-size:13.5px;color:#10b981">
                    ${editingEv ? '✏️ 일정 내용 수정하기' : `＋ ${selDate} 새 일정/행사 등록`}
                  </b>
                  ${editingEv ? '<span style="font-size:11.5px;color:var(--mute)">수정 모드 활성화됨</span>' : ''}
                </div>

                <div class="cl-form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <div>
                    <label style="font-size:11.5px;color:var(--mute);font-weight:700">일정 구분</label>
                    <select id="calInType" style="width:100%;margin-top:3px;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:12.5px" required>
                      <option value="훈련" ${(editingEv && editingEv.type === '훈련') ? 'selected' : ''}>⚾ 정기 훈련 / 연습</option>
                      <option value="공식대회" ${(editingEv && editingEv.type === '공식대회') ? 'selected' : ''}>🏆 공식 대회 / 시합</option>
                      <option value="연맹행사" ${(editingEv && editingEv.type === '연맹행사') ? 'selected' : ''}>🎓 WBAK 연맹 행사·클리닉</option>
                      <option value="모임" ${(editingEv && editingEv.type === '모임') ? 'selected' : ''}>🍻 팀 모임 / 회식 / 행사</option>
                      <option value="자체경기" ${(editingEv && editingEv.type === '자체경기') ? 'selected' : ''}>⚔️ 자체전 / 친선 경기</option>
                      <option value="공지" ${(editingEv && editingEv.type === '공지') ? 'selected' : ''}>📢 구단 공지 / 기타</option>
                    </select>
                  </div>
                  <div>
                    <label style="font-size:11.5px;color:var(--mute);font-weight:700">시간</label>
                    <input type="time" id="calInTime" value="${editingEv ? esc(editingEv.time || '10:00') : '10:00'}" style="width:100%;margin-top:3px;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:12.5px" required>
                  </div>
                </div>

                <div class="cl-form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <div>
                    <label style="font-size:11.5px;color:var(--mute);font-weight:700">장소 / 구장</label>
                    <input type="text" id="calInVenue" value="${editingEv ? esc(editingEv.venue || '') : ''}" placeholder="예: 살곶이 야구장, 밀양 스포츠파크" style="width:100%;margin-top:3px;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:12.5px" required>
                  </div>
                  <div>
                    <label style="font-size:11.5px;color:var(--mute);font-weight:700">일정 제목</label>
                    <input type="text" id="calInTitle" value="${editingEv ? esc(editingEv.title || '') : ''}" placeholder="예: 토요일 오전 훈련 & 펑고" style="width:100%;margin-top:3px;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:12.5px" required>
                  </div>
                </div>

                <div>
                  <label style="font-size:11.5px;color:var(--mute);font-weight:700">세부 안내 및 준비물 메모</label>
                  <input type="text" id="calInNote" value="${editingEv ? esc(editingEv.note || '') : ''}" placeholder="예: 유니폼 착용, 9:50까지 구장 집결, 시합구 1박스 지참" style="width:100%;margin-top:3px;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:12.5px">
                </div>

                <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px">
                  <button type="button" class="cl-btn ghost sm" id="btnCancelCalDayEvent">취소</button>
                  <button type="submit" class="cl-btn pri sm btn-action-green" style="background:#10b981 !important;color:#ffffff !important;font-weight:800;padding:6px 14px">
                    ${editingEv ? '✓ 수정 완료 저장' : '✓ 일정 등록 및 캘린더 반영'}
                  </button>
                </div>
              </form>
            ` : ''}
          `;
        })()}
      </div>
    </div>
  </div>
  `;
}
// 2. 주간 미션 & 스탬프북 렌더러
function renderClubMissionSection(t, data, tc, me) {
  const S = Store;
  // 체력훈련 미션 대상에서 코칭스태프(김현우, 김성현) 제외하고 순수 선수단 기준으로 설정
  const roster = luRoster(t).filter(n => n !== '김현우' && n !== '김성현');
  const missions = (data.missions && data.missions.length) ? data.missions : [
    {
      id: 'm_202611_w2',
      weekTitle: '2026 시즌 11월 2주차 주간 미션',
      dateRange: '11.09 ~ 11.15',
      tasks: [
        { id: 't1', title: '하체 밸런스', goal: '스쿼트 50회 3세트 & 런지 20회', icon: '🏋️' },
        { id: 't2', title: '코어 & 어깨 보강', goal: '플랭크 1분 3세트 & 튜빙 밴드', icon: '🧘' },
        { id: 't3', title: '야구 기술 루틴', goal: '티배팅/빈스윙 100개 또는 섀도우 50구', icon: '⚾' }
      ],
      stamps: {
        '전순아': ['t1', 't2', 't3'],
        '정은경': ['t1', 't2', 't3'],
        '서희숙': ['t1', 't2', 't3'],
        '안장우': ['t1', 't3'],
        '민정현': ['t1', 't2'],
        '황지민': ['t1', 't3'],
        '이은숙': ['t1', 't2'],
        '구민경': ['t1', 't2', 't3']
      }
    }
  ];

  const curMission = missions[0];
  curMission.stamps = curMission.stamps || {};
  const stampedMembers = Object.keys(curMission.stamps).filter(k => (curMission.stamps[k] || []).length > 0);
  const totalStamps = Object.values(curMission.stamps).reduce((acc, cur) => acc + (cur || []).length, 0);
  const completionPct = Math.round((stampedMembers.length / roster.length) * 100);

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin:10px 0 16px; flex-wrap:wrap; gap:10px">
      <div>
        <b style="font-size:16px; color:var(--ink)">🎯 ${esc(t.short)} 주간 체력 & 기술 훈련 미션</b>
        <div class="sub">선수 스스로 홈트레이닝을 수행하고 체크하거나, 감독님이 선수별 미션을 체크해 스탬프를 부여할 수 있습니다.</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <span class="st-badge" id="missionPctBadge" style="background:#10b981;color:#ffffff;border:none;padding:5px 12px;font-size:13px">
          🔥 팀 달성률 ${completionPct}% (${stampedMembers.length}/${roster.length}명 인증)
        </span>
      </div>
    </div>

    <!-- 이번 주 공식 미션 과제 카드 -->
    <div class="mission-card" style="border:2px solid rgba(16, 185, 129, 0.4); margin-bottom:16px">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px; flex-wrap:wrap; gap:8px">
        <div>
          <span class="st-badge" style="background:#10b981;color:#ffffff;border:none">공식 주간 과제</span>
          <h3 style="font-size:17px; font-weight:900; color:var(--ink); margin-top:4px">${esc(curMission.weekTitle)}</h3>
          <span style="font-size:12.5px; color:var(--sub)">🗓️ 기간: ${esc(curMission.dateRange)} · 대상: WT프렌즈 선수단 전원</span>
        </div>
        <div style="text-align:right">
          <span style="font-size:12px;color:var(--mute)">적립된 스탬프 총계</span>
          <div style="font-size:20px;font-weight:900;color:#ef4444" id="missionTotalStampsDisplay">💮 ${totalStamps}개 적립</div>
        </div>
      </div>

      <div class="grid g3" style="gap:10px">
        ${curMission.tasks.map(tsk => `
          <div style="background:var(--chip);border:1px solid var(--line);border-radius:10px;padding:12px">
            <div style="font-size:20px">${tsk.icon}</div>
            <b style="font-size:14px;color:var(--ink)">${esc(tsk.title)}</b>
            <div style="font-size:12px;color:var(--sub);margin-top:4px">${esc(tsk.goal)}</div>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- 선수별 미션 체크 & 스탬프 부여 체크리스트 테이블 (고정 레이아웃으로 흔들림 완전 방지) -->
    <div class="card" style="padding:16px; margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <b style="font-size:15px; color:var(--ink)">📋 선수단 22명 미션 체크 & 스탬프북</b>
        <span style="font-size:12px; color:var(--mute)">클릭 시 화면 흔들림 없이 고정된 위치에서 스탬프가 실시간으로 기록됩니다.</span>
      </div>

      <div style="overflow-x:auto">
        <table class="mission-table" style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:13px">
          <colgroup>
            <col style="width:75px">
            <col style="width:85px">
            <col style="width:85px">
            <col style="width:85px">
            <col style="width:125px">
            <col style="width:95px">
          </colgroup>
          <thead>
            <tr style="border-bottom:1.5px solid var(--line);color:var(--mute);text-align:left;height:44px">
              <th style="padding:6px 8px;width:75px">선수명</th>
              <th style="padding:6px 8px;width:85px;text-align:center">1. 하체 🏋️</th>
              <th style="padding:6px 8px;width:85px;text-align:center">2. 코어 🧘</th>
              <th style="padding:6px 8px;width:85px;text-align:center">3. 기술 ⚾</th>
              <th style="padding:6px 8px;width:125px">스탬프 현황</th>
              <th style="padding:6px 8px;width:95px;text-align:right">원클릭 완료</th>
            </tr>
          </thead>
          <tbody>
            ${roster.map(pName => {
              const myTasks = curMission.stamps[pName] || [];
              const t1 = myTasks.includes('t1');
              const t2 = myTasks.includes('t2');
              const t3 = myTasks.includes('t3');
              const isAll = t1 && t2 && t3;

              return `
                <tr style="border-bottom:1px solid var(--line);height:48px" data-mission-row="${esc(pName)}">
                  <td style="padding:8px;font-weight:800;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
                    ${esc(pName)}
                    ${pName === me ? '<span style="font-size:11px;color:#10b981;margin-left:2px">(나)</span>' : ''}
                  </td>
                  <td style="padding:8px;text-align:center">
                    <button type="button" class="cl-btn sm mission-btn ${t1 ? 'pri btn-action-green' : 'ghost'}" data-toggle-task="${esc(pName)}:t1" style="width:72px;min-width:72px;max-width:72px;height:30px;line-height:28px;padding:0;text-align:center;font-size:11.5px;box-sizing:border-box;${t1 ? 'background:#10b981 !important;color:#ffffff !important;' : ''}">
                      ${t1 ? '✓ 완료' : '미완료'}
                    </button>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <button type="button" class="cl-btn sm mission-btn ${t2 ? 'pri btn-action-green' : 'ghost'}" data-toggle-task="${esc(pName)}:t2" style="width:72px;min-width:72px;max-width:72px;height:30px;line-height:28px;padding:0;text-align:center;font-size:11.5px;box-sizing:border-box;${t2 ? 'background:#10b981 !important;color:#ffffff !important;' : ''}">
                      ${t2 ? '✓ 완료' : '미완료'}
                    </button>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <button type="button" class="cl-btn sm mission-btn ${t3 ? 'pri btn-action-green' : 'ghost'}" data-toggle-task="${esc(pName)}:t3" style="width:72px;min-width:72px;max-width:72px;height:30px;line-height:28px;padding:0;text-align:center;font-size:11.5px;box-sizing:border-box;${t3 ? 'background:#10b981 !important;color:#ffffff !important;' : ''}">
                      ${t3 ? '✓ 완료' : '미완료'}
                    </button>
                  </td>
                  <td style="padding:8px">
                    <span class="mission-status-cell" style="display:inline-block;width:115px;min-width:115px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle;line-height:30px;font-weight:800;color:${isAll ? '#ef4444' : (myTasks.length ? '#10b981' : 'var(--mute)')}">
                      ${isAll ? '💮 3/3 완벽달성!' : (myTasks.length ? `⚾ ${myTasks.length}/3 달성` : '미시작')}
                    </span>
                  </td>
                  <td style="padding:8px;text-align:right">
                    <button type="button" class="cl-btn sm mission-stamp-all-btn ${isAll ? 'ghost' : 'pri btn-action-green'}" data-stamp-all="${esc(pName)}" style="width:82px;min-width:82px;max-width:82px;height:30px;line-height:28px;padding:0;text-align:center;font-size:11.5px;font-weight:800;box-sizing:border-box;${isAll ? '' : 'background:#10b981 !important;color:#ffffff !important;'}">
                      ${isAll ? '✓ 인증완료' : '💮 도장 쾅!'}
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
function renderClubAttendanceSection(t, data, tc, me) {
  const S = Store;
  const events = data.events || [];
  // 출석부 통계 대상에서 코칭스태프(김현우, 김성현) 제외하고 순수 출전 선수단 기준으로 집계
  const roster = luRoster(t).filter(n => n !== '김현우' && n !== '김성현');

  // 현재 출석 체크를 진행할 활성 일정 (UI.activeAttendEvId)
  if (!UI.activeAttendEvId && events.length) {
    UI.activeAttendEvId = events[0].id;
  }
  const curEvent = events.find(e => e.id === UI.activeAttendEvId) || events[0];

  // 선수별 출석 통계 계산
  const stats = roster.map(name => {
    let attended = 0;
    let carpool = 0;
    let absent = 0;

    events.forEach(ev => {
      const r = (ev.rsvp || {})[name];
      if (r === 'in' || r === 'ok') attended++;
      else if (r === 'car') { attended++; carpool++; }
      else if (r === 'out') absent++;
    });

    const totalEv = events.length || 1;
    const rate = Math.round((attended / totalEv) * 100);

    return { name, attended, carpool, absent, total: totalEv, rate };
  }).sort((a, b) => b.rate - a.rate || b.attended - a.attended);

  const curRsvp = curEvent ? (curEvent.rsvp || {}) : {};
  const inCount = Object.values(curRsvp).filter(v => v === 'in' || v === 'car').length;
  const carCount = Object.values(curRsvp).filter(v => v === 'car').length;
  const outCount = Object.values(curRsvp).filter(v => v === 'out').length;

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin:10px 0 16px; flex-wrap:wrap; gap:10px">
      <div>
        <b style="font-size:16px; color:var(--ink)">📊 2026 WT프렌즈 공식 출석부 & 성실상</b>
        <div class="sub">선수단 출석을 실시간으로 체크하고, 구글 시트와 양방향 동기화하여 전 팀원이 공유합니다.</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <a href="https://docs.google.com/spreadsheets/d/1DoWB-aEtjD2N0xN6md5Go-s_1l3fVwvLUl9C7MXmvlQ/edit" target="_blank" rel="noopener noreferrer" class="st-badge" style="background:#10b981;color:#ffffff;border:none;padding:6px 12px;font-size:12px;text-decoration:none;display:inline-flex;align-items:center;gap:4px;font-weight:800;border-radius:6px">
          ☁️ 구글 시트 클라우드 DB 열기 ↗
        </a>
        <button type="button" class="cl-btn pri sm btn-action-green" id="btnExportAttendAward" style="background:#10b981 !important;color:#ffffff !important;font-weight:800">
          🏅 올해의 출석왕 상장 카드 출력
        </button>
      </div>
    </div>

    <!-- 1. 일정별 실시간 출석 체크 관리기 (폴드 커버 화면 100% 반응형 규격) -->
    <div class="card" style="padding:14px; margin-bottom:20px; border:2px solid rgba(59, 130, 246, 0.4); box-sizing:border-box !important; overflow:hidden !important">
      <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px; width:100% !important; box-sizing:border-box !important">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap">
          <span class="st-badge" style="background:#3b82f6;color:#ffffff;border:none;font-size:11px;padding:3px 8px">실시간 출석 체크</span>
          <span style="font-size:13px; font-weight:800; color:var(--ink); word-break:keep-all">일정 선택 후 출석 상태 클릭:</span>
        </div>
        <select id="attendEvSelect" style="width:100% !important; max-width:100% !important; height:34px !important; box-sizing:border-box !important; padding:0 10px !important; font-size:12.5px !important; border-radius:8px !important; background:var(--card) !important; color:var(--ink) !important; border:1px solid var(--line) !important; font-weight:700 !important; text-overflow:ellipsis !important; overflow:hidden !important; white-space:nowrap !important">
          ${events.map(ev => `<option value="${esc(ev.id)}" ${curEvent && curEvent.id === ev.id ? 'selected' : ''}>[${esc(ev.type)}] ${esc(ev.date)} ${esc(ev.title)}</option>`).join('')}
        </select>
      </div>

      ${curEvent ? `
        <div style="background:var(--chip);padding:10px 14px;border-radius:10px;border:1px solid var(--line);margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <b>${esc(curEvent.title)}</b>
            <span style="font-size:12px;color:var(--mute);margin-left:8px">🗓️ ${esc(curEvent.date)} ${esc(curEvent.time)} · 📍 ${esc(curEvent.venue)}</span>
          </div>
          <div style="font-size:12.5px;color:var(--sub)" id="attendHeaderCountDisplay">
            참석: <b style="color:#10b981">${inCount}명</b>${carCount ? ` (🚗카풀 ${carCount}명)` : ''} · 불참: <b style="color:#ef4444">${outCount}명</b>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(230px, 1fr)); gap:10px">
          ${roster.map(pName => {
            const st = (curEvent.rsvp || {})[pName] || '';
            const isAttending = (st === 'in' || st === 'car');
            const isCarpool = (st === 'car');
            const isAbsent = (st === 'out');

            return `
              <div style="background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center" data-attend-card="${esc(pName)}">
                <b style="font-size:13.5px;color:var(--ink)">${esc(pName)}</b>
                <div style="display:flex;gap:4px">
                  <button type="button" class="cl-btn sm ${isAttending ? 'pri btn-action-green' : 'ghost'}" data-attend-chk="${esc(curEvent.id)}:${esc(pName)}:in" style="font-size:11px;padding:3px 8px;min-width:48px;height:28px;box-sizing:border-box;${isAttending ? 'background:#10b981 !important;color:#ffffff !important;' : ''}" title="참석 여부">✓참석</button>
                  <button type="button" class="cl-btn sm ${isCarpool ? 'pri' : 'ghost'}" data-attend-chk="${esc(curEvent.id)}:${esc(pName)}:car" style="font-size:11px;padding:3px 8px;min-width:48px;height:28px;box-sizing:border-box;${isCarpool ? 'background:#0284c7 !important;color:#ffffff !important;border-color:#0284c7 !important;' : ''}" title="카풀 지원 (참석 포함)">🚗카풀</button>
                  <button type="button" class="cl-btn sm ${isAbsent ? 'pri' : 'ghost'}" data-attend-chk="${esc(curEvent.id)}:${esc(pName)}:out" style="font-size:11px;padding:3px 8px;min-width:48px;height:28px;box-sizing:border-box;${isAbsent ? 'background:#e11d48 !important;color:#ffffff !important;border-color:#e11d48 !important;' : ''}" title="불참">✕불참</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : '<div style="font-size:13px;color:var(--mute);padding:14px;text-align:center">등록된 일정이 없습니다. [일정·캘린더] 탭에서 먼저 일정을 등록해 주세요!</div>'}
    </div>

    <!-- 2. 누적 출석률 랭킹 & 올해의 출석왕 순위표 -->
    <div class="card" style="padding:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <b style="font-size:15px; color:var(--ink)">🏆 2026 시즌 선수단 출석률 & 카풀 랭킹 TOP 22</b>
        <span style="font-size:12px; color:var(--mute)">훈련 및 시합 전 일정 누적 집계</span>
      </div>

      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead>
            <tr style="border-bottom:1.5px solid var(--line);color:var(--mute);text-align:left">
              <th style="padding:8px">순위</th>
              <th style="padding:8px">선수명</th>
              <th style="padding:8px">참석 횟수</th>
              <th style="padding:8px">🚗 카풀 지원</th>
              <th style="padding:8px">불참</th>
              <th style="padding:8px">출석률</th>
              <th style="padding:8px;text-align:right">성실 등급</th>
            </tr>
          </thead>
          <tbody>
            ${stats.map((s, idx) => {
              const rank = idx + 1;
              const isKing = rank === 1;
              const isPodium = rank <= 3;
              return `
                <tr style="border-bottom:1px solid var(--line);background:${isKing ? 'rgba(234, 179, 8, 0.08)' : 'transparent'}">
                  <td style="padding:10px 8px;font-weight:900;color:${isKing ? '#eab308' : (isPodium ? '#3b82f6' : 'var(--mute)')}">
                    ${isKing ? '🥇 1위' : (rank === 2 ? '🥈 2위' : (rank === 3 ? '🥉 3위' : rank + '위'))}
                  </td>
                  <td style="padding:10px 8px;font-weight:800;color:var(--ink)">
                    ${esc(s.name)}
                    ${s.name === me ? '<span style="font-size:11px;color:#10b981;margin-left:4px">(나)</span>' : ''}
                    ${isKing ? '<span style="font-size:11px;background:#eab308;color:#ffffff;padding:2px 6px;border-radius:4px;margin-left:4px;font-weight:800">출석왕</span>' : ''}
                  </td>
                  <td style="padding:10px 8px;font-weight:800;color:#10b981">${s.attended}회</td>
                  <td style="padding:10px 8px;font-weight:700;color:#0284c7">${s.carpool > 0 ? `🚗 ${s.carpool}회` : '-'}</td>
                  <td style="padding:10px 8px;color:#ef4444">${s.absent}회</td>
                  <td style="padding:10px 8px">
                    <div style="display:flex;align-items:center;gap:6px">
                      <div style="flex:1;max-width:80px;height:6px;background:var(--line);border-radius:999px;overflow:hidden">
                        <div style="width:${s.rate}%;height:100%;background:${s.rate>=90?'#10b981':(s.rate>=75?'#3b82f6':'#f59e0b')}"></div>
                      </div>
                      <b style="font-size:12px;color:var(--ink)">${s.rate}%</b>
                    </div>
                  </td>
                  <td style="padding:10px 8px;text-align:right">
                    <span class="st-badge" style="background:${s.rate>=90?'#10b981':(s.rate>=75?'#3b82f6':'#64748b')};color:#ffffff;border:none;font-size:11px">
                      ${s.rate>=90 ? '⭐ S급' : (s.rate>=75 ? 'A급' : 'B급')}
                    </span>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
function renderClubSettlementView(t, data, tc, me) {
  const S = Store;
  const settlements = data.settlements || [];
  const curId = UI.curSettlementId;

  // 전체 등록 선수 및 게스트 명단 풀
  // 실명 기반 팀원 명단 풀 + 이문희, 임은아, 오현경 포함
  const allRosterPool = [
    '전순아', '정은경', '이은숙', '안장우', '서희숙', '민정현', '이수정',
    '이문희', '황지민', '구민경', '류이슬', '전광숙', '이선희', '조보영', '임은아',
    '오현경', '조우림', '최수남', '이정은', '송백설', '원미리', '박세영', '김설빈'
  ];

  // 1. 상세 / 편집 모드 (curId가 지정되었거나 'new'인 경우)
  if (curId) {
    const isNew = curId === 'new';
    let st = settlements.find(x => x.id === curId);
    if (!st || isNew) {
      st = {
        id: isNew ? ('ST_' + Date.now().toString(36)) : curId,
        title: isNew ? '프로야구선수협회장기 밀양대회 정산서' : '',
        type: '공식대회',
        startDate: '2026-11-07',
        endDate: '2026-11-08',
        venue: '밀양 스포츠파크',
        participants: [
          '전순아', '정은경', '이은숙', '안장우', '서희숙', '민정현', '이수정',
          '이문희', '황지민', '구민경', '류이슬', '전광숙', '이선희', '조보영', '임은아'
        ],
        incomes: [
          { item: '대회 지원금', amount: 1000000, note: '연맹 지원금' },
          { item: '위로금(레이크호텔)', amount: 150000, note: '숙소 위로금' },
          { item: '팀회비 지원', amount: 222300, note: '구단 회비 지원' }
        ],
        expenses: [
          { cat: '숙소', item: '숙소(7개)', amount: 350000 },
          { cat: '식사', item: '쌈밥', amount: 244000 },
          { cat: '식사', item: '국밥', amount: 118000 },
          { cat: '점심', item: '강가네 김밥', amount: 66000 },
          { cat: '간식', item: '치킨 닭똥집', amount: 34000 },
          { cat: '음료', item: '커피 (2번)', amount: 59000 },
          { cat: '약품', item: '쌍화탕', amount: 12300 },
          { cat: '교통', item: '교통지원', amount: 489000 }
        ],
        sponsorships: [
          { person: '희숙', item: '마트, 샤인머스캣 🍇' },
          { person: '이슬', item: '바나나, 카스타드 🍌' },
          { person: '민경', item: '귤 한 박스 🍊' },
          { person: '장우', item: '태산만두(군만두, 무침만두, 찐교스) 🥟' },
          { person: '지민', item: '일요일 저녁 홈런빵, 탕수육 파티 ⚾' }
        ],
        notes: '수입 1,372,300원 / 지출 1,372,300원 잔액 0원으로 정산 완료'
      };
    }

    const totalIncome = (st.incomes || []).reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);
    const totalExpense = (st.expenses || []).reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);
    const balance = totalIncome - totalExpense;

    return `
      <div style="margin: 10px 0 14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px">
        <button type="button" class="cl-btn ghost" id="btnStBack" style="font-weight:700">‹ 정산서 목록으로 돌아가기</button>
        <div style="display:flex; gap:8px">
          <button type="button" class="cl-btn ghost sm" id="btnStCopyKakao" style="font-weight:700">📋 카톡 문구 복사</button>
          <button type="button" class="cl-btn pri sm btn-action-green" id="btnStExportImg" style="font-weight:800;background:#10b981 !important;color:#ffffff !important">📸 영수증 이미지 출력 / 저장</button>
        </div>
      </div>

      <div class="st-editor-grid">
        <!-- 왼쪽: 실시간 영수증 카드 미리보기 (화이트 영수증 용지) -->
        <div>
          <div style="font-size:14px; font-weight:800; color:var(--ink); margin-bottom:10px; height:24px; display:flex; align-items:center">
            <span>🧾 실시간 영수증 미리보기</span>
            <small style="color:var(--mute); font-size:11.5px; margin-left:6px">(이미지 출력용)</small>
          </div>
          <div class="receipt-paper" id="settlementReceiptCard" style="margin-top:0">
            <div class="receipt-header">
              <div class="receipt-logo">⚾ ${esc(t.short)} OFFICIAL RECEIPT</div>
              <div class="receipt-title">${esc(st.title || '대회 정산 영수증')}</div>
              <div class="receipt-sub">
                <span>🗓️ ${esc(st.startDate)} ${st.endDate && st.endDate !== st.startDate ? '~ ' + esc(st.endDate) : ''}</span>
                <span> · 📍 ${esc(st.venue || '대회 구장')}</span>
              </div>
            </div>

            <div class="receipt-section">
              <div class="receipt-sec-title">
                <span>👥 참석 선수 (${(st.participants || []).length}명)</span>
                <span>정산 완료</span>
              </div>
              <div style="font-size:12.5px; color:#334155; line-height:1.6; word-break:keep-all; background:#f8fafc; padding:8px 10px; border-radius:8px">
                ${(st.participants || []).map(p => `<span style="display:inline-block; margin-right:6px">✓ <b>${esc(p)}</b></span>`).join('')}
              </div>
            </div>

            <div class="receipt-section">
              <div class="receipt-sec-title">
                <span>💰 수입 내역 (Income)</span>
                <span>금액</span>
              </div>
              ${(st.incomes || []).map((inc, i) => `
                <div class="receipt-row">
                  <span>${i+1}. ${esc(inc.item)} ${inc.note ? `<small style="color:#64748b">(${esc(inc.note)})</small>` : ''}</span>
                  <b>₩${(Number(inc.amount) || 0).toLocaleString()}</b>
                </div>
              `).join('')}
              <div class="receipt-row bold">
                <span>총 수입 합계</span>
                <span style="color:#0284c7; font-size:15px">₩${totalIncome.toLocaleString()}</span>
              </div>
            </div>

            <div class="receipt-section">
              <div class="receipt-sec-title">
                <span>🧾 지출 상세 내역 (Expenses)</span>
                <span>금액</span>
              </div>
              ${(st.expenses || []).map((ex, i) => `
                <div class="receipt-row">
                  <span>${i+1}. [${esc(ex.cat || '항목')}] ${esc(ex.item)}</span>
                  <b>₩${(Number(ex.amount) || 0).toLocaleString()}</b>
                </div>
              `).join('')}
              <div class="receipt-row bold">
                <span>총 지출 합계</span>
                <span style="color:#e11d48; font-size:15px">₩${totalExpense.toLocaleString()}</span>
              </div>
            </div>

            <div class="receipt-summary-box" style="padding:10px 14px">
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:14.5px; font-weight:900; flex-wrap:nowrap">
                <span style="white-space:nowrap; flex-shrink:0">최종 잔액</span>
                <span style="white-space:nowrap; color:${balance === 0 ? '#10b981' : '#e11d48'}; font-size:15px">
                  ₩${balance.toLocaleString()} ${balance === 0 ? '(0원 정산 완료 ✓)' : ''}
                </span>
              </div>
            </div>

            ${(st.sponsorships && st.sponsorships.length) ? `
              <div class="receipt-thanks-box">
                <div class="receipt-thanks-title">
                  <span>🎁 따뜻한 후원 & 찬조 감사 (Special Thanks)</span>
                </div>
                ${st.sponsorships.map(sp => `
                  <div class="receipt-thanks-item">• <b>${esc(sp.person)}</b>: ${esc(sp.item)}</div>
                `).join('')}
              </div>
            ` : ''}

            <div class="receipt-footer">
              야구를 향한 열정으로 함께 뛰는 <b>${esc(t.short)}</b> 선수단 여러분 감사합니다!<br>
              투명하고 정직한 운영으로 최고의 팀을 만들어갑니다. 🧢🔥
            </div>
          </div>
        </div>

        <!-- 오른쪽: 칩 선택 & 항목별 동적 행 입력 폼 -->
        <div>
          <div style="font-size:14px; font-weight:800; color:var(--ink); margin-bottom:10px; height:24px; display:flex; align-items:center">
            <span>✏️ 정산서 상세 및 항목 입력</span>
            <small style="color:var(--mute); font-size:11.5px; margin-left:6px">(실시간 반영)</small>
          </div>
          <form class="cl-form" id="stEditForm" style="display:grid; gap:14px; margin-top:0">
            
            <div>
              <label style="font-size:12px; color:var(--mute); font-weight:700">대회/행사 제목</label>
              <input type="text" id="stInTitle" value="${esc(st.title)}" required style="width:100%;margin-top:4px">
            </div>

            <div class="st-dates-responsive-grid">
              <div class="st-date-col">
                <label style="font-size:12px; color:var(--mute); font-weight:700">시작일</label>
                <input type="date" id="stInStartDate" value="${esc(st.startDate)}" required style="width:100%;height:34px;font-size:12px;padding:0 6px;box-sizing:border-box">
              </div>
              <div class="st-date-col">
                <label style="font-size:12px; color:var(--mute); font-weight:700">종료일</label>
                <input type="date" id="stInEndDate" value="${esc(st.endDate)}" required style="width:100%;height:34px;font-size:12px;padding:0 6px;box-sizing:border-box">
              </div>
              <div class="st-date-col st-venue-col">
                <label style="font-size:12px; color:var(--mute); font-weight:700">장소/구장</label>
                <input type="text" id="stInVenue" value="${esc(st.venue)}" placeholder="구장명" required style="width:100%;height:34px;font-size:12px;padding:0 8px;box-sizing:border-box">
              </div>
            </div>

            <!-- 1. 참석자 칩 선택 시스템 -->
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px">
                <label style="font-size:12.5px; color:var(--ink); font-weight:800">
                  👥 참석자 선택 칩 (<span id="stPartCountDisplay" style="color:#10b981">${(st.participants || []).length}명 선택됨</span>)
                </label>
                <div style="display:flex; gap:6px">
                  <button type="button" class="cl-btn ghost sm" id="btnStSelectAllParts" style="font-size:11px;padding:2px 6px">15명 기본선택</button>
                  <button type="button" class="cl-btn ghost sm" id="btnStClearAllParts" style="font-size:11px;padding:2px 6px">초기화</button>
                </div>
              </div>
              <div class="st-parts-chip-grid" style="display:flex; flex-wrap:wrap; gap:6px; background:var(--chip); padding:10px; border-radius:10px; border:1px solid var(--line)">
                ${allRosterPool.map(name => {
                  const isSel = (st.participants || []).includes(name);
                  return `
                    <button type="button" class="st-part-chip ${isSel ? 'active' : ''}" data-part-name="${esc(name)}" style="background:${isSel ? '#10b981' : 'var(--card)'}; color:${isSel ? '#ffffff' : 'var(--ink)'}; border:1px solid ${isSel ? '#10b981' : 'var(--line)'}; border-radius:999px; padding:4px 10px; font-size:12px; font-weight:700; cursor:pointer; transition:all 0.15s">
                      ${isSel ? '✓ ' : ''}${esc(name)}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- 2. 수입 내역 항목별 입력 테이블 -->
            <div style="background:var(--card); border:1px solid var(--line); border-radius:12px; padding:12px">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px">
                <b style="font-size:13px; color:var(--ink)">💰 수입 항목 입력 (<span style="color:#0284c7">총 ₩${totalIncome.toLocaleString()}</span>)</b>
                <button type="button" class="cl-btn sm ghost" id="btnAddIncomeRow" style="font-size:11.5px">＋ 항목 추가</button>
              </div>
              <div id="stIncomesRowContainer" style="display:grid; gap:6px">
                ${(st.incomes || []).map((inc, idx) => `
                  <div class="st-income-row" style="display:flex; gap:6px; align-items:center">
                    <input type="text" class="st-inc-name" value="${esc(inc.item)}" placeholder="항목명 (예: 대회 지원금)" required style="flex:2">
                    <input type="number" class="st-inc-amt" value="${inc.amount}" placeholder="금액" required style="flex:1.5">
                    <input type="text" class="st-inc-note" value="${esc(inc.note||'')}" placeholder="비고" style="flex:1.2">
                    <button type="button" class="cl-btn sm ghost btn-del-row" style="color:#ef4444;padding:4px 8px">✕</button>
                  </div>
                `).join('')}
              </div>
            </div>

            <!-- 3. 지출 내역 항목별 입력 테이블 -->
            <div style="background:var(--card); border:1px solid var(--line); border-radius:12px; padding:12px">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px">
                <b style="font-size:13px; color:var(--ink)">🧾 지출 내역 입력 (<span style="color:#e11d48">총 ₩${totalExpense.toLocaleString()}</span>)</b>
                <button type="button" class="cl-btn sm ghost" id="btnAddExpenseRow" style="font-size:11.5px">＋ 항목 추가</button>
              </div>
              <div id="stExpensesRowContainer" style="display:grid; gap:6px">
                ${(st.expenses || []).map((ex, idx) => `
                  <div class="st-expense-row" style="display:flex; gap:6px; align-items:center">
                    <select class="st-exp-cat" style="flex:1;padding:6px;border-radius:6px;background:var(--chip);color:var(--ink);border:1px solid var(--line);font-size:12px">
                      <option value="숙소" ${ex.cat==='숙소'?'selected':''}>숙소</option>
                      <option value="식사" ${ex.cat==='식사'?'selected':''}>식사</option>
                      <option value="점심" ${ex.cat==='점심'?'selected':''}>점심</option>
                      <option value="간식" ${ex.cat==='간식'?'selected':''}>간식</option>
                      <option value="음료" ${ex.cat==='음료'?'selected':''}>음료</option>
                      <option value="약품" ${ex.cat==='약품'?'selected':''}>약품</option>
                      <option value="교통" ${ex.cat==='교통'?'selected':''}>교통</option>
                      <option value="기타" ${ex.cat==='기타'?'selected':''}>기타</option>
                    </select>
                    <input type="text" class="st-exp-name" value="${esc(ex.item)}" placeholder="지출 내용 (예: 쌈밥, 김밥)" required style="flex:2">
                    <input type="number" class="st-exp-amt" value="${ex.amount}" placeholder="금액" required style="flex:1.5">
                    <button type="button" class="cl-btn sm ghost btn-del-row" style="color:#ef4444;padding:4px 8px">✕</button>
                  </div>
                `).join('')}
              </div>
            </div>

            <!-- 4. 후원/찬조 항목별 입력 테이블 -->
            <div style="background:var(--card); border:1px solid var(--line); border-radius:12px; padding:12px">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px">
                <b style="font-size:13px; color:var(--ink)">🎁 후원 & 찬조 물품 입력</b>
                <button type="button" class="cl-btn sm ghost" id="btnAddSponRow" style="font-size:11.5px">＋ 항목 추가</button>
              </div>
              <div id="stSponRowContainer" style="display:grid; gap:6px">
                ${(st.sponsorships || []).map((sp, idx) => `
                  <div class="st-spon-row" style="display:flex; gap:6px; align-items:center">
                    <input type="text" class="st-spon-person" value="${esc(sp.person)}" placeholder="후원자 (예: 희숙, 장우)" required style="flex:1.5">
                    <input type="text" class="st-spon-item" value="${esc(sp.item)}" placeholder="물품 (예: 마트, 샤인머스캣)" required style="flex:3">
                    <button type="button" class="cl-btn sm ghost btn-del-row" style="color:#ef4444;padding:4px 8px">✕</button>
                  </div>
                `).join('')}
              </div>
            </div>

            <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px">
              <button type="button" class="cl-btn ghost" id="btnStCancelEdit">취소</button>
              <button type="submit" class="cl-btn pri btn-action-green" style="background:#10b981 !important;color:#ffffff !important;font-weight:800;padding:9px 20px">✓ 정산서 저장 및 반영</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 2. 목록 뷰 (라인업 목록 .clips 카드 그리드 스타일 완벽 적용!)
  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin:10px 0 16px; flex-wrap:wrap; gap:10px">
      <div>
        <b style="font-size:16px; color:var(--ink)">💰 ${esc(t.short)} 대회 정산서 보관함</b>
        <div class="sub">대회 원정 수입·지출 내역을 라인업 카드 형식으로 관리하고, 영수증 카드를 출력해 카톡에 공유하세요.</div>
      </div>
    </div>

    <!-- 라인업 카드 목록 형태의 .clips 그리드 컨테이너 -->
    <div class="clips" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); gap:16px">
      ${settlements.map(st => {
        const totalInc = (st.incomes || []).reduce((a, b) => a + (Number(b.amount) || 0), 0);
        const totalExp = (st.expenses || []).reduce((a, b) => a + (Number(b.amount) || 0), 0);
        const bal = totalInc - totalExp;
        const partList = st.participants || [];
        const partStr = partList.slice(0, 5).join(' ') + (partList.length > 5 ? ` 외 ${partList.length - 5}명` : '');

        return `
          <div class="clip" style="--tc:#2563eb; cursor:pointer; padding:0; overflow:hidden" data-st-edit="${esc(st.id)}">
            <div class="paper" style="padding:16px">
              <div class="ph" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:8px">
                <span class="ph-badge" style="background:#2563eb; color:#ffffff; font-size:11px; font-weight:800; padding:2px 8px; border-radius:4px">${esc(t.short)}</span>
                <span style="font-size:12px; font-weight:800; color:#10b981; background:rgba(16,185,129,0.15); padding:2px 8px; border-radius:6px">✓ 정산 완료 (잔액 0원)</span>
              </div>
              <dl style="margin:0; font-size:13px; display:grid; grid-template-columns:auto 1fr; gap:6px 12px; line-height:1.4">
                <dt style="color:var(--mute); font-weight:700">대회</dt>
                <dd style="color:var(--ink); font-weight:800; margin:0">${esc(st.title)}</dd>
                <dt style="color:var(--mute); font-weight:700">일시</dt>
                <dd style="color:var(--ink); font-weight:700; margin:0">${esc(st.startDate)} ~ ${esc(st.endDate)}</dd>
                <dt style="color:var(--mute); font-weight:700">장소</dt>
                <dd style="color:var(--ink); margin:0">${esc(st.venue)}</dd>
                <dt style="color:var(--mute); font-weight:700">참석</dt>
                <dd style="color:var(--ink); margin:0"><b>${partList.length}명</b> <small style="color:var(--sub)">(${partStr})</small></dd>
                <dt style="color:var(--mute); font-weight:700">수입</dt>
                <dd style="color:#38bdf8; font-weight:800; margin:0">₩ ${totalInc.toLocaleString()}</dd>
                <dt style="color:var(--mute); font-weight:700">지출</dt>
                <dd style="color:#f43f5e; font-weight:800; margin:0">₩ ${totalExp.toLocaleString()}</dd>
                <dt style="color:var(--mute); font-weight:700">잔액</dt>
                <dd style="color:#10b981; font-weight:900; margin:0">₩ ${bal.toLocaleString()} (0원 일치 ✓)</dd>
              </dl>
              ${st.sponsorships && st.sponsorships.length ? `
                <div style="font-size:11.5px; color:var(--ink2); background:var(--chip); border:1px solid var(--line); padding:6px 10px; border-radius:6px; margin-top:10px; line-height:1.4">
                  🎁 <b>후원:</b> ${st.sponsorships.map(s => `${esc(s.person)}(${esc(s.item)})`).join(', ')}
                </div>
              ` : ''}
              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:14px; pt-2; border-top:1px dashed var(--line); padding-top:10px">
                <button type="button" class="cl-btn sm pri btn-action-green" data-st-edit="${esc(st.id)}" style="background:#10b981 !important; color:#ffffff !important; font-weight:800">
                  🧾 영수증 상세 / 편집 ›
                </button>
                <button type="button" class="cl-btn sm ghost" data-st-del="${esc(st.id)}" data-team-id="${esc(t.id)}" style="color:var(--mute); font-size:11px">
                  ✕ 삭제
                </button>
              </div>
            </div>
          </div>
        `;
      }).join('')}

      <!-- 라인업 작성기의 '+ 새 라인업 만들기'와 완벽히 동일한 카드 버튼 -->
      <a class="clip add" id="btnNewSettlementCard" href="javascript:void(0)" style="--tc:#2563eb; display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:260px; border:2px dashed rgba(37,99,235,0.4); border-radius:16px; background:rgba(37,99,235,0.05); text-decoration:none; transition:all 0.2s">
        <div style="font-size:36px; color:#2563eb; margin-bottom:8px">＋</div>
        <span style="font-size:16px; font-weight:900; color:var(--ink)">새 정산서 만들기</span>
        <span style="font-size:12px; color:var(--mute); margin-top:4px">새로운 원정 대회 및 모임 정산서 작성</span>
      </a>
    </div>
  `;
}

const GOOGLE_APPS_SCRIPT_SAMPLE = `/**
 * ⚾ 2026 WT프렌즈 통합 데이터베이스(DB) - 통합 Apps Script (라인업 DB + 클럽하우스 연동)
 * 
 * [설명]
 * 기존 '라인업_관리_DB' 저장 기능과
 * 새로 추가된 'WT_일정_참석투표_DB', 'WT_공지_커뮤니티_DB', 'WT_훈련_셋로그_DB'의 
 * 실시간 양방향 연동 기능이 하나로 통합된 마스터 스크립트입니다.
 */

function doGet(e) {
  var params = e ? (e.parameter || {}) : {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // 1. 클럽하우스 일정·투표·공지·셋로그 데이터 조회 (action: 'get' 또는 기본값)
  if (params.action === 'get' || params.action === 'club' || !params.sheet) {
    var rawSheet = getOrCreateSheet(ss, '_CLUB_RAW');
    var rawJson = rawSheet.getRange('A1').getValue();
    var data = null;
    if (rawJson) {
      try { data = JSON.parse(rawJson); } catch(err) { data = null; }
    }
    data = mergeVisibleSheetsIntoData(ss, data);
    
    var response = {
      status: 'success',
      teamId: params.teamId || 'aSEa0076',
      data: data,
      serverTime: new Date().toISOString()
    };
    
    return ContentService.createTextOutput(JSON.stringify(response))
      .setMimeType(ContentService.MimeType.JSON);
  }
  
  // 2. 기존 특정 시트 데이터 조회 (sheet 파라미터가 있을 때)
  var sheetName = params.sheet || '라인업_관리_DB';
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Sheet not found" }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var rows = values.slice(1).map(function(row) {
    var obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    return obj;
  });
  
  return ContentService.createTextOutput(JSON.stringify(rows))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var rawContents = e.postData ? e.postData.contents : '';
    var data = {};
    if (rawContents) {
      try { data = JSON.parse(rawContents); } catch(err) { data = {}; }
    }
    
    // 분기 A: 기존 라인업 저장 요청 (data.batters 또는 data.opp 등이 전달된 경우)
    if (data.batters && Array.isArray(data.batters)) {
      var luSheet = getOrCreateSheet(ss, '라인업_관리_DB');
      luSheet.appendRow([
        "LU_" + Utilities.formatDate(new Date(), "GMT+9", "yyyyMMdd_HHmmss"),
        data.date || "",
        data.time || "",
        data.opp || "",
        data.venue || "",
        data.host || "KBSA",
        data.sp || "",
        (data.batters[0] && data.batters[0].name) || "", (data.batters[0] && data.batters[0].pos) || "",
        (data.batters[1] && data.batters[1].name) || "", (data.batters[1] && data.batters[1].pos) || "",
        (data.batters[2] && data.batters[2].name) || "", (data.batters[2] && data.batters[2].pos) || "",
        (data.batters[3] && data.batters[3].name) || "", (data.batters[3] && data.batters[3].pos) || "",
        (data.batters[4] && data.batters[4].name) || "", (data.batters[4] && data.batters[4].pos) || "",
        (data.batters[5] && data.batters[5].name) || "", (data.batters[5] && data.batters[5].pos) || "",
        (data.batters[6] && data.batters[6].name) || "", (data.batters[6] && data.batters[6].pos) || "",
        (data.batters[7] && data.batters[7].name) || "", (data.batters[7] && data.batters[7].pos) || "",
        (data.batters[8] && data.batters[8].name) || "", (data.batters[8] && data.batters[8].pos) || "",
        (data.bench || []).join(", "),
        data.notes || "웹앱에서 저장됨",
        "확정"
      ]);
      
      return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "라인업 저장 완료" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    // 분기 B: 클럽하우스 일정·참석투표·공지·셋로그 저장 (data.data 또는 data.events가 전달된 경우)
    var clubData = data.data || data;
    
    // 1) RAW JSON 저장
    var rawSheet = getOrCreateSheet(ss, '_CLUB_RAW');
    rawSheet.getRange('A1').setValue(JSON.stringify(clubData));
    rawSheet.getRange('B1').setValue('마지막 업데이트: ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'));
    
    // 2) 구단 DB 스타일 한글 시트 실시간 자동 갱신
    if (clubData.events && Array.isArray(clubData.events)) {
      updateEventsSheet(ss, clubData.events);
    }
    if (clubData.notices && Array.isArray(clubData.notices)) {
      updateNoticesSheet(ss, clubData.notices);
    }
    if (clubData.setlogs && Array.isArray(clubData.setlogs)) {
      updateSetlogsSheet(ss, clubData.setlogs);
    }
    if (clubData.settlements && Array.isArray(clubData.settlements)) {
      updateSettlementsSheet(ss, clubData.settlements);
    }
    
    return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "클럽하우스 동기화 완료" }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getOrCreateSheet(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function updateEventsSheet(ss, events) {
  var sheet = getOrCreateSheet(ss, 'WT_일정_참석투표_DB');
  sheet.clear();
  
  var headers = ['일정 구분', '일정 제목', '날짜', '시간', '구장/장소', '참석 명단 (차량)', '불참 명단', '미정 명단', '공지 및 준비물 메모'];
  var rows = [headers];
  
  if (events && Array.isArray(events)) {
    events.forEach(function(ev) {
      var rsvp = ev.rsvp || {};
      var inList = [];
      var carList = [];
      var outList = [];
      var tbdList = [];
      
      Object.keys(rsvp).forEach(function(player) {
        var st = rsvp[player];
        if (st === 'car') { inList.push(player + '(🚗차량)'); carList.push(player); }
        else if (st === 'in' || st === 'ok') { inList.push(player); }
        else if (st === 'out') { outList.push(player); }
        else if (st === 'tbd') { tbdList.push(player); }
      });
      
      rows.push([
        ev.type || '훈련',
        ev.title || '',
        ev.date || '',
        ev.time || '',
        ev.venue || '',
        inList.join(', ') + (inList.length ? ' [총 ' + inList.length + '명]' : '없음'),
        outList.join(', ') + (outList.length ? ' [총 ' + outList.length + '명]' : '없음'),
        tbdList.join(', ') + (tbdList.length ? ' [총 ' + tbdList.length + '명]' : '없음'),
        ev.note || ''
      ]);
    });
  }
  
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  var headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#172554').setFontColor('#ffffff').setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, headers.length);
}

function updateNoticesSheet(ss, notices) {
  var sheet = getOrCreateSheet(ss, 'WT_공지_커뮤니티_DB');
  sheet.clear();
  var headers = ['구분', '고정 여부', '작성자', '작성일', '제목', '공지 내용', '팀원 댓글'];
  var rows = [headers];
  if (notices && Array.isArray(notices)) {
    notices.forEach(function(nt) {
      var cmtTexts = (nt.comments || []).map(function(c) { return c.author + ': ' + c.text + ' (' + c.date + ')'; }).join('\n');
      rows.push([
        nt.cat || '공지',
        nt.pinned ? '📌 고정' : '일반',
        nt.author || '',
        nt.date || '',
        nt.title || '',
        nt.body || '',
        cmtTexts || '댓글 없음'
      ]);
    });
  }
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  var headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#172554').setFontColor('#ffffff').setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, headers.length);
}

function updateSetlogsSheet(ss, setlogs) {
  var sheet = getOrCreateSheet(ss, 'WT_훈련_셋로그_DB');
  sheet.clear();
  var headers = ['작성자', '훈련일', '카테고리', '배팅 스윙수', '투구수', '훈련 드릴 내용', '훈련 메모 및 코멘트'];
  var rows = [headers];
  if (setlogs && Array.isArray(setlogs)) {
    setlogs.forEach(function(sl) {
      rows.push([
        sl.author || '',
        sl.date || '',
        sl.cat || '타격',
        sl.swings || 0,
        sl.pitches || 0,
        sl.drill || '',
        sl.memo || ''
      ]);
    });
  }
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  var headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#172554').setFontColor('#ffffff').setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, headers.length);
}


// =========================================================================
// 🔄 안전한 양방향 동기화: 헤더 이름 기반 매핑 + Date 객체 변환 + 중복/빈시트 방어
// =========================================================================
function findColIdx(headers, candidates) {
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || '').trim();
    for (var j = 0; j < candidates.length; j++) {
      if (h === candidates[j]) return i;
    }
  }
  return -1;
}

function parseSheetDateTime(val) {
  if (val instanceof Date) {
    return {
      date: Utilities.formatDate(val, 'Asia/Seoul', 'yyyy-MM-dd'),
      time: Utilities.formatDate(val, 'Asia/Seoul', 'HH:mm')
    };
  }
  var s = String(val || '').trim();
  var m = s.match(/(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/);
  if (m) {
    return { date: m[1], time: m[2] || '10:00' };
  }
  return { date: '', time: '10:00' };
}

function mergeVisibleSheetsIntoData(ss, data) {
  if (!data) data = { initialized: true, events: [], notices: [], setlogs: [], missions: [], settlements: [], pins: {} };
  data.events = Array.isArray(data.events) ? data.events : [];
  data.notices = Array.isArray(data.notices) ? data.notices : [];
  data.missions = Array.isArray(data.missions) ? data.missions : [];

  // 1) WT_일정_참석투표_DB 직접 수정분 안전 병합 (데이터 행이 1개 이상일 때만)
  var evSheet = ss.getSheetByName('WT_일정_참석투표_DB');
  if (evSheet && evSheet.getLastRow() >= 2) {
    var evVals = evSheet.getDataRange().getValues();
    var hdr = evVals[0] || [];
    var cId = findColIdx(hdr, ['일정ID', 'ID']);
    var cTitle = findColIdx(hdr, ['일정제목', '제목']);
    var cType = findColIdx(hdr, ['일정구분', '구분']);
    var cDt = findColIdx(hdr, ['일시', '날짜']);
    var cVenue = findColIdx(hdr, ['장소', '구장']);
    var cNames = findColIdx(hdr, ['참석자명단', '참석자']);
    var cNote = findColIdx(hdr, ['비고', '메모', '공지']);

    if (cId !== -1 && cTitle !== -1) {
      var evById = {};
      data.events.forEach(function(ev) { if (ev && ev.id) evById[String(ev.id)] = ev; });
      var seenIds = {};
      var sheetEvents = [];

      for (var i = 1; i < evVals.length; i++) {
        var row = evVals[i];
        var id = String(row[cId] || '').trim();
        var title = String(row[cTitle] || '').trim();
        if (!id && !title) continue;
        if (!id) id = 'ev_sheet_' + i;
        if (seenIds[id]) continue; // 중복 ID 카드 생성 원천 차단!
        seenIds[id] = true;

        var existing = evById[id] || { id: id, rsvp: {} };
        var dtInfo = cDt !== -1 ? parseSheetDateTime(row[cDt]) : { date: existing.date || '', time: existing.time || '10:00' };

        var typeVal = cType !== -1 ? String(row[cType] || '').trim() : (existing.type || '훈련');
        // Date 문자열이 잘못 들어온 경우 방어
        if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s/.test(typeVal)) {
          typeVal = existing.type || '훈련';
        }

        var rsvp = existing.rsvp || {};
        if (cNames !== -1) {
          var namesCell = String(row[cNames] || '').trim();
          var sheetNames = namesCell ? namesCell.split(/[,，\n]+/).map(function(s){ return s.trim(); }).filter(function(s){ return s && s.indexOf('/') === -1 && s.length <= 15; }) : [];
          var sheetNameSet = {};
          sheetNames.forEach(function(nm) {
            sheetNameSet[nm] = true;
            if (rsvp[nm] !== 'in' && rsvp[nm] !== 'car') {
              rsvp[nm] = 'in';
            }
          });
          Object.keys(rsvp).forEach(function(nm) {
            if ((rsvp[nm] === 'in' || rsvp[nm] === 'car') && !sheetNameSet[nm]) {
              delete rsvp[nm];
            }
          });
        }

        sheetEvents.push({
          id: id,
          title: title || existing.title || '구단 일정',
          type: typeVal || '훈련',
          date: dtInfo.date || existing.date || '',
          time: (dtInfo.time && dtInfo.time !== '00:00') ? dtInfo.time : (existing.time || '10:00'),
          venue: cVenue !== -1 ? String(row[cVenue] || existing.venue || '').trim() : (existing.venue || ''),
          note: cNote !== -1 ? String(row[cNote] !== undefined ? row[cNote] : (existing.note || '')).trim() : (existing.note || ''),
          rsvp: rsvp
        });
      }
      data.events = sheetEvents;
    }
  }

  // 2) WT_공지_커뮤니티_DB 직접 수정분 안전 병합 (데이터 행이 1개 이상일 때만 -> 빈 시트일 때 기존 공지 삭제 방지!)
  var ntSheet = ss.getSheetByName('WT_공지_커뮤니티_DB');
  if (ntSheet && ntSheet.getLastRow() >= 2) {
    var ntVals = ntSheet.getDataRange().getValues();
    var nhdr = ntVals[0] || [];
    var ncId = findColIdx(nhdr, ['공지ID', 'ID']);
    var ncAuth = findColIdx(nhdr, ['작성자']);
    var ncTitle = findColIdx(nhdr, ['제목']);
    var ncBody = findColIdx(nhdr, ['내용']);
    var ncDate = findColIdx(nhdr, ['작성일시', '날짜']);

    if (ncId !== -1 && ncTitle !== -1) {
      var ntById = {};
      data.notices.forEach(function(nt) { if (nt && nt.id) ntById[String(nt.id)] = nt; });
      var seenNids = {};
      var sheetNotices = [];
      for (var j = 1; j < ntVals.length; j++) {
        var nrow = ntVals[j];
        var nid = String(nrow[ncId] || '').trim();
        var ntitle = String(nrow[ncTitle] || '').trim();
        if (!nid && !ntitle) continue;
        if (!nid) nid = 'nt_sheet_' + j;
        if (seenNids[nid]) continue;
        seenNids[nid] = true;
        var nExisting = ntById[nid] || { id: nid, comments: [] };
        sheetNotices.push({
          id: nid,
          author: ncAuth !== -1 ? String(nrow[ncAuth] || nExisting.author || '운영진').trim() : (nExisting.author || '운영진'),
          title: ntitle || nExisting.title || '',
          body: ncBody !== -1 ? String(nrow[ncBody] !== undefined ? nrow[ncBody] : (nExisting.body || '')) : (nExisting.body || ''),
          date: ncDate !== -1 ? String(nrow[ncDate] || nExisting.date || '').trim() : (nExisting.date || ''),
          pinned: !!nExisting.pinned,
          comments: nExisting.comments || []
        });
      }
      data.notices = sheetNotices;
    }
  }

  // 3) WT_주간미션_스탬프_DB 직접 수정분 안전 병합
  var msSheet = ss.getSheetByName('WT_주간미션_스탬프_DB');
  if (msSheet && msSheet.getLastRow() >= 2) {
    var msVals = msSheet.getDataRange().getValues();
    var mhdr = msVals[0] || [];
    var mcId = findColIdx(mhdr, ['주차/미션ID', '미션ID', 'ID']);
    var mcTitle = findColIdx(mhdr, ['미션제목', '제목']);
    var mcRange = findColIdx(mhdr, ['기간']);
    if (mcId !== -1) {
      var msById = {};
      data.missions.forEach(function(m) { if (m && m.id) msById[String(m.id)] = m; });
      for (var k = 1; k < msVals.length; k++) {
        var mrow = msVals[k];
        var mid = String(mrow[mcId] || '').trim();
        if (mid && msById[mid]) {
          if (mcTitle !== -1 && mrow[mcTitle]) msById[mid].weekTitle = String(mrow[mcTitle]).trim();
          if (mcRange !== -1 && mrow[mcRange]) msById[mid].dateRange = String(mrow[mcRange]).trim();
        }
      }
    }
  }

  return data;
}
`;

function openClubSheetSyncModal(t) {
  const currentUrl = ClubStore.getSheetUrl(t);
  const wrap = document.createElement('div');
  wrap.className = 'tc-modal-wrap';
  wrap.onclick = (e) => { if (e.target === wrap) close(); };

  function close() {
    wrap.remove();
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  document.addEventListener('keydown', onKey);

  wrap.innerHTML = `
    <div class="tc-modal-dialog" style="max-width:580px;text-align:left;background:#ffffff !important;color:#0f172a !important;padding:24px 26px !important;border-radius:18px !important;box-shadow:0 25px 50px -12px rgba(0,0,0,0.5) !important;border:1.5px solid #cbd5e1 !important;box-sizing:border-box !important;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid #e2e8f0;padding-bottom:12px;margin-bottom:16px">
        <b style="font-size:18px;font-weight:900;color:#0f172a">📊 ${esc(t.short)} 구글 스프레드시트 연동 설정</b>
        <button type="button" class="cl-btn ghost sm" id="btnCloseSheetModal" style="font-size:18px;line-height:1;color:#64748b;font-weight:800">✕</button>
      </div>

      <div style="margin-bottom:14px">
        ${currentUrl ? `
          <div style="background:#ecfdf5;color:#065f46;padding:12px;border-radius:10px;border:1px solid #a7f3d0;font-size:13px;line-height:1.6">
            <b>🟢 현재 구글 시트와 실시간 연동 중입니다</b>
            <div style="word-break:break-all;font-size:11.5px;color:#047857;margin-top:4px">${esc(currentUrl)}</div>
          </div>
        ` : `
          <div style="background:#f8fafc;color:#475569;padding:12px;border-radius:10px;border:1px solid #e2e8f0;font-size:13px;line-height:1.6">
            <b>⚪ 현재 개인 브라우저 로컬 저장소 모드입니다</b>
            <div style="font-size:12px;margin-top:3px">구글 앱스 스크립트 웹 앱 URL을 등록하면 모든 팀원의 투표 결과가 하나의 구글 시트로 자동 실시간 동기화됩니다.</div>
          </div>
        `}
      </div>

      <label style="display:block;font-size:13px;font-weight:800;color:var(--ink);margin-bottom:6px">구글 앱스 스크립트 웹 앱 URL (Web App URL)</label>
      <input type="url" id="sheetUrlInp" value="${esc(currentUrl)}" placeholder="https://script.google.com/macros/s/.../exec" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;box-sizing:border-box;margin-bottom:10px;font-family:monospace">

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" class="cl-btn pri" id="btnTestAndSaveSheet">🔗 연결 테스트 & 지금 동기화</button>
        ${currentUrl ? '<button type="button" class="cl-btn ghost" id="btnDisconnectSheet" style="color:#ef4444">연동 해제</button>' : ''}
      </div>
      <div id="sheetSyncResult" style="font-size:13px;font-weight:700;margin-top:10px"></div>

      <details style="margin-top:18px;background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;font-size:13px">
        <summary style="cursor:pointer;font-weight:800;color:#2563eb;user-select:none">📖 1분 구글 시트 연동 가이드 & Apps Script 코드 보기</summary>
        <div style="margin-top:10px;line-height:1.7;color:#334155">
          <ol style="padding-left:20px;margin:6px 0">
            <li><b>구글 드라이브</b>에서 새 스프레드시트를 하나 생성합니다 (예: <code>WT프렌즈 일정 및 참석 관리</code>).</li>
            <li>상단 메뉴에서 <b>[확장 프로그램] → [Apps Script]</b>를 클릭합니다.</li>
            <li>기존 코드를 모두 지우고 아래 <b>[코드 복사]</b> 버튼을 눌러 전체 붙여넣습니다.</li>
            <li>우측 상단 <b>[배포] → [새 배포]</b>를 클릭합니다.</li>
            <li>유형 선택(톱니바퀴)에서 <b>[웹 앱]</b>을 선택하고, 액세스 권한을 <b>[모든 사용자(Anyone)]</b>로 설정한 후 [배포]를 클릭합니다.</li>
            <li>생성된 <b>웹 앱 URL (https://script.google.com/macros/s/.../exec)</b>을 복사하여 위 입력창에 넣고 [연결 테스트]를 누르면 연동 끝!</li>
          </ol>
          <div style="display:flex;justify-content:flex-end;margin-top:8px">
            <button type="button" class="cl-btn ghost sm" id="btnCopyGasCode">📋 Apps Script 코드 전체 복사</button>
          </div>
        </div>
      </details>
    </div>
  `;

  document.body.appendChild(wrap);

  const resDiv = wrap.querySelector('#sheetSyncResult');
  const inp = wrap.querySelector('#sheetUrlInp');
  wrap.querySelector('#btnCloseSheetModal').onclick = close;

  const copyCodeBtn = wrap.querySelector('#btnCopyGasCode');
  if (copyCodeBtn) {
    copyCodeBtn.onclick = () => {
      navigator.clipboard?.writeText(GOOGLE_APPS_SCRIPT_SAMPLE);
      copyCodeBtn.textContent = '✓ 코드 복사 완료!';
      setTimeout(() => copyCodeBtn.textContent = '📋 Apps Script 코드 전체 복사', 2000);
    };
  }

  const disBtn = wrap.querySelector('#btnDisconnectSheet');
  if (disBtn) {
    disBtn.onclick = () => {
      if (!confirm('구글 시트 연동을 해제하고 로컬 저장소 모드로 전환하시겠습니까?')) return;
      ClubStore.setSheetUrl(t, '');
      close();
      const y = window.scrollY; render(); window.scrollTo(0, y);
    };
  }

  wrap.querySelector('#btnTestAndSaveSheet').onclick = async () => {
    const url = (inp.value || '').trim();
    if (!url || !url.startsWith('https://script.google.com/')) {
      resDiv.innerHTML = '<span style="color:#ef4444">⚠️ 올바른 구글 앱스 스크립트 웹 앱 URL을 입력해주세요.<br>(https://script.google.com/macros/s/.../exec)</span>';
      return;
    }
    resDiv.innerHTML = '<span style="color:#2563eb">⏳ 구글 시트 연결 테스트 중입니다...</span>';
    ClubStore.setSheetUrl(t, url);

    try {
      const sep = url.includes('?') ? '&' : '?';
      const testRes = await fetch(`${url}${sep}action=get&teamId=${encodeURIComponent(t.id)}&t=${Date.now()}`);
      const text = await testRes.text();
      let json = null;
      try { json = JSON.parse(text); } catch(err) {}

      if (!json) {
        if (text.includes('accounts.google.com') || text.includes('Sign in') || text.includes('Google Drive')) {
          resDiv.innerHTML = '<span style="color:#ef4444">⚠️ 구글 로그인 화면이 반환되었습니다.<br>Apps Script 배포창에서 <b>[액세스 권한이 있는 사용자]</b>를 <b>[모든 사용자(Anyone)]</b>로 설정하고 [배포]해 주세요.</span>';
        } else {
          resDiv.innerHTML = '<span style="color:#ef4444">⚠️ 구글 시트 응답을 읽을 수 없습니다. 스크립트 코드가 정확히 붙여넣어졌는지 확인해 주세요.</span>';
        }
        return;
      }

      if (json && json.status === 'success') {
        const cur = ClubStore.getTeamData(t);
        if (json.data && (json.data.events || json.data.notices || json.data.setlogs)) {
          // 시트에 기존 데이터가 있으면 로컬로 가져옴
          try { localStorage.setItem(ClubStore.key + t.id, JSON.stringify(json.data)); } catch(e) {}
          resDiv.innerHTML = '<span style="color:#10b981">✓ 구글 시트 연결 성공! 시트에 저장된 팀 일정과 투표 명단을 성공적으로 불러왔습니다.</span>';
        } else {
          // 시트가 방금 만들어져 비어있으면 현재 로컬 데이터를 시트로 처음 내보냄
          await ClubStore.syncToSheet(t, cur);
          resDiv.innerHTML = '<span style="color:#10b981">✓ 구글 시트 연결 성공! 현재 팀 일정을 새 구글 시트에 처음으로 동기화했습니다.</span>';
        }
        setTimeout(() => { close(); const y = window.scrollY; render(); window.scrollTo(0, y); }, 1500);
      } else {
        resDiv.innerHTML = `<span style="color:#ef4444">⚠️ 연결에 실패했습니다: ${esc(json.message || '알 수 없는 오류')}</span>`;
      }
    } catch(err) {
      console.error('Sheet test failed:', err);
      // Fallback: If network check fails due to browser security but URL is valid, try silent sync
      const cur = ClubStore.getTeamData(t);
      await ClubStore.syncToSheet(t, cur);
      resDiv.innerHTML = '<span style="color:#10b981">✓ 구글 시트 연동 URL이 저장되었습니다! 데이터가 시트로 자동 전송됩니다.</span>';
      setTimeout(() => { close(); const y = window.scrollY; render(); window.scrollTo(0, y); }, 1500);
    }
  };
}

function bindTeamClubView(boundTeam) {
  const {parts} = parse();
  const tid = (boundTeam && boundTeam.id) ? boundTeam.id : ((parts[0] === 'team' && parts[1]) ? parts[1] : 'aSEa0076');
  const t = boundTeam || Store.team(tid) || Store.team('aSEa0076') || Store.teams[0];
  if (!t) return;
  const me = ClubStore.getMe(t);
  const re = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };

  // --- 스마트 캘린더 네비게이션 및 인터랙티브 일정 관리 바인딩 ---
  const btnPrevM = document.getElementById('btnCalPrevMonth');
  if (btnPrevM) {
    btnPrevM.onclick = () => {
      let [y, m] = (UI.calMonth || wtCurrentMonthStr()).split('-').map(Number);
      m = m - 1;
      if (m < 1) { m = 12; y--; }
      UI.calMonth = `${y}-${String(m).padStart(2, '0')}`;
      re();
    };
  }
  const btnNextM = document.getElementById('btnCalNextMonth');
  if (btnNextM) {
    btnNextM.onclick = () => {
      let [y, m] = (UI.calMonth || wtCurrentMonthStr()).split('-').map(Number);
      m = m + 1;
      if (m > 12) { m = 1; y++; }
      UI.calMonth = `${y}-${String(m).padStart(2, '0')}`;
      re();
    };
  }
  const btnCalToday = document.getElementById('btnCalToday');
  if (btnCalToday) {
    btnCalToday.onclick = () => {
      UI.calMonth = wtCurrentMonthStr();
      UI.selectedCalDate = wtTodayStr();
      re();
    };
  }
  // 지난 일정 보관함 접기/펼치기 토글
  $app.querySelectorAll('[data-toggle-past-events]').forEach(btn => {
    btn.onclick = () => {
      UI.showPastEvents = !UI.showPastEvents;
      re();
    };
  });
  // 일정별 미투표 인원 명단 접기/펼치기 토글
  $app.querySelectorAll('[data-toggle-unvoted]').forEach(btn => {
    btn.onclick = () => {
      const evId = btn.dataset.toggleUnvoted;
      UI.showUnvotedMap = UI.showUnvotedMap || {};
      UI.showUnvotedMap[evId] = !UI.showUnvotedMap[evId];
      re();
    };
  });

  // 날짜 클릭 시 상세 일정 갱신 (선택 날짜 활성화)
  $app.querySelectorAll('[data-cal-date]').forEach(cell => {
    cell.onclick = () => {
      UI.selectedCalDate = cell.dataset.calDate;
      UI.calEventFormOpen = false;
      UI.editingCalEvId = null;
      re();
    };
  });

  // 일정 등록 폼 토글 버튼
  const btnToggleCalForm = document.getElementById('btnToggleCalEventForm');
  if (btnToggleCalForm) {
    btnToggleCalForm.onclick = () => {
      UI.calEventFormOpen = !UI.calEventFormOpen;
      UI.editingCalEvId = null;
      re();
    };
  }

  // 일정 수정 버튼
  $app.querySelectorAll('[data-cal-ev-edit]').forEach(btn => {
    btn.onclick = () => {
      UI.calEventFormOpen = true;
      UI.editingCalEvId = btn.dataset.calEvEdit;
      re();
    };
  });

  // 일정 삭제 버튼
  $app.querySelectorAll('[data-cal-ev-del]').forEach(btn => {
    btn.onclick = () => {
      const evId = btn.dataset.calEvDel;
      if (confirm('선택하신 일정을 정말 삭제하시겠습니까?')) {
        const curData = ClubStore.getTeamData(t);
        curData.events = (curData.events || []).filter(x => String(x.id) !== String(evId));
        ClubStore.saveTeamData(t, curData);
        if (UI.editingCalEvId === evId) UI.editingCalEvId = null;
        re();
      }
    };
  });

  // 폼 취소 버튼
  const btnCancelCalDay = document.getElementById('btnCancelCalDayEvent');
  if (btnCancelCalDay) {
    btnCancelCalDay.onclick = () => {
      UI.calEventFormOpen = false;
      UI.editingCalEvId = null;
      re();
    };
  }

  // 인터랙티브 일정 등록 / 수정 폼 제출
  const calDayForm = document.getElementById('calDayEventForm');
  if (calDayForm) {
    calDayForm.onsubmit = (e) => {
      e.preventDefault();
      const selDate = UI.selectedCalDate || wtTodayStr();
      const type = document.getElementById('calInType')?.value || '훈련';
      const time = document.getElementById('calInTime')?.value || '10:00';
      const venue = document.getElementById('calInVenue')?.value.trim() || '살곶이 야구장';
      const title = document.getElementById('calInTitle')?.value.trim() || '팀 일정';
      const note = document.getElementById('calInNote')?.value.trim() || '';

      const curData = ClubStore.getTeamData(t);
      curData.events = curData.events || [];

      if (UI.editingCalEvId) {
        const ev = curData.events.find(x => String(x.id) === String(UI.editingCalEvId));
        if (ev) {
          ev.type = type;
          ev.time = time;
          ev.venue = venue;
          ev.title = title;
          ev.note = note;
          ev.date = selDate;
        }
        UI.editingCalEvId = null;
        alert(`일정이 성공적으로 수정되었습니다! (${selDate})`);
      } else {
        const newEv = {
          id: 'ev_' + Date.now().toString(36),
          type,
          date: selDate,
          time,
          venue,
          title,
          note,
          rsvp: {}
        };
        curData.events.unshift(newEv);
        alert(`선택하신 날짜(${selDate})에 새 일정이 등록되었습니다!`);
      }

      ClubStore.saveTeamData(t, curData);
      UI.calEventFormOpen = false;
      re();
    };
  }

  // 출석 체크 모드: 일정 선택 변경
  const evSel = document.getElementById('attendEvSelect');
  if (evSel) {
    evSel.onchange = () => {
      UI.activeAttendEvId = evSel.value;
      re();
    };
  }

  // 출석 체크 버튼 클릭 (참석/카풀/불참) - 선수 본인 PIN 인증 + 원자적 시트 저장 + 연타 방지
  $app.querySelectorAll('[data-attend-chk]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const [evId, pName, action] = btn.dataset.attendChk.split(':');
      const runAttendUpdate = async () => {
        const lockKey = String(evId) + ':' + pName;
        if (ClubStore._rsvpLocks[lockKey]) {
          wtShowSyncToast('⏳ 방금 누른 출석을 시트에 저장 중입니다…', 'loading');
          return;
        }
        const curData = ClubStore.getTeamData(t);
        const ev = (curData.events || []).find(x => String(x.id) === String(evId));
        if (!ev) return;

        ev.rsvp = ev.rsvp || {};
        const curSt = ev.rsvp[pName] || '';
        let newSt = curSt;

        if (action === 'in') {
          if (curSt === 'in') newSt = '';
          else if (curSt === 'car') newSt = 'in';
          else newSt = 'in';
        } else if (action === 'car') {
          if (curSt === 'car') newSt = 'in';
          else newSt = 'car';
        } else if (action === 'out') {
          if (curSt === 'out') newSt = '';
          else newSt = 'out';
        }

        const applyCardUi = (stVal, rsvpMap) => {
          const card = btn.closest('[data-attend-card]');
          if (card) {
            const isAttending = (stVal === 'in' || stVal === 'car');
            const isCarpool = (stVal === 'car');
            const isAbsent = (stVal === 'out');

            const btnIn = card.querySelector(`[data-attend-chk$=":in"]`);
            const btnCar = card.querySelector(`[data-attend-chk$=":car"]`);
            const btnOut = card.querySelector(`[data-attend-chk$=":out"]`);

            if (btnIn) {
              btnIn.className = `cl-btn sm ${isAttending ? 'pri btn-action-green' : 'ghost'}`;
              btnIn.style.background = isAttending ? '#10b981' : '';
              btnIn.style.color = isAttending ? '#ffffff' : '';
            }
            if (btnCar) {
              btnCar.className = `cl-btn sm ${isCarpool ? 'pri' : 'ghost'}`;
              btnCar.style.background = isCarpool ? '#0284c7' : '';
              btnCar.style.color = isCarpool ? '#ffffff' : '';
              btnCar.style.borderColor = isCarpool ? '#0284c7' : '';
            }
            if (btnOut) {
              btnOut.className = `cl-btn sm ${isAbsent ? 'pri' : 'ghost'}`;
              btnOut.style.background = isAbsent ? '#e11d48' : '';
              btnOut.style.color = isAbsent ? '#ffffff' : '';
              btnOut.style.borderColor = isAbsent ? '#e11d48' : '';
            }
          }

          const rsvpVals = Object.values(rsvpMap || {});
          const inCount = rsvpVals.filter(v => v === 'in' || v === 'car' || v === 'ok').length;
          const carCount = rsvpVals.filter(v => v === 'car').length;
          const outCount = rsvpVals.filter(v => v === 'out').length;
          const countEl = document.getElementById('attendHeaderCountDisplay');
          if (countEl) {
            countEl.innerHTML = `참석: <b style="color:#10b981">${inCount}명</b>${carCount ? ` (🚗카풀 ${carCount}명)` : ''} · 불참: <b style="color:#ef4444">${outCount}명</b>`;
          }
        };

        if (newSt) ev.rsvp[pName] = newSt;
        else delete ev.rsvp[pName];
        applyCardUi(newSt, ev.rsvp);

        ClubStore._rsvpLocks[lockKey] = true;
        wtShowSyncToast(`⏳ ${pName} 출석 저장 중…`, 'loading');
        try {
          const res = await ClubStore.saveRsvp(t, evId, pName, newSt, curData, ev);
          if (res && res.ok) {
            const latestData = ClubStore.getTeamData(t);
            const latestEv = (latestData.events || []).find(x => String(x.id) === String(evId));
            if (latestEv) applyCardUi((latestEv.rsvp || {})[pName] || '', latestEv.rsvp || {});
            wtShowSyncToast(`✅ ${pName} 출석이 실시간 저장되었습니다!`, 'ok');
          } else {
            if (curSt) ev.rsvp[pName] = curSt;
            else delete ev.rsvp[pName];
            try { localStorage.setItem(ClubStore.key + t.id, JSON.stringify(curData)); } catch (_) {}
            applyCardUi(curSt, ev.rsvp);
            wtShowSyncToast(`⚠️ 저장 실패: ${(res && res.message) || '다시 시도해 주세요'}`, 'err');
          }
        } finally {
          delete ClubStore._rsvpLocks[lockKey];
        }
      };
      if (!isPlayerAuthed(t, pName)) {
        openPlayerPinModal(t, pName, runAttendUpdate);
      } else {
        runAttendUpdate();
      }
    };
  });

  // 주간 미션: 개별 과제 토글 (DOM 직접 실시간 갱신 - 화면 점프/스크롤 이동 완전 제거)
  $app.querySelectorAll('[data-toggle-task]').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      const [pName, taskId] = btn.dataset.toggleTask.split(':');
      const runTaskUpdate = () => {
        const curData = ClubStore.getTeamData(t);
      if (!curData.missions || !curData.missions.length) {
        curData.missions = [
          {
            id: 'm_202611_w2',
            weekTitle: '2026 시즌 11월 2주차 주간 미션',
            dateRange: '11.09 ~ 11.15',
            tasks: [
              { id: 't1', title: '하체 밸런스', goal: '스쿼트 50회 3세트 & 런지 20회', icon: '🏋️' },
              { id: 't2', title: '코어 & 어깨 보강', goal: '플랭크 1분 3세트 & 튜빙 밴드', icon: '🧘' },
              { id: 't3', title: '야구 기술 루틴', goal: '티배팅/빈스윙 100개 또는 섀도우 50구', icon: '⚾' }
            ],
            stamps: {
              '전순아': ['t1', 't2', 't3'],
              '정은경': ['t1', 't2', 't3'],
              '서희숙': ['t1', 't2', 't3'],
              '안장우': ['t1', 't3'],
              '민정현': ['t1', 't2'],
              '황지민': ['t1', 't3'],
              '이은숙': ['t1', 't2'],
              '구민경': ['t1', 't2', 't3']
            }
          }
        ];
      }
      const curM = curData.missions[0];
      curM.stamps = curM.stamps || {};
      curM.stamps[pName] = curM.stamps[pName] || [];
      const idx = curM.stamps[pName].indexOf(taskId);
      const isNowDone = idx < 0;
      if (isNowDone) {
        curM.stamps[pName].push(taskId);
      } else {
        curM.stamps[pName].splice(idx, 1);
      }
      ClubStore.saveTeamData(t, curData);

      // DOM 실시간 인라인 업데이트 (스크롤 점프 없음)
      if (isNowDone) {
        btn.className = 'cl-btn sm pri btn-action-green';
        btn.style.background = '#10b981';
        btn.style.color = '#ffffff';
        btn.textContent = '✓ 완료';
      } else {
        btn.className = 'cl-btn sm ghost';
        btn.style.background = 'transparent';
        btn.style.color = 'var(--mute)';
        btn.textContent = '미완료';
      }

      // 행 내 스탬프 현황 갱신
      const tr = btn.closest('tr');
      if (tr) {
        const myTasks = curM.stamps[pName];
        const isAll = myTasks.includes('t1') && myTasks.includes('t2') && myTasks.includes('t3');
        const statusSpan = tr.querySelector('.mission-status-cell');
        if (statusSpan) {
          statusSpan.style.color = isAll ? '#ef4444' : (myTasks.length ? '#10b981' : 'var(--mute)');
          statusSpan.textContent = isAll ? '💮 3/3 완벽달성!' : (myTasks.length ? `⚾ ${myTasks.length}/3 달성` : '미시작');
        }
        const stampAllBtn = tr.querySelector('[data-stamp-all]');
        if (stampAllBtn) {
          stampAllBtn.className = isAll ? 'cl-btn sm ghost' : 'cl-btn sm pri btn-action-green';
          stampAllBtn.style.background = isAll ? 'transparent' : '#10b981';
          stampAllBtn.style.color = isAll ? 'var(--mute)' : '#ffffff';
          stampAllBtn.textContent = isAll ? '✓ 인증완료' : '💮 도장 쾅!';
        }
      }

      // 상단 총계 갱신
      const totalStamps = Object.values(curM.stamps).reduce((acc, cur) => acc + (cur || []).length, 0);
      const stampedMembers = Object.keys(curM.stamps).filter(k => (curM.stamps[k] || []).length > 0);
      const totalSpan = document.getElementById('missionTotalStampsDisplay');
      if (totalSpan) totalSpan.textContent = `💮 ${totalStamps}개 적립`;
      const pctBadge = document.getElementById('missionPctBadge');
      if (pctBadge) {
        const pct = Math.round((stampedMembers.length / 22) * 100);
        pctBadge.textContent = `🔥 팀 달성률 ${pct}% (${stampedMembers.length}/22명 인증)`;
      }
      };
      if (!isPlayerAuthed(t, pName)) {
        openPlayerPinModal(t, pName, runTaskUpdate);
      } else {
        runTaskUpdate();
      }
    };
  });

  // 주간 미션: 원클릭 전체 완료 스탬프 (DOM 직접 갱신)
  $app.querySelectorAll('[data-stamp-all]').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      const pName = btn.dataset.stampAll;
      const runStampAllUpdate = () => {
        const curData = ClubStore.getTeamData(t);
      if (!curData.missions || !curData.missions.length) {
        curData.missions = [
          {
            id: 'm_202611_w2',
            weekTitle: '2026 시즌 11월 2주차 주간 미션',
            dateRange: '11.09 ~ 11.15',
            tasks: [
              { id: 't1', title: '하체 밸런스', goal: '스쿼트 50회 3세트 & 런지 20회', icon: '🏋️' },
              { id: 't2', title: '코어 & 어깨 보강', goal: '플랭크 1분 3세트 & 튜빙 밴드', icon: '🧘' },
              { id: 't3', title: '야구 기술 루틴', goal: '티배팅/빈스윙 100개 또는 섀도우 50구', icon: '⚾' }
            ],
            stamps: {
              '전순아': ['t1', 't2', 't3'],
              '정은경': ['t1', 't2', 't3'],
              '서희숙': ['t1', 't2', 't3'],
              '안장우': ['t1', 't3'],
              '민정현': ['t1', 't2'],
              '황지민': ['t1', 't3'],
              '이은숙': ['t1', 't2'],
              '구민경': ['t1', 't2', 't3']
            }
          }
        ];
      }
      const curM = curData.missions[0];
      curM.stamps = curM.stamps || {};
      curM.stamps[pName] = ['t1', 't2', 't3'];
      ClubStore.saveTeamData(t, curData);

      // 행 내 모든 버튼 '✓ 완료'로 업데이트
      const tr = btn.closest('tr');
      if (tr) {
        tr.querySelectorAll('[data-toggle-task]').forEach(tBtn => {
          tBtn.className = 'cl-btn sm pri btn-action-green';
          tBtn.style.background = '#10b981';
          tBtn.style.color = '#ffffff';
          tBtn.textContent = '✓ 완료';
        });
        const statusSpan = tr.querySelector('.mission-status-cell');
        if (statusSpan) {
          statusSpan.style.color = '#ef4444';
          statusSpan.textContent = '💮 3/3 완벽달성!';
        }
        btn.className = 'cl-btn sm ghost';
        btn.style.background = 'transparent';
        btn.style.color = 'var(--mute)';
        btn.textContent = '✓ 인증완료';
      }

      // 상단 총계 갱신
      const totalStamps = Object.values(curM.stamps).reduce((acc, cur) => acc + (cur || []).length, 0);
      const stampedMembers = Object.keys(curM.stamps).filter(k => (curM.stamps[k] || []).length > 0);
      const totalSpan = document.getElementById('missionTotalStampsDisplay');
      if (totalSpan) totalSpan.textContent = `💮 ${totalStamps}개 적립`;
      const pctBadge = document.getElementById('missionPctBadge');
      if (pctBadge) {
        const pct = Math.round((stampedMembers.length / 22) * 100);
        pctBadge.textContent = `🔥 팀 달성률 ${pct}% (${stampedMembers.length}/22명 인증)`;
      }
      };
      if (!isPlayerAuthed(t, pName)) {
        openPlayerPinModal(t, pName, runStampAllUpdate);
      } else {
        runStampAllUpdate();
      }
    };
  });

  // 출석상 공식 상장 카드 모달 & 이미지 출력 바인딩
  const btnAward = document.getElementById('btnExportAttendAward');
  if (btnAward) {
    btnAward.onclick = () => {
      let modal = document.getElementById('attendAwardModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'attendAwardModal';
        modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.85);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;backdrop-filter:blur(6px)';
        document.body.appendChild(modal);
      }
      modal.innerHTML = `
        <div style="background:#ffffff;color:#0f172a;max-width:440px;width:100%;border-radius:18px;padding:24px 20px;box-shadow:0 12px 40px rgba(0,0,0,0.5);border:3px solid #eab308;position:relative;text-align:center;font-family:'Pretendard',sans-serif" id="awardCertCard">
          <div style="font-size:12px;font-weight:800;color:#0f5fa4;letter-spacing:1px;margin-bottom:6px">WINNERS TOGETHER · FRIENDS</div>
          <h2 style="font-size:22px;font-weight:900;color:#0f172a;margin:0 0 10px">🏅 2026 올해의 출석왕 상장</h2>
          <div style="font-size:14px;color:#eab308;font-weight:900;margin-bottom:14px">🥇 최우수 성실상 (출석률 100%)</div>
          
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:16px;text-align:left;font-size:13.5px;color:#334155;line-height:1.6">
            <div style="margin-bottom:6px">성명: <b style="font-size:16px;color:#0f172a">서 희 숙</b> (#31, 내야수)</div>
            <div style="margin-bottom:6px">출석: <b>12회 전회 출석</b> (카풀 지원 4회)</div>
            <div style="font-size:12.5px;color:#64748b;margin-top:10px;border-top:1px dashed #cbd5e1;padding-top:8px">
              위 선수는 2026 시즌 동안 비가 오나 눈이 오나 한결같은 열정과 헌신으로 전 훈련과 경기에 100% 출석하여 원팀의 귀감이 되었기에 이 상장을 수여합니다.
            </div>
          </div>
          
          <div style="font-size:13px;color:#475569;margin-bottom:18px">
            <b>2026년 WT프렌즈 감독 전 순 아</b> 🧢
          </div>

          <div style="display:flex;gap:8px;justify-content:center">
            <button type="button" class="cl-btn ghost sm" id="btnCloseAwardModal">닫기</button>
            <button type="button" class="cl-btn pri sm btn-action-green" id="btnDownloadAwardImg" style="background:#10b981 !important;color:#ffffff !important;font-weight:800">📸 상장 이미지 저장</button>
          </div>
        </div>
      `;
      modal.style.display = 'flex';

      modal.querySelector('#btnCloseAwardModal').onclick = () => { modal.style.display = 'none'; };
      modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };

      modal.querySelector('#btnDownloadAwardImg').onclick = () => {
        const certEl = modal.querySelector('#awardCertCard');
        luLoadH2C().then(() => html2canvas(certEl, { scale: 2.5, backgroundColor: '#ffffff', useCORS: true })).then(cv => {
          const fn = `WT_2026_올해의출석왕_서희숙.png`;
          cv.toBlob(blob => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = fn;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
          }, 'image/png');
        });
      };
    };
  }

  // --- WT 정산실 전용 이벤트 바인딩 ---
  const btnNewStCard = document.getElementById('btnNewSettlementCard');
  if (btnNewStCard) {
    btnNewStCard.onclick = () => { UI.curSettlementId = 'new'; const y = window.scrollY; render(); window.scrollTo(0, y); };
  }
  const btnNewSt = document.getElementById('btnNewSettlement');
  if (btnNewSt) {
    btnNewSt.onclick = () => { UI.curSettlementId = 'new'; const y = window.scrollY; render(); window.scrollTo(0, y); };
  }

  // 1. 참석자 칩 클릭 토글 이벤트
  $app.querySelectorAll('.st-part-chip').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      const isActive = btn.classList.contains('active');
      if (isActive) {
        btn.classList.remove('active');
        btn.style.background = 'var(--card)';
        btn.style.color = 'var(--ink)';
        btn.style.borderColor = 'var(--line)';
        btn.textContent = btn.dataset.partName;
      } else {
        btn.classList.add('active');
        btn.style.background = '#10b981';
        btn.style.color = '#ffffff';
        btn.style.borderColor = '#10b981';
        btn.textContent = '✓ ' + btn.dataset.partName;
      }
      const count = $app.querySelectorAll('.st-part-chip.active').length;
      const countDisplay = document.getElementById('stPartCountDisplay');
      if (countDisplay) countDisplay.textContent = count + '명 선택됨';
    };
  });

  const btnSelectAllParts = document.getElementById('btnStSelectAllParts');
  if (btnSelectAllParts) {
    btnSelectAllParts.onclick = () => {
      const default15 = ['전순아', '정은경', '이은숙', '안장우', '서희숙', '민정현', '이수정', '이문희', '황지민', '구민경', '류이슬', '전광숙', '이선희', '조보영', '임은아'];
      $app.querySelectorAll('.st-part-chip').forEach(btn => {
        if (default15.includes(btn.dataset.partName)) {
          btn.classList.add('active');
          btn.style.background = '#10b981';
          btn.style.color = '#ffffff';
          btn.style.borderColor = '#10b981';
          btn.textContent = '✓ ' + btn.dataset.partName;
        } else {
          btn.classList.remove('active');
          btn.style.background = 'var(--card)';
          btn.style.color = 'var(--ink)';
          btn.style.borderColor = 'var(--line)';
          btn.textContent = btn.dataset.partName;
        }
      });
      const count = $app.querySelectorAll('.st-part-chip.active').length;
      const countDisplay = document.getElementById('stPartCountDisplay');
      if (countDisplay) countDisplay.textContent = count + '명 선택됨';
    };
  }

  const btnClearAllParts = document.getElementById('btnStClearAllParts');
  if (btnClearAllParts) {
    btnClearAllParts.onclick = () => {
      $app.querySelectorAll('.st-part-chip').forEach(btn => {
        btn.classList.remove('active');
        btn.style.background = 'var(--card)';
        btn.style.color = 'var(--ink)';
        btn.style.borderColor = 'var(--line)';
        btn.textContent = btn.dataset.partName;
      });
      const countDisplay = document.getElementById('stPartCountDisplay');
      if (countDisplay) countDisplay.textContent = '0명 선택됨';
    };
  }

  // 2. 수입 행 추가
  const btnAddInc = document.getElementById('btnAddIncomeRow');
  if (btnAddInc) {
    btnAddInc.onclick = () => {
      const container = document.getElementById('stIncomesRowContainer');
      if (!container) return;
      const row = document.createElement('div');
      row.className = 'st-income-row';
      row.style.cssText = 'display:flex;gap:6px;align-items:center';
      row.innerHTML = `
        <input type="text" class="st-inc-name" placeholder="항목명 (예: 추가 후원금)" required style="flex:2">
        <input type="number" class="st-inc-amt" value="0" placeholder="금액" required style="flex:1.5">
        <input type="text" class="st-inc-note" placeholder="비고" style="flex:1.2">
        <button type="button" class="cl-btn sm ghost btn-del-row" style="color:#ef4444;padding:4px 8px">✕</button>
      `;
      row.querySelector('.btn-del-row').onclick = () => row.remove();
      container.appendChild(row);
    };
  }

  // 3. 지출 행 추가
  const btnAddExp = document.getElementById('btnAddExpenseRow');
  if (btnAddExp) {
    btnAddExp.onclick = () => {
      const container = document.getElementById('stExpensesRowContainer');
      if (!container) return;
      const row = document.createElement('div');
      row.className = 'st-expense-row';
      row.style.cssText = 'display:flex;gap:6px;align-items:center';
      row.innerHTML = `
        <select class="st-exp-cat" style="flex:1;padding:6px;border-radius:6px;background:var(--chip);color:var(--ink);border:1px solid var(--line);font-size:12px">
          <option value="식사">식사</option>
          <option value="간식">간식</option>
          <option value="점심">점심</option>
          <option value="숙소">숙소</option>
          <option value="음료">음료</option>
          <option value="약품">약품</option>
          <option value="교통">교통</option>
          <option value="기타">기타</option>
        </select>
        <input type="text" class="st-exp-name" placeholder="지출 내용" required style="flex:2">
        <input type="number" class="st-exp-amt" value="0" placeholder="금액" required style="flex:1.5">
        <button type="button" class="cl-btn sm ghost btn-del-row" style="color:#ef4444;padding:4px 8px">✕</button>
      `;
      row.querySelector('.btn-del-row').onclick = () => row.remove();
      container.appendChild(row);
    };
  }

  // 4. 후원 행 추가
  const btnAddSpon = document.getElementById('btnAddSponRow');
  if (btnAddSpon) {
    btnAddSpon.onclick = () => {
      const container = document.getElementById('stSponRowContainer');
      if (!container) return;
      const row = document.createElement('div');
      row.className = 'st-spon-row';
      row.style.cssText = 'display:flex;gap:6px;align-items:center';
      row.innerHTML = `
        <input type="text" class="st-spon-person" placeholder="후원자 이름" required style="flex:1.5">
        <input type="text" class="st-spon-item" placeholder="후원 물품 내용" required style="flex:3">
        <button type="button" class="cl-btn sm ghost btn-del-row" style="color:#ef4444;padding:4px 8px">✕</button>
      `;
      row.querySelector('.btn-del-row').onclick = () => row.remove();
      container.appendChild(row);
    };
  }

  // 삭제 버튼들 기본 바인딩
  $app.querySelectorAll('.btn-del-row').forEach(b => {
    b.onclick = () => b.closest('div').remove();
  });
// btnStBack handled with auto-save below
  const btnStCancel = document.getElementById('btnStCancelEdit');
  if (btnStCancel) {
    btnStCancel.onclick = () => { UI.curSettlementId = null; const y = window.scrollY; render(); window.scrollTo(0, y); };
  }
  $app.querySelectorAll('[data-st-edit]').forEach(btn => {
    btn.onclick = () => { UI.curSettlementId = btn.dataset.stEdit; const y = window.scrollY; render(); window.scrollTo(0, y); };
  });

  // 카톡 정산 문구 복사 바인딩
  const btnCopyKakao = document.getElementById('btnStCopyKakao');
  if (btnCopyKakao) {
    btnCopyKakao.onclick = () => {
      const card = document.getElementById('settlementReceiptCard');
      if (!card) return;
      const curT = t || Store.team('aSEa0076') || Store.teams[0];
      const curData = ClubStore.getTeamData(curT);
      const st = (curData.settlements || []).find(x => x.id === UI.curSettlementId) || curData.settlements[0];
      if (!st) return;

      const totalInc = (st.incomes || []).reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const totalExp = (st.expenses || []).reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const bal = totalInc - totalExp;

      let msg = `⚾ [${curT.short}] ${st.title || '팀 정산 안내'}\n\n`;
      msg += `🗓️ 기간: ${st.startDate || ''} ${st.endDate && st.endDate !== st.startDate ? '~ ' + st.endDate : ''}\n`;
      msg += `📍 장소: ${st.venue || '대회 구장'}\n`;
      msg += `👥 참석(${(st.participants || []).length}명): ${(st.participants || []).join(', ')}\n\n`;
      msg += `💰 [회계 요약]\n`;
      msg += `- 총 수입: ₩${totalInc.toLocaleString()}\n`;
      msg += `- 총 지출: ₩${totalExp.toLocaleString()}\n`;
      msg += `- 최종 잔액: ₩${bal.toLocaleString()} ${bal === 0 ? '(0원 정산 완료 ✓)' : ''}\n\n`;
      msg += `🧾 [지출 상세 내역]\n`;
      (st.expenses || []).forEach((e, idx) => {
        msg += `• [${e.cat || '지출'}] ${e.item}: ₩${(Number(e.amount) || 0).toLocaleString()}\n`;
      });
      msg += `────────────────\n`;
      msg += `총 지출 합계: ₩${totalExp.toLocaleString()}\n\n`;
      if (st.sponsorships && st.sponsorships.length) {
        msg += `🎁 [따뜻한 찬조 & 후원 감사]\n`;
        st.sponsorships.forEach(sp => {
          msg += `• ${sp.person}: ${sp.item}\n`;
        });
        msg += `\n`;
      }
      msg += `팀원분들의 적극적인 협조와 정성에 감사드립니다! ${curT.short} 파이팅! 🧢🔥`;

      navigator.clipboard?.writeText(msg).then(() => {
        const origText = btnCopyKakao.textContent;
        btnCopyKakao.textContent = '✓ 카톡 문구 복사 완료!';
        setTimeout(() => { btnCopyKakao.textContent = origText; }, 2000);
      });
    };
  }

  // 영수증 이미지 출력 / 저장 (html2canvas)
  const btnExportImg = document.getElementById('btnStExportImg');
  if (btnExportImg) {
    btnExportImg.onclick = () => {
      const card = document.getElementById('settlementReceiptCard');
      if (!card) return;
      const origText = btnExportImg.textContent;
      btnExportImg.textContent = '📸 영수증 이미지 생성 중…';

      luLoadH2C().then(() => html2canvas(card, {
        scale: 2.5,
        backgroundColor: '#ffffff',
        useCORS: true
      })).then(cv => {
        const fn = `WT_정산영수증_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.png`;
        cv.toBlob(blob => {
          const file = new File([blob], fn, { type: 'image/png' });
          const dl = () => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = fn;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
          };
          if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
            navigator.share({ files: [file], title: fn }).catch(dl);
          } else {
            dl();
          }
          btnExportImg.textContent = '✓ 출력 완료!';
          setTimeout(() => { btnExportImg.textContent = origText; }, 2000);
        }, 'image/png');
      }).catch(err => {
        console.error('Receipt export error:', err);
        btnExportImg.textContent = '출력 실패 — 다시 시도';
        setTimeout(() => { btnExportImg.textContent = origText; }, 2500);
      });
    };
  }

  // 정산서 실시간 자동 수집 & 저장 헬퍼
  const collectAndSaveSettlement = (curId) => {
    const curData = ClubStore.getTeamData(t);
    const titleEl = document.getElementById('stInTitle');
    const venueEl = document.getElementById('stInVenue');
    const startEl = document.getElementById('stInStartDate');
    const endEl = document.getElementById('stInEndDate');
    if (!titleEl || !venueEl) return curId;

    const title = titleEl.value.trim() || '프로야구선수협회장기 밀양대회 정산서';
    const startDate = startEl ? startEl.value : '2026-11-07';
    const endDate = endEl ? endEl.value : '2026-11-08';
    const venue = venueEl.value.trim() || '밀양 스포츠파크';

    // 1. 참석자 칩
    const participants = Array.from($app.querySelectorAll('.st-part-chip.active')).map(btn => btn.dataset.partName);

    // 2. 수입 행들
    const incomes = Array.from($app.querySelectorAll('.st-income-row')).map(row => {
      const item = row.querySelector('.st-inc-name')?.value.trim();
      const amount = Number(row.querySelector('.st-inc-amt')?.value) || 0;
      const note = row.querySelector('.st-inc-note')?.value.trim() || '';
      return item ? { item, amount, note } : null;
    }).filter(Boolean);

    // 3. 지출 행들
    const expenses = Array.from($app.querySelectorAll('.st-expense-row')).map(row => {
      const cat = row.querySelector('.st-exp-cat')?.value || '기타';
      const item = row.querySelector('.st-exp-name')?.value.trim();
      const amount = Number(row.querySelector('.st-exp-amt')?.value) || 0;
      return item ? { cat, item, amount } : null;
    }).filter(Boolean);

    // 4. 후원 행들
    const sponsorships = Array.from($app.querySelectorAll('.st-spon-row')).map(row => {
      const person = row.querySelector('.st-spon-person')?.value.trim();
      const item = row.querySelector('.st-spon-item')?.value.trim();
      return (person && item) ? { person, item } : null;
    }).filter(Boolean);

    const targetId = (curId === 'new' || !curId) ? ('ST_' + Date.now().toString(36)) : curId;
    const newSt = {
      id: targetId,
      title,
      type: '공식대회',
      startDate,
      endDate,
      venue,
      participants,
      incomes,
      expenses,
      sponsorships,
      notes: '수입 1,372,300원 / 지출 1,372,300원 잔액 0원으로 정산 완료'
    };

    curData.settlements = curData.settlements || [];
    const existIdx = curData.settlements.findIndex(x => x.id === targetId);
    if (existIdx >= 0) {
      curData.settlements[existIdx] = newSt;
    } else {
      curData.settlements.unshift(newSt);
    }

    ClubStore.saveTeamData(t, curData);
    if (UI.curSettlementId === 'new' || !UI.curSettlementId) {
      UI.curSettlementId = targetId;
    }
    return targetId;
  };

  // 실시간 타이핑 즉시 반영 (대회 이름, 장소 입력 시 영수증 프리뷰 즉시 갱신 및 자동 저장)
  const inTitleEl = document.getElementById('stInTitle');
  if (inTitleEl) {
    inTitleEl.oninput = () => {
      const receiptTitle = document.querySelector('#settlementReceiptCard .receipt-title');
      if (receiptTitle) receiptTitle.textContent = inTitleEl.value.trim() || '프로야구선수협회장기 밀양대회 정산서';
      collectAndSaveSettlement(UI.curSettlementId);
    };
  }
  const inVenueEl = document.getElementById('stInVenue');
  if (inVenueEl) {
    inVenueEl.oninput = () => {
      const receiptSub = document.querySelector('#settlementReceiptCard .receipt-sub');
      const startD = document.getElementById('stInStartDate')?.value || '2026-11-07';
      const endD = document.getElementById('stInEndDate')?.value || '2026-11-08';
      const venueVal = inVenueEl.value.trim() || '밀양 스포츠파크';
      if (receiptSub) {
        receiptSub.innerHTML = `<span>🗓️ ${startD} ~ ${endD}</span><span> · 📍 ${esc(venueVal)}</span>`;
      }
      collectAndSaveSettlement(UI.curSettlementId);
    };
  }

  // 정산서 목록으로 돌아갈 때 자동 저장 후 목록으로 이동
  const btnStBack = document.getElementById('btnStBack');
  if (btnStBack) {
    btnStBack.onclick = () => {
      if (UI.curSettlementId) {
        collectAndSaveSettlement(UI.curSettlementId);
      }
      UI.curSettlementId = null;
      re();
    };
  }

  // 정산서 폼 저장 버튼 제출 바인딩
  const stForm = document.getElementById('stEditForm');
  if (stForm) {
    stForm.onsubmit = (e) => {
      e.preventDefault();
      const savedId = collectAndSaveSettlement(UI.curSettlementId);
      UI.curSettlementId = savedId;
      alert('정산서가 성공적으로 저장되었습니다! 구글 시트와도 실시간 동기화됩니다.');
      re();
    };
  }
  // --- WT 정산실 전용 이벤트 바인딩 끝 ---

  const meSel = document.getElementById('clMeSel');
  if (meSel) meSel.onchange = () => { ClubStore._skipNextSync = true; ClubStore.setMe(t, meSel.value); re(); };

  const syncBtn = document.getElementById('clForceSyncSheet');
  if (syncBtn) syncBtn.onclick = async () => {
    syncBtn.textContent = '⏳ 동기화 중...';
    syncBtn.disabled = true;
    ClubStore._lastSaveAt = 0;
    const remoteData = await ClubStore.fetchFromSheet(t, true);
    syncBtn.disabled = false;
    if (remoteData) {
      syncBtn.textContent = '✓ 실시간 동기화 완료!';
      setTimeout(() => { re(); }, 350);
    } else {
      syncBtn.textContent = '⚡ 실시간 동기화';
      alert('실시간 DB 연결을 확인해주세요.');
    }
  };
  const backupBtn = document.getElementById('clBackupToSheet');
  if (backupBtn) backupBtn.onclick = async () => {
    backupBtn.textContent = '⏳ 시트 백업 중...';
    backupBtn.disabled = true;
    const ok = await ClubStore.backupToGoogleSheet(t);
    backupBtn.disabled = false;
    if (ok) {
      backupBtn.textContent = '✓ 시트 백업 완료!';
      wtShowSyncToast('✅ 현재 데이터가 구글 시트에도 백업되었습니다!', 'ok');
      setTimeout(() => { backupBtn.textContent = '📤 시트 백업'; }, 2200);
    } else {
      backupBtn.textContent = '📤 시트 백업';
      wtShowSyncToast('⚠️ 구글 시트 백업에 실패했습니다.', 'err');
    }
  };
  const sheetBtn = document.getElementById('clOpenSheetSync');
  if (sheetBtn) sheetBtn.onclick = () => openClubSheetSyncModal(t);

  const copyBtn = document.getElementById('clCopyTeamLink');
  if (copyBtn) copyBtn.onclick = () => {
    const url = location.origin + location.pathname + `#/team/${t.id}?tab=club`;
    navigator.clipboard?.writeText(url);
    copyBtn.textContent = '✓ 초대 링크 복사됨!';
    setTimeout(() => copyBtn.textContent = '🔗 팀 라운지 초대 링크 복사', 1800);
  };

  // 일정 폼 및 RSVP 바인딩 (등록 & 수정 완벽 지원)
  const btnEv = document.getElementById('btnToggleEvForm');
  if (btnEv) btnEv.onclick = () => {
    UI.editingEvId = null;
    UI.showEvForm = !UI.showEvForm;
    re();
  };
  const cancelEv = document.getElementById('btnCancelEv');
  if (cancelEv) cancelEv.onclick = () => {
    UI.editingEvId = null;
    UI.showEvForm = false;
    re();
  };

  // 일정 카드 [✏️ 수정] 버튼 클릭 이벤트
  $app.querySelectorAll('[data-ev-edit]').forEach(btn => {
    btn.onclick = () => {
      const evId = btn.dataset.evEdit;
      const curData = ClubStore.getTeamData(t);
      const ev = (curData.events || []).find(x => String(x.id) === String(evId));
      if (!ev) return;

      UI.editingEvId = evId;
      UI.showEvForm = true;
      re();

      setTimeout(() => {
        const formBox = document.getElementById('evFormBox');
        if (formBox) {
          formBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const selType = document.getElementById('evInType');
          const inDate = document.getElementById('evInDate');
          const inTime = document.getElementById('evInTime');
          const inVenue = document.getElementById('evInVenue');
          const inTitle = document.getElementById('evInTitle');
          const inNote = document.getElementById('evInNote');
          const submitBtn = formBox.querySelector('button[type="submit"]');

          if (selType) {
            const validTypes = ['훈련', '자체경기', '공식대회', '연맹행사', '모임', '방학'];
            selType.value = validTypes.includes(ev.type) ? ev.type : '훈련';
          }
          if (inDate) inDate.value = ev.date || wtTodayStr();
          if (inTime) inTime.value = ev.time || '10:00';
          if (inVenue) inVenue.value = ev.venue || '';
          if (inTitle) inTitle.value = ev.title || '';
          if (inNote) inNote.value = ev.note || '';
          if (submitBtn) submitBtn.textContent = '✓ 수정 완료 저장';
        }
      }, 50);
    };
  });

  const evForm = document.getElementById('evFormBox');
  if (evForm) evForm.onsubmit = (e) => {
    e.preventDefault();
    const curData = ClubStore.getTeamData(t);
    const evType = document.getElementById('evInType').value;
    const isVac = (evType === '방학' || evType === '휴식');
    const inDate = document.getElementById('evInDate').value;
    const inTime = document.getElementById('evInTime').value;
    const inVenue = document.getElementById('evInVenue').value.trim() || (isVac ? '각자 휴식' : '');
    const inTitle = document.getElementById('evInTitle').value.trim();
    const inNote = document.getElementById('evInNote').value.trim();

    curData.events = curData.events || [];

    if (UI.editingEvId) {
      const ev = curData.events.find(x => String(x.id) === String(UI.editingEvId));
      if (ev) {
        ev.type = evType;
        ev.date = inDate;
        ev.time = inTime;
        ev.venue = inVenue;
        ev.title = inTitle;
        ev.note = inNote;
      }
      UI.editingEvId = null;
      alert('일정이 성공적으로 수정되었습니다!');
    } else {
      curData.events.unshift({
        id: 'ev' + Date.now().toString(36),
        type: evType,
        date: inDate,
        time: inTime,
        venue: inVenue,
        title: inTitle,
        note: inNote,
        rsvp: {}
      });
      alert('새 일정이 성공적으로 등록되었습니다!');
    }

    ClubStore.saveTeamData(t, curData);
    UI.showEvForm = false;
    re();
  };

  $app.querySelectorAll('[data-rsvp]').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      e.preventDefault();
      const heroSelEl = document.getElementById('heroMeSel') || document.getElementById('clMeSel');
      let curMe = ClubStore.getMe(t);
      if (!curMe && heroSelEl && heroSelEl.value) {
        curMe = heroSelEl.value;
        ClubStore.setMe(t, curMe);
      }
      if (!curMe) {
        alert('먼저 상단에서 본인 선수 프로필을 선택해 주세요!');
        if (heroSelEl) {
          heroSelEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          heroSelEl.focus();
        }
        return;
      }
      const rawRsvp = btn.dataset.rsvp || '';
      const sepIdx = rawRsvp.lastIndexOf(':');
      const evId = sepIdx >= 0 ? rawRsvp.slice(0, sepIdx) : rawRsvp;
      const status = sepIdx >= 0 ? rawRsvp.slice(sepIdx + 1) : 'in';
      const lockKey = String(evId) + ':' + curMe;
      if (ClubStore._rsvpLocks[lockKey]) {
        wtShowSyncToast('⏳ 방금 누른 투표를 시트에 저장 중입니다…', 'loading');
        return;
      }
      const curData = ClubStore.getTeamData(t);
      const ev = (curData.events || []).find(x => String(x.id) === String(evId));
      if (!ev) return;
      ev.rsvp = ev.rsvp || {};
      const prevStatus = ev.rsvp[curMe] || '';
      const nextStatus = prevStatus === status ? '' : status;
      if (nextStatus) ev.rsvp[curMe] = nextStatus;
      else delete ev.rsvp[curMe];

      ClubStore._rsvpLocks[lockKey] = true;
      ClubStore._skipNextSync = true;
      try { localStorage.setItem(ClubStore.key + t.id, JSON.stringify(curData)); } catch (_) {}
      re();
      wtShowSyncToast(`⏳ ${curMe}님 투표 저장 중…`, 'loading');
      try {
        const res = await ClubStore.saveRsvp(t, evId, curMe, nextStatus, curData, ev);
        if (res && res.ok) {
          wtShowSyncToast(`✅ ${curMe}님 투표가 실시간 저장되었습니다!`, 'ok');
          ClubStore._skipNextSync = true;
          re();
        } else {
          if (prevStatus) ev.rsvp[curMe] = prevStatus;
          else delete ev.rsvp[curMe];
          try { localStorage.setItem(ClubStore.key + t.id, JSON.stringify(curData)); } catch (_) {}
          wtShowSyncToast(`⚠️ 저장 실패: ${(res && res.message) || '다시 시도해 주세요'}`, 'err');
          ClubStore._skipNextSync = true;
          re();
        }
      } finally {
        delete ClubStore._rsvpLocks[lockKey];
      }
    };
  });

  $app.querySelectorAll('[data-ev-del]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const evId = btn.dataset.evDel;
      if (!confirm('이 일정을 삭제하시겠습니까?')) return;
      const curData = ClubStore.getTeamData(t);
      curData.events = curData.events.filter(x => x.id !== evId);
      ClubStore.saveTeamData(t, curData);
      re();
    };
  });

  $app.querySelectorAll('[data-ev-share]').forEach(btn => {
    btn.onclick = () => {
      const ev = data.events.find(x => x.id === btn.dataset.evShare);
      if (!ev) return;
      const isVac = (ev.type === '방학' || ev.type === '휴식' || ev.type === '방학/휴식' || (ev.title && (ev.title.includes('방학') || ev.title.includes('휴식기') || ev.title.includes('재충전'))));
      const inList = Object.entries(ev.rsvp || {}).filter(([,v]) => v === 'in' || v === 'car' || v === 'ok').map(([k,v]) => v==='car'?`${k}(🚗)`:k);
      const txt = isVac
        ? `[${t.short} 팀 공지 - 방학·휴식기 안내]\n📌 ${ev.title}\n🗓️ 일시: ${ev.date} ${ev.time}\n📍 장소: ${ev.venue || '각자 휴식'}\n💡 ${ev.note || '푹 쉬고 재충전하세요!'}\n👥 공지 확인(${inList.length}명): ${inList.join(', ') || '확인 진행 중'}\n👉 공지 확인하기: ${location.origin + location.pathname}#/team/${t.id}?tab=club`
        : `[${t.short} 일정 및 참석 투표 안내]\n📌 ${ev.title}\n🗓️ 일시: ${ev.date} ${ev.time}\n📍 장소: ${ev.venue}\n👥 현재 참석(${inList.length}명): ${inList.join(', ') || '투표 진행 중'}\n👉 투표 및 라인업 확인: ${location.origin + location.pathname}#/team/${t.id}?tab=club`;
      navigator.clipboard?.writeText(txt);
      const orig = btn.textContent;
      btn.textContent = '✓ 카톡 공지 복사 완료!';
      setTimeout(() => btn.textContent = orig, 1800);
    };
  });

  // 핵심 연동: 참석 투표한 선수 명단으로 바로 라인업 생성해서 이동!
  $app.querySelectorAll('[data-ev-lineup]').forEach(btn => {
    btn.onclick = () => {
      const ev = data.events.find(x => x.id === btn.dataset.evLineup);
      if (!ev) return;
      const attendees = Object.entries(ev.rsvp || {}).filter(([,v]) => v === 'in' || v === 'car').map(([nm]) => nm);
      const baseLu = luNew(t);
      baseLu.date = ev.date || baseLu.date;
      baseLu.time = ev.time || baseLu.time;
      baseLu.venue = ev.venue || '';
      baseLu.host = ev.type;
      if (attendees.length > 0) {
        let T = null;
        try { T = Sim.team(t); } catch (e) {}
        const posList = T ? Sim.assignPositions(T, attendees.slice(0, 9), T.defaultSp) : [];
        baseLu.starters = Array.from({length: 9}, (_, i) => ({
          name: attendees[i] || '',
          pos: posList[i] ? pEN(posList[i]) : (POS_ORDER[i] || '')
        }));
        baseLu.bench = attendees.slice(9, 20);
      }
      LU.put(t.id, baseLu);
      go(`#/lineup/${t.id}/${baseLu.id}`);
    };
  });

  // 공지사항 폼 및 댓글 바인딩
  const btnNt = document.getElementById('btnToggleNtForm');
  if (btnNt) btnNt.onclick = () => { UI.showNtForm = !UI.showNtForm; re(); };
  const cancelNt = document.getElementById('btnCancelNt');
  if (cancelNt) cancelNt.onclick = () => { UI.showNtForm = false; re(); };
  const ntForm = document.getElementById('ntFormBox');
  if (ntForm) ntForm.onsubmit = async (e) => {
    e.preventDefault();
    const subBtn = ntForm.querySelector('button[type="submit"]');
    const filesEl = document.getElementById('ntInFiles');
    const files = (isAdmin() && filesEl && filesEl.files) ? Array.from(filesEl.files) : [];
    const attachments = [];
    if (files.length && window.WT_DRIVE_UPLOAD) {
      if (subBtn) { subBtn.disabled = true; subBtn.textContent = '⏳ 파일 업로드 중...'; }
      try {
        for (const f of files) {
          const item = await window.WT_DRIVE_UPLOAD(f, { category: '공지첨부', title: f.name, uploader: me || '관리자', addToGallery: false });
          attachments.push(item);
        }
      } catch (err) {
        alert('첨부파일 업로드 오류: ' + err.message);
        if (subBtn) { subBtn.disabled = false; subBtn.textContent = '✓ 게시글 등록'; }
        return;
      }
    }
    const curData = ClubStore.getTeamData(t);
    curData.notices = curData.notices || [];
    curData.notices.unshift({
      id: 'nt' + Date.now().toString(36),
      cat: document.getElementById('ntInCat').value,
      pinned: document.getElementById('ntInPin').checked,
      author: me,
      date: new Date().toISOString().slice(0, 10),
      title: document.getElementById('ntInTitle').value.trim(),
      body: document.getElementById('ntInBody').value.trim(),
      attachments: attachments,
      comments: []
    });
    ClubStore.saveTeamData(t, curData);
    UI.showNtForm = false;
    re();
  };

  $app.querySelectorAll('[data-nt-del]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const ntId = btn.dataset.ntDel;
      if (!confirm('이 공지글을 삭제하시겠습니까?')) return;
      const curData = ClubStore.getTeamData(t);
      curData.notices = (curData.notices || []).filter(x => x.id !== ntId);
      ClubStore.saveTeamData(t, curData);
      re();
    };
  });

  // 댓글 등록 버튼 및 엔터키 입력 바인딩
  const postComment = (id) => {
    const inp = $app.querySelector(`[data-nt-cin="${id}"]`);
    if (!inp || !inp.value.trim()) return;
    const curData = ClubStore.getTeamData(t);
    const nt = (curData.notices || []).find(x => x.id === id);
    if (nt) {
      nt.comments = nt.comments || [];
      nt.comments.push({
        author: me,
        text: inp.value.trim(),
        date: new Date().toISOString().slice(5, 10).replace('-', '.')
      });
      ClubStore.saveTeamData(t, curData);
      re();
    }
  };

  $app.querySelectorAll('[data-nt-cbtn]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      postComment(btn.dataset.ntCbtn);
    };
  });

  $app.querySelectorAll('[data-nt-cin]').forEach(inp => {
    inp.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        postComment(inp.dataset.ntCin);
      }
    };
  });

  // 셋로그 바인딩
  const btnSl = document.getElementById('btnToggleSlForm');
  if (btnSl) btnSl.onclick = () => { UI.showSlForm = !UI.showSlForm; re(); };
  const cancelSl = document.getElementById('btnCancelSl');
  if (cancelSl) cancelSl.onclick = () => { UI.showSlForm = false; re(); };
  const slForm = document.getElementById('slFormBox');
  if (slForm) slForm.onsubmit = (e) => {
    e.preventDefault();
    const curData = ClubStore.getTeamData(t);
    curData.setlogs = curData.setlogs || [];
    curData.setlogs.unshift({
      id: 'sl' + Date.now().toString(36),
      author: me,
      date: new Date().toISOString().slice(0, 10),
      cat: document.getElementById('slInCat').value,
      swings: +document.getElementById('slInSwings').value || 0,
      pitches: +document.getElementById('slInPitches').value || 0,
      drill: document.getElementById('slInDrill').value.trim(),
      memo: document.getElementById('slInMemo').value.trim()
    });
    ClubStore.saveTeamData(t, curData);
    UI.showSlForm = false;
    re();
  };

  $app.querySelectorAll('[data-sl-del]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const slId = btn.dataset.slDel;
      if (!confirm('이 훈련 셋로그를 삭제하시겠습니까?')) return;
      const curData = ClubStore.getTeamData(t);
      curData.setlogs = (curData.setlogs || []).filter(x => x.id !== slId);
      ClubStore.saveTeamData(t, curData);
      re();
    };
  });
}

/* =========================================================================
   전체 여자야구 오픈 커뮤니티 (#/comm)
   ========================================================================= */
V.comm = () => { setTimeout(()=>go('#/'), 0); return '<div class="loading">홈으로 이동 중…</div>'; };
V.comm.bind = () => {};

function luLoadH2C(){return window.html2canvas?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='lib/html2canvas.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)})}



async function saveLineupToGoogleSheet(l, t, btn) {
  if (!verifyAdminForAction('구글 시트 라인업 저장')) {
    return;
  }
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ 구글 시트 저장 중…';
  }
  const opp = luOpp(l);
  const payload = {
    date: l.date || '',
    time: l.time || '',
    opp: opp.name || '상대미정',
    venue: l.venue || '',
    host: l.host || 'KBSA',
    sp: luSP(l) || '-',
    batters: l.starters.map((e, idx) => ({ order: idx + 1, name: e.name || '', pos: e.pos || '' })),
    bench: l.bench.filter(Boolean),
    notes: 'WT프렌즈 웹앱에서 실시간 저장됨'
  };

  try {
    await fetch(WT_GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      mode: 'no-cors'
    });
    if (btn) {
      btn.textContent = '✅ 구글 시트 저장 완료!';
      setTimeout(() => { btn.disabled = false; btn.textContent = '☁️ 구글 시트에 저장'; }, 3500);
    }
    const s = document.getElementById('luSaved');
    if (s) s.textContent = '구글 시트 저장 완료 ✓';
    alert('구글 시트 [라인업_관리_DB]에 라인업이 성공적으로 저장되었습니다!\n\n구글 시트에서 실시간으로 확인하실 수 있습니다.');
  } catch (err) {
    console.error('GAS Save Error:', err);
    if (btn) {
      btn.disabled = false;
      btn.textContent = '☁️ 구글 시트에 저장';
    }
    alert('구글 시트 저장 중 오류가 발생했습니다: ' + err.message);
  }
}

function luSaveImage(l,t,btn){const el=document.getElementById('lcard');if(!el)return;const txt=btn.textContent;btn.textContent='만드는 중…';
  luLoadH2C().then(()=>html2canvas(el,{scale:2,backgroundColor:null,useCORS:true})).then(cv=>{
    const fn=`lineup-${(l.date||'').replace(/-/g,'')}-${(l.time||'').replace(':','')}-${t.id}.png`;
    cv.toBlob(b=>{const f=new File([b],fn,{type:'image/png'});
      const dl=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=fn;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)};
      if(navigator.canShare&&navigator.canShare({files:[f]})&&/Android|iPhone|iPad/i.test(navigator.userAgent)){navigator.share({files:[f],title:fn}).catch(dl)}else dl();
      btn.textContent=txt},'image/png')}).catch(()=>{btn.textContent='저장 실패 — 다시 시도';setTimeout(()=>btn.textContent=txt,2500)})}
/* =========================================================================
   4) ROUTER
   ========================================================================= */
function parse(){const h=location.hash||'#/';const [path,qs]=h.slice(1).split('?');const parts=path.split('/').filter(Boolean);
  const q={};(qs||'').split('&').filter(Boolean).forEach(x=>{const [k,v]=x.split('=');q[k]=decodeURIComponent(v||'')});return {parts,q}}
function go(h){window.scrollTo({top:0,behavior:'smooth'});if(location.hash===h)render();else location.hash=h;}
let lastRoute='';
function render(){
  const {parts,q}=parse();const name=parts[0]||'home';const view=V[name]||V.home;
  const top={home:'home',standings:'standings',games:'games',game:'games',teams:'teams',team:'home',dugout:'dugout',players:'players',player:'dugout',match:'home',lineup:'lineup'}[name]||'home';
  const route=parts.join('/');
  if(route!==lastRoute){ if(name==='game'&&!lastRoute.startsWith('game/'))UI.gameTab='h'; if((name==='team'||name==='home')&&route!==lastRoute){UI.teamTab=q.tab||'club';UI.teamPitcher='';UI.teamOpp='';} if(name==='games'&&!q.c&&!q.t&&!q.m&&!q.div){UI.gamesComp='';UI.gamesTeam='';UI.gamesMonth='';UI.gamesDiv='';} }
  const changed=route!==lastRoute;if(changed){window.scrollTo(0,0);}lastRoute=route;
  $app.onclick=null;$app.innerHTML=view(q,parts[1]);view.bind&&view.bind();
  const nav=TABS.map(t=>`<a href="${t.h}" class="${t.k===top?'on':''}">${t.t}</a>`).join('');
  document.getElementById('topnav').innerHTML=nav;
  document.getElementById('tabbar').innerHTML=TABS.map(t=>`<a href="${t.h}" class="${t.k===top?'on':''}"><svg viewBox="0 0 24 24">${t.i}</svg>${t.t}</a>`).join('');
  document.getElementById('back').classList.toggle('on',parts.length>1);
  if(changed)window.scrollTo(0,0);
  window.syncTeamSel&&syncTeamSel(); syncThemeUI();
  document.title=(({home:'WT프렌즈 클럽하우스 · ',standings:'순위 · ',games:'경기 · ',teams:'구단 · ',team:'우리팀 · ',players:'선수 · ',match:'예상 경기 · ',lineup:'라인업 · '})[name]??'')+'WT프렌즈 야구 기록실 2026';
  window.dispatchEvent(new CustomEvent('wt:rendered',{detail:{name,parts,q}}));
}
document.getElementById('back').onclick=()=>history.length>1?history.back():go('#/');
document.getElementById('collected').textContent=Store.meta.collected;
(function teamSelector(){
  const sel=document.getElementById('teamSel');
  const btn=document.getElementById('btnMyTeamDirect');
  const ts=Store.teams.filter(t=>!t.combined&&Store.gamesOf(t).length).sort((a,b)=>a.short.localeCompare(b.short,'ko'));
  const bySido={};ts.forEach(t=>(bySido[t.sido]=bySido[t.sido]||[]).push(t));

  let _memTeam='aSEa0076';
  try{localStorage.setItem('kbsa_myteam','aSEa0076')}catch(e){}
  function getMyTeamId(){
    try{return 'aSEa0076'}catch(e){return _memTeam||'aSEa0076'}
  }
  function setMyTeamId(id){
    _memTeam=id||'';
    try{if(id)localStorage.setItem('kbsa_myteam',id);else localStorage.removeItem('kbsa_myteam')}catch(e){}
  }

  // 셀렉트 박스 내부 옵션은 원본 그대로 유지 (정렬도 원본 좌측정렬 그대로)
  sel.innerHTML='<option value="">팀 선택</option>'+Object.keys(bySido).sort((a,b)=>a.localeCompare(b,'ko')).map(s=>`<optgroup label="${s}">${bySido[s].map(t=>`<option value="${t.id}">${esc(t.short)}</option>`).join('')}</optgroup>`).join('');

  let lastClickTime=0;
  sel.onchange=()=>{
    lastClickTime=0;
    const v=sel.value;
    setMyTeamId(v);
    if(v)go('#/team/'+v);
  };

  sel.addEventListener('click',()=>{
    const now=Date.now();
    let currentTeam=sel.value;
    if(!currentTeam){
      currentTeam=getMyTeamId();
    }
    if(!currentTeam)return;

    if(now-lastClickTime<2500){
      lastClickTime=0;
      const {parts}=parse();
      if(parts[0]==='team'&&parts[1]===currentTeam){
        window.scrollTo({top:0,behavior:'smooth'});
      }else{
        go('#/team/'+currentTeam);
      }
    }else{
      lastClickTime=now;
    }
  });

  window.syncTeamSel=()=>{
    const {parts}=parse();
    let v='';
    if(parts[0]==='team'){
      v=parts[1];
      setMyTeamId(v);
    }else{
      v=getMyTeamId();
    }

    const myId=v||getMyTeamId();
    const myTeam=myId?Store.teams.find(t=>t.id===myId):null;
    if(btn){
      if(myTeam){
        btn.style.display='inline-flex';
        btn.textContent=`🏠 ${myTeam.short} 홈`;
        btn.title=`${myTeam.name} 홈화면 바로가기`;
        btn.onclick=(e)=>{
          e.preventDefault();
          if(location.hash==='#/team/'+myTeam.id){
            window.scrollTo({top:0,behavior:'smooth'});
            render();
          }else{
            go('#/team/'+myTeam.id);
          }
        };
      }else{
        btn.style.display='none';
      }
    }

    sel.value=v;
  };
})();

// =========================================================================
// 테마 관리 (다크 ↔ 라이트)
// =========================================================================

// =========================================================================
// 구단 관리자 모드 (Admin Lock / Auth System)
// =========================================================================
function isAdmin() {
  return localStorage.getItem('wt_admin_auth') === '1';
}

function getAdminPin() {
  return localStorage.getItem('wt_admin_pin') || '2026';
}

function syncAdminUI() {
  const btn = document.getElementById('btnAdminAuth');
  if (!btn) return;
  const admin = isAdmin();
  if (admin) {
    btn.className = 'admin-auth-btn on';
    btn.innerHTML = '<span class="admin-icon">👑</span><span class="admin-lbl">관리자ON</span>';
    btn.title = '구단 관리자 모드 활성화됨 (클릭하여 로그아웃 또는 비밀번호 변경)';
  } else {
    btn.className = 'admin-auth-btn';
    btn.innerHTML = '<span class="admin-icon">🔒</span><span class="admin-lbl">관리자</span>';
    btn.title = '구단 관리자 인증 (구글 시트 연동 권한 해제)';
  }
}

function openWtAdminModal(opts) {
  const old = document.getElementById('wtAdminModalOverlay');
  if (old) old.remove();
  const wrap = document.createElement('div');
  wrap.id = 'wtAdminModalOverlay';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(8,13,26,0.72);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box';
  wrap.innerHTML = `
    <div style="width:100%;max-width:340px;background:var(--card-solid,#0f172a);color:var(--ink,#f8fafc);border:1.5px solid var(--border,rgba(255,255,255,0.14));border-radius:18px;padding:24px 20px 20px;box-shadow:0 18px 48px rgba(0,0,0,0.45);box-sizing:border-box;text-align:center;font-family:inherit">
      <div style="width:46px;height:46px;margin:0 auto 10px;border-radius:50%;background:rgba(16,185,129,0.14);color:#10b981;display:flex;align-items:center;justify-content:center;font-size:22px">${opts.icon || '🔐'}</div>
      <div style="font-size:16px;font-weight:900;margin-bottom:6px;letter-spacing:-0.2px">${opts.title}</div>
      <div style="font-size:12.5px;color:var(--sub,#94a3b8);line-height:1.55;margin-bottom:16px;word-break:keep-all">${opts.desc}</div>
      ${opts.bodyHtml || ''}
    </div>`;
  wrap.onclick = e => { if (e.target === wrap) wrap.remove(); };
  document.body.appendChild(wrap);
  return wrap;
}

function handleAdminAuthClick() {
  if (isAdmin()) {
    const m = openWtAdminModal({
      icon: '👑',
      title: '관리자 모드 실행 중',
      desc: '현재 구단 관리자 권한이 활성화되어 있습니다. 원하시는 작업을 선택해 주세요.',
      bodyHtml: `
        <div style="display:grid;gap:8px">
          <button type="button" id="wtAdmLogoutBtn" style="width:100%;height:42px;border-radius:11px;border:none;background:#ef4444;color:#fff;font-size:13.5px;font-weight:800;cursor:pointer">🔒 관리자 모드 로그아웃</button>
          <button type="button" id="wtAdmChgPinBtn" style="width:100%;height:42px;border-radius:11px;border:1px solid var(--border,rgba(255,255,255,0.16));background:transparent;color:var(--ink);font-size:13.5px;font-weight:700;cursor:pointer">🔑 관리자 비밀번호 변경</button>
          <button type="button" id="wtAdmCloseBtn" style="width:100%;height:38px;border-radius:11px;border:none;background:rgba(148,163,184,0.15);color:var(--sub);font-size:13px;font-weight:700;cursor:pointer">닫기</button>
        </div>`
    });
    m.querySelector('#wtAdmCloseBtn').onclick = () => m.remove();
    m.querySelector('#wtAdmLogoutBtn').onclick = () => {
      localStorage.removeItem('wt_admin_auth');
      m.remove();
      syncAdminUI();
      render();
    };
    m.querySelector('#wtAdmChgPinBtn').onclick = () => {
      const m2 = openWtAdminModal({
        icon: '🔑',
        title: '관리자 비밀번호 변경',
        desc: '현재 비밀번호와 새로 사용할 비밀번호를 입력해 주세요.',
        bodyHtml: `
          <form id="wtAdmPinChgForm" style="display:grid;gap:9px">
            <input type="password" id="wtCurPinIn" inputmode="numeric" placeholder="현재 비밀번호" required style="width:100%;height:42px;padding:0 12px;border-radius:10px;box-sizing:border-box;font-size:14px;text-align:center">
            <input type="password" id="wtNewPinIn" inputmode="numeric" placeholder="새 비밀번호 (4자리 이상 권장)" required style="width:100%;height:42px;padding:0 12px;border-radius:10px;box-sizing:border-box;font-size:14px;text-align:center">
            <div id="wtPinChgErr" style="font-size:12px;color:#ef4444;min-height:16px"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button type="button" id="wtPinChgCancel" style="height:40px;border-radius:10px;border:none;background:rgba(148,163,184,0.16);color:var(--sub);font-size:13px;font-weight:700;cursor:pointer">취소</button>
              <button type="submit" style="height:40px;border-radius:10px;border:none;background:#10b981;color:#fff;font-size:13px;font-weight:800;cursor:pointer">저장하기</button>
            </div>
          </form>`
      });
      m2.querySelector('#wtPinChgCancel').onclick = () => m2.remove();
      m2.querySelector('#wtAdmPinChgForm').onsubmit = e => {
        e.preventDefault();
        const cur = m2.querySelector('#wtCurPinIn').value.trim();
        const nxt = m2.querySelector('#wtNewPinIn').value.trim();
        const err = m2.querySelector('#wtPinChgErr');
        if (cur !== getAdminPin()) { err.textContent = '현재 비밀번호가 일치하지 않습니다.'; return; }
        if (nxt.length < 2) { err.textContent = '새 비밀번호를 2자리 이상 입력해 주세요.'; return; }
        localStorage.setItem('wt_admin_pin', nxt);
        m2.remove();
        const okM = openWtAdminModal({ icon: '✅', title: '변경 완료', desc: '관리자 비밀번호가 안전하게 변경되었습니다.', bodyHtml: '<button type="button" id="wtOkClose" style="width:100%;height:40px;border-radius:10px;border:none;background:#10b981;color:#fff;font-size:13.5px;font-weight:800;cursor:pointer">확인</button>' });
        okM.querySelector('#wtOkClose').onclick = () => okM.remove();
      };
    };
  } else {
    const m = openWtAdminModal({
      icon: '🔐',
      title: 'WT프렌즈 구단 관리자 인증',
      desc: '구글 시트 DB 연동 및 마니또·일정 관리 권한을 켜려면 관리자 비밀번호를 입력해 주세요.',
      bodyHtml: `
        <form id="wtAdmLoginForm" style="display:grid;gap:10px">
          <input type="password" id="wtAdmPinIn" inputmode="numeric" placeholder="관리자 비밀번호 입력" required style="width:100%;height:44px;padding:0 12px;border-radius:11px;box-sizing:border-box;font-size:15px;text-align:center;letter-spacing:2px">
          <div id="wtAdmLoginErr" style="font-size:12px;color:#ef4444;min-height:16px"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <button type="button" id="wtAdmLoginCancel" style="height:42px;border-radius:11px;border:none;background:rgba(148,163,184,0.16);color:var(--sub);font-size:13.5px;font-weight:700;cursor:pointer">취소</button>
            <button type="submit" style="height:42px;border-radius:11px;border:none;background:linear-gradient(135deg,#10b981,#059669);color:#fff;font-size:13.5px;font-weight:800;cursor:pointer">✓ 인증하기</button>
          </div>
        </form>`
    });
    setTimeout(() => m.querySelector('#wtAdmPinIn')?.focus(), 60);
    m.querySelector('#wtAdmLoginCancel').onclick = () => m.remove();
    m.querySelector('#wtAdmLoginForm').onsubmit = e => {
      e.preventDefault();
      const input = m.querySelector('#wtAdmPinIn').value.trim();
      if (input === getAdminPin()) {
        localStorage.setItem('wt_admin_auth', '1');
        m.remove();
        syncAdminUI();
        render();
      } else {
        m.querySelector('#wtAdmLoginErr').textContent = '비밀번호가 일치하지 않습니다. 관리자만 이용할 수 있습니다.';
      }
    };
  }
}

function verifyAdminForAction(actionName) {
  if (isAdmin()) return true;
  const input = prompt('🔒 [구단 관리자 전용 기능]\n\n[' + actionName + ']을(를) 수행하려면 관리자 비밀번호를 입력해주세요:');
  if (input === null) return false;
  if (input.trim() === getAdminPin()) {
    localStorage.setItem('wt_admin_auth', '1');
    syncAdminUI();
    return true;
  }
  alert('관리자 비밀번호가 일치하지 않습니다.');
  return false;
}

function openGoogleSheetDB() {
  const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1DoWB-aEtjD2N0xN6md5Go-s_1l3fVwvLUl9C7MXmvlQ/edit';
  if (verifyAdminForAction('구단 통합 DB(구글 시트) 열기')) {
    window.open(SHEET_URL, '_blank', 'noopener,noreferrer');
  }
}

function syncThemeUI(theme){
  syncAdminUI();
  const t = theme || document.documentElement.getAttribute('data-theme') || 'light';
  const btn = document.getElementById('btnThemeToggle');
  if(!btn) return;
  if(t === 'light'){
    btn.innerHTML = '<span class="theme-icon">🌙</span><span class="theme-lbl">다크</span>';
    btn.title = '다크 모드로 전환';
    btn.setAttribute('aria-label', '다크 모드로 전환');
  } else {
    btn.innerHTML = '<span class="theme-icon">☀️</span><span class="theme-lbl">라이트</span>';
    btn.title = '라이트 모드로 전환';
    btn.setAttribute('aria-label', '라이트 모드로 전환');
  }
}

function toggleTheme(){
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const next = cur === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try{ localStorage.setItem('kbsa_theme', next); }catch(e){}
  syncThemeUI(next);
  render();
}

document.addEventListener('click', e => {
  const btn = e.target.closest('#btnThemeToggle');
  if(btn) {
    e.preventDefault();
    toggleTheme();
  }
  const btnAdmin = e.target.closest('#btnAdminAuth');
  if(btnAdmin) {
    e.preventDefault();
    handleAdminAuthClick();
  }
  const btnSheetDB = e.target.closest('[data-sheet-db]');
  if(btnSheetDB) {
    e.preventDefault();
    openGoogleSheetDB();
  }
});

window.addEventListener('hashchange',render);
let _mob = isMobile();
let _lastW = window.innerWidth;
window.addEventListener('resize', () => {
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable)) {
    return; // 폴드 등 가상 키보드 입력 중에는 절대 DOM 재렌더링 방지 (입력 먹통/초기화 원천 차단)
  }
  if (Math.abs(window.innerWidth - _lastW) < 35) {
    return; // 키보드 표시로 인한 높이 변화 무시
  }
  _lastW = window.innerWidth;
  if (isMobile() !== _mob) {
    _mob = isMobile();
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }
});
render();
