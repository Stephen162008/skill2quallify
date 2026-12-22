import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Upload, Sparkles, Award, User, RefreshCw } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import type { DashboardData } from '../types';
import { EXPERIENCE_TYPE_LABELS } from '../types';

export function CandidateDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningAi, setRunningAi] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load dashboard.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleRunSkillIdentification = async () => {
    setRunningAi(true);
    setMessage(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/ai/identify-skills', {
        method: 'POST',
      });
      setMessage({ type: 'success', text: res.message });
      await loadDashboard();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not identify skills right now.',
      });
    } finally {
      setRunningAi(false);
    }
  };

  return (
    <DashboardLayout
      title={data ? `Welcome, ${data.user.full_name}` : 'My Dashboard'}
      subtitle="Track your submitted experience, supporting documents, potential skills, and preliminary qualification options."
      actions={
        <>
          <Link to="/dashboard/add-experience" className="s2q-btn s2q-btn-primary">
            <Plus size={18} />
            <span>Add Experience</span>
          </Link>
          <button
            type="button"
            onClick={handleRunSkillIdentification}
            disabled={runningAi || !data || data.summary.experience_count === 0}
            className="s2q-btn s2q-btn-secondary"
          >
            <RefreshCw size={17} />
            <span>{runningAi ? 'Identifying Skills...' : 'Identify Skills'}</span>
          </button>
        </>
      }
    >
      {message && (
        <div className={`s2q-alert ${message.type === 'success' ? 's2q-alert-success' : 's2q-alert-error'}`} role="alert">
          {message.text}
        </div>
      )}

      {loading || !data ? (
        <div className="s2q-card">Loading your dashboard...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {data.summary.has_stale_results && data.summary.experience_count > 0 && (
            <div className="s2q-alert s2q-alert-warning" style={{ marginBottom: 0 }}>
              <strong>Your experience records have changed.</strong> Click <strong>Identify Skills</strong> above to refresh your potential skills and qualification options based on your latest information.
            </div>
          )}

          {/* Progress & Summary Cards */}
          <div className="s2q-grid-4">
            <div className="s2q-card">
              <div style={{ fontSize: 13, color: '#54646E' }}>Experience Records</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: '#183B56', marginTop: 4 }}>
                {data.summary.experience_count}
              </div>
              <div style={{ fontSize: 13, color: '#54646E', marginTop: 4 }}>
                {data.summary.total_months} months total
              </div>
            </div>
            <div className="s2q-card">
              <div style={{ fontSize: 13, color: '#54646E' }}>Supporting Documents</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: '#183B56', marginTop: 4 }}>
                {data.summary.evidence_count}
              </div>
              <div style={{ fontSize: 13, color: '#54646E', marginTop: 4 }}>
                Submitted (pending review)
              </div>
            </div>
            <div className="s2q-card">
              <div style={{ fontSize: 13, color: '#54646E' }}>Potential Skills</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: '#176B55', marginTop: 4 }}>
                {data.summary.skills_count}
              </div>
              <div style={{ fontSize: 13, color: '#54646E', marginTop: 4 }}>
                Unverified suggestions
              </div>
            </div>
            <div className="s2q-card">
              <div style={{ fontSize: 13, color: '#54646E' }}>Application Progress</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: '#183B56', marginTop: 4 }}>
                {data.progress.completed_steps} / {data.progress.total_steps}
              </div>
              <div style={{ fontSize: 13, color: '#54646E', marginTop: 4 }}>
                Steps completed
              </div>
            </div>
          </div>

          {/* Profile Summary & Quick Actions */}
          <div className="s2q-grid-2">
            <section className="s2q-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h2 style={{ fontSize: 18, color: '#183B56', margin: 0 }}>Candidate Profile Summary</h2>
                <Link to="/dashboard/profile" style={{ fontSize: 14, fontWeight: 600 }}>Edit Profile</Link>
              </div>
              <div style={{ fontSize: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div><strong>Name:</strong> {data.user.full_name}</div>
                <div><strong>Location:</strong> {data.user.district}, {data.user.state}</div>
                <div><strong>Mobile:</strong> {data.user.mobile}</div>
                <div><strong>Preferred Sector:</strong> {data.profile.preferred_sector || 'Not set'}</div>
                <div><strong>Education:</strong> {data.profile.education_level || 'Not set'}</div>
              </div>
            </section>

            <section className="s2q-card">
              <h2 style={{ fontSize: 18, color: '#183B56', margin: '0 0 12px' }}>Quick Actions</h2>
              <div className="s2q-grid-2" style={{ gap: 10 }}>
                <Link to="/dashboard/add-experience" className="s2q-btn s2q-btn-secondary s2q-btn-sm">
                  <Plus size={16} /> Add Experience
                </Link>
                <Link to="/dashboard/documents" className="s2q-btn s2q-btn-secondary s2q-btn-sm">
                  <Upload size={16} /> Upload Evidence
                </Link>
                <Link to="/dashboard/skills" className="s2q-btn s2q-btn-secondary s2q-btn-sm">
                  <Sparkles size={16} /> View Skills
                </Link>
                <Link to="/dashboard/qualifications" className="s2q-btn s2q-btn-secondary s2q-btn-sm">
                  <Award size={16} /> Qualifications
                </Link>
                <Link to="/dashboard/profile" className="s2q-btn s2q-btn-secondary s2q-btn-sm">
                  <User size={16} /> Edit Profile
                </Link>
              </div>
            </section>
          </div>

          {/* Submitted Experience & Evidence Summary */}
          <div className="s2q-grid-2">
            <section className="s2q-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h2 style={{ fontSize: 18, color: '#183B56', margin: 0 }}>Submitted Experience</h2>
                <Link to="/dashboard/experience" style={{ fontSize: 14, fontWeight: 600 }}>View All</Link>
              </div>
              {data.experiences.length === 0 ? (
                <p style={{ fontSize: 14, color: '#54646E', margin: 0 }}>
                  You have not added any experience yet. Click <strong>Add Experience</strong> to begin.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {data.experiences.slice(0, 3).map((exp) => (
                    <div key={exp.id} style={{ padding: 12, borderRadius: 8, background: '#F5F7F8', border: '1px solid #D6DFE4' }}>
                      <div style={{ fontWeight: 600, color: '#183B56' }}>{exp.title}</div>
                      <div style={{ fontSize: 13, color: '#54646E' }}>
                        {EXPERIENCE_TYPE_LABELS[exp.experience_type]} · {exp.occupation} · {exp.duration_months} months
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="s2q-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h2 style={{ fontSize: 18, color: '#183B56', margin: 0 }}>Skill Categories &amp; Recent Updates</h2>
                <Link to="/dashboard/skills" style={{ fontSize: 14, fontWeight: 600 }}>Review Skills</Link>
              </div>
              {Object.keys(data.category_counts).length === 0 ? (
                <p style={{ fontSize: 14, color: '#54646E' }}>
                  No potential skills identified yet. Add experience and click <strong>Identify Skills</strong>.
                </p>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                  {Object.entries(data.category_counts).map(([cat, count]) => (
                    <span key={cat} className="s2q-badge s2q-badge-green">
                      {cat}: {count}
                    </span>
                  ))}
                </div>
              )}
              {data.recent_updates.length > 0 && (
                <div style={{ borderTop: '1px solid #D6DFE4', paddingTop: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#183B56', marginBottom: 6 }}>Recent Updates</div>
                  {data.recent_updates.map((u, idx) => (
                    <div key={idx} style={{ fontSize: 13, color: '#54646E', marginBottom: 4 }}>
                      • {u.label}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Preliminary Qualification Suggestions */}
          <section className="s2q-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h2 style={{ fontSize: 18, color: '#183B56', margin: 0 }}>Suggested Qualification Options (Preliminary)</h2>
                <p style={{ fontSize: 13, color: '#54646E', margin: '4px 0 0' }}>
                  Preliminary suggestions based on your experience and sample qualification records — not official certification or eligibility guarantees.
                </p>
              </div>
              <Link to="/dashboard/qualifications" style={{ fontSize: 14, fontWeight: 600 }}>Explore Options</Link>
            </div>

            {data.qualification_matches.length === 0 ? (
              <p style={{ fontSize: 14, color: '#54646E', margin: 0 }}>
                Submit an experience and run skill identification to see preliminary qualification options.
              </p>
            ) : (
              <div className="s2q-grid-2">
                {data.qualification_matches.slice(0, 2).map((m) => (
                  <div key={m.qualification_id} style={{ padding: 16, borderRadius: 10, border: '1px solid #D6DFE4', background: '#F5F7F8' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                      <strong style={{ color: '#183B56', fontSize: 15 }}>{m.title}</strong>
                      <span className="s2q-badge s2q-badge-navy">Match: {m.match_score ?? 0}%</span>
                    </div>
                    <div style={{ marginTop: 6 }}>
                      <span className="s2q-badge s2q-badge-warning">Unverified Sample Data</span>
                    </div>
                    <p style={{ fontSize: 13, color: '#54646E', margin: '10px 0 0' }}>{m.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
