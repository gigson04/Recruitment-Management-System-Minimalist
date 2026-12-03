(() => {
    'use strict';
    const $ = (s, root = document) => root.querySelector(s);
    const $$ = (s, root = document) => [...root.querySelectorAll(s)];
    const state = { client: null, user: null, profile: null, pendingSignup: false, demo: false, page: document.body.dataset.page || 'dashboard', jobs: [], applications: [], profiles: [], applicants: [], currentRows: [], pageCache: {}, theme: 'system' };
    let profileLoad = null;
    let activeAppViewKey = null;
    let tutorialActive = false;
    let tutorialSteps = [];
    let tutorialIndex = 0;
    let tutorialTarget = null;
    let tutorialResizeHandler = null;
    const tutorialSeenInSession = new Set();
    const SCREENING_PASS_SCORE = Number(window.RMS_CONFIG?.SCREENING_PASS_SCORE ?? 70);
    const INTERVIEW_PASS_SCORE = Number(window.RMS_CONFIG?.INTERVIEW_PASS_SCORE ?? 70);
    const automaticResult = (score, threshold, pass, fail) => Number.isFinite(Number(score)) && score !== '' && score != null ? (Number(score) >= threshold ? pass : fail) : 'Pending';
    const roles = ['Administrator', 'HR Staff', 'HR Officer', 'Recruiter', 'Interviewer', 'Hiring Manager', 'Management', 'Applicant'];
    const access = {
        Administrator: ['dashboard', 'jobs', 'applicants', 'applications', 'screening', 'interviews', 'hiring', 'employees', 'users', 'reports', 'manuals'],
        'HR Staff': ['applicants', 'applications', 'screening', 'manuals'],
        'HR Officer': ['applicants', 'applications', 'screening', 'manuals'],
        Recruiter: ['jobs', 'screening', 'interviews', 'manuals'],
        Interviewer: ['interviews', 'manuals'],
        'Hiring Manager': ['applications', 'hiring', 'manuals'],
        Management: ['dashboard', 'reports', 'manuals'],
        Applicant: ['dashboard', 'jobs', 'my-profile', 'my-applications', 'manuals']
    };
    const roleAccess = access;
    const titles = { dashboard: 'Dashboard', jobs: 'Job postings', applicants: 'Applicants', applications: 'Applications', screening: 'Screening', interviews: 'Interviews', hiring: 'Hiring decisions', employees: 'Employees', users: 'User management', reports: 'Reports', 'my-profile': 'My profile', 'my-applications': 'My applications', manuals: 'User guide' };
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const friendly = e => {
        const m = String(e?.message || 'Something went wrong. Please try again.');
        if (e?.name === 'TimeoutError' || /timed out/i.test(m))
            return 'Supabase sign-in timed out. Check that this page can reach the configured Supabase project, then retry.';
        if (/row-level security|permission denied|not allowed/i.test(m))
            return 'You do not have permission to do that. If you believe this is an error, contact the system administrator.';
        if (/network|fetch/i.test(m))
            return 'Cannot reach Supabase. Check your internet connection and project configuration.';
        if (/duplicate key|already exists/i.test(m))
            return 'This record already exists.';
        return m.slice(0, 240);
    };
    function toast(msg, kind = 'info') { const t = $('#toast'); t.textContent = msg; t.dataset.kind = kind; t.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 3800); }
    function message(el, msg, isError = false) { el.textContent = msg; el.classList.toggle('error', isError); }
    function authFetch(input, init = {}) { const controller = new AbortController(), upstream = init.signal; let timedOut = false; const abort = () => controller.abort(upstream?.reason); if (upstream?.aborted)
        abort();
    else
        upstream?.addEventListener('abort', abort, { once: true }); const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 12000); return fetch(input, { ...init, signal: controller.signal }).then(response => { if (response.headers.get('X-RMS-Offline-Cache') === 'true') window.dispatchEvent(new Event('rms:offline-data')); return response; }).catch(error => { if (timedOut) {
        const timeout = new Error('Supabase Auth request timed out.');
        timeout.name = 'TimeoutError';
        throw timeout;
    } throw error; }).finally(() => { clearTimeout(timer); upstream?.removeEventListener('abort', abort); }); }
    function configured() { return window.RMS_CONFIG && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(window.RMS_CONFIG.SUPABASE_URL) && window.RMS_CONFIG.SUPABASE_ANON_KEY && !window.RMS_CONFIG.SUPABASE_ANON_KEY.includes('YOUR_'); }
    function showAuth(mode = 'login', msg = '') { if (tutorialActive) closeTutorial(false); state.pageCache = {}; activeAppViewKey = null; $('#startupScreen').classList.add('hidden'); $('#authScreen').classList.remove('hidden'); $('#appShell').classList.add('hidden'); $('#loginForm').classList.toggle('hidden', mode !== 'login'); $('#registerForm').classList.toggle('hidden', mode !== 'register'); $('#resetForm').classList.toggle('hidden', mode !== 'reset'); $('#updatePasswordForm').classList.toggle('hidden', mode !== 'update'); $('#authTitle').textContent = mode === 'register' ? 'Create account' : mode === 'reset' ? 'Reset password' : mode === 'update' ? 'Choose a new password' : 'Sign in'; $('#authSubtitle').textContent = mode === 'register' ? 'Create an applicant account to apply for open positions.' : mode === 'reset' ? 'We will email you a secure password reset link.' : mode === 'update' ? 'Choose a new password for your account.' : 'Sign in to continue to your workspace.'; $('#backToLogin').classList.toggle('hidden', mode === 'login'); $$('[data-auth-mode="register"],[data-auth-mode="reset"]').forEach(b => b.classList.toggle('hidden', mode !== 'login')); message($('#authMessage'), msg); }
    function nav() { const list = (roleAccess[state.profile.role] || []); $('#navigation').innerHTML = list.map(key => `<a class="nav-button ${state.page === key ? 'active' : ''}" href="#${esc(key)}" data-page="${esc(key)}">${esc(titles[key] || key)}</a>`).join(''); }
    function showApp() { const viewKey = `${state.user?.id || ''}:${state.profile?.role || ''}:${state.page}`; const shouldRender = activeAppViewKey !== viewKey; $('#startupScreen').classList.add('hidden'); $('#authScreen').classList.add('hidden'); $('#appShell').classList.remove('hidden'); $('#sidebarName').textContent = state.profile.full_name || state.user.email; $('#sidebarRole').textContent = state.demo ? 'Demo account' : state.profile.role; $('#userChip').textContent = state.demo ? `DEMO · ${state.profile.role}` : state.profile.role; $('#signOutButton').textContent = state.demo ? '↪ Exit demo' : '↪ Sign out'; const switcher = $('#demoAccountSelect'); if (switcher) { switcher.classList.toggle('hidden', !state.demo); switcher.value = state.demo ? state.profile.role : ''; } $('#demoBanner')?.remove(); nav(); if (shouldRender) renderPage(); updateConnectionBanner(); }
    function tutorialStorageKey() { const identity = state.user?.id; return identity ? `rms-tutorial-seen-v1:${identity}` : ''; }
    function tutorialPlan() {
        const role = state.profile?.role || 'Applicant';
        const firstPage = role === 'Applicant' || role === 'Recruiter' ? 'jobs' : role === 'Interviewer' ? 'interviews' : role === 'Management' ? 'reports' : role === 'Administrator' ? 'users' : 'applications';
        const firstPageTitle = titles[firstPage];
        const mobile = window.matchMedia('(max-width: 820px)').matches;
        return [
            { target: '.page-head', title: 'Welcome to your workspace', text: 'This is where you’ll work with recruitment records. The sections available to you depend on your role.' },
            { target: mobile ? '#menuButton' : `[data-page="${firstPage}"]`, title: mobile ? 'Open your menu' : `Start with ${firstPageTitle}`, text: mobile ? `Tap the menu button to find ${firstPageTitle}. Your menu shows the sections available to your role.` : role === 'Applicant' ? 'Browse open roles here. When you apply, you can follow progress in My applications.' : role === 'Interviewer' ? 'Your interview schedule and evaluation forms are in this section.' : role === 'Management' ? 'Open Reports for a snapshot of current recruitment activity.' : role === 'Hiring Manager' ? 'Review candidate applications here before making a selection.' : role === 'Administrator' ? 'Manage staff and account roles here.' : 'Review submitted applications and move each one through the recruitment process.' },
            { target: mobile ? '#themeButton' : '#navigation', title: mobile ? 'Choose your display' : 'Find the other sections', text: mobile ? 'Use this control to switch between the available color themes.' : 'Use these links to move between your dashboard and the other pages available to your role.' }
        ];
    }
    function positionTutorialCard() {
        const card = $('#tutorialCard');
        if (!card || !tutorialTarget) return;
        const rect = tutorialTarget.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        const gap = 16;
        let top = rect.bottom + gap;
        let placement = 'below';
        if (top + cardRect.height > window.innerHeight - 12 && rect.top - cardRect.height - gap > 12) {
            top = rect.top - cardRect.height - gap;
            placement = 'above';
        }
        top = Math.max(12, Math.min(top, window.innerHeight - cardRect.height - 12));
        const left = Math.max(12, Math.min(rect.left + rect.width / 2 - cardRect.width / 2, window.innerWidth - cardRect.width - 12));
        card.style.top = `${top}px`;
        card.style.left = `${left}px`;
        card.dataset.placement = placement;
        card.style.setProperty('--tutorial-arrow-x', `${Math.max(18, Math.min(rect.left + rect.width / 2 - left, cardRect.width - 18))}px`);
    }
    function closeTutorial(markSeen = true) {
        if (markSeen) {
            const key = tutorialStorageKey();
            if (key) tutorialSeenInSession.add(key);
            if (key) try { localStorage.setItem(key, '1'); } catch {}
        }
        tutorialActive = false;
        tutorialTarget?.classList.remove('tutorial-focus');
        tutorialTarget = null;
        if (tutorialResizeHandler) window.removeEventListener('resize', tutorialResizeHandler);
        tutorialResizeHandler = null;
        $('#tutorialCard')?.remove();
    }
    function renderTutorialCard() {
        if (!tutorialActive) return;
        const step = tutorialSteps[tutorialIndex];
        const mobile = window.matchMedia('(max-width: 820px)').matches;
        const targetSelector = mobile && tutorialIndex > 0 ? '#menuButton' : step.target;
        const target = document.querySelector(targetSelector) || document.querySelector('.page-head');
        if (!target) return closeTutorial();
        tutorialTarget?.classList.remove('tutorial-focus');
        tutorialTarget = target;
        target.classList.add('tutorial-focus');
        let card = $('#tutorialCard');
        if (!card) {
            card = document.createElement('section');
            card.id = 'tutorialCard';
            card.className = 'tutorial-card';
            card.setAttribute('role', 'dialog');
            card.setAttribute('aria-modal', 'false');
            card.setAttribute('aria-labelledby', 'tutorialTitle');
            document.body.append(card);
        }
        card.innerHTML = `<p class="tutorial-count">QUICK TOUR <span>·</span> CARD ${tutorialIndex + 1} OF ${tutorialSteps.length}</p><h2 id="tutorialTitle">${esc(step.title)}</h2><p class="tutorial-copy">${esc(step.text)}</p><div class="tutorial-actions"><button type="button" class="tutorial-skip" data-tutorial="skip">Skip tour</button><div><button type="button" class="button secondary" data-tutorial="back" ${tutorialIndex === 0 ? 'disabled' : ''}>Back</button><button type="button" class="button primary" data-tutorial="next">${tutorialIndex === tutorialSteps.length - 1 ? 'Finish' : 'Next'}</button></div></div>`;
        requestAnimationFrame(() => {
            positionTutorialCard();
            card.querySelector('[data-tutorial="next"]')?.focus({ preventScroll: true });
        });
    }
    function maybeStartTutorial() {
        if (tutorialActive || !state.profile) return;
        const key = tutorialStorageKey();
        if (!key) return;
        if (tutorialSeenInSession.has(key)) return;
        try { if (localStorage.getItem(key)) return; } catch {}
        tutorialSteps = tutorialPlan();
        tutorialIndex = 0;
        tutorialActive = true;
        tutorialResizeHandler = () => renderTutorialCard();
        window.addEventListener('resize', tutorialResizeHandler);
        renderTutorialCard();
    }
    async function loadProfile(user, session) { const headers = { apikey: window.RMS_CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${session.access_token}`, Accept: 'application/json' }; async function readRows(path) { const response = await authFetch(`${window.RMS_CONFIG.SUPABASE_URL}/rest/v1/${path}`, { headers }); let body; try {
        body = await response.json();
    }
    catch {
        body = null;
    } if (!response.ok)
        throw new Error(body?.message || body?.hint || `Profile lookup failed (HTTP ${response.status}).`); return Array.isArray(body) ? body : []; } const id = encodeURIComponent(user.id); const users = await readRows(`users?select=user_id,username,role,status,created_at&user_id=eq.${id}`); const applicantRows = await readRows(`applicants?select=applicant_id,first_name,last_name,email,status,created_at&auth_user_id=eq.${id}`); const applicant = applicantRows[0]; let data = users[0]; if (data)
        data = { id: data.user_id, applicant_id: applicant?.applicant_id, full_name: applicant ? [applicant.first_name, applicant.last_name].filter(Boolean).join(' ') : data.username, email: applicant?.email || user.email, role: data.role, status: data.status, created_at: data.created_at };
    else if (applicant)
        data = { id: user.id, applicant_id: applicant.applicant_id, full_name: [applicant.first_name, applicant.last_name].filter(Boolean).join(' '), email: applicant.email || user.email, role: 'Applicant', status: 'Active', created_at: applicant.created_at }; if (!data)
        throw new Error('Your Supabase sign-in succeeded, but no matching public.users or public.applicants account row exists. An administrator must link this account before it can use the applicant workspace.'); if (String(data.status || '').toLowerCase() !== 'active')
        throw new Error('This account is inactive. Contact the system administrator.'); if (!roles.includes(data.role))
        throw new Error(`Unrecognized account role: ${data.role}. Contact the system administrator.`); return data; }
    async function establishSession(session) { if (!session?.user)
        return; const userId = session.user.id; try {
        message($('#authMessage'), 'Signed in. Loading your account…');
        state.user = session.user;
        const pending = profileLoad?.id === userId ? profileLoad.promise : (profileLoad = { id: userId, promise: loadProfile(session.user, session) }).promise;
        try {
            state.profile = await pending;
        }
        finally {
            if (profileLoad?.promise === pending)
                profileLoad = null;
        }
        if (state.user?.id !== userId)
            return;
        const allowed = roleAccess[state.profile.role] || [];
        const requested = location.hash.slice(1) || document.body.dataset.page || 'dashboard';
        if (allowed.includes(requested))
            state.page = requested;
        else if (!allowed.includes(state.page))
            state.page = allowed[0] || 'dashboard';
        showApp();
    }
    catch (e) {
        const sameUser = state.user?.id === userId;
        if (sameUser) {
            await state.client.auth.signOut({ scope: 'local' });
            state.user = null;
            state.profile = null;
        }
        if (sameUser || !state.user)
            showAuth('login', friendly(e));
    } }
    const pageViews = window.RMSPageViews({ state, $, access: roleAccess, titles, esc, toast, renderPage, field, openDialog });
    const { pageHead, count, localDate, fetchJobs, applicationContext, table, jobRows,
        renderDashboard, renderJobs, renderApplicants, openApplicant, renderMyProfile,
        saveMyProfile, renderApplications, renderScreening, renderInterviews,
        renderHiring, renderEmployees, convertEmployee, renderUsers,
        renderReports, renderManuals } = pageViews;
    let pageRenderId = 0;
    async function renderPage() {
        if (navigator.onLine && staleDataUsed) { staleDataUsed = false; updateConnectionBanner(); }
        nav();
        const root = $('#pageRoot');
        const renderId = ++pageRenderId;
        const requestedPage = state.page;
        activeAppViewKey = `${state.user?.id || ''}:${state.profile?.role || ''}:${requestedPage}`;
        root.innerHTML = loadingSkeleton();
        root.setAttribute('aria-busy', 'true');
        try {
        let html;
        switch (requestedPage) {
            case 'dashboard':
                html = await renderDashboard();
                break;
            case 'jobs':
                html = await renderJobs();
                break;
            case 'applicants':
                html = await renderApplicants();
                break;
            case 'my-profile':
                html = await renderMyProfile();
                break;
            case 'applications':
            case 'my-applications':
                html = await renderApplications();
                break;
            case 'screening':
                html = await renderScreening();
                break;
            case 'interviews':
                html = await renderInterviews();
                break;
            case 'hiring':
                html = await renderHiring();
                break;
            case 'employees':
                html = await renderEmployees();
                break;
            case 'users':
                html = await renderUsers();
                break;
            case 'reports':
                html = await renderReports();
                break;
            case 'manuals':
                html = renderManuals();
                break;
            default: html = await renderDashboard();
        }
        if (renderId === pageRenderId && requestedPage === state.page) {
            root.innerHTML = html;
            state.pageCache[`${state.profile?.role || 'unknown'}:${requestedPage}`] = html;
            maybeStartTutorial();
        }
    }
    catch (e) {
        if (renderId === pageRenderId && requestedPage === state.page) {
            const cachedPage = !navigator.onLine && state.pageCache[`${state.profile?.role || 'unknown'}:${requestedPage}`];
            if (cachedPage) {
                root.innerHTML = `<section class="offline-stale" role="status"><div><strong>You are offline</strong><p>Showing the last version of this page from this session. Editing and saving require a connection.</p></div><button class="button secondary" data-action="retry">Reconnect and refresh</button></section><div class="offline-cached">${cachedPage}</div>`;
                root.querySelectorAll('.offline-cached [data-action]').forEach(button => { button.disabled = true; });
                return;
            }
            const guidance = navigator.onLine ? 'Check your connection or access, then try again. If this keeps happening, contact your administrator.' : 'You are offline. Reconnect to the internet, then try loading this page again.';
            root.innerHTML = `${pageHead(titles[requestedPage] || 'Workspace', 'This page could not load its latest information.')}<section class="panel panel-pad state-error" role="alert"><span class="state-kicker">PAGE LOAD ERROR</span><h2>We could not load ${esc((titles[requestedPage] || 'this page').toLowerCase())}.</h2><p>${esc(friendly(e))}</p><p class="muted">${guidance}</p><button class="button primary" data-action="retry">Try again</button></section>`;
        }
        console.error('RMS page load error:', e);
    } finally {
        if (renderId === pageRenderId) root.removeAttribute('aria-busy');
    } }
    function loadingSkeleton() { return '<section class="loading-state" role="status" aria-label="Loading page"><span class="visually-hidden">Loading page content</span><div class="skeleton-heading"></div><div class="skeleton-copy"></div><div class="skeleton-stats"><i></i><i></i><i></i><i></i></div><div class="skeleton-panel"><i></i><i></i><i></i><i></i></div></section>'; }
    function field(name, label, type = 'text', required = true, value = '', options = []) { let input; if (type === 'select')
        input = `<select name="${name}" ${required ? 'required' : ''}>${options.map(o => { const ov = typeof o === 'object' ? o.value : o; const ol = typeof o === 'object' ? o.label : o; return `<option value="${esc(ov)}" ${String(value) === String(ov) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
    else if (type === 'textarea')
        input = `<textarea name="${name}" rows="4" maxlength="5000" ${required ? 'required' : ''}>${esc(value)}</textarea>`;
    else
        input = `<input name="${name}" type="${type}" value="${esc(value)}" ${required ? 'required' : ''} ${type === 'number' ? 'min="0" max="100000000"' : ''} ${type === 'date' ? '' : ''} maxlength="5000">`; return `<label>${esc(label)}${input}</label>`; }
    function openDialog(title, fields, save, eyebrow = 'RECORD') { const d = $('#recordDialog'); $('#dialogSave').disabled = false; $('#dialogTitle').textContent = title; $('#dialogEyebrow').textContent = eyebrow; $('#dialogFields').innerHTML = fields; message($('#dialogMessage'), ''); d.showModal(); state.dialogSave = save; }
    const recordActions = window.RMSRecordActions({
        state, $, esc, roles, field, openDialog, toast, localDate, fetchJobs,
        applicationContext, renderPage, SCREENING_PASS_SCORE, INTERVIEW_PASS_SCORE,
        automaticResult
    });
    const { openJob, applyJob, updateApplication, openScreening, openInterview,
        selectCandidate, openHiring, openUser } = recordActions;
    async function handleAction(btn) { const a = btn.dataset.action, id = btn.dataset.id; try {
        if (a === 'new-job' || a === 'edit-job') {
            if (!state.jobs.length)
                await fetchJobs();
            return openJob(a === 'edit-job' ? id : null);
        }
        if (a === 'new-applicant' || a === 'edit-applicant')
            return openApplicant(a === 'edit-applicant' ? id : null);
        if (a === 'apply')
            return applyJob(id);
        if (a === 'toggle-job') {
            const next = btn.dataset.status === 'Open' ? 'Closed' : 'Open';
            const job = state.jobs.find(item => item.id === id);
            if (next === 'Open' && job?.closing_date && job.closing_date < localDate()) {
                throw new Error('This posting has passed its closing date. Edit the posting and choose a future closing date before reopening it.');
            }
            const { error } = await state.client.from('job_postings').update({ status: next, updated_at: new Date().toISOString() }).eq('job_id', id);
            if (error)
                throw error;
            toast(`Position ${next.toLowerCase()}.`);
            return renderPage();
        }
        if (a === 'update-application')
            return updateApplication(id, btn.dataset.status);
        if (a === 'select-candidate')
            return selectCandidate(id);
        if (a === 'new-screening')
            return openScreening();
        if (a === 'edit-screening') {
            let rubric = [];
            try { rubric = JSON.parse(btn.dataset.rubric || '[]'); } catch { rubric = []; }
            return openScreening(id, btn.dataset.application, btn.dataset.score, btn.dataset.result, btn.dataset.remarks, rubric);
        }
        if (a === 'new-interview')
            return openInterview();
        if (a === 'edit-interview') {
            let rubric = {};
            try { rubric = JSON.parse(btn.dataset.rubric || '{}'); } catch { rubric = {}; }
            return openInterview(id, btn.dataset.application, btn.dataset.scheduled, btn.dataset.score, btn.dataset.result, btn.dataset.status, btn.dataset.remarks, btn.dataset.interviewer, rubric);
        }
        if (a === 'new-hiring')
            return openHiring();
        if (a === 'convert-employee')
            return convertEmployee();
        if (a === 'edit-user')
            return openUser(id, btn.dataset.role, btn.dataset.status, btn.dataset.name);
        if (a === 'clear-job-filters') {
            ['jobSearch', 'jobDepartmentFilter', 'jobTypeFilter', 'jobStatusFilter'].forEach(id => { const input = $(`#${id}`); if (input) input.value = ''; });
            return filterJobList();
        }
        if (a === 'clear-applicant-search') {
            const input = $('#applicantSearch');
            if (input) input.value = '';
            return input?.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (a === 'retry')
            return renderPage();
        if (a === 'export-applications')
            return exportApplications();
    }
    catch (e) {
        console.error(e);
        if ($('#recordDialog').open)
            message($('#dialogMessage'), friendly(e), true);
        else
            toast(friendly(e));
    } }
    async function exportApplications() {
        const { data, error } = await state.client
            .from('applications')
            .select('application_id,job_id,applicant_id,status,created_at,application_date');
        if (error) throw error;

        const rows = [
            ['application_id', 'job_id', 'applicant_id', 'status', 'created_at'],
            ...(data || []).map(row => [
                row.application_id,
                row.job_id,
                row.applicant_id,
                row.status,
                row.created_at || row.application_date
            ])
        ];
        const csv = rows.map(row => row.map(value => {
            let text = String(value ?? '');
            if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
            return `"${text.replace(/"/g, '""')}"`;
        }).join(',')).join('\r\n');

        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'applications.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('CSV export created. Handle applicant data securely.', 'success');
    }
    document.addEventListener('click', async (e) => { const tutorialButton = e.target.closest('[data-tutorial]'); if (tutorialButton) {
        e.preventDefault();
        const action = tutorialButton.dataset.tutorial;
        if (action === 'skip') return closeTutorial();
        if (action === 'back') tutorialIndex = Math.max(0, tutorialIndex - 1);
        if (action === 'next') {
            if (tutorialIndex >= tutorialSteps.length - 1) return closeTutorial();
            tutorialIndex++;
        }
        return renderTutorialCard();
    } if (tutorialActive && !e.target.closest('#tutorialCard')) closeTutorial(); const navLink = e.target.closest('[data-page]'); if (navLink) {
        e.preventDefault();
        const next = navLink.dataset.page;
        if (!(roleAccess[state.profile?.role] || []).includes(next))
            return toast('Your role cannot access that page.');
        $('#sidebar').classList.remove('open');
        $('#mobileOverlay').classList.remove('show');
        $('#menuButton').setAttribute('aria-expanded', 'false');
        if (next === state.page) return;
        state.page = next;
        history.replaceState(null, '', `#${next}`);
        return renderPage();
    } const action = e.target.closest('[data-action]'); if (action)
        return handleAction(action); const auth = e.target.closest('[data-auth-mode]'); if (auth)
        return showAuth(auth.dataset.authMode); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && tutorialActive) closeTutorial(); });
    document.addEventListener('submit', async (e) => {
        if (e.target.id !== 'applicantProfileForm') return;
        e.preventDefault();
        const form = e.target;
        const button = form.querySelector('button[type="submit"]');
        const output = $('#profileSaveMessage', form);
        button.disabled = true;
        message(output, 'Saving profile…');
        try { await saveMyProfile(form); }
        catch (error) { message(output, friendly(error), true); }
        finally { button.disabled = false; }
    });
    function filterJobList() {
        const term = ($('#jobSearch')?.value || '').trim().toLowerCase();
        const department = $('#jobDepartmentFilter')?.value || '';
        const type = $('#jobTypeFilter')?.value || '';
        const status = $('#jobStatusFilter')?.value || '';
        const jobs = state.jobs.filter(job =>
            `${job.title} ${job.department || ''} ${job.employment_type || ''} ${job.description || ''} ${job.qualifications || ''}`.toLowerCase().includes(term) &&
            (!department || job.department === department) &&
            (!type || job.employment_type === type) &&
            (!status || job.status === status)
        );
        const root = $('#jobTable');
        if (root) root.innerHTML = table('', ['POSITION', 'TYPE', 'DEADLINE', 'STATUS', 'ACTION'], jobRows(jobs, state.profile.role === 'Applicant'), 'No matching positions', 'Try a shorter search or change the selected filters.', '<button class="button secondary" data-action="clear-job-filters">Clear search and filters</button>');
    }
    document.addEventListener('change', e => {
        if (['jobDepartmentFilter', 'jobTypeFilter', 'jobStatusFilter'].includes(e.target.id)) filterJobList();
    });
    document.addEventListener('input', e => {
        if (e.target.matches('[data-screening-score]')) {
            const inputs = $$('#dialogFields [data-screening-score]');
            const values = inputs.map(input => input.value.trim());
            const entered = values.filter(value => value !== '').length;
            const total = inputs.reduce((sum, input) => sum + (input.value.trim() === '' ? 0 : Number(input.value)), 0);
            const totalElement = $('#screeningTotal strong');
            if (totalElement) totalElement.textContent = entered === inputs.length ? `${total.toFixed(2).replace(/\.00$/, '')} / 100` : entered ? `${total.toFixed(2).replace(/\.00$/, '')} / 100 (partial)` : '— / 100';
            const resultElement = $('#screeningResult');
            if (resultElement) resultElement.value = entered === inputs.length ? automaticResult(total, SCREENING_PASS_SCORE, 'Qualified', 'Not Qualified') : 'Pending';
        }
        if (e.target.matches('[data-interview-score]')) {
            const inputs = $$('#dialogFields [data-interview-score]');
            const values = inputs.map(input => input.value.trim());
            const entered = values.filter(value => value !== '').length;
            const total = inputs.reduce((sum, input) => sum + (input.value.trim() === '' ? 0 : Number(input.value)), 0);
            const totalElement = $('#interviewTotal strong');
            if (totalElement) totalElement.textContent = entered === inputs.length ? `${total.toFixed(2).replace(/\.00$/, '')} / 100` : entered ? `${total.toFixed(2).replace(/\.00$/, '')} / 100 (partial)` : '— / 100';
            const resultElement = $('#interviewResult');
            if (resultElement) resultElement.value = entered === inputs.length ? automaticResult(total, INTERVIEW_PASS_SCORE, 'Passed', 'Failed') : 'Pending';
        }
        if (e.target.id === 'applicantSearch') {
        const term = e.target.value.toLowerCase();
        const records = state.applicants.filter(a => `${a.applicant_no || ''} ${a.first_name || ''} ${a.last_name || ''} ${a.email || ''}`.toLowerCase().includes(term));
        const rows = records.map(a => `<tr><td><strong>${esc([a.first_name, a.last_name].filter(Boolean).join(' ') || 'Applicant')}</strong><span class="subcell">${esc(a.applicant_no || 'No applicant number')}</span></td><td>${esc(a.email || '—')}<span class="subcell">${esc(a.contact_no || '')}</span></td><td>${esc(a.education || '—')}</td><td><span class="pill">${esc(a.status || 'Active')}</span></td><td><button class="action-link" data-action="edit-applicant" data-id="${esc(a.applicant_id)}">Edit profile</button></td></tr>`);
        $('#applicantTable').innerHTML = table('', ['APPLICANT', 'CONTACT', 'EDUCATION', 'STATUS', 'ACTION'], rows, 'No matching applicants', 'Check the spelling or search by name, number, or email.', '<button class="button secondary" data-action="clear-applicant-search">Clear search</button>');
    } if (e.target.id === 'jobSearch') filterJobList(); });
    $('#loginForm').addEventListener('submit', async (e) => { e.preventDefault(); const auth = state.client?.auth; if (typeof auth?.signInWithPassword !== 'function') { message($('#authMessage'), 'The sign-in service is unavailable. Reload the page and try again.', true); return; } const form = e.currentTarget, b = $('button[type="submit"]', form), originalButton = b.innerHTML; b.disabled = true; form.setAttribute('aria-busy', 'true'); b.textContent = 'Signing in…'; message($('#authMessage'), 'Signing in…'); let timer; try {
        const result = await Promise.race([state.client.auth.signInWithPassword({ email: $('#loginEmail').value.trim(), password: $('#loginPassword').value }), new Promise((_, reject) => { timer = setTimeout(() => { const error = new Error('Supabase Auth request timed out.'); error.name = 'TimeoutError'; reject(error); }, 12000); })]);
        if (result.error)
            throw result.error;
        await establishSession(result.data.session);
    }
    catch (err) {
        message($('#authMessage'), friendly(err), true);
    }
    finally {
        clearTimeout(timer);
        form.removeAttribute('aria-busy');
        b.innerHTML = originalButton;
        b.disabled = false;
    } });
    $('#registerForm').addEventListener('submit', async (e) => { e.preventDefault(); const name = $('#registerName').value.trim(), email = $('#registerEmail').value.trim(), password = $('#registerPassword').value; if (name.length < 2)
        return message($('#authMessage'), 'Please enter your full name.', true); if (password.length < 10)
        return message($('#authMessage'), 'Use a password with at least 10 characters.', true); const b = $('button[type="submit"]', e.currentTarget); b.disabled = true; state.pendingSignup = true; try {
        const { data, error } = await state.client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname, data: { account_type: 'Applicant', full_name: name, first_name: name.split(/\s+/)[0] || 'Applicant', last_name: name.split(/\s+/).slice(1).join(' ') || 'User' } } });
        if (error)
            throw error;
        if (data.session)
            await state.client.auth.signOut({ scope: 'local' });
        state.pendingSignup = false;
        showAuth('login', 'Account created. Confirm your email if required. Your applicant profile is created and linked automatically when the applicant self-registration SQL setup is installed. Sign in after email confirmation and complete your profile before applying.');
    }
    catch (err) {
        state.pendingSignup = false;
        message($('#authMessage'), friendly(err), true);
    }
    finally {
        b.disabled = false;
    } });
    $('#resetForm').addEventListener('submit', async (e) => { e.preventDefault(); try {
        const email = $('#resetEmail').value.trim();
        const { error } = await state.client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + '?mode=reset' });
        if (error)
            throw error;
        message($('#authMessage'), 'If this email is registered, a password reset link will be sent. Check your inbox.');
    }
    catch (err) {
        message($('#authMessage'), friendly(err), true);
    } });
    $('#updatePasswordForm').addEventListener('submit', async (e) => { e.preventDefault(); const password = $('#newPassword').value, confirm = $('#confirmNewPassword').value; if (password.length < 10)
        return message($('#authMessage'), 'Use at least 10 characters.', true); if (password !== confirm)
        return message($('#authMessage'), 'Passwords do not match.', true); try {
        const { error } = await state.client.auth.updateUser({ password });
        if (error)
            throw error;
        $('#updatePasswordForm').reset();
        showAuth('login', 'Password updated. Sign in using your new password.');
    }
    catch (err) {
        message($('#authMessage'), friendly(err), true);
    } });
    $('#signOutButton').addEventListener('click', async () => { if (state.demo) { location.reload(); return; } const { error } = await state.client.auth.signOut(); if (error)
        toast(friendly(error));
    else {
        state.user = null;
        state.profile = null;
        showAuth('login', 'You have signed out.');
    } });
    $('#menuButton').addEventListener('click', () => { const open = $('#sidebar').classList.toggle('open'); $('#mobileOverlay').classList.toggle('show', open); $('#menuButton').setAttribute('aria-expanded', String(open)); });
    $('#mobileOverlay').addEventListener('click', () => { $('#sidebar').classList.remove('open'); $('#mobileOverlay').classList.remove('show'); $('#menuButton').setAttribute('aria-expanded', 'false'); });
    $('#themeButton').addEventListener('click', () => { const root = document.documentElement; const current = root.dataset.theme; const next = current === 'light' ? 'dark' : current === 'dark' ? 'system' : 'light'; root.dataset.theme = next; localStorage.setItem('rms-theme', next); toast(`Theme: ${next}`); });
    $('#demoAccountSelect')?.addEventListener('change', e => { const role = e.currentTarget.value; if (!state.demo) return; const account = window.RMSDemo.accounts[role]; if (!account) return; state.user = { id: account.id, email: account.email }; state.profile = { ...account }; state.client.setAccount(account); state.page = (roleAccess[role] || ['dashboard'])[0]; activeAppViewKey = null; history.replaceState(null, '', `#${state.page}`); showApp(); });
    $('#recordDialog').addEventListener('click', (e) => { if (e.target.closest('[data-dialog-close]')) {
        state.dialogSave = null;
        $('#recordDialog').close();
    } });
    $('#recordDialog').addEventListener('close', () => { state.dialogSave = null; });
    $('#recordForm').addEventListener('submit', async (e) => { e.preventDefault(); if (!state.dialogSave)
        return; const b = $('#dialogSave'); b.disabled = true; message($('#dialogMessage'), 'Saving…'); try {
        await state.dialogSave(e.currentTarget);
    }
    catch (err) {
        console.error(err);
        message($('#dialogMessage'), friendly(err), true);
    }
    finally {
        b.disabled = false;
    } });
    let staleDataUsed = false;
    function updateConnectionBanner() {
        let banner = $('#connectionBanner');
        if (!navigator.onLine || staleDataUsed) {
            if (!banner) {
                banner = document.createElement('div');
                banner.id = 'connectionBanner';
                banner.className = 'connection-banner';
                banner.setAttribute('role', 'status');
                const topbar = $('.topbar');
                if (topbar) topbar.after(banner);
            }
            banner.textContent = !navigator.onLine
                ? 'You are offline. You can review saved records and use local filters; live updates and saves need a connection.'
                : 'Showing previously saved records because the live data request failed.';
        } else if (banner) banner.remove();
    }
    window.addEventListener('rms:offline-data', () => { staleDataUsed = true; updateConnectionBanner(); });
    window.addEventListener('offline', updateConnectionBanner);
    window.addEventListener('online', updateConnectionBanner);
    updateConnectionBanner();
    async function registerOfflineWorker() { if (!('serviceWorker' in navigator) || !window.isSecureContext) return; try { await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; } catch (error) { console.warn('RMS offline support could not start in this browser.', error); } }
    function clearOfflineReads(userId) { if (!userId || !('serviceWorker' in navigator)) return; const send = worker => worker?.postMessage({ type: 'CLEAR_USER_READS', userId }); if (navigator.serviceWorker.controller) send(navigator.serviceWorker.controller); else navigator.serviceWorker.ready.then(registration => send(registration.active)).catch(() => {}); }
    $('#demoButton')?.addEventListener('click', () => { state.demo = true; state.client = window.RMSDemo.createClient(); const account = window.RMSDemo.accounts.Administrator; state.user = { id: account.id, email: account.email }; state.profile = { ...account }; state.client.setAccount(account); state.page = 'dashboard'; activeAppViewKey = null; showApp(); });
    async function boot() { const saved = localStorage.getItem('rms-theme'); if (['light', 'dark', 'system'].includes(saved))
        document.documentElement.dataset.theme = saved;
    else
        document.documentElement.dataset.theme = 'system';
    try { localStorage.removeItem('rms-functional-demo-session-v1'); localStorage.removeItem('rms-functional-demo-db-v2'); } catch {}
    await registerOfflineWorker();
    if (!configured()) {
        showAuth('login', 'Setup required: edit js/config.js and add your Supabase project URL and publishable/anon key.');
        document.querySelectorAll('#authScreen input,#loginForm button,#registerForm button,#resetForm button,#updatePasswordForm button,.auth-links button').forEach(x => x.disabled = true);
        return;
    } if (!window.supabase?.createClient) {
        showAuth('login', 'Supabase client failed to load. Check your connection and reload.');
        return;
    } state.client = window.supabase.createClient(window.RMS_CONFIG.SUPABASE_URL, window.RMS_CONFIG.SUPABASE_ANON_KEY, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }, global: { fetch: authFetch } }); const hash = location.hash.slice(1); if (new URLSearchParams(location.search).get('mode') === 'reset' || hash.includes('type=recovery')) {
        showAuth('update', 'Enter a new password for your account.');
    }
    else if (roleAccess[state.profile?.role]?.includes(document.body.dataset.page || hash))
        state.page = document.body.dataset.page || hash; state.client.auth.onAuthStateChange((event, session) => { if (event === 'SIGNED_OUT') { clearOfflineReads(state.user?.id); state.user = null; state.profile = null; state.pageCache = {}; activeAppViewKey = null; } if ((new URLSearchParams(location.search).get('mode') === 'reset' || location.hash.includes('type=recovery')) && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) {
        showAuth('update', 'Enter a new password for your account.');
        return;
    } if (session?.user && !state.pendingSignup)
        setTimeout(() => establishSession(session), 0); }); const { data, error } = await state.client.auth.getSession(); if (error)
        showAuth('login', friendly(error));
    else if (new URLSearchParams(location.search).get('mode') === 'reset' || location.hash.includes('type=recovery'))
        showAuth('update', 'Enter a new password for your account.');
    else if (data.session)
        await establishSession(data.session);
    else
        showAuth('login'); }
    boot().catch(e => { console.error(e); showAuth('login', friendly(e)); });
})();
