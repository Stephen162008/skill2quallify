import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import type { ExperienceRecord, ExperienceType } from '../types';
import { EXPERIENCE_TYPE_LABELS } from '../types';

const STEPS = [
  '1. Experience Type',
  '2. Work Details',
  '3. Activities & Skills',
  '4. Supporting Evidence',
  '5. Review & Submit',
];

export function ExperienceWizardPage() {
  const { id } = useParams<{ id?: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [experienceType, setExperienceType] = useState<ExperienceType>('employment');
  const [title, setTitle] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [occupation, setOccupation] = useState('');
  const [durationMonths, setDurationMonths] = useState<number>(12);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [activities, setActivities] = useState('');
  const [toolsUsed, setToolsUsed] = useState('');
  const [skillsApplied, setSkillsApplied] = useState('');
  const [responsibilities, setResponsibilities] = useState('');

  // Optional evidence file attached during Step 4
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [evidenceType, setEvidenceType] = useState('experience_document');
  const [evidenceDesc, setEvidenceDesc] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    apiRequest<{ experiences: ExperienceRecord[] }>('/api/experiences')
      .then((res) => {
        const found = res.experiences.find((e) => e.id === Number(id));
        if (found) {
          setExperienceType(found.experience_type);
          setTitle(found.title);
          setOrganisation(found.organisation);
          setOccupation(found.occupation);
          setDurationMonths(found.duration_months);
          setStartDate(found.start_date);
          setEndDate(found.end_date);
          setActivities(found.activities);
          setToolsUsed(found.tools_used);
          setSkillsApplied(found.skills_applied);
          setResponsibilities(found.responsibilities);
        }
      })
      .catch(() => setError('Could not load experience record for editing.'));
  }, [id]);

  const validateCurrentStep = (): boolean => {
    setError(null);
    if (step === 1) {
      if (title.trim().length < 2) {
        setError('Please enter an experience title (for example, Electrician Assistant).');
        return false;
      }
      if (occupation.trim().length < 2) {
        setError('Please enter your occupation or trade category.');
        return false;
      }
      if (!durationMonths || durationMonths < 1) {
        setError('Duration must be at least 1 month.');
        return false;
      }
    }
    if (step === 2) {
      if (activities.trim().length < 10) {
        setError('Please describe the activities you performed (at least 10 characters).');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateCurrentStep()) setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCurrentStep()) return;
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        experience_type: experienceType,
        title,
        organisation,
        occupation,
        duration_months: Number(durationMonths),
        start_date: startDate,
        end_date: endDate,
        activities,
        tools_used: toolsUsed,
        skills_applied: skillsApplied,
        responsibilities,
      };

      const saved = isEditing
        ? await apiRequest<{ experience: ExperienceRecord }>(`/api/experiences/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ experience: ExperienceRecord }>('/api/experiences', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (selectedFile) {
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('experience_id', String(saved.experience.id));
        fd.append('evidence_type', evidenceType);
        fd.append('description', evidenceDesc);
        await apiRequest('/api/evidence', { method: 'POST', body: fd });
      }

      navigate('/dashboard/experience');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save experience.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title={isEditing ? 'Edit Experience' : 'Add Work or Learning Experience'}
      subtitle="Follow these five steps to record your practical background clearly. Your entered information is kept as you move between steps."
    >
      <div className="s2q-stepper" role="list" aria-label="Experience submission steps">
        {STEPS.map((label, idx) => (
          <div
            key={label}
            role="listitem"
            className={`s2q-step-pill ${idx === step ? 'active' : idx < step ? 'done' : ''}`}
          >
            {label}
          </div>
        ))}
      </div>

      {error && <div className="s2q-alert s2q-alert-error" role="alert">{error}</div>}

      <form onSubmit={handleSubmit} className="s2q-card">
        {step === 0 && (
          <div>
            <h2 style={{ fontSize: 19, color: '#183B56', marginTop: 0 }}>Step 1: Select Experience Type</h2>
            <p className="s2q-hint" style={{ marginBottom: 16 }}>
              Choose how you gained this practical experience.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(Object.keys(EXPERIENCE_TYPE_LABELS) as ExperienceType[]).map((t) => (
                <label
                  key={t}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '14px 16px',
                    borderRadius: 8,
                    border: experienceType === t ? '2px solid #176B55' : '1px solid #D6DFE4',
                    background: experienceType === t ? '#E8F3EF' : '#FFFFFF',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="radio"
                    name="experienceType"
                    value={t}
                    checked={experienceType === t}
                    onChange={() => setExperienceType(t)}
                  />
                  <span style={{ fontWeight: 600 }}>{EXPERIENCE_TYPE_LABELS[t]}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <h2 style={{ fontSize: 19, color: '#183B56', marginTop: 0 }}>Step 2: Work Details</h2>
            <div className="s2q-grid-2">
              <div className="s2q-field">
                <label htmlFor="exp-title" className="s2q-label">Experience Title *</label>
                <input id="exp-title" className="s2q-input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Electrician Assistant" />
              </div>
              <div className="s2q-field">
                <label htmlFor="exp-occ" className="s2q-label">Occupation / Work Category *</label>
                <input id="exp-occ" className="s2q-input" required value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="e.g. Electrician, Plumber, Welder" />
              </div>
            </div>
            <div className="s2q-grid-2">
              <div className="s2q-field">
                <label htmlFor="exp-org" className="s2q-label">Organisation / Workplace (Optional)</label>
                <input id="exp-org" className="s2q-input" value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="e.g. Local Electrical Contractor / Self-employed" />
              </div>
              <div className="s2q-field">
                <label htmlFor="exp-dur" className="s2q-label">Duration (in months) *</label>
                <input id="exp-dur" type="number" min={1} max={720} className="s2q-input" required value={durationMonths} onChange={(e) => setDurationMonths(Number(e.target.value))} />
              </div>
            </div>
            <div className="s2q-grid-2">
              <div className="s2q-field">
                <label htmlFor="exp-start" className="s2q-label">Start Date (Optional)</label>
                <input id="exp-start" type="month" className="s2q-input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="s2q-field">
                <label htmlFor="exp-end" className="s2q-label">End Date (Optional)</label>
                <input id="exp-end" type="month" className="s2q-input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 style={{ fontSize: 19, color: '#183B56', marginTop: 0 }}>Step 3: Activities, Tools &amp; Skills</h2>
            <div className="s2q-field">
              <label htmlFor="exp-act" className="s2q-label">Activities Performed *</label>
              <span className="s2q-hint">Describe the practical tasks you did regularly on the job.</span>
              <textarea id="exp-act" className="s2q-textarea" required value={activities} onChange={(e) => setActivities(e.target.value)} placeholder="e.g. Installed single-phase home wiring, mounted MCB and RCCB distribution boards, checked earthing, and repaired faulty switchboards." />
            </div>
            <div className="s2q-field">
              <label htmlFor="exp-tools" className="s2q-label">Tools, Equipment or Methods Used</label>
              <input id="exp-tools" className="s2q-input" value={toolsUsed} onChange={(e) => setToolsUsed(e.target.value)} placeholder="e.g. Digital multimeter, insulated pliers, wire stripper, neon tester" />
            </div>
            <div className="s2q-field">
              <label htmlFor="exp-skills" className="s2q-label">Skills Applied</label>
              <input id="exp-skills" className="s2q-input" value={skillsApplied} onChange={(e) => setSkillsApplied(e.target.value)} placeholder="e.g. Domestic wiring, electrical safety, fault finding" />
            </div>
            <div className="s2q-field">
              <label htmlFor="exp-resp" className="s2q-label">Practical Responsibilities</label>
              <textarea id="exp-resp" className="s2q-textarea" value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} placeholder="e.g. Turned off main power before repairs, tested sockets for polarity, and explained completed work to customers." />
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 style={{ fontSize: 19, color: '#183B56', marginTop: 0 }}>Step 4: Supporting Evidence (Optional)</h2>
            <p className="s2q-hint" style={{ marginBottom: 16 }}>
              Attach a work letter, apprenticeship record, or photograph of your work (PDF, JPG, PNG, or WEBP up to 5 MB). Uploaded files remain marked as Submitted until reviewed by an assessor.
            </p>
            <div className="s2q-field">
              <label htmlFor="ev-type" className="s2q-label">Document Type</label>
              <select id="ev-type" className="s2q-select" value={evidenceType} onChange={(e) => setEvidenceType(e.target.value)}>
                <option value="experience_document">Experience / Work Letter</option>
                <option value="apprenticeship_record">Apprenticeship Record</option>
                <option value="work_photograph">Work Photograph</option>
                <option value="supporting_document">Other Supporting Document</option>
              </select>
            </div>
            <div className="s2q-field">
              <label htmlFor="ev-file" className="s2q-label">Choose File</label>
              <input
                id="ev-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                className="s2q-input"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </div>
            <div className="s2q-field">
              <label htmlFor="ev-desc" className="s2q-label">Brief Description of Document</label>
              <input id="ev-desc" className="s2q-input" value={evidenceDesc} onChange={(e) => setEvidenceDesc(e.target.value)} placeholder="e.g. Letter from electrical contractor confirming 4 years of work" />
            </div>
          </div>
        )}

        {step === 4 && (
          <div>
            <h2 style={{ fontSize: 19, color: '#183B56', marginTop: 0 }}>Step 5: Review and Submit</h2>
            <div className="s2q-card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
              <div><strong>Type:</strong> {EXPERIENCE_TYPE_LABELS[experienceType]}</div>
              <div><strong>Title:</strong> {title}</div>
              <div><strong>Occupation:</strong> {occupation}</div>
              <div><strong>Organisation:</strong> {organisation || 'Not specified'}</div>
              <div><strong>Duration:</strong> {durationMonths} months</div>
              <div><strong>Activities:</strong> {activities}</div>
              <div><strong>Tools Used:</strong> {toolsUsed || 'Not specified'}</div>
              <div><strong>Skills Applied:</strong> {skillsApplied || 'Not specified'}</div>
              <div><strong>Responsibilities:</strong> {responsibilities || 'Not specified'}</div>
              <div><strong>Supporting Document:</strong> {selectedFile ? `${selectedFile.name} (will be uploaded as Submitted)` : 'None attached in this step'}</div>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 24, paddingTop: 16, borderTop: '1px solid #D6DFE4' }}>
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="s2q-btn s2q-btn-secondary"
          >
            Back
          </button>

          {step < STEPS.length - 1 ? (
            <button type="button" onClick={handleNext} className="s2q-btn s2q-btn-primary">
              Save and Continue
            </button>
          ) : (
            <button type="submit" disabled={submitting} className="s2q-btn s2q-btn-primary">
              {submitting ? 'Submitting...' : isEditing ? 'Save Changes' : 'Submit Experience'}
            </button>
          )}
        </div>
      </form>
    </DashboardLayout>
  );
}
