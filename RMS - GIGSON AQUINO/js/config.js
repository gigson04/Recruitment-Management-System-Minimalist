/* Use only the Supabase publishable key in browser code.
 * Never expose the service_role key or database password.
 */
window.RMS_CONFIG = Object.freeze({
  SUPABASE_URL: "https://irrtrdvthfrvemvuaibn.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_iN3Wio_h01GnisaOWEwI6w_hnLs6GU5",
  SCREENING_PASS_SCORE: 70,
  INTERVIEW_PASS_SCORE: 70
});
