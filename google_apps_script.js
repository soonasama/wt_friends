/**
 * ⚾ 2026 WT프렌즈 통합 데이터베이스(DB) - 마스터 Google Apps Script
 * 
 * [연동 시트 전체 목록]
 * 1. 라인업_관리_DB : 출전 라인업 및 오더 기록
 * 2. WT_일정_참석투표_DB : 훈련·시합·행사 일정 및 RSVP 투표 현황
 * 3. WT_공지_커뮤니티_DB : 구단 공지사항 및 댓글 소통
 * 4. WT_훈련_셋로그_DB : 선수별 개인 훈련 로그
 * 5. WT_주간미션_스탬프_DB : 주간 홈트·기술 훈련 과제 및 스탬프 인증 내역
 * 6. WT_출석부_통계_DB : 2026 시즌 선수단 출석률 및 올해의 출석왕 랭킹
 * 7. WT_정산_회계_DB : 대회 원정 및 행사 지출·찬조·회비 정산서
 * 8. _CLUB_RAW : 클럽하우스 전체 데이터 백업 JSON
 */

function doGet(e) {
  var params = e ? (e.parameter || {}) : {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // 1. 클럽하우스 전체 데이터 백업 조회 (기본값)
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
  
  // 2. 특정 시트 데이터 조회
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
    
    // 분기 A: 라인업 저장 요청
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
    
    // 분기 A-2: 구글 드라이브 이미지/첨부파일 업로드
    if (data.action === 'uploadFile' && data.base64) {
      var folderName = 'WT프렌즈_갤러리';
      var folders = DriveApp.getFoldersByName(folderName);
      var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

      var bytes = Utilities.base64Decode(data.base64);
      var mime = data.mimeType || 'application/octet-stream';
      var fname = data.fileName || ('wt_file_' + Date.now());
      var blob = Utilities.newBlob(bytes, mime, fname);
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

      var fid = file.getId();
      var isImg = mime.indexOf('image/') === 0;
      var viewUrl = 'https://drive.google.com/file/d/' + fid + '/view';
      var thumbUrl = isImg ? ('https://drive.google.com/thumbnail?id=' + fid + '&sz=w1000') : '';
      var downloadUrl = 'https://drive.google.com/uc?export=download&id=' + fid;
      var nowStr = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');

      var item = {
        id: data.clientId || ('gal_' + Date.now()),
        fileId: fid,
        title: data.title || fname,
        category: data.category || '일반',
        name: fname,
        mimeType: mime,
        isImage: isImg,
        thumbUrl: thumbUrl,
        viewUrl: viewUrl,
        downloadUrl: downloadUrl,
        uploader: data.uploader || '관리자',
        date: nowStr
      };

      var rawS2 = getOrCreateSheet(ss, '_CLUB_RAW');
      var rawV2 = rawS2.getRange('A1').getValue();
      var clubObj2 = null;
      if (rawV2) { try { clubObj2 = JSON.parse(rawV2); } catch(err) { clubObj2 = null; } }
      if (!clubObj2) clubObj2 = { initialized: true, events: [], notices: [], setlogs: [], missions: [], settlements: [], gallery: [] };
      clubObj2._recentUploads = clubObj2._recentUploads || {};
      clubObj2._recentUploads[item.id] = item;
      rawS2.getRange('A1').setValue(JSON.stringify(clubObj2));

      if (data.addToGallery !== false) {
        var gSheet = getOrCreateSheet(ss, 'WT_갤러리_DB');
        if (gSheet.getLastRow() === 0) {
          gSheet.appendRow(['파일ID', '제목', '분류', '파일명', '파일형식', '미리보기URL', '원본URL', '업로더', '등록일시']);
        }
        gSheet.appendRow([item.id, item.title, item.category, item.name, item.mimeType, item.thumbUrl, item.viewUrl, item.uploader, item.date]);

        var rawS = getOrCreateSheet(ss, '_CLUB_RAW');
        var rawV = rawS.getRange('A1').getValue();
        var clubObj = null;
        if (rawV) { try { clubObj = JSON.parse(rawV); } catch(err) { clubObj = null; } }
        if (!clubObj) clubObj = { initialized: true, events: [], notices: [], setlogs: [], missions: [], settlements: [], gallery: [] };
        clubObj.gallery = Array.isArray(clubObj.gallery) ? clubObj.gallery : [];
        clubObj.gallery.unshift(item);
        rawS.getRange('A1').setValue(JSON.stringify(clubObj));
      }

      return ContentService.createTextOutput(JSON.stringify({ status: 'success', item: item }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 분기 A-3: 연말총회 마니또 설정/매칭 저장 (관리자 · 잠금 보호)
    if (data.action === 'saveManitoConfig' && data.manito) {
      var lock1 = LockService.getScriptLock();
      lock1.tryLock(8000);
      try {
        var mRawS1 = getOrCreateSheet(ss, '_MANITO_RAW');
        var mRawV1 = mRawS1.getRange('A1').getValue();
        var curM1 = null;
        if (mRawV1) { try { curM1 = JSON.parse(mRawV1); } catch(err) { curM1 = null; } }

        var incoming = data.manito;
        // 이미 매칭이 잠겨 있고(pairs 존재), 기존 matchId와 다르면 기존 pairs/awards/secrets 절대 덮어쓰기 금지!
        if (curM1 && curM1.locked && curM1.pairs && Object.keys(curM1.pairs).length > 0) {
          incoming.pairs = curM1.pairs;
          incoming.matchId = curM1.matchId;
          incoming.locked = true;
          incoming.participants = curM1.participants && curM1.participants.length ? curM1.participants : incoming.participants;
          incoming.awards = Object.assign({}, incoming.awards || {}, curM1.awards || {});
          incoming.secrets = Object.assign({}, incoming.secrets || {}, curM1.secrets || {});
        }
        mRawS1.getRange('A1').setValue(JSON.stringify(incoming));
        updateManitoSheet(ss, incoming);
        return ContentService.createTextOutput(JSON.stringify({ status: 'success', manito: incoming }))
          .setMimeType(ContentService.MimeType.JSON);
      } finally { lock1.releaseLock(); }
    }

    // 분기 A-3b: 마니또 전체 초기화 (명시적 resetManito 액션일 때만 허용)
    if (data.action === 'resetManito') {
      var lockR = LockService.getScriptLock();
      lockR.tryLock(8000);
      try {
        var resetObj = data.manito || { eventDate: '2026-11-28', participants: [], pairs: {}, awards: {}, secrets: {}, locked: false, matchId: '' };
        resetObj.pairs = {};
        resetObj.awards = {};
        resetObj.secrets = {};
        resetObj.locked = false;
        resetObj.matchId = '';
        getOrCreateSheet(ss, '_MANITO_RAW').getRange('A1').setValue(JSON.stringify(resetObj));
        var rawRC = ss.getSheetByName('_CLUB_RAW');
        if (rawRC) {
          var rv = rawRC.getRange('A1').getValue();
          if (rv) {
            try {
              var co = JSON.parse(rv);
              if (co && co.manito) { delete co.manito; rawRC.getRange('A1').setValue(JSON.stringify(co)); }
            } catch(e) {}
          }
        }
        updateManitoSheet(ss, resetObj);
        return ContentService.createTextOutput(JSON.stringify({ status: 'success', manito: resetObj }))
          .setMimeType(ContentService.MimeType.JSON);
      } finally { lockR.releaseLock(); }
    }

    // 분기 A-4: 연말총회 마니또 개인 상장 문구 제출/수정 (오직 본인 awards[giver]만 갱신, pairs 절대 불변)
    if (data.action === 'saveManitoAward' && data.giver && data.award) {
      var lock2 = LockService.getScriptLock();
      lock2.tryLock(8000);
      try {
        var mRawS2 = getOrCreateSheet(ss, '_MANITO_RAW');
        var mRawV2 = mRawS2.getRange('A1').getValue();
        var mObj2 = null;
        if (mRawV2) { try { mObj2 = JSON.parse(mRawV2); } catch(err) { mObj2 = null; } }
        if (!mObj2 || !mObj2.participants || !mObj2.participants.length) {
          mObj2 = recoverManitoFromSheet(ss);
        }
        if (!mObj2) mObj2 = { eventDate: '2026-11-28', participants: [], pairs: {}, awards: {}, secrets: {} };
        mObj2.awards = mObj2.awards || {};
        mObj2.awards[data.giver] = data.award;
        mRawS2.getRange('A1').setValue(JSON.stringify(mObj2));
        updateManitoSheet(ss, mObj2);
        return ContentService.createTextOutput(JSON.stringify({ status: 'success', manito: mObj2 }))
          .setMimeType(ContentService.MimeType.JSON);
      } finally { lock2.releaseLock(); }
    }

    // 분기 A-5: 마니또 개인 비밀코드 최초 설정 / 초기화 (오직 본인 secrets[who]만 갱신, pairs 절대 불변)
    if (data.action === 'setManitoSecret' && data.who) {
      var lock3 = LockService.getScriptLock();
      lock3.tryLock(8000);
      try {
        var mRawS3 = getOrCreateSheet(ss, '_MANITO_RAW');
        var mRawV3 = mRawS3.getRange('A1').getValue();
        var mObj3 = null;
        if (mRawV3) { try { mObj3 = JSON.parse(mRawV3); } catch(err) { mObj3 = null; } }
        if (!mObj3 || !mObj3.participants || !mObj3.participants.length) {
          mObj3 = recoverManitoFromSheet(ss);
        }
        if (!mObj3) mObj3 = { eventDate: '2026-11-28', participants: [], pairs: {}, awards: {}, secrets: {} };
        mObj3.secrets = mObj3.secrets || {};
        if (data.secret) {
          mObj3.secrets[data.who] = String(data.secret);
        } else {
          delete mObj3.secrets[data.who];
        }
        mRawS3.getRange('A1').setValue(JSON.stringify(mObj3));
        return ContentService.createTextOutput(JSON.stringify({ status: 'success' }))
          .setMimeType(ContentService.MimeType.JSON);
      } finally { lock3.releaseLock(); }
    }

    // 분기 A-6: 개별 선수 출석/참석 투표 원자적 저장 (LockService + 서버 최신 상태 병합, 1~2초 초고속 처리)
    if (data.action === 'rsvp' && data.eventId && data.playerName) {
      var lockRsvp = LockService.getScriptLock();
      if (!lockRsvp.tryLock(15000)) {
        return ContentService.createTextOutput(JSON.stringify({
          status: 'error',
          message: '다른 팀원의 출석을 저장 중입니다. 잠시 후 다시 눌러주세요.'
        })).setMimeType(ContentService.MimeType.JSON);
      }
      try {
        var rRawSheet = getOrCreateSheet(ss, '_CLUB_RAW');
        var rRawJson = rRawSheet.getRange('A1').getValue();
        var curClub = null;
        if (rRawJson) { try { curClub = JSON.parse(rRawJson); } catch(err) { curClub = null; } }
        curClub = mergeVisibleSheetsIntoData(ss, curClub);
        curClub.events = Array.isArray(curClub.events) ? curClub.events : [];

        var targetId = String(data.eventId);
        var targetEv = null;
        for (var ei = 0; ei < curClub.events.length; ei++) {
          if (String(curClub.events[ei].id) === targetId) {
            targetEv = curClub.events[ei];
            break;
          }
        }
        if (!targetEv && data.eventSnapshot && data.eventSnapshot.id) {
          targetEv = {
            id: String(data.eventSnapshot.id),
            type: data.eventSnapshot.type || '훈련',
            date: data.eventSnapshot.date || '',
            time: data.eventSnapshot.time || '10:00',
            venue: data.eventSnapshot.venue || '',
            title: data.eventSnapshot.title || '구단 일정',
            note: data.eventSnapshot.note || '',
            rsvp: {}
          };
          curClub.events.unshift(targetEv);
        }
        if (!targetEv) {
          return ContentService.createTextOutput(JSON.stringify({
            status: 'error',
            message: '해당 일정을 시트에서 찾지 못했습니다. 새로고침 후 다시 시도해 주세요.'
          })).setMimeType(ContentService.MimeType.JSON);
        }

        targetEv.rsvp = targetEv.rsvp || {};
        // 기존 빈 문자열("") 찌꺼기 키 정리
        Object.keys(targetEv.rsvp).forEach(function(k) {
          var v = targetEv.rsvp[k];
          if (v !== 'in' && v !== 'car' && v !== 'out' && v !== 'tbd' && v !== 'ok') {
            delete targetEv.rsvp[k];
          }
        });

        var pName = String(data.playerName).trim();
        var stVal = String(data.status || '').trim();
        if (stVal === 'in' || stVal === 'car' || stVal === 'out' || stVal === 'tbd' || stVal === 'ok') {
          targetEv.rsvp[pName] = stVal;
        } else {
          delete targetEv.rsvp[pName];
        }

        var saveClub = Object.assign({}, curClub);
        delete saveClub.manito;
        rRawSheet.getRange('A1').setValue(JSON.stringify(saveClub));
        rRawSheet.getRange('B1').setValue('마지막 업데이트: ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'));

        // 일정·출석부 2개 시트만 일괄 갱신 (다른 시트는 건드리지 않아 초고속)
        updateEventsSheet(ss, curClub.events);
        updateAttendanceSheet(ss, curClub.events);
        SpreadsheetApp.flush();

        return ContentService.createTextOutput(JSON.stringify({
          status: 'success',
          message: '출석 투표가 구글 시트에 저장되었습니다.',
          event: targetEv,
          events: curClub.events
        })).setMimeType(ContentService.MimeType.JSON);
      } finally {
        lockRsvp.releaseLock();
      }
    }

    // 분기 B: 클럽하우스 데이터 전체 동기화 (action이 'save'이거나 생략된 경우만 허용 · 잠금 보호)
    if (data.action && data.action !== 'save') {
      return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Unknown action: ' + data.action }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    var lockB = LockService.getScriptLock();
    if (!lockB.tryLock(15000)) {
      return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: '다른 저장 요청을 처리 중입니다. 잠시 후 다시 시도해 주세요.' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    try {
      var clubData = data.data || data;
      var rawSheet = getOrCreateSheet(ss, '_CLUB_RAW');
      // 마니또 데이터는 일반 저장(분기 B)에서 절대 건드리지 않고 완전 분리
      var saveAll = Object.assign({}, clubData);
      delete saveAll.manito;
      if (saveAll.events && Array.isArray(saveAll.events)) {
        saveAll.events.forEach(function(ev) {
          if (!ev || !ev.rsvp) return;
          Object.keys(ev.rsvp).forEach(function(k) {
            var v = ev.rsvp[k];
            if (v !== 'in' && v !== 'car' && v !== 'out' && v !== 'tbd' && v !== 'ok') {
              delete ev.rsvp[k];
            }
          });
        });
      }

      // 1) RAW JSON 백업
      rawSheet.getRange('A1').setValue(JSON.stringify(saveAll));
      rawSheet.getRange('B1').setValue('마지막 업데이트: ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'));

      // 2) 개별 DB 시트 실시간 일괄 갱신
      if (saveAll.events && Array.isArray(saveAll.events)) {
        updateEventsSheet(ss, saveAll.events);
        updateAttendanceSheet(ss, saveAll.events);
      }
      if (saveAll.notices && Array.isArray(saveAll.notices)) {
        updateNoticesSheet(ss, saveAll.notices);
      }
      if (saveAll.setlogs && Array.isArray(saveAll.setlogs)) {
        updateSetlogsSheet(ss, saveAll.setlogs);
      }
      if (saveAll.missions && Array.isArray(saveAll.missions)) {
        updateMissionsSheet(ss, saveAll.missions);
      }
      if (saveAll.settlements && Array.isArray(saveAll.settlements)) {
        updateSettlementsSheet(ss, saveAll.settlements);
      }
      if (saveAll.gallery && Array.isArray(saveAll.gallery)) {
        updateGallerySheet(ss, saveAll.gallery);
      }
      // manito 시트는 전용 분기(A-3/A-4)에서만 갱신
      SpreadsheetApp.flush();

      return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "WT프렌즈 클럽하우스 전체 DB 동기화 완료" }))
        .setMimeType(ContentService.MimeType.JSON);
    } finally {
      lockB.releaseLock();
    }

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

// 초고속 일괄 시트 쓰기 (appendRow 반복 대신 setValues 1회 호출로 10배 이상 속도 개선)
function writeSheetRows(sheet, header, rows) {
  var allRows = [header];
  if (rows && rows.length) {
    for (var i = 0; i < rows.length; i++) {
      allRows.push(rows[i]);
    }
  }
  sheet.clearContents();
  sheet.getRange(1, 1, allRows.length, header.length).setValues(allRows);
}

// 1. 일정 및 참석투표 시트
function updateEventsSheet(ss, events) {
  var sheet = getOrCreateSheet(ss, 'WT_일정_참석투표_DB');
  var header = ['일정ID', '일정제목', '일정구분', '일시', '장소', '참석수', '불참수', '미정수', '참석자명단', '불참자명단', '미정자명단', '비고'];
  var rows = [];
  if (events && events.length) {
    events.forEach(function(ev) {
      var rsvp = ev.rsvp || {};
      var ins = [], outs = [], tbds = [];
      Object.keys(rsvp).forEach(function(p) {
        var v = rsvp[p];
        if (v === 'car') ins.push(p + '(차량)');
        else if (v === 'in' || v === 'ok') ins.push(p);
        else if (v === 'out') outs.push(p);
        else if (v === 'tbd') tbds.push(p);
      });
      rows.push([
        ev.id || '',
        ev.title || '',
        ev.type || '',
        (ev.date || '') + ' ' + (ev.time || ''),
        ev.venue || '',
        ins.length,
        outs.length,
        tbds.length,
        ins.join(', '),
        outs.join(', '),
        tbds.join(', '),
        ev.note || ''
      ]);
    });
  }
  writeSheetRows(sheet, header, rows);
}

// 2. 공지 커뮤니티 시트
function updateNoticesSheet(ss, notices) {
  var sheet = getOrCreateSheet(ss, 'WT_공지_커뮤니티_DB');
  var header = ['공지ID', '작성자', '제목', '내용', '작성일시', '댓글수', '댓글목록'];
  var rows = [];
  if (notices && notices.length) {
    notices.forEach(function(nt) {
      var cmtTexts = (nt.comments || []).map(function(c) { return c.author + ': ' + c.text + ' (' + c.date + ')'; }).join('\n');
      rows.push([
        nt.id || '',
        nt.author || '',
        nt.title || '',
        nt.body || '',
        nt.date || '',
        (nt.comments || []).length,
        cmtTexts
      ]);
    });
  }
  writeSheetRows(sheet, header, rows);
}

// 3. 훈련 셋로그 시트
function updateSetlogsSheet(ss, setlogs) {
  var sheet = getOrCreateSheet(ss, 'WT_훈련_셋로그_DB');
  var header = ['작성일시', '선수명', '훈련분류', '스윙타격수', '투구수', '핵심루틴훈련', '훈련메모_피드백', '고유ID'];
  var rows = [];
  if (setlogs && setlogs.length) {
    setlogs.forEach(function(sl) {
      rows.push([
        sl.date || '',
        sl.author || '',
        sl.cat || '',
        sl.swings || 0,
        sl.pitches || 0,
        sl.drill || '',
        sl.memo || '',
        sl.id || ''
      ]);
    });
  }
  writeSheetRows(sheet, header, rows);
}

// 4. 주간 미션 스탬프 시트
function updateMissionsSheet(ss, missions) {
  var sheet = getOrCreateSheet(ss, 'WT_주간미션_스탬프_DB');
  var header = ['주차/미션ID', '미션제목', '기간', '훈련항목', '인증완료선수수', '달성선수명단', '달성률'];
  var rows = [];
  if (missions && missions.length) {
    missions.forEach(function(m) {
      var stamps = m.stamps || {};
      var members = Object.keys(stamps);
      var taskDesc = (m.tasks || []).map(function(t){ return t.title + '(' + t.goal + ')'; }).join(' | ');
      var mList = members.map(function(name){ return name + '(' + (stamps[name]||[]).length + ')'; }).join(', ');
      var pct = Math.round((members.length / 22) * 100) + '%';
      rows.push([
        m.id || '',
        m.weekTitle || '',
        m.dateRange || '',
        taskDesc,
        members.length,
        mList,
        pct
      ]);
    });
  }
  writeSheetRows(sheet, header, rows);
}

// 5. 출석부 통계 시트 (RSVP 누적 기반)
function updateAttendanceSheet(ss, events) {
  var sheet = getOrCreateSheet(ss, 'WT_출석부_통계_DB');
  var header = ['순위', '선수명', '총일정수', '참석횟수', '카풀지원', '불참', '출석률(%)', '성실등급', '수상구분'];
  
  var roster = [
    '전순아', '전광숙', '정은경', '민정현', '안장우', '조우림',
    '최수남', '류이슬', '이정은', '조보영', '송백설', '원미리', '박세영', '이은숙',
    '서희숙', '구민경', '황지민', '이선희', '김설빈', '이수정'
  ];
  // 투표 기록에 등장한 추가 선수/코칭스태프도 누락 없이 포함
  (events || []).forEach(function(ev) {
    var rsvp = ev && ev.rsvp ? ev.rsvp : {};
    Object.keys(rsvp).forEach(function(nm) {
      var v = rsvp[nm];
      if ((v === 'in' || v === 'car' || v === 'ok' || v === 'out' || v === 'tbd') && roster.indexOf(nm) === -1) {
        roster.push(nm);
      }
    });
  });
  
  var totalEv = events ? events.length : 1;
  if (!totalEv) totalEv = 1;
  
  var stats = roster.map(function(name) {
    var att = 0, car = 0, abs = 0;
    (events || []).forEach(function(ev) {
      var r = (ev.rsvp || {})[name];
      if (r === 'in' || r === 'ok') att++;
      else if (r === 'car') { att++; car++; }
      else if (r === 'out') abs++;
    });
    var rate = Math.round((att / totalEv) * 100);
    return { name: name, att: att, car: car, abs: abs, rate: rate };
  }).sort(function(a, b){ return b.rate - a.rate || b.att - a.att; });
  
  var rows = stats.map(function(s, idx) {
    var rank = idx + 1;
    var grade = s.rate >= 90 ? 'S급' : (s.rate >= 75 ? 'A급' : 'B급');
    var award = '';
    if (rank === 1) award = '🥇 올해의 출석왕 (1위)';
    else if (rank === 2) award = '🥈 성실상 (2위)';
    else if (rank === 3) award = '🥉 성실상 (3위)';
    else if (s.rate >= 80) award = '우수출석';
    return [rank, s.name, totalEv, s.att, s.car, s.abs, s.rate, grade, award];
  });
  writeSheetRows(sheet, header, rows);
}

// 6. 정산 회계 DB 시트
function updateSettlementsSheet(ss, settlements) {
  var sheet = getOrCreateSheet(ss, 'WT_정산_회계_DB');
  var header = [
    '정산ID', '정산제목', '행사구분', '시작일', '종료일', '장소', 
    '참석인원수', '참석자명단', '총수입금액', '총지출금액', '최종잔액', 
    '지출상세내역(JSON)', '찬조및협찬내역', '비고'
  ];
  var rows = [];
  if (settlements && settlements.length) {
    settlements.forEach(function(st) {
      var partStr = (st.participants || []).join(', ');
      var totalInc = (st.incomes || []).reduce(function(a, b){ return a + (Number(b.amount)||0); }, 0);
      var totalExp = (st.expenses || []).reduce(function(a, b){ return a + (Number(b.amount)||0); }, 0);
      var bal = totalInc - totalExp;
      var sponStr = (st.sponsorships || []).map(function(s){ return s.person + ': ' + s.item; }).join('\n');
      rows.push([
        st.id || ('ST_' + Utilities.formatDate(new Date(), 'GMT+9', 'yyyyMMdd_HHmmss')),
        st.title || '',
        st.type || '공식대회',
        st.startDate || '',
        st.endDate || '',
        st.venue || '',
        (st.participants || []).length,
        partStr,
        totalInc,
        totalExp,
        bal,
        JSON.stringify(st.expenses || []),
        sponStr,
        st.notes || ''
      ]);
    });
  }
  writeSheetRows(sheet, header, rows);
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

  // 1) WT_일정_참석투표_DB 직접 수정/삭제분 100% 반영 (일정ID 유무와 무관하게 다양한 헤더 형식 모두 지원)
  var evSheet = ss.getSheetByName('WT_일정_참석투표_DB');
  if (evSheet && evSheet.getLastRow() >= 1) {
    if (evSheet.getLastRow() < 2) {
      data.events = [];
    } else {
    var evVals = evSheet.getDataRange().getValues();
    var hdr = evVals[0] || [];
    var cId = findColIdx(hdr, ['일정ID', 'ID']);
    var cTitle = findColIdx(hdr, ['일정제목', '일정 제목', '제목']);
    var cType = findColIdx(hdr, ['일정구분', '구분', '일정']);
    var cDt = findColIdx(hdr, ['일시', '날짜']);
    var cTime = findColIdx(hdr, ['시간']);
    var cVenue = findColIdx(hdr, ['구장/장소', '장소', '구장']);
    var cNames = findColIdx(hdr, ['참석 명단 (차량)', '참석자명단', '참석 명단', '참석자', '참석']);
    var cOuts = findColIdx(hdr, ['불참자명단', '불참자', '불참']);
    var cTbds = findColIdx(hdr, ['미정자명단', '미정자', '미정']);
    var cNote = findColIdx(hdr, ['공지 및 준비물 메모', '비고', '메모', '공지']);

    if (cTitle !== -1) {
      var evById = {};
      var evByKey = {};
      data.events.forEach(function(ev) {
        if (ev && ev.id) evById[String(ev.id)] = ev;
        if (ev && ev.title) evByKey[(ev.date || '') + '|' + ev.title] = ev;
      });
      var seenIds = {};
      var sheetEvents = [];

      for (var i = 1; i < evVals.length; i++) {
        var row = evVals[i];
        var title = String(row[cTitle] || '').trim();
        var id = cId !== -1 ? String(row[cId] || '').trim() : '';
        if (!id && !title) continue;
        var dtInfo = cDt !== -1 ? parseSheetDateTime(row[cDt]) : { date: '', time: '10:00' };
        if (cTime !== -1 && row[cTime]) {
          var tVal = row[cTime];
          if (tVal instanceof Date) {
            dtInfo.time = Utilities.formatDate(tVal, 'Asia/Seoul', 'HH:mm');
          } else {
            var tm = String(tVal).match(/(\d{1,2}:\d{2})/);
            if (tm) dtInfo.time = tm[1].length === 4 ? ('0' + tm[1]) : tm[1];
          }
        }
        var existing = (id && evById[id]) || evByKey[(dtInfo.date || '') + '|' + title] || { rsvp: {} };
        if (!id) id = existing.id || ('ev_' + (dtInfo.date || i).replace(/-/g, '') + '_' + i);
        if (seenIds[id]) continue;
        seenIds[id] = true;

        var typeVal = cType !== -1 ? String(row[cType] || '').trim() : (existing.type || '훈련');
        if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s/.test(typeVal)) {
          typeVal = existing.type || '훈련';
        }

        var rsvp = existing.rsvp || {};
        var parseNames = function(colIdx) {
          if (colIdx === -1) return null;
          var cell = String(row[colIdx] || '').replace(/\[총\s*\d+명\]/g, '').trim();
          if (!cell || cell === '없음' || cell === '-') return [];
          return cell.split(/[,，\n]+/).map(function(s){ return s.trim(); }).filter(function(s){ return s && s !== '없음' && s.indexOf('/') === -1 && s.length <= 20; });
        };
        var inNames = parseNames(cNames);
        var outNames = parseNames(cOuts);
        var tbdNames = parseNames(cTbds);
        if (inNames !== null) {
          var inSet = {};
          inNames.forEach(function(rawNm) {
            var isCar = /\(차량/.test(rawNm);
            var nm = rawNm.replace(/\(.*?\)/g, '').trim();
            if (!nm) return;
            inSet[nm] = true;
            if (isCar) rsvp[nm] = 'car';
            else if (rsvp[nm] !== 'in' && rsvp[nm] !== 'car') rsvp[nm] = 'in';
          });
          Object.keys(rsvp).forEach(function(nm) {
            if ((rsvp[nm] === 'in' || rsvp[nm] === 'car') && !inSet[nm]) delete rsvp[nm];
          });
        }
        if (outNames !== null) {
          var outSet = {};
          outNames.forEach(function(rawNm) {
            var nm = rawNm.replace(/\(.*?\)/g, '').trim();
            if (!nm) return;
            outSet[nm] = true; rsvp[nm] = 'out';
          });
          Object.keys(rsvp).forEach(function(nm) {
            if (rsvp[nm] === 'out' && !outSet[nm]) delete rsvp[nm];
          });
        }
        if (tbdNames !== null) {
          var tbdSet = {};
          tbdNames.forEach(function(rawNm) {
            var nm = rawNm.replace(/\(.*?\)/g, '').trim();
            if (!nm) return;
            tbdSet[nm] = true; rsvp[nm] = 'tbd';
          });
          Object.keys(rsvp).forEach(function(nm) {
            if (rsvp[nm] === 'tbd' && !tbdSet[nm]) delete rsvp[nm];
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
  }

  // 2) WT_공지_커뮤니티_DB 직접 수정/삭제분 반영
  var ntSheet = ss.getSheetByName('WT_공지_커뮤니티_DB');
  if (ntSheet && ntSheet.getLastRow() >= 1) {
    if (ntSheet.getLastRow() < 2) {
      data.notices = [];
    } else {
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
          comments: nExisting.comments || [],
          attachments: nExisting.attachments || []
        });
      }
      data.notices = sheetNotices;
    }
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


  // 3) WT_갤러리_DB 병합
  data.gallery = Array.isArray(data.gallery) ? data.gallery : [];
  var galSheet = ss.getSheetByName('WT_갤러리_DB');
  if (galSheet && galSheet.getLastRow() >= 1) {
    if (galSheet.getLastRow() < 2) {
      data.gallery = [];
    } else {
      var galVals = galSheet.getDataRange().getValues();
      var ghdr = galVals[0] || [];
      var gId = findColIdx(ghdr, ['파일ID', 'ID']);
      var gTitle = findColIdx(ghdr, ['제목']);
      var gCat = findColIdx(ghdr, ['분류']);
      var gName = findColIdx(ghdr, ['파일명']);
      var gMime = findColIdx(ghdr, ['파일형식']);
      var gThumb = findColIdx(ghdr, ['미리보기URL']);
      var gView = findColIdx(ghdr, ['원본URL']);
      var gUp = findColIdx(ghdr, ['업로더']);
      var gDate = findColIdx(ghdr, ['등록일시']);
      if (gView !== -1) {
        var galList = [];
        var galSeen = {};
        for (var k = 1; k < galVals.length; k++) {
          var gr = galVals[k];
          var gid = gId !== -1 ? String(gr[gId] || '').trim() : ('gal_' + k);
          var gurl = String(gr[gView] || '').trim();
          if (!gurl) continue;
          if (galSeen[gid]) continue;
          galSeen[gid] = true;
          var gm = gMime !== -1 ? String(gr[gMime] || '') : '';
          var gt = gThumb !== -1 ? String(gr[gThumb] || '') : '';
          var mFid = gurl.match(/\/d\/([a-zA-Z0-9_-]+)/);
          var fid = mFid ? mFid[1] : '';
          galList.push({
            id: gid,
            fileId: fid,
            title: gTitle !== -1 ? String(gr[gTitle] || '') : '',
            category: gCat !== -1 ? String(gr[gCat] || '일반') : '일반',
            name: gName !== -1 ? String(gr[gName] || '') : '',
            mimeType: gm,
            isImage: gm.indexOf('image/') === 0 || !!gt,
            thumbUrl: gt,
            viewUrl: gurl,
            downloadUrl: fid ? ('https://drive.google.com/uc?export=download&id=' + fid) : gurl,
            uploader: gUp !== -1 ? String(gr[gUp] || '관리자') : '관리자',
            date: gDate !== -1 ? String(gr[gDate] || '') : ''
          });
        }
        data.gallery = galList;
      }
    }
  }
  var mSheet = ss.getSheetByName('_MANITO_RAW');
  if (mSheet) {
    var mRawVal = mSheet.getRange('A1').getValue();
    if (mRawVal) { try { data.manito = JSON.parse(mRawVal); } catch(e) {} }
  }
  if (!data.manito || !data.manito.participants || !data.manito.participants.length) {
    var recovered = recoverManitoFromSheet(ss);
    if (recovered && recovered.participants && recovered.participants.length) {
      data.manito = recovered;
      getOrCreateSheet(ss, '_MANITO_RAW').getRange('A1').setValue(JSON.stringify(recovered));
    }
  }
  return data;
}


// 8. 팀 갤러리 시트
function updateGallerySheet(ss, gallery) {
  var sheet = getOrCreateSheet(ss, 'WT_갤러리_DB');
  var header = ['파일ID', '제목', '분류', '파일명', '파일형식', '미리보기URL', '원본URL', '업로더', '등록일시'];
  var rows = [];
  if (gallery && gallery.length) {
    gallery.forEach(function(g) {
      rows.push([
        g.id || g.fileId || '',
        g.title || g.name || '',
        g.category || '일반',
        g.name || '',
        g.mimeType || '',
        g.thumbUrl || '',
        g.viewUrl || '',
        g.uploader || '관리자',
        g.date || ''
      ]);
    });
  }
  writeSheetRows(sheet, header, rows);
}


// 9. 연말총회 마니또 시트
function updateManitoSheet(ss, manito) {
  var sheet = getOrCreateSheet(ss, 'WT_마니또_2026_DB');
  var header = ['작성자(마니또)', '받는사람(대상)', '상장제목', '상장문구', '수정일시', '행사일'];
  var rows = [];
  if (manito && Array.isArray(manito.participants)) {
    var pairs = manito.pairs || {};
    var awards = manito.awards || {};
    var evDate = manito.eventDate || '';
    manito.participants.forEach(function(giver) {
      var target = pairs[giver] || '';
      var aw = awards[giver] || {};
      rows.push([
        giver,
        target,
        aw.title || '',
        aw.body || '',
        aw.updatedAt || '',
        evDate
      ]);
    });
  }
  writeSheetRows(sheet, header, rows);
}


// _MANITO_RAW가 비어 있을 때 WT_마니또_2026_DB 시트에서 매칭·상장 자동 복원
function recoverManitoFromSheet(ss) {
  var sheet = ss.getSheetByName('WT_마니또_2026_DB');
  if (!sheet || sheet.getLastRow() < 2) return null;
  var vals = sheet.getDataRange().getValues();
  var participants = [];
  var pairs = {};
  var awards = {};
  var evDate = '2026-11-28';
  for (var i = 1; i < vals.length; i++) {
    var r = vals[i];
    var giver = String(r[0] || '').trim();
    var target = String(r[1] || '').trim();
    var title = String(r[2] || '').trim();
    var body = String(r[3] || '').trim();
    var upd = String(r[4] || '').trim();
    var dt = r[5];
    if (dt instanceof Date) evDate = Utilities.formatDate(dt, 'Asia/Seoul', 'yyyy-MM-dd');
    else if (dt) evDate = String(dt).trim() || evDate;
    if (!giver) continue;
    if (participants.indexOf(giver) === -1) participants.push(giver);
    if (target) pairs[giver] = target;
    if (title || body) awards[giver] = { title: title, body: body, updatedAt: upd };
  }
  if (!participants.length) return null;
  return {
    eventDate: evDate,
    participants: participants,
    pairs: pairs,
    awards: awards,
    secrets: {},
    locked: Object.keys(pairs).length > 0,
    matchId: 'recovered_' + Date.now()
  };
}
