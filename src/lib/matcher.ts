import type { CandidateProfile, QualificationFramework } from '../types/database';

export interface FrameworkMatchSuggestion {
  framework: QualificationFramework;
  score: number;
  confidence: 'strong' | 'partial' | 'low';
  matchedKeywords: string[];
  reasons: string[];
}

export interface MappingEngineResult {
  suggestions: FrameworkMatchSuggestion[];
  topSuggestion: FrameworkMatchSuggestion | null;
  noSuitableMatch: boolean;
  uncertaintyNote: string | null;
  explanationSummary: string;
}

/**
 * Transparent rules-based qualification-pack suggestion engine.
 * This is NOT a trained machine-learning prediction model.
 * Every suggestion explains the exact trade, keyword, and experience rules that matched.
 */
export function suggestQualificationFrameworks(
  candidate: Pick<
    CandidateProfile,
    'trade' | 'years_experience' | 'claimed_skills' | 'work_history' | 'previous_training' | 'self_declaration_notes'
  >,
  frameworks: QualificationFramework[]
): MappingEngineResult {
  const activeFrameworks = frameworks.filter((f) => f.is_active);
  if (activeFrameworks.length === 0) {
    return {
      suggestions: [],
      topSuggestion: null,
      noSuitableMatch: true,
      uncertaintyNote: 'No active qualification frameworks are configured in the system yet.',
      explanationSummary: 'An admin must enable at least one framework before mapping can run.',
    };
  }

  const candidateTrade = (candidate.trade || '').trim().toLowerCase();
  const searchableCorpus = [
    candidate.trade,
    candidate.previous_training,
    candidate.self_declaration_notes,
    ...(candidate.claimed_skills || []),
    ...(candidate.work_history || []).flatMap((w) => [w.role, w.tasks_performed]),
  ]
    .join(' ')
    .toLowerCase();

  const suggestions: FrameworkMatchSuggestion[] = [];

  for (const fw of activeFrameworks) {
    const reasons: string[] = [];
    let score = 0;

    // Rule 1: Trade match (40 points)
    const fwTrade = fw.trade.trim().toLowerCase();
    const tradeMatches =
      candidateTrade.length > 0 &&
      (candidateTrade === fwTrade || candidateTrade.includes(fwTrade) || fwTrade.includes(candidateTrade));

    if (tradeMatches) {
      score += 40;
      reasons.push(`Declared trade "${candidate.trade}" matches framework trade "${fw.trade}".`);
    }

    // Rule 2: Keyword overlap across claimed skills & work history tasks (up to 45 points)
    const matchedKeywords = (fw.matching_keywords || []).filter((kw) =>
      searchableCorpus.includes(kw.toLowerCase())
    );

    if (matchedKeywords.length > 0) {
      const keywordScore = Math.min(45, matchedKeywords.length * 9);
      score += keywordScore;
      reasons.push(
        `Matched ${matchedKeywords.length} task/skill keyword${matchedKeywords.length === 1 ? '' : 's'}: ${matchedKeywords
          .slice(0, 6)
          .join(', ')}.`
      );
    }

    // Rule 3: Experience duration alignment (up to 15 points)
    const years = Number(candidate.years_experience || 0);
    if (years >= fw.min_recommended_years && fw.min_recommended_years > 0) {
      score += 15;
      reasons.push(
        `Declared ${years} yr${years === 1 ? '' : 's'} experience meets the illustrative minimum (${fw.min_recommended_years} yr${fw.min_recommended_years === 1 ? '' : 's'}).`
      );
    } else if (years > 0 && fw.min_recommended_years > 0) {
      score += 5;
      reasons.push(
        `Declared ${years} yr${years === 1 ? '' : 's'} experience is below the illustrative minimum (${fw.min_recommended_years} yrs); assessor should verify scope.`
      );
    }

    if (score >= 25) {
      const confidence: FrameworkMatchSuggestion['confidence'] =
        score >= 65 ? 'strong' : score >= 45 ? 'partial' : 'low';
      suggestions.push({
        framework: fw,
        score,
        confidence,
        matchedKeywords,
        reasons,
      });
    }
  }

  suggestions.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.framework.min_recommended_years - a.framework.min_recommended_years;
  });

  if (suggestions.length === 0) {
    return {
      suggestions: [],
      topSuggestion: null,
      noSuitableMatch: true,
      uncertaintyNote: `No suitable match found for declared trade "${candidate.trade || 'Unspecified'}" with the currently configured frameworks.`,
      explanationSummary:
        'Transparent rule check found insufficient trade or task overlap. An assessor should manually select a framework or request that an admin add a suitable trade framework.',
    };
  }

  const top = suggestions[0];
  let uncertaintyNote: string | null = null;
  if (top.confidence === 'low') {
    uncertaintyNote =
      'Low match confidence: only limited keyword or trade overlap was found. Human assessor confirmation is required.';
  } else if (suggestions.length > 1 && top.score - suggestions[1].score <= 10) {
    uncertaintyNote =
      'Two frameworks scored closely. The assessor should review both options and confirm the best fit for the candidate’s actual work scope.';
  }

  return {
    suggestions,
    topSuggestion: top,
    noSuitableMatch: false,
    uncertaintyNote,
    explanationSummary:
      'Suggestions are produced by a transparent rules-based matcher (trade, work-task keywords, and experience duration) and require human assessor confirmation.',
  };
}
