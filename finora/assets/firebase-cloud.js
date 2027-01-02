/* ==========================================================================
   Finora Cloud Layer: Firebase Auth (Google Sign-In) + Firestore Enterprise
   Database: finora-db (Project: responsible-decoder-2c43l)
   ========================================================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  linkWithCredential,
  updatePassword,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
  onSnapshot,
  runTransaction,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCK2wXZwg--dqhJVHSrRufkUM2nKUfDCRc',
  authDomain: 'responsible-decoder-2c43l.firebaseapp.com',
  projectId: 'responsible-decoder-2c43l',
  storageBucket: 'responsible-decoder-2c43l.firebasestorage.app',
  messagingSenderId: '868436472824',
  appId: '1:868436472824:web:2b5759da251ae1564bdc0d',
  firestoreDatabaseId: 'finora-db',
};

const OWNER_EMAIL = 'regiss.contato@gmail.com';

const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(app);

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u ? u.uid : null,
      email: u ? u.email : null,
      emailVerified: u ? u.emailVerified : null,
      isAnonymous: u ? u.isAnonymous : null,
      tenantId: u ? u.tenantId : null,
      providerInfo: u && u.providerData
        ? u.providerData.map((p) => ({ providerId: p.providerId, email: p.email }))
        : [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isOwnerEmail(email) {
  return normalizeEmail(email) === OWNER_EMAIL;
}

function normalizeLocalhostForAuth() {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return true;
  }
  return false;
}

function isEmbeddedPreview() {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true;
  }
}

async function signInWithGoogle() {
  if (normalizeLocalhostForAuth()) return null;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

async function signInWithEmail(email, password) {
  const res = await signInWithEmailAndPassword(auth, normalizeEmail(email), String(password || ''));
  return res.user;
}

async function registerWithEmail(email, password) {
  const res = await createUserWithEmailAndPassword(auth, normalizeEmail(email), String(password || ''));
  return res.user;
}

async function setAccountPassword(newPassword) {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Usuário não autenticado.');
  const hasPasswordProvider = (user.providerData || []).some((p) => p.providerId === 'password');
  if (hasPasswordProvider) {
    await updatePassword(user, newPassword);
  } else {
    const cred = EmailAuthProvider.credential(user.email, newPassword);
    await linkWithCredential(user, cred);
  }
}

async function signOutUser() {
  await signOut(auth);
}

function sanitizeForFirestore(val) {
  if (val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeForFirestore(item));
  }
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (v !== undefined) {
      out[k] = sanitizeForFirestore(v);
    }
  }
  return out;
}

let pendingWrites = 0;
let writeChain = Promise.resolve();

function docToAppState(data) {
  const fn = typeof data.founderNumber === 'number' && data.founderNumber >= 1 && data.founderNumber <= 100
    ? Math.floor(data.founderNumber)
    : (isOwnerEmail(data.email) ? 1 : null);
  return {
    user: {
      uid: data.uid,
      email: data.email,
      preferredName: data.preferredName,
      phone: data.phone || '',
      pronoun: data.pronoun || '',
      plan: data.plan,
      role: data.role,
      adminTags: Array.isArray(data.adminTags) ? data.adminTags : [],
      tagPrefs: data.tagPrefs && typeof data.tagPrefs === 'object' ? data.tagPrefs : null,
      btnLoadingEffect: typeof data.btnLoadingEffect === 'boolean' ? data.btnLoadingEffect : true,
      mascotFollowMouse: typeof data.mascotFollowMouse === 'boolean' ? data.mascotFollowMouse : true,
      testAccountStatus: data.testAccountStatus || 'none',
      mustChangePassword: Boolean(data.mustChangePassword),
      passwordResetAt: data.passwordResetAt || null,
      founderNumber: fn,
      startMonth: data.startMonth || '',
      lastLoginAt: data.lastLoginAt || null,
      loginHistory: Array.isArray(data.loginHistory) ? data.loginHistory : [],
      createdAt: data.createdAt,
    },
    accounts: Array.isArray(data.accounts) ? data.accounts : [],
    incomes: Array.isArray(data.incomes) ? data.incomes : [],
    holerites: Array.isArray(data.holerites) ? data.holerites : [],
    absences: Array.isArray(data.absences) ? data.absences : [],
    recurringBills: Array.isArray(data.recurringBills) ? data.recurringBills : [],
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    confirmedPredictions: data.confirmedPredictions && typeof data.confirmedPredictions === 'object' ? data.confirmedPredictions : {},
    receivedSchedules: data.receivedSchedules && typeof data.receivedSchedules === 'object' ? data.receivedSchedules : {},
    cards: Array.isArray(data.cards) ? data.cards : [],
    debts: Array.isArray(data.debts) ? data.debts : [],
    categories: data.categories && typeof data.categories === 'object' ? data.categories : null,
    openFinance: data.openFinance && typeof data.openFinance === 'object' ? data.openFinance : null,
  };
}

function appStateToDoc(state, uid) {
  const u = state.user || {};
  const nowIso = new Date().toISOString();
  const fn = typeof u.founderNumber === 'number' && u.founderNumber >= 1 && u.founderNumber <= 100
    ? Math.floor(u.founderNumber)
    : (isOwnerEmail(u.email) ? 1 : null);
  const payload = {
    uid: String(u.uid || uid),
    email: normalizeEmail(u.email),
    preferredName: String(u.preferredName || 'Usuário').trim().slice(0, 100) || 'Usuário',
    phone: String(u.phone || '').trim().slice(0, 30),
    pronoun: String(u.pronoun || '').trim().slice(0, 20),
    plan: String(u.plan || (isOwnerEmail(u.email) ? 'Founder' : 'Essencial')).slice(0, 40),
    role: u.role === 'owner' && isOwnerEmail(u.email) ? 'owner' : 'member',
    ...(Array.isArray(u.adminTags) && u.adminTags.length > 0 ? { adminTags: u.adminTags.slice(0, 10) } : {}),
    ...(u.tagPrefs && typeof u.tagPrefs === 'object' ? { tagPrefs: sanitizeForFirestore(u.tagPrefs) } : {}),
    ...(typeof u.btnLoadingEffect === 'boolean' ? { btnLoadingEffect: u.btnLoadingEffect } : {}),
    ...(typeof u.mascotFollowMouse === 'boolean' ? { mascotFollowMouse: u.mascotFollowMouse } : {}),
    ...(u.testAccountStatus && u.testAccountStatus !== 'none' ? { testAccountStatus: String(u.testAccountStatus).slice(0, 20) } : {}),
    ...(u.mustChangePassword ? { mustChangePassword: true } : {}),
    ...(u.passwordResetAt ? { passwordResetAt: String(u.passwordResetAt).slice(0, 40) } : {}),
    founderNumber: fn,
    startMonth: String(u.startMonth || '').trim().slice(0, 10),
    ...(u.lastLoginAt ? { lastLoginAt: String(u.lastLoginAt).slice(0, 40) } : {}),
    ...(Array.isArray(u.loginHistory) && u.loginHistory.length > 0 ? { loginHistory: sanitizeForFirestore(u.loginHistory.slice(0, 25)) } : {}),
    accounts: Array.isArray(state.accounts) ? sanitizeForFirestore(state.accounts.slice(0, 100)) : [],
    incomes: Array.isArray(state.incomes) ? sanitizeForFirestore(state.incomes.slice(0, 50)) : [],
    holerites: Array.isArray(state.holerites) ? sanitizeForFirestore(state.holerites.slice(0, 100)) : [],
    absences: Array.isArray(state.absences) ? sanitizeForFirestore(state.absences.slice(0, 500)) : [],
    recurringBills: Array.isArray(state.recurringBills) ? sanitizeForFirestore(state.recurringBills.slice(0, 200)) : [],
    transactions: Array.isArray(state.transactions) ? sanitizeForFirestore(state.transactions.slice(0, 2000)) : [],
    confirmedPredictions: state.confirmedPredictions && typeof state.confirmedPredictions === 'object' ? sanitizeForFirestore(state.confirmedPredictions) : {},
    receivedSchedules: state.receivedSchedules && typeof state.receivedSchedules === 'object' ? sanitizeForFirestore(state.receivedSchedules) : {},
    cards: Array.isArray(state.cards) ? sanitizeForFirestore(state.cards.slice(0, 50)) : [],
    debts: Array.isArray(state.debts) ? sanitizeForFirestore(state.debts.slice(0, 100)) : [],
    categories: state.categories && typeof state.categories === 'object' ? sanitizeForFirestore(state.categories) : {},
    openFinance: state.openFinance && typeof state.openFinance === 'object' ? sanitizeForFirestore(state.openFinance) : {},
    createdAt: String(u.createdAt || nowIso).slice(0, 40),
    updatedAt: nowIso,
  };
  return payload;
}

async function claimFounderNumber(owner) {
  const counterRef = doc(db, 'app_meta', 'counters');
  if (owner) {
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(counterRef);
        const cur = snap.exists() ? Number(snap.data().userCount || 0) : 0;
        if (cur < 1) {
          tx.set(counterRef, { userCount: 1, updatedAt: new Date().toISOString() });
        }
      });
    } catch (_) {}
    return 1;
  }
  try {
    const assigned = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      const cur = snap.exists() ? Math.max(1, Number(snap.data().userCount || 1)) : 1;
      const next = cur + 1;
      tx.set(counterRef, { userCount: next, updatedAt: new Date().toISOString() });
      return next <= 100 ? next : null;
    });
    return assigned;
  } catch (_) {
    return null;
  }
}

async function loadOrCreateWorkspace(fbUser, overrides = {}) {
  const path = `users/${fbUser.uid}`;
  const ref = doc(db, 'users', fbUser.uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (snap.exists()) {
    const existing = snap.data();
    const owner = isOwnerEmail(existing.email || fbUser.email);
    const needsFounderNumber = existing.founderNumber === undefined;
    const needsProfilePatch =
      needsFounderNumber ||
      (overrides.preferredName && overrides.preferredName.trim() && overrides.preferredName.trim() !== existing.preferredName) ||
      (overrides.phone && overrides.phone.trim() && overrides.phone.trim() !== (existing.phone || ''));

    if (needsProfilePatch) {
      const founderNumber = needsFounderNumber ? await claimFounderNumber(owner) : existing.founderNumber;
      const updated = {
        ...existing,
        preferredName: (overrides.preferredName || existing.preferredName || 'Usuário').trim().slice(0, 100),
        phone: (overrides.phone !== undefined ? overrides.phone : existing.phone || '').trim().slice(0, 30),
        founderNumber: founderNumber === undefined ? null : founderNumber,
        holerites: Array.isArray(existing.holerites) ? existing.holerites : [],
        receivedSchedules: existing.receivedSchedules && typeof existing.receivedSchedules === 'object' ? existing.receivedSchedules : {},
        updatedAt: new Date().toISOString(),
      };
      try {
        await setDoc(ref, updated);
        return docToAppState(updated);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
    return docToAppState(existing);
  }

  const email = normalizeEmail(fbUser.email);
  const owner = isOwnerEmail(email);
  const defaultName =
    (overrides.preferredName && overrides.preferredName.trim()) ||
    (fbUser.displayName ? fbUser.displayName.split(' ')[0] : '') ||
    email.split('@')[0] ||
    'Usuário';
  const nowIso = new Date().toISOString();
  const founderNumber = await claimFounderNumber(owner);

  const initialDoc = {
    uid: fbUser.uid,
    email,
    preferredName: defaultName.slice(0, 100),
    phone: String(overrides.phone || '').trim().slice(0, 30),
    plan: owner ? 'Founder' : 'Essencial',
    role: owner ? 'owner' : 'member',
    founderNumber,
    accounts: [],
    incomes: [],
    holerites: [],
    absences: [],
    recurringBills: [],
    transactions: [],
    confirmedPredictions: {},
    receivedSchedules: {},
    cards: [],
    debts: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(ref, initialDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return docToAppState(initialDoc);
}

function saveWorkspace(state) {
  const user = auth.currentUser;
  if (!user) return Promise.resolve();
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const payload = appStateToDoc(state, user.uid);
  pendingWrites += 1;
  writeChain = writeChain
    .catch(() => {})
    .then(async () => {
      try {
        await setDoc(ref, payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } finally {
        pendingWrites = Math.max(0, pendingWrites - 1);
      }
    });
  return writeChain;
}

function subscribeWorkspace(uid, onData) {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (pendingWrites > 0 || snap.metadata.hasPendingWrites) return;
      if (snap.exists()) {
        onData(docToAppState(snap.data()));
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

// =========================================================================
// CONFIDENTIAL OWNER ADMIN LICENSES (admin_licenses collection)
// =========================================================================
async function loadAdminLicenses() {
  const path = 'admin_licenses';
  const colRef = collection(db, 'admin_licenses');
  let snap;
  try {
    snap = await getDocs(colRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const list = [];
  snap.forEach((d) => {
    list.push({ id: d.id, ...d.data() });
  });

  // Ensure owner protected Founder Lifetime license exists
  if (!list.some((l) => l.protected || isOwnerEmail(l.email))) {
    const ownerLic = {
      key: 'FNR-OWNER-LIFE-0001',
      email: OWNER_EMAIL,
      user: `Administrador Principal (${OWNER_EMAIL})`,
      plan: 'Founder Lifetime',
      status: 'Ativa',
      expiresAt: 'Vitalícia',
      price: 0,
      protected: true,
      createdAt: new Date().toISOString(),
    };
    const ownerRef = doc(db, 'admin_licenses', 'lic_owner');
    try {
      await setDoc(ownerRef, ownerLic);
      list.unshift({ id: 'lic_owner', ...ownerLic });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'admin_licenses/lic_owner');
    }
  }

  return list.sort((a, b) => (b.protected ? 1 : 0) - (a.protected ? 1 : 0));
}

async function saveAdminLicense(id, lic) {
  const path = `admin_licenses/${id}`;
  const ref = doc(db, 'admin_licenses', id);
  const payload = {
    key: String(lic.key || '').slice(0, 60),
    email: String(lic.email || '').slice(0, 320),
    user: String(lic.user || '').slice(0, 200),
    plan: String(lic.plan || 'Essencial').slice(0, 60),
    status: lic.status === 'Trial' || lic.status === 'Suspensa' ? lic.status : 'Ativa',
    expiresAt: String(lic.expiresAt || '2027-12-31').slice(0, 40),
    price: Number(lic.price) || 0,
    protected: Boolean(lic.protected),
    createdAt: String(lic.createdAt || new Date().toISOString()).slice(0, 40),
  };
  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return { id, ...payload };
}

async function deleteAdminLicense(id) {
  const path = `admin_licenses/${id}`;
  const ref = doc(db, 'admin_licenses', id);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function loadAdminUsers() {
  const path = 'users';
  const colRef = collection(db, 'users');
  let snap;
  try {
    snap = await getDocs(colRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
  const users = [];
  snap.forEach((d) => {
    const data = d.data() || {};
    users.push({
      uid: d.id,
      email: data.email || '',
      preferredName: data.preferredName || 'Usuário',
      phone: data.phone || '',
      pronoun: data.pronoun || '',
      plan: data.plan || (isOwnerEmail(data.email) ? 'Founder Lifetime' : 'Essencial'),
      role: data.role || (isOwnerEmail(data.email) ? 'owner' : 'member'),
      adminTags: Array.isArray(data.adminTags) ? data.adminTags : [],
      testAccountStatus: data.testAccountStatus || 'none',
      mustChangePassword: Boolean(data.mustChangePassword),
      passwordResetAt: data.passwordResetAt || null,
      founderNumber: typeof data.founderNumber === 'number' && data.founderNumber >= 1 && data.founderNumber <= 100
        ? Math.floor(data.founderNumber)
        : (isOwnerEmail(data.email) ? 1 : null),
      lastLoginAt: data.lastLoginAt || '',
      loginHistory: Array.isArray(data.loginHistory) ? data.loginHistory : [],
      createdAt: data.createdAt || '',
      updatedAt: data.updatedAt || '',
    });
  });
  return users.sort((a, b) => (isOwnerEmail(b.email) ? 1 : 0) - (isOwnerEmail(a.email) ? 1 : 0));
}

async function updateUserPlan(uid, newPlan) {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  if (!snap.exists()) throw new Error('Perfil não encontrado.');
  const existing = snap.data();
  const updated = {
    ...existing,
    plan: String(newPlan || 'Essencial').trim().slice(0, 40),
    holerites: Array.isArray(existing.holerites) ? existing.holerites : [],
    receivedSchedules: existing.receivedSchedules && typeof existing.receivedSchedules === 'object' ? existing.receivedSchedules : {},
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  return updated;
}

async function updateUserAdminTags(uid, adminTags) {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  if (!snap.exists()) throw new Error('Perfil não encontrado.');
  const existing = snap.data();
  const allowed = new Set(['socio', 'suporte']);
  const cleanTags = Array.from(new Set((Array.isArray(adminTags) ? adminTags : []).map((t) => String(t).trim().toLowerCase()).filter((t) => allowed.has(t))));
  const updated = {
    ...existing,
    adminTags: cleanTags,
    holerites: Array.isArray(existing.holerites) ? existing.holerites : [],
    receivedSchedules: existing.receivedSchedules && typeof existing.receivedSchedules === 'object' ? existing.receivedSchedules : {},
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  return updated;
}

async function setUserTestAccountStatus(uid, status) {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  if (!snap.exists()) throw new Error('Perfil não encontrado.');
  const existing = snap.data();
  const allowed = new Set(['none', 'pending', 'accepted', 'declined']);
  const nextStatus = allowed.has(status) ? status : 'none';
  const updated = {
    ...existing,
    testAccountStatus: nextStatus,
    holerites: Array.isArray(existing.holerites) ? existing.holerites : [],
    receivedSchedules: existing.receivedSchedules && typeof existing.receivedSchedules === 'object' ? existing.receivedSchedules : {},
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  return updated;
}

async function setUserMustChangePassword(uid, required) {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  if (!snap.exists()) throw new Error('Perfil não encontrado.');
  const existing = snap.data();
  const nextReq = Boolean(required);
  const updated = {
    ...existing,
    mustChangePassword: nextReq,
    passwordResetAt: nextReq ? new Date().toISOString() : (existing.passwordResetAt || null),
    holerites: Array.isArray(existing.holerites) ? existing.holerites : [],
    receivedSchedules: existing.receivedSchedules && typeof existing.receivedSchedules === 'object' ? existing.receivedSchedules : {},
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  return updated;
}

async function clearMyMustChangePassword() {
  const user = auth.currentUser;
  if (!user) return;
  return setUserMustChangePassword(user.uid, false);
}

async function getMyAccessRoles(fbUser) {
  if (!fbUser) return { isOwner: false, isSocio: false, isSuporte: false, adminTags: [] };
  const isOwner = isOwnerEmail(fbUser.email);
  let adminTags = [];
  try {
    const snap = await getDoc(doc(db, 'users', fbUser.uid));
    if (snap.exists()) {
      const data = snap.data() || {};
      adminTags = Array.isArray(data.adminTags) ? data.adminTags : [];
    }
  } catch (_) {}
  return {
    isOwner,
    isSocio: isOwner || adminTags.includes('socio'),
    isSuporte: isOwner || adminTags.includes('suporte'),
    adminTags,
  };
}

function waitForAuthUser() {
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user);
    });
  });
}

// SUPPORT TICKETS (Reportes, Sugestões, Bugs + Chat persistente)
function generateTicketProtocol() {
  const y = new Date().getFullYear();
  const rnd = Math.floor(1000 + Math.random() * 9000);
  return `FIN-${y}-${rnd}`;
}

async function createSupportTicket({ category, subject, message, userName }) {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login para abrir um chamado.');
  const id = `tkt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const displayName = String(userName || user.displayName || user.email || 'Usuário').trim();
  const payload = {
    protocol: generateTicketProtocol(),
    uid: user.uid,
    userEmail: String(user.email || '').toLowerCase(),
    userName: displayName,
    category: String(category || 'Feedback').trim(),
    subject: String(subject || 'Sem assunto').trim().slice(0, 140),
    status: 'Aberto',
    createdAt: now,
    updatedAt: now,
    timeline: [
      {
        status: 'Aberto',
        label: 'Chamado aberto',
        by: displayName,
        at: now,
      },
    ],
    messages: [
      {
        id: `msg_${Date.now().toString(36)}`,
        sender: 'user',
        senderName: displayName,
        text: String(message || '').trim(),
        at: now,
      },
    ],
  };
  const ref = doc(db, 'support_tickets', id);
  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `support_tickets/${id}`);
  }
  return { id, ...payload };
}

async function listMySupportTickets() {
  const user = auth.currentUser;
  if (!user) return [];
  const q = query(collection(db, 'support_tickets'), where('uid', '==', user.uid));
  let snap;
  try {
    snap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'support_tickets');
  }
  const items = [];
  snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
  return items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

async function listAllSupportTickets() {
  let snap;
  try {
    snap = await getDocs(collection(db, 'support_tickets'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'support_tickets');
  }
  const items = [];
  snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
  return items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

async function addTicketMessage(ticketId, { sender, senderName, text, attachments = [], newStatus = null }) {
  const cleanText = String(text || '').trim();
  const cleanAttachments = Array.isArray(attachments)
    ? attachments
        .filter((a) => a && typeof a.dataUrl === 'string' && a.dataUrl.length > 0 && a.dataUrl.length <= 280000)
        .slice(0, 3)
        .map((a) => ({
          name: String(a.name || 'anexo').slice(0, 80),
          type: String(a.type || 'application/octet-stream').slice(0, 60),
          dataUrl: a.dataUrl,
        }))
    : [];
  if (!cleanText && cleanAttachments.length === 0) throw new Error('Digite uma mensagem ou anexe um arquivo.');
  const ref = doc(db, 'support_tickets', ticketId);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `support_tickets/${ticketId}`);
  }
  if (!snap.exists()) throw new Error('Chamado não encontrado.');
  const existing = snap.data();
  const now = new Date().toISOString();
  const msgObj = {
    id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    sender: sender === 'admin' ? 'admin' : 'user',
    senderName: String(senderName || (sender === 'admin' ? 'Suporte Finora' : existing.userName || 'Usuário')).trim(),
    text: cleanText,
    at: now,
  };
  if (cleanAttachments.length > 0) msgObj.attachments = cleanAttachments;
  const nextMessages = [
    ...(Array.isArray(existing.messages) ? existing.messages : []),
    msgObj,
  ];
  const nextTimeline = Array.isArray(existing.timeline) ? [...existing.timeline] : [];
  let nextStatus = existing.status || 'Aberto';
  if (newStatus && newStatus !== nextStatus) {
    nextStatus = newStatus;
    nextTimeline.push({
      status: nextStatus,
      label: `Status alterado para ${nextStatus}`,
      by: String(senderName || (sender === 'admin' ? 'Suporte Finora' : existing.userName || 'Usuário')).trim(),
      at: now,
    });
  }
  const updated = {
    ...existing,
    status: nextStatus,
    messages: nextMessages,
    timeline: nextTimeline,
    updatedAt: now,
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
  return { id: ticketId, ...updated };
}

async function updateTicketStatus(ticketId, newStatus, byName = 'Suporte Finora') {
  const ref = doc(db, 'support_tickets', ticketId);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `support_tickets/${ticketId}`);
  }
  if (!snap.exists()) throw new Error('Chamado não encontrado.');
  const existing = snap.data();
  if (existing.status === newStatus) return { id: ticketId, ...existing };
  const now = new Date().toISOString();
  const updated = {
    ...existing,
    status: newStatus,
    timeline: [
      ...(Array.isArray(existing.timeline) ? existing.timeline : []),
      {
        status: newStatus,
        label: `Status alterado para ${newStatus}`,
        by: byName,
        at: now,
      },
    ],
    updatedAt: now,
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
  return { id: ticketId, ...updated };
}

async function reopenTicket(ticketId, byName = 'Usuário') {
  const ref = doc(db, 'support_tickets', ticketId);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `support_tickets/${ticketId}`);
  }
  if (!snap.exists()) throw new Error('Chamado não encontrado.');
  const existing = snap.data();
  const prevVersion = Number(existing.version) || 1;
  const nextVersion = prevVersion + 1;
  const now = new Date().toISOString();
  const prevSurveys = Array.isArray(existing.surveys) ? [...existing.surveys] : [];
  if (existing.survey && !prevSurveys.some((s) => Number(s.version) === prevVersion)) {
    prevSurveys.push({ version: prevVersion, ...existing.survey });
  }
  const updated = {
    ...existing,
    status: 'Aberto',
    version: nextVersion,
    reopenCount: nextVersion - 1,
    survey: null,
    surveys: prevSurveys,
    timeline: [
      ...(Array.isArray(existing.timeline) ? existing.timeline : []),
      {
        status: 'Aberto',
        label: `Chamado reaberto (v${nextVersion})`,
        by: byName,
        at: now,
      },
    ],
    updatedAt: now,
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
  return { id: ticketId, ...updated };
}

async function submitTicketSurvey(ticketId, { csat, nps, comment = '' }) {
  const csatNum = Number(csat);
  const npsNum = Number(nps);
  if (!(csatNum >= 1 && csatNum <= 5)) throw new Error('Selecione uma nota de 1 a 5 para o atendimento.');
  if (!(npsNum >= 0 && npsNum <= 10)) throw new Error('Selecione uma nota de 0 a 10 para o Finora.');
  const ref = doc(db, 'support_tickets', ticketId);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `support_tickets/${ticketId}`);
  }
  if (!snap.exists()) throw new Error('Chamado não encontrado.');
  const existing = snap.data();
  const currentVersion = Number(existing.version) || 1;
  const now = new Date().toISOString();
  const entry = {
    version: currentVersion,
    csat: Math.round(csatNum),
    nps: Math.round(npsNum),
    comment: String(comment || '').trim().slice(0, 400),
    answeredAt: now,
  };
  const prevSurveys = Array.isArray(existing.surveys)
    ? existing.surveys.filter((s) => Number(s.version) !== currentVersion)
    : [];
  const updated = {
    ...existing,
    version: currentVersion,
    survey: entry,
    surveys: [...prevSurveys, entry],
    updatedAt: now,
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
  return { id: ticketId, ...updated };
}

async function toggleTicketTestFlag(ticketId, isTest) {
  const ref = doc(db, 'support_tickets', ticketId);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `support_tickets/${ticketId}`);
  }
  if (!snap.exists()) throw new Error('Chamado não encontrado.');
  const existing = snap.data();
  const updated = {
    ...existing,
    isTest: Boolean(isTest),
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
  return { id: ticketId, ...updated };
}

async function toggleTicketImplemented(ticketId, implemented) {
  const ref = doc(db, 'support_tickets', ticketId);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `support_tickets/${ticketId}`);
  }
  if (!snap.exists()) throw new Error('Chamado não encontrado.');
  const existing = snap.data();
  const flag = Boolean(implemented);
  const now = new Date().toISOString();
  const updated = {
    ...existing,
    implemented: flag,
    implementedAt: flag ? now : null,
    timeline: [
      ...(Array.isArray(existing.timeline) ? existing.timeline : []),
      {
        status: existing.status || 'Aberto',
        label: flag ? 'Marcado como Implementado / Corrigido' : 'Marcação de Implementado removida',
        by: 'Suporte Finora',
        at: now,
      },
    ],
    updatedAt: now,
  };
  try {
    await setDoc(ref, updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
  return { id: ticketId, ...updated };
}

function subscribeMySupportTickets(onUpdate) {
  const user = auth.currentUser;
  if (!user) return () => {};
  const q = query(collection(db, 'support_tickets'), where('uid', '==', user.uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = [];
      snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
      items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      onUpdate(items);
    },
    (err) => console.warn('Erro no listener de chamados do usuário:', err)
  );
}

function subscribeAllSupportTickets(onUpdate) {
  return onSnapshot(
    collection(db, 'support_tickets'),
    (snap) => {
      const items = [];
      snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
      items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      onUpdate(items);
    },
    (err) => console.warn('Erro no listener de chamados do admin:', err)
  );
}

function subscribeRoadmapItems(onUpdate) {
  return onSnapshot(
    collection(db, 'roadmap_items'),
    (snap) => {
      const items = [];
      snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
      items.sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      onUpdate(items);
    },
    (err) => console.warn('Erro no listener de roadmap:', err)
  );
}

async function createRoadmapItem({ title, description = '', category = 'Sugestão', status = 'Em votação', sourceTicketId = null, sourceProtocol = null }) {
  const id = `rm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const payload = {
    title: String(title || '').trim().slice(0, 140),
    description: String(description || '').trim().slice(0, 600),
    category: String(category || 'Sugestão').trim().slice(0, 40),
    status: String(status || 'Em votação').trim().slice(0, 40),
    sourceTicketId: sourceTicketId || null,
    sourceProtocol: sourceProtocol || null,
    votes: {},
    score: 0,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(doc(db, 'roadmap_items', id), payload);
  return { id, ...payload };
}

async function updateRoadmapItemStatus(itemId, status) {
  const ref = doc(db, 'roadmap_items', itemId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Item do roadmap não encontrado.');
  const updated = {
    ...snap.data(),
    status: String(status || 'Em votação').trim().slice(0, 40),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(ref, updated);
  return { id: itemId, ...updated };
}

async function deleteRoadmapItem(itemId) {
  await deleteDoc(doc(db, 'roadmap_items', itemId));
}

async function voteRoadmapItem(itemId, direction) {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login para votar.');
  const dir = direction === -1 ? -1 : 1;
  const ref = doc(db, 'roadmap_items', itemId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Item não encontrado.');
  const existing = snap.data();
  const votes = { ...(existing.votes && typeof existing.votes === 'object' ? existing.votes : {}) };
  if (votes[user.uid] === dir) {
    delete votes[user.uid];
  } else {
    votes[user.uid] = dir;
  }
  const score = Object.values(votes).reduce((s, v) => s + (Number(v) === -1 ? -1 : Number(v) === 1 ? 1 : 0), 0);
  const updated = {
    ...existing,
    votes,
    score,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(ref, updated);
  return { id: itemId, ...updated };
}

async function saveHoleritePdf(pdfId, payload) {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login para salvar o PDF na nuvem.');
  const ref = doc(db, 'users', user.uid, 'holerite_pdfs', pdfId);
  await setDoc(ref, {
    fileName: payload.fileName || 'holerite.pdf',
    month: payload.month || '',
    base64: payload.base64 || '',
    size: Number(payload.size) || 0,
    createdAt: new Date().toISOString(),
  });
  return pdfId;
}

async function getHoleritePdf(pdfId) {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login para consultar o PDF.');
  const ref = doc(db, 'users', user.uid, 'holerite_pdfs', pdfId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data();
}

async function loadSentEmails() {
  const colRef = collection(db, 'sent_emails');
  let snap;
  try {
    snap = await getDocs(colRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'sent_emails');
  }
  const list = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() || {};
    list.push({
      id: docSnap.id,
      type: d.type || 'other',
      senderName: d.senderName || '',
      senderEmail: d.senderEmail || '',
      toName: d.toName || '',
      toEmail: d.toEmail || '',
      subject: d.subject || '(Sem assunto)',
      htmlContent: d.htmlContent || '',
      status: d.status || 'sent',
      messageId: d.messageId || '',
      error: d.error || '',
      sentAt: d.sentAt || '',
    });
  });
  return list.sort((a, b) => String(b.sentAt || '').localeCompare(String(a.sentAt || '')));
}

async function saveSentEmailLog(entry) {
  if (!entry || typeof entry !== 'object') return;
  const id = `eml_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const ref = doc(db, 'sent_emails', id);
  const payload = {
    type: String(entry.type || 'other').slice(0, 30),
    senderName: String(entry.senderName || '').slice(0, 120),
    senderEmail: String(entry.senderEmail || '').slice(0, 200),
    toName: String(entry.toName || '').slice(0, 120),
    toEmail: String(entry.toEmail || '').slice(0, 200),
    subject: String(entry.subject || '').slice(0, 300),
    htmlContent: String(entry.htmlContent || '').slice(0, 60000),
    status: String(entry.status || 'sent').slice(0, 20),
    messageId: String(entry.messageId || '').slice(0, 200),
    error: String(entry.error || '').slice(0, 500),
    sentAt: String(entry.sentAt || new Date().toISOString()).slice(0, 40),
  };
  try {
    await setDoc(ref, payload);
  } catch (err) {
    console.warn('saveSentEmailLog error:', err);
  }
}

window.FinoraCloud = {
  auth,
  db,
  OWNER_EMAIL,
  OperationType,
  isOwnerEmail,
  isEmbeddedPreview,
  normalizeLocalhostForAuth,
  signInWithGoogle,
  signInWithEmail,
  registerWithEmail,
  setAccountPassword,
  signOutUser,
  onAuthStateChanged: (cb) => onAuthStateChanged(auth, cb),
  waitForAuthUser,
  loadOrCreateWorkspace,
  saveWorkspace,
  subscribeWorkspace,
  loadAdminLicenses,
  saveAdminLicense,
  deleteAdminLicense,
  loadAdminUsers,
  loadSentEmails,
  saveSentEmailLog,
  updateUserPlan,
  updateUserAdminTags,
  setUserTestAccountStatus,
  setUserMustChangePassword,
  clearMyMustChangePassword,
  getMyAccessRoles,
  createSupportTicket,
  listMySupportTickets,
  listAllSupportTickets,
  subscribeMySupportTickets,
  subscribeAllSupportTickets,
  addTicketMessage,
  updateTicketStatus,
  reopenTicket,
  submitTicketSurvey,
  toggleTicketTestFlag,
  toggleTicketImplemented,
  subscribeRoadmapItems,
  createRoadmapItem,
  updateRoadmapItemStatus,
  deleteRoadmapItem,
  voteRoadmapItem,
  saveHoleritePdf,
  getHoleritePdf,
};

window.dispatchEvent(new CustomEvent('finora-cloud-ready'));
