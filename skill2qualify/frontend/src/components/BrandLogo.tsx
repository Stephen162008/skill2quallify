import { Link } from 'react-router-dom';

export function BrandLogo({
  to = '/',
  inverted = false,
  showTagline = true,
}: {
  to?: string;
  inverted?: boolean;
  showTagline?: boolean;
}) {
  return (
    <Link to={to} className="s2q-brand" aria-label="Skill2Qualify Home">
      <div
        style={
          inverted
            ? {
                background: '#FFFFFF',
                borderRadius: 8,
                padding: '4px 10px',
                display: 'inline-flex',
                alignItems: 'center',
              }
            : { display: 'inline-flex', alignItems: 'center' }
        }
      >
        <img
          src="/logo.png"
          alt="Skill2Qualify"
          style={{
            height: inverted ? 32 : 44,
            width: 'auto',
            display: 'block',
            objectFit: 'contain',
          }}
        />
      </div>
      {showTagline && (
        <span
          className="s2q-brand-tagline"
          style={
            inverted
              ? { color: '#CFE0EA', marginLeft: 4 }
              : { color: '#54646E', borderLeft: '1px solid #D6DFE4', paddingLeft: 12 }
          }
        >
          Turning Experience into Recognised Competencies.
        </span>
      )}
    </Link>
  );
}
