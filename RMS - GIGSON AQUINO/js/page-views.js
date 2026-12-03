window.RMSPageViews = function (dependencies) {
    const { state, $, access, titles, esc, toast, renderPage, field, openDialog } = dependencies;
    function pageHead(title, desc, action = '') { return `<div class="page-head"><div><h1 class="page-title">${esc(title)}</h1><p class="page-description">${esc(desc)}</p></div>${action}</div>`; }
    function empty(title, desc, nextStep = '') { return `<div class="empty"><strong>${esc(title)}</strong><p>${esc(desc)}</p>${nextStep ? `<div class="empty-next">${nextStep}</div>` : ''}</div>`; }
    function nextPageButton(page, label) { return (access[state.profile?.role] || []).includes(page) ? `<button class="button secondary" data-page="${page}">${esc(label)}</button>` : ''; }
    function stat(label, value) { return `<div class="stat"><div class="stat-label">${esc(label)}</div><div class="stat-value">${value}</div><div class="muted">${state.demo ? 'Fictional demo data' : 'Database count'}</div></div>`; }
    const dataTables = { rms_job_postings: { table: 'job_postings', key: 'job_id' }, rms_applications: { table: 'applications', key: 'application_id' }, rms_screenings: { table: 'screenings', key: 'screening_id' }, rms_interviews: { table: 'interviews', key: 'interview_id' }, rms_hiring_decisions: { table: 'hiring', key: 'hiring_id' } };
    async function count(table, query) { const mapped = dataTables[table] || { table, key: 'id' }; let q = state.client.from(mapped.table).select(mapped.key, { count: 'exact', head: true }); if (query)
        q = query(q); const { count, error } = await q; if (error)
        throw error; return count || 0; }
    async function renderDashboard() {
        const role = state.profile.role;
        if (role === 'Management') return renderManagementDashboard();
        let cards = [];
        let charts = '';
        if (role === 'Applicant') {
            const today = localDate();
            const [open, mine] = await Promise.all([count('rms_job_postings', q => q.eq('status', 'Open').or(`closing_date.is.null,closing_date.gte.${today}`)), state.profile.applicant_id ? count('rms_applications', q => q.eq('applicant_id', state.profile.applicant_id)) : 0]);
            cards = [stat('Open positions', open), stat('Applications', mine)];
        }
        else {
            const [jobs, apps, interviews, hired] = await Promise.all([count('rms_job_postings'), count('rms_applications'), count('rms_interviews', q => q.gte('interview_date', localDate()).in('status', ['Scheduled', 'Rescheduled'])), count('rms_hiring_decisions', q => q.eq('status', 'Hired'))]);
            cards = [stat('Job postings', jobs), stat('Applications', apps), stat('Upcoming interviews', interviews), stat('Hired', hired)];
        }
        if (role !== 'Applicant' && role !== 'Interviewer') {
            const [jobRows, applicationRows, hireRows, screeningRows, interviewRows] = await Promise.all([
                state.client.from('job_postings').select('job_id,job_title,department,vacancies,status'),
                state.client.from('applications').select('job_id,status'),
                state.client.from('hiring').select('hiring_date,status').eq('status', 'Hired'),
                state.client.from('screenings').select('result'),
                state.client.from('interviews').select('result,status')
            ]);
            for (const result of [jobRows, applicationRows, hireRows, screeningRows, interviewRows]) if (result.error) throw result.error;
            const applicationsByJob = new Map(), pipelineCounts = new Map(), vacanciesByDepartment = new Map(), hiresByMonth = new Map(), screeningCounts = new Map(), interviewCounts = new Map();
            for (const application of applicationRows.data || []) {
                applicationsByJob.set(application.job_id, (applicationsByJob.get(application.job_id) || 0) + 1);
                pipelineCounts.set(application.status || 'Unknown', (pipelineCounts.get(application.status || 'Unknown') || 0) + 1);
            }
            for (const job of jobRows.data || []) if (job.status === 'Open') vacanciesByDepartment.set(job.department || 'Unassigned', (vacanciesByDepartment.get(job.department || 'Unassigned') || 0) + Math.max(0, Number(job.vacancies) || 0));
            for (const hire of hireRows.data || []) if (hire.hiring_date) { const month = String(hire.hiring_date).slice(0, 7); hiresByMonth.set(month, (hiresByMonth.get(month) || 0) + 1); }
            for (const screening of screeningRows.data || []) { const result = screening.result || 'Pending'; screeningCounts.set(result, (screeningCounts.get(result) || 0) + 1); }
            for (const interview of interviewRows.data || []) { const result = interview.status === 'Completed' ? (interview.result || 'Pending') : 'Pending'; interviewCounts.set(result, (interviewCounts.get(result) || 0) + 1); }
            const chart = (title, entries) => {
                const pairs = entries.filter(([, value]) => value > 0).slice(0, 6), max = Math.max(1, ...pairs.map(([, value]) => value));
                const content = pairs.length ? pairs.map(([label, value]) => { const width = Math.max(0, Math.min(100, Math.round(value / max * 100))); return `<div class="pipeline-row"><div class="pipeline-label"><span>${esc(label)}</span><strong>${value}</strong></div><div class="pipeline-track"><span class="pipeline-fill w-${width}"></span></div></div>`; }).join('') : empty('No chart data yet', 'Records will appear as the workflow is used.');
                return `<section class="panel panel-pad"><div class="section-head"><h2>${esc(title)}</h2><span class="micro">CURRENT RECORDS</span></div>${content}</section>`;
            };
            const jobsById = new Map((jobRows.data || []).map(job => [job.job_id, job.job_title]));
            const topJobs = [...applicationsByJob].map(([id, value]) => [jobsById.get(id) || 'Position', value]).sort((a, b) => b[1] - a[1]);
            charts = `<div class="report-grid dashboard-charts">${chart('Applicants per job', topJobs)}${chart('Applicants by status', [...pipelineCounts])}${chart('Recruitment pipeline', [...pipelineCounts])}${chart('Open vacancies by department', [...vacanciesByDepartment])}${chart('Hires by month', [...hiresByMonth].sort((a, b) => a[0].localeCompare(b[0])).slice(-6))}${chart('Screening results', [...screeningCounts])}${chart('Interview results', [...interviewCounts])}</div>`;
        }
        const applicantNotice = role === 'Applicant' && !state.profile.applicant_id ? '<div class="panel panel-pad applicant-notice"><strong>Applicant account needs linking</strong><p>Ask the recruitment administrator to link your existing applicant record by setting <code>applicants.auth_user_id</code> to your Supabase user ID. Applying and application tracking need that link.</p></div>' : charts;
        return `${pageHead('Dashboard', `Welcome, ${state.profile.full_name || state.user.email}. Your workspace is ready.`)}<div class="stats-grid">${cards.join('')}</div>${applicantNotice}`;
    }
    async function managementSnapshot() { const { data, error } = await state.client.rpc('rms_management_snapshot'); if (error) throw error; return data || {}; }
    function snapshotChart(title, entries) { const pairs = (entries || []).filter(item => Number(item.value) > 0).slice(0, 8), max = Math.max(1, ...pairs.map(item => Number(item.value))); const body = pairs.length ? pairs.map(item => { const width = Math.max(0, Math.min(100, Math.round(Number(item.value) / max * 100))); return `<div class="pipeline-row"><div class="pipeline-label"><span>${esc(item.label)}</span><strong>${Number(item.value)}</strong></div><div class="pipeline-track"><span class="pipeline-fill w-${width}"></span></div></div>`; }).join('') : empty('No chart data yet', 'Aggregate counts appear as recruitment records are added.'); return `<section class="panel panel-pad"><div class="section-head"><h2>${esc(title)}</h2><span class="micro">AGGREGATE TOTALS</span></div>${body}</section>`; }
    async function renderManagementDashboard() { const snapshot = await managementSnapshot(), counts = snapshot.counts || {}; const cards = [stat('Job postings', counts.jobs || 0), stat('Applications', counts.applications || 0), stat('Upcoming interviews', counts.upcomingInterviews || 0), stat('Hired', counts.hired || 0)]; const charts = `<div class="report-grid dashboard-charts">${snapshotChart('Applications by stage', snapshot.applicationsByStatus)}${snapshotChart('Applicants per job', snapshot.applicantsPerJob)}${snapshotChart('Open vacancies by department', snapshot.openVacanciesByDepartment)}${snapshotChart('Hires by month', snapshot.hiresByMonth)}${snapshotChart('Screening results', snapshot.screeningResults)}${snapshotChart('Interview results', snapshot.interviewResults)}</div>`; return `${pageHead('Dashboard', `Welcome, ${state.profile.full_name || state.user.email}. Your workspace is ready.`)}<div class="stats-grid">${cards.join('')}</div>${charts}`; }
    function localDate() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
    async function fetchJobs() { let q = state.client.from('job_postings').select('job_id,job_code,job_title,department,employment_type,description,qualifications,posting_date,closing_date,vacancies,status,created_at').order('created_at', { ascending: false }); if (state.profile.role === 'Applicant') {
        const today = localDate();
        q = q.eq('status', 'Open').or(`closing_date.is.null,closing_date.gte.${today}`);
    } const { data, error } = await q; if (error)
        throw error; state.jobs = (data || []).map(j => ({ ...j, id: j.job_id, title: j.job_title })); return state.jobs; }
    async function applicationContext(ids = []) { let q = state.client.from('applications').select('application_id,applicant_id,job_id,status'); if (ids.length)
        q = q.in('application_id', ids); const { data: apps, error } = await q; if (error)
        throw error; const rows = apps || [], jobIds = [...new Set(rows.map(a => a.job_id).filter(Boolean))], applicantIds = [...new Set(rows.map(a => a.applicant_id).filter(Boolean))]; const [jobsResult, peopleResult] = await Promise.all([jobIds.length ? state.client.from('job_postings').select('job_id,job_title,department').in('job_id', jobIds) : Promise.resolve({ data: [], error: null }), applicantIds.length ? state.client.from('applicants').select('applicant_id,first_name,last_name,email').in('applicant_id', applicantIds) : Promise.resolve({ data: [], error: null })]); if (jobsResult.error)
        throw jobsResult.error; if (peopleResult.error)
        throw peopleResult.error; const jobs = new Map((jobsResult.data || []).map(j => [j.job_id, j])), people = new Map((peopleResult.data || []).map(p => [p.applicant_id, p])); return rows.map(a => { const j = jobs.get(a.job_id) || {}, p = people.get(a.applicant_id) || {}; return { ...a, id: a.application_id, rms_job_postings: { title: j.job_title, department: j.department }, rms_profiles: { full_name: [p.first_name, p.last_name].filter(Boolean).join(' '), email: p.email } }; }); }
    function table(title, headers, rows, emptyTitle = 'No records yet', emptyDesc = 'Records will appear here when they are added.', nextStep = '') { return `<div class="panel"><div class="table-wrap"><table><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${headers.length}">${empty(emptyTitle, emptyDesc, nextStep)}</td></tr>`}</tbody></table></div></div>`; }
    function jobRows(jobs, applicant) { return jobs.map(j => `<tr><td><strong>${esc(j.title)}</strong><span class="subcell">${esc(j.department || 'No department')}</span><details class="job-details"><summary>View job details</summary><div class="job-detail-content"><p>${esc(j.description || 'No description provided.')}</p><p><strong>Qualifications:</strong> ${esc(j.qualifications || 'Not specified')}</p><p><strong>Vacancies:</strong> ${esc(j.vacancies ?? '—')}</p></div></details></td><td>${esc(j.employment_type || '—')}</td><td>${esc(j.closing_date || 'No deadline')}</td><td><span class="pill ${j.status === 'Open' ? 'strong' : ''}">${esc(j.status)}</span></td><td>${applicant ? (!state.profile.applicant_id ? '<button class="button secondary" disabled title="Ask an administrator to link this account to an applicant record">Account needs linking</button>' : `<button class="button secondary" data-action="apply" data-id="${j.id}">Apply</button>`) : `<button class="action-link" data-action="edit-job" data-id="${j.id}">Edit</button> <button class="action-link" data-action="toggle-job" data-id="${j.id}" data-status="${esc(j.status)}">${j.status === 'Open' ? 'Close' : 'Reopen'}</button>`}</td></tr>`); }
    async function renderJobs() { const jobs = await fetchJobs(); const applicant = state.profile.role === 'Applicant'; const action = applicant ? '' : `<button class="button primary" data-action="new-job">+ New posting</button>`; const rows = jobRows(jobs, applicant); const linkNotice = applicant && !state.profile.applicant_id ? '<div class="panel panel-pad applicant-notice"><strong>Applicant account needs linking</strong><p>Your sign-in works, but this account is not linked to an existing applicant record. Ask the recruitment administrator to set <code>applicants.auth_user_id</code> to your Supabase user ID. No database structure change is needed.</p></div>' : ''; const departments = [...new Set(jobs.map(job => job.department).filter(Boolean))].sort(); const types = [...new Set(jobs.map(job => job.employment_type).filter(Boolean))].sort(); const options = values => values.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join(''); return `${pageHead('Job postings', applicant ? 'Browse open positions and submit an application.' : 'Create and maintain current vacancies.', action)}${linkNotice}<div class="toolbar"><input class="filter-input" id="jobSearch" placeholder="Search title, department, or requirements" aria-label="Search job postings"><select id="jobDepartmentFilter" aria-label="Filter by department"><option value="">All departments</option>${options(departments)}</select><select id="jobTypeFilter" aria-label="Filter by employment type"><option value="">All employment types</option>${options(types)}</select>${applicant ? '' : `<select id="jobStatusFilter" aria-label="Filter by status"><option value="">All statuses</option>${options(['Open', 'Closed'])}</select>`}<span class="micro">${jobs.length} RECORD(S)</span></div><div id="jobTable">${table('', ['POSITION', 'TYPE', 'DEADLINE', 'STATUS', 'ACTION'], rows, 'No open positions', 'There are currently no positions available.', applicant ? '' : '<button class="button secondary" data-action="new-job">Create a posting</button>')}</div>`; }
    async function renderApplicants() {
        const { data, error } = await state.client.from('applicants').select('applicant_id,applicant_no,first_name,last_name,email,contact_no,address,education,experience,skills,resume_file,status,created_at').order('created_at', { ascending: false });
        if (error)
            throw error;
        const records = data || [];
        state.applicants = records;
        const rows = records.map(a => `<tr><td><strong>${esc([a.first_name, a.last_name].filter(Boolean).join(' ') || 'Applicant')}</strong><span class="subcell">${esc(a.applicant_no || 'No applicant number')}</span></td><td>${esc(a.email || '—')}<span class="subcell">${esc(a.contact_no || '')}</span></td><td>${esc(a.education || '—')}</td><td><span class="pill ${String(a.status || 'Active').toLowerCase() === 'active' ? 'strong' : ''}">${esc(a.status || 'Active')}</span></td><td><button class="action-link" data-action="edit-applicant" data-id="${esc(a.applicant_id)}">Edit profile</button></td></tr>`);
        return `${pageHead('Applicants', 'Maintain applicant profiles and recruitment information.', `<button class="button primary" data-action="new-applicant">+ Register applicant</button>`)}<div class="toolbar"><input class="filter-input" id="applicantSearch" placeholder="Search name, number, or email" aria-label="Search applicants"></div><div id="applicantTable">${table('', ['APPLICANT', 'CONTACT', 'EDUCATION', 'STATUS', 'ACTION'], rows, 'No applicants registered', 'Register an applicant to start their recruitment record.', '<button class="button secondary" data-action="new-applicant">Register an applicant</button>')}</div>`;
    }
    async function openApplicant(id) {
        let a = null;
        if (id) {
            const { data, error } = await state.client.from('applicants').select('applicant_id,applicant_no,first_name,last_name,email,contact_no,address,education,experience,skills,resume_file,status').eq('applicant_id', id).single();
            if (error)
                throw error;
            a = data;
        }
        const fields = field('first_name', 'First name', 'text', true, a?.first_name || '') + field('last_name', 'Last name', 'text', true, a?.last_name || '') + field('email', 'Email', 'email', true, a?.email || '') + field('contact_no', 'Contact number', 'tel', false, a?.contact_no || '') + field('address', 'Address', 'textarea', false, a?.address || '') + field('education', 'Education', 'textarea', false, a?.education || '') + field('experience', 'Work experience', 'textarea', false, a?.experience || '') + field('skills', 'Skills', 'textarea', false, a?.skills || '') + field('resume_file', 'Resume URL/reference', 'url', false, a?.resume_file || '') + field('status', 'Status', 'select', true, a?.status || 'Active', ['Active', 'Inactive']);
        openDialog(id ? 'Edit applicant profile' : 'Applicant registration', fields, async (f) => { const d = new FormData(f), payload = { first_name: String(d.get('first_name') || '').trim(), last_name: String(d.get('last_name') || '').trim(), email: String(d.get('email') || '').trim(), contact_no: String(d.get('contact_no') || '').trim() || null, address: String(d.get('address') || '').trim() || null, education: String(d.get('education') || '').trim() || null, experience: String(d.get('experience') || '').trim() || null, skills: String(d.get('skills') || '').trim() || null, resume_file: String(d.get('resume_file') || '').trim() || null, status: d.get('status') || 'Active' }; if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email))
            throw new Error('Enter a valid email address.'); if (payload.contact_no && !/^[+()\d\s.-]{7,25}$/.test(payload.contact_no))
            throw new Error('Enter a valid contact number.'); let result; if (id)
            result = await state.client.from('applicants').update(payload).eq('applicant_id', id);
        else
            result = await state.client.from('applicants').insert({ ...payload, applicant_no: `APP-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}` }); if (result.error)
            throw result.error; toast(id ? 'Applicant profile updated.' : 'Applicant registered.', 'success'); $('#recordDialog').close(); renderPage(); }, 'APPLICANT');
    }
    async function renderMyProfile() {
        if (state.profile.role !== 'Applicant') throw new Error('Applicant access is required.');
        if (!state.profile.applicant_id) {
            return `${pageHead('My profile', 'Complete your details before applying for a position.')}<div class="panel panel-pad"><strong>Your account is not linked to an applicant profile.</strong><p class="muted">Contact the recruitment administrator and ask them to check the applicant registration trigger and auth_user_id link.</p></div>`;
        }
        const { data: applicant, error } = await state.client.from('applicants').select('applicant_id,applicant_no,first_name,last_name,email,contact_no,address,education,experience,skills,resume_file,status').eq('applicant_id', state.profile.applicant_id).single();
        if (error) throw error;
        const detailsComplete = [applicant.contact_no, applicant.address, applicant.education, applicant.experience, applicant.skills].every(value => String(value || '').trim());
        return `${pageHead('My profile', 'Keep your contact information and qualifications current.')}<div class="panel panel-pad"><div class="section-head"><h2>Applicant information</h2><span class="pill ${detailsComplete ? 'strong' : ''}">${detailsComplete ? 'Ready to apply' : 'Complete required details'}</span></div><form id="applicantProfileForm" class="stack profile-form"><div class="form-grid">${field('first_name', 'First name', 'text', true, applicant.first_name)}${field('last_name', 'Last name', 'text', true, applicant.last_name)}<label>Email<input type="email" value="${esc(applicant.email)}" readonly></label>${field('contact_no', 'Contact number', 'tel', true, applicant.contact_no || '')}</div>${field('address', 'Address', 'textarea', true, applicant.address || '')}${field('education', 'Education', 'textarea', true, applicant.education || '')}${field('experience', 'Work experience', 'textarea', true, applicant.experience || '')}${field('skills', 'Skills relevant to the role', 'textarea', true, applicant.skills || '')}${field('resume_file', 'Resume URL/reference (optional)', 'url', false, applicant.resume_file || '')}<p class="muted">Required details are used by the application's applicant submission policy. Email is tied to your sign-in account; contact the administrator if it needs correction. Resume upload is not enabled; this version accepts a URL/reference.</p><div class="toolbar"><button type="submit" class="button primary">Save profile</button></div><p id="profileSaveMessage" class="notice" role="status" aria-live="polite"></p></form></div>`;
    }
    async function saveMyProfile(form) {
        const d = new FormData(form);
        const payload = {
            first_name: String(d.get('first_name') || '').trim(),
            last_name: String(d.get('last_name') || '').trim(),
            contact_no: String(d.get('contact_no') || '').trim(),
            address: String(d.get('address') || '').trim(),
            education: String(d.get('education') || '').trim(),
            experience: String(d.get('experience') || '').trim(),
            skills: String(d.get('skills') || '').trim(),
            resume_file: String(d.get('resume_file') || '').trim() || null
        };
        for (const key of ['first_name', 'last_name', 'contact_no', 'address', 'education', 'experience', 'skills']) {
            if (!payload[key]) throw new Error(`Please complete ${key.replaceAll('_', ' ')}.`);
        }
        if (!/^[+()\d\s.-]{7,25}$/.test(payload.contact_no)) throw new Error('Enter a valid contact number.');
        const { error } = await state.client.from('applicants').update(payload).eq('applicant_id', state.profile.applicant_id);
        if (error) throw error;
        state.profile.full_name = `${payload.first_name} ${payload.last_name}`;
        $('#sidebarName').textContent = state.profile.full_name;
        toast('Applicant profile saved. You can now apply for open positions.', 'success');
        await renderPage();
    }
    async function renderApplications() { const applicant = state.profile.role === 'Applicant'; let q = state.client.from('applications').select('application_id,job_id,applicant_id,cover_letter,status,application_date,created_at').order('created_at', { ascending: false }); if (applicant) {
        if (!state.profile.applicant_id) {
            state.applications = [];
            return `${pageHead('My applications', 'No applicant record is linked to this login yet.')}<div class="panel panel-pad">Ask your administrator to link this account in applicants.auth_user_id.</div>`;
        }
        q = q.eq('applicant_id', state.profile.applicant_id);
    } const { data, error } = await q; if (error)
        throw error; const base = data || [], context = await applicationContext(base.map(a => a.application_id)), byId = new Map(context.map(a => [a.id, a])); state.applications = base.map(a => ({ ...a, id: a.application_id, created_at: a.created_at || a.application_date, ...byId.get(a.application_id) })); const rows = state.applications.map(a => `<tr><td><strong>${esc(a.rms_job_postings?.title || 'Position unavailable')}</strong><span class="subcell">${esc(a.rms_job_postings?.department || '')}</span></td>${applicant ? '' : `<td>${esc(a.rms_profiles?.full_name || 'Applicant')}<span class="subcell">${esc(a.rms_profiles?.email || '')}</span></td>`}<td>${new Date(a.created_at).toLocaleDateString()}</td><td><span class="pill ${a.status === 'Hired' ? 'strong' : ''}">${esc(a.status)}</span></td><td>${applicant ? '—' : state.profile.role === 'Hiring Manager' ? (a.status === 'Selected' ? '<span class="pill strong">Selected</span>' : a.status === 'Hired' ? '<span class="pill strong">Hired</span>' : ['Rejected', 'Withdrawn'].includes(a.status) ? '<span class="muted">Closed</span>' : `<button class="action-link" data-action="select-candidate" data-id="${a.id}">Select candidate</button>`) : ['Rejected', 'Withdrawn', 'Hired'].includes(a.status) ? '<span class="muted">Closed</span>' : `<button class="action-link" data-action="update-application" data-id="${a.id}" data-status="${esc(a.status)}">Update status</button>`}</td></tr>`); return `${pageHead(applicant ? 'My applications' : 'Applications', applicant ? 'Track the status of your submissions.' : 'Review applicant submissions and move them through the recruitment workflow.')} ${table('', applicant ? ['POSITION', 'APPLIED', 'STATUS', 'NEXT STEP'] : ['POSITION', 'APPLICANT', 'APPLIED', 'STATUS', 'ACTION'], rows, 'No applications yet', applicant ? 'Apply to an open position to see it here.' : 'Applications submitted by applicants will appear here.', nextPageButton('jobs', 'Browse job postings'))}`; }
    async function renderScreening() {
        const { data, error } = await state.client
            .from('screenings')
            .select('screening_id,application_id,score,result,remarks,criteria_scores,created_at,screening_date')
            .order('created_at', { ascending: false });
        if (error) throw error;
        const records = data || [];
        const context = await applicationContext([...new Set(records.map(s => s.application_id))]);
        const byId = new Map(context.map(a => [a.id, a]));
        const rows = records.map(s => {
            const a = byId.get(s.application_id) || {};
            const rubric = Array.isArray(s.criteria_scores) ? s.criteria_scores : [];
            const breakdown = rubric.length
                ? rubric.map(item => `${esc(item.criterion_name || 'Criterion')} ${esc(item.score)} / ${esc(item.max_score)}`).join(' · ')
                : 'Legacy total only';
            return `<tr>
                <td>${esc(a.rms_profiles?.full_name || 'Applicant')}<span class="subcell">${esc(a.rms_job_postings?.title || 'Position')}</span></td>
                <td><strong>${esc(s.score ?? '—')} / 100</strong><span class="subcell">${breakdown}</span></td>
                <td><span class="pill">${esc(s.result || 'Pending')}</span></td>
                <td>${esc(s.remarks || '—')}</td>
                <td><button class="action-link" data-action="edit-screening" data-id="${esc(s.screening_id)}" data-application="${esc(s.application_id)}" data-score="${esc(s.score ?? '')}" data-result="${esc(s.result || 'Pending')}" data-remarks="${esc(s.remarks || '')}" data-rubric="${esc(JSON.stringify(rubric))}">Edit</button></td>
            </tr>`;
        });
        return `${pageHead('Screening', 'Evaluate candidates using the weighted 100-point screening rubric.', `<button class="button primary" data-action="new-screening">+ Add screening</button>`)}${table('', ['APPLICANT / POSITION', 'WEIGHTED SCORE', 'RESULT', 'REMARKS', 'ACTION'], rows, 'No screening records', 'Start by reviewing an application, then score the candidate.', nextPageButton('applications', 'Review applications'))}`;
    }
    async function renderInterviews() { let interviewQuery = state.client.from('interviews').select('interview_id,application_id,interview_date,interview_time,interviewer,score,result,remarks,status,communication_score,technical_knowledge_score,problem_solving_score,teamwork_score,professionalism_score,created_at').order('interview_date', { ascending: true }); if (state.profile.role === 'Interviewer') interviewQuery = interviewQuery.eq('interviewer', state.profile.full_name); const { data, error } = await interviewQuery; if (error)
        throw error; const records = data || [], context = await applicationContext([...new Set(records.map(i => i.application_id))]), byId = new Map(context.map(a => [a.id, a])); const rows = records.map(raw => { const i = { ...raw, id: raw.interview_id, scheduled_at: raw.interview_date ? `${raw.interview_date}T${raw.interview_time || '00:00:00'}` : null, interviewer_id: raw.interviewer }; const a = byId.get(i.application_id) || {}; return `<tr><td>${esc(a.rms_profiles?.full_name || 'Applicant')}<span class="subcell">${esc(a.rms_job_postings?.title || 'Position')}</span></td><td>${i.scheduled_at ? new Date(i.scheduled_at).toLocaleString() : 'Not scheduled'}</td><td><span class="pill">${esc(i.status)}</span></td><td>${esc(i.result || 'Pending')}</td><td><button class="action-link" data-action="edit-interview" data-id="${i.id}" data-application="${i.application_id}" data-scheduled="${i.scheduled_at || ''}" data-score="${i.score ?? ''}" data-result="${esc(i.result || 'Pending')}" data-status="${esc(i.status)}" data-remarks="${esc(i.remarks || '')}" data-interviewer="${esc(i.interviewer_id || '')}" data-rubric="${esc(JSON.stringify({communication:i.communication_score,technical:i.technical_knowledge_score,problem_solving:i.problem_solving_score,teamwork:i.teamwork_score,professionalism:i.professionalism_score}))}">Edit</button></td></tr>`; }); const canSchedule = ['Administrator', 'Recruiter'].includes(state.profile.role); return `${pageHead('Interviews', 'Schedule interviews and record evaluations.', canSchedule ? `<button class="button primary" data-action="new-interview">+ Schedule interview</button>` : '')}${table('', ['APPLICANT / POSITION', 'SCHEDULE', 'STATUS', 'RESULT', 'ACTION'], rows, 'No interviews scheduled', 'Qualified candidates can be scheduled after application review.', nextPageButton('applications', 'Review applications'))}`; }
    async function renderHiring() { const { data, error } = await state.client.from('hiring').select('hiring_id,application_id,position,status,salary_offer,start_date,created_at').order('created_at', { ascending: false }); if (error)
        throw error; const records = data || [], context = await applicationContext([...new Set(records.map(h => h.application_id))]), byId = new Map(context.map(a => [a.id, a])); const rows = records.map(h => { const a = byId.get(h.application_id) || {}; return `<tr><td>${esc(a.rms_profiles?.full_name || 'Applicant')}<span class="subcell">${esc(h.position || a.rms_job_postings?.title || 'Position')}</span></td><td><span class="pill ${h.status === 'Hired' ? 'strong' : ''}">${esc(h.status)}</span></td><td>${h.salary_offer == null ? '—' : esc(new Intl.NumberFormat(undefined, { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(h.salary_offer))}</td><td>${esc(h.start_date || '—')}</td><td>—</td></tr>`; }); return `${pageHead('Hiring decisions', 'Record approved hiring outcomes and start dates.', `<button class="button primary" data-action="new-hiring">+ Record decision</button>`)}${table('', ['APPLICANT / POSITION', 'DECISION', 'OFFER', 'START DATE', 'NOTES'], rows, 'No hiring decisions', 'Hiring decisions become available after a candidate is selected.', nextPageButton('applications', 'Review applications'))}`; }
    async function renderEmployees() {
        const { data, error } = await state.client.from('employees').select('employee_id,employee_number,applicant_id,application_id,first_name,last_name,email,position,start_date,employment_status,created_at').order('created_at', { ascending: false });
        if (error)
            throw error;
        const records = data || [], context = await applicationContext([...new Set(records.map(e => e.application_id).filter(Boolean))]), byId = new Map(context.map(a => [a.id, a]));
        const rows = records.map(e => { const a = byId.get(e.application_id) || {}; return `<tr><td><strong>${esc([e.first_name, e.last_name].filter(Boolean).join(' ') || a.rms_profiles?.full_name || 'Employee')}</strong><span class="subcell">${esc(e.employee_number || 'No employee number')}</span></td><td>${esc(e.position || a.rms_job_postings?.title || '—')}</td><td>${esc(e.start_date || '—')}</td><td><span class="pill strong">${esc(e.employment_status || 'Active')}</span></td></tr>`; });
        const canConvert = state.profile.role === 'Administrator';
        return `${pageHead('Employees', 'Employee records created from confirmed hiring decisions.', canConvert ? `<button class="button primary" data-action="convert-employee">+ Convert hired applicant</button>` : '')}${table('', ['EMPLOYEE', 'POSITION', 'START DATE', 'STATUS'], rows, 'No employee records', 'An employee record is created after a hiring decision is confirmed.', nextPageButton('hiring', 'Review hiring decisions'))}<p class="muted">Conversion transfers the applicant and application references; it does not copy resume files or sensitive documents.</p>`;
    }
    async function convertEmployee() {
        const { data: hiring, error } = await state.client.from('hiring').select('hiring_id,application_id,position,start_date,status').eq('status', 'Hired').order('created_at', { ascending: false });
        if (error)
            throw error;
        if (!hiring?.length)
            throw new Error('There are no confirmed Hired decisions to convert.');
        const context = await applicationContext(hiring.map(h => h.application_id)), byId = new Map(context.map(a => [a.id, a]));
        const options = hiring.map(h => ({ value: h.application_id, label: `${byId.get(h.application_id)?.rms_profiles?.full_name || 'Applicant'} — ${h.position || byId.get(h.application_id)?.rms_job_postings?.title || 'Position'}` }));
        openDialog('Convert hired applicant to employee', field('application_id', 'Hired application', 'select', true, options[0].value, options) + field('employment_status', 'Employment status', 'select', true, 'Active', ['Active', 'Probation', 'Inactive']), async (f) => {
            const d = new FormData(f), applicationId = String(d.get('application_id') || ''), h = hiring.find(x => x.application_id === applicationId);
            const { data: existing, error: existingError } = await state.client.from('employees').select('employee_id').eq('application_id', applicationId).limit(1);
            if (existingError)
                throw existingError;
            if (existing?.length)
                throw new Error('This hired application already has an employee record.');
            const { data: app, error: appError } = await state.client.from('applications').select('applicant_id,job_id').eq('application_id', applicationId).single();
            if (appError)
                throw appError;
            const { data: applicant, error: applicantError } = await state.client
                .from('applicants')
                .select('applicant_id,first_name,last_name,email,contact_no,address')
                .eq('applicant_id', app.applicant_id)
                .single();
            if (applicantError) throw applicantError;

            const job = byId.get(applicationId)?.rms_job_postings || {};
            const payload = {
                employee_number: `EMP-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
                applicant_id: applicant.applicant_id,
                application_id: applicationId,
                first_name: applicant.first_name,
                last_name: applicant.last_name,
                email: applicant.email || null,
                contact_no: applicant.contact_no || null,
                address: applicant.address || null,
                position: h.position || job.title || 'Employee',
                department: job.department || null,
                start_date: h.start_date || localDate(),
                employment_status: d.get('employment_status') || 'Active'
            };
            const { error: insertError } = await state.client.from('employees').insert(payload);
            if (insertError)
                throw insertError;
            toast('Employee record created.', 'success');
            $('#recordDialog').close();
            renderPage();
        }, 'EMPLOYEE');
    }
    async function renderUsers() { if (state.profile.role !== 'Administrator')
        throw new Error('Administrator access is required.'); const { data, error } = await state.client.from('users').select('user_id,username,role,status,created_at').order('created_at', { ascending: false }); if (error)
        throw error; state.profiles = (data || []).map(p => ({ ...p, id: p.user_id, full_name: p.username, email: p.username })); const rows = state.profiles.map(p => `<tr><td><strong>${esc(p.full_name || 'Account')}</strong><span class="subcell">${esc(p.email)}</span></td><td><span class="pill">${esc(p.role)}</span></td><td><span class="pill ${String(p.status).toLowerCase() === 'active' ? 'strong' : ''}">${esc(p.status)}</span></td><td>${new Date(p.created_at).toLocaleDateString()}</td><td><button class="action-link" data-action="edit-user" data-id="${p.id}" data-role="${esc(p.role)}" data-status="${esc(p.status)}" data-name="${esc(p.full_name || '')}">Manage</button></td></tr>`); return `${pageHead('User management', 'Manage existing user roles and account status.')}${table('', ['USER', 'ROLE', 'STATUS', 'CREATED', 'ACTION'], rows, 'No user profiles', 'User records will appear here.')}`; }
    async function renderBasicReports() {
        const [jobs, apps, screenings, interviews, hired, appRows, screenRows, interviewRows] = await Promise.all([
            count('rms_job_postings'), count('rms_applications'), count('rms_screenings'), count('rms_interviews'), count('rms_hiring_decisions', q => q.eq('status', 'Hired')),
            state.client.from('applications').select('status'), state.client.from('screenings').select('result'), state.client.from('interviews').select('result,status')
        ]);
        for (const result of [appRows, screenRows, interviewRows])
            if (result.error)
                throw result.error;
        const statuses = appRows.data || [], screenResults = screenRows.data || [], interviewResults = interviewRows.data || [];
        const submitted = statuses.length, qualified = screenResults.filter(r => r.result === 'Qualified').length, completedInterviews = interviewResults.filter(r => r.status === 'Completed').length, passedInterviews = interviewResults.filter(r => r.status === 'Completed' && r.result === 'Passed').length, selected = statuses.filter(r => r.status === 'Selected').length;
        const pct = (n, d) => d ? `${Math.round(n / d * 100)}%` : '—';
        const pipeline = [['Applicants', submitted], ['Qualified screening', qualified], ['Completed interviews', completedInterviews], ['Selected', selected], ['Hired', hired]], max = Math.max(1, ...pipeline.map(x => x[1]));
        const bars = pipeline.map(([label, value]) => { const width = Math.max(0, Math.min(100, Math.round(value / max * 100))); return `<div class="pipeline-row"><div class="pipeline-label"><span>${esc(label)}</span><strong>${value}</strong></div><div class="pipeline-track"><span class="pipeline-fill w-${width}"></span></div></div>`; }).join('');
        const exportPanel = state.profile.role === 'Management' ? '' : `<div class="panel panel-pad"><span class="micro">EXPORT</span><p class="muted">CSV files can contain confidential applicant information. Export only when authorized and store the file securely.</p><button class="button secondary" data-action="export-applications">Export applications (CSV)</button></div>`;
        return `${pageHead('Reports', 'Live recruitment totals, pipeline overview, and current pass rates.')}<div class="stats-grid">${[stat('Job postings', jobs), stat('Applications', apps), stat('Screenings', screenings), stat('Interviews', interviews), stat('Hired', hired)].join('')}</div><div class="report-grid"><section class="panel panel-pad"><div class="section-head"><h2>Recruitment pipeline</h2><span class="micro">CURRENT RECORDS</span></div>${bars}<p class="muted">Bars are scaled relative to the largest stage count. Applicants may appear in more than one screening/interview record.</p></section><section class="panel panel-pad"><div class="section-head"><h2>Performance indicators</h2><span class="micro">CURRENT SNAPSHOT</span></div><div class="metric-row"><span>Screening qualification rate</span><strong>${pct(qualified, screenResults.length)}</strong></div><div class="metric-row"><span>Interview pass rate</span><strong>${pct(passedInterviews, completedInterviews)}</strong></div><div class="metric-row"><span>Selection rate</span><strong>${pct(selected, submitted)}</strong></div><div class="metric-row"><span>Hiring rate</span><strong>${pct(hired, submitted)}</strong></div><p class="muted">These are snapshot ratios, not historical cohort metrics or time-to-hire. Use a dated reporting model for formal performance analysis.</p></section></div>${exportPanel}`;
    }
    async function renderReports() {
        if (state.profile.role === 'Management') { const snapshot = await managementSnapshot(), counts = snapshot.counts || {}; const rows = values => (values || []).map(item => `<tr><td>${esc(item.label)}</td><td>${Number(item.value) || 0}</td></tr>`); return `${pageHead('Reports', 'Aggregate recruitment activity and performance.')}<div class="stats-grid">${[stat('Job postings', counts.jobs || 0), stat('Applications', counts.applications || 0), stat('Screenings', counts.screenings || 0), stat('Interviews', counts.interviews || 0), stat('Hired', counts.hired || 0)].join('')}</div><div class="report-grid"><section class="panel panel-pad"><div class="section-head"><h2>Applications by stage</h2><span class="micro">AGGREGATE TOTALS</span></div>${table('', ['STAGE', 'APPLICATIONS'], rows(snapshot.applicationsByStatus), 'No applications', 'Pipeline totals will appear here.')}</section><section class="panel panel-pad"><div class="section-head"><h2>Applicants per job</h2><span class="micro">AGGREGATE TOTALS</span></div>${table('', ['POSITION', 'APPLICANTS'], rows(snapshot.applicantsPerJob), 'No applications', 'Job totals will appear here.')}</section></div><div class="report-grid"><section class="panel panel-pad"><div class="section-head"><h2>Screening results</h2></div>${table('', ['RESULT', 'SCREENINGS'], rows(snapshot.screeningResults), 'No screening records', 'Screening totals will appear here.')}</section><section class="panel panel-pad"><div class="section-head"><h2>Interview results</h2></div>${table('', ['RESULT', 'INTERVIEWS'], rows(snapshot.interviewResults), 'No interview records', 'Interview totals will appear here.')}</section></div>`; }
        const base = await renderBasicReports();
        const [jobResult, applicationResult, applicantResult, hiringResult, screeningResult] = await Promise.all([
            state.client.from('job_postings').select('job_id,job_code,job_title,department,vacancies,status'),
            state.client.from('applications').select('application_id,applicant_id,job_id,status,application_date,created_at'),
            state.client.from('applicants').select('applicant_id,first_name,last_name,status'),
            state.client.from('hiring').select('application_id,hiring_date,status').eq('status', 'Hired'),
            state.client.from('screenings').select('application_id,result,score,created_at').order('created_at', { ascending: false })
        ]);
        for (const result of [jobResult, applicationResult, applicantResult, hiringResult, screeningResult]) if (result.error) throw result.error;
        const jobs = jobResult.data || [], applications = applicationResult.data || [], applicants = applicantResult.data || [], hires = hiringResult.data || [];
        const applicationById = new Map(applications.map(row => [row.application_id, row]));
        const jobById = new Map(jobs.map(row => [row.job_id, row]));
        const applicantById = new Map(applicants.map(row => [row.applicant_id, row]));
        const latestScreeningByApplication = new Map();
        for (const screening of screeningResult.data || []) if (!latestScreeningByApplication.has(screening.application_id)) latestScreeningByApplication.set(screening.application_id, screening);
        const applicantCounts = new Map(), hiredCounts = new Map(), applicationStatusCounts = new Map();
        for (const application of applications) {
            applicantCounts.set(application.job_id, (applicantCounts.get(application.job_id) || 0) + 1);
            applicationStatusCounts.set(application.status || 'Unknown', (applicationStatusCounts.get(application.status || 'Unknown') || 0) + 1);
        }
        for (const hire of hires) { const application = applicationById.get(hire.application_id); if (application) hiredCounts.set(application.job_id, (hiredCounts.get(application.job_id) || 0) + 1); }
        const jobRows = jobs.map(job => {
            const vacancies = Math.max(0, Number(job.vacancies) || 0), hiredCount = hiredCounts.get(job.job_id) || 0;
            return `<tr><td><strong>${esc(job.job_title)}</strong><span class="subcell">${esc(job.job_code || job.department || '')}</span></td><td>${vacancies}</td><td>${applicantCounts.get(job.job_id) || 0}</td><td>${hiredCount}</td><td>${Math.max(vacancies - hiredCount, 0)}</td><td>${esc(job.status)}</td></tr>`;
        });
        const applicationStatusRows = [...applicationStatusCounts].sort((a, b) => a[0].localeCompare(b[0])).map(([status, total]) => `<tr><td>${esc(status)}</td><td>${total}</td></tr>`);
        const applicantName = id => { const person = applicantById.get(id); return person ? [person.first_name, person.last_name].filter(Boolean).join(' ') : 'Applicant'; };
        const positionRows = applications.map(application => `<tr><td>${esc(jobById.get(application.job_id)?.job_title || 'Position')}</td><td>${esc(applicantName(application.applicant_id))}</td><td>${esc(application.status || 'Unknown')}</td></tr>`);
        const qualifiedRows = [...latestScreeningByApplication.values()].filter(screen => screen.result === 'Qualified').map(screen => { const application = applicationById.get(screen.application_id); return application ? `<tr><td>${esc(applicantName(application.applicant_id))}</td><td>${esc(jobById.get(application.job_id)?.job_title || 'Position')}</td><td>${esc(screen.score ?? '-')}</td></tr>` : ''; });
        const rejectedRows = applications.filter(application => application.status === 'Rejected' || latestScreeningByApplication.get(application.application_id)?.result === 'Not Qualified').map(application => `<tr><td>${esc(applicantName(application.applicant_id))}</td><td>${esc(jobById.get(application.job_id)?.job_title || 'Position')}</td><td>${esc(latestScreeningByApplication.get(application.application_id)?.score ?? '-')}</td></tr>`);
        const hiredRows = hires.map(hire => { const application = applicationById.get(hire.application_id); return application ? `<tr><td>${esc(applicantName(application.applicant_id))}</td><td>${esc(jobById.get(application.job_id)?.job_title || 'Position')}</td><td>${esc(hire.hiring_date || '-')}</td></tr>` : ''; });
        const applicantStatusCounts = new Map();
        for (const applicant of applicants) { const status = applicant.status || 'Unknown'; applicantStatusCounts.set(status, (applicantStatusCounts.get(status) || 0) + 1); }
        const applicantStatusRows = [...applicantStatusCounts].sort((a, b) => a[0].localeCompare(b[0])).map(([status, total]) => `<tr><td>${esc(status)}</td><td>${total}</td></tr>`);
        const durations = hires.map(hire => {
            const application = applicationById.get(hire.application_id), start = application?.application_date || application?.created_at, end = hire.hiring_date;
            if (!start || !end) return null;
            const days = Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${String(start).slice(0, 10)}T00:00:00Z`)) / 86400000);
            return Number.isFinite(days) && days >= 0 ? days : null;
        }).filter(days => days != null);
        const averageDays = durations.length ? `${(durations.reduce((total, days) => total + days, 0) / durations.length).toFixed(1)} days` : 'Not available';
        const totalVacancies = jobs.reduce((total, job) => total + Math.max(0, Number(job.vacancies) || 0), 0);
        const percentage = (numerator, denominator) => denominator ? `${Math.round(numerator / denominator * 100)}%` : 'Not available';
        const vacancyMetrics = `<div class="metric-row"><span>Average time-to-hire</span><strong>${averageDays}</strong></div><div class="metric-row"><span>Vacancy fulfillment rate</span><strong>${percentage(hires.length, totalVacancies)}</strong></div><div class="metric-row"><span>Applicants per vacancy</span><strong>${totalVacancies ? (applications.length / totalVacancies).toFixed(1) : 'Not available'}</strong></div><p class="muted">Time-to-hire is measured from application date to hiring date. Recruitment source reporting is unavailable because the current schema does not collect source data.</p>`;
        return `${base}<div class="panel panel-pad"><div class="section-head"><h2>Job posting and vacancy report</h2><span class="micro">CURRENT RECORDS</span></div>${table('', ['POSITION', 'VACANCIES', 'APPLICANTS', 'HIRED', 'UNFILLED', 'STATUS'], jobRows, 'No job postings', 'Create a job posting to populate this report.')}</div><div class="report-grid"><section class="panel panel-pad"><div class="section-head"><h2>Applicant master status</h2></div>${table('', ['APPLICANT STATUS', 'APPLICANTS'], applicantStatusRows, 'No applicants', 'Applicant records will appear here.')}</section><section class="panel panel-pad"><div class="section-head"><h2>Application stage report</h2></div>${table('', ['APPLICATION STATUS', 'APPLICATIONS'], applicationStatusRows, 'No applications', 'Applications will appear here.')}</section></div><div class="report-grid"><section class="panel panel-pad"><div class="section-head"><h2>Applicants by position</h2></div>${table('', ['POSITION', 'APPLICANT', 'STATUS'], positionRows, 'No applications', 'Applications will appear here.')}</section><section class="panel panel-pad"><div class="section-head"><h2>Qualified applicants</h2></div>${table('', ['APPLICANT', 'POSITION', 'SCREENING SCORE'], qualifiedRows, 'No qualified applicants', 'Qualified screening results will appear here.')}</section></div><div class="report-grid"><section class="panel panel-pad"><div class="section-head"><h2>Rejected applicants</h2></div>${table('', ['APPLICANT', 'POSITION', 'SCREENING SCORE'], rejectedRows, 'No rejected applicants', 'Rejected applications will appear here.')}</section><section class="panel panel-pad"><div class="section-head"><h2>Hired applicants</h2></div>${table('', ['APPLICANT', 'POSITION', 'HIRING DATE'], hiredRows, 'No hired applicants', 'Hiring decisions will appear here.')}</section></div><section class="panel panel-pad"><div class="section-head"><h2>Additional recruitment performance</h2><span class="micro">CURRENT SNAPSHOT</span></div>${vacancyMetrics}</section>`;
    }
    function renderManuals() {
        const role = state.profile.role;
        const roleFiles = { Administrator: 'ADMIN-BOOTSTRAP.md', 'HR Staff': 'HR-STAFF.md', 'HR Officer': 'HR-STAFF.md', Recruiter: 'RECRUITER.md', Interviewer: 'INTERVIEWER.md', 'Hiring Manager': 'HIRING-MANAGER.md', Management: 'MANAGEMENT.md', Applicant: 'APPLICANT.md' };
        const guides = {
            Applicant: { intro: 'Looking for work? Start with the open postings, then use My applications to keep an eye on each submission.', title: 'From search to status update', steps: [['Find a position', 'Open Job postings and check the role, qualifications, location, and closing date. Only open postings accept applications.'], ['Send your application', 'Choose Apply, add your cover letter, and submit. If the form asks for a resume, provide a secure link; this version does not accept file uploads. You can apply once to each posting.'], ['Check your status', 'Open My applications to see the latest status for each position. If your account says it needs linking, ask the recruitment administrator to connect it to your applicant record.'], ['Sign in again', 'Use Forgot password? on the sign-in screen to request a reset link. Check your email, including spam, for the message.']] },
            Administrator: { intro: 'Use the Administrator account for access and system upkeep. Give each person only the access their work requires.', title: 'Access and account upkeep', steps: [['Check the account first', 'In User management, confirm you have the right person before changing an account or role. Applicant self-registration does not create a staff account.'], ['Set the right role', 'Assign the role that matches the person’s duties. Their menu and record access follow that role and the database policies.'], ['Check setup before a change', 'For database or Supabase changes, read the setup notes and try the change in a staging project first. Back up the live project before applying a migration.'], ['Remove access when needed', 'Update or deactivate accounts through the approved process when someone changes duties or leaves. Ask your Supabase administrator if an authentication change is needed.']] },
            'HR Staff': { intro: 'HR Staff is a legacy account label treated as HR Officer. Process applicant records, applications, and screening.', title: 'Applicant review and screening', steps: [['Review submissions', 'Open Applicants and Applications to check candidate details and submitted information.'], ['Record screening', 'In Screening, score the five criteria and add concise, job-related remarks. RMS calculates the weighted result using the configured cutoff.'], ['Move the application forward', 'Update screening-stage application statuses as appropriate. Recruiters manage postings and interviews; Hiring Managers record final decisions.'], ['Protect applicant information', 'Use applicant information only for recruitment and do not export or share it without an approved business need.']] },
            'HR Officer': { intro: 'Review applicant profiles and applications, then record screening results.', title: 'Applicant review and screening', steps: [['Review submissions', 'Open Applicants and Applications to check candidate details and submitted information.'], ['Record screening', 'In Screening, score the five criteria and add concise, job-related remarks. RMS calculates the weighted result using the configured cutoff.'], ['Move the application forward', 'Update screening-stage application statuses as appropriate. Recruiters manage postings and interviews; Hiring Managers record final decisions.'], ['Protect applicant information', 'Use applicant information only for recruitment and do not export or share it without an approved business need.']] },
            Recruiter: { intro: 'Manage job postings and coordinate screening and interviews.', title: 'From vacancy to interview', steps: [['Post the approved vacancy', 'Choose New posting in Job postings. Enter approved role details and set a current closing date.'], ['Keep postings current', 'Open postings are shown to applicants while the closing date is current. Close a vacancy when it stops accepting submissions.'], ['Coordinate screening', 'Review applications and record screening results using the approved rubric. Applicant details are available only as needed for recruitment.'], ['Schedule interviews', 'Schedule qualified candidates, assign an interviewer, and keep the schedule current. Hiring Managers record the final decision.']] },
            Interviewer: { intro: 'Use Interviews to check your assignments and leave a complete evaluation after each meeting.', title: 'Before and after the interview', steps: [['Check the interview details', 'Open Interviews and confirm the candidate, position, date, time, and assignment. If something is wrong or missing, contact the recruiter or HR.'], ['Score the interview', 'After the meeting, enter a score for each criterion shown in the form. RMS calculates the total and result using the configured cutoff.'], ['Leave useful notes', 'Keep remarks brief and tied to the role. Record what you observed; leave personal or unrelated details out.'], ['Update the status', 'Mark the interview Completed after you finish the evaluation. Contact the Recruiter if it needs to be rescheduled or cancelled; Interviewers cannot change assignment or schedule details.']] },
            'Hiring Manager': { intro: 'Review candidate applications and record hiring decisions. Selection and hiring steps validate screening and interview requirements in the database.', title: 'Hiring decisions', steps: [['Review the application', 'Open Applications to review the candidate and position information available to your role. Ask HR or the Recruiter to confirm screening and interview results.'], ['Select the candidate', 'Choose Select candidate. RMS allows the action only after a Qualified screening and a Passed, Completed interview.'], ['Record the decision', 'In Hiring, select an application marked Selected and enter the approved outcome. Add an offer or start date only when approved.'], ['Confirm with HR', 'Coordinate candidate communication with HR and verify the resulting application status.']] },
            Management: { intro: 'The dashboard and reports show aggregate recruitment activity without applicant-level records.', title: 'Read the recruitment snapshot', steps: [['Start with the dashboard', 'Use Dashboard for totals on vacancies, applications, upcoming interviews, and hires.'], ['Open Reports for detail', 'Reports show aggregate totals by application stage, job, screening result, and interview result.'], ['Keep the numbers in context', 'These are current totals, not a full historical analytics package. Management cannot open applicant profiles or export applicant data.'], ['Request a correction', 'If a figure looks wrong, ask HR to review the underlying record.']] }
        };
        const guide = guides[role] || guides.Applicant;
        const file = roleFiles[role] || roleFiles.Applicant;
        const steps = guide.steps.map(([title, detail], index) => `<li class="manual-step"><span class="manual-step-number">${String(index + 1).padStart(2, '0')}</span><div><h3>${esc(title)}</h3><p>${esc(detail)}</p></div></li>`).join('');
        const rolePages = (access[role] || []).filter(page => page !== 'dashboard' && page !== 'manuals').map(page => `<a class="manual-page-tag" href="#${esc(page)}" data-page="${esc(page)}">${esc(titles[page] || page)} <span aria-hidden="true">↗</span></a>`).join('');
        return `${pageHead('User guide', 'Instructions for your role in RMS.')}<div class="manual-page"><header class="manual-heading"><div><h2>${esc(role)}</h2><p>${esc(guide.intro)}</p></div><a class="manual-print-link" href="manuals/${file}" target="_blank" rel="noopener noreferrer">Full role guide <span aria-hidden="true">↗</span></a></header><div class="manual-layout"><section class="manual-content panel panel-pad" aria-labelledby="manual-steps-title"><div class="manual-section-title"><h2 id="manual-steps-title">${esc(guide.title)}</h2></div><ol class="manual-step-list">${steps}</ol></section><aside class="manual-sidebar"><section class="manual-side-section" aria-label="Pages in your menu"><h2>Go to a page</h2><nav class="manual-page-links">${rolePages}</nav></section><section class="manual-side-section manual-help"><h2>Need help?</h2><p>If you cannot open a page or a record looks wrong, contact your RMS administrator or recruitment contact.</p><a href="manuals/README.md" target="_blank" rel="noopener noreferrer">All user guides <span aria-hidden="true">↗</span></a></section></aside></div></div>`;
    }
    return {
        pageHead, empty, stat, count, localDate, fetchJobs,
        applicationContext, table, jobRows,
        renderDashboard, renderJobs, renderApplicants, renderMyProfile,
        renderApplications, renderScreening, renderInterviews, renderHiring,
        renderEmployees, openApplicant, saveMyProfile, convertEmployee,
        renderUsers, renderReports, renderManuals
    };
};
