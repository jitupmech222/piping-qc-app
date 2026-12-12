// pfs-auth.js - Shared Supabase Authentication & Role Guard for PipeFlow Sys (PFS)
(function (global) {
  const PFS_ROLE_CONFIG = {
    admin:      { name: 'Admin',      email: 'admin@pipeflowsys.in',      allowed: ['all'] },
    mechanical: { name: 'Mechanical', email: 'mechanical@pipeflowsys.in', allowed: ['bending_issue', 'bend_entry', 'fitup_entry', 'weld_visual'] },
    qaqc:       { name: 'QA/QC',      email: 'qaqc@pipeflowsys.in',       allowed: ['ndt_clearance', 'fd'] },
    material:   { name: 'Material',   email: 'material@pipeflowsys.in',   allowed: [] },
    data:       { name: 'Data',       email: 'data@pipeflowsys.in',       allowed: [] }
  };

  const PFS_EMAIL_ALIAS = {
    admin:      'admin@pipeflowsys.in',
    mechanical: 'mechanical@pipeflowsys.in',
    mech:       'mechanical@pipeflowsys.in',
    bending:    'mechanical@pipeflowsys.in',
    fitup:      'mechanical@pipeflowsys.in',
    welding:    'mechanical@pipeflowsys.in',
    qaqc:       'qaqc@pipeflowsys.in',
    qa:         'qaqc@pipeflowsys.in',
    qc:         'qaqc@pipeflowsys.in',
    qcdc:       'qaqc@pipeflowsys.in',
    'qc/dc':    'qaqc@pipeflowsys.in',
    'qa/qc':    'qaqc@pipeflowsys.in',
    material:   'material@pipeflowsys.in',
    mat:        'material@pipeflowsys.in',
    mto:        'material@pipeflowsys.in',
    data:       'data@pipeflowsys.in'
  };

  function pfsResolveRoleFromUser(user) {
    if (!user) return '';
    const metaRole = user.app_metadata && user.app_metadata.role ? String(user.app_metadata.role).trim().toLowerCase() : '';
    if (metaRole && PFS_ROLE_CONFIG[metaRole]) return metaRole;

    const emailPrefix = String(user.email || '').split('@')[0].trim().toLowerCase();
    if (emailPrefix && PFS_ROLE_CONFIG[emailPrefix]) return emailPrefix;
    return metaRole || emailPrefix || '';
  }

  function pfsBuildUserObj(user) {
    const role = pfsResolveRoleFromUser(user);
    const cfg = PFS_ROLE_CONFIG[role] || { name: role.toUpperCase() || 'User', allowed: [] };
    return {
      id: user.id,
      email: user.email,
      username: role,
      role: role,
      name: cfg.name,
      allowed: cfg.allowed
    };
  }

  function pfsNormalizeLoginEmail(rawInput) {
    const clean = String(rawInput || '').trim().toLowerCase();
    if (!clean) return '';
    if (clean.includes('@')) return clean;
    return PFS_EMAIL_ALIAS[clean] || `${clean}@pipeflowsys.in`;
  }

  async function pfsSignIn(db, rawUserOrEmail, password) {
    const email = pfsNormalizeLoginEmail(rawUserOrEmail);
    if (!email || !password) {
      return { data: null, error: new Error('કૃપા કરીને User Name / Email અને Password બંને દાખલ કરો.') };
    }
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error || !data || !data.user) {
      return { data: null, error: error || new Error('Invalid Credentials') };
    }
    const userObj = pfsBuildUserObj(data.user);
    global.pfsCurrentUser = userObj;
    try {
      sessionStorage.setItem('piping_app_auth', JSON.stringify(userObj));
    } catch (e) {}
    return { data: { session: data.session, user: data.user, profile: userObj }, error: null };
  }

  async function pfsVerifyAccess(db, allowedRoles, opts) {
    const options = opts || {};
    const redirectUrl = options.redirectUrl || 'index.html';
    try {
      const { data: { session }, error } = await db.auth.getSession();
      if (error || !session || !session.user) {
        alert('⚠️ કૃપા કરીને પહેલા Login કરો!');
        window.location.href = redirectUrl;
        return null;
      }

      const userObj = pfsBuildUserObj(session.user);
      const roles = Array.isArray(allowedRoles) ? allowedRoles : ['all'];
      const isAllowed = roles.includes('all') || userObj.role === 'admin' || roles.includes(userObj.role);

      if (!isAllowed) {
        alert('⛔ Access Denied: આ વિભાગ વાપરવા માટે તમારી પાસે પરમિશન નથી!');
        window.location.href = redirectUrl;
        return null;
      }

      global.pfsCurrentUser = userObj;
      try {
        sessionStorage.setItem('piping_app_auth', JSON.stringify(userObj));
      } catch (e) {}

      const navSubEl = document.getElementById('navSubTitle');
      if (navSubEl) navSubEl.innerText = `| ${userObj.name}`;
      const adminTagEl = document.getElementById('adminSessionTag');
      if (adminTagEl) adminTagEl.innerText = `${userObj.name}: ${userObj.email}`;

      return userObj;
    } catch (err) {
      console.error('Auth verification failed:', err);
      alert('⚠️ Session Verification Error. કૃપા કરીને ફરી Login કરો.');
      window.location.href = redirectUrl;
      return null;
    }
  }

  async function pfsSignOut(db, redirectUrl) {
    try {
      await db.auth.signOut();
    } catch (e) {}
    global.pfsCurrentUser = null;
    try {
      sessionStorage.removeItem('piping_app_auth');
      sessionStorage.removeItem('qaqc_auth_passed');
      sessionStorage.removeItem('material_auth_passed');
      sessionStorage.removeItem('data_auth_passed');
      localStorage.removeItem('piping_app_auth');
    } catch (e) {}
    if (redirectUrl) {
      window.location.href = redirectUrl;
    }
  }

  global.PFS_ROLE_CONFIG = PFS_ROLE_CONFIG;
  global.pfsNormalizeLoginEmail = pfsNormalizeLoginEmail;
  global.pfsResolveRoleFromUser = pfsResolveRoleFromUser;
  global.pfsBuildUserObj = pfsBuildUserObj;
  global.pfsSignIn = pfsSignIn;
  global.pfsVerifyAccess = pfsVerifyAccess;
  global.pfsSignOut = pfsSignOut;
})(window);
