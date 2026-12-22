import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, Edit3, Download, RefreshCw, ThumbsUp, AlertCircle } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest, downloadProtectedFile } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type {
  EvidenceFile,
  ExperienceRecord,
  IdentifiedSkill,
  QualificationMatch,
} from '../types';
import { EXPERIENCE_TYPE_LABELS } from '../types';

export function MyExperiencePage() {
  const [experiences, setExperiences] = useState<ExperienceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningAi, setRunningAi] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ experiences: ExperienceRecord[] }>('/api/experiences');
      setExperiences(res.experiences);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDelete = async (exp: ExperienceRecord) => {
    if (!window.confirm(`Delete "${exp.title}"? This cannot be undone.`)) return;
    try {
      await apiRequest(`/api/experiences/${exp.id}`, { method: 'DELETE' });
      setMsg({ type: 'success', text: 'Experience record deleted.' });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleRunAi = async () => {
    setRunningAi(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/ai/identify-skills', { method: 'POST' });
      setMsg({ type: 'success', text: res.message });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Skill identification failed.' });
    } finally {
      setRunningAi(false);
    }
  };

  return (
    <DashboardLayout
      title="My Experience"
      subtitle="Review, edit, or delete your submitted work, apprenticeship, and learning records."
      actions={
        <>
          <Link to="/dashboard/add-experience" className="s2q-btn s2q-btn-primary">
            <Plus size={18} /> Add Experience
          </Link>
          <button
            type="button"
            disabled={runningAi || experiences.length === 0}
            onClick={handleRunAi}
            className="s2q-btn s2q-btn-secondary"
          >
            <RefreshCw size={16} /> {runningAi ? 'Identifying Skills...' : 'Re-run Skill Identification'}
          </button>
        </>
      }
    >
      {msg && (
        <div className={`s2q-alert ${msg.type === 'success' ? 's2q-alert-success' : 's2q-alert-error'}`}>
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="s2q-card">Loading experience records...</div>
      ) : experiences.length === 0 ? (
        <div className="s2q-card">
          <p style={{ margin: '0 0 16px', color: '#54646E' }}>No experience records added yet.</p>
          <Link to="/dashboard/add-experience" className="s2q-btn s2q-btn-primary">
            Add Your First Experience
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {experiences.map((exp) => (
            <article key={exp.id} className="s2q-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 18, color: '#183B56', margin: 0 }}>{exp.title}</h2>
                  <div style={{ fontSize: 14, color: '#54646E', marginTop: 4 }}>
                    {EXPERIENCE_TYPE_LABELS[exp.experience_type]} · {exp.occupation} · {exp.duration_months} months
                    {exp.organisation ? ` · ${exp.organisation}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {exp.ai_stale === 1 && (
                    <span className="s2q-badge s2q-badge-warning">Not yet analysed</span>
                  )}
                  <Link to={`/dashboard/edit-experience/${exp.id}`} className="s2q-btn s2q-btn-secondary s2q-btn-sm">
                    <Edit3 size={15} /> Edit
                  </Link>
                  <button type="button" onClick={() => handleDelete(exp)} className="s2q-btn s2q-btn-danger s2q-btn-sm">
                    <Trash2 size={15} /> Delete
                  </button>
                </div>
              </div>
              <p style={{ fontSize: 14, marginTop: 12, marginBottom: 6 }}>
                <strong>Activities:</strong> {exp.activities}
              </p>
              {exp.tools_used && (
                <p style={{ fontSize: 14, margin: '4px 0', color: '#54646E' }}>
                  <strong>Tools Used:</strong> {exp.tools_used}
                </p>
              )}
              {exp.skills_applied && (
                <p style={{ fontSize: 14, margin: '4px 0', color: '#54646E' }}>
                  <strong>Skills Applied:</strong> {exp.skills_applied}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function MyDocumentsPage() {
  const [docs, setDocs] = useState<EvidenceFile[]>([]);
  const [experiences, setExperiences] = useState<ExperienceRecord[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [expId, setExpId] = useState<string>('');
  const [evType, setEvType] = useState('experience_document');
  const [desc, setDesc] = useState('');
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    const [evRes, expRes] = await Promise.all([
      apiRequest<{ evidence: EvidenceFile[] }>('/api/evidence'),
      apiRequest<{ experiences: ExperienceRecord[] }>('/api/experiences'),
    ]);
    setDocs(evRes.evidence);
    setExperiences(expRes.experiences);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setMsg({ type: 'error', text: 'Please select a file to upload.' });
      return;
    }
    setUploading(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (expId) fd.append('experience_id', expId);
      fd.append('evidence_type', evType);
      fd.append('description', desc);
      await apiRequest('/api/evidence', { method: 'POST', body: fd });
      setFile(null);
      setDesc('');
      setMsg({ type: 'success', text: 'Document uploaded (marked as Submitted — not yet verified).' });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async (doc: EvidenceFile) => {
    if (!window.confirm(`Remove "${doc.original_filename}"?`)) return;
    await apiRequest(`/api/evidence/${doc.id}`, { method: 'DELETE' });
    setMsg({ type: 'success', text: 'Document removed.' });
    await load();
  };

  return (
    <DashboardLayout
      title="My Documents"
      subtitle="Upload supporting proof for your work or learning experience. Uploaded documents remain labelled Submitted until verified by an assessor."
    >
      {msg && (
        <div className={`s2q-alert ${msg.type === 'success' ? 's2q-alert-success' : 's2q-alert-error'}`}>
          {msg.text}
        </div>
      )}

      <div className="s2q-grid-2" style={{ alignItems: 'start' }}>
        <form onSubmit={handleUpload} className="s2q-card">
          <h2 style={{ fontSize: 18, color: '#183B56', marginTop: 0 }}>Upload Supporting Document</h2>
          <div className="s2q-field">
            <label htmlFor="doc-exp" className="s2q-label">Link to Experience (Optional)</label>
            <select id="doc-exp" className="s2q-select" value={expId} onChange={(e) => setExpId(e.target.value)}>
              <option value="">General supporting document</option>
              {experiences.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title}</option>
              ))}
            </select>
          </div>
          <div className="s2q-field">
            <label htmlFor="doc-type" className="s2q-label">Document Category</label>
            <select id="doc-type" className="s2q-select" value={evType} onChange={(e) => setEvType(e.target.value)}>
              <option value="experience_document">Experience / Employment Letter</option>
              <option value="apprenticeship_record">Apprenticeship Record</option>
              <option value="work_photograph">Work Photograph</option>
              <option value="supporting_document">Other Supporting Material</option>
            </select>
          </div>
          <div className="s2q-field">
            <label htmlFor="doc-file" className="s2q-label">File (PDF, JPG, PNG, WEBP · Max 5 MB) *</label>
            <input id="doc-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="s2q-input" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </div>
          <div className="s2q-field">
            <label htmlFor="doc-desc" className="s2q-label">Short Description</label>
            <input id="doc-desc" className="s2q-input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What does this document show?" />
          </div>
          <button type="submit" disabled={uploading} className="s2q-btn s2q-btn-primary" style={{ width: '100%' }}>
            {uploading ? 'Uploading...' : 'Upload Document'}
          </button>
        </form>

        <section className="s2q-card">
          <h2 style={{ fontSize: 18, color: '#183B56', marginTop: 0 }}>Uploaded Documents ({docs.length})</h2>
          {docs.length === 0 ? (
            <p style={{ color: '#54646E', fontSize: 14 }}>No documents uploaded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {docs.map((d) => (
                <div key={d.id} style={{ padding: 14, borderRadius: 8, border: '1px solid #D6DFE4', background: '#F5F7F8' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <strong style={{ fontSize: 14, color: '#183B56', wordBreak: 'break-word' }}>{d.original_filename}</strong>
                    <span className={`s2q-badge ${d.verification_status === 'verified' ? 's2q-badge-green' : 's2q-badge-warning'}`}>
                      {d.verification_status === 'verified' ? 'Verified' : 'Submitted (Unverified)'}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: '#54646E', marginTop: 4 }}>
                    {(d.file_size / 1024).toFixed(1)} KB
                    {d.experience_title ? ` · Linked to: ${d.experience_title}` : ''}
                  </div>
                  {d.description && <p style={{ fontSize: 13, margin: '6px 0 0' }}>{d.description}</p>}
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button
                      type="button"
                      onClick={() => void downloadProtectedFile(d.id, d.original_filename)}
                      className="s2q-btn s2q-btn-secondary s2q-btn-sm"
                    >
                      <Download size={14} /> View / Download
                    </button>
                    <button type="button" onClick={() => handleRemove(d)} className="s2q-btn s2q-btn-danger s2q-btn-sm">
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

export function SkillsIdentifiedPage() {
  const [skills, setSkills] = useState<IdentifiedSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ skills: IdentifiedSkill[] }>('/api/skills');
      setSkills(res.skills);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRun = async () => {
    setRunning(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/ai/identify-skills', { method: 'POST' });
      setMsg({ type: 'success', text: res.message });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Unable to identify skills.' });
    } finally {
      setRunning(false);
    }
  };

  const handleFeedback = async (skillId: number, feedback: 'accurate' | 'needs_correction') => {
    await apiRequest(`/api/skills/${skillId}/feedback`, {
      method: 'PATCH',
      body: JSON.stringify({ candidate_feedback: feedback, feedback_note: '' }),
    });
    await load();
  };

  const grouped = skills.reduce<Record<string, IdentifiedSkill[]>>((acc, sk) => {
    if (!acc[sk.category_name]) acc[sk.category_name] = [];
    acc[sk.category_name].push(sk);
    return acc;
  }, {});

  const hasStale = skills.some((s) => s.is_stale === 1);

  return (
    <DashboardLayout
      title="Skills Identified"
      subtitle="Potential skills extracted from your experience records. These are suggestions for review — not verified competencies."
      actions={
        <button type="button" disabled={running} onClick={handleRun} className="s2q-btn s2q-btn-primary">
          <RefreshCw size={17} /> {running ? 'Identifying Skills...' : 'Run / Refresh Skill Identification'}
        </button>
      }
    >
      {msg && (
        <div className={`s2q-alert ${msg.type === 'success' ? 's2q-alert-success' : 's2q-alert-error'}`}>
          {msg.text}
        </div>
      )}

      {hasStale && (
        <div className="s2q-alert s2q-alert-warning">
          Your experience changed after these skills were generated. Click <strong>Run / Refresh Skill Identification</strong> to update them.
        </div>
      )}

      <div className="s2q-alert s2q-alert-info">
        <strong>Note:</strong> All items below are <strong>potential skills</strong> identified from your written descriptions. Practical assessment by a human assessor is required to verify competency.
      </div>

      {loading ? (
        <div className="s2q-card">Loading skills...</div>
      ) : skills.length === 0 ? (
        <div className="s2q-card">
          <p style={{ color: '#54646E', margin: '0 0 16px' }}>
            No potential skills identified yet. Add your work experience first, then click <strong>Run / Refresh Skill Identification</strong>.
          </p>
          <Link to="/dashboard/add-experience" className="s2q-btn s2q-btn-primary">Add Experience</Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {Object.entries(grouped).map(([category, items]) => (
            <section key={category} className="s2q-card">
              <h2 style={{ fontSize: 18, color: '#183B56', margin: '0 0 14px' }}>
                {category} ({items.length})
              </h2>
              <div className="s2q-grid-2">
                {items.map((sk) => (
                  <div key={sk.id} style={{ padding: 14, borderRadius: 8, border: '1px solid #D6DFE4', background: '#F5F7F8' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <strong style={{ color: '#183B56' }}>{sk.skill_name}</strong>
                      <span className="s2q-badge s2q-badge-warning">Potential Skill</span>
                    </div>
                    <p style={{ fontSize: 14, margin: '8px 0 6px' }}>{sk.description}</p>
                    {sk.related_activity && (
                      <div style={{ fontSize: 13, color: '#54646E' }}>
                        <strong>Related Activity:</strong> {sk.related_activity}
                      </div>
                    )}
                    <div style={{ fontSize: 13, color: '#54646E', marginTop: 4 }}>
                      <strong>Why Identified:</strong> {sk.reason}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <button
                        type="button"
                        onClick={() => handleFeedback(sk.id, 'accurate')}
                        className={`s2q-btn s2q-btn-sm ${sk.candidate_feedback === 'accurate' ? 's2q-btn-primary' : 's2q-btn-secondary'}`}
                      >
                        <ThumbsUp size={14} /> Accurate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeedback(sk.id, 'needs_correction')}
                        className={`s2q-btn s2q-btn-sm ${sk.candidate_feedback === 'needs_correction' ? 's2q-btn-danger' : 's2q-btn-secondary'}`}
                      >
                        <AlertCircle size={14} /> Needs Correction
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function QualificationOptionsPage() {
  const [quals, setQuals] = useState<QualificationMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [matching, setMatching] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ qualifications: QualificationMatch[] }>('/api/qualifications');
      setQuals(res.qualifications);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRefreshMatches = async () => {
    setMatching(true);
    setMsg(null);
    try {
      await apiRequest('/api/qualifications/match', { method: 'POST' });
      setMsg('Preliminary qualification options updated.');
      await load();
    } finally {
      setMatching(false);
    }
  };

  return (
    <DashboardLayout
      title="Qualification Options"
      subtitle="Preliminary comparison of your potential skills against sample qualification criteria. Matching scores are guidance only — never assessment marks or certification guarantees."
      actions={
        <button type="button" disabled={matching} onClick={handleRefreshMatches} className="s2q-btn s2q-btn-primary">
          <RefreshCw size={16} /> {matching ? 'Updating...' : 'Refresh Matches'}
        </button>
      }
    >
      {msg && <div className="s2q-alert s2q-alert-success">{msg}</div>}

      <div className="s2q-alert s2q-alert-info">
        <strong>Dataset Notice:</strong> Current qualification entries are clearly marked as <strong>Unverified Sample Data</strong> for prototype demonstration. Official qualification codes and NSQF levels are intentionally omitted until verified against NQR (nqr.gov.in) and NCVET (ncvet.gov.in).
      </div>

      {loading ? (
        <div className="s2q-card">Loading qualification options...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {quals.map((q) => (
            <article key={q.qualification_id} className="s2q-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 18, color: '#183B56', margin: 0 }}>{q.title}</h2>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                    <span className="s2q-badge s2q-badge-navy">Occupation: {q.occupation}</span>
                    <span className="s2q-badge s2q-badge-warning">
                      {q.verification_status === 'verified' ? 'Verified Qualification' : 'Unverified Sample Qualification'}
                    </span>
                    {q.qualification_code && (
                      <span className="s2q-badge s2q-badge-green">Code: {q.qualification_code}</span>
                    )}
                    {q.nsqf_level && (
                      <span className="s2q-badge s2q-badge-green">NSQF Level: {q.nsqf_level}</span>
                    )}
                  </div>
                </div>
                {q.match_score !== null && (
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, color: '#54646E' }}>Preliminary Match</div>
                    <div style={{ fontSize: 26, fontWeight: 700, color: '#176B55' }}>{q.match_score}%</div>
                  </div>
                )}
              </div>

              {q.explanation && (
                <p style={{ fontSize: 14, color: '#263238', marginTop: 12 }}>{q.explanation}</p>
              )}

              <div className="s2q-grid-2" style={{ marginTop: 12 }}>
                <div style={{ padding: 12, borderRadius: 8, background: '#E8F3EF' }}>
                  <strong style={{ fontSize: 13, color: '#176B55' }}>Matching Potential Skills &amp; Areas</strong>
                  {q.related_competencies.length > 0 ? (
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                      {q.related_competencies.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  ) : (
                    <p style={{ fontSize: 13, margin: '6px 0 0', color: '#54646E' }}>No matching areas yet.</p>
                  )}
                </div>

                <div style={{ padding: 12, borderRadius: 8, background: '#FEF6E6' }}>
                  <strong style={{ fontSize: 13, color: '#A66B00' }}>Missing / Unmatched Requirements</strong>
                  {q.missing_requirements.length > 0 ? (
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                      {q.missing_requirements.map((m) => <li key={m}>{m}</li>)}
                    </ul>
                  ) : (
                    <p style={{ fontSize: 13, margin: '6px 0 0', color: '#54646E' }}>All listed sample areas show overlap — human assessment still required.</p>
                  )}
                </div>
              </div>

              {q.source_reference && (
                <p style={{ fontSize: 12, color: '#54646E', marginTop: 12, marginBottom: 0 }}>
                  <strong>Source Reference:</strong> {q.source_reference}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function MyProfilePage() {
  const { user, profile, refreshAuth } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [mobile, setMobile] = useState(user?.mobile || '');
  const [stateName, setStateName] = useState(user?.state || '');
  const [district, setDistrict] = useState(user?.district || '');
  const [educationLevel, setEducationLevel] = useState(profile?.education_level || '');
  const [preferredSector, setPreferredSector] = useState(profile?.preferred_sector || '');
  const [languages, setLanguages] = useState(profile?.languages || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setMobile(user.mobile);
      setStateName(user.state);
      setDistrict(user.district);
    }
    if (profile) {
      setEducationLevel(profile.education_level);
      setPreferredSector(profile.preferred_sector);
      setLanguages(profile.languages);
      setBio(profile.bio);
    }
  }, [user, profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await apiRequest('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: fullName,
          mobile,
          state: stateName,
          district,
          education_level: educationLevel,
          preferred_sector: preferredSector,
          languages,
          bio,
        }),
      });
      await refreshAuth();
      setMsg({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="My Profile" subtitle="Keep your contact details and work sector preferences up to date.">
      {msg && (
        <div className={`s2q-alert ${msg.type === 'success' ? 's2q-alert-success' : 's2q-alert-error'}`}>
          {msg.text}
        </div>
      )}

      <form onSubmit={handleSave} className="s2q-card" style={{ maxWidth: 720 }}>
        <div className="s2q-grid-2">
          <div className="s2q-field">
            <label htmlFor="prof-name" className="s2q-label">Full Name *</label>
            <input id="prof-name" className="s2q-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="s2q-field">
            <label htmlFor="prof-mobile" className="s2q-label">Mobile Number *</label>
            <input id="prof-mobile" className="s2q-input" required value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </div>
        </div>
        <div className="s2q-grid-2">
          <div className="s2q-field">
            <label htmlFor="prof-state" className="s2q-label">State *</label>
            <input id="prof-state" className="s2q-input" required value={stateName} onChange={(e) => setStateName(e.target.value)} />
          </div>
          <div className="s2q-field">
            <label htmlFor="prof-dist" className="s2q-label">District *</label>
            <input id="prof-dist" className="s2q-input" required value={district} onChange={(e) => setDistrict(e.target.value)} />
          </div>
        </div>
        <div className="s2q-grid-2">
          <div className="s2q-field">
            <label htmlFor="prof-edu" className="s2q-label">Education Level</label>
            <input id="prof-edu" className="s2q-input" value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} placeholder="e.g. 10th Pass / ITI" />
          </div>
          <div className="s2q-field">
            <label htmlFor="prof-sec" className="s2q-label">Preferred Work Sector</label>
            <input id="prof-sec" className="s2q-input" value={preferredSector} onChange={(e) => setPreferredSector(e.target.value)} />
          </div>
        </div>
        <div className="s2q-field">
          <label htmlFor="prof-lang" className="s2q-label">Languages Spoken</label>
          <input id="prof-lang" className="s2q-input" value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="e.g. Telugu, Hindi, English" />
        </div>
        <div className="s2q-field">
          <label htmlFor="prof-bio" className="s2q-label">Short Background Summary</label>
          <textarea id="prof-bio" className="s2q-textarea" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Briefly describe your trade background" />
        </div>
        <button type="submit" disabled={saving} className="s2q-btn s2q-btn-primary">
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </DashboardLayout>
  );
}
