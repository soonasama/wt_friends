/* WT프렌즈 야구 기록실 - Firebase Firestore 실시간 DB 모듈 (무료 Spark 플랜 · 서울 리전) */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  onSnapshot,
  serverTimestamp,
  writeBatch,
  FieldPath
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCUFLMqYeGps5Wytn5TFjCv83z6ZyUZQvM',
  authDomain: 'wt-friends-2026.firebaseapp.com',
  projectId: 'wt-friends-2026',
  storageBucket: 'wt-friends-2026.firebasestorage.app',
  messagingSenderId: '1000406214213',
  appId: '1:1000406214213:web:d7b45ac751bd88ddca252c'
};

const WT_TEAM_ID = 'aSEa0076';
const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);

function cleanRsvpMap(raw) {
  const out = {};
  if (raw && typeof raw === 'object') {
    Object.keys(raw).forEach((k) => {
      const v = raw[k];
      if (v === 'in' || v === 'car' || v === 'out' || v === 'tbd' || v === 'ok') {
        out[String(k)] = v;
      }
    });
  }
  return out;
}

function normalizeEventDoc(ev) {
  const id = String((ev && ev.id) || ('ev_' + Date.now().toString(36)));
  return {
    id,
    title: String((ev && ev.title) || '구단 일정').slice(0, 160),
    type: String((ev && ev.type) || '훈련').slice(0, 40),
    date: String((ev && ev.date) || '').slice(0, 20),
    time: String((ev && ev.time) || '10:00').slice(0, 16),
    venue: String((ev && ev.venue) || '').slice(0, 160),
    note: String((ev && ev.note) || '').slice(0, 2000),
    rsvp: cleanRsvpMap(ev && ev.rsvp),
    updatedAt: serverTimestamp()
  };
}

function normalizeNoticeDoc(nt) {
  const id = String((nt && nt.id) || ('nt_' + Date.now().toString(36)));
  return {
    id,
    author: String((nt && nt.author) || '운영진').slice(0, 60),
    cat: String((nt && nt.cat) || '팀 자유글').slice(0, 40),
    title: String((nt && nt.title) || '공지').slice(0, 160),
    body: String((nt && nt.body) || '').slice(0, 6000),
    date: String((nt && nt.date) || '').slice(0, 40),
    pinned: !!(nt && nt.pinned),
    comments: Array.isArray(nt && nt.comments) ? nt.comments.slice(0, 200) : [],
    attachments: Array.isArray(nt && nt.attachments) ? nt.attachments.slice(0, 20) : [],
    updatedAt: serverTimestamp()
  };
}

function normalizeSetlogDoc(sl) {
  const id = String((sl && sl.id) || ('sl_' + Date.now().toString(36)));
  return {
    id,
    author: String((sl && sl.author) || '선수').slice(0, 60),
    cat: String((sl && sl.cat) || '타격·수비 훈련').slice(0, 60),
    date: String((sl && sl.date) || '').slice(0, 40),
    swings: Math.max(0, Math.min(10000, Number((sl && sl.swings) || 0) || 0)),
    pitches: Math.max(0, Math.min(5000, Number((sl && sl.pitches) || 0) || 0)),
    drill: String((sl && sl.drill) || '').slice(0, 240),
    memo: String((sl && sl.memo) || '').slice(0, 3000),
    updatedAt: serverTimestamp()
  };
}

function normalizeMissionDoc(m) {
  const id = String((m && m.id) || ('m_' + Date.now().toString(36)));
  return {
    id,
    weekTitle: String((m && m.weekTitle) || '주간 미션').slice(0, 160),
    dateRange: String((m && m.dateRange) || '').slice(0, 60),
    tasks: Array.isArray(m && m.tasks) ? m.tasks.slice(0, 20) : [],
    stamps: (m && m.stamps && typeof m.stamps === 'object') ? m.stamps : {},
    updatedAt: serverTimestamp()
  };
}

function normalizeSettlementDoc(st) {
  const id = String((st && st.id) || ('ST_' + Date.now().toString(36)));
  return {
    id,
    title: String((st && st.title) || '정산서').slice(0, 160),
    type: String((st && st.type) || '공식대회').slice(0, 40),
    startDate: String((st && st.startDate) || '').slice(0, 20),
    endDate: String((st && st.endDate) || '').slice(0, 20),
    venue: String((st && st.venue) || '').slice(0, 160),
    participants: Array.isArray(st && st.participants) ? st.participants.slice(0, 60) : [],
    incomes: Array.isArray(st && st.incomes) ? st.incomes.slice(0, 100) : [],
    expenses: Array.isArray(st && st.expenses) ? st.expenses.slice(0, 200) : [],
    sponsorships: Array.isArray(st && st.sponsorships) ? st.sponsorships.slice(0, 100) : [],
    notes: String((st && st.notes) || '').slice(0, 3000),
    updatedAt: serverTimestamp()
  };
}

function normalizeGalleryDoc(g) {
  const id = String((g && g.id) || ('gal_' + Date.now().toString(36)));
  return {
    id,
    fileId: String((g && g.fileId) || '').slice(0, 120),
    title: String((g && g.title) || (g && g.name) || '자료').slice(0, 240),
    category: String((g && g.category) || '일반').slice(0, 100),
    name: String((g && g.name) || '').slice(0, 240),
    mimeType: String((g && g.mimeType) || '').slice(0, 100),
    isImage: !!(g && g.isImage),
    thumbUrl: String((g && g.thumbUrl) || '').slice(0, 600),
    viewUrl: String((g && g.viewUrl) || '').slice(0, 600),
    downloadUrl: String((g && g.downloadUrl) || '').slice(0, 600),
    uploader: String((g && g.uploader) || '관리자').slice(0, 100),
    date: String((g && g.date) || '').slice(0, 100),
    updatedAt: serverTimestamp()
  };
}

function normalizeManitoDoc(m) {
  const out = {
    eventDate: String((m && m.eventDate) || '2026-11-28').slice(0, 20),
    participants: Array.isArray(m && m.participants) ? m.participants.slice(0, 60) : [],
    pairs: (m && m.pairs && typeof m.pairs === 'object') ? m.pairs : {},
    awards: (m && m.awards && typeof m.awards === 'object') ? m.awards : {},
    secrets: (m && m.secrets && typeof m.secrets === 'object') ? m.secrets : {},
    locked: !!(m && m.locked),
    matchId: String((m && m.matchId) || '').slice(0, 80),
    updatedAt: serverTimestamp()
  };
  if (m && typeof m.budgetNote === 'string') out.budgetNote = m.budgetNote.slice(0, 200);
  if (m && Array.isArray(m.customGuests)) out.customGuests = m.customGuests.slice(0, 30);
  if (m && m.guestBios && typeof m.guestBios === 'object') out.guestBios = m.guestBios;
  return out;
}

function stripTs(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const copy = Object.assign({}, obj);
  delete copy.updatedAt;
  return copy;
}

function sortEventsList(list) {
  return list.slice().sort((a, b) => {
    const ka = `${a.date || ''} ${a.time || ''}`;
    const kb = `${b.date || ''} ${b.time || ''}`;
    return kb.localeCompare(ka);
  });
}

const _subs = {};
const _liveByTeam = {};
const _knownIdsByTeam = {};

function teamIdOf(tid) {
  return WT_TEAM_ID;
}

const WT_FB = {
  enabled: true,
  projectId: FIREBASE_CONFIG.projectId,
  teamId: WT_TEAM_ID,

  async fetchAll(tid) {
    const tId = teamIdOf(tid);
    const [evSnap, ntSnap, slSnap, msSnap, stSnap, galSnap, manSnap] = await Promise.all([
      getDocs(collection(db, 'teams', tId, 'events')),
      getDocs(collection(db, 'teams', tId, 'notices')),
      getDocs(collection(db, 'teams', tId, 'setlogs')),
      getDocs(collection(db, 'teams', tId, 'missions')),
      getDocs(collection(db, 'teams', tId, 'settlements')),
      getDocs(collection(db, 'teams', tId, 'gallery')),
      getDoc(doc(db, 'teams', tId, 'meta', 'manito'))
    ]);

    const events = sortEventsList(evSnap.docs.map(d => {
      const o = stripTs(d.data());
      o.id = o.id || d.id;
      o.rsvp = cleanRsvpMap(o.rsvp);
      return o;
    }));
    const notices = ntSnap.docs.map(d => Object.assign({ id: d.id }, stripTs(d.data())));
    const setlogs = slSnap.docs.map(d => Object.assign({ id: d.id }, stripTs(d.data())));
    const missions = msSnap.docs.map(d => Object.assign({ id: d.id }, stripTs(d.data())));
    const settlements = stSnap.docs.map(d => Object.assign({ id: d.id }, stripTs(d.data())));
    const gallery = galSnap.docs.map(d => Object.assign({ id: d.id }, stripTs(d.data())));
    const manito = manSnap.exists() ? stripTs(manSnap.data()) : null;

    const merged = {
      initialized: true,
      events,
      notices,
      setlogs,
      missions,
      settlements,
      gallery
    };
    if (manito) merged.manito = manito;

    _knownIdsByTeam[tId] = {
      events: new Set(events.map(x => String(x.id))),
      notices: new Set(notices.map(x => String(x.id))),
      setlogs: new Set(setlogs.map(x => String(x.id))),
      missions: new Set(missions.map(x => String(x.id))),
      settlements: new Set(settlements.map(x => String(x.id))),
      gallery: new Set(gallery.map(x => String(x.id)))
    };
    _liveByTeam[tId] = merged;
    return merged;
  },

  subscribeTeam(tid, onUpdate) {
    const tId = teamIdOf(tid);
    if (_subs[tId]) return _subs[tId];

    const state = _liveByTeam[tId] || {
      initialized: true,
      events: [],
      notices: [],
      setlogs: [],
      missions: [],
      settlements: [],
      gallery: []
    };
    _liveByTeam[tId] = state;
    const known = _knownIdsByTeam[tId] || {
      events: new Set(),
      notices: new Set(),
      setlogs: new Set(),
      missions: new Set(),
      settlements: new Set(),
      gallery: new Set()
    };
    _knownIdsByTeam[tId] = known;

    const readyFlags = { events: false, notices: false, setlogs: false, missions: false, settlements: false, gallery: false, manito: false };
    let timer = null;
    const emit = () => {
      // 최초 1회 events가 도착하기 전에는 빈 배열로 기존 캐시를 덮어쓰지 않음
      if (!readyFlags.events) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (typeof onUpdate === 'function') {
          onUpdate(Object.assign({}, state));
        }
      }, 60);
    };

    const unsubs = [];
    const bindCol = (colName, transform) => {
      const u = onSnapshot(
        collection(db, 'teams', tId, colName),
        (snap) => {
          const arr = snap.docs.map(d => {
            const o = Object.assign({ id: d.id }, stripTs(d.data()));
            return transform ? transform(o) : o;
          });
          state[colName] = colName === 'events' ? sortEventsList(arr) : arr;
          known[colName] = new Set(arr.map(x => String(x.id)));
          readyFlags[colName] = true;
          emit();
        },
        (err) => {
          console.warn('[WT_FB] onSnapshot error (' + colName + '):', err);
        }
      );
      unsubs.push(u);
    };

    bindCol('events', (o) => { o.rsvp = cleanRsvpMap(o.rsvp); return o; });
    bindCol('notices');
    bindCol('setlogs');
    bindCol('missions');
    bindCol('settlements');
    bindCol('gallery');

    const uMan = onSnapshot(
      doc(db, 'teams', tId, 'meta', 'manito'),
      (snap) => {
        if (snap.exists()) {
          state.manito = stripTs(snap.data());
        }
        readyFlags.manito = true;
        emit();
      },
      (err) => {
        console.warn('[WT_FB] onSnapshot error (manito):', err);
      }
    );
    unsubs.push(uMan);

    const stopAll = () => {
      unsubs.forEach(fn => { try { fn(); } catch (_) {} });
      delete _subs[tId];
    };
    _subs[tId] = stopAll;
    return stopAll;
  },

  async saveRsvp(tid, eventId, playerName, status, evSnapshot) {
    const tId = teamIdOf(tid);
    const id = String(eventId);
    const ref = doc(db, 'teams', tId, 'events', id);
    const pName = String(playerName).trim();
    const st = String(status || '').trim();
    const fieldVal = (st === 'in' || st === 'car' || st === 'out' || st === 'tbd' || st === 'ok') ? st : deleteField();

    try {
      await updateDoc(ref, new FieldPath('rsvp', pName), fieldVal, 'updatedAt', serverTimestamp());
    } catch (err) {
      if (err && (err.code === 'not-found' || /No document to update/i.test(String(err.message || '')))) {
        const base = normalizeEventDoc(Object.assign({}, evSnapshot || {}, { id }));
        if (st === 'in' || st === 'car' || st === 'out' || st === 'tbd' || st === 'ok') {
          base.rsvp[pName] = st;
        } else {
          delete base.rsvp[pName];
        }
        await setDoc(ref, base);
      } else {
        throw err;
      }
    }

    const freshSnap = await getDoc(ref);
    const freshEv = freshSnap.exists() ? Object.assign({ id }, stripTs(freshSnap.data())) : null;
    if (freshEv) freshEv.rsvp = cleanRsvpMap(freshEv.rsvp);
    return { ok: true, event: freshEv };
  },

  async saveMissionStamp(tid, missionId, playerName, taskIds, missionSnapshot) {
    const tId = teamIdOf(tid);
    const id = String(missionId);
    const ref = doc(db, 'teams', tId, 'missions', id);
    const pName = String(playerName).trim();
    const cleanTasks = Array.isArray(taskIds) ? taskIds.map(String) : [];

    try {
      await updateDoc(ref, new FieldPath('stamps', pName), cleanTasks, 'updatedAt', serverTimestamp());
    } catch (err) {
      if (err && (err.code === 'not-found' || /No document to update/i.test(String(err.message || '')))) {
        const base = normalizeMissionDoc(Object.assign({}, missionSnapshot || {}, { id }));
        base.stamps[pName] = cleanTasks;
        await setDoc(ref, base);
      } else {
        throw err;
      }
    }
    return { ok: true };
  },

  async syncFullClubData(tid, data) {
    const tId = teamIdOf(tid);
    const known = _knownIdsByTeam[tId] || {
      events: new Set(),
      notices: new Set(),
      setlogs: new Set(),
      missions: new Set(),
      settlements: new Set(),
      gallery: new Set()
    };
    _knownIdsByTeam[tId] = known;

    const batch = writeBatch(db);
    let ops = 0;

    const syncCol = (colName, items, normalizer) => {
      if (!Array.isArray(items)) return;
      const nextIds = new Set();
      items.forEach((item) => {
        if (!item || !item.id) return;
        const norm = normalizer(item);
        nextIds.add(norm.id);
        batch.set(doc(db, 'teams', tId, colName, norm.id), norm);
        ops++;
      });
      known[colName].forEach((oldId) => {
        if (!nextIds.has(oldId)) {
          batch.delete(doc(db, 'teams', tId, colName, oldId));
          ops++;
        }
      });
      known[colName] = nextIds;
    };

    syncCol('events', data.events, normalizeEventDoc);
    syncCol('notices', data.notices, normalizeNoticeDoc);
    syncCol('setlogs', data.setlogs, normalizeSetlogDoc);
    syncCol('missions', data.missions, normalizeMissionDoc);
    syncCol('settlements', data.settlements, normalizeSettlementDoc);
    if (Array.isArray(data.gallery)) {
      syncCol('gallery', data.gallery, normalizeGalleryDoc);
    }

    if (ops > 0) {
      await batch.commit();
    }
    return true;
  },

  async saveGalleryItem(tid, item) {
    const tId = teamIdOf(tid);
    const norm = normalizeGalleryDoc(item);
    await setDoc(doc(db, 'teams', tId, 'gallery', norm.id), norm);
    return norm;
  },

  async deleteGalleryItem(tid, itemId) {
    const tId = teamIdOf(tid);
    await deleteDoc(doc(db, 'teams', tId, 'gallery', String(itemId)));
    return true;
  },

  async saveManitoConfig(tid, manito) {
    const tId = teamIdOf(tid);
    const ref = doc(db, 'teams', tId, 'meta', 'manito');
    const curSnap = await getDoc(ref);
    const cur = curSnap.exists() ? stripTs(curSnap.data()) : null;
    const incoming = normalizeManitoDoc(manito);
    if (cur && cur.locked && cur.pairs && Object.keys(cur.pairs).length > 0) {
      incoming.pairs = cur.pairs;
      incoming.matchId = cur.matchId || incoming.matchId;
      incoming.locked = true;
      incoming.participants = (cur.participants && cur.participants.length) ? cur.participants : incoming.participants;
      incoming.awards = Object.assign({}, incoming.awards || {}, cur.awards || {});
      incoming.secrets = Object.assign({}, incoming.secrets || {}, cur.secrets || {});
    }
    await setDoc(ref, incoming);
    return stripTs(incoming);
  },

  async resetManito(tid, manito) {
    const tId = teamIdOf(tid);
    const ref = doc(db, 'teams', tId, 'meta', 'manito');
    const resetObj = normalizeManitoDoc(Object.assign({}, manito || {}, {
      pairs: {},
      awards: {},
      secrets: {},
      locked: false,
      matchId: ''
    }));
    await setDoc(ref, resetObj);
    return stripTs(resetObj);
  },

  async saveManitoAward(tid, giver, award) {
    const tId = teamIdOf(tid);
    const ref = doc(db, 'teams', tId, 'meta', 'manito');
    const g = String(giver).trim();
    try {
      await updateDoc(ref, new FieldPath('awards', g), award, 'updatedAt', serverTimestamp());
    } catch (err) {
      if (err && (err.code === 'not-found' || /No document to update/i.test(String(err.message || '')))) {
        const base = normalizeManitoDoc({ awards: { [g]: award } });
        await setDoc(ref, base);
      } else {
        throw err;
      }
    }
    const snap = await getDoc(ref);
    return snap.exists() ? stripTs(snap.data()) : null;
  },

  async setManitoSecret(tid, who, secret) {
    const tId = teamIdOf(tid);
    const ref = doc(db, 'teams', tId, 'meta', 'manito');
    const w = String(who).trim();
    const val = secret ? String(secret) : deleteField();
    try {
      await updateDoc(ref, new FieldPath('secrets', w), val, 'updatedAt', serverTimestamp());
    } catch (err) {
      if (err && (err.code === 'not-found' || /No document to update/i.test(String(err.message || '')))) {
        const base = normalizeManitoDoc({ secrets: secret ? { [w]: String(secret) } : {} });
        await setDoc(ref, base);
      } else {
        throw err;
      }
    }
    return true;
  }
};

window.WT_FB = WT_FB;
window.dispatchEvent(new CustomEvent('wt:fb-ready', { detail: WT_FB }));
