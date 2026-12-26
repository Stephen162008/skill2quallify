import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { User, ClipboardCheck, Shield, Building2, ClipboardList, ArrowRight } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get('mode') === 'register') {
      navigate('/signup/candidate', { replace: true });
      return;
    }
    if (profile) {
      if (profile.role === 'admin') navigate('/admin', { replace: true });
      else if (profile.role === 'assessor') navigate('/assessor', { replace: true });
      else if (profile.role === 'awarding_body') navigate('/ab', { replace: true });
      else if (profile.role === 'assessment_agency') navigate('/aa', { replace: true });
      else navigate('/candidate', { replace: true });
    }
  }, [profile, navigate, searchParams]);

  return (
    <AuthShell
      portalLabel="Choose portal"
      title="Select your Skill2Qualify portal"
      subtitle="Choose the portal that matches your role to sign in or create an account."
      showSwitchPortal={false}
    >
      <div className="space-y-3">
        <div className="p-4 rounded-[12px] border border-[#111827]/12 bg-[#F5F7FA] space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] flex items-center justify-center shrink-0">
              <User className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[15px] font-medium text-[#111827]">Candidate</div>
              <p className="text-[13px] text-[#4B5565] mt-0.5">
                Share your practical work experience, track assessment progress, and view your skill profile.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/login/candidate"
              className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Candidate sign in</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
            <Link
              to="/signup/candidate"
              className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[#111827] text-[13px] font-medium inline-flex items-center transition-colors"
            >
              Create candidate account
            </Link>
          </div>
        </div>

        <div className="p-4 rounded-[12px] border border-[#111827]/12 bg-[#F5F7FA] space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-white border border-[#111827]/12 text-[#111827] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[15px] font-medium text-[#111827]">Assessor</div>
              <p className="text-[13px] text-[#4B5565] mt-0.5">
                Evaluate assigned candidates, record practical checklists, and sign off competency profiles.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/login/assessor"
              className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Assessor sign in</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
            <Link
              to="/signup/assessor"
              className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[#111827] text-[13px] font-medium inline-flex items-center transition-colors"
            >
              Register as assessor
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-[12px] border border-[#111827]/12 bg-white space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[8px] bg-[#EFF6FF] text-[#1D5FA7] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div>
                <div className="text-[14px] font-medium text-[#111827]">Awarding Body (AB)</div>
                <div className="text-[11px] text-[#6B7487]">Qualifications &amp; certification</div>
              </div>
            </div>
            <Link
              to="/login/ab"
              className="w-full h-8 px-3 rounded-[7px] border border-[#111827]/15 bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#111827] text-[12px] font-medium inline-flex items-center justify-center gap-1"
            >
              <span>AB sign in</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
          </div>

          <div className="p-3.5 rounded-[12px] border border-[#111827]/12 bg-white space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[8px] bg-[#F0FDF4] text-[#15803D] flex items-center justify-center shrink-0">
                <ClipboardList className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div>
                <div className="text-[14px] font-medium text-[#111827]">Assessment Agency (AA)</div>
                <div className="text-[11px] text-[#6B7487]">Assessors &amp; scheduling</div>
              </div>
            </div>
            <Link
              to="/login/aa"
              className="w-full h-8 px-3 rounded-[7px] border border-[#111827]/15 bg-[#F8FAFC] hover:bg-[#F0FDF4] text-[#111827] text-[12px] font-medium inline-flex items-center justify-center gap-1"
            >
              <span>AA sign in</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
          </div>
        </div>

        <div className="p-4 rounded-[12px] border border-[#111827]/12 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#ECEFF4] text-[#4B5565] flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[14px] font-medium text-[#111827]">Administrator</div>
              <div className="text-[12px] text-[#6B7487]">Restricted portal · No public signup</div>
            </div>
          </div>
          <Link
            to="/login/admin"
            className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[#111827] text-[13px] font-medium inline-flex items-center gap-1 transition-colors"
          >
            <span>Admin sign in</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </Link>
        </div>

        <div className="pt-2 text-center">
          <Link
            to="/forgot-password"
            className="text-[13px] text-[#4B5565] hover:text-[#1E40AF] hover:underline"
          >
            Forgot your password?
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
