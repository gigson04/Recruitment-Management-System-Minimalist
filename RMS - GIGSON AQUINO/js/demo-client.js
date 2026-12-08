/* Local fictional data used only for the interactive demo. */
window.RMSDemo = (() => {
  const stamp = new Date().toISOString();
  const day = offset => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
  const accounts = {
    Administrator: { id:'DEMO-USER-ADMIN', username:'admin.demo@example.test', email:'admin.demo@example.test', full_name:'Demo Administrator', role:'Administrator', status:'Active' },
    'HR Staff': { id:'DEMO-USER-HR-STAFF', username:'hr.staff.demo@example.test', email:'hr.staff.demo@example.test', full_name:'Morgan Reyes', role:'HR Staff', status:'Active' },
    'HR Officer': { id:'DEMO-USER-HR', username:'hr.demo@example.test', email:'hr.demo@example.test', full_name:'Jordan Lee', role:'HR Officer', status:'Active' },
    Recruiter: { id:'DEMO-USER-RECRUITER', username:'recruiter.demo@example.test', email:'recruiter.demo@example.test', full_name:'Sam Taylor', role:'Recruiter', status:'Active' },
    Interviewer: { id:'DEMO-USER-INTERVIEWER', username:'Casey Morgan', email:'interviewer.demo@example.test', full_name:'Casey Morgan', role:'Interviewer', status:'Active' },
    'Hiring Manager': { id:'DEMO-USER-MANAGER', username:'manager.demo@example.test', email:'manager.demo@example.test', full_name:'Riley Chen', role:'Hiring Manager', status:'Active' },
    Management: { id:'DEMO-USER-MANAGEMENT', username:'management.demo@example.test', email:'management.demo@example.test', full_name:'Avery Santos', role:'Management', status:'Active' },
    Applicant: { id:'DEMO-USER-APPLICANT', username:'gigson.aquino@example.test', email:'gigson.aquino@example.test', full_name:'Gigson Aquino', role:'Applicant', status:'Active', applicant_id:'APP-DEMO-01' }
  };
  const fresh = () => ({
    job_postings:[
      {job_id:'JOB-DEMO-01',job_code:'DEMO-001',job_title:'Recruitment Coordinator',department:'People & Culture',employment_type:'Full-Time',description:'Coordinate recruitment from vacancy through onboarding.',qualifications:'Communication and organization skills.',posting_date:day(-10),closing_date:day(35),vacancies:2,status:'Open',created_at:stamp},
      {job_id:'JOB-DEMO-02',job_code:'DEMO-002',job_title:'Junior Data Analyst',department:'Technology',employment_type:'Full-Time',description:'Support reporting and data quality.',qualifications:'Analytical skills and spreadsheet experience.',posting_date:day(-7),closing_date:day(25),vacancies:1,status:'Open',created_at:stamp},
      {job_id:'JOB-DEMO-03',job_code:'DEMO-003',job_title:'Communications Associate',department:'Communications',employment_type:'Contract',description:'Support internal communications and events.',qualifications:'Strong writing skills.',posting_date:day(-30),closing_date:day(-1),vacancies:1,status:'Closed',created_at:stamp}
    ],
    applicants:[
      {applicant_id:'APP-DEMO-01',applicant_no:'APP-DEMO-001',first_name:'Gigson',last_name:'Aquino',email:'gigson.aquino@example.test',contact_no:'+63 917 000 0001',address:'Quezon City',education:'BS Psychology',experience:'Three years in recruitment coordination.',skills:'Sourcing, interviews, communication',resume_file:'https://example.test/resume/gigson',status:'Active',created_at:stamp},
      {applicant_id:'APP-DEMO-02',applicant_no:'APP-DEMO-002',first_name:'Jamie',last_name:'Santos',email:'jamie.santos@example.test',contact_no:'+63 917 000 0002',address:'Makati City',education:'BS Information Systems',experience:'Two years in reporting.',skills:'Excel, SQL, dashboards',resume_file:null,status:'Active',created_at:stamp},
      {applicant_id:'APP-DEMO-03',applicant_no:'APP-DEMO-003',first_name:'Taylor',last_name:'Cruz',email:'taylor.cruz@example.test',contact_no:'+63 917 000 0003',address:'Pasig City',education:'BA Communication',experience:'Communications internship.',skills:'Writing, events',resume_file:null,status:'Active',created_at:stamp}
    ],
    applications:[
      {application_id:'APPLICATION-DEMO-01',applicant_id:'APP-DEMO-01',job_id:'JOB-DEMO-01',cover_letter:'I enjoy helping teams find the right people.',status:'For Interview',application_date:day(-12),created_at:stamp},
      {application_id:'APPLICATION-DEMO-02',applicant_id:'APP-DEMO-02',job_id:'JOB-DEMO-02',cover_letter:'I am excited to apply my data skills.',status:'Qualified',application_date:day(-7),created_at:stamp},
      {application_id:'APPLICATION-DEMO-03',applicant_id:'APP-DEMO-03',job_id:'JOB-DEMO-03',cover_letter:'I would love to contribute to your team.',status:'Submitted',application_date:day(-3),created_at:stamp}
    ],
    screenings:[{screening_id:'SCREEN-DEMO-01',application_id:'APPLICATION-DEMO-01',score:84,result:'Qualified',remarks:'Good alignment with the role.',criteria_scores:[{criterion_name:'Education',score:18,max_score:20},{criterion_name:'Work Experience',score:22,max_score:25},{criterion_name:'Technical Skills',score:24,max_score:30},{criterion_name:'Certifications',score:8,max_score:10},{criterion_name:'Resume Quality',score:12,max_score:15}],screening_date:day(-10),created_at:stamp},{screening_id:'SCREEN-DEMO-02',application_id:'APPLICATION-DEMO-02',score:78,result:'Qualified',remarks:'Strong analytical skills and relevant experience.',criteria_scores:[{criterion_name:'Education',score:17,max_score:20},{criterion_name:'Work Experience',score:19,max_score:25},{criterion_name:'Technical Skills',score:25,max_score:30},{criterion_name:'Certifications',score:6,max_score:10},{criterion_name:'Resume Quality',score:11,max_score:15}],screening_date:day(-5),created_at:stamp}],
    interviews:[{interview_id:'INTERVIEW-DEMO-01',application_id:'APPLICATION-DEMO-01',interview_date:day(3),interview_time:'10:00:00',interviewer:accounts.Interviewer.username,score:null,result:'Pending',remarks:'',status:'Scheduled',created_at:stamp}],
    hiring:[],employees:[],
    users:Object.values(accounts).map(a=>({user_id:a.id,username:a.username,role:a.role,status:a.status,created_at:stamp}))
  });
  const primary={job_postings:'job_id',applicants:'applicant_id',applications:'application_id',screenings:'screening_id',interviews:'interview_id',hiring:'hiring_id',employees:'employee_id',users:'user_id'};
  const readable={
    Administrator:Object.keys(primary),
    'HR Staff':['job_postings','applicants','applications','screenings'],
    'HR Officer':['job_postings','applicants','applications','screenings'],
    Recruiter:['job_postings','applicants','applications','screenings','interviews','users'],
    Interviewer:['job_postings','applicants','applications','interviews'],
    'Hiring Manager':['job_postings','applicants','applications','hiring'],
    Management:[],
    Applicant:['job_postings','applicants','applications']
  };
  const writable={Administrator:Object.keys(primary),'HR Staff':['applicants','applications','screenings'],'HR Officer':['applicants','applications','screenings'],Recruiter:['job_postings','applications','screenings','interviews'],Interviewer:['interviews'],'Hiring Manager':[],Management:[],Applicant:['applicants','applications']};
  let database, current;
  function createClient(){
    database=fresh(); current={...accounts.Administrator};
    function from(table){const q={op:'select',filters:[],orders:[],limit:null,head:false,columns:'*',payload:null,mode:null};const c={select(cols='*',opts={}){q.columns=cols;q.head=!!opts.head;return c},insert(v){q.op='insert';q.payload=v;return c},update(v){q.op='update';q.payload=v;return c},delete(){q.op='delete';return c},eq(k,v){q.filters.push(r=>r[k]===v);return c},neq(k,v){q.filters.push(r=>r[k]!==v);return c},gte(k,v){q.filters.push(r=>r[k]!=null&&r[k]>=v);return c},in(k,vs){q.filters.push(r=>vs.includes(r[k]));return c},or(expr){q.filters.push(r=>expr.split(',').some(part=>{const [k,op,...rest]=part.split('.'),v=rest.join('.');return op==='is'?r[k]==null:op==='gte'?r[k]>=v:false}));return c},order(k,o={}){q.orders.push([k,o.ascending!==false]);return c},limit(n){q.limit=n;return c},single(){q.mode='single';return c},maybeSingle(){q.mode='maybe';return c},then(ok,fail){return Promise.resolve().then(()=>run(table,q)).then(ok,fail)}};return c}
    function run(table,q){const role=current.role, rows=database[table]||(database[table]=[]), key=primary[table]||'id';const error=message=>({data:null,error:{message}});if(q.op==='select'&&!readable[role]?.includes(table))return error(`Demo ${role} account cannot read ${table}.`);if(q.op!=='select'&&!writable[role]?.includes(table))return error(`Demo ${role} account cannot modify ${table}.`);const owned=r=>role!=='Applicant'||((table==='applicants'&&r.applicant_id===current.applicant_id)||(table==='applications'&&r.applicant_id===current.applicant_id)||(table==='job_postings'&&r.status==='Open'));let selected=rows.filter(r=>q.filters.every(f=>f(r))&&owned(r));if(role==='Interviewer'){const assigned=new Set(database.interviews.filter(i=>i.interviewer===current.full_name).map(i=>i.application_id));if(table==='interviews')selected=selected.filter(r=>r.interviewer===current.full_name);if(table==='applications')selected=selected.filter(r=>assigned.has(r.application_id));if(table==='applicants')selected=selected.filter(r=>database.applications.some(a=>a.applicant_id===r.applicant_id&&assigned.has(a.application_id)));}if(q.op==='insert'){for(const value of [].concat(q.payload)){if(role==='Applicant'&&table==='applications'&&value.applicant_id!==current.applicant_id)return error('Applicants can only submit their own applications.');if(role==='Applicant'&&table==='applicants'&&value.applicant_id!==current.applicant_id)return error('Applicants can only update their own profile.');rows.push({...value,...(table==='applications'&&value.status==null?{status:'Submitted'}:{}),[key]:value[key]||`${table.toUpperCase()}-DEMO-${Math.random().toString(36).slice(2,8).toUpperCase()}`,created_at:value.created_at||stamp})}return {data:null,error:null}}if(q.op==='update'){selected.forEach(row=>Object.assign(row,q.payload));return {data:null,error:null}}if(q.op==='delete'){database[table]=rows.filter(r=>!selected.includes(r));return {data:null,error:null}}let result=selected.slice();q.orders.forEach(([field,asc])=>result.sort((a,b)=>(a[field]>b[field]?1:a[field]<b[field]?-1:0)*(asc?1:-1)));if(q.limit!=null)result=result.slice(0,q.limit);if(q.head)return {data:null,count:selected.length,error:null};if(q.columns!=='*'){const cols=q.columns.split(',').map(x=>x.trim());result=result.map(row=>Object.fromEntries(cols.map(col=>[col,row[col]])))}if(q.mode==='single')return {data:result[0]||null,error:result.length===1?null:{message:'Expected one demo record.'}};if(q.mode==='maybe')return {data:result[0]||null,error:null};return {data:result,error:null}}
    async function rpc(name,args={}) {
      const fail=message=>({data:null,error:{message}});
      if(name==='rms_management_snapshot') {
        if(current.role!=='Management')return fail('This report is available to Management accounts only.');
        const count=(table,predicate=()=>true)=>database[table].filter(predicate).length;
        const grouped=(items,keyFn)=>{const totals={};items.forEach(item=>{const key=keyFn(item)||'Not recorded';totals[key]=(totals[key]||0)+1});return Object.entries(totals).map(([label,value])=>({label,value}))};
        const jobTitle=id=>database.job_postings.find(j=>j.job_id===id)?.job_title||'Position';
        const hired=database.hiring.filter(item=>item.status==='Hired');
        const snapshot={counts:{jobs:count('job_postings'),applications:count('applications'),screenings:count('screenings'),interviews:count('interviews'),hired:hired.length,upcomingInterviews:count('interviews',i=>['Scheduled','Rescheduled'].includes(i.status)&&i.interview_date>=day(0))},applicationsByStatus:grouped(database.applications,a=>a.status),applicantsPerJob:grouped(database.applications,a=>jobTitle(a.job_id)),openVacanciesByDepartment:grouped(database.job_postings.filter(j=>j.status==='Open'),j=>j.department),hiresByMonth:grouped(hired,h=>String(h.hiring_date||'').slice(0,7)),screeningResults:grouped(database.screenings,s=>s.result),interviewResults:grouped(database.interviews,i=>i.result)};
        return {data:snapshot,error:null};
      }
      if(name==='rms_select_candidate') {
        if(!['Administrator','Hiring Manager'].includes(current.role))return fail('Only Administrator or Hiring Manager can select candidates.');
        const app=database.applications.find(a=>a.application_id===args.p_application_id);
        const screen=database.screenings.filter(s=>s.application_id===args.p_application_id).sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||''))[0];
        if(!app||screen?.result!=='Qualified')return fail('Only applicants with a Qualified screening result can be selected.');
        if(!database.interviews.some(i=>i.application_id===app.application_id&&i.status==='Completed'&&i.result==='Passed'))return fail('The applicant must pass a completed interview before selection.');
        app.status='Selected';app.updated_at=new Date().toISOString();return {data:null,error:null};
      }
      if(name==='rms_record_hiring_decision') {
        if(!['Administrator','Hiring Manager'].includes(current.role))return fail('Only Administrator or Hiring Manager can record hiring decisions.');
        const app=database.applications.find(a=>a.application_id===args.p_application_id);
        if(!app||app.status!=='Selected')return fail('The application must be Selected before recording a hiring decision.');
        if(database.hiring.some(h=>h.application_id===app.application_id))return fail('A hiring decision already exists for this application.');
        if(!['Hired','Declined','Rejected','On Hold'].includes(args.p_status))return fail('Invalid hiring decision.');
        if(args.p_status==='Hired'&&(!database.screenings.some(s=>s.application_id===app.application_id&&s.result==='Qualified')||!database.interviews.some(i=>i.application_id===app.application_id&&i.status==='Completed'&&i.result==='Passed')))return fail('A candidate must pass screening and a completed interview before being marked as hired.');
        database.hiring.push({hiring_id:`HIRING-DEMO-${Math.random().toString(36).slice(2,8).toUpperCase()}`,application_id:app.application_id,position:args.p_position,status:args.p_status,hiring_date:args.p_hiring_date,salary_offer:args.p_salary_offer,start_date:args.p_start_date,created_at:new Date().toISOString()});
        if(args.p_status==='Hired')app.status='Hired';else if(['Declined','Rejected'].includes(args.p_status))app.status='Rejected';
        return {data:null,error:null};
      }
      return fail(`Demo RPC ${name} is not available.`);
    }
    return {__demo:true,auth:{signOut:async()=>({error:null})},from,rpc,setAccount(account){current={...account}}};
  }
  return {accounts,createClient};
})();
